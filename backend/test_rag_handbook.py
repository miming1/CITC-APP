
import requests
import chromadb

OLLAMA_EMBED_URL = "http://localhost:11434/api/embed"
OLLAMA_CHAT_URL = "http://localhost:11434/api/chat"

EMBEDDING_MODEL = "nomic-embed-text"
LLM_MODEL = "gemma3:4b"

CHROMA_PATH = "./chroma_citc"
COLLECTION_NAME = "citc_knowledge_v2"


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
- Organize requirements into bullet points and procedures into numbered steps.
- Use only information from the retrieved InfoSource documents.
- Include all relevant details explicitly stated in the retrieved passages.
- Do not invent or assume requirements, documents, deadlines, offices, or approval steps.
- Do not repeat the same requirement or procedure.
- Preserve the office titles and terminology used in the source.
- If different passages use different titles or describe different approval steps, do not assume they refer to the same person or office. Explain that the documents use different terms.
- Do not exclude a relevant approval step unless the documents explicitly say it does not apply.
- If information is incomplete or unclear, state that the retrieved documents do not provide enough details.
- Do not add explanations or conclusions that are not supported by the documents.
- If the question is unrelated to academic procedures, state that it is outside the scope of your knowledge.

  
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
dn
dndndn