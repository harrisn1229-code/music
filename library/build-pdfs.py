#!/usr/bin/env python3
"""Bookshelf: print every book to a PDF, find the page each part and chapter falls on, and write
library/books/pages.js.

    python3 library/build-pdfs.py            (from the root of the repo)

Needs Chromium through Playwright (pip install playwright; playwright install chromium), pypdf and
reportlab.

Why PDFs: Nate prints the books a part at a time and reads them alongside School, and School says
which pages a lesson is on. A browser's own printing lays pages out differently on every device,
so those page numbers could never be right. Here each book is laid out once (books.html's print
styles and MusicBookPrint.layout in books.js, with the fonts in library/print-fonts/), printed by
Chromium to Letter paper, and that PDF is the printed book. Page numbers are the PDF's own pages:
the title page is page 1 (left unnumbered), the contents page 2, and so on, so "pp. 14-17" is also
the range to type into a print dialog for the whole-book PDF.

Writes, in library/books/:
    pdf/<book>.pdf            the whole book, page numbers in the footer, an outline to jump around
    pdf/<book>-part-<n>.pdf   each part on its own (a School course in a class book), with the
                              book's page numbers, for printing one at a time
    pages.js                  self.MUSIC_BOOK_PAGES: every part and chapter's pages and its School
                              course or lesson (from the <!-- course --> and <!-- lesson --> markers)

Bookshelf reads pages.js (the print button, the page numbers in a book's contents and a chapter's
heading). School's build reads it too and shows the pages on every lesson and course, so this runs
School's build again whenever any page moved.

Run it after build-books.py whenever a book changes, and after any change to the print layout or
its fonts, then raise `version` in apps.js. Pages that moved are listed: copies already printed from
the old PDFs no longer match School for those books.
"""
import functools, http.server, io, json, os, re, subprocess, sys, threading

from pypdf import PdfReader, PdfWriter
from reportlab.lib.colors import Color
from reportlab.pdfgen import canvas

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
BOOKS_DIR = os.path.join(HERE, "books")
PDF_DIR = os.path.join(BOOKS_DIR, "pdf")
PAGES_JS = os.path.join(BOOKS_DIR, "pages.js")
SCHOOL_BUILD = os.path.join(ROOT, "school-src", "Machine", "Scripts", "school-artifact", "build.py")
# Letter, in points. The margins match books.html's @page rule; the footer sits in the bottom one.
W, H = 612, 792
MARGIN = {"top": "16mm", "bottom": "18mm", "left": "15mm", "right": "15mm"}
MM = 72 / 25.4


def read_js_json(path, name):
    if not os.path.exists(path):
        return None
    s = open(path, encoding="utf-8").read()
    m = re.search(r"self\." + name + r"\s*=\s*", s)
    return json.loads(s[m.end():].strip().rstrip(";")) if m else None


def serve():
    """The repo over http on a free local port: books.html fetches the books, which file:// cannot."""
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, "http://127.0.0.1:%d" % srv.server_address[1]


def outline_tree(reader):
    def walk(items):
        out = []
        for it in items:
            if isinstance(it, list):
                if out:
                    out[-1]["kids"] = walk(it)
            else:
                out.append({"title": norm(it.title), "page": reader.get_destination_page_number(it) + 1, "kids": []})
        return out
    return walk(reader.outline)


def norm(s):
    # Matched without spaces: where a heading wraps, Chromium's outline joins the lines with none.
    return re.sub(r"\s+", "", str(s or ""))


