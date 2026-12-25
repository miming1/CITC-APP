"""
Feed the USTP Cagayan de Oro website into the chatbot's knowledge base.

Put this file in:  backend/InfoSource/ingest_website.py
Run from the backend folder:

    pip install beautifulsoup4
    python InfoSource/ingest_website.py             # crawl + store
    python InfoSource/ingest_website.py --dry-run   # only list pages found

It reuses the chunking and embedding code from ingest_documents.py, so website
text lands in the same ChromaDB collection as the handbook and interviews.
Run it again whenever the website changes: old website records are replaced.
"""

import hashlib
import re
import sys
import time
from collections import deque
from datetime import date
from urllib.parse import urldefrag, urlparse

import chromadb
import requests
from bs4 import BeautifulSoup

from ingest_documents import (
    BATCH_SIZE,
    CHROMA_PATH,
    COLLECTION_NAME,
    add_overlap,
    clean_text,
    create_embedding,
    split_into_chunks,
)


# ==========================================
# 1. WHAT TO CRAWL
# ==========================================

SOURCE_NAME = "USTP Website"
SOURCE_KEY = "ustp_website"

# Where the crawl starts. Add more pages here to feed more of the site.
START_URLS = [
    "https://www.ustp.edu.ph/cdeo/",
    "https://www.ustp.edu.ph/cdeo/citc",
    "https://www.ustp.edu.ph/cdeo/scholarship-financial-aids/",
    "https://www.ustp.edu.ph/university-calendars/",
    "https://www.ustp.edu.ph/student-services/",
    "https://www.ustp.edu.ph/faqs/",
    "https://www.ustp.edu.ph/contact-us/",
]

# The crawler only follows links under these paths (same website only).
ALLOWED_PATHS = [
    "/cdeo",
    "/faqs",
    "/student-services",
    "/university-calendars",
    "/contact-us",
]

# Skip things that are noise: news pagination, files, feeds, tags.
EXCLUDE_RE = re.compile(
    r"(?:/cdeo/\d+/?$|/page/\d+|/feed|/tag/|/category/|/author/|wp-content|wp-json|"
    r"\.(?:jpe?g|png|gif|svg|pdf|docx?|xlsx?|pptx?|zip|mp4|mp3)$)",
    re.IGNORECASE,
)

ALLOWED_HOSTS = {"www.ustp.edu.ph", "ustp.edu.ph"}

MAX_DEPTH = 2          # start pages = depth 0
MAX_PAGES = 80         # safety limit
DELAY_SECONDS = 1.0    # be polite to the website
MIN_TEXT_CHARS = 200   # skip near-empty pages

HEADERS = {
    "User-Agent": "CITC-APP-Capstone-Bot/1.0 (student project; contact your instructor)"
}


# ==========================================
# 2. HELPERS
# ==========================================

def normalize(url):
    """Drop #fragment and ?query, force one host name, trim trailing slash."""
    url, _ = urldefrag(url)
    parsed = urlparse(url)

    path = parsed.path.rstrip("/") or "/"

    return f"https://www.ustp.edu.ph{path}"


def is_allowed(url):
    parsed = urlparse(url)

    if parsed.netloc not in ALLOWED_HOSTS:
        return False

    if EXCLUDE_RE.search(parsed.path):
        return False

    path = parsed.path.rstrip("/") or "/"

    return any(
        path == prefix or path.startswith(prefix + "/")
        for prefix in ALLOWED_PATHS
    )


def find_links(soup, base_url):
    links = set()

    for a in soup.find_all("a", href=True):
        href = a["href"].strip()

        if href.startswith(("mailto:", "tel:", "javascript:", "#")):
            continue

        absolute = requests.compat.urljoin(base_url, href)

        if not absolute.startswith("http"):
            continue

        normalized = normalize(absolute)

        if is_allowed(normalized):
            links.add(normalized)

    return links


