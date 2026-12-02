import requests
import chromadb

OLLAMA_EMBED_URL = "http://localhost:11434/api/embed"
OLLAMA_CHAT_URL = "http://localhost:11434/api/chat"

EMBEDDING_MODEL = "nomic-embed-text"
LLM_MODEL = "gemma3:4b"

CHROMA_PATH = "./chroma_citc"
COLLECTION_NAME = "citc_knowledge_v2"

SYSTEM_PROMPT = """You are the CITC Academic Procedure Assistant for the College of
Information Technology and Computing at USTP. Answer using ONLY the SOURCE text
provided with the question.

Each passage in the SOURCE starts with a label like [Document name, page N].

RULES
1. If the SOURCE does not contain the answer, reply exactly: "I couldn't find that
   in the official CITC documents. Please ask the Dean's Office or your department office."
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
9. After every step, requirement, or limit, cite where it came from in this exact
   format: (Document name, page N). Copy the document name and page number from the
   passage label. Never cite a document or page that is not in the SOURCE.
10. End the answer with a "Sources:" line listing each document and page you used."""


def create_embedding(text):
    response = requests.post(
        OLLAMA_EMBED_URL,
        json={"model": EMBEDDING_MODEL, "input": text},
        timeout=120
    )
    response.raise_for_status()
    return response.json()["embeddings"][0]


def ask_llm(question, context):
    response = requests.post(
        OLLAMA_CHAT_URL,
        json={
            "model": LLM_MODEL,
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": f"SOURCE:\n{context}\n\nQUESTION:\n{question}"},
            ],
            "stream": False,
            "options": {"num_ctx": 8192, "temperature": 0.1},
        },
        timeout=300,
    )
    response.raise_for_status()
    return response.json()["message"]["content"]


def main():
    client = chromadb.PersistentClient(path=CHROMA_PATH)
    collection = client.get_collection(name=COLLECTION_NAME)

    question = (
        "What are the requirements and procedures "
        "for applying for a leave of absence?"
    )

    print("Student question:")
    print(question)

    question_embedding = create_embedding(question)

    results = collection.query(
        query_embeddings=[question_embedding],
        n_results=5,
        include=["documents", "metadatas"]
    )

    context_parts = []
    retrieved_sources = []

    for document, metadata in zip(
        results["documents"][0],
        results["metadatas"][0]
    ):
        source = metadata.get("source", "Unknown source")
        page = metadata.get("page", "?")
        context_parts.append(f"[{source}, page {page}]\n{document}")

        label = f"{source}, page {page}"
        if label not in retrieved_sources:
            retrieved_sources.append(label)

    context = "\n\n".join(context_parts)

    print("\nRetrieved passages:")
    print(context)

    print("\nGenerating answer using Gemma 3 4B...")

    answer = ask_llm(question, context)

    print("\nAI-generated answer:")
    print(answer)

    # Printed by the code (not the LLM), so it is always accurate.
    print("\nRetrieved from:")
    for label in retrieved_sources:
        print(f"- {label}")


if __name__ == "__main__":
    main()