def find_pages(data, struct):
    """Where each part and chapter starts, from the outline Chromium writes from the headings:
    Contents, then the chapters outside any part (the foreword), then each part with its chapters
    nested under it (books.js's layout() builds them that way)."""
    reader = PdfReader(io.BytesIO(data))
    total = len(reader.pages)
    tree = outline_tree(reader)

    def take(entries, title, start):
        for k in range(start, len(entries)):
            if entries[k]["title"] == norm(title):
                return k
        raise SystemExit("  ! %r is not in the PDF's outline where it should be" % title)

    starts, part_start, k = {}, {}, take(tree, "Contents", 0) + 1
    for c in struct["chapters"]:
        if not c["part"]:
            k = take(tree, c["title"], k)
            starts[c["i"]] = tree[k]["page"]
            k += 1
    for p in struct["parts"]:
        k = take(tree, p["title"], k)
        part_start[p["n"]] = tree[k]["page"]
        kids, j = tree[k]["kids"], 0
        for c in (c for c in struct["chapters"] if c["part"] == p["n"]):
            j = take(kids, c["title"], j)
            starts[c["i"]] = kids[j]["page"]
            j += 1
        k += 1
    order = [c["i"] for c in struct["chapters"]]
    if [starts[i] for i in order] != sorted(starts[i] for i in order):
        raise SystemExit("  ! chapters out of order in the PDF")
    chapters = []
    for n, c in enumerate(struct["chapters"]):
        nxt = starts[order[n + 1]] if n + 1 < len(order) else total + 1
        chapters.append({"i": c["i"], "num": c["num"], "title": c["title"], "part": c["part"], "lesson": c["lesson"],
                         "from": starts[c["i"]], "to": nxt - 1})
    parts = []
    for p in struct["parts"]:
        mine = [c for c in chapters if c["part"] == p["n"]]
        parts.append({"n": p["n"], "title": p["title"], "course": p.get("course") or "",
                      "from": min([part_start[p["n"]]] + [c["from"] for c in mine]), "to": max(c["to"] for c in mine)})
    return total, parts, chapters


def footer(title, total, parts):
    """A page of footers to lay over the book: its title (and part) on the left, the page number on the right."""
    buf = io.BytesIO()
    cv = canvas.Canvas(buf, pagesize=(W, H), pageCompression=1, invariant=1)
    grey = Color(0.42, 0.42, 0.42)
    for n in range(1, total + 1):
        if n > 1:
            part = next((p for p in parts if p["from"] <= n <= p["to"]), None)
            cv.setFillColor(grey)
            cv.setFont("Helvetica", 7.5)
            cv.drawString(15 * MM, 9 * MM, title + (" · Part %d" % part["n"] if part else ""))
            cv.setFont("Helvetica-Bold", 8.5)
            cv.drawRightString(W - 15 * MM, 9 * MM, str(n))
        cv.showPage()
    cv.save()
    return PdfReader(io.BytesIO(buf.getvalue()))


def write_pdf(path, pages, title, outline):
    w = PdfWriter()
    for pg in pages:
        w.add_page(pg)
    parents = {}
    for item in outline:          # (title, page index in this file, parent key or None, own key)
        parents[item[3]] = w.add_outline_item(item[0], item[1], parent=parents.get(item[2]))
    w.compress_identical_objects(remove_duplicates=True, remove_unreferenced=True)
    w.add_metadata({"/Title": title, "/Creator": "Music · Bookshelf"})
    w.page_mode = "/UseOutlines" if outline else "/UseNone"
    tmp = path + ".tmp"
    with open(tmp, "wb") as f:
        w.write(f)
    os.replace(tmp, path)


def compact(out):
    """JSON with one line per part and per chapter: small enough to load, easy to read in a diff."""
    one = lambda o: json.dumps(o, ensure_ascii=False, separators=(",", ":"))
    books = []
    for bid, e in out.items():
        head = ",".join('"%s":%s' % (k, one(e[k])) for k in ("title", "pages", "pdf"))
        books.append('"%s":{%s,\n  "parts":[\n   %s],\n  "chapters":[\n   %s]}' % (
            bid, head, ",\n   ".join(one(p) for p in e["parts"]), ",\n   ".join(one(c) for c in e["chapters"])))
    return "{\n " + ",\n ".join(books) + "\n}"