NOISE_SELECTORS = [
    "script", "style", "noscript", "header", "nav", "footer", "form",
    "iframe", "svg",
    '[class*="elementor-location-header"]',
    '[class*="elementor-location-footer"]',
    '[class*="elementor-widget-nav-menu"]',
    '[class*="cookie"]',
]


def extract_text(soup):
    """Main readable text of a page, without menus and footers."""
    for selector in NOISE_SELECTORS:
        for tag in soup.select(selector):
            tag.decompose()

    main = soup.find("main") or soup.find(id="content") or soup.body

    if not main:
        return ""

    return clean_text(main.get_text(" ", strip=True))


# ==========================================
# 3. CRAWL
# ==========================================

def crawl():
    queue = deque((normalize(url), 0) for url in START_URLS)
    seen = set(url for url, _ in queue)
    pages = []

    while queue and len(pages) < MAX_PAGES:
        url, depth = queue.popleft()

        try:
            response = requests.get(url, headers=HEADERS, timeout=30)
        except requests.RequestException as error:
            print(f"  skipped (error): {url} -> {error}")
            continue

        content_type = response.headers.get("content-type", "")

        if response.status_code != 200 or "text/html" not in content_type:
            print(f"  skipped ({response.status_code}): {url}")
            continue

        soup = BeautifulSoup(response.text, "html.parser")

        # Collect links BEFORE removing menus: the menus are how we find pages.
        if depth < MAX_DEPTH:
            for link in find_links(soup, url):
                if link not in seen:
                    seen.add(link)
                    queue.append((link, depth + 1))

        title = (soup.title.string or "").strip() if soup.title else url
        text = extract_text(soup)

        if len(text) < MIN_TEXT_CHARS:
            print(f"  skipped (too short): {url}")
            continue

        pages.append({"url": url, "title": title, "text": text})
        print(f"  got {len(text):>6} chars  depth {depth}  {url}")

        time.sleep(DELAY_SECONDS)

    return pages


# ==========================================
# 4. STORE
# ==========================================

def store(pages):
    client = chromadb.PersistentClient(path=CHROMA_PATH)
    collection = client.get_or_create_collection(name=COLLECTION_NAME)

    today = date.today().isoformat()

    ids, documents, embeddings, metadatas = [], [], [], []

    for page in pages:
        chunks = split_into_chunks(page["text"])
        chunks = add_overlap(chunks, "")

        url_hash = hashlib.md5(page["url"].encode()).hexdigest()[:10]

        for index, chunk in enumerate(chunks, start=1):
            # The page title in front of each chunk helps the search find it.
            text = f"{page['title']}: {chunk}"

            try:
                embedding = create_embedding(text)
            except requests.RequestException as error:
                print(f"  embedding failed for {page['url']}: {error}")
                continue

            ids.append(f"{SOURCE_KEY}_{url_hash}_{index}")
            documents.append(text)
            embeddings.append(embedding)
            metadatas.append({
                "source": SOURCE_NAME,
                "source_key": SOURCE_KEY,
                "filename": page["url"],
                "url": page["url"],
                "title": page["title"],
                "page": 1,
                "chunk": index,
                "fetched": today,
            })

        print(f"  embedded: {page['url']}")

    if not ids:
        print("\nNothing to store.")
        return

    # Replace the old copy of the website, leave PDFs untouched.
    collection.delete(where={"source_key": SOURCE_KEY})

    for start in range(0, len(ids), BATCH_SIZE):
        end = start + BATCH_SIZE

        collection.add(
            ids=ids[start:end],
            documents=documents[start:end],
            embeddings=embeddings[start:end],
            metadatas=metadatas[start:end],
        )

    print(f"\nWebsite chunks stored: {len(ids)}")
    print(f"Total records in collection: {collection.count()}")


def main():
    dry_run = "--dry-run" in sys.argv

    print("USTP website crawl")
    print("--------------------------------")

    pages = crawl()

    print(f"\nPages collected: {len(pages)}")

    if dry_run:
        print("Dry run: nothing was stored.")
        return

    store(pages)


if __name__ == "__main__":
    main()