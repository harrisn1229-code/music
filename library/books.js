/* Bookshelf: Library's books, read a chapter at a time.

   The books are Markdown files in books/ (see build-books.py for their shape); books/index.js lists
   them (self.MUSIC_BOOKS) for this page and for the home screen's Library tab, where each book is
   a line in the Bookshelf section. Addresses:
     #/                 every book, a search across all of them, and where you left off
     #/<book>           the book: its cover, Continue, and the contents by part
     #/<book>/<n>       chapter n (0 is the foreword when the book has one)

   Remembered on the device under "library:books:v1" (where you are in each book, the chapters
   finished, the text size and face); with a Music account the "books" document follows you between
   devices, merged book by book. Printed, the books are PDFs (books/pdf/, made by build-pdfs.py),
   with page numbers School cites; the print button opens a part or the whole book. Time spent reading is counted by the Practice Log like any page
   in Library; a chapter read for a while and a chapter finished are noted in it too. */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
  const view = $("view");
  const BOOKS = (self.MUSIC_BOOKS || []).slice();
  const BY_ID = Object.fromEntries(BOOKS.map((b) => [b.id, b]));
  const SHELF_NAMES = { classes: "Classes", topics: "Topics" };
  // Where each part and chapter falls in the printed books (books/pages.js, written by build-pdfs.py).
  const PAGES = self.MUSIC_BOOK_PAGES || {};
  const pp = (a, z) => (a === z ? "p. " + a : "pp. " + a + "–" + z);
  const chPages = (id, i) => (PAGES[id] ? PAGES[id].chapters.find((x) => x.i === i) : null);

  /* ---------- what's remembered ---------- */
  const KEY = "library:books:v1", SYNCED = "library:books:syncedAt", CLOUD_USER = "library:books:user";
  const SIZES = [15, 16, 17, 18, 19, 20, 22, 24];
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  function clean(d) {
    d = d && typeof d === "object" ? d : {};
    const books = d.books && typeof d.books === "object" ? d.books : {};
    Object.keys(books).forEach((id) => {
      const b = books[id];
      if (!b || typeof b !== "object") { delete books[id]; return; }
      b.ch = Number.isInteger(b.ch) && b.ch >= 0 ? b.ch : 0;
      b.y = typeof b.y === "number" ? Math.min(1, Math.max(0, b.y)) : 0;
      b.read = b.read && typeof b.read === "object" ? b.read : {};
      b.t = +b.t || 0;
    });
    const p = d.prefs && typeof d.prefs === "object" ? d.prefs : {};
    return { v: 1, books: books, prefs: { size: SIZES.includes(p.size) ? p.size : 18, face: p.face === "sans" ? "sans" : "serif" } };
  }
  let state = clean((() => { try { return JSON.parse(lsGet(KEY) || "null"); } catch (e) { return null; } })());
  function save(sync) { lsSet(KEY, JSON.stringify(state)); if (sync) queueSync(); }
  const place = (id) => state.books[id] || (state.books[id] = { ch: 0, y: 0, read: {}, t: 0 });
  const readCount = (id) => Object.keys((state.books[id] || {}).read || {}).length;

  /* ---------- the books themselves ---------- */
  const loaded = {}, loading = {};
  function loadScript(src, test) {
    return new Promise((ok, fail) => {
      if (test()) { ok(); return; }
      const s = document.createElement("script");
      s.src = src; s.onload = () => ok(); s.onerror = () => fail(new Error("script"));
      document.head.appendChild(s);
    });
  }
  const needMarked = () => loadScript("../shared/vendor/marked.min.js", () => !!window.marked);
  function loadBook(id) {
    if (loaded[id]) return Promise.resolve(loaded[id]);
    if (!loading[id]) {
      loading[id] = fetch("books/" + encodeURIComponent(BY_ID[id].file))
        .then((r) => { if (!r.ok) throw new Error("book"); return r.text(); })
        .then((text) => (loaded[id] = parseBook(BY_ID[id], text)))
        .catch((e) => { delete loading[id]; throw e; });
    }
    return loading[id];
  }
  // # is a part (a course), ## a chapter (a lesson); what comes before the first part is the foreword.
  function parseBook(meta, text) {
    text = text.replace(/\r\n?/g, "\n");
    const fm = /^---\n[\s\S]*?\n---\n/.exec(text);
    const lines = (fm ? text.slice(fm[0].length) : text).split("\n");
    const parts = [], chapters = [{ title: "Foreword", part: null, lines: [], fore: true }];
    let fence = false, part = null, cur = chapters[0];
    lines.forEach((ln) => {
      if (/^```/.test(ln)) fence = !fence;
      if (!fence && /^# /.test(ln)) { part = { n: parts.length + 1, title: ln.slice(2).trim(), course: "", intro: [] }; parts.push(part); cur = null; return; }
      if (!fence && /^## /.test(ln)) { cur = { title: ln.slice(3).trim(), part: part, lines: [], lesson: "" }; chapters.push(cur); return; }
      const m = !fence && /^<!--\s*(course|lesson):\s*([\d.]+)\s*-->\s*$/.exec(ln);
      if (m) { if (m[1] === "course" && part && !cur) part.course = m[2]; else if (m[1] === "lesson" && cur) cur.lesson = m[2]; return; }
      if (cur) cur.lines.push(ln); else if (part) part.intro.push(ln);
    });
    if (!chapters[0].lines.join("").trim()) chapters.shift();
    let num = 0;
    chapters.forEach((c, i) => {
      c.i = i; c.md = c.lines.join("\n").trim(); delete c.lines;
      c.num = c.fore ? 0 : ++num;
      c.text = plain(c.md);
      if (c.part && c.part.first == null) c.part.first = i;
    });
    parts.forEach((p) => { p.md = p.intro.join("\n").trim(); delete p.intro; });
    return { meta: meta, parts: parts, chapters: chapters };
  }
  function plain(md) {
    return md.replace(/```[\s\S]*?```/g, " ").replace(/<!--[\s\S]*?-->/g, " ").replace(/^#+\s*(.+?)\s*$/gm, "$1.").replace(/[*_`>#|]/g, " ")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\s+/g, " ").trim();
  }

  /* ---------- small pieces ---------- */
  const ICON = {
    home: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 9.2 10 3.6l6.5 5.6"/><path d="M5.2 8.2v7.3h9.6V8.2"/></svg>',
    back: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.5 4 6.5 10l6 6"/></svg>',
    go: '<svg class="go" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3l5 5-5 5"/></svg>',
    prev: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3 5 8l5 5"/></svg>',
    tick: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-label="Read"><path d="m3.5 8.5 3 3 6-7"/></svg>',
    search: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="7" cy="7" r="4.8"/><path d="M10.6 10.6 14 14"/></svg>',
    school: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 9.2 12 4.6l9.5 4.6-9.5 4.6z"/><path d="M6.5 11.3v4.4c1.6 1.5 3.4 2.2 5.5 2.2s3.9-.7 5.5-2.2v-4.4"/></svg>'
  };
  const dark = () => document.documentElement.dataset.theme === "dark" ||
    (document.documentElement.dataset.theme !== "light" && window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches);
  const colour = (b) => (b && b.colour ? b.colour[dark() ? 1 : 0] : "");
  const spine = (b) => '<span class="spine" style="--c:' + esc(colour(b)) + '"></span>';
  // Where to pick a book up: the chapter last open, or the one after it once that was finished.
  function resumeAt(b, book) {
    const p = state.books[b.id];
    if (!p || !p.t) return null;
    let ch = Math.min(p.ch, (book ? book.chapters.length : b.chapters + 1) - 1);
    if (p.read[ch] && p.y > 0.9 && book && ch < book.chapters.length - 1) ch += 1;
    return ch;
  }
  const finished = (b) => readCount(b.id) >= b.chapters;
  function progressText(b) {
    const n = readCount(b.id);
    if (!n) return "";
    return finished(b) ? "Read" : n + "/" + b.chapters;
  }

  /* ---------- the bar ---------- */
  function setBar(o) {
    const nav = $("nav");
    nav.href = o.href; nav.innerHTML = o.back ? ICON.back : ICON.home;
    nav.setAttribute("aria-label", o.back ? "Back" : "Music home, all apps");
    $("brand").textContent = o.brand;
    $("brand").classList.toggle("small", !!o.small);
    $("find-btn").hidden = !o.find;
    $("aa-btn").hidden = !o.aa;
    $("print-btn").hidden = !o.print;
    if (!o.aa) closeAa();
    closePr();
    $("progress").style.width = "0";
    $("progress").hidden = !o.meter;
    const c = o.colour || ["#8A5A2B", "#C99766"];
    $("logo").style.setProperty("--lc", c[0]); $("logo").style.setProperty("--lcd", c[1]);
  }
  if (window.MusicIcons) $("logo-g").innerHTML = MusicIcons.shelves.books || MusicIcons.paths.library;

  /* ---------- the shelf: every book ---------- */
  let seenShelf = false, query = sessionStorage.getItem("books:q") || "";
  function renderShelf() {
    seenShelf = true;
    setBar({ href: "../", brand: "Bookshelf" });
    document.title = "Bookshelf";
    // The book most recently read, to pick up where you left off.
    const last = BOOKS.filter((b) => state.books[b.id] && state.books[b.id].t && !finished(b))
      .sort((a, b) => state.books[b.id].t - state.books[a.id].t)[0];
    let h = '<label class="search">' + ICON.search + '<input id="q" type="search" inputmode="search" enterkeyhint="search" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="Search the books" aria-label="Search the books" value="' + esc(query) + '"></label>';
    h += '<div id="results">' + (query.trim() ? "" : shelfHTML(last)) + "</div>";
    view.innerHTML = h;
    mountCase();
    if (query.trim()) runSearch();
    $("q").addEventListener("input", () => { query = $("q").value; sessionStorage.setItem("books:q", query); clearTimeout(searchTimer); searchTimer = setTimeout(runSearch, 160); });
  }
  function shelfHTML(last) {
    if (!BOOKS.length) return '<p class="empty">No books yet.</p>';
    let h = "";
    if (last) {
      const p = state.books[last.id], book = loaded[last.id];
      const at = book ? book.chapters[resumeAt(last, book)] : null;
      h += '<div class="cont"><a class="row" href="#/' + esc(last.id) + (book ? "/" + resumeAt(last, book) : "") + '">' + thumb(last) +
        '<span class="row-m"><span class="row-t">' + esc(last.title) + '</span><span class="row-s">' + (at ? "Continue · " + esc(at.title) : "Continue") + "</span></span>" + ICON.go + "</a></div>";
      if (!book) loadBook(last.id).then(() => { if (parse().view === "shelf" && !query.trim()) { $("results").innerHTML = shelfHTML(last); mountCase(); } }).catch(() => {});
      void p;
    }
    return h + '<div class="case" id="case"></div>';
  }
  // The books face-out on shelves (covers.js), drawn once the page holds the place for them.
  function mountCase() {
    const box = $("case");
    if (!box || !window.MusicCovers) return;
    const at = MusicCovers.reading(BOOKS);
    MusicCovers.bookcase(box, BOOKS, { href: (b) => "#/" + encodeURIComponent(b.id), progress: at.progress, current: at.current });
  }
  const thumb = (b) => window.MusicCovers ? '<span class="bk-thumb">' + MusicCovers.svg(b) + "</span>" : spine(b);

  /* ---------- search across every book ---------- */
  let searchTimer = 0, searchRun = 0;
  function runSearch() {
    const box = $("results"); if (!box) return;
    const q = query.trim().toLowerCase();
    if (!q) { box.innerHTML = shelfHTML(null); mountCase(); return; }
    const run = ++searchRun;
    Promise.all(BOOKS.map((b) => loadBook(b.id).catch(() => null))).then((books) => {
      if (run !== searchRun || !$("results")) return;
      const terms = q.split(/\s+/).filter(Boolean);
      const hits = [];
      books.forEach((book) => {
        if (!book) return;
        book.chapters.forEach((c) => {
          const hay = (c.title + " " + c.text).toLowerCase();
          if (!terms.every((t) => hay.includes(t))) return;
          const inTitle = terms.every((t) => c.title.toLowerCase().includes(t));
          hits.push({ book: book, c: c, score: (inTitle ? 100 : 0) + terms.reduce((s, t) => s + hay.split(t).length - 1, 0) });
        });
      });
      hits.sort((a, b) => b.score - a.score);
      $("results").innerHTML = hits.length ? '<ul class="rows" style="margin-top:.9rem">' + hits.slice(0, 50).map((x) =>
        '<li><a class="hit" href="#/' + esc(x.book.meta.id) + "/" + x.c.i + '"><small>' + esc(x.book.meta.title) + "</small><b>" + mark(x.c.title, terms) + "</b><p>" + mark(snippet(x.c.text, terms), terms) + "</p></a></li>").join("") + "</ul>"
        : '<p class="empty">Nothing in the books matches that.</p>';
    });
  }
  function snippet(text, terms) {
    const low = text.toLowerCase();
    let at = -1;
    terms.forEach((t) => { const i = low.indexOf(t); if (i >= 0 && (at < 0 || i < at)) at = i; });
    if (at < 0) return text.slice(0, 160);
    const s = Math.max(0, text.lastIndexOf(" ", Math.max(0, at - 60)));
    return (s > 0 ? "…" : "") + text.slice(s, s + 190).trim() + (s + 190 < text.length ? "…" : "");
  }
  function mark(s, terms) {
    let h = esc(s);
    terms.forEach((t) => {
      const re = new RegExp("(" + esc(t).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "gi");
      h = h.replace(re, "<mark>$1</mark>");
    });
    return h;
  }

  /* ---------- a book: cover and contents ---------- */
  function renderBook(id) {
    const b = BY_ID[id];
    setBar({ href: seenShelf ? "#/" : "../", back: seenShelf, brand: "Bookshelf", find: true, print: !!PAGES[id], colour: b.colour });
    document.title = b.title + " – Bookshelf";
    view.innerHTML = coverHTML(b, null);
    loadBook(id).then((book) => {
      if (parse().id !== id || parse().view !== "book") return;
      view.innerHTML = coverHTML(b, book) + tocHTML(b, book);
      const now = view.querySelector(".ch.now");
      if (now && now.getBoundingClientRect().top > innerHeight) now.scrollIntoView({ block: "center" });
    }).catch(() => { view.innerHTML = coverHTML(b, null) + '<p class="empty">This book could not be opened. It needs a connection the first time.</p>'; });
  }
  function coverHTML(b, book) {
    const n = readCount(b.id), pct = b.chapters ? Math.round((n / b.chapters) * 100) : 0;
    let h = '<div class="narrow" style="margin:0 auto"><section class="cover" style="--c:' + esc(colour(b)) + '">' +
      '<div class="hero">' + (window.MusicCovers ? '<div class="hero-cover">' + MusicCovers.svg(b) + "</div>" : "") +
      '<div class="hero-t"><h1>' + esc(b.title) + "</h1><p>" + esc(b.subtitle) + "</p>" +
      (n ? '<div class="meter" aria-label="' + n + " of " + b.chapters + ' chapters read"><i style="width:' + pct + '%"></i></div><span class="meter-l">' + (finished(b) ? "Finished" : n + " of " + b.chapters + " chapters") + "</span>" : "") + "</div></div>";
    if (book) {
      const at = resumeAt(b, book), go = at == null ? 0 : at, c = book.chapters[go];
      h += '<a class="cta" href="#/' + esc(b.id) + "/" + go + '"><span>' + (at == null ? "Start reading" : finished(b) ? "Read again · " + esc(c.title) : "Continue · " + esc(c.title)) + "</span>" +
        (c.num ? "<small>" + c.num + " of " + b.chapters + "</small>" : "") + "</a>";
    }
    return h + "</section>";
  }
  function tocHTML(b, book) {
    const p = state.books[b.id], at = resumeAt(b, book);
    const row = (c) => { const pg = chPages(b.id, c.i);
      return '<li><a class="ch' + (p && p.read[c.i] ? " read" : "") + (at === c.i ? " now" : "") + '" href="#/' + esc(b.id) + "/" + c.i + '"><i>' + (c.num || "") + "</i><span>" + esc(c.title) + "</span>" +
        (p && p.read[c.i] ? ICON.tick : "") + (pg ? '<small class="pg-n">' + pg.from + "</small>" : "") + "</a></li>"; };
    let h = '<div class="toc">';
    const fore = book.chapters.filter((c) => c.fore);
    if (fore.length) h += '<ul class="rows" style="margin-top:1.25rem">' + fore.map(row).join("") + "</ul>";
    book.parts.forEach((part) => {
      const these = book.chapters.filter((c) => c.part === part);
      h += "<h2>Part " + part.n + "<b>" + esc(part.title) + '</b></h2><ul class="rows">' + these.map(row).join("") + "</ul>";
    });
    h += "</div>";
    if (b.class) h += '<a class="school-link" href="../school/#' + encodeURIComponent("class:" + b.class) + '">' + ICON.school + "Class " + esc(b.class) + " in School</a>";
    return h + "</div>";
  }

  /* ---------- a chapter ---------- */
  let reading = null;   // { id, ch, book, c } while a chapter is open
  function renderChapter(id, n) {
    const b = BY_ID[id];
    setBar({ href: "#/" + id, back: true, brand: b.title, small: true, aa: true, print: !!PAGES[id], meter: true, colour: b.colour });
    view.innerHTML = "";
    Promise.all([loadBook(id), needMarked()]).then((x) => {
      const book = x[0], r = parse();
      if (r.view !== "chapter" || r.id !== id || r.n !== n) return;
      if (n >= book.chapters.length) { location.replace("#/" + id); return; }
      const c = book.chapters[n];
      document.title = c.title + " – " + b.title;
      let h = '<article class="reader' + (state.prefs.face === "sans" ? " sans" : "") + '">';
      if (c.part && c.part.first === n) {
        h += '<header class="opener"><span class="kicker">Part ' + c.part.n + "</span><h2>" + esc(c.part.title) + "</h2>" +
          (c.part.md ? '<div class="prose">' + md(c.part.md) + "</div>" : "") + "</header>";
      }
      const where = chPages(id, n);
      h += '<header class="ch-head"><span class="kicker">' + (c.fore ? esc(b.title) : "Chapter " + c.num + (c.part && c.part.first !== n ? " · " + esc(c.part.title) : "")) +
        (where ? " · " + pp(where.from, where.to) : "") + "</span>" +
        "<h1>" + esc(c.title) + '</h1></header><div class="prose" id="prose">' + md(c.md) + "</div>";
      h += pagerHTML(b, book, n) + "</article>";
      view.innerHTML = h;
      reading = { id: id, ch: n, book: book, c: c };
      // Notation is drawn after the text, so the place kept is found again once it is in.
      dress(view).then((drew) => {
        if (!drew || !reading || reading.c !== c) return;
        const p = state.books[reading.id];
        if (p && p.ch === reading.ch && p.y > 0.02) window.scrollTo(0, p.y * maxScroll());
      });
      const p = place(id), back = p.ch === n && p.y > 0.02 && p.y < 0.98 ? p.y : 0;
      p.ch = n; p.t = Date.now(); if (!back) p.y = 0; save(true);
      requestAnimationFrame(() => requestAnimationFrame(() => { window.scrollTo(0, back ? back * maxScroll() : 0); onScroll(); }));
      watchEnd();
      clearTimeout(logTimer);
      logTimer = setTimeout(() => { if (reading && reading.c === c && !document.hidden && window.MusicLog) MusicLog.event("read", b.title + " · " + c.title); }, 45000);
    }).catch(() => { view.innerHTML = '<p class="empty">This chapter could not be opened. It needs a connection the first time.</p>'; });
  }
  let logTimer = 0;
  function pagerHTML(b, book, n) {
    const prev = book.chapters[n - 1], next = book.chapters[n + 1];
    let h = '<nav class="pager" id="pager" aria-label="Chapters">';
    if (next) h += '<a class="pg next" href="#/' + esc(b.id) + "/" + (n + 1) + '"><div><small>' + (next.num ? "Chapter " + next.num : "Next") + "</small><b>" + esc(next.title) + "</b></div>" + ICON.go + "</a>";
    if (prev) h += '<a class="pg" href="#/' + esc(b.id) + "/" + (n - 1) + '">' + ICON.prev + "<div><small>" + (prev.num ? "Chapter " + prev.num : "Back") + "</small><b>" + esc(prev.title) + "</b></div></a>";
    h += '<a class="pg" href="#/' + esc(b.id) + '"><div><small>Contents</small><b>' + esc(b.title) + "</b></div>" + ICON.go + "</a>";
    if (!next) h += '<p class="endmark">The end</p>';
    return h + "</nav>";
  }
  function md(src) { return window.marked ? marked.parse(src, { gfm: true, headerIds: false, mangle: false }) : "<p>" + esc(src) + "</p>"; }
  // Tables scroll sideways, the two callouts get their look, ABC blocks become notation.
  // Resolves once the notation is drawn (true when there was any).
  function dress(root) {
    root.querySelectorAll(".prose table").forEach((t) => { const w = document.createElement("div"); w.className = "tbl"; t.parentNode.insertBefore(w, t); w.appendChild(t); });
    root.querySelectorAll(".prose blockquote").forEach((q) => {
      const s = q.querySelector("p:first-child > strong:first-child");
      const label = s ? s.textContent.trim().toLowerCase() : "";
      if (/^try it/.test(label)) q.classList.add("try"); else if (/^in short/.test(label)) q.classList.add("short");
    });
    root.querySelectorAll(".prose a[href^='http']").forEach((a) => { a.target = "_blank"; a.rel = "noopener"; });
    const abc = [...root.querySelectorAll("pre > code.language-abc")];
    if (!abc.length) return Promise.resolve(false);
    return loadScript("../barline/vendor/abcjs-basic-min.js", () => !!window.ABCJS).then(() => {
      abc.forEach((code) => {
        // abcjs sizes the element it draws into, so it draws into one inside the padded frame.
        const frame = document.createElement("div"); frame.className = "abc";
        const box = frame.appendChild(document.createElement("div"));
        const pre = code.parentNode; pre.parentNode.replaceChild(frame, pre);
        try {
          // Drawn at the width of the page rather than shrunk to fit, so a short example stays readable on a phone.
          const w = Math.max(240, Math.min(620, box.clientWidth - 16));
          ABCJS.renderAbc(box, code.textContent, { staffwidth: w, scale: w < 400 ? 0.9 : 1, wrap: { minSpacing: 1.6, maxSpacing: 2.6, preferredMeasuresPerLine: 4 },
            add_classes: true, paddingtop: 6, paddingbottom: 6, paddingleft: 4, paddingright: 4, foregroundColor: "currentColor" });
        } catch (e) { frame.replaceWith(pre); }
      });
      return true;
    }).catch(() => false);
  }

  /* where you are in the chapter: the line under the bar, the place kept, the chapter finished at its end */
  const maxScroll = () => Math.max(1, document.documentElement.scrollHeight - innerHeight);
  let scrollSave = 0, endObs = null;
  function onScroll() {
    if (!reading) return;
    const f = Math.min(1, Math.max(0, scrollY / maxScroll()));
    $("progress").style.width = (f * 100).toFixed(1) + "%";
    clearTimeout(scrollSave);
    scrollSave = setTimeout(() => {
      if (!reading) return;
      const p = place(reading.id);
      if (p.ch !== reading.ch) return;
      p.y = Math.round(f * 1000) / 1000; p.t = Date.now(); save(false); queueSync(20000);
    }, 400);
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  function watchEnd() {
    if (endObs) endObs.disconnect();
    const pager = $("pager");
    if (!pager || !("IntersectionObserver" in window)) return;
    endObs = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) finishChapter(); }, { threshold: 0.01 });
    endObs.observe(pager);
  }
  function finishChapter() {
    if (!reading) return;
    const p = place(reading.id);
    if (p.read[reading.ch]) return;
    p.read[reading.ch] = Date.now(); p.t = Date.now(); save(true);
    const b = BY_ID[reading.id];
    if (window.MusicLog) MusicLog.count("read", b.title, { unit: "chapters" });
  }

  /* ---------- text size and face ---------- */
  function applyPrefs() {
    document.documentElement.style.setProperty("--read", state.prefs.size + "px");
    $("size-l").textContent = state.prefs.size + " pt";
    const i = SIZES.indexOf(state.prefs.size);
    $("aa").querySelector('[data-size="-1"]').disabled = i <= 0;
    $("aa").querySelector('[data-size="1"]').disabled = i >= SIZES.length - 1;
    $("aa").querySelectorAll("[data-face]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.face === state.prefs.face)));
    const art = view.querySelector(".reader"); if (art) art.classList.toggle("sans", state.prefs.face === "sans");
  }
  function closeAa() { $("aa").hidden = true; $("aa-btn").setAttribute("aria-pressed", "false"); }
  function closePr() { $("pr").hidden = true; $("print-btn").setAttribute("aria-expanded", "false"); }
  $("aa-btn").addEventListener("click", () => {
    const open = $("aa").hidden;
    closePr();
    $("aa").hidden = !open; $("aa-btn").setAttribute("aria-pressed", String(open));
  });
  $("aa").addEventListener("click", (e) => {
    const t = e.target.closest("[data-size],[data-face]");
    if (!t) return;
    // Keep the same words on screen when the text grows or shrinks.
    const f = scrollY / maxScroll();
    if (t.dataset.size) { const i = SIZES.indexOf(state.prefs.size) + +t.dataset.size; if (SIZES[i]) state.prefs.size = SIZES[i]; }
    else state.prefs.face = t.dataset.face;
    save(false); applyPrefs();
    window.scrollTo(0, f * maxScroll());
  });
  document.addEventListener("click", (e) => {
    if (!$("aa").hidden && !e.target.closest("#aa,#aa-btn")) closeAa();
    if (!$("pr").hidden && !e.target.closest("#pr,#print-btn")) closePr();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { closeAa(); closePr(); }
    if (parse().view !== "chapter" || e.target.closest("input,textarea") || e.metaKey || e.ctrlKey || e.altKey) return;
    const r = parse(), go = e.key === "ArrowRight" ? r.n + 1 : e.key === "ArrowLeft" ? r.n - 1 : -1;
    if (go >= 0 && reading && reading.book.chapters[go]) location.hash = "#/" + r.id + "/" + go;
  });
  /* ---------- print: each book as a PDF, whole or a part at a time ----------
     The printed books are PDFs that library/build-pdfs.py makes from the layout below, so a page
     number is the same on every device and School can cite it. books/pages.js says where each part
     and chapter falls and names the PDFs. The print button lists the parts (the one you are in
     marked) and the whole book; each opens its PDF, which prints from the browser or the phone. */
  function printList(id, n) {
    const P = PAGES[id], pdf = (f) => "books/pdf/" + encodeURIComponent(f);
    const ch = n == null ? null : chPages(id, n);
    const item = (href, label, pages, here) => '<a' + (here ? ' class="here"' : "") + ' href="' + href + '" target="_blank" rel="noopener"><span>' + label +
      "</span><small>" + pages + "</small></a>";
    $("pr-list").innerHTML = P.parts.map((p) => item(pdf(p.pdf), "Part " + p.n + " · " + esc(p.title), p.from + "–" + p.to, ch && ch.part === p.n)).join("") +
      item(pdf(P.pdf), "Whole book", P.pages + " pages", false);
  }
  $("print-btn").addEventListener("click", () => {
    const r = parse();
    if (r.view === "shelf" || !PAGES[r.id]) return;
    const open = $("pr").hidden;
    closeAa();
    if (open) printList(r.id, r.view === "chapter" ? r.n : null);
    $("pr").hidden = !open; $("print-btn").setAttribute("aria-expanded", String(open));
  });
  $("pr").addEventListener("click", (e) => { if (e.target.closest("a")) closePr(); });

  /* The page layout the PDFs are printed from (see books.html's print styles): a title page with
     the cover, the contents, then each chapter on a new page, a part's opener above its first
     chapter. Headings are nested Contents / Part / Chapter so the PDF's outline reads the same way,
     and build-pdfs.py finds the pages from that outline. With `pages` (what pages.js holds for the
     book) the contents carries page numbers. Resolves once the notation is drawn. */
  const paper = $("print");
  function layout(id, pages) {
    const b = BY_ID[id];
    return Promise.all([loadBook(id), needMarked()]).then((x) => {
      const book = x[0], at = (i) => (pages ? (pages.chapters.find((c) => c.i === i) || {}).from || "" : "");
      const item = (c) => "<li><i>" + (c.num || "") + "</i><span>" + esc(c.title) + "</span><b>" + at(c.i) + "</b></li>";
      let h = '<section class="pp-title">' + (window.MusicCovers ? '<div class="pp-cover">' + MusicCovers.svg(b) + "</div>" : "") +
        '<div class="pp-name">' + esc(b.title) + "</div>" + (b.subtitle ? '<div class="pp-sub">' + esc(b.subtitle) + "</div>" : "") + "</section>";
      h += '<section class="pp-toc"><h1>Contents</h1>';
      const loose = book.chapters.filter((c) => !c.part);
      if (loose.length) h += '<ol class="pp-list">' + loose.map(item).join("") + "</ol>";
      book.parts.forEach((part) => {
        h += "<h3><small>Part " + part.n + "</small>" + esc(part.title) + '</h3><ol class="pp-list">' + book.chapters.filter((c) => c.part === part).map(item).join("") + "</ol>";
      });
      h += "</section>";
      book.chapters.forEach((c) => {
        h += '<section class="pp-ch" data-ch="' + c.i + '">';
        if (c.part && c.part.first === c.i) {
          h += '<header class="pp-part"><span class="pp-k">Part ' + c.part.n + "</span><h1>" + esc(c.part.title) + "</h1>" +
            (c.part.md ? '<div class="prose">' + md(c.part.md) + "</div>" : "") + "</header>";
        }
        const tag = c.part ? "h2" : "h1";
        h += '<header class="pp-head">' + (c.num ? '<span class="pp-k">Chapter ' + c.num + "</span>" : "") + "<" + tag + ">" + esc(c.title) + "</" + tag + "></header>" +
          '<div class="prose">' + md(c.md) + "</div></section>";
      });
      paper.className = "";
      paper.innerHTML = h;
      document.body.classList.add("printing");
      return dress(paper).then(() => (document.fonts ? document.fonts.ready : null)).then(() => ({
        // What build-pdfs.py checks the PDF's outline against, in order.
        parts: book.parts.map((p) => ({ n: p.n, title: p.title, course: p.course })),
        chapters: book.chapters.map((c) => ({ i: c.i, num: c.num, title: c.title, part: c.part ? c.part.n : 0, lesson: c.lesson || "" }))
      }));
    });
  }
  self.MusicBookPrint = { layout: layout };

  $("find-btn").addEventListener("click", () => { location.hash = "#/"; requestAnimationFrame(() => { const q = $("q"); if (q) q.focus(); }); });
  applyPrefs();

  /* ---------- getting around ---------- */
  function parse() {
    const p = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean).map((s) => { try { return decodeURIComponent(s); } catch (e) { return s; } });
    if (p[0] && BY_ID[p[0]]) {
      const n = parseInt(p[1], 10);
      if (p[1] != null && n >= 0 && String(n) === p[1]) return { view: "chapter", id: p[0], n: n };
      return { view: "book", id: p[0] };
    }
    return { view: "shelf" };
  }
  function route() {
    const r = parse();
    if (reading && endObs) endObs.disconnect();
    reading = null; clearTimeout(logTimer);
    if (r.view === "chapter") { renderChapter(r.id, r.n); return; }
    if (r.view === "book") renderBook(r.id); else renderShelf();
    window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", route);
  route();
  // Read ahead: once the shelf has been open, every book is on the device for reading offline.
  setTimeout(() => { BOOKS.forEach((b) => loadBook(b.id).catch(() => {})); }, 2500);

  /* ---------- account sync: book by book, the newer place wins and finished chapters add up ---------- */
  let syncBusy = false, syncTimer = 0;
  const cloud = () => (self.MusicCloud && MusicCloud.configured && MusicCloud.user()) ? MusicCloud : null;
  function queueSync(ms) { if (!cloud()) return; clearTimeout(syncTimer); syncTimer = setTimeout(syncNow, ms == null ? 2500 : ms); }
  function merge(a, b) {
    const out = {};
    Object.keys(a).concat(Object.keys(b || {})).forEach((id) => {
      if (out[id]) return;
      const x = a[id], y = b && b[id];
      if (!x || !y) { out[id] = JSON.parse(JSON.stringify(x || y)); return; }
      const newer = (y.t || 0) > (x.t || 0) ? y : x;
      const read = Object.assign({}, y.read || {}, x.read || {});
      out[id] = { ch: newer.ch, y: newer.y, t: Math.max(x.t || 0, y.t || 0), read: read };
    });
    return out;
  }
  const sig = (books) => JSON.stringify(Object.keys(books).sort().map((k) => [k, books[k].ch, books[k].y, books[k].t, Object.keys(books[k].read).sort()]));
  async function syncNow() {
    const c = cloud();
    if (!c) return;
    if (syncBusy) { queueSync(1500); return; }
    syncBusy = true;
    try {
      const me = c.user(), last = lsGet(CLOUD_USER);
      if (last && last !== me.id) return;                      // another person's reading on this device: leave both alone
      const remote = await c.load("books");
      const rBooks = remote && remote.books && typeof remote.books === "object" ? clean({ books: remote.books }).books : null;
      const merged = merge(state.books, rBooks);
      if (sig(merged) !== sig(state.books)) {
        state.books = merged; save(false);
        const r = parse(); if (r.view !== "chapter") route();
      }
      if (!rBooks || sig(merged) !== sig(rBooks)) await c.save("books", { app: "books", version: 1, savedAt: Date.now(), books: merged });
      lsSet(CLOUD_USER, me.id);
      lsSet(SYNCED, String(Date.now()));
    } catch (e) { /* offline or not set up: tried again at the next save */ }
    finally { syncBusy = false; }
  }
  if (self.MusicCloud && MusicCloud.configured) {
    MusicCloud.ready.then(() => { if (cloud()) syncNow(); });
    MusicCloud.onChange(() => { if (cloud()) syncNow(); });
  }
  window.addEventListener("pagehide", () => { if (reading) { clearTimeout(scrollSave); const p = place(reading.id); if (p.ch === reading.ch) { p.y = Math.round(Math.min(1, scrollY / maxScroll()) * 1000) / 1000; save(false); } } });

  /* ---------- assistant: it can see the chapter you are reading ---------- */
  if (window.MusicAssistant) MusicAssistant.mount({
    app: "library", button: $("ai-btn"),
    context: () => {
      const r = parse();
      if (r.view === "chapter" && reading) {
        const b = BY_ID[reading.id], c = reading.c;
        const where = c.fore ? "the foreword" : "chapter " + c.num + ", “" + c.title + "”" + (c.part ? " (Part " + c.part.n + ": " + c.part.title + ")" : "");
        const text = c.md.length > 7000 ? c.md.slice(0, 7000) + " …" : c.md;
        return "In Library's Bookshelf, reading the book “" + b.title + "”, " + where + ". \"This chapter\" means it. Its text:\n\n" + text;
      }
      if (r.view === "book") return "In Library's Bookshelf, looking at the contents of the book “" + BY_ID[r.id].title + "”.";
      return "In Library's Bookshelf. Books: " + BOOKS.map((b) => b.title).join(", ") + ".";
    }
  });

  /* ---------- offline: Music's shared service worker, one folder up ---------- */
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
    window.addEventListener("load", () => { navigator.serviceWorker.register("../sw.js").catch(() => {}); });
  }
})();
