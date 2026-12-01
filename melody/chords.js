/* Chords for Melody: pure functions (no DOM), so they run in the page and in node.

   MelodyChords.parseChord("Am7/G") -> chord | null
       chord = { sym, root (pitch class), bass (pitch class or null), tones: [{ s: semitones above the root, l: degree label, ext }] }
       ext marks an extension (9, 11, 13, an alteration), as against a basic chord tone (1 3 5 7 6 or the sus note)
   MelodyChords.labelOf(chord, pc) -> degree label of pitch class pc over the chord (1 3 5 7 9 11 13 with b / # ...)
   MelodyChords.romanToSymbol(token, keyPc, spellRoot) -> chord symbol text (spellRoot(steps, semis) names the root)
   MelodyChords.build(src, text, ctx) -> { bars: [[{ sym, chord, beats, start }]], beats, text, errors }
       src "type" | "roman" | "barline" (barline text is chord symbols too); ctx = { pc, spellRoot }
       bars split on |, several chords in one bar share it (1: 4, 2: 2+2, 3: 2+1+1, 4: 1+1+1+1); with no | each chord is a bar; % repeats the last chord
   MelodyChords.barlineText(chart, section) -> "| Am7 | D7 |" (section: index, or -1 for every section)
   MelodyChords.timeline(prog) -> [{ start, end, chord }]
   MelodyChords.suggest(weights[12], firstPc, lastPc) -> [{ pc, id, score }] best first
   MelodyChords.voicing(chord) -> { bass, notes: [midi] }
   MelodyChords.parseNotes(text, startMidi) -> { notes: [{ m, t, d }], beats, errors } */
