/* Melody breakdown: what each note does over the chords, and what the melody does as a whole. Pure functions (no DOM).

   MelodyAnalyze.analyze({ notes: [{m, t, d}], beats, pc (key tonic), semis (key scale), prog (from MelodyChords.build, or null),
                           degs (optional: array of 12 key-degree labels by semitone above the tonic), nm (optional: midi -> note name) })
   -> { rows, summary }
   row = { k, m, t, bar, beat ("1", "2&"), strong, chord (symbol or null), onChange, deg (degree in the key), inKey, ivl (interval over the chord),
           role ("ct" chord tone | "tension" | "nct" | "scale" | "out"), nct (type or null), avoid, move: {dir, size, semis} | null }
   Strong beats are 1 and 3. NCT types: passing, upper neighbour, lower neighbour, appoggiatura, escape tone, suspension, retardation,
   anticipation, pedal, chromatic passing, chromatic neighbour, chromatic approach, outside (outside the key, unprepared). */
(function (root) {
  "use strict";
  var Ch = typeof require === "function" && typeof module !== "undefined" ? require("./chords.js") : root.MelodyChords;
  var mod12 = function (n) { return ((n % 12) + 12) % 12; };
  var TABLE = ["1", "♭2", "2", "♭3", "3", "4", "♭5", "5", "♭6", "6", "♭7", "7"];
  var TENSIONS = ["9", "11", "♯11", "13", "♭9", "♯9", "♭13"];
  var step = function (a, b) { var d = Math.abs(a - b); return d === 1 || d === 2; };
  var sgn = function (n) { return n > 0 ? 1 : n < 0 ? -1 : 0; };
  var near = function (a, b) { return Math.abs(a - b) < 1e-6; };

  function beatLabel(t) {
    var b = ((t % 4) + 4) % 4, whole = Math.floor(b + 1e-6), f = b - whole;
    return String(whole + 1) + (near(f, 0) ? "" : near(f, 0.5) ? "&" : near(f, 0.25) ? "e" : near(f, 0.75) ? "a" : "+");
  }

  function analyze(o) {
    var notes = o.notes, pc = o.pc, inKey = {}, i;
    o.semis.forEach(function (s) { inKey[mod12(pc + s)] = 1; });
    var tl = o.prog ? Ch.timeline(o.prog) : null, total = o.prog ? o.prog.beats : 0;
    function chordAt(t) {
      if (!tl || !tl.length) return null;
      var tp = ((t % total) + total) % total;
      for (var j = 0; j < tl.length; j++) if (tp >= tl[j].start - 1e-6 && tp < tl[j].end - 1e-6) return { e: tl[j], idx: j, atStart: near(tp, tl[j].start) };
      return { e: tl[tl.length - 1], idx: tl.length - 1, atStart: false };
    }
    var ctxs = notes.map(function (n) { return chordAt(n.t); });
    var isTone = function (k) { var c = ctxs[k]; return !!c && c.e.chord.tones.some(function (t) { return mod12(c.e.chord.root + t.s) === mod12(notes[k].m); }); };
    var isBasic = function (k) { var c = ctxs[k]; return !!c && c.e.chord.tones.some(function (t) { return !t.ext && mod12(c.e.chord.root + t.s) === mod12(notes[k].m); }); };

    function nctType(k) {
      var m = notes[k].m, p = k > 0 ? notes[k - 1].m : null, n = k < notes.length - 1 ? notes[k + 1].m : null, c = ctxs[k], cn = k < notes.length - 1 ? ctxs[k + 1] : null;
      var out = !inKey[mod12(m)], pre = out ? "chromatic " : "";
      if (p !== null && n !== null && p === m && n === m) return "pedal";
      if (n === m && cn && cn.idx !== c.idx && isTone(k + 1) && !isTone(k)) return "anticipation";
      if (p !== null && p === m && c.atStart && ctxs[k - 1].idx !== c.idx && n !== null && step(m, n) && isTone(k + 1)) return n < m ? "suspension" : "retardation";
      if (p !== null && n !== null && step(p, m) && step(m, n) && sgn(m - p) === sgn(n - m)) return out ? "chromatic passing" : "passing";
      if (p !== null && n !== null && p === n && step(p, m)) return out ? "chromatic neighbour" : m > p ? "upper neighbour" : "lower neighbour";
      if (p !== null && n !== null && Math.abs(m - p) >= 3 && step(m, n) && isTone(k + 1)) return out ? "chromatic approach" : "appoggiatura";
      if (p !== null && n !== null && step(p, m) && Math.abs(n - m) >= 3 && sgn(n - m) !== sgn(m - p)) return "escape tone";
      if (out && n !== null && Math.abs(n - m) === 1 && isTone(k + 1)) return "chromatic approach";
      return null;
    }

    var rows = notes.map(function (n, k) {
      var c = ctxs[k], rel = mod12(n.m - pc), ik = !!inKey[mod12(n.m)];
      var row = { k: k, m: n.m, t: n.t, d: n.d, bar: Math.floor(n.t / 4 + 1e-6) + 1, beat: beatLabel(n.t), strong: near(n.t % 2, 0), chord: c ? c.e.chord.sym : null, onChange: !!(c && c.atStart),
        deg: (o.degs && o.degs[rel]) || TABLE[rel], inKey: ik, ivl: null, stated: false, role: ik ? "scale" : "out", nct: null, avoid: false, move: null };
      if (k > 0) { var s = n.m - notes[k - 1].m, a = Math.abs(s); row.move = { dir: s > 0 ? "up" : s < 0 ? "down" : "same", size: a === 0 ? "repeat" : a <= 2 ? "step" : a <= 4 ? "skip" : "leap", semis: a }; }
      if (c) {
        var ch = c.e.chord, tone = null;
        ch.tones.forEach(function (t) { if (mod12(ch.root + t.s) === mod12(n.m)) tone = t; });
        row.stated = !!tone;
        row.ivl = tone ? tone.l : Ch.labelOf(ch, n.m);
        row.avoid = !tone && ch.tones.some(function (t) { return mod12(ch.root + t.s + 1) === mod12(n.m); });
        if (tone && !tone.ext) row.role = "ct";
        else if (tone) row.role = "tension";
        else {
          var ty = nctType(k);
          if (ty) { row.role = "nct"; row.nct = ty; }
          else if (ik) row.role = "tension";
          else { row.role = "nct"; row.nct = "outside"; }
        }
      }
      return row;
    });
    return { rows: rows, summary: summarize(o, rows) };
  }

  function summarize(o, rows) {
    var nm = o.nm || function (m) { return String(m); }, notes = o.notes, S = {}, n = rows.length;
    var ms = notes.map(function (x) { return x.m; }), hi = Math.max.apply(null, ms), lo = Math.min.apply(null, ms);
    S.range = { lo: lo, hi: hi, span: hi - lo, text: nm(lo) + "–" + nm(hi) + " · " + (hi - lo) + " semitones" };
    var ih = ms.indexOf(hi), il = ms.indexOf(lo), first = ms[0], last = ms[n - 1], changes = 0;
    for (var i = 2; i < n; i++) if (sgn(ms[i] - ms[i - 1]) * sgn(ms[i - 1] - ms[i - 2]) < 0) changes++;
    var c;
    if (hi - lo < 3) c = "level";
    else if (ih > 0 && ih < n - 1 && hi - first >= 2 && hi - last >= 2) c = "arch";
    else if (il > 0 && il < n - 1 && first - lo >= 2 && last - lo >= 2) c = "valley";
    else if (last - first >= 4 && changes <= 2) c = "ascending";
    else if (first - last >= 4 && changes <= 2) c = "descending";
    else if (changes >= 3) c = "wave";
    else c = last > first ? "ascending" : last < first ? "descending" : "wave";
    S.contour = c;
    S.high = { k: ih, bar: rows[ih].bar, text: "High point " + nm(hi) + " on note " + (ih + 1) + (o.prog ? ", bar " + rows[ih].bar : "") };
    var strong = rows.filter(function (r) { return r.strong || r.onChange; }), withChord = strong.filter(function (r) { return r.chord; });
    S.strongCT = withChord.length ? { n: withChord.filter(function (r) { return r.stated; }).length, total: withChord.length } : null;
    if (S.strongCT) S.strongCT.pct = Math.round(100 * S.strongCT.n / S.strongCT.total);
    var mv = { step: 0, skip: 0, leap: 0, repeat: 0 };
    rows.forEach(function (r) { if (r.move) mv[r.move.size]++; });
    S.motion = mv;
    S.outside = rows.filter(function (r) { return !r.inKey; }).map(function (r) { return { k: r.k, name: nm(r.m) }; });
    // repeated bars: same rhythm, same interval shape
    var byBar = {};
    rows.forEach(function (r) { (byBar[r.bar] = byBar[r.bar] || []).push(r); });
    var bars = Object.keys(byBar).map(Number).sort(function (a, b) { return a - b; }), motifs = [];
    function sig(b, kind) {
      var rs = byBar[b];
      if (kind === "r") return rs.map(function (r) { return (r.t - (b - 1) * 4) + ":" + r.d; }).join(" ");
      return rs.length < 3 ? "" : rs.slice(1).map(function (r, j) { return r.m - rs[j].m; }).join(",");
    }
    var seen = {};
    for (var a = 0; a < bars.length; a++) for (var b2 = a + 1; b2 < bars.length; b2++) {
      var ra = sig(bars[a], "r") === sig(bars[b2], "r") && byBar[bars[a]].length > 1 && new Set(byBar[bars[a]].map(function (r) { return r.d; })).size > 1, ia = sig(bars[a], "i") !== "" && sig(bars[a], "i") === sig(bars[b2], "i");
      var key = bars[a] + "-" + bars[b2];
      if (ra && ia) motifs.push("Bars " + bars[a] + " and " + bars[b2] + " repeat the same shape and rhythm");
      else if (ia) motifs.push("Bars " + bars[a] + " and " + bars[b2] + " share an interval pattern");
      else if (ra) motifs.push("Bars " + bars[a] + " and " + bars[b2] + " share a rhythm");
    }
    S.motifs = motifs.slice(0, 4);
    // the ending
    var L = rows[n - 1], end = { k: n - 1, name: nm(L.m) }, ap = L.move;
    var how = !ap ? "" : ap.size === "step" ? ", by step from " + (ap.dir === "up" ? "below" : "above") : ap.size === "repeat" ? ", repeated" : ", by a " + ap.size + " from " + (ap.dir === "up" ? "below" : "above");
    if (L.chord) {
      var tone = null, ch = Ch.parseChord(L.chord);
      var which = L.ivl === "1" ? "root" : L.ivl === "3" || L.ivl === "♭3" ? "3rd" : L.ivl === "5" ? "5th" : L.ivl === "7" || L.ivl === "♭7" ? "7th" : null;
      end.text = L.role === "ct" || L.role === "tension" ? "Ends on the " + (which || L.ivl) + " of " + L.chord + " (" + end.name + ")" + how : "Ends on " + end.name + ", the " + L.ivl + " over " + L.chord + ", unresolved" + how;
    } else end.text = "Ends on " + end.name + " (" + L.deg + " of the key)" + how;
    S.end = end;
    // the tensest moments
    var score = function (r) {
      var s = 0;
      if (r.avoid) s += 3; if (!r.inKey) s += 3;
      if (r.role === "tension") s += r.strong ? 2 : 1;
      if (r.role === "nct") s += r.strong ? 2 : 1;
      if (r.nct === "suspension" || r.nct === "appoggiatura") s += 1;
      return s;
    };
    S.tension = rows.map(function (r) { return { r: r, s: score(r) }; }).filter(function (x) { return x.s >= 2; })
      .sort(function (a, b) { return b.s - a.s || a.r.k - b.r.k; }).slice(0, 3)
      .map(function (x) { var r = x.r; return { k: r.k, text: "Note " + (r.k + 1) + ", " + nm(r.m) + (r.chord ? ": " + r.ivl + " over " + r.chord : ": " + r.deg) + (r.nct ? " (" + r.nct + ")" : "") + (r.strong ? ", on beat " + r.beat : ", on the " + r.beat) }; });
    return S;
  }

  var api = { analyze: analyze, beatLabel: beatLabel };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.MelodyAnalyze = api;
})(typeof self !== "undefined" ? self : this);
