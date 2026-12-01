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
    var notes = idx.map(function (j, k) { return { m: lad[j].m, i: lad[j].i, t: rh.slots[k].t, d: rh.slots[k].d }; });
    var tg = o.target && o.target.length ? applyTarget(notes, rh.beats, { pc: o.pc, semis: o.semis, target: o.target, endRoot: o.endRoot, lean: true }, rand) : [];
    return { notes: notes, beats: rh.beats, lo: lo, hi: hi, seed: o.seed, targets: tg };
  }


  /* ---------- target: a scale's characteristic tone ---------- */
  var CHAR = { ionian: [11, 5], dorian: [9], phrygian: [1], lydian: [6], mixolydian: [10], aeolian: [8], locrian: [6, 1], melmin: [11, 9], harmmin: [11, 8],
    dorianb2: [1, 9], lydianaug: [8, 6], lydiandom: [6, 10], mixob6: [8], locrian2: [2], altered: [1, 3, 6, 8], phrygdom: [1, 4], harmmaj: [8], blues: [6], wholetone: [6, 8], dim: [1, 3] };
  /* The tones to target for a scale: the hand-tuned table, else the degrees that differ from Ionian (major 3rd) or Aeolian (minor 3rd), else from Mixolydian or Dorian. [] when nothing qualifies. */
  function charTones(id, semis) {
    if (CHAR[id]) return CHAR[id].slice();
    var has = function (a, x) { return a.indexOf(x) >= 0; }, maj = has(semis, 4), min = has(semis, 3) && !maj;
    var ref = maj ? [0, 2, 4, 5, 7, 9, 11] : [0, 2, 3, 5, 7, 8, 10], d = semis.filter(function (x) { return !has(ref, x); });
    if (!d.length) { ref = maj ? [0, 2, 4, 5, 7, 9, 10] : [0, 2, 3, 5, 7, 9, 10]; d = semis.filter(function (x) { return !has(ref, x); }); }
    return maj || min ? d : [];
  }
  var EXTRA = { 10: [9], 9: [10, 11] };                 // also fine to land on: 7 may fall to 6, 6 may rise to 7
  /* Put the target into a finished melody: about once a bar (at least twice), one on a strong beat or long note, each reached by step and resolved by step to a stable tone;
     the other notes lean on the tonic triad when o.lean. Returns the indices of the target notes. notes: [{m,i,t,d}] changed in place. */
  function applyTarget(notes, beats, o, rand) {
    var n = notes.length, T = o.target || [];
    if (!T.length || n < 2) return [];
    var semis = o.semis.map(mod12).sort(function (a, b) { return a - b; }), pc = o.pc, P = notes.map(function (x) { return x.m; }), orig = P.slice();
    var slot = notes.map(function (x, k) { return (k < n - 1 ? notes[k + 1].t : beats) - x.t; });
    var strongK = notes.map(function (x, k) { return near(x.t % 2, 0) || slot[k] >= 2; });
    var third = semis.filter(function (x) { return x === 3 || x === 4; }), stable = [0, 7].concat(third);
    var lastMax = Math.max(4, Math.abs(P[n - 1] - P[n - 2]));
    function chordPcs(k) { if (!o.tl || !o.tl.length) return null; var total = o.tl[o.tl.length - 1].end, tp = notes[k].t % total, e = o.tl[o.tl.length - 1]; for (var j = 0; j < o.tl.length; j++) if (tp >= o.tl[j].start - 1e-6 && tp < o.tl[j].end - 1e-6) { e = o.tl[j]; break; } return e.chord.tones.map(function (t) { return mod12(e.chord.root + t.s); }); }
    function nearestPc(m, rel, lim) { var best = null, b = mod12(pc + rel); for (var d = -lim; d <= lim; d++) if (mod12(m + d) === b && (best === null || Math.abs(d) < Math.abs(best))) best = d; return best === null ? null : m + best; }
    var loose = 0;
    function bad(Q) {
      for (var k = 2; k < n; k++) if (Q[k] === Q[k - 1] && Q[k] === Q[k - 2]) return true;
      if (loose === 2) return Math.abs(Q[n - 1] - Q[n - 2]) > 5;
      if (Math.abs(Q[n - 1] - Q[n - 2]) > (loose ? 5 : lastMax)) return true;
      if (!loose) for (k = 1; k < n; k++) if (Math.abs(Q[k] - Q[k - 1]) > Math.max(9, Math.abs(orig[k] - orig[k - 1]))) return true;
      return false;
    }
    function neighbours(trel) {                           // the scale tones just below and above, as semitone offsets from the target
      var below = null, above = null;
      semis.forEach(function (x) { if (x < trel) below = x; if (x > trel && above === null) above = x; });
      if (below === null) below = semis[semis.length - 1] - 12;
      if (above === null) above = semis[0] + 12;
      return { dn: below - trel, up: above - trel };
    }
    var used = {}, hits = [], count = Math.max(2, Math.round(beats / 4));
    count = Math.max(1, Math.min(count, Math.floor(n / 2)));
    function attempt(p, trel, wantRoot, dbl) {
      var tm = nearestPc(P[p], trel, 6); if (tm === null) return false;
      var nb = neighbours(trel), opts = [], pcs = chordPcs(p + 1);
      [nb.dn, nb.up].forEach(function (dl) {
        var rel = mod12(trel + dl), w = 0;
        if (stable.indexOf(rel) >= 0) w = 1; else if ((EXTRA[trel] || []).indexOf(rel) >= 0) w = 0.6;
        if (pcs && pcs.indexOf(mod12(pc + rel)) >= 0) w = Math.max(w, 1.1);
        if (wantRoot && rel !== 0) w = 0;
        if (w > 0) opts.push({ m: tm + dl, w: w, dl: dl });
      });
      if (!opts.length) {
        for (var d = -3; d <= 3; d++) { var r2 = mod12(trel + d); if (d && semis.indexOf(r2) >= 0 && stable.indexOf(r2) >= 0 && (!wantRoot || r2 === 0)) opts.push({ m: tm + d, w: 0.3, dl: d }); }
      }
      if (!opts.length) return false;
      var tot = opts.reduce(function (a, b2) { return a + b2.w; }, 0), r = rand() * tot, ch = opts[0];
      for (var q = 0; q < opts.length; q++) { r -= opts[q].w; if (r <= 0) { ch = opts[q]; break; } }
      var Q = P.slice(); Q[p] = tm; Q[p + 1] = ch.m; if (dbl) Q[p - 1] = tm;
      if (!dbl && p > 0 && !used[p - 1] && Math.abs(Q[p - 1] - tm) > 2) {
        var cands = [nb.dn, nb.up].filter(function (dl) { return dl !== ch.dl; }).map(function (dl) { return tm + dl; });
        if (!cands.length) cands = [tm + nb.dn, tm + nb.up];
        cands.sort(function (a, b2) { return Math.abs(a - P[p - 1]) - Math.abs(b2 - P[p - 1]); });
        Q[p - 1] = cands[0];
      }
      if (bad(Q)) return false;
      P = Q; used[p] = used[p + 1] = true; if (dbl) used[p - 1] = true; if (p > 0 && Q[p - 1] !== orig[p - 1]) used[p - 1] = true;
      return true;
    }
    var tries = [], j, k, trel, want, order, p, pass, ord;
    for (j = 0; j < count; j++) tries.push(Math.min(n - 2, Math.floor((j + 0.5) * n / count)));
    var rawN = 0;
    function heard() { return hits.some(function (h) { return strongK[h]; }); }
    function place(dblFirst) {
      P = orig.slice(); used = {}; hits = []; rawN = 0;
    for (j = 0; j < count; j++) tries.push(Math.min(n - 2, Math.floor((j + 0.5) * n / count)));
    if (dblFirst) {                                       // a short melody: the tone twice in a row, then one resolution
      for (var pass0 = 0; pass0 < 3 && !hits.length; pass0++) { loose = pass0;
        for (k = 1; k <= n - 2 && !hits.length; k++) if (attempt(k, T[0], o.endRoot && k + 1 === n - 1, true)) { hits.push(k - 1); hits.push(k); }
      }
    }
    for (var pass = 0; pass < 3; pass++) { loose = pass;
    for (j = hits.length; j < count; j++) {
      trel = T[j % T.length], want = tries[j], order = [];
      for (k = 0; k <= n - 2; k++) order.push(k);
      order.sort(function (a, b2) { return (Math.abs(a - want) + (j === 0 && !strongK[a] ? 20 : 0)) - (Math.abs(b2 - want) + (j === 0 && !strongK[b2] ? 20 : 0)); });
      for (k = 0; k < order.length; k++) {
        p = order[k];
        if (used[p] || used[p + 1] || hits.indexOf(p) >= 0 || hits.indexOf(p + 1) >= 0 || hits.indexOf(p - 1) >= 0) continue;
        if (attempt(p, trel, o.endRoot && p + 1 === n - 1)) { hits.push(p); break; }
      }
    }
    }
    // not enough room for the spacing: the tone twice in a row, then one resolution
    for (pass = 0; pass < 3 && hits.length < count; pass++) { loose = pass;
      for (k = 1; k <= n - 2 && hits.length < count; k++) {
        if (used[k] || used[k + 1] || used[k - 1] || hits.indexOf(k) >= 0) continue;
        if (attempt(k, T[hits.length % T.length], o.endRoot && k + 1 === n - 1, true)) { hits.push(k - 1); hits.push(k); }
      }
    }
    loose = 2;
    for (k = 0; k <= n - 2 && (hits.length < count || !heard()); k++) {    // a short or crowded melody: any free place that takes the tone and its resolution, strong beats first
      var ord = strongK[k] || heard() ? k : -1;
      if (hits.length >= count && strongK[k] !== true) continue;
      if (used[k] || used[k + 1] || hits.indexOf(k) >= 0) continue;
      if (attempt(k, T[hits.length % T.length], o.endRoot && k + 1 === n - 1)) hits.push(k);
    }
    for (k = 0; k < n && hits.length < count; k++) {      // last resort in a very short melody: the tone itself, wherever it fits
      if (hits.indexOf(k) >= 0 || (o.endRoot && k === n - 1)) continue;
      var tm3 = nearestPc(P[k], T[hits.length % T.length], 4), Q3 = P.slice();
      if (tm3 === null) continue;
      Q3[k] = tm3;
      if (!(k >= 2 && Q3[k] === Q3[k - 1] && Q3[k] === Q3[k - 2]) && !(k >= 1 && k < n - 1 && Q3[k] === Q3[k - 1] && Q3[k] === Q3[k + 1]) && !(k + 2 < n && Q3[k] === Q3[k + 1] && Q3[k] === Q3[k + 2])) { P = Q3; used[k] = true; hits.push(k); rawN++; }
    }
    }
    place(false);
    var score = function () { return (hits.length >= count ? 2 : 0) + (heard() ? 1 : 0) - rawN * 0.5; };
    if (n <= 8 && score() < 3) {
      var A = { P: P, used: used, hits: hits, raw: rawN }, scoreA = score();
      place(true);
      if (score() <= scoreA) { P = A.P; used = A.used; hits = A.hits; rawN = A.raw; }
    }
    if (o.lean) {
      var tri = [0, 7].concat(third).filter(function (x) { return semis.indexOf(x) >= 0; });
      for (k = 0; k < n; k++) {
        if (used[k] || rand() > 0.4 || tri.indexOf(mod12(P[k] - pc)) >= 0) continue;
        var best = null; tri.forEach(function (rel) { var m2 = nearestPc(P[k], rel, 2); if (m2 !== null && (best === null || Math.abs(m2 - P[k]) < Math.abs(best - P[k]))) best = m2; });
        if (best !== null) { var Q2 = P.slice(); Q2[k] = best; if (!bad(Q2)) P = Q2; }
      }
    }
    var sm = o.semis.map(mod12);
    notes.forEach(function (x, i2) { x.m = P[i2]; x.i = sm.indexOf(mod12(P[i2] - pc)); });
    return hits.sort(function (a, b2) { return a - b2; });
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
    var out = res.pitch.map(function (m, k) { var rel = mod12(m - o.pc), i = o.semis.map(mod12).indexOf(rel); return { m: m, i: i, t: res.slots[k].t, d: res.slots[k].d }; });
    var tg = o.target && o.target.length ? applyTarget(out, beats, { pc: o.pc, semis: o.semis, target: o.target, endRoot: o.endRoot, lean: false, tl: tl }, rand) : [];
    return { notes: out, beats: beats, lo: lo, hi: hi, seed: o.seed, targets: tg };
  }

  var api = { charTones: charTones, applyTarget: applyTarget, generateOver: generateOver, generate: generate, positions: positions, rng: rng, ladder: ladder, OPEN: OPEN, MAXFRET: MAXFRET };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.MelodyGen = api;
})(typeof self !== "undefined" ? self : this);
