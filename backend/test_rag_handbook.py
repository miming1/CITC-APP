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

# How many passages are pulled from ChromaDB before filtering.
CANDIDATES = 20

# Most passages handed to Gemma when the topic filter applies.
N_RESULTS = 6

# Passages handed to Gemma when the topic filter does NOT apply
# (the question has no clear topic, or too few passages match it).
N_FALLBACK = 5

# The topic filter is only used if at least this many passages match it.
MIN_TOPIC_MATCHES = 2

# Gemma's "desk size". Too small and the oldest text gets cut off.
NUM_CTX = 8192

# Low = consistent and factual.
TEMPERATURE = 0.1

# Passages from this source are shown to Gemma first (official policy).
OFFICIAL_SOURCE = "USTP Student Handbook 2023"

# The documents use different words for what looks like the same role
# (the handbook says "Department Chair", the interviews say "Chairman"
# and "department head"). VERIFY this with your advisor / the interviewees.
# If it turns out to be wrong, set it to "" to switch it off.
TITLE_GLOSSARY = (
    "In these documents, \"Department Chair\", \"Chairman\", and "
    "\"Department Head\" all refer to the same role."
)

# A line of the answer is credited to a passage when at least this share
# of its word pairs appear in that passage.
ATTRIBUTION_THRESHOLD = 0.5

DEFAULT_QUESTION = (
    "What are the requirements and procedures "
    "for applying for a leave of absence?"
)

# Words that describe the TYPE of question, not its topic. They are removed
# so that only the topic words remain (for example "leave" and "absence").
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
2. Some passages may not be about the question, or may contain other procedures
   (for example a different request listed in the same passage). Ignore anything
   that is not about the question.
3. The USTP Student Handbook is the official policy. The interview documents describe
   how each department handles the process. Combine them into ONE list of steps. If
   they differ, say so briefly and treat the handbook as the official rule.
4. Include every step and every approval named in the SOURCE, in order, including
   approval by the Dean when a passage says so.
5. {glossary}
6. Include every limit and condition in the SOURCE (maximum duration, deadlines,
   required documents, fees).
7. Mention each step once. If two passages describe the same step in different
   words (for example getting the form from the Registrar, or the Department Chair
   signing), write that step only one time.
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
# 5. TEXT HELPERS
# ==========================================

def tokenize(text):
    """Lowercase words only (no punctuation)."""
    return re.findall(r"[a-z0-9']+", text.lower().replace("\u2019", "'"))


def bigrams(words):
    """Every pair of neighbouring words."""
    return {(words[i], words[i + 1]) for i in range(len(words) - 1)}


def page_number(page):
    return page if isinstance(page, int) else 0


# ==========================================
# 6. PICK THE PASSAGES THAT ARE ABOUT THE TOPIC
# ==========================================

def build_topic_pattern(question):
    """
    Removes the generic words from the question and keeps the topic words.
    "...applying for a leave of absence?" -> "leave", "absence"
    The pattern matches those words close together, in order, so
    "leave of absence" matches but "...not leave the classroom ... absence" doesn't.
    Returns None when the question has no clear topic.
    """
    words = [w for w in tokenize(question) if w not in GENERIC_WORDS]

    if not words or len(words) > 4:
        return None

    parts = [re.escape(w) + r"\w*" for w in words]
    pattern = r"\b" + r"\W+(?:\w+\W+){0,2}?".join(parts)

    return re.compile(pattern, re.IGNORECASE)


def select_passages(question, candidates):
    """
    Returns (kept, skipped, filter_used).
    With a clear topic, only passages that mention it are kept. Otherwise it
    falls back to the closest passages by distance, like before.
    """
    pattern = build_topic_pattern(question)

    if pattern:
        matches = [c for c in candidates if pattern.search(c["text"])]

        if len(matches) >= MIN_TOPIC_MATCHES:
            kept = matches[:N_RESULTS]
            skipped = [c for c in candidates if c not in kept]
            return kept, skipped, True

    return candidates[:N_FALLBACK], candidates[N_FALLBACK:], False


def reading_order(passages):
    """Official policy first, then the other documents, each in page order."""
    return sorted(
        passages,
        key=lambda c: (
            c["source"] != OFFICIAL_SOURCE,
            c["source"],
            page_number(c["page"]),
        ),
    )


