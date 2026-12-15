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
N_FALLBACK = 4

# How many passages / how much text each kind of question gets.
# A "what is X?" question needs far less context than a "how do I X?" one,
# and less context means less temptation for Gemma to dump the whole process.
MAX_PASSAGES = {
    "definition": 3,
    "requirements": 5,
    "procedure": 6,
    "general": 4,
}

FOCUS_BEFORE = 120
FOCUS_AFTER_BY_INTENT = {
    "definition": 600,
    "requirements": 900,
    "procedure": 1000,
    "general": 800,
}

NUM_CTX = 8192
TEMPERATURE = 0.1

# Conversation memory sent along with each question.
HISTORY_MESSAGES = 6
HISTORY_CHARS = 500

OFFICIAL_SOURCE = "USTP Student Handbook 2023"

NO_ANSWER = (
    "I couldn't find that in the official CITC documents. "
    "Please ask the Dean's Office or your department office."
)

# After a definition or requirements answer, the bot offers the steps.
# If the student then says "yes", we know exactly what they mean.
OFFER_TEXT = "Want me to walk you through the steps?"
OFFER_MARKER = OFFER_TEXT

# Short forms students use, written as topic words (generic words removed).
# Add more here as you find them in the handbook / interviews.
ABBREVIATIONS = {
    "loa": ["leave", "absence"],
    "ojt": ["job", "training"],
    "tcm": ["technology", "communication", "management"],
    "ds": ["data", "science"],
    "cs": ["computer", "science"],
}

# Ready-made replies for small talk. No search needed, so they are instant.
CANNED_REPLIES = {
    "greeting": (
        "Hi there! I'm the CITC Academic Procedure Assistant. "
        "You can ask me things like \"What is a leave of absence?\" "
        "or \"How do I apply for it?\""
    ),
    "thanks": "You're welcome! Let me know if there's anything else you'd like to know.",
    "goodbye": "Take care! Come back anytime you have a question about CITC procedures.",
    "identity": (
        "I'm the CITC Academic Procedure Assistant. I can explain academic "
        "terms, requirements, and procedures using the USTP Student Handbook "
        "and CITC department interviews. Try asking \"What is LOA?\""
    ),
    "ack": "Got it! Anything else you'd like to know?",
}

# ChromaDB connection is initialized only when needed.
_collection = None


# ==========================================
# 2. INTENT DETECTION (what kind of question is this?)
# ==========================================

GREETING_RE = re.compile(
    r"^\s*(?:hi+|hello+|hey+|hola|yo|kumusta|greetings|"
    r"good\s+(?:morning|afternoon|evening))"
    r"(?:\s+(?:there|po|bot|assistant))?\s*[!.?]*\s*$",
    re.IGNORECASE,
)

THANKS_RE = re.compile(
    r"^\s*(?:ok(?:ay)?[\s,]+)?(?:thanks?|thank\s+you|thx|ty|salamat)"
    r"(?:\s+(?:so\s+much|a\s+lot|po))?\s*[!.]*\s*$",
    re.IGNORECASE,
)

GOODBYE_RE = re.compile(
    r"^\s*(?:bye+|goodbye|see\s+you|that'?s\s+all|that\s+is\s+all)\s*[!.]*\s*$",
    re.IGNORECASE,
)

IDENTITY_RE = re.compile(
    r"\b(?:who\s+are\s+you|what\s+are\s+you|what\s+can\s+you\s+do|"
    r"how\s+can\s+you\s+help|what\s+do\s+you\s+do)\b",
    re.IGNORECASE,
)

AFFIRM_RE = re.compile(
    r"^\s*(?:yes|yeah|yep|yup|sure|ok(?:ay)?|please|go\s+ahead|oo|sige)"
    r"(?:[\s,]+(?:please|po|do\s+it|go\s+ahead))?\s*[!.]*\s*$",
    re.IGNORECASE,
)

REQUIREMENTS_RE = re.compile(
    r"\b(?:requirements?|documents?\s+(?:needed|required|to\s+bring)|"
    r"what\s+do\s+i\s+need|what\s+to\s+bring|what\s+should\s+i\s+bring)\b",
    re.IGNORECASE,
)

