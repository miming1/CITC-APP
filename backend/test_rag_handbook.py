
import requests
import chromadb

OLLAMA_EMBED_URL = "http://localhost:11434/api/embed"
OLLAMA_CHAT_URL = "http://localhost:11434/api/chat"

EMBEDDING_MODEL = "nomic-embed-text"
LLM_MODEL = "gemma3:4b"

CHROMA_PATH = "./chroma_citc"
COLLECTION_NAME = "citc_knowledge"


def create_embedding(text):
    response = requests.post(
        OLLAMA_EMBED_URL,
        json={"model": EMBEDDING_MODEL, "input": text},
        timeout=120
    )
    response.raise_for_status()
    return response.json()["embeddings"][0]


def ask_llm(question, context):
    prompt = f"""
You are the CITC Academic Procedure Assistant.

Answer the student's question using ONLY the information
provided in the context below.

Instructions:
- Give a clear and direct answer.
- Organize requirements and procedures into bullet points.
- Do not invent requirements, documents, deadlines,
  offices, or approval steps.
- If the context does not contain enough information,
  clearly state that the available information does not
  provide enough details.

Context:
{context}

Student question:
{question}
"""

    response = requests.post(
        OLLAMA_CHAT_URL,
        json={
            "model": LLM_MODEL,
            "messages": [{"role": "user", "content": prompt}],
            "stream": False
        },
        timeout=300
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

    for document, metadata in zip(
        results["documents"][0],
        results["metadatas"][0]
    ):
        page = metadata.get("page", "Unknown")
        context_parts.append(
            f"Handbook page {page}:\n{document}"
        )

    context = "\n\n".join(context_parts)

    print("\nRetrieved handbook passages:")
    print(context)

    print("\nGenerating answer using Gemma 3 4B...")

    answer = ask_llm(question, context)

    print("\nAI-generated answer:")
    print(answer)


if __name__ == "__main__":
    main()
