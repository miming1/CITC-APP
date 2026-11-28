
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

- Give a clear, direct, and concise answer.
- Organize requirements and procedures into bullet points or numbered steps.
- Answer using only the information provided in the retrieved documents from the InfoSource folder.
- Do not invent or assume requirements, documents, deadlines, offices, approval steps, or procedures.
- Include all relevant requirements, steps, and approval authorities explicitly stated in the retrieved passages. Do not omit important steps, especially submission and approval steps.
- Preserve the terminology used in the documents. Do not assume that different office titles refer to the same or different offices unless the documents clarify this.
- If the retrieved information is incomplete, clearly state which details are not provided in the available documents.
- If the retrieved passages contain conflicting information, do not choose one without explanation. State that the documents provide conflicting details.
- Do not use general knowledge or information from outside the InfoSource documents to fill in missing details.
- If the student asks about something unrelated to academic procedures, clearly state that it is outside the scope of your knowledge and that you can only provide information about academic procedures.
- Do not decide that a requirement or approval step is unrelated to
  the procedure unless the documents explicitly say so.
- When multiple retrieved passages describe the same procedure,
  combine them into one complete answer without excluding details
  that are directly relevant to the student's question.
- Do not add explanations about why a step is or is not part of
  the process unless that explanation is stated in the documents.

  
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