(function (root) {
  "use strict";
  var LETTER = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  var DEFAULT_LABEL = ["1", "♭9", "9", "♭3", "3", "11", "♯11", "5", "♭13", "13", "♭7", "7"];
  var accVal = function (s) { var n = 0; for (var i = 0; i < s.length; i++) { var c = s[i]; if (c === "#" || c === "♯") n++; else if (c === "b" || c === "♭") n--; } return n; };
  var mod12 = function (n) { return ((n % 12) + 12) % 12; };

  /* ---------- chord symbols ---------- */
  function parseQuality(q0) {
    var q = String(q0).replace(/♭/g, "b").replace(/♯/g, "#").replace(/Δ/g, "maj7").replace(/ø/g, "m7b5").replace(/°/g, "dim").replace(/[()\s,]/g, ""), m;
    var minor = false, dim = false, aug = false, majFlag = false;
    if ((m = q.match(/^(min|m(?!aj)|-|−)/))) { minor = true; q = q.slice(m[0].length); }
    else if ((m = q.match(/^(maj|Maj|MAJ|M(?!in))/))) { majFlag = true; q = q.slice(m[0].length); }
    else if ((m = q.match(/^dim/))) { dim = true; q = q.slice(3); }
    else if ((m = q.match(/^(aug|\+)/))) { aug = true; q = q.slice(m[0].length); }
    var third = { s: minor || dim ? 3 : 4, l: minor || dim ? "♭3" : "3" };
    var fifth = { s: dim ? 6 : aug ? 8 : 7, l: dim ? "♭5" : aug ? "♯5" : "5" };
    var seventh = null, extra = [], n = null;
    if ((m = q.match(/^(13|11|9|7|6\/?9|69|6)/))) { n = m[1].replace("/", ""); q = q.slice(m[0].length); }
    if (n === "69") { extra.push({ s: 9, l: "6" }, { s: 2, l: "9", ext: true }); }
    else if (n === "6") extra.push({ s: 9, l: "6" });
    else if (n) {
      var N = +n;
      if (majFlag) seventh = { s: 11, l: "7" };
      else if (dim) seventh = N === 7 ? { s: 9, l: "♭♭7" } : { s: 10, l: "♭7" };
      else seventh = { s: 10, l: "♭7" };
      if (N >= 9 && !dim) extra.push({ s: 2, l: "9", ext: true });
      if (N >= 11 && !dim) extra.push({ s: 5, l: "11", ext: true });
      if (N === 13) extra.push({ s: 9, l: "13", ext: true });
      if (N === 13 && extra.some(function (e) { return e.s === 5; })) extra = extra.filter(function (e) { return e.s !== 5; });   // 13 leaves the 11 out
    }
    var noThird = false, noFifth = false;
    while (q.length) {
      if ((m = q.match(/^sus2/))) { noThird = true; extra.push({ s: 2, l: "2" }); }
      else if ((m = q.match(/^sus(4)?/))) { noThird = true; extra.push({ s: 5, l: "4" }); }
      else if ((m = q.match(/^add(9|2)/))) extra.push({ s: 2, l: "9", ext: true });
      else if ((m = q.match(/^add(11|4)/))) extra.push({ s: 5, l: "11", ext: true });
      else if ((m = q.match(/^add(13|6)/))) extra.push({ s: 9, l: m[1] === "6" ? "6" : "13", ext: m[1] !== "6" });
      else if ((m = q.match(/^(maj7|Maj7|M7)/))) seventh = { s: 11, l: "7" };
      else if ((m = q.match(/^b5/))) fifth = { s: 6, l: "♭5" };
      else if ((m = q.match(/^#5/))) fifth = { s: 8, l: "♯5" };
      else if ((m = q.match(/^b9/))) extra.push({ s: 1, l: "♭9", ext: true });
      else if ((m = q.match(/^#9/))) extra.push({ s: 3, l: "♯9", ext: true });
      else if ((m = q.match(/^#11/))) extra.push({ s: 6, l: "♯11", ext: true });
      else if ((m = q.match(/^b13/))) extra.push({ s: 8, l: "♭13", ext: true });
      else if ((m = q.match(/^alt/))) { if (!seventh) seventh = { s: 10, l: "♭7" }; fifth = { s: 6, l: "♭5" }; extra.push({ s: 1, l: "♭9", ext: true }, { s: 3, l: "♯9", ext: true }, { s: 8, l: "♭13", ext: true }); }
      else if ((m = q.match(/^no3/))) noThird = true;
      else if ((m = q.match(/^no5/))) noFifth = true;
      else if ((m = q.match(/^(13|11|9)/))) { extra.push({ s: m[1] === "9" ? 2 : m[1] === "11" ? 5 : 9, l: m[1], ext: true }); if (!seventh) seventh = { s: 10, l: "♭7" }; }
      else if ((m = q.match(/^7/))) { if (!seventh) seventh = { s: 10, l: "♭7" }; }
      else if ((m = q.match(/^6/))) extra.push({ s: 9, l: "6" });
      else return null;
      q = q.slice(m[0].length);
    }
    var tones = [{ s: 0, l: "1" }];
    if (!noThird) tones.push(third);
    if (!noFifth) tones.push(fifth);
    if (seventh) tones.push(seventh);
    extra.forEach(function (e) { if (!tones.some(function (t) { return t.s === e.s; })) tones.push(e); });
    tones.sort(function (a, b) { return a.s - b.s; });
    return tones.map(function (t) { return { s: t.s, l: t.l, ext: !!t.ext }; });
  }
  function parseChord(sym) {
    var s = String(sym || "").trim(), bass = null, m = s.match(/\/([A-G])([#b♯♭]*)$/);
    if (m) { bass = mod12(LETTER[m[1]] + accVal(m[2])); s = s.slice(0, m.index); }
    var r = s.match(/^([A-G])([#b♯♭]*)(.*)$/);
    if (!r) return null;
    var tones = parseQuality(r[3]);
    if (!tones) return null;
    return { sym: String(sym).trim(), root: mod12(LETTER[r[1]] + accVal(r[2])), bass: bass, tones: tones };
  }
  function labelOf(chord, pc) {
    var rel = mod12(pc - chord.root);
    for (var i = 0; i < chord.tones.length; i++) if (chord.tones[i].s === rel) return chord.tones[i].l;
    if (rel === 3 && chord.tones.some(function (t) { return t.s === 4; })) return "♯9";
    return DEFAULT_LABEL[rel];
  }

  /* ---------- Roman numerals (relative to the major scale of the key, as in Library and Barline) ---------- */
  var MAJ = [0, 2, 4, 5, 7, 9, 11], ROM = ["I", "II", "III", "IV", "V", "VI", "VII"];
  function splitRoman(tok) {
    var m = String(tok).match(/^([b#♭♯]*)(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)(.*)$/);
    if (!m) return null;
    var up = m[2] === m[2].toUpperCase();
    return { acc: accVal(m[1]), step: ROM.indexOf(m[2].toUpperCase()), upper: up, suffix: m[3] };
  }
  function qualityOf(rm) {
    var s = rm.suffix.replace(/♭/g, "b").replace(/♯/g, "#"), base = rm.upper ? "" : "m";
    if (/^(°|o|dim)/.test(s)) return "dim" + s.replace(/^(°|o|dim)/, "");
    if (/^ø/.test(s)) return "m7b5" + s.slice(1).replace(/^7/, "");
    if (/^(\+|aug)/.test(s)) return "aug" + s.replace(/^(\+|aug)/, "");
    if (/^(sus|alt)/.test(s)) return s;
    return base + s;
  }
  function romanToSymbol(token, keyPc, spellRoot) {
    var parts = String(token).split("/"), rm = splitRoman(parts[0]);
    if (!rm) return null;
    var steps = rm.step, semis = MAJ[rm.step] + rm.acc, base = 0;
    if (parts.length === 2) {
      var tg = splitRoman(parts[1]);
      if (!tg) return null;
      steps += tg.step; semis += MAJ[tg.step] + tg.acc;
    } else if (parts.length > 2) return null;
    var name = spellRoot ? spellRoot(steps, semis) : ["C", "D♭", "D", "E♭", "E", "F", "G♭", "G", "A♭", "A", "B♭", "B"][mod12(keyPc + semis)];
    var sym = name + qualityOf(rm);
    return parseChord(sym) ? sym : null;
  }

  /* ---------- progressions ---------- */
  var SPLIT = { 1: [4], 2: [2, 2], 3: [2, 1, 1], 4: [1, 1, 1, 1] };
  function build(src, text, ctx) {
    ctx = ctx || {};
    var t = String(text || ""), errors = [], bars = [], lines;
    var raw = t.indexOf("|") >= 0 ? t.split("|").map(function (b) { return b.trim().split(/[\s,]+/).filter(Boolean); }).filter(function (b) { return b.length; })
      : t.trim().split(/[\s,]+/).filter(Boolean).map(function (c) { return [c]; });
    var last = null, at = 0;
    raw.forEach(function (toks, bi) {
      if (toks.length > 4) { errors.push("Bar " + (bi + 1) + ": 4 chords at most"); toks = toks.slice(0, 4); }
      var w = SPLIT[toks.length], bar = [], pos = 0;
      toks.forEach(function (tok, i) {
        var sym = tok, chord;
        if (tok === "%") { if (!last) { errors.push("Nothing before %"); return; } chord = last; sym = last.sym; }
        else {
          if (src === "roman") { sym = romanToSymbol(tok, ctx.pc || 0, ctx.spellRoot); }
          chord = sym ? parseChord(sym) : null;
          if (!chord) { errors.push("Can't read " + tok); return; }
        }
        last = chord;
        bar.push({ sym: chord.sym, chord: chord, beats: w[i], start: at + pos });
        pos += w[i];
      });
      if (bar.length) {
        var tot = bar.reduce(function (a, c) { return a + c.beats; }, 0);
        if (tot < 4) { bar[bar.length - 1].beats += 4 - tot; }            // a token was skipped: the rest ring on
        bars.push(bar); at += 4;
      }
    });
    return { bars: bars, beats: bars.length * 4, text: "| " + bars.map(function (b) { return b.map(function (c) { return c.sym; }).join(" "); }).join(" | ") + (bars.length ? " |" : ""), errors: errors };
  }
  function timeline(prog) {
    var out = [];
    prog.bars.forEach(function (b) { b.forEach(function (c) { out.push({ start: c.start, end: c.start + c.beats, chord: c.chord }); }); });
    return out;
  }
  function barlineText(chart, section) {
    var secs = section === -1 || section == null ? chart.sections : [chart.sections[section]].filter(Boolean), bars = [], prev = "";
    secs.forEach(function (s) {
      s.bars.forEach(function (b) {
        var slots = (b.chords || []).map(function (x) { return String(x || "").trim(); }), n = Math.max(slots.length, 1), at = [];
        slots.forEach(function (x, i) { if (x && !/^n\.?c\.?$/i.test(x)) at.push({ i: i, x: x === "%" ? prev : x }); });
        if (!at.length) { if (prev) bars.push([prev]); return; }
        var starts = at.map(function (a) { return a.i / n * 4; }), syms = at.map(function (a) { return a.x; });
        if (starts[0] > 0 && prev) { syms.unshift(prev); starts.unshift(0); }
        var k = Math.min(4, syms.length);
        if (k === 3 && !(starts[1] === 2 && starts[2] === 3)) k = 2;
        if (k === 3 && starts.length > 3) k = 3;
        bars.push(syms.slice(0, k));
        prev = syms[k - 1] || prev;
      });
    });
    return bars.length ? "| " + bars.map(function (b) { return b.join(" "); }).join(" | ") + " |" : "";
  }

  /* ---------- the key a set of pitch classes (or chords) belongs to ---------- */
  var CAND = [["ionian", [0, 2, 4, 5, 7, 9, 11]], ["aeolian", [0, 2, 3, 5, 7, 8, 10]], ["mixolydian", [0, 2, 4, 5, 7, 9, 10]], ["dorian", [0, 2, 3, 5, 7, 9, 10]],
    ["lydian", [0, 2, 4, 6, 7, 9, 11]], ["phrygian", [0, 1, 3, 5, 7, 8, 10]], ["harmmin", [0, 2, 3, 5, 7, 8, 11]], ["melmin", [0, 2, 3, 5, 7, 9, 11]], ["locrian", [0, 1, 3, 5, 6, 8, 10]]];
  function suggest(w, firstPc, lastPc, bonus) {
    var tot = w.reduce(function (a, b) { return a + b; }, 0) || 1, out = [];
    for (var pc = 0; pc < 12; pc++) CAND.forEach(function (c, ci) {
      var set = c[1].map(function (s) { return mod12(pc + s); }), sc = 0;
      for (var p = 0; p < 12; p++) sc += set.indexOf(p) >= 0 ? w[p] / tot : -1.5 * w[p] / tot;
      if (firstPc === pc) sc += 0.16; if (lastPc === pc) sc += 0.16;
      if (bonus && bonus[pc]) sc += bonus[pc];
      out.push({ pc: pc, id: c[0], score: sc - ci * 0.001 });
    });
    return out.sort(function (a, b) { return b.score - a.score; });
  }
  /* a dominant chord that falls a fifth onto the next chord points at that chord as the key */
  function cadenceBonus(prog) {
    var tl = timeline(prog), b = {};
    for (var i = 0; i + 1 < tl.length; i++) {
      var a = tl[i].chord, c = tl[i + 1].chord, dom = a.tones.some(function (t) { return t.s === 4; }) && a.tones.some(function (t) { return t.s === 10; });
      if (dom && mod12(a.root + 5) === c.root) b[c.root] = (b[c.root] || 0) + 0.25;
    }
    return b;
  }
  function chordWeights(prog) {
    var w = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    timeline(prog).forEach(function (e) { e.chord.tones.forEach(function (t) { w[mod12(e.chord.root + t.s)] += e.end - e.start > 0 ? (t.ext ? 0.4 : 1) * (e.end - e.start) : 0; }); });
    return w;
  }

  /* ---------- comping ---------- */
  function voicing(chord) {
    var r = 43 + mod12(chord.root - 43), rel = chord.tones.map(function (t) { return t.s; }).filter(function (s) { return s !== 0; });
    var seen = {}, mids = [r];
    rel.sort(function (a, b) { return a - b; }).forEach(function (s) { if (!seen[s]) { seen[s] = 1; mids.push(r + s); } });
    var bass = chord.bass == null ? r - 12 : 31 + mod12(chord.bass - 31);
    return { bass: bass, notes: mids.slice(0, 5) };
  }

  /* ---------- typed notes: E4 q, G4 e, A4 e, B4 h, r q ---------- */
  var DUR = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25 };
  function parseNotes(text, startMidi) {
    var errors = [], items = [], prev = startMidi == null ? 67 : startMidi;
    String(text || "").split(/[,;\n]+/).forEach(function (part) {
      var toks = part.trim().split(/\s+/).filter(Boolean), cur = null;
      toks.forEach(function (tk) {
        var low = tk.toLowerCase(), m;
        if (/^[whqes]\.?$/.test(tk) && cur) { cur.d = DUR[low[0]] * (low.length > 1 ? 1.5 : 1); cur.set = true; return; }
        if (/^(r|rest)$/.test(low)) { cur = { rest: true, d: 1 }; items.push(cur); return; }
        if ((m = tk.match(/^([A-Ga-g])([#♯b♭]*)(-?\d)?$/))) {
          var pc = mod12(LETTER[m[1].toUpperCase()] + accVal(m[2])), midi;
          if (m[3] !== undefined) midi = 12 * (+m[3] + 1) + LETTER[m[1].toUpperCase()] + accVal(m[2]);
          else { midi = pc + 12 * Math.round((prev - pc) / 12); }
          prev = midi; cur = { m: midi, d: 1 }; items.push(cur); return;
        }
        errors.push("Can't read " + tk);
      });
    });
    var t = 0, notes = [];
    items.forEach(function (it) { if (!it.rest) notes.push({ m: it.m, t: t, d: it.d }); t += it.d; });
    return { notes: notes, beats: Math.max(4, Math.ceil(t / 4 - 1e-9) * 4), errors: errors, total: t };
  }

  /* ---------- a played melody: onsets {b: beat, m: midi} -> notes on a grid of g beats; each note lasts until the next onset, the last to the end of its bar ---------- */
  function quantize(events, g) {
    var ev = events.slice().sort(function (a, b) { return a.b - b.b; }), out = [];
    ev.forEach(function (e) {
      var q = Math.max(0, Math.round(e.b / g) * g);
      if (out.length && q <= out[out.length - 1].t + 1e-9) return;
      out.push({ m: e.m, t: q, d: g });
    });
    out.forEach(function (n, k) {
      var end = k < out.length - 1 ? out[k + 1].t : (Math.floor(n.t / 4 + 1e-9) + 1) * 4;
      n.d = Math.min(4, Math.max(g, end - n.t));
    });
    var last = out.length ? out[out.length - 1] : null, endT = last ? last.t + last.d : 0;
    return { notes: out, beats: Math.max(4, Math.ceil(endT / 4 - 1e-9) * 4) };
  }

  var api = { quantize: quantize, parseChord: parseChord, labelOf: labelOf, romanToSymbol: romanToSymbol, build: build, timeline: timeline, barlineText: barlineText,
    suggest: suggest, cadenceBonus: cadenceBonus, chordWeights: chordWeights, voicing: voicing, parseNotes: parseNotes, CAND: CAND };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.MelodyChords = api;
})(typeof self !== "undefined" ? self : this);
