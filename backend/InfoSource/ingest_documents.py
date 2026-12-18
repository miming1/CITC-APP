import re
from pathlib import Path

import requests
import chromadb
from pypdf import PdfReader


# ==========================================
# 1. DOCUMENTS TO INGEST
# ==========================================

# Add new PDF documents to this list.
# Each document must have a unique source_key.

PDF_DOCUMENTS = [
    {
        "path": "InfoSource/Student-Handbook-2023-Edition-(released-08302023).pdf",
        "name": "USTP Student Handbook 2023",
        "source_key": "student_handbook_2023"
    },

    {
        "path": "InfoSource/INTERVIEW DS AND TCM.pdf",
        "name": "DS and TCM Interview",
        "source_key": "ds_tcm_interview"
    },

    {
        "path": "InfoSource/IT DEPARTMENT INTERVIEW.pdf",
        "name": "IT Dept. Interview",
        "source_key": "it_dept_interview"
    },

    {
        "path": "InfoSource/05132026-USTP SYSTEM - ACADEMIC CALENDARS AY 2026-2027 CN 26-O-4428.pdf",
        "name": "Academic Calendars 2026-2027",
        "source_key": "academic_calendars_2026_2027"
    },

    # follow format above when adding new docs, creation of source_key will be done by me and should be unique.
     #rules for srcKy creation:
       # Use lowercase letters.
        # Replace spaces with underscores (_).
         # Avoid special characters.
]


# ==========================================
# 2. CONFIGURATION
# ==========================================

OLLAMA_EMBED_URL = "http://localhost:11434/api/embed"
EMBEDDING_MODEL = "nomic-embed-text"

CHROMA_PATH = "./chroma_citc"
COLLECTION_NAME = "citc_knowledge_v2"

MAX_CHUNK_SIZE = 1200
BATCH_SIZE = 50

# How much of the previous chunk (or previous page) is repeated at the start
# of the next chunk, so sentences cut at a boundary are not lost.
OVERLAP_CHARS = 250


# ==========================================
# 3. TEXT CLEANING
# ==========================================

def clean_text(text):
    text = text.replace("\x00", "")

    # Collapse ALL whitespace (including line breaks) into single spaces.
    # Some PDFs extract one word per line, which wastes space and weakens
    # the embeddings. The chunking below works on sentences, so line
    # breaks are not needed.
    return re.sub(r"\s+", " ", text).strip()


# ==========================================
# 4. TEXT CHUNKING
# ==========================================

def split_into_chunks(text):
    sentences = re.split(r"(?<=[.!?])\s+", text)

    chunks = []
    current_chunk = ""

    for sentence in sentences:
        sentence = sentence.strip()

        if not sentence:
            continue

        # Handle sentences longer than the chunk limit.
        if len(sentence) > MAX_CHUNK_SIZE:
            if current_chunk:
                chunks.append(current_chunk.strip())
                current_chunk = ""

            words = sentence.split()
            word_chunk = ""

            for word in words:
                if len(word_chunk) + len(word) + 1 > MAX_CHUNK_SIZE:
                    if word_chunk:
                        chunks.append(word_chunk.strip())

                    word_chunk = word
                else:
                    word_chunk += " " + word if word_chunk else word

            if word_chunk:
                chunks.append(word_chunk.strip())

            continue

        # Add sentences until the chunk reaches its limit.
        if len(current_chunk) + len(sentence) + 1 > MAX_CHUNK_SIZE:
            if current_chunk:
                chunks.append(current_chunk.strip())

            current_chunk = sentence

        else:
            current_chunk += " " + sentence if current_chunk else sentence

    if current_chunk:
        chunks.append(current_chunk.strip())

    return chunks


# ==========================================
# 5. OVERLAP BETWEEN CHUNKS AND PAGES
# ==========================================

def tail_of(text, size=OVERLAP_CHARS):
    """Last `size` characters of text, starting at a word boundary."""
    if len(text) <= size:
        return text

    piece = text[-size:]
    space = piece.find(" ")

    return piece[space + 1:] if space != -1 else piece


def add_overlap(chunks, carry):
    """Start each chunk with the end of the chunk (or page) before it."""
    result = []

    for chunk in chunks:
        result.append(f"{carry} {chunk}".strip() if carry else chunk)
        carry = tail_of(chunk)

    return result


# ==========================================
# 6. GENERATE EMBEDDINGS
# ==========================================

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


# ==========================================
# 7. INGEST DOCUMENTS
# ==========================================

def ingest_document(collection, document_info):

    pdf_path = Path(document_info["path"])

    source_name = document_info["name"]
    source_key = document_info["source_key"]

    if not pdf_path.exists():
        print(f"\nFile not found: {pdf_path}")
        return 0

    print(f"\nProcessing: {source_name}")

    reader = PdfReader(str(pdf_path))

    print(f"Total pages: {len(reader.pages)}")

    # Collect the new document records first.
    all_ids = []
    all_documents = []
    all_embeddings = []
    all_metadatas = []

    # End of the previous page, so a sentence that runs across a page
    # break shows up in both chunks.
    previous_page_tail = ""

    for page_number, page in enumerate(reader.pages, start=1):

        extracted_text = page.extract_text() or ""
        cleaned_text = clean_text(extracted_text)

        if not cleaned_text:
            continue

        chunks = split_into_chunks(cleaned_text)
        chunks = add_overlap(chunks, previous_page_tail)

        previous_page_tail = tail_of(cleaned_text)

        for chunk_index, chunk in enumerate(chunks, start=1):

            embedding = create_embedding(chunk)

            document_id = (
                f"{source_key}_page_{page_number}_chunk_{chunk_index}"
            )

            all_ids.append(document_id)
            all_documents.append(chunk)
            all_embeddings.append(embedding)

            all_metadatas.append({
                "source": source_name,
                "source_key": source_key,
                "filename": pdf_path.name,
                "page": page_number,
                "chunk": chunk_index
            })

        print(f"Processed page {page_number}/{len(reader.pages)}")

    # Replace previous records for this document.
    # Other documents in the collection remain untouched.
    collection.delete(
        where={"source_key": source_key}
    )

    # Store records in batches.
    for start in range(0, len(all_ids), BATCH_SIZE):

        end = start + BATCH_SIZE

        collection.add(
            ids=all_ids[start:end],
            documents=all_documents[start:end],
            embeddings=all_embeddings[start:end],
            metadatas=all_metadatas[start:end]
        )

    print(f"Completed: {source_name}")
    print(f"Chunks stored: {len(all_ids)}")

    return len(all_ids)


# ==========================================
# 8. MAIN FUNCTION
# ==========================================

def main():

    client = chromadb.PersistentClient(
        path=CHROMA_PATH
    )

    collection = client.get_or_create_collection(
        name=COLLECTION_NAME
    )

    print("CITC-APP Document Ingestion")
    print("--------------------------------")

    total_processed = 0

    for document_info in PDF_DOCUMENTS:

        processed = ingest_document(
            collection,
            document_info
        )

        total_processed += processed

    print("\n--------------------------------")
    print("DOCUMENT INGESTION COMPLETED")
    print("Newly processed chunks:", total_processed)
    print("Total records in collection:", collection.count())


if __name__ == "__main__":
    main()