def main():
    books = read_js_json(os.path.join(BOOKS_DIR, "index.js"), "MUSIC_BOOKS")
    if not books:
        raise SystemExit("library/books/index.js has no books: run library/build-books.py first")
    before = read_js_json(PAGES_JS, "MUSIC_BOOK_PAGES") or {}
    os.makedirs(PDF_DIR, exist_ok=True)
    from playwright.sync_api import sync_playwright
    srv, base = serve()
    out, made = {}, set()
    try:
        with sync_playwright() as pw:
            try:
                browser = pw.chromium.launch()
            except Exception:                                   # no bundled Chromium: the system's Chrome
                browser = pw.chromium.launch(channel="chrome")
            page = browser.new_page(viewport={"width": 1200, "height": 900})
            page.add_init_script("try{localStorage.setItem('music:theme','light')}catch(e){}")
            for b in books:
                bid = b["id"]
                page.goto(base + "/library/books.html#/", wait_until="load")
                page.wait_for_function("!!(window.MusicBookPrint && window.MusicCovers)")

                def render(pages):
                    struct = page.evaluate("([id, p]) => MusicBookPrint.layout(id, p)", [bid, pages])
                    data = page.pdf(format="Letter", margin=MARGIN, print_background=True, outline=True, tagged=True)
                    return struct, data
                # Twice: the second time the contents carries the page numbers the first found.
                struct, data = render(None)
                total, parts, chapters = find_pages(data, struct)
                struct, data = render({"chapters": chapters})
                total2, parts2, chapters2 = find_pages(data, struct)
                if (total2, parts2, chapters2) != (total, parts, chapters):
                    raise SystemExit("  ! %s: the page numbers in the contents moved the pages" % bid)

                stamped, feet = PdfWriter(clone_from=PdfReader(io.BytesIO(data))), footer(b["title"], total, parts)
                for n, pg in enumerate(stamped.pages):
                    pg.merge_page(feet.pages[n])
                    pg.compress_content_streams()       # merging leaves the page's text uncompressed
                buf = io.BytesIO()
                stamped.write(buf)
                pages = list(PdfReader(io.BytesIO(buf.getvalue())).pages)
                # The outline: parts, and the chapters in each (the foreword on its own).
                outline = [(c["title"], c["from"] - 1, None, "c%d" % c["i"]) for c in chapters if not c["part"]]
                for p in parts:
                    outline.append(("Part %d · %s" % (p["n"], p["title"]), p["from"] - 1, None, "p%d" % p["n"]))
                    outline += [("%d. %s" % (c["num"], c["title"]), c["from"] - 1, "p%d" % p["n"], "c%d" % c["i"])
                                for c in chapters if c["part"] == p["n"]]
                outline.sort(key=lambda o: (o[1], o[2] is not None))
                name = bid + ".pdf"
                write_pdf(os.path.join(PDF_DIR, name), pages, b["title"], outline)
                made.add(name)
                entry = {"title": b["title"], "pages": total, "pdf": name, "parts": [], "chapters": chapters}
                for p in parts:
                    pname = "%s-part-%d.pdf" % (bid, p["n"])
                    write_pdf(os.path.join(PDF_DIR, pname), pages[p["from"] - 1:p["to"]],
                              "%s · Part %d · %s" % (b["title"], p["n"], p["title"]),
                              [("%d. %s" % (c["num"], c["title"]), c["from"] - p["from"], None, "c%d" % c["i"])
                               for c in chapters if c["part"] == p["n"]])
                    made.add(pname)
                    entry["parts"].append(dict(p, pdf=pname))
                out[bid] = entry
                kb = os.path.getsize(os.path.join(PDF_DIR, name)) // 1024
                print("  %-17s %3d pages  %d parts  %4d KB" % (bid, total, len(parts), kb))
            browser.close()
    finally:
        srv.shutdown()
    for f in os.listdir(PDF_DIR):
        if f.endswith(".pdf") and f not in made:
            os.remove(os.path.join(PDF_DIR, f))

    js = ("/* Bookshelf: where each part and chapter falls in the printed books (books/pdf/). Written by\n"
          "   library/build-pdfs.py; do not edit by hand. Read by Bookshelf and by School's build. */\n"
          "self.MUSIC_BOOK_PAGES = " + compact(out) + ";\n")
    with open(PAGES_JS, "w", encoding="utf-8") as f:
        f.write(js)

    span = lambda e: [(c["i"], c["from"], c["to"]) for c in e.get("chapters", [])]
    moved = [bid for bid in out if bid in before and span(before[bid]) != span(out[bid])]
    if moved:
        print("  pages moved in: " + ", ".join(moved) + " (copies printed before no longer match School)")
    if out != before and os.path.exists(SCHOOL_BUILD):
        print("  rebuilding School so its lessons cite the new pages")
        subprocess.run([sys.executable, SCHOOL_BUILD], cwd=ROOT, check=True, stdout=subprocess.DEVNULL)
    print("-> library/books/pdf/ (%d files) and library/books/pages.js; raise version in apps.js" % len(made))


if __name__ == "__main__":
    main()
