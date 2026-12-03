import re
import sys

import chromadb
import requests


# ==========================================
# 1. SETTINGS
# ==========================================

OLLAMA_EMBED_URL = "http://localhost:11434/api/embed"
OLLAMA_CHAT_URL = "http://localhost:11434/api/chat"

EMBEDDING_MODEL = "nomic-embed-text"
LLM_MODEL = "gemma3:4b"

CHROMA_PATH = "./chroma_citc"
COLLECTION_NAME = "citc_knowledge_v2"

# How many chunks are handed to Gemma. Raised to 8 so related passages
# (like the DS and TCM interview) are less likely to be pushed out by noise.
N_RESULTS = 8

# Gemma's "desk size". Too small and the oldest text gets cut off.
NUM_CTX = 8192

# Low = consistent and factual.
TEMPERATURE = 0.1

# The documents use different words for what looks like the same role
# (the handbook says "Department Chair", the interviews say "Chairman"
# and "department head"). VERIFY this with your advisor / the interviewees.
# If it turns out to be wrong, set it to "" to switch it off.
TITLE_GLOSSARY = (
    "In these documents, \"Department Chair\", \"Chairman\", and "
    "\"Department Head\" all refer to the same role."
)

# Source matching: a passage counts as "used" when the answer shares a run
# of at least this many words with it. The second number is a fallback for
# when Gemma paraphrased too much for the first one to match.
MATCH_WORDS = (8, 5)

DEFAULT_QUESTION = (
    "What are the requirements and procedures "
    "for applying for a leave of absence?"
)


# ==========================================
# 2. INSTRUCTIONS FOR GEMMA
# ==========================================

def build_system_prompt():
    glossary = TITLE_GLOSSARY or (
        "Use office and role titles exactly as written in the SOURCE."
    )

    return f"""You are the CITC Academic Procedure Assistant for the College of
Information Technology and Computing at USTP. Answer using ONLY the SOURCE text
provided with the question.

The SOURCE is a set of passages. Each starts with a label in brackets that holds
the document name and page.

RULES
1. If the SOURCE does not contain the answer, reply exactly: "I couldn't find that
   in the official CITC documents. Please ask the Dean's Office or your department office."
2. Some passages may not be about the question. Ignore those.
3. The USTP Student Handbook is the official policy. The interview documents describe
   how each department handles the process. Combine them into ONE list of steps. If
   they differ, say so briefly and treat the handbook as the official rule.
4. Include every step and every approval named in the SOURCE, in order, including
   approval by the Dean when a passage says so.
5. {glossary}
6. Include every limit and condition in the SOURCE (maximum duration, deadlines,
   required documents, fees).
7. Mention each step once. Do not repeat a step in another section.
8. Do not put reasons, examples, or background information in the numbered list.
   The numbered list is only for actions the student or an office must take.
9. Do not invent names, offices, forms, dates, or numbers.
10. Format: a numbered list of steps, then a short "Requirements" list, then a
    short "Limits" list. Do not add any other sections.
11. Do not write the bracket labels, document names, or page numbers in your answer.
    The sources are added automatically afterwards.
12. Answer in the language the student used."""


# ==========================================
# 3. EMBEDDINGS
# ==========================================

def create_embedding(text):
    response = requests.post(
        OLLAMA_EMBED_URL,
        json={"model": EMBEDDING_MODEL, "input": text},
        timeout=120,
    )
    response.raise_for_status()
    return response.json()["embeddings"][0]


# ==========================================
# 4. ASK GEMMA
# ==========================================

def ask_llm(question, context):
    user_message = f"SOURCE:\n{context}\n\nQUESTION:\n{question}"

    response = requests.post(
        OLLAMA_CHAT_URL,
        json={
            "model": LLM_MODEL,
            "messages": [
                {"role": "system", "content": build_system_prompt()},
                {"role": "user", "content": user_message},
            ],
            "stream": False,
            "options": {"num_ctx": NUM_CTX, "temperature": TEMPERATURE},
        },
        timeout=300,
    )
    response.raise_for_status()
    return response.json()["message"]["content"]


# ==========================================
# 5. FIND WHICH PASSAGES THE ANSWER CAME FROM
# ==========================================

def word_runs(text, n):
    """Every run of n consecutive words in the text (lowercase, no punctuation)."""
    words = re.findall(r"[a-z0-9']+", text.lower().replace("\u2019", "'"))
    return {" ".join(words[i:i + n]) for i in range(len(words) - n + 1)}


def find_sources(answer, passages, labels):
    """
    A passage counts as used when the answer copies a long run of words
    from it. The result comes from the real metadata labels, so it can
    never contain a made-up document name or page number.
    """
    for n in MATCH_WORDS:
        answer_runs = word_runs(answer, n)
        used = []

        for text, label in zip(passages, labels):
            if answer_runs & word_runs(text, n) and label not in used:
                used.append(label)

        if used:
            return used

    return []


# ==========================================
# 6. MAIN
# ==========================================

def main():
    # Optional: python test_rag_handbook.py "your question here"
    question = " ".join(sys.argv[1:]).strip() or DEFAULT_QUESTION

    client = chromadb.PersistentClient(path=CHROMA_PATH)
    collection = client.get_collection(name=COLLECTION_NAME)

    print("Student question:")
    print(question)

    # ------------------------------------------
    # 6a. Convert the question into an embedding
    # ------------------------------------------
    try:
        question_embedding = create_embedding(question)
    except requests.exceptions.ConnectionError:
        print("\nCould not reach Ollama. Is it running? (try: ollama serve)")
        return

    # ------------------------------------------
    # 6b. Retrieve the most relevant passages
    # ------------------------------------------
    results = collection.query(
        query_embeddings=[question_embedding],
        n_results=N_RESULTS,
        include=["documents", "metadatas", "distances"],
    )

    context_parts = []
    passages = []
    labels = []

    print("\nRetrieved passages:")
    print("=" * 60)

    for i, (document, metadata, distance) in enumerate(
        zip(
            results["documents"][0],
            results["metadatas"][0],
            results["distances"][0],
        ),
        start=1,
    ):
        source = metadata.get("source", "Unknown source")
        page = metadata.get("page", "?")
        label = f"{source}, page {page}"

        # Lower distance = closer match to the question.
        print(f"\nPassage {i}  [{label}]  (distance: {distance:.3f})")
        print(document)
        print("-" * 60)

        context_parts.append(f"[{label}]\n{document}")
        passages.append(document)
        labels.append(label)

    if not labels:
        print("\nNo passages were retrieved.")
        return

    context = "\n\n".join(context_parts)

    # ------------------------------------------
    # 6c. Ask Gemma to answer from those passages
    # ------------------------------------------
    print(f"\nGenerating answer using {LLM_MODEL}...")

    answer = ask_llm(question, context).strip()

    # ------------------------------------------
    # 6d. Show the answer with a verified source line
    # ------------------------------------------
    print("\nAI-generated answer:")
    print(answer)

    if "couldn't find that" in answer.lower():
        return

    sources = find_sources(answer, passages, labels)

    if sources:
        print("\nSource: " + ", ".join(f"({s})" for s in sources))
    else:
        print("\n[WARNING] Could not match the answer to any retrieved passage.")


if __name__ == "__main__":
    main()