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

DEFAULT_QUESTION = (
    "What are the requirements and procedures "
    "for applying for a leave of absence?"
)


# ==========================================
# 2. INSTRUCTIONS FOR GEMMA
# ==========================================

SYSTEM_PROMPT = """You are the CITC Academic Procedure Assistant for the College of
Information Technology and Computing at USTP. Answer using ONLY the SOURCE text
provided with the question.

Every passage in the SOURCE begins with a label in square brackets. The label
holds the real name of the document and the page number.

RULES
1. If the SOURCE does not contain the answer, reply exactly: "I couldn't find that
   in the official CITC documents. Please ask the Dean's Office or your department office."
   In that case, do not add a source line.
2. Include every step and every approval listed in the SOURCE, in order. Never skip
   an approving authority that the SOURCE names.
3. Include every limit and condition in the SOURCE (maximum duration, deadlines,
   required documents, fees).
4. Mention each step once. Do not repeat steps.
5. Use the titles exactly as written in the SOURCE. If different passages use
   different titles or describe different approvals, say so; do not assume they
   are the same person or office.
6. Do not invent names, offices, forms, dates, or numbers.
7. Use a numbered list for procedures, then a short "Requirements" and "Limits" line.
8. Answer in the language the student used.
9. At the very end of the answer, add one line that starts with "Source:" and names
   the document and page that your answer came from. Copy the document name and page
   number from the square-bracket labels of the passages you actually used, and put
   each one in parentheses, in the same style as the example given with the question.
   If you used more than one passage, list each one. Never name a document or page
   that does not appear in a label."""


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

def ask_llm(question, context, example_citation):
    user_message = (
        f"SOURCE:\n{context}\n\n"
        f"EXAMPLE OF A CORRECT SOURCE LINE: Source: ({example_citation})\n\n"
        f"QUESTION:\n{question}"
    )

    response = requests.post(
        OLLAMA_CHAT_URL,
        json={
            "model": LLM_MODEL,
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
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
# 5. MAIN
# ==========================================

def main():
    # Optional: python test_rag_handbook.py "your question here"
    question = " ".join(sys.argv[1:]).strip() or DEFAULT_QUESTION

    client = chromadb.PersistentClient(path=CHROMA_PATH)
    collection = client.get_collection(name=COLLECTION_NAME)

    print("Student question:")
    print(question)

    # ------------------------------------------
    # 5a. Convert the question into an embedding
    # ------------------------------------------
    try:
        question_embedding = create_embedding(question)
    except requests.exceptions.ConnectionError:
        print("\nCould not reach Ollama. Is it running? (try: ollama serve)")
        return

    # ------------------------------------------
    # 5b. Retrieve the most relevant passages
    # ------------------------------------------
    results = collection.query(
        query_embeddings=[question_embedding],
        n_results=N_RESULTS,
        include=["documents", "metadatas", "distances"],
    )

    context_parts = []
    first_label = None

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
        print(f"\nResult {i}  [{label}]  (distance: {distance:.3f})")
        print(document)
        print("-" * 60)

        context_parts.append(f"[{label}]\n{document}")

        if first_label is None:
            first_label = label

    if first_label is None:
        print("\nNo passages were retrieved.")
        return

    context = "\n\n".join(context_parts)

    # ------------------------------------------
    # 5c. Ask Gemma to answer from those passages
    # ------------------------------------------
    print(f"\nGenerating answer using {LLM_MODEL}...")

    answer = ask_llm(question, context, first_label)

    # ------------------------------------------
    # 5d. Show the answer
    # ------------------------------------------
    print("\nAI-generated answer:")
    print(answer)

    # Safety check: warn if Gemma copied placeholder text instead of a real name.
    if "document name" in answer.lower():
        print("\n[WARNING] The answer still contains placeholder source text.")


if __name__ == "__main__":
    main()