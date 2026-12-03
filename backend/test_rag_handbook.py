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

# Number of passages retrieved from ChromaDB before filtering.
CANDIDATES = 20

# Maximum passages sent to Gemma after filtering.
N_RESULTS = 6

# Used only when the question has no clear topic.
N_FALLBACK = 5

# Context window around the first topic mention in a passage.
FOCUS_BEFORE = 120
FOCUS_AFTER = 1000

NUM_CTX = 8192
TEMPERATURE = 0.1

# Official handbook passages are placed before interview passages.
OFFICIAL_SOURCE = "USTP Student Handbook 2023"

# Minimum word-pair overlap used when matching answer lines to sources.
ATTRIBUTION_THRESHOLD = 0.5

DEFAULT_QUESTION = (
    "What are the requirements and procedures "
    "for applying for a leave of absence?"
)

# Words describing the question rather than its topic.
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

# Evidence that a passage contains an actual application policy or procedure.
# Deliberately does not include broad words such as "student" or "residency",
# which can appear in unrelated passages that only mention LOA in passing.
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

# Detect questions asking for a process, steps, requirements, or application.
PROCEDURE_QUESTION_PATTERN = re.compile(
    r"\b(?:procedure|procedures|process|steps?|requirements?|"
    r"apply|applying|application|how to)\b",
    re.IGNORECASE,
)


# ==========================================
# 2. INSTRUCTIONS FOR GEMMA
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
3. Organize the answer into these parts when the sources support them:

   Part 1, titled "Official policy (Student Handbook):"
   - List the relevant policy steps and approvals stated in the USTP Student Handbook.
   - Preserve the order of the policy and include every approval, including Dean approval.

   Part 2, titled "How departments handle it (interviews):"
   - List relevant steps described in department interviews.
   - Do not repeat a step already stated in Part 1 unless the interview adds a detail.

   Leave out a part if the SOURCE has no relevant information for it.
4. Keep office and role titles exactly as written in each source. Do not assume
   that differently named roles refer to the same person.
5. Include every relevant limit and condition stated in the SOURCE, such as
   maximum duration, deadlines, required documents, or fees.
6. Do not repeat the same step within a part.
7. Keep reasons, examples, and background information outside the numbered
   procedure steps.
8. Do not invent names, offices, forms, dates, or numbers.
9. After the parts, add a short "Requirements:" list and a short "Limits:" list.
   Do not add other sections.
10. Do not include source labels, document names, or page numbers in the answer.
    Sources are added separately.