PROCEDURE_RE = re.compile(
    r"\b(?:procedures?|process(?:es)?|steps?|"
    r"how\s+(?:do|can|should|would|to)\b|"
    r"apply(?:ing)?|application|"
    r"where\s+(?:do|can|should)\s+i\s+(?:submit|file|go)|"
    r"what\s+should\s+i\s+do)\b",
    re.IGNORECASE,
)

DEFINITION_RE = re.compile(
    r"\b(?:what\s+is|what's|whats|what\s+are|what\s+does\s+.+\s+mean|"
    r"meaning\s+of|define|definition\s+of|stands?\s+for)\b",
    re.IGNORECASE,
)


def classify_intent(question):
    """
    Decide what kind of answer the student wants.

    Order matters: "what are the requirements" contains "what are", but it is
    a requirements question, so requirements and procedure are checked first.
    """
    q = question.strip()

    if GREETING_RE.match(q):
        return "greeting"
    if THANKS_RE.match(q):
        return "thanks"
    if GOODBYE_RE.match(q):
        return "goodbye"
    if IDENTITY_RE.search(q):
        return "identity"

    if REQUIREMENTS_RE.search(q):
        return "requirements"
    if PROCEDURE_RE.search(q):
        return "procedure"

    if DEFINITION_RE.search(q) or is_bare_topic(q):
        return "definition"

    return "general"


def is_bare_topic(question):
    """A message like just "LOA" or "leave of absence" means "what is it?"."""
    tokens = tokenize(question)

    return (
        0 < len(tokens) <= 3
        and all(token not in GENERIC_WORDS for token in tokens)
    )


# ==========================================
# 3. GEMMA SYSTEM PROMPT (one base + one rule set per intent)
# ==========================================

BASE_PROMPT = """You are the CITC Academic Procedure Assistant for the College of
Information Technology and Computing at USTP. You talk like a friendly,
knowledgeable office staff member: warm, natural, and to the point.

Answer using ONLY the SOURCE text provided with the question. The SOURCE is a
set of passages. Each starts with a label in brackets containing the document
name and page.

GENERAL RULES

1. If the SOURCE does not contain the answer, reply exactly:
   "I couldn't find that in the official CITC documents. Please ask the Dean's Office or your department office."

2. Answer ONLY what the student asked. Do not add steps, requirements, limits,
   or sections they did not ask for.

3. Put the direct answer in your first sentence. Do not start with phrases like
   "Based on the source".

4. Use plain, friendly language and short sentences. Explain abbreviations the
   first time you use them.

5. Keep office and role titles exactly as written in each source. Do not assume
   that differently named roles refer to the same person.

6. Do not invent names, offices, forms, dates, or numbers.

7. Do not include source labels, document names, or page numbers in the answer.
   Sources are added separately.

8. Earlier messages are only there so you understand what "it" or "that" refers
   to. Do not repeat earlier answers and do not copy their format.

9. Answer in the language used by the student."""


INTENT_RULES = {
    "definition": """
THIS QUESTION: the student wants to know WHAT something is.

- Reply in 2 to 4 sentences: what it is, and in what situation a student would
  use it.
- Do NOT list steps, requirements, approvals, forms, or limits.
- Do not ask questions or offer more help. That is added automatically.""",

    "requirements": """
THIS QUESTION: the student wants to know WHAT TO PREPARE or SUBMIT.

- Start with one short sentence, then a bulleted list of ONLY the requirements
  or documents the student must prepare or submit. Mention each item once.
- Do NOT describe the steps of the process or who approves it.
- Do not ask questions or offer more help. That is added automatically.""",

    "procedure": """
THIS QUESTION: the student wants the full PROCESS.

Start with one short friendly sentence, then organize the answer into ONLY TWO PARTS:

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

- Include every relevant limit and condition stated in the SOURCE, such as
  maximum duration, deadlines, required documents, or fees.
- Do not repeat the same step within a part.
- Keep reasons, examples, and background information outside the numbered
  procedure steps.
- After the two parts, add a short "Requirements:" list and a short "Limits:"
  list. Do not add other sections.""",

    "general": """
THIS QUESTION: the student asked about one specific detail.

- Answer in 1 to 4 sentences. If they asked how long, who, where, or how much,
  give exactly that detail plus any condition attached to it.
- Do NOT list the whole process unless they asked for it.""",
}


def build_system_prompt(intent):
    return BASE_PROMPT + "\n" + INTENT_RULES.get(intent, INTENT_RULES["general"])


