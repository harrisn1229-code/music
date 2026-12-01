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

  var api = { generate: generate, positions: positions, rng: rng, ladder: ladder, OPEN: OPEN, MAXFRET: MAXFRET };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.MelodyGen = api;
})(typeof self !== "undefined" ? self : this);
