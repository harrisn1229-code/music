/* Bookshelf's covers and shelves, shared by the home screen's Library tab and Bookshelf itself.

   Every book has a cover of its own, drawn here: a cloth colour, a line drawing of what the book is
   about (a stacked triad for Music Fundamentals, a step grid for Beat & Arrangement, a fretboard for
   Guitar...) and the title. A book without a design of its own gets a plain one in its colour.
   Covers are SVG, so they are sharp at any size and need nothing to download.

   MusicCovers.svg(book, {progress, current})   one cover: progress 0–1 draws a reading strip along
                                                its foot, current hangs a ribbon from its top
   MusicCovers.bookcase(el, books, opts)        the books face-out on shelves, as many to a shelf as
                                                fit (three on a phone), in the order given (class
                                                books, then topic books). opts:
                                                  href(book)      where a cover goes
                                                  progress(book)  0–1, or null when not started
                                                  current(book)   true for the book being read
                                                Redraws itself when its width changes. */
(function () {
  "use strict";
  var W = 120, H = 180;
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var r1 = function (n) { return Math.round(n * 10) / 10; };

  /* ---------- the drawings (120 x 180; the area above the title runs y 26–108) ---------- */
  function staff(y0, gap, x0, x1, ink, op) {
    var s = "";
    for (var i = 0; i < 5; i++) s += '<path d="M' + x0 + " " + (y0 + i * gap) + "H" + x1 + '" stroke="' + ink + '" stroke-opacity="' + op + '" stroke-width=".8"/>';
    return s;
  }
  function head(x, y, fill, stroke) {
    return '<ellipse cx="' + x + '" cy="' + y + '" rx="4.3" ry="3.1" transform="rotate(-22 ' + x + " " + y + ')" fill="' + (fill || "none") + '"' + (stroke ? ' stroke="' + stroke + '" stroke-width="1.1"' : "") + "/>";
  }
  function wave(kind, y, amp, x0, x1, stroke, width) {
    var d = "", n = 3, w = (x1 - x0) / n, i, x;
    if (kind === "sine") {
      d = "M" + x0 + " " + y;
      for (i = 0; i < n * 2; i++) { x = x0 + (i + 0.5) * (w / 2); d += " Q" + r1(x) + " " + r1(y + (i % 2 ? amp : -amp) * 1.9) + " " + r1(x0 + (i + 1) * (w / 2)) + " " + y; }
    } else if (kind === "saw") {
      d = "M" + x0 + " " + (y + amp);
      for (i = 0; i < n; i++) { x = x0 + (i + 1) * w; d += " L" + r1(x) + " " + (y - amp) + " L" + r1(x) + " " + (y + amp); }
    } else {
      d = "M" + x0 + " " + (y + amp);
      for (i = 0; i < n; i++) { x = x0 + i * w; d += " L" + r1(x) + " " + (y - amp) + " L" + r1(x + w / 2) + " " + (y - amp) + " L" + r1(x + w / 2) + " " + (y + amp) + " L" + r1(x + w) + " " + (y + amp); }
    }
    return '<path d="' + d + '" fill="none" stroke="' + stroke + '" stroke-width="' + (width || 1.4) + '" stroke-linejoin="round" stroke-linecap="round"/>';
  }

  var DESIGNS = {
    // A triad stacked on the staff, inside the circle of keys.
    fundamentals: { bg: "#1E355E", ink: "#F2E8D5", accent: "#D9A441", art: function (c) {
      var s = '<circle cx="61" cy="64" r="36" fill="none" stroke="' + c.ink + '" stroke-opacity=".22" stroke-width=".8"/>';
      for (var i = 0; i < 12; i++) {
        var a = i * Math.PI / 6, x1 = 61 + Math.sin(a) * 36, y1 = 64 - Math.cos(a) * 36, x2 = 61 + Math.sin(a) * 40.5, y2 = 64 - Math.cos(a) * 40.5;
        s += '<path d="M' + r1(x1) + " " + r1(y1) + "L" + r1(x2) + " " + r1(y2) + '" stroke="' + (i ? c.ink : c.accent) + '" stroke-opacity="' + (i ? ".45" : "1") + '" stroke-width="1.1" stroke-linecap="round"/>';
      }
      s += staff(50, 7, 22, 100, c.ink, ".55");
      s += '<path d="M30 46v14M33 45v14M28.5 50.5l6-1.6M28.5 55.5l6-1.6" stroke="' + c.ink + '" stroke-opacity=".7" stroke-width=".9"/>';
      s += head(62, 78, c.accent) + head(62, 71, c.accent) + head(62, 64, c.accent);
      s += '<path d="M66 63.4V36" stroke="' + c.accent + '" stroke-width="1.2"/>';
      return s;
    } },
    // Beats divided and divided again: the grid under every rhythm.
    "reading-rhythm": { bg: "#EDE3CE", ink: "#1E1C1A", accent: "#C2452D", art: function (c) {
      var s = "", x0 = 16, w = 90, rows = [1, 2, 4, 8, 16], rests = { 3: [2, 5], 4: [3, 6, 11, 14] };
      rows.forEach(function (n, r) {
        var g = n > 8 ? 1.6 : 2.2, cw = (w - g * (n - 1)) / n, y = 32 + r * 15;
        for (var i = 0; i < n; i++) {
          var rest = rests[r] && rests[r].indexOf(i) >= 0, x = x0 + i * (cw + g);
          var col = r === 4 ? c.accent : c.ink;
          s += '<rect x="' + r1(x) + '" y="' + y + '" width="' + r1(cw) + '" height="8" rx="1" ' + (rest ? 'fill="none" stroke="' + col + '" stroke-width=".8"' : 'fill="' + col + '"' + (r < 4 ? ' fill-opacity="' + (0.85 - r * 0.12) + '"' : "")) + "/>";
        }
      });
      return s;
    } },
    // A melody line over four chords.
    songwriting: { bg: "#A9472A", ink: "#F6EAD8", accent: "#F2C46D", art: function (c) {
      var s = "";
      for (var i = 0; i < 4; i++) s += '<rect x="' + (16 + i * 23) + '" y="84" width="20" height="16" rx="2" fill="none" stroke="' + c.ink + '" stroke-opacity=".6" stroke-width=".9"/>';
      ["I", "V", "vi", "IV"].forEach(function (t, i) { s += '<text x="' + (26 + i * 23) + '" y="95" text-anchor="middle" font-family="Iowan Old Style,Georgia,serif" font-size="7.5" font-style="italic" fill="' + c.ink + '" fill-opacity=".75">' + t + "</text>"; });
      var pts = [[20, 68], [32, 56], [44, 60], [56, 44], [68, 50], [80, 36], [92, 42], [102, 30]];
      s += '<path d="M20 68 C26 60,28 56,32 56 S40 62,44 60 S50 44,56 44 S64 52,68 50 S76 36,80 36 S88 44,92 42 S99 32,102 30" fill="none" stroke="' + c.accent + '" stroke-width="1.6" stroke-linecap="round"/>';
      pts.forEach(function (p) { s += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="2.4" fill="' + c.accent + '"/>'; });
      return s;
    } },
    // Sound spreading out from one note.
    "ear-training": { bg: "#1E6B66", ink: "#E8F1EC", accent: "#F2C14E", art: function (c) {
      var s = "", cx = 34, cy = 66;
      [10, 19, 28, 37, 46, 55, 64].forEach(function (r, i) {
        var a = 0.95, x1 = cx + Math.cos(-a) * r, y1 = cy + Math.sin(-a) * r, y2 = cy + Math.sin(a) * r;
        s += '<path d="M' + r1(x1) + " " + r1(y1) + " A" + r + " " + r + " 0 0 1 " + r1(x1) + " " + r1(y2) + '" fill="none" stroke="' + (i === 3 ? c.accent : c.ink) + '" stroke-opacity="' + (i === 3 ? 1 : (0.85 - i * 0.1)) + '" stroke-width="' + (i === 3 ? 1.6 : 1.1) + '" stroke-linecap="round"/>';
      });
      return s + '<circle cx="' + cx + '" cy="' + cy + '" r="3.4" fill="' + c.accent + '"/>';
    } },
    // A step sequencer, and the song's sections laid out under it.
    "beat-arrangement": { bg: "#1D1D20", ink: "#EFEDE8", accent: "#EA5B3A", art: function (c) {
      var s = "", cell = 9, g = 2.6, rows = [
        { on: [0, 1, 2, 3, 4, 5, 6, 7], col: c.ink, op: ".35" },
        { on: [2, 6], col: c.ink, op: ".9" },
        { on: [0, 3, 5], col: c.accent, op: "1" },
        { on: [0, 4, 7], col: c.accent, op: ".55" }];
      rows.forEach(function (row, r) {
        for (var i = 0; i < 8; i++) {
          var x = 16 + i * (cell + g), y = 34 + r * (cell + g), on = row.on.indexOf(i) >= 0;
          s += '<rect x="' + r1(x) + '" y="' + r1(y) + '" width="' + cell + '" height="' + cell + '" rx="1.6" ' + (on ? 'fill="' + row.col + '" fill-opacity="' + row.op + '"' : 'fill="none" stroke="' + c.ink + '" stroke-opacity=".22" stroke-width=".8"') + "/>";
        }
      });
      var x = 16;
      [[10, ".35"], [22, ".6"], [16, "1"], [22, ".6"], [16, "1"]].forEach(function (b, i) {
        s += '<rect x="' + x + '" y="88" width="' + b[0] + '" height="9" rx="1.6" fill="' + (b[1] === "1" ? c.accent : c.ink) + '" fill-opacity="' + (b[1] === "1" ? 1 : b[1]) + '"/>';
        x += b[0] + 2; void i;
      });
      return s;
    } },
    // The three basic waveforms.
    "sound-design": { bg: "#22473A", ink: "#E8EFE6", accent: "#F0B65A", art: function (c) {
      return wave("sine", 40, 8, 18, 102, c.ink) + wave("saw", 66, 8, 18, 102, c.accent, 1.6) + wave("square", 92, 8, 18, 102, c.ink);
    } },
    // A record: the voice in front, the finished master at the end.
    "vocals-release": { bg: "#6B1E2A", ink: "#F4E5DE", accent: "#E9B44C", art: function (c) {
      var s = '<circle cx="60" cy="66" r="40" fill="#000" fill-opacity=".28"/>';
      [37, 33, 29, 25, 21, 17].forEach(function (r) { s += '<circle cx="60" cy="66" r="' + r + '" fill="none" stroke="' + c.ink + '" stroke-opacity=".2" stroke-width=".7"/>'; });
      s += '<path d="M33 45 A34 34 0 0 1 52 33" fill="none" stroke="' + c.ink + '" stroke-opacity=".55" stroke-width="1.2" stroke-linecap="round"/>';
      return s + '<circle cx="60" cy="66" r="11" fill="' + c.accent + '"/><circle cx="60" cy="66" r="1.8" fill="' + c.bg + '"/>';
    } },
    // Notes on the staff, the same notes on the strings.
    "guitar-reading": { bg: "#34495E", ink: "#EEF1F4", accent: "#E0A458", art: function (c) {
      var s = staff(32, 6, 16, 104, c.ink, ".6"), i;
      for (i = 0; i < 6; i++) s += '<path d="M16 ' + (72 + i * 6) + 'H104" stroke="' + c.ink + '" stroke-opacity=".45" stroke-width=".7"/>';
      var notes = [[30, 59, 72 + 4 * 6, "3"], [46, 56, 72 + 3 * 6, "0"], [62, 53, 72 + 3 * 6, "2"], [78, 50, 72 + 3 * 6, "3"], [94, 47, 72 + 2 * 6, "0"]];
      notes.forEach(function (n) {
        s += '<path d="M' + n[0] + " " + (n[1] + 4) + "V" + (n[2] - 4) + '" stroke="' + c.accent + '" stroke-opacity=".45" stroke-width=".7" stroke-dasharray="1.4 1.8"/>';
        s += head(n[0], n[1], c.accent);
        s += '<rect x="' + (n[0] - 3.4) + '" y="' + (n[2] - 3.6) + '" width="6.8" height="7.2" fill="' + c.bg + '"/>';
        s += '<text x="' + n[0] + '" y="' + (n[2] + 2.6) + '" text-anchor="middle" font-family="ui-monospace,Menlo,monospace" font-size="7.2" font-weight="700" fill="' + c.ink + '">' + n[3] + "</text>";
      });
      s += '<path d="M22 59.5H38" stroke="' + c.ink + '" stroke-opacity=".6" stroke-width=".8"/>';
      return s;
    } },
    // Five fingers over five keys.
    "piano-technique": { bg: "#F1ECE2", ink: "#1B1A18", accent: "#2F5FB3", art: function (c) {
      var s = "", kw = 90 / 7, i;
      for (i = 0; i < 7; i++) s += '<rect x="' + r1(16 + i * kw) + '" y="58" width="' + r1(kw) + '" height="46" rx="1" fill="#FFFDF8" stroke="' + c.ink + '" stroke-width=".9"/>';
      [1, 2, 4, 5, 6].forEach(function (k) { s += '<rect x="' + r1(16 + k * kw - 3.8) + '" y="58" width="7.6" height="28" rx="1" fill="' + c.ink + '"/>'; });
      for (i = 0; i < 5; i++) {
        var x = r1(16 + (i + 0.5) * kw);
        s += '<circle cx="' + x + '" cy="44" r="5.4" fill="none" stroke="' + c.accent + '" stroke-width="1.1"/>';
        s += '<text x="' + x + '" y="46.6" text-anchor="middle" font-family="Iowan Old Style,Georgia,serif" font-size="7.6" font-weight="700" fill="' + c.accent + '">' + (i + 1) + "</text>";
        s += '<circle cx="' + x + '" cy="98" r="1.6" fill="' + c.accent + '"/>';
      }
      return s;
    } },
    // ii, V, I: three chords stacked in thirds, the extensions lit, the guide tones joined.
    "jazz-harmony": { bg: "#131C33", ink: "#F2E7CF", accent: "#E07A5F", art: function (c) {
      var s = "", cols = [[30, 4, 2], [60, 5, 3], [90, 6, 3]];
      s += '<path d="M30 81 C42 81,48 72,60 72 S78 81,90 81" fill="none" stroke="' + c.ink + '" stroke-opacity=".35" stroke-width=".9" stroke-dasharray="2 2"/>';
      cols.forEach(function (col) {
        for (var i = 0; i < col[1]; i++) {
          var y = 99 - i * 9, ext = i >= col[1] - col[2] + 1 && i > 3;
          s += '<circle cx="' + col[0] + '" cy="' + y + '" r="3.7" ' + (ext ? 'fill="' + c.accent + '"' : i === 0 ? 'fill="' + c.ink + '"' : 'fill="none" stroke="' + c.ink + '" stroke-width="1.1"') + "/>";
        }
      });
      s += '<path d="M18 34h84" stroke="' + c.accent + '" stroke-width="1.2" stroke-linecap="round"/><path d="M18 39h56" stroke="' + c.ink + '" stroke-opacity=".4" stroke-width=".8" stroke-linecap="round"/>';
      return s;
    } },
    // The neck: frets narrowing up the board, the dots, one shape fingered.
    guitar: { bg: "#C8952E", ink: "#23190F", accent: "#7C2D1D", art: function (c) {
      var s = '<rect x="12" y="44" width="108" height="50" fill="#000" fill-opacity=".08"/>', i;
      s += '<path d="M14 44V94" stroke="' + c.ink + '" stroke-width="3"/>';
      var fx = [14, 32, 49, 65, 80, 94, 107, 119];
      for (i = 1; i < fx.length; i++) s += '<path d="M' + fx[i] + ' 44V94" stroke="' + c.ink + '" stroke-opacity=".55" stroke-width="1"/>';
      for (i = 0; i < 6; i++) s += '<path d="M12 ' + (47 + i * 8.8) + 'H120" stroke="' + c.ink + '" stroke-width="' + (0.5 + i * 0.16) + '"/>';
      [[(fx[2] + fx[3]) / 2, 69], [(fx[4] + fx[5]) / 2, 69], [(fx[6] + fx[7]) / 2, 69]].forEach(function (p) { s += '<circle cx="' + r1(p[0]) + '" cy="' + p[1] + '" r="2.4" fill="' + c.ink + '" fill-opacity=".3"/>'; });
      [[1, 1], [2, 3], [3, 4]].forEach(function (p) { s += '<circle cx="' + r1((fx[p[0]] + fx[p[0] + 1]) / 2) + '" cy="' + r1(47 + p[1] * 8.8) + '" r="3.6" fill="' + c.accent + '"/>'; });
      return s;
    } },
    // Four heavy strings and one long, low wave.
    bass: { bg: "#262838", ink: "#ECE5D6", accent: "#D9A441", art: function (c) {
      var s = "";
      [44, 57, 70, 83].forEach(function (y, i) { s += '<path d="M12 ' + y + 'H120" stroke="' + c.ink + '" stroke-opacity="' + (0.35 + i * 0.12) + '" stroke-width="' + (1 + i * 0.45) + '"/>'; });
      s += '<path d="M14 64 C30 22,46 22,60 64 S90 106,106 64" fill="none" stroke="' + c.accent + '" stroke-width="2" stroke-linecap="round"/>';
      return s;
    } }
  };
  // A book with no design of its own: its colour and an open book.
  function plainDesign(book) {
    var bg = (book.colour && book.colour[0]) || "#8A5A2B";
    return { bg: bg, ink: "#F4EDE2", accent: "#F4EDE2", art: function (c) {
      return '<path d="M60 48C52 42 40 40 26 42v46c14-2 26 0 34 6 8-6 20-8 34-6V42c-14-2-26 0-34 6z" fill="none" stroke="' + c.ink + '" stroke-opacity=".75" stroke-width="1.3" stroke-linejoin="round"/><path d="M60 48v46" stroke="' + c.ink + '" stroke-opacity=".75" stroke-width="1.3"/>';
    } };
  }

  /* ---------- the title, set at the foot of the cover ---------- */
  function wrapTitle(title) {
    var words = String(title).split(/\s+/), lines = [], cur = "";
    words.forEach(function (w) {
      if (cur && (cur + " " + w).length > 12) { lines.push(cur); cur = w; } else cur = cur ? cur + " " + w : w;
    });
    if (cur) lines.push(cur);
    return lines;
  }
  function titleSVG(book, c) {
    var lines = wrapTitle(book.title), longest = Math.max.apply(null, lines.map(function (l) { return l.length; }));
    var size = lines.length > 2 || longest > 11 ? 12.4 : 14.2, lh = size * 1.12;
    var y = 166 - (lines.length - 1) * lh;
    return '<text x="16" y="' + r1(y) + '" font-family="Iowan Old Style,Charter,Georgia,serif" font-size="' + size + '" font-weight="700" letter-spacing="-.1" fill="' + c.ink + '">' +
      lines.map(function (l, i) { return '<tspan x="16" y="' + r1(y + i * lh) + '">' + esc(l) + "</tspan>"; }).join("") + "</text>";
  }

  var uid = 0;
  function svg(book, o) {
    o = o || {};
    var d = DESIGNS[book.id] || plainDesign(book), c = { bg: d.bg, ink: d.ink, accent: d.accent };
    var id = "cv" + (++uid);
    var light = /^#(E|F)/i.test(c.bg);
    var s = '<svg class="bk-svg" viewBox="0 0 ' + W + " " + H + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' + esc(book.title) + '">';
    s += '<defs><linearGradient id="' + id + 'g" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity="' + (light ? ".16" : ".34") + '"/><stop offset=".06" stop-color="#000" stop-opacity="0"/><stop offset=".075" stop-color="#fff" stop-opacity="' + (light ? ".35" : ".1") + '"/><stop offset=".1" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".06"/></linearGradient></defs>';
    s += '<rect width="' + W + '" height="' + H + '" fill="' + c.bg + '"/>';
    if (book.class) s += '<text x="16" y="21" font-family="-apple-system,BlinkMacSystemFont,system-ui,sans-serif" font-size="6.4" font-weight="800" letter-spacing="1.3" fill="' + c.accent + '">CLASS ' + esc(book.class) + "</text>";
    s += d.art(c);
    s += '<path d="M16 ' + (book.title.length > 22 || wrapTitle(book.title).length > 2 ? 126 : 136) + 'h18" stroke="' + c.accent + '" stroke-width="1.4" stroke-linecap="round"/>';
    s += titleSVG(book, c);
    s += '<rect width="' + W + '" height="' + H + '" fill="url(#' + id + 'g)"/>';
    if (o.progress != null && o.progress > 0) {
      s += '<rect y="' + (H - 4) + '" width="' + W + '" height="4" fill="#000" fill-opacity=".22"/>';
      s += '<rect y="' + (H - 4) + '" width="' + r1(Math.min(1, o.progress) * W) + '" height="4" fill="' + c.accent + '"/>';
    }
    if (o.current) s += '<path d="M94 0h10v24l-5-4.6-5 4.6z" fill="' + c.accent + '"/><path d="M94 0h10v2H94z" fill="#000" fill-opacity=".2"/>';
    return s + "</svg>";
  }

  /* ---------- the bookcase ---------- */
  var CSS = [
    ".bk-case{--bk-gap:1rem;--plank-top:#D9CBB3;--plank:#C2B092;--plank-edge:#A8957A;--plank-shade:rgb(60 40 20 / .22)}",
    "@media (prefers-color-scheme: dark){:root:not([data-theme=light]) .bk-case{--plank-top:#4A4036;--plank:#3A3129;--plank-edge:#2A231D;--plank-shade:rgb(0 0 0 / .5)}}",
    ":root[data-theme=dark] .bk-case{--plank-top:#4A4036;--plank:#3A3129;--plank-edge:#2A231D;--plank-shade:rgb(0 0 0 / .5)}",
    ".bk-shelf{position:relative;margin-bottom:1.6rem}",
    ".bk-row{display:grid;grid-template-columns:repeat(var(--cols),minmax(0,1fr));gap:var(--bk-gap);align-items:end;padding:0 .4rem;position:relative;z-index:1}",
    ".bk-plank{height:.7rem;margin-top:-.15rem;border-radius:.2rem .2rem .35rem .35rem;background:linear-gradient(var(--plank-top) 0,var(--plank-top) 22%,var(--plank) 23%,var(--plank) 78%,var(--plank-edge) 100%);box-shadow:0 .5rem .9rem -.35rem var(--plank-shade)}",
    ".bk-book{display:block;position:relative;border-radius:.2rem .4rem .4rem .2rem;overflow:hidden;line-height:0;aspect-ratio:2/3;box-shadow:0 1px 1px rgb(0 0 0 / .14),0 .55rem .9rem -.4rem rgb(0 0 0 / .45);transform-origin:50% 100%;transition:transform .15s ease;-webkit-tap-highlight-color:transparent}",
    ".bk-book:active{transform:scale(.96)}",
    "@media (hover:hover){.bk-book:hover{transform:translateY(-.25rem)}}",
    ".bk-book:focus-visible{outline:3px solid var(--focus,#8A5A2B);outline-offset:3px}",
    ".bk-svg{display:block;width:100%;height:100%}",
    ".bk-thumb{flex:none;width:2.4rem;border-radius:.15rem .3rem .3rem .15rem;overflow:hidden;line-height:0;box-shadow:0 1px 2px rgb(0 0 0 / .25)}"
  ].join("\n");
  function style() {
    if (document.getElementById("bk-css")) return;
    var st = document.createElement("style"); st.id = "bk-css"; st.textContent = CSS;
    document.head.appendChild(st);
  }
  function bookcase(el, books, opts) {
    style();
    opts = opts || {};
    var groups = [books.slice()];   // one run of books, class books first, filling every shelf
    var lastCols = 0;
    function draw(force) {
      var w = el.clientWidth || 360;
      var cols = Math.max(3, Math.min(8, Math.floor((w + 16) / (104 + 16))));
      if (!force && cols === lastCols) return;
      lastCols = cols;
      var h = "";
      groups.forEach(function (g) {
        for (var i = 0; i < g.length; i += cols) {
          h += '<div class="bk-shelf"><div class="bk-row" style="--cols:' + cols + '">' + g.slice(i, i + cols).map(function (b) {
            var p = opts.progress ? opts.progress(b) : null;
            return '<a class="bk-book" href="' + esc(opts.href ? opts.href(b) : "#") + '">' + svg(b, { progress: p, current: opts.current ? opts.current(b) : false }) + "</a>";
          }).join("") + '</div><div class="bk-plank"></div></div>';
        }
      });
      el.innerHTML = '<div class="bk-case">' + h + "</div>";
    }
    draw(true);
    if (window.ResizeObserver && !el._bkObs) { el._bkObs = new ResizeObserver(function () { draw(false); }); el._bkObs.observe(el); }
    return { redraw: function () { draw(true); } };
  }
  // Where each book stands, from Bookshelf's saved reading ("library:books:v1"): progress 0–1, and
  // the one being read (opened most recently and not yet finished).
  function reading(books) {
    var st = null;
    try { st = JSON.parse(localStorage.getItem("library:books:v1") || "null"); } catch (e) {}
    var all = (st && st.books) || {}, cur = null, curT = 0;
    var prog = function (b) {
      var p = all[b.id]; if (!p || !p.t) return null;
      var n = Object.keys(p.read || {}).length;
      return b.chapters ? Math.max(0.02, n / b.chapters) : null;
    };
    books.forEach(function (b) { var p = all[b.id]; var f = prog(b); if (p && p.t > curT && f != null && f < 1) { cur = b.id; curT = p.t; } });
    return { progress: prog, current: function (b) { return b.id === cur; } };
  }

  self.MusicCovers = { svg: svg, bookcase: bookcase, reading: reading, style: style, designs: DESIGNS };
})();