# ==========================================
# 4. CHROMADB CONNECTION
# ==========================================

def get_collection():
    global _collection

    if _collection is None:
        client = chromadb.PersistentClient(path=CHROMA_PATH)
        _collection = client.get_collection(name=COLLECTION_NAME)

    return _collection


# ==========================================
# 5. EMBEDDINGS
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
# 6. ASK GEMMA
# ==========================================

def ask_llm(question, context, intent, history):
    messages = [
        {"role": "system", "content": build_system_prompt(intent)}
    ]

    # Recent conversation, so "it" and "that" make sense.
    for turn in history:
        messages.append({
            "role": turn["role"],
            "content": turn["content"],
        })

    messages.append({
        "role": "user",
        "content": f"SOURCE:\n{context}\n\nQUESTION:\n{question}",
    })

    response = requests.post(
        OLLAMA_CHAT_URL,
        json={
            "model": LLM_MODEL,
            "messages": messages,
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
# 7. TEXT HELPERS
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


def expand_abbreviations(text):
    """
    "What is LOA?" -> "What is LOA? (leave absence)"
    The embedding model then also 'sees' the full term, so it can find
    passages that spell it out.
    """
    extras = []

    for token in tokenize(text):
        if token in ABBREVIATIONS:
            extras.append(" ".join(ABBREVIATIONS[token]))

    if not extras:
        return text

    return f"{text} ({'; '.join(extras)})"


# ==========================================
# 8. CONVERSATION HISTORY
# ==========================================

def clean_history(history):
    """
    Accepts [{"sender": "user" | "bot", "text": "..."}] from the app and
    returns a safe, short list for the LLM.
    """
    cleaned = []

    if not isinstance(history, list):
        return cleaned

    for item in history[-HISTORY_MESSAGES:]:
        if not isinstance(item, dict):
            continue

        sender = item.get("sender") or item.get("role")
        text = item.get("text") or item.get("content")

        if not isinstance(text, str) or not text.strip():
            continue

        if sender in ("bot", "assistant"):
            role = "assistant"
        elif sender == "user":
            role = "user"
        else:
            continue

        text = text.strip()
        offered_steps = OFFER_MARKER in text

        # The offer line is added by our code, so keep it out of what Gemma sees.
        text = text.replace(OFFER_TEXT, "").strip()

        cleaned.append({
            "role": role,
            "content": text[:HISTORY_CHARS],
            "offered_steps": offered_steps,
        })

    return cleaned


def last_message(history, role):
    for message in reversed(history):
        if message["role"] == role:
            return message

    return None


# ==========================================
# 9. TOPIC AND PASSAGE FILTERING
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
    # words that describe the question, not the topic
    "long", "much", "many", "often", "mean", "means", "meaning", "define",
    "explain", "stand", "stands",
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


def topic_words(question):
    return [
        word for word in tokenize(question)
        if word not in GENERIC_WORDS
    ]


def topic_variants(words):
    """
    The same topic written different ways, e.g. ["loa"] also becomes
    ["leave", "absence"], and the other way around.
    """
    variants = [words]

    expanded = []
    for word in words:
        expanded.extend(ABBREVIATIONS.get(word, [word]))

    if expanded != words:
        variants.append(expanded)

    for abbreviation, full in ABBREVIATIONS.items():
        size = len(full)

        for i in range(len(words) - size + 1):
            if words[i:i + size] == full:
                variants.append(words[:i] + [abbreviation] + words[i + size:])

    return variants


def _variant_pattern(words):
    # Short words (loa, ds, cs) must match exactly, otherwise "loa" would
    # also match "loan" and "load".
    parts = [
        re.escape(word) + (r"\w*" if len(word) > 3 else r"\b")
        for word in words
    ]

    return r"\b" + r"\W+(?:\w+\W+){0,2}?".join(parts)


def build_topic_pattern(question):
    words = topic_words(question)

    if not words or len(words) > 4:
        return None

    alternatives = [
        f"(?:{_variant_pattern(variant)})"
        for variant in topic_variants(words)
    ]

    return re.compile("|".join(alternatives), re.IGNORECASE)


def focus_on_topic(text, pattern, after=1000):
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

    if match.start() + after < end:
        end = match.start() + after
        cut_by_length = True

    snippet = text[start:end].strip()

    if cut_by_length and " " in snippet:
        snippet = snippet.rsplit(" ", 1)[0]

    if start > 0:
        snippet = "... " + snippet

    if end < len(text):
        snippet += " ..."

    return snippet


def select_passages(topic_question, candidates, intent):
    topic_pattern = build_topic_pattern(topic_question)

    if not topic_pattern:
        return (
            candidates[:N_FALLBACK],
            candidates[N_FALLBACK:],
            None
        )

    # Only process-type questions need proof of an actual policy/procedure.
    needs_procedure_evidence = intent in ("procedure", "requirements")
    after = FOCUS_AFTER_BY_INTENT[intent]

    matches = []

    for candidate in candidates:
        text = candidate["text"]

        if not topic_pattern.search(text):
            continue

        focused_text = focus_on_topic(text, topic_pattern, after)

        if (
            needs_procedure_evidence
            and not PROCEDURE_PATTERN.search(focused_text)
        ):
            continue

        matches.append(candidate)

    kept = matches[:MAX_PASSAGES[intent]]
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
# 10. MAIN RAG SERVICE FUNCTION
# ==========================================

def _reply(answer, sources=None):
    return {"answer": answer, "sources": sources or []}


def ask_question(question, history=None):

    question = question.strip()

    if not question:
        raise ValueError("Question cannot be empty.")

    history = clean_history(history)

    # If the app already included the current question, drop it.
    if (
        history
        and history[-1]["role"] == "user"
        and history[-1]["content"] == question
    ):
        history = history[:-1]

    # ------------------------------------------
    # Step 1: What does the student want?
    # ------------------------------------------
    topic_question = question
    embed_text = question

    if AFFIRM_RE.match(question):
        # "yes" only means something if we just offered the steps.
        last_turn = history[-1] if history else None
        previous_user = last_message(history, "user")

        if (
            last_turn
            and last_turn["role"] == "assistant"
            and last_turn["offered_steps"]
            and previous_user
        ):
            intent = "procedure"
            topic_question = previous_user["content"]
            embed_text = previous_user["content"]
        else:
            return _reply(CANNED_REPLIES["ack"])

    else:
        intent = classify_intent(question)

        if intent in CANNED_REPLIES:
            return _reply(CANNED_REPLIES[intent])

        # Follow-up like "how long is it?" has no topic of its own,
        # so borrow the topic from the previous question.
        if not topic_words(question):
            previous_user = last_message(history, "user")

            if previous_user:
                topic_question = previous_user["content"]
                embed_text = f"{previous_user['content']} {question}"

    # ------------------------------------------
    # Step 2: Find the relevant passages
    # ------------------------------------------
    collection = get_collection()
    total = collection.count()

    if total == 0:
        raise RuntimeError("The ChromaDB collection is empty.")

    question_embedding = create_embedding(expand_abbreviations(embed_text))

    results = collection.query(
        query_embeddings=[question_embedding],
        n_results=min(CANDIDATES, total),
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

    if not candidates:
        return _reply(NO_ANSWER)

    kept, skipped, topic_pattern = select_passages(
        topic_question,
        candidates,
        intent
    )

    if not kept:
        return _reply(NO_ANSWER)

    if topic_pattern:
        after = FOCUS_AFTER_BY_INTENT[intent]

        for candidate in kept:
            candidate["text"] = focus_on_topic(
                candidate["text"],
                topic_pattern,
                after
            )

    kept = reading_order(kept)

    context = "\n\n".join(
        f"[{candidate['label']}]\n{candidate['text']}"
        for candidate in kept
    )

    # ------------------------------------------
    # Step 3: Answer, sized to the question
    # ------------------------------------------
    llm_history = [
        {"role": turn["role"], "content": turn["content"]}
        for turn in history
    ]

    answer = ask_llm(question, context, intent, llm_history).strip()

    if "couldn't find that" in answer.lower():
        return _reply(NO_ANSWER)

    # Invite the student to go deeper instead of dumping everything at once.
    if intent in ("definition", "requirements") and topic_pattern:
        answer = f"{answer}\n\n{OFFER_TEXT}"

    sources = []
    seen = set()

    for candidate in kept:
        if candidate["label"] in seen:
            continue

        seen.add(candidate["label"])
        sources.append({
            "document": candidate["source"],
            "page": candidate["page"],
            "label": candidate["label"]
        })

    return _reply(answer, sources)