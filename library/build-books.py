#!/usr/bin/env python3
"""Bookshelf: check the books in library/books/ and write library/books/index.js.

    python3 library/build-books.py

Each book is one Markdown file, library/books/<id>.md:

    ---
    id: fundamentals
    title: Music Fundamentals
    subtitle: The grammar everything else is written in
    shelf: classes            (classes or topics)
    class: "1"                (class books only: the School class it reads)
    ---
    Foreword paragraphs...
    # Part title              (one per course in a class book)
    <!-- course: 02 -->
    Part opener paragraphs...
    ## Chapter title          (one per lesson in a class book)
    <!-- lesson: 02.1 -->
    Chapter text, with ### sections.

index.js lists the books for the home screen's Library tab and the Bookshelf page
(library/books.html), which reads each book's file itself when it is opened.
Run this after adding or changing a book, then library/build-pdfs.py (the printed books and
the pages School cites), then raise `version` in apps.js.
"""
import json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
DIR = os.path.join(HERE, "books")
SHELVES = ["classes", "topics"]
# A book's colour (its spine on the shelf), light then dark, by what it is about.
COLOURS = {
    "theory": ["#2F5FB3", "#7BA0E0"], "production": ["#B4532A", "#E08B63"],
    "instrument": ["#2E7D5B", "#6CBF97"], "topic": ["#8A5A2B", "#C99766"],
}
DOMAIN = {"1": "theory", "2": "theory", "3": "theory", "4": "theory", "10": "theory",
          "5": "production", "6": "production", "7": "production", "8": "instrument", "9": "instrument"}


def parse(path):
    text = open(path, encoding="utf-8").read()
    errs = []
    m = re.match(r"^---\n(.*?)\n---\n", text, re.S)
    if not m:
        return None, ["no frontmatter"]
    meta = {}
    for ln in m.group(1).splitlines():
        if ":" in ln:
            k, v = ln.split(":", 1)
            meta[k.strip()] = v.strip().strip('"')
    for k in ("id", "title", "subtitle", "shelf"):
        if not meta.get(k):
            errs.append("frontmatter needs " + k)
    if meta.get("shelf") not in SHELVES:
        errs.append("shelf must be one of " + ", ".join(SHELVES))
    body = text[m.end():]
    parts = chapters = words = 0
    fence = False
    for n, ln in enumerate(body.splitlines(), 1):
        if ln.startswith("```"):
            fence = not fence
            continue
        if fence:
            continue
        if ln.startswith("# "):
            parts += 1
        elif ln.startswith("## "):
            chapters += 1
            if not parts:
                errs.append(f"line {n}: a chapter before the first part")
        if "[[" in ln:
            errs.append(f"line {n}: a [[wikilink]] is left in")
        if re.match(r"\s*- \[[ x]\]", ln):
            errs.append(f"line {n}: a checkbox is left in")
        words += len(re.sub(r"<!--.*?-->", "", ln).split())
    if fence:
        errs.append("a ``` code block is never closed")
    if not chapters:
        errs.append("no chapters (## headings)")
    dom = DOMAIN.get(meta.get("class", ""), "topic") if meta.get("shelf") == "classes" else "topic"
    book = {
        "id": meta.get("id", ""), "title": meta.get("title", ""), "subtitle": meta.get("subtitle", ""),
        "shelf": meta.get("shelf", ""), "colour": COLOURS[dom],
        "parts": parts, "chapters": chapters, "words": words, "file": os.path.basename(path),
    }
    if meta.get("class"):
        book["class"] = meta["class"]
    if book["id"] + ".md" != book["file"]:
        errs.append(f"id {book['id']} does not match the file name")
    return book, errs


def main():
    books, bad = [], False
    for f in sorted(os.listdir(DIR)):
        if not f.endswith(".md"):
            continue
        book, errs = parse(os.path.join(DIR, f))
        for e in errs:
            print(f"! {f}: {e}")
        bad = bad or bool(errs)
        if book:
            books.append(book)
    # Class books in class order, then topic books by title.
    books.sort(key=lambda b: (SHELVES.index(b["shelf"]) if b["shelf"] in SHELVES else 9,
                              int(b.get("class", "0") or 0), b["title"].lower()))
    out = os.path.join(DIR, "index.js")
    with open(out, "w", encoding="utf-8") as fh:
        fh.write("/* Bookshelf: the books in this folder. Written by library/build-books.py; do not edit by hand. */\n")
        fh.write("self.MUSIC_BOOKS = " + json.dumps(books, ensure_ascii=False, indent=1) + ";\n")
    for b in books:
        print(f"  {b['id']:<18} {b['chapters']:>3} chapters {b['words']:>7,} words")
    print(f"{len(books)} books -> {os.path.relpath(out)}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