# ==========================================
# 7. FIND WHICH PASSAGES THE ANSWER CAME FROM
# ==========================================

def find_sources(answer, passages):
    """
    Each line of the answer is credited to the ONE passage it matches best
    (by shared word pairs). Names and pages come from the real metadata, so
    they can never be made up. If two passages tie (text repeated by the
    overlap), the earlier page wins.
    """
    passage_pairs = [bigrams(tokenize(p["text"])) for p in passages]
    sources = []

    for line in answer.splitlines():
        # Remove list markers such as "1." or "*" or "-".
        line = re.sub(r"^\s*(?:[-*\u2022\u25cf]|\d+[.)])\s*", "", line)

        words = tokenize(line)

        # Headings like "Requirements:" and tiny fragments carry no source.
        if len(words) < 4:
            continue

        line_pairs = bigrams(words)

        scores = [len(line_pairs & pairs) / len(line_pairs) for pairs in passage_pairs]

        best = max(
            range(len(passages)),
            key=lambda i: (scores[i], -page_number(passages[i]["page"])),
        )

        if scores[best] >= ATTRIBUTION_THRESHOLD:
            label = passages[best]["label"]

            if label not in sources:
                sources.append(label)

    return sources


# ==========================================
# 8. MAIN
# ==========================================

def main():
    # Optional: python test_rag_handbook.py "your question here"
    question = " ".join(sys.argv[1:]).strip() or DEFAULT_QUESTION

    client = chromadb.PersistentClient(path=CHROMA_PATH)
    collection = client.get_collection(name=COLLECTION_NAME)

    print("Student question:")
    print(question)

    # ------------------------------------------
    # 8a. Convert the question into an embedding
    # ------------------------------------------
    try:
        question_embedding = create_embedding(question)
    except requests.exceptions.ConnectionError:
        print("\nCould not reach Ollama. Is it running? (try: ollama serve)")
        return

    # ------------------------------------------
    # 8b. Pull candidate passages from ChromaDB
    # ------------------------------------------
    results = collection.query(
        query_embeddings=[question_embedding],
        n_results=CANDIDATES,
        include=["documents", "metadatas", "distances"],
    )

    candidates = []

    for document, metadata, distance in zip(
        results["documents"][0],
        results["metadatas"][0],
        results["distances"][0],
    ):
        source = metadata.get("source", "Unknown source")
        page = metadata.get("page", "?")

        candidates.append({
            "text": document,
            "source": source,
            "page": page,
            "label": f"{source}, page {page}",
            "distance": distance,
        })

    if not candidates:
        print("\nNo passages were retrieved.")
        return

    # ------------------------------------------
    # 8c. Keep the passages that are about the topic
    # ------------------------------------------
    kept, skipped, filter_used = select_passages(question, candidates)
    kept = reading_order(kept)

    print(
        "\nTopic filter: "
        + ("ON (only passages that mention the topic)" if filter_used
           else "OFF (using the closest passages by distance)")
    )

    print("\nPassages given to Gemma:")
    print("=" * 60)

    context_parts = []

    for i, c in enumerate(kept, start=1):
        # Lower distance = closer match to the question.
        print(f"\nPassage {i}  [{c['label']}]  (distance: {c['distance']:.3f})")
        print(c["text"])
        print("-" * 60)

        context_parts.append(f"[{c['label']}]\n{c['text']}")

    print("\nSkipped (not about the topic):")
    for c in skipped[:8]:
        print(f"- [{c['label']}] (distance: {c['distance']:.3f})")

    context = "\n\n".join(context_parts)

    # ------------------------------------------
    # 8d. Ask Gemma to answer from those passages
    # ------------------------------------------
    print(f"\nGenerating answer using {LLM_MODEL}...")

    answer = ask_llm(question, context).strip()

    # ------------------------------------------
    # 8e. Show the answer with a verified source line
    # ------------------------------------------
    print("\nAI-generated answer:")
    print(answer)

    if "couldn't find that" in answer.lower():
        return

    sources = find_sources(answer, kept)

    if sources:
        print("\nSource: " + ", ".join(f"({s})" for s in sources))
    else:
        print("\n[WARNING] Could not match the answer to any passage.")


if __name__ == "__main__":
    main()