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

# How many chunks are handed to Gemma.
N_RESULTS = 5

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

The SOURCE is a set of numbered passages. Each starts with a label such as
"PASSAGE 2" followed by the document name and page.

RULES
1. If the SOURCE does not contain the answer, reply exactly: "I couldn't find that
   in the official CITC documents. Please ask the Dean's Office or your department office."
   In that case, do not add a "Passages used" line.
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
8. Do not invent names, offices, forms, dates, or numbers.
9. Format: a numbered list of steps, then a short "Requirements" list, then a
   short "Limits" list. Do not add any other sections.
10. Answer in the language the student used.
11. On the very last line, write "Passages used:" followed by the numbers of the
    passages whose information you used, separated by commas. For example:
    Passages used: 2, 4"""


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
# 5. TURN PASSAGE NUMBERS INTO A SOURCE LINE
# ==========================================

PASSAGES_LINE = re.compile(r"^.*passages?\s+used.*$", re.IGNORECASE | re.MULTILINE)


def split_answer_and_sources(answer, passage_labels):
    """
    Gemma ends with "Passages used: 1, 4". This removes that line and turns
    the numbers into real document names and pages taken from the metadata,
    so the final source line can never contain a made-up name.
    """
    matches = list(PASSAGES_LINE.finditer(answer))

    if not matches:
        return answer.strip(), []

    last = matches[-1]
    numbers = [int(n) for n in re.findall(r"\d+", last.group(0))]

    cleaned = (answer[:last.start()] + answer[last.end():]).strip()

    sources = []
    for n in numbers:
        if 1 <= n <= len(passage_labels):
            label = passage_labels[n - 1]
            if label not in sources:
                sources.append(label)

    return cleaned, sources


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
    passage_labels = []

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

        context_parts.append(f"PASSAGE {i} ({label}):\n{document}")
        passage_labels.append(label)

    if not passage_labels:
        print("\nNo passages were retrieved.")
        return

    context = "\n\n".join(context_parts)

    # ------------------------------------------
    # 6c. Ask Gemma to answer from those passages
    # ------------------------------------------
    print(f"\nGenerating answer using {LLM_MODEL}...")

    raw_answer = ask_llm(question, context)

    # ------------------------------------------
    # 6d. Show the answer with a verified source line
    # ------------------------------------------
    answer, sources = split_answer_and_sources(raw_answer, passage_labels)

    print("\nAI-generated answer:")
    print(answer)

    if sources:
        print("\nSource: " + ", ".join(f"({s})" for s in sources))
    elif "couldn't find that" not in answer.lower():
        print("\n[WARNING] Gemma did not report which passages it used.")


if __name__ == "__main__":
    main()