11. Answer in the language used by the student."""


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
            "options": {
                "num_ctx": NUM_CTX,
                "temperature": TEMPERATURE,
            },
        },
        timeout=300,
    )
    response.raise_for_status()
    return response.json()["message"]["content"]


# ==========================================
# 5. TEXT HELPERS
# ==========================================

def tokenize(text):
    """Return lowercase words without punctuation."""
    return re.findall(r"[a-z0-9']+", text.lower().replace("\u2019", "'"))


def bigrams(words):
    """Return neighbouring word pairs."""
    return {
        (words[i], words[i + 1])
        for i in range(len(words) - 1)
    }


def page_number(page):
    """Convert page metadata to an integer for sorting."""
    try:
        return int(page)
    except (TypeError, ValueError):
        return 0


# ==========================================
# 6. TOPIC AND PASSAGE FILTERING
# ==========================================

def build_topic_pattern(question):
    """
    Remove generic question words and keep the topic words.

    Example:
    "What are the requirements for a leave of absence?"
    becomes a pattern matching "leave of absence".
    """
    words = [
        word for word in tokenize(question)
        if word not in GENERIC_WORDS
    ]

    if not words or len(words) > 4:
        return None

    # Allow word endings such as "approved" or "applications".
    parts = [re.escape(word) + r"\w*" for word in words]
    pattern = r"\b" + r"\W+(?:\w+\W+){0,2}?".join(parts)

    return re.compile(pattern, re.IGNORECASE)


def focus_on_topic(text, pattern):
    """
    Keep a readable window around the first topic mention.
    Stop at the next chapter heading so unrelated chapter text is not included.
    """
    match = pattern.search(text)

    if not match:
        return text

    start = max(0, match.start() - FOCUS_BEFORE)

    # Start at a word boundary.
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
        re.IGNORECASE,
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
    """
    Returns (kept, skipped, pattern_used).

    For procedure questions, a passage must:
    1. Mention the requested topic.
    2. Contain evidence of an actual policy or procedure near that mention.

    For questions without a clear topic, use the closest ChromaDB results.
    """
    topic_pattern = build_topic_pattern(question)

    if not topic_pattern:
        return (
            candidates[:N_FALLBACK],
            candidates[N_FALLBACK:],
            None,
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

        if is_procedure_question and not PROCEDURE_PATTERN.search(focused_text):
            continue

        matches.append(candidate)

    # Do not send unrelated fallback passages if a clear topic was identified
    # but no relevant passages were found.
    kept = matches[:N_RESULTS]
    skipped = [c for c in candidates if c not in kept]

    return kept, skipped, topic_pattern


def reading_order(passages):
    """Place official handbook passages first, then sort by source and page."""
    return sorted(
        passages,
        key=lambda candidate: (
            candidate["source"] != OFFICIAL_SOURCE,
            candidate["source"],
            page_number(candidate["page"]),
        ),
    )


# ==========================================
# 7. MATCH ANSWER LINES TO THEIR SOURCES
# ==========================================

def find_sources(answer, passages):
    """
    Match each answer line to the passage with the greatest word-pair overlap.
    Source names and page numbers are taken from ChromaDB metadata.
    """
    if not passages:
        return []

    passage_pairs = [
        bigrams(tokenize(passage["text"]))
        for passage in passages
    ]
    sources = []

    for line in answer.splitlines():
        if line.strip().endswith(":"):
            continue

        # Remove list markers such as "1.", "*", or "-".
        line = re.sub(
            r"^\s*(?:[-*•●]|\d+[.)])\s*",
            "",
            line,
        )

        words = tokenize(line)

        if len(words) < 4:
            continue

        line_pairs = bigrams(words)

        if not line_pairs:
            continue

        scores = [
            len(line_pairs & pairs) / len(line_pairs)
            for pairs in passage_pairs
        ]

        best_index = max(
            range(len(passages)),
            key=lambda i: (
                scores[i],
                -page_number(passages[i]["page"]),
            ),
        )

        if scores[best_index] >= ATTRIBUTION_THRESHOLD:
            label = passages[best_index]["label"]

            if label not in sources:
                sources.append(label)

    return sources


# ==========================================
# 8. MAIN
# ==========================================

def main():
    # Optional:
    # python test_rag_handbook.py "your question here"
    question = " ".join(sys.argv[1:]).strip() or DEFAULT_QUESTION

    try:
        client = chromadb.PersistentClient(path=CHROMA_PATH)
        collection = client.get_collection(name=COLLECTION_NAME)
    except Exception as error:
        print(f"\nCould not open the ChromaDB collection: {error}")
        return

    print("Student question:")
    print(question)

    # ------------------------------------------
    # 8a. Embed the question
    # ------------------------------------------
    try:
        question_embedding = create_embedding(question)
    except requests.exceptions.ConnectionError:
        print("\nCould not reach Ollama. Is it running? (try: ollama serve)")
        return
    except requests.exceptions.RequestException as error:
        print(f"\nCould not create the question embedding: {error}")
        return

    # ------------------------------------------
    # 8b. Retrieve candidate passages
    # ------------------------------------------
    try:
        results = collection.query(
            query_embeddings=[question_embedding],
            n_results=CANDIDATES,
            include=["documents", "metadatas", "distances"],
        )
    except Exception as error:
        print(f"\nChromaDB retrieval failed: {error}")
        return

    candidates = []

    documents = results.get("documents", [[]])[0]
    metadatas = results.get("metadatas", [[]])[0]
    distances = results.get("distances", [[]])[0]

    for document, metadata, distance in zip(
        documents,
        metadatas,
        distances,
    ):
        metadata = metadata or {}
        source = metadata.get("source", "Unknown source")
        page = metadata.get("page", "?")

        candidates.append({
            "text": document or "",
            "source": source,
            "page": page,
            "label": f"{source}, page {page}",
            "distance": distance,
        })

    if not candidates:
        print("\nNo passages were retrieved.")
        return

    # ------------------------------------------
    # 8c. Filter passages
    # ------------------------------------------
    kept, skipped, topic_pattern = select_passages(
        question,
        candidates,
    )

    if not kept:
        print("\nTopic filter: ON")
        print("No relevant passages were found among the retrieved candidates.")
        print("\nSkipped (not about the topic):")

        for candidate in skipped[:8]:
            print(
                f"- [{candidate['label']}] "
                f"(distance: {candidate['distance']:.3f})"
            )

        print(
            "\nThe assistant cannot answer reliably from the retrieved "
            "passages. Try improving retrieval or checking the source documents."
        )
        return

    if topic_pattern:
        for candidate in kept:
            candidate["text"] = focus_on_topic(
                candidate["text"],
                topic_pattern,
            )

    kept = reading_order(kept)

    print(
        "\nTopic filter: "
        + (
            "ON (topic match plus relevant policy/procedure evidence)"
            if topic_pattern
            else "OFF (using the closest passages by distance)"
        )
    )

    print("\nPassages given to Gemma:")
    print("=" * 60)

    context_parts = []

    for index, candidate in enumerate(kept, start=1):
        print(
            f"\nPassage {index} [{candidate['label']}] "
            f"(distance: {candidate['distance']:.3f})"
        )
        print(candidate["text"])
        print("-" * 60)

        context_parts.append(
            f"[{candidate['label']}]\n{candidate['text']}"
        )

    print("\nSkipped (not about the topic):")

    for candidate in skipped[:8]:
        print(
            f"- [{candidate['label']}] "
            f"(distance: {candidate['distance']:.3f})"
        )

    context = "\n\n".join(context_parts)

    # ------------------------------------------
    # 8d. Generate the answer
    # ------------------------------------------
    print(f"\nGenerating answer using {LLM_MODEL}...")

    try:
        answer = ask_llm(question, context).strip()
    except requests.exceptions.ConnectionError:
        print("\nCould not reach Ollama. Is it running?")
        return
    except requests.exceptions.RequestException as error:
        print(f"\nGemma request failed: {error}")
        return

    # ------------------------------------------
    # 8e. Display answer and matched sources
    # ------------------------------------------
    print("\nAI-generated answer:")
    print(answer)

    if "couldn't find that" in answer.lower():
        return

    sources = find_sources(answer, kept)

    if sources:
        print(
            "\nSource: "
            + ", ".join(f"({source})" for source in sources)
        )
    else:
        print("\n[WARNING] Could not match the answer to any passage.")


if __name__ == "__main__":
    main()