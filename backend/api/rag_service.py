
import re
from pathlib import Path

import chromadb
import requests
from django.conf import settings


# ==========================================
# 1. SETTINGS
# ==========================================

OLLAMA_EMBED_URL = "http://localhost:11434/api/embed"
OLLAMA_CHAT_URL = "http://localhost:11434/api/chat"

EMBEDDING_MODEL = "nomic-embed-text"
LLM_MODEL = "gemma3:4b"

# Use Django's backend directory instead of a relative path.
CHROMA_PATH = str(Path(settings.BASE_DIR) / "chroma_citc")
COLLECTION_NAME = "citc_knowledge_v2"

CANDIDATES = 20
N_RESULTS = 6
N_FALLBACK = 5

FOCUS_BEFORE = 120
FOCUS_AFTER = 1000

NUM_CTX = 8192
TEMPERATURE = 0.1

OFFICIAL_SOURCE = "USTP Student Handbook 2023"

NO_ANSWER = (
    "I couldn't find that in the official CITC documents. "
    "Please ask the Dean's Office or your department office."
)

# ChromaDB connection is initialized only when needed.
_collection = None


# ==========================================
# 2. GEMMA SYSTEM PROMPT
# ==========================================

def build_system_prompt():
    return """You are the CITC Academic Procedure Assistant for the College of
Information Technology and Computing at USTP. Answer using ONLY the SOURCE text
provided with the question.

The SOURCE is a set of passages. Each starts with a label in brackets containing
the document name and page.

RULES

1. If the SOURCE does not contain the answer, reply exactly:
   "I couldn't find that in the official CITC documents. Please ask the Dean's Office or your department office."

2. Ignore information that is unrelated to the student's question.

3. Organize the answer into ONLY TWO PARTS:

   Part 1, titled "Official policy (Student Handbook):"
   - Include relevant policies, requirements, procedures, and approvals
     from the USTP Student Handbook.
   - Preserve the order of the policy and include every relevant approval,
     including Dean approval.

   Part 2, titled "How departments handle it (interviews):"
   - Include relevant information from ALL department interviews.
   - Do not create a separate part for individual departments.
   - Identify the department when necessary to distinguish its procedure.
   - Do not repeat steps already explained in Part 1 unless the interview
     adds a different detail.

   Leave out a part only if its source has no relevant information.
   Never create a Part 3 or any additional section.

4. Keep office and role titles exactly as written in each source.
   Do not assume that differently named roles refer to the same person.

5. Include every relevant limit and condition stated in the SOURCE, such as
   maximum duration, deadlines, required documents, or fees.

6. Do not repeat the same step within a part.

7. Keep reasons, examples, and background information outside the numbered
   procedure steps.

8. Do not invent names, offices, forms, dates, or numbers.

9. After the two parts, add a short "Requirements:" list and a short "Limits:" list.
   Do not add other sections.

10. Do not include source labels, document names, or page numbers in the answer.
    Sources are added separately.

11. Answer in the language used by the student."""


# ==========================================
# 3. CHROMADB CONNECTION
# ==========================================

def get_collection():
    global _collection

    if _collection is None:
        client = chromadb.PersistentClient(path=CHROMA_PATH)
        _collection = client.get_collection(name=COLLECTION_NAME)

    return _collection


# ==========================================
# 4. EMBEDDINGS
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
# 5. ASK GEMMA
# ==========================================

def ask_llm(question, context):
    user_message = f"SOURCE:\n{context}\n\nQUESTION:\n{question}"

    response = requests.post(
        OLLAMA_CHAT_URL,
        json={
            "model": LLM_MODEL,
            "messages": [
                {
                    "role": "system",
                    "content": build_system_prompt()
                },
                {
                    "role": "user",
                    "content": user_message
                }
            ],
            "stream": False,
            "options": {
                "num_ctx": NUM_CTX,
                "temperature": TEMPERATURE
            }
        },
        timeout=300
    )

    response.raise_for_status()

    return response.json()["message"]["content"]


# ==========================================
# 6. TEXT HELPERS
# ==========================================

def tokenize(text):
    return re.findall(
        r"[a-z0-9']+",
        text.lower().replace("\u2019", "'")
    )


def page_number(page):
    try:
        return int(page)
    except (TypeError, ValueError):
        return 0


# ==========================================
# 7. TOPIC AND PASSAGE FILTERING
# ==========================================

GENERIC_WORDS = {
    "what", "what's", "whats", "are", "is", "was", "be", "the", "a", "an",
    "and", "or", "of", "for", "to", "in", "on", "at", "by", "with", "from",
    "as", "it", "its", "this", "that", "these", "those", "there", "any",
    "how", "do", "does", "did", "can", "could", "should", "would", "will",
    "i", "my", "me", "we", "our", "you", "your", "if", "when", "where",
    "which", "who", "please", "tell", "about", "need", "needs", "needed",
    "want", "wants", "get", "getting", "student", "students",
    "apply", "applying", "applied", "application", "applications",
    "requirement", "requirements", "require", "requires", "required",
    "procedure", "procedures", "process", "processes", "step", "steps",
    "submit", "submitting",
}

