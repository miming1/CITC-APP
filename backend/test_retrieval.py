
import requests
import chromadb

OLLAMA_EMBED_URL = "http://localhost:11434/api/embed"
EMBEDDING_MODEL = "nomic-embed-text"

CHROMA_PATH = "./chroma_citc"
COLLECTION_NAME = "citc_knowledge"


def create_embedding(text):
    response = requests.post(
        OLLAMA_EMBED_URL,
        json={
            "model": EMBEDDING_MODEL,
            "input": text
        },
        timeout=120
    )
    response.raise_for_status()
    return response.json()["embeddings"][0]


# Connect to the existing ChromaDB collection
client = chromadb.PersistentClient(path=CHROMA_PATH)
collection = client.get_collection(name=COLLECTION_NAME)

# Test question
question = "What are the requirements and procedures for applying for a leave of absence?"

print("Student question:")
print(question)

# Convert the question into an embedding
question_embedding = create_embedding(question)

# Search for the five most relevant chunks
results = collection.query(
    query_embeddings=[question_embedding],
    n_results=5,
    include=["documents", "metadatas", "distances"]
)

print("\nRetrieved information:")

for i in range(len(results["documents"][0])):
    document = results["documents"][0][i]
    metadata = results["metadatas"][0][i]
    distance = results["distances"][0][i]

    print(f"\nResult {i + 1}")
    print("Page:", metadata.get("page", "N/A"))
    print("Distance:", distance)
    print("Content:")
    print(document)
    print("-" * 60)