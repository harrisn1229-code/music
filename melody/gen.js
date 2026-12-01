/* Melody generator and guitar positions: pure functions, no DOM, so they run in the page and in node.

   MelodyGen.generate(opts) -> { notes: [{m, i, t, d}], beats, lo, hi, seed }
     opts: pc (tonic 0-11), semis (the scale from its root, ascending), len (notes), rhythm "even" | "eighths" | "mixed",
           motion "steps" | "mixed" | "leaps", range 1 | 1.5 | 2 (octaves), startChord, endRoot, seed, low/high (sounding MIDI, default 52..76).
     m = sounding MIDI note, i = index in `semis`, t = start in beats, d = sounding length in beats. beats = whole bars of 4/4.
   MelodyGen.positions(midis) -> [{ f, label, cells: [{s, fr}] }]   standard tuning, frets 0..15, string 0 = low E
   MelodyGen.OPEN, MelodyGen.MAXFRET */
(function (root) {
  "use strict";
  var OPEN = [40, 45, 50, 55, 59, 64], MAXFRET = 15;

  function rng(seed) {                       // mulberry32
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  var MOTION = { steps: [0.07, 0.78, 0.15, 0], mixed: [0.07, 0.45, 0.28, 0.2], leaps: [0.04, 0.22, 0.2, 0.54] };   // repeat, 1, 2, 3+ scale steps
  var CHORD = [0, 3, 4, 7];                  // 1, b3, 3, 5 above the root

  function ladder(pc, semis, lo, hi) {
    var out = [];
    for (var base = pc - 24; base <= hi; base += 12) {
      for (var i = 0; i < semis.length; i++) { var m = base + semis[i]; if (m >= lo && m <= hi) out.push({ m: m, i: i, s: semis[i] }); }
    }
    return out.sort(function (a, b) { return a.m - b.m; });
  }

  function rhythm(rand, type, n) {
    var out = [], t = 0, k;
    if (type === "even") { for (k = 0; k < n; k++) out.push({ t: k, d: 1, slot: 1 }); t = n; }
    else if (type === "eighths") { for (k = 0; k < n; k++) out.push({ t: k * 0.5, d: 0.5, slot: 0.5 }); t = n * 0.5; }
    else {
      var forced = 0;
      while (out.length < n) {
        var on = Math.abs(t - Math.round(t)) < 1e-9, left = n - out.length, slot, snd, r = rand();
        if (forced) { slot = forced; forced = 0; }
        else if (!on) slot = r < 0.82 || left < 2 ? 0.5 : 1.5;
        else if (left < 2) slot = r < 0.7 ? 1 : 2;
        else if (r < 0.4) slot = 1;
        else if (r < 0.74) { slot = 0.5; forced = 0.5; }
        else if (r < 0.87) { slot = 1.5; forced = 0.5; }
        else slot = t % 2 === 0 ? 2 : 1;
        snd = slot;
        if (slot === 1 && left > 1 && out.length && rand() < 0.07) snd = 0.5;      // an eighth, then an eighth rest
        out.push({ t: t, d: snd, slot: slot }); t += slot;
        if (forced && out.length >= n) forced = 0;
      }
    }
    var beats = Math.max(4, Math.ceil(t / 4 - 1e-9) * 4), gap = beats - t, last = out[out.length - 1];
    if (type === "mixed" && gap > 0 && last.slot + gap <= 4) { last.slot += gap; last.d = last.slot; }    // the last note rings to the bar line
    return { slots: out, beats: beats };
  }

  function walk(rand, L, ladderArr, o) {
    var n = o.len, mid = (L - 1) / 2, w = MOTION[o.motion] || MOTION.mixed, idx = [], k;
    var starts = [];
    for (k = 0; k < L; k++) if (!o.startChord || CHORD.indexOf(ladderArr[k].s) >= 0) starts.push(k);
    var wts = starts.map(function (j) { return 1.1 - Math.abs(j - mid) / (L / 2) * 0.8; }), tot = wts.reduce(function (a, b) { return a + b; }, 0), r = rand() * tot, pick = 0;
    for (k = 0; k < starts.length; k++) { r -= wts[k]; if (r <= 0) { pick = k; break; } }
    idx.push(starts[pick]);
    for (k = 1; k < n; k++) {
      var prev = idx[k - 1], mv = k > 1 ? prev - idx[k - 2] : 0, size, dir;
      if (Math.abs(mv) >= 3) { size = rand() < 0.85 ? 1 : 2; dir = mv > 0 ? -1 : 1; }
      else {
        var q = rand(), noRep = k > 1 && prev === idx[k - 2];
        var a = noRep ? 0 : w[0], tt = a + w[1] + w[2] + w[3];
        q *= tt;
        size = q < a ? 0 : q < a + w[1] ? 1 : q < a + w[1] + w[2] ? 2 : 3 + Math.floor(rand() * 3);
        var pDown = Math.min(0.85, Math.max(0.15, 0.5 + (prev - mid) / L * 0.7));
        dir = rand() < pDown ? -1 : 1;
      }
      var nx = prev + dir * size;
      if (nx < 0 || nx > L - 1) nx = prev - dir * size;
      if (nx < 0 || nx > L - 1) nx = Math.max(0, Math.min(L - 1, prev + dir * Math.min(size, dir > 0 ? L - 1 - prev : prev)));
      if (nx === prev && size > 0) nx = prev > 0 ? prev - 1 : prev + 1;
      idx.push(nx);
    }
    // last note: the root if asked, never a long leap in
    var lastI = n - 1, pv = idx[lastI - 1], roots = [];
    for (k = 0; k < L; k++) if (ladderArr[k].s === 0) roots.push(k);
    if (o.endRoot && roots.length) {
      var best = roots[0];
      roots.forEach(function (j) { if (Math.abs(j - pv) < Math.abs(best - pv)) best = j; });
      idx[lastI] = best;
      if (Math.abs(best - pv) > 2 && lastI >= 2) {
        var back = idx[lastI - 2], cand = [best - 1, best + 1].filter(function (j) { return j >= 0 && j < L; });
        cand.sort(function (a, b) { return Math.abs(a - back) - Math.abs(b - back); });
        idx[lastI - 1] = cand[0];
      }
    } else if (Math.abs(idx[lastI] - pv) > 2) {
      idx[lastI] = pv + (idx[lastI] > pv ? 2 : -2);
    }
    return idx;
  }

  function valid(idx, o, ladderArr) {
    var L = ladderArr.length, k, distinct = {};
    for (k = 2; k < idx.length; k++) if (idx[k] === idx[k - 1] && idx[k] === idx[k - 2]) return false;
    for (k = 0; k < idx.length; k++) { if (idx[k] < 0 || idx[k] >= L) return false; distinct[idx[k]] = 1; }
    if (Object.keys(distinct).length < Math.min(3, L)) return false;
    var li = idx.length - 1;
    if (Math.abs(idx[li] - idx[li - 1]) > 2) return false;
    if (o.endRoot && ladderArr[idx[li]].s !== 0) return false;
    if (o.startChord && CHORD.indexOf(ladderArr[idx[0]].s) < 0) return false;
    return true;
  }

  function generate(o) {
    o = Object.assign({ pc: 0, semis: [0, 2, 4, 5, 7, 9, 11], len: 8, rhythm: "even", motion: "mixed", range: 1.5, startChord: false, endRoot: false, seed: 1, low: 52, high: 76 }, o);
    var rand = rng(o.seed), R = Math.round(o.range * 12), room = Math.max(0, (o.high - o.low) - R);
    var lo = o.low + Math.floor(rand() * (room + 1)), hi = lo + R, lad = ladder(o.pc, o.semis, lo, hi), idx = null, tries = 0;
    do { idx = walk(rand, lad.length, lad, o); tries++; } while (!valid(idx, o, lad) && tries < 60);
    var rh = rhythm(rand, o.rhythm, o.len);
    return {
      notes: idx.map(function (j, k) { return { m: lad[j].m, i: lad[j].i, t: rh.slots[k].t, d: rh.slots[k].d }; }),
      beats: rh.beats, lo: lo, hi: hi, seed: o.seed
    };
  }

  /* Where a melody can be played in one place on the neck. For each window of four frets (index finger on fret f, with one fret
     of stretch either side) every note gets a string and fret, chosen to keep string changes few. Windows that give the same
     fingering as an earlier one are dropped. */
  function positions(midis) {
    var out = [], seen = {}, f;
    for (f = 0; f <= 12; f++) {
      var cands = [], ok = true;
      for (var n = 0; n < midis.length && ok; n++) {
        var c = [];
        for (var s = 0; s < 6; s++) {
          var fr = midis[n] - OPEN[s];
          if (fr < 0 || fr > MAXFRET) continue;
          var pen = null;
          if (fr === 0) pen = f === 0 ? 0 : f <= 2 ? 0.6 : null;
          else if (fr >= f && fr <= f + 3) pen = 0;
          else if (fr === f - 1 || fr === f + 4) pen = 1.4;
          if (pen !== null) c.push({ s: s, fr: fr, pen: pen });
        }
        if (!c.length) ok = false;
        cands.push(c);
      }
      if (!ok || !midis.length) continue;
      var cost = cands[0].map(function (x) { return { c: x.pen, from: -1 }; });
      for (var k = 1; k < cands.length; k++) {
        cost = cands[k].map(function (x) {
          var b = Infinity, bi = 0;
          cands[k - 1].forEach(function (p, pi) {
            var v = cost[pi].c + Math.abs(x.s - p.s) + Math.abs(x.fr - p.fr) * 0.15;
            if (v < b) { b = v; bi = pi; }
          });
          return { c: b + x.pen, from: bi };
        });
        cands[k]._cost = cost;
      }
      var lastCost = cands.length > 1 ? cands[cands.length - 1]._cost : cost, bj = 0;
      lastCost.forEach(function (v, j) { if (v.c < lastCost[bj].c) bj = j; });
      var cells = [], j = bj;
      for (var q = cands.length - 1; q >= 0; q--) {
        cells[q] = { s: cands[q][j].s, fr: cands[q][j].fr };
        j = q > 0 ? cands[q]._cost[j].from : -1;
      }
      var key = cells.map(function (x) { return x.s + "/" + x.fr; }).join(" "), total = lastCost[bj].c;
      if (seen[key] !== undefined) {
        var e = out[seen[key]];
        if (total < e.cost) { e.cost = total; e.f = f; e.label = f === 0 ? "Open" : ordinal(f); }
        continue;
      }
      seen[key] = out.length;
      out.push({ f: f, label: f === 0 ? "Open" : ordinal(f), cells: cells, cost: total });
    }
    return out;
  }
  function ordinal(n) { var s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }


  /* ---------- over a chord progression ----------
     MelodyGen.generateOver({ pc, semis, tl (MelodyChords.timeline of the progression), rep, rhythm, motion, range, endRoot, seed, low, high })
     -> { notes: [{m, i, t, d}], beats, lo, hi, seed }   i = index in semis, or -1 for a note outside the key (a chord tone or an approach note).
     Strong beats (1, 3, every chord change and long notes) take chord tones, the 3rd and 7th most; weak beats may pass or neighbour
     by step and resolve by step; a note just before a chord change may approach the next chord's first note; the last note is a chord tone
     of the last chord (its root with endRoot). */
  var mod12 = function (n) { return ((n % 12) + 12) % 12; };
  var near = function (a, b) { return Math.abs(a - b) < 1e-6; };
  function fillRhythm(rand, type, beats) {
    var out = [], t = 0, forced = 0;
    while (t < beats - 1e-9) {
      var left = beats - t, slot;
      if (type === "even") slot = 1;
      else if (type === "eighths") slot = 0.5;
      else {
        var on = near(t, Math.round(t)), r = rand();
        if (forced) { slot = forced; forced = 0; }
        else if (!on) slot = r < 0.82 || left < 1.5 ? 0.5 : 1.5;
        else if (r < 0.4) slot = 1;
        else if (r < 0.74) { slot = 0.5; forced = 0.5; }
        else if (r < 0.87) { slot = 1.5; forced = 0.5; }
        else slot = near(t % 2, 0) ? 2 : 1;
      }
      slot = Math.min(slot, left);
      var snd = slot;
      if (type === "mixed" && slot === 1 && left > 1 && out.length && rand() < 0.06) snd = 0.5;
      out.push({ t: t, d: snd, slot: slot }); t += slot;
    }
    return out;
  }
  function generateOver(o) {
    o = Object.assign({ pc: 0, semis: [0, 2, 4, 5, 7, 9, 11], rep: 1, rhythm: "even", motion: "mixed", range: 1.5, endRoot: false, seed: 1, low: 52, high: 76 }, o);
    var rand = rng(o.seed), tl = o.tl, total = tl[tl.length - 1].end, beats = total * (o.rep || 1);
    var R = Math.round(o.range * 12), room = Math.max(0, (o.high - o.low) - R), lo = o.low + Math.floor(rand() * (room + 1)), hi = lo + R;
    var scalePcs = {}; o.semis.forEach(function (s) { scalePcs[mod12(o.pc + s)] = 1; });
    var allPcs = {}; Object.keys(scalePcs).forEach(function (k) { allPcs[k] = 1; });
    tl.forEach(function (e) { e.chord.tones.forEach(function (t) { allPcs[mod12(e.chord.root + t.s)] = 1; }); });
    var lad = []; for (var m = lo; m <= hi; m++) if (allPcs[mod12(m)]) lad.push(m);
    var L = lad.length, mid = (L - 1) / 2, w = MOTION[o.motion] || MOTION.mixed;
    function chordAt(t) {
      var tp = t % total;
      for (var j = 0; j < tl.length; j++) if (tp >= tl[j].start - 1e-6 && tp < tl[j].end - 1e-6) return { e: tl[j], start: near(tp, tl[j].start) };
      return { e: tl[tl.length - 1], start: false };
    }
    function cls(mi, ch) {
      var rel = mod12(mi - ch.root), tone = null;
      ch.tones.forEach(function (t) { if (t.s === rel) tone = t; });
      if (tone) return tone.ext ? "ext" : (tone.s === 3 || tone.s === 4 || tone.s === 10 || tone.s === 11 || tone.s === 9 && tone.l === "♭♭7") ? "guide" : "ct";
      if (ch.tones.some(function (t) { return mod12(t.s + 1) === rel; })) return "avoid";
      return scalePcs[mod12(mi)] ? "scale" : "out";
    }
    var lastCh = tl[tl.length - 1].chord, finals = lad.filter(function (x) { var kd = cls(x, lastCh); return o.endRoot ? mod12(x) === lastCh.root : (kd === "ct" || kd === "guide"); });
    function attempt() {
      var slots = fillRhythm(rand, o.rhythm, beats), n = slots.length, pitch = [], pend = false, k;
      for (k = 0; k < n; k++) {
        var s = slots[k], c = chordAt(s.t), ch = c.e.chord, strong = near(s.t % 2, 0) || c.start || s.slot >= 2, last = k === n - 1;
        var prev = k ? lad.indexOf(pitch[k - 1]) : -1, mv = k > 1 ? prev - lad.indexOf(pitch[k - 2]) : 0, ws = [], tot = 0, j;
        for (j = 0; j < L; j++) {
          var kind = cls(lad[j], ch), size = prev < 0 ? 0 : Math.abs(j - prev), h, f;
          if (k === 0 || last) h = kind === "guide" ? 2.2 : kind === "ct" ? 2 : kind === "ext" ? 0.3 : 0;
          else if (strong) h = kind === "guide" ? 3.2 : kind === "ct" ? 2.2 : kind === "ext" ? 0.35 : kind === "scale" ? 0.08 : 0;
          else h = kind === "guide" || kind === "ct" ? 1.5 : kind === "ext" ? 0.6 : kind === "scale" ? (size <= 1 ? 1 : 0.04) : kind === "avoid" ? (size <= 1 ? 0.12 : 0) : 0;
          if (last && o.endRoot) h = kind !== "out" && mod12(lad[j]) === ch.root ? 3 : 0;
          if (last && !o.endRoot && h === 0) h = 0;
          if (k === 0) f = 1 - Math.abs(j - mid) / (L / 2) * 0.7;
          else {
            f = size === 0 ? w[0] : size === 1 ? w[1] : size === 2 ? w[2] : size <= 5 ? w[3] / 3 : 0.02;
            if (size === 0 && k > 1 && pitch[k - 1] === pitch[k - 2]) f = 0;
            if (Math.abs(mv) >= 3) f *= (size >= 1 && size <= 2 && (j - prev) * mv < 0) ? 5 : 0.3;
            if (pend) f *= size === 1 ? 4 : 0.03;
            var pDown = Math.min(0.85, Math.max(0.15, 0.5 + (prev - mid) / L * 0.7));
            f *= ((j - prev) < 0 ? pDown : (1 - pDown)) * 2;
            if (last) f = Math.exp(-Math.abs(lad[j] - pitch[k - 1]) / 3) * (Math.abs(lad[j] - pitch[k - 1]) > 5 ? 0.05 : 1);
          }
          if (k === n - 2 && finals.length && !finals.some(function (x) { return Math.abs(x - lad[j]) <= 5; })) h *= 0.02;
          var wt = h * f; ws.push(wt); tot += wt;
        }
        if (tot <= 0) {                                   // nothing allowed: the nearest chord tone
          var bj = -1; for (j = 0; j < L; j++) { var kd = cls(lad[j], ch); if ((kd === "ct" || kd === "guide") && (bj < 0 || Math.abs(j - prev) < Math.abs(bj - prev))) bj = j; }
          if (bj < 0) return null;
          pitch.push(lad[bj]); pend = false; continue;
        }
        var r = rand() * tot, pick = 0;
        for (j = 0; j < L; j++) { r -= ws[j]; if (r <= 0) { pick = j; break; } }
        pitch.push(lad[pick]);
        var kd2 = cls(lad[pick], ch); pend = !strong && (kd2 === "scale" || kd2 === "avoid");
      }
      // approach the next chord: a weak note just before a change steps to the new chord's first note
      for (k = 2; k < n; k++) {
        var cc = chordAt(slots[k].t);
        if (cc.start && slots[k].t > 0 && slots[k - 1].d <= 1 && !near(slots[k - 1].t % 2, 0) && rand() < 0.5) {
          var ti = lad.indexOf(pitch[k]), cand = [];
          if (ti > 0) cand.push(lad[ti - 1]); if (ti < L - 1) cand.push(lad[ti + 1]);
          if (rand() < 0.25) cand = [pitch[k] - 1, pitch[k] + 1];
          cand = cand.filter(function (x) { return x >= lo && x <= hi && Math.abs(x - pitch[k - 2]) <= 5 && !(x === pitch[k - 2] && k > 2 && pitch[k - 2] === pitch[k - 3]); });
          if (cand.length) pitch[k - 1] = cand[Math.floor(rand() * cand.length)];
        }
      }
      for (k = 2; k < n; k++) if (pitch[k] === pitch[k - 1] && pitch[k] === pitch[k - 2]) return null;
      if (n > 1 && Math.abs(pitch[n - 1] - pitch[n - 2]) > 5) return null;
      var sc = 0, st = 0;
      for (k = 0; k < n; k++) { var c3 = chordAt(slots[k].t); if (near(slots[k].t % 2, 0) || c3.start) { st++; var kk = cls(pitch[k], c3.e.chord); if (kk === "ct" || kk === "guide" || kk === "ext") sc++; } }
      if (st && sc / st < 0.8) return null;
      return { slots: slots, pitch: pitch };
    }
    var res = null, tries = 0;
    while (!res && tries++ < 80) res = attempt();
    if (!res) res = attempt() || { slots: fillRhythm(rand, "even", beats), pitch: [] };
    return {
      notes: res.pitch.map(function (m, k) { var rel = mod12(m - o.pc), i = o.semis.map(mod12).indexOf(rel); return { m: m, i: i, t: res.slots[k].t, d: res.slots[k].d }; }),
      beats: beats, lo: lo, hi: hi, seed: o.seed
    };
  }

  var api = { generateOver: generateOver, generate: generate, positions: positions, rng: rng, ladder: ladder, OPEN: OPEN, MAXFRET: MAXFRET };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.MelodyGen = api;
})(typeof self !== "undefined" ? self : this);