PROCEDURE_PATTERN = re.compile(
    r"\b(?:"
    r"loa form|application form|"
    r"registrar|department chair|department head|chairman|dean|"
    r"submit(?:s|ted|ting)?|procure(?:s|d|ment)?|"
    r"sign(?:s|ed|ing)?|approv(?:e|es|ed|al|ing)|"
    r"maximum|inform(?:s|ed|ing)?|"
    r"must apply|apply through|"
    r"explains? (?:the )?reason|reason for (?:the )?leave"
    r")\b",
    re.IGNORECASE,
)

PROCEDURE_QUESTION_PATTERN = re.compile(
    r"\b(?:procedure|procedures|process|steps?|requirements?|"
    r"apply|applying|application|how to)\b",
    re.IGNORECASE,
)


def build_topic_pattern(question):
    words = [
        word for word in tokenize(question)
        if word not in GENERIC_WORDS
    ]

    if not words or len(words) > 4:
        return None

    parts = [re.escape(word) + r"\w*" for word in words]

    pattern = r"\b" + r"\W+(?:\w+\W+){0,2}?".join(parts)

    return re.compile(pattern, re.IGNORECASE)


def focus_on_topic(text, pattern):
    match = pattern.search(text)

    if not match:
        return text

    start = max(0, match.start() - FOCUS_BEFORE)

    if start > 0:
        space = text.find(" ", start)

        if space != -1 and space < match.start():
            start = space + 1

    end = len(text)
    cut_by_length = False

    remaining_text = text[match.end():]

    next_chapter = re.search(
        r"\bChapter\s+\d+\.",
        remaining_text,
        re.IGNORECASE
    )

    if next_chapter:
        end = match.end() + next_chapter.start()

    if match.start() + FOCUS_AFTER < end:
        end = match.start() + FOCUS_AFTER
        cut_by_length = True

    snippet = text[start:end].strip()

    if cut_by_length and " " in snippet:
        snippet = snippet.rsplit(" ", 1)[0]

    if start > 0:
        snippet = "... " + snippet

    if end < len(text):
        snippet += " ..."

    return snippet


def select_passages(question, candidates):
    topic_pattern = build_topic_pattern(question)

    if not topic_pattern:
        return (
            candidates[:N_FALLBACK],
            candidates[N_FALLBACK:],
            None
        )

    is_procedure_question = bool(
        PROCEDURE_QUESTION_PATTERN.search(question)
    )

    matches = []

    for candidate in candidates:
        text = candidate["text"]

        if not topic_pattern.search(text):
            continue

        focused_text = focus_on_topic(text, topic_pattern)

        if (
            is_procedure_question
            and not PROCEDURE_PATTERN.search(focused_text)
        ):
            continue

        matches.append(candidate)

    kept = matches[:N_RESULTS]
    skipped = [
        candidate for candidate in candidates
        if candidate not in kept
    ]

    return kept, skipped, topic_pattern


def reading_order(passages):
    return sorted(
        passages,
        key=lambda candidate: (
            candidate["source"] != OFFICIAL_SOURCE,
            candidate["source"],
            page_number(candidate["page"])
        )
    )


# ==========================================
# 8. MAIN RAG SERVICE FUNCTION
# ==========================================

def ask_question(question):

    question = question.strip()

    if not question:
        raise ValueError("Question cannot be empty.")

    # Get ChromaDB collection.
    collection = get_collection()

    if collection.count() == 0:
        raise RuntimeError("The ChromaDB collection is empty.")

    # Embed the student's question.
    question_embedding = create_embedding(question)

    # Retrieve candidate passages.
    results = collection.query(
        query_embeddings=[question_embedding],
        n_results=min(CANDIDATES, collection.count()),
        include=["documents", "metadatas", "distances"]
    )

    candidates = []

    documents = results.get("documents", [[]])[0]
    metadatas = results.get("metadatas", [[]])[0]
    distances = results.get("distances", [[]])[0]

    for document, metadata, distance in zip(
        documents,
        metadatas,
        distances
    ):
        metadata = metadata or {}

        source = metadata.get("source", "Unknown source")
        page = metadata.get("page", "?")

        candidates.append({
            "text": document or "",
            "source": source,
            "page": page,
            "label": f"{source}, page {page}",
            "distance": distance
        })

    # Check whether anything was retrieved.
    if not candidates:
        return {
            "answer": NO_ANSWER,
            "sources": []
        }

    # Filter passages based on the question.
    kept, skipped, topic_pattern = select_passages(
        question,
        candidates
    )

    if not kept:
        return {
            "answer": NO_ANSWER,
            "sources": []
        }

    # Focus on the relevant topic.
    if topic_pattern:
        for candidate in kept:
            candidate["text"] = focus_on_topic(
                candidate["text"],
                topic_pattern
            )

    # Arrange official handbook passages first.
    kept = reading_order(kept)

    # Prepare context for Gemma.
    context_parts = []

    for candidate in kept:
        context_parts.append(
            f"[{candidate['label']}]\n{candidate['text']}"
        )

    context = "\n\n".join(context_parts)

    # Generate the answer.
    answer = ask_llm(question, context).strip()

    # Prepare source information for Django.
    sources = [
        {
            "document": candidate["source"],
            "page": candidate["page"],
            "label": candidate["label"]
        }
        for candidate in kept
    ]

    return {
        "answer": answer,
        "sources": sources
    }
