/* Harmony for Melody: a second voice under or over the melody, and chords for it. Pure functions (no DOM), so they run in the page and in node.

   MelodyHarmony.parallel({ notes, pc, semis, kind: "3rds"|"6ths", pos: "above"|"below", tl })  -> { notes }
       diatonic parallel line; with tl (MelodyChords.timeline) the line bends to a chord tone, still consonant, on strong beats
   MelodyHarmony.counterpoint({ notes, beats, pc, semis, species: 1..5, pos, seed }) -> { notes, relaxed: [text] }
       the melody is the cantus firmus; every melody note is a unit that the new line subdivides (1: 1 to 1, 2: 2 to 1, 3: 4 to 1,
       4: syncopated with suspensions, 5: a mix). Beam search with a seeded RNG over the classic rules; a rule that cannot be kept is relaxed and named.
   MelodyHarmony.harmonize({ notes, beats, pc, semis, step: 4|2, spellRoot(i, semis) }) -> { text, romans, bars }
       diatonic chords, one per bar (or half bar), strong-beat notes inside them, tonic - predominant - dominant - tonic, an ending cadence
   MelodyHarmony.pairs(mel, harm, pos) -> { rows, summary }   the interval, class, motion and rule flags of every sonority
   MelodyHarmony.intervalName(semis), MelodyHarmony.classOf(semis) */
(function (root) {
  "use strict";
  var mod12 = function (n) { return ((n % 12) + 12) % 12; };
  var near = function (a, b) { return Math.abs(a - b) < 1e-6; };
  var sgn = function (n) { return n > 0 ? 1 : n < 0 ? -1 : 0; };
  function rng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  /* ---------- intervals ---------- */
  var NAMES = [["P", 1], ["m", 2], ["M", 2], ["m", 3], ["M", 3], ["P", 4], ["TT", 5], ["P", 5], ["m", 6], ["M", 6], ["m", 7], ["M", 7]];
  function intervalName(semis) {
    var a = Math.abs(semis), x = mod12(a);
    if (a === 0) return "P1";
    if (x === 0) return a === 12 ? "P8" : "P" + (8 + 7 * (Math.floor(a / 12) - 1));
    var n = NAMES[x], num = n[1] + (a > 12 ? 7 : 0);
    return n[0] === "TT" ? "TT" : n[0] + num;
  }
  var classOf = function (semis) { var x = mod12(Math.abs(semis)); return x === 0 || x === 7 ? "perfect" : (x === 3 || x === 4 || x === 8 || x === 9) ? "imperfect" : "dissonant"; };
  var GROUP = function (semis) { var x = mod12(Math.abs(semis)); return x === 0 ? 0 : x === 1 || x === 2 ? 2 : x === 3 || x === 4 ? 3 : x === 5 ? 4 : x === 6 ? 5 : x === 7 ? 6 : x === 8 || x === 9 ? 7 : 8; };
  function motionOf(dm, dh, ivPrev, ivNow) {
    if (!dm && !dh) return "none";
    if (!dm || !dh) return "oblique";
    if (sgn(dm) !== sgn(dh)) return "contrary";
    return GROUP(ivPrev) === GROUP(ivNow) ? "parallel" : "similar";
  }
  function parentSemis(semis) { return semis.length >= 7 ? semis.slice(0, 7) : (semis.indexOf(3) >= 0 ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11]); }
  function scaleLadder(pc, semis, lo, hi) {
    var set = {}, out = [];
    semis.forEach(function (s) { set[mod12(pc + s)] = 1; });
    for (var m = lo; m <= hi; m++) if (set[mod12(m)]) out.push(m);
    return out;
  }
  var STRONG = function (t) { return near(((t % 2) + 2) % 2, 0); };

  /* ---------- parallel thirds and sixths ---------- */
  function parallel(o) {
    var lad = scaleLadder(o.pc, parentSemis(o.semis), 20, 108), steps = o.kind === "6ths" ? 5 : 2, dir = o.pos === "below" ? -1 : 1;
    var tlAt = function (t) { if (!o.tl || !o.tl.length) return null; var total = o.tl[o.tl.length - 1].end, tp = t % total; for (var j = 0; j < o.tl.length; j++) if (tp >= o.tl[j].start - 1e-6 && tp < o.tl[j].end - 1e-6) return o.tl[j]; return o.tl[o.tl.length - 1]; };
    var notes = o.notes.map(function (n) {
      var idx = 0, best = 1e9;
      lad.forEach(function (p, i) { var d = Math.abs(p - n.m) + (p === n.m ? -0.5 : 0); if (d < best) { best = d; idx = i; } });
      var pick = lad[Math.max(0, Math.min(lad.length - 1, idx + dir * steps))], e = tlAt(n.t);
      if (e && (STRONG(n.t) || near(n.t, e.start))) {
        var ch = e.chord, tones = ch.tones.map(function (t) { return mod12(ch.root + t.s); });
        if (tones.indexOf(mod12(pick)) < 0) {
          var offs = dir > 0 ? [2, 4, 5, 7, 3] : [-2, -4, -5, -7, -3], bestC = null;
          offs.forEach(function (off) {
            var q = lad[Math.max(0, Math.min(lad.length - 1, idx + off))];
            if (tones.indexOf(mod12(q)) < 0 || classOf(q - n.m) === "dissonant" || q === n.m) return;
            var cost = Math.abs(Math.abs(off) - steps);
            if (!bestC || cost < bestC.cost) bestC = { q: q, cost: cost };
          });
          if (bestC) pick = bestC.q;
        }
      }
      return { m: pick, t: n.t, d: n.d };
    });
    return { notes: notes };
  }

  /* ---------- counterpoint ---------- */
  function plan(cf, beats, species, rand) {
    var ev = [], n = cf.length, u, slot;
    for (u = 0; u < n; u++) {
      var t = cf[u].t; slot = (u < n - 1 ? cf[u + 1].t : beats) - t;
      var last = u === n - 1;
      var sp = slot >= 2 ? species : slot >= 1 ? Math.min(species, 2) : 1;      // short melody notes are not subdivided further
      if (species === 4 && slot < 2 && !last) sp = 1;
      if (species === 5 && slot >= 1 && slot < 2) sp = 5;
      if (last || sp === 1) ev.push({ t: t, d: slot, u: u, strong: true, kind: "s" });
      else if (sp === 2) { ev.push({ t: t, d: slot / 2, u: u, strong: true, kind: "s" }); ev.push({ t: t + slot / 2, d: slot / 2, u: u, strong: false, kind: "w" }); }
      else if (sp === 3) for (var q = 0; q < 4; q++) ev.push({ t: t + q * slot / 4, d: slot / 4, u: u, strong: q === 0, kind: q === 0 ? "s" : q === 2 ? "m" : "w" });
      else if (sp === 4) {
        var nextSlot = (u + 1 < n - 1 ? cf[u + 2].t : beats) - cf[u + 1].t, tie = u + 1 < n - 1 && nextSlot >= 2;
        ev.push({ t: t + slot / 2, d: tie ? slot / 2 + nextSlot / 2 : slot / 2, u: u, strong: false, kind: "w", held: tie });
      } else {
        var pats = [[1], [0.5, 0.5], [0.5, 0.25, 0.25], [0.25, 0.25, 0.5], [0.25, 0.25, 0.25, 0.25]], pat = pats[Math.floor(rand() * pats.length)], at = 0;
        if (u === 0 && pat.length === 1) pat = pats[1];
        pat.forEach(function (f, q) { ev.push({ t: t + at * slot, d: f * slot, u: u, strong: q === 0, kind: q === 0 ? "s" : "w" }); at += f; });
      }
    }
    return ev;
  }
  function counterpoint(o) {
    var rand = rng(o.seed || 1), cf = o.notes, n = cf.length, species = Math.max(1, Math.min(5, o.species || 1)), above = o.pos !== "below", sign = above ? 1 : -1;
    var lad = scaleLadder(o.pc, o.semis, 36, 92);
    var lo = 40, hi = 88;
    function run(H) {
      var EV = plan(cf, o.beats, species, rng((o.seed || 1) + 7)), E = EV.length, B = 48;
      if (species === 4 && n === 1) EV = [{ t: cf[0].t, d: o.beats - cf[0].t, u: 0, strong: true, kind: "s" }];
      E = EV.length;
      var beam = [{ ps: [], cost: 0, susp: {} }];
      var ei, S, c, j;
      for (ei = 0; ei < E; ei++) {
        var ev = EV[ei], cfm = cf[ev.u].m, first = ei === 0, last = ei === E - 1, next = [];
        var cfPrev = ei ? cf[EV[ei - 1].u].m : null;
        for (S = 0; S < beam.length; S++) {
          var st = beam[S], ps = st.ps, prevp = ei ? ps[ei - 1] : null;
          for (j = 0; j < lad.length; j++) {
            var p = lad[j], iv = (p - cfm) * sign;
            if (p < lo || p > hi) continue;
            if (iv < 0 || iv > 19) continue;
            var x = mod12(iv), cls = classOf(iv), cost = 0, susp = false;
            // the vertical interval
            if (first) { if (cls !== "perfect") cost += H; }
            else if (last) { if (x !== 0) cost += H; }
            else {
              if (ev.strong || species === 4) { if (cls === "dissonant") cost += H; if (iv === 0) cost += H; if (cls === "perfect") cost += 0.5; }
              else if (ev.kind === "m") { if (cls === "dissonant") cost += 1.4; if (iv === 0) cost += H; }
              else { if (cls === "dissonant") cost += 0.5; if (iv === 0) cost += H; }
            }
            if (ev.held) {                                   // tied into the next unit: a dissonance there is a suspension
              var iv2 = (p - cf[ev.u + 1].m) * sign;
              if (iv2 < 0) cost += H;
              else if (classOf(iv2) === "dissonant") { susp = true; cost -= 1.6; if (iv2 === 0) cost += H; }
              else cost += 0.5;
              if (iv2 === 0) cost += H;
            }
            if (ei) {
              var d = p - prevp, ad = Math.abs(d);
              if (ad === 0) cost += species === 4 ? 2 : 3;
              else if (ad <= 2) cost += 0; else if (ad <= 4) cost += 0.8; else if (ad <= 7) cost += 2.2; else if (ad <= 9) cost += 5.5; else if (ad === 12) cost += 4.5; else cost += H;
              if (ei > 1) {
                var pd = prevp - ps[ei - 2];
                if (Math.abs(pd) >= 5 && !(ad <= 2 && sgn(d) !== sgn(pd))) cost += 2.5;
                if (Math.abs(pd) >= 3 && ad >= 3 && sgn(d) === sgn(pd)) cost += 2.5;
              }
              var dcf = cfm - cfPrev, prevIv = (prevp - cfPrev) * sign, prevX = mod12(prevIv);
              if (dcf && d) {
                if (sgn(dcf) === sgn(d)) {
                  cost += 1.1;
                  if (cls === "perfect" && classOf(prevIv) === "perfect" && x === prevX) cost += H;           // parallel fifths, octaves
                  else if (cls === "perfect") cost += ad > 2 ? 30 : 3;                                          // direct, worse with a leap
                } else cost -= 0.3;
              } else if (dcf || d) cost += 0.3;
              // the weak note before this one, if dissonant, was a passing or neighbour note: it needs steps both ways
              var pe = EV[ei - 1];
              if (!pe.strong && species !== 4 && classOf((prevp - cfPrev) * sign) === "dissonant") {
                if (ad > 2 || (ei > 1 && Math.abs(prevp - ps[ei - 2]) > 2)) cost += H;
              }
              if (st.susp[ei - 1]) { if (!(d < 0 && ad <= 2)) cost += H; }               // a suspension resolves down by step
              // two downbeats in a row on the same perfect interval, both voices moving the same way
              if (ev.strong && st.ls) {
                var lsX = mod12((st.ls.p - st.ls.cf) * sign);
                if (cls === "perfect" && classOf((st.ls.p - st.ls.cf) * sign) === "perfect" && lsX === x && sgn(p - st.ls.p) === sgn(cfm - st.ls.cf) && p !== st.ls.p) cost += H;
              }
            }
            if (last && ei) { if (Math.abs(p - prevp) > 2) cost += H; if (cfPrev !== cfm && sgn(cfm - cfPrev) !== sgn(p - prevp)) cost -= 0.5; }
            if (ei === E - 2 && cls === "perfect" && !first) cost += 1.5;
            if (iv > 16) cost += 0.6;
            var nsusp = {}; for (var k in st.susp) nsusp[k] = 1; if (susp) nsusp[ei] = 1;
            next.push({ ps: ps.concat([p]), cost: st.cost + cost + rand() * 0.35, susp: nsusp, ls: ev.strong ? { p: p, cf: cfm } : st.ls });
          }
        }
        if (!next.length) return null;
        next.sort(function (a, b) { return a.cost - b.cost; });
        beam = next.slice(0, B);
      }
      return { EV: EV, ps: beam[0].ps, cost: beam[0].cost };
    }
    var res = run(1000), relaxedAny = false;
    if (!res || res.cost >= 900) { var r2 = run(30); if (r2 && (!res || r2.cost < res.cost)) { res = r2; relaxedAny = true; } }
    if (!res) return { notes: [], relaxed: ["No line found"] };
    var notes = res.ps.map(function (p, i) { return { m: p, t: res.EV[i].t, d: res.EV[i].d }; });
    var out = { notes: notes, relaxed: [] };
    if (relaxedAny || res.cost >= 900) { var pr = pairs(cf, notes, o.pos); out.relaxed = pr.summary.flagKinds.slice(); if (!out.relaxed.length) out.relaxed.push("a rule bent to fit this melody"); }
    return out;
  }

  /* ---------- chords for a melody ---------- */
  var FUNC = ["T", "P", "T", "P", "D", "T", "D"];                          // tonic, predominant, dominant by scale degree
  var TRANS = { "T>T": 0.3, "T>P": 1.2, "T>D": 0.5, "P>D": 2, "P>T": 0.3, "P>P": 0.2, "D>T": 2.4, "D>D": -0.2, "D>P": -1.5 };
  function harmonize(o) {
    var s7 = parentSemis(o.semis), L = o.step === 2 ? 2 : 4, nSeg = Math.max(1, Math.round(o.beats / L)), cands = [], i;
    function quality(th, fi, se) {
      var tri = th === 4 && fi === 7 ? "" : th === 3 && fi === 7 ? "m" : th === 3 && fi === 6 ? "dim" : th === 4 && fi === 8 ? "aug" : null;
      var sev = se === 11 && th === 4 && fi === 7 ? "maj7" : se === 10 && th === 4 && fi === 7 ? "7" : se === 10 && th === 3 && fi === 7 ? "m7" : se === 10 && th === 3 && fi === 6 ? "m7b5" : se === 9 && th === 3 && fi === 6 ? "dim7" : se === 11 && th === 3 && fi === 7 ? "m(maj7)" : null;
      return { tri: tri, sev: sev };
    }
    function add(deg, rootSemis, th, fi, se, label, fn) {
      var q = quality(th, fi, se), pcs = [mod12(o.pc + rootSemis), mod12(o.pc + rootSemis + th), mod12(o.pc + rootSemis + fi)], name = o.spellRoot ? o.spellRoot(deg, rootSemis) : "?";
      if (q.tri !== null) cands.push({ sym: name + q.tri, pcs: pcs, deg: deg, fn: fn, label: label, seventh: false, extra: 0 });
      if (q.sev) cands.push({ sym: name + q.sev, pcs: pcs.concat([mod12(o.pc + rootSemis + se)]), deg: deg, fn: fn, label: label + "7", seventh: true, extra: deg === 4 ? -0.3 : 0.35 });
    }
    var NUM = ["I", "II", "III", "IV", "V", "VI", "VII"];
    for (i = 0; i < 7; i++) {
      var r = s7[i], th = mod12(s7[(i + 2) % 7] - r), fi = mod12(s7[(i + 4) % 7] - r), se = mod12(s7[(i + 6) % 7] - r), minorTri = th === 3;
      add(i, r, th, fi, se, minorTri ? NUM[i].toLowerCase() : NUM[i], FUNC[i]);
    }
    if (s7[2] === 3) {                                                     // a minor key: the major V and the diminished vii° from the raised 7th
      add(4, s7[4], 4, 7, 10, "V", "D");
      add(6, 11, 3, 6, 9, "vii°", "D");
    }
    var segs = [];
    for (var sI = 0; sI < nSeg; sI++) {
      var a = sI * L, b = a + L, ns = o.notes.filter(function (n) { return n.t >= a - 1e-6 && n.t < b - 1e-6; });
      var sc = cands.map(function (c) {
        var v = c.extra;
        ns.forEach(function (n) {
          var strong = STRONG(n.t), ct = c.pcs.indexOf(mod12(n.m)) >= 0, w = Math.min(n.d, 2);
          v += strong ? (ct ? 2 : -2.5) * (0.6 + 0.4 * w) : (ct ? 1 : -0.2) * (0.6 + 0.4 * w);
        });
        if (sI === 0 && c.deg === 0) v += 1.5;
        if (sI === 0 && c.deg !== 0) v -= 0.8;
        if (sI === nSeg - 1) v += c.deg === 0 && c.label.indexOf("7") < 0 ? 3 : -6;
        if (sI === nSeg - 2 && nSeg > 1) v += c.fn === "D" ? 1.6 : c.deg === 3 ? 0.8 : 0;
        return v;
      });
      segs.push(sc);
    }
    var best = segs[0].map(function (v, j) { return { v: v, from: -1 }; }), table = [best];
    for (var k = 1; k < nSeg; k++) {
      var row = segs[k].map(function (v, j) {
        var bj = -1, bv = -1e9;
        table[k - 1].forEach(function (pv, pj) {
          var t = cands[pj].deg === cands[j].deg && cands[pj].sym === cands[j].sym ? 0.2 : (TRANS[cands[pj].fn + ">" + cands[j].fn] || 0) + (cands[pj].deg === 4 && cands[j].deg === 0 ? 0.6 : 0) + (cands[pj].deg === 4 && cands[j].deg === 5 ? 0.4 : 0) + (cands[pj].deg === 3 && cands[j].deg === 4 ? 0.4 : 0);
          if (pv.v + t > bv) { bv = pv.v + t; bj = pj; }
        });
        return { v: bv + v, from: bj };
      });
      table.push(row);
    }
    var pick = [], bj2 = 0;
    table[nSeg - 1].forEach(function (c, j) { if (c.v > table[nSeg - 1][bj2].v) bj2 = j; });
    for (var q = nSeg - 1; q >= 0; q--) { pick[q] = bj2; bj2 = table[q][bj2].from; }
    var chosen = pick.map(function (j) { return cands[j]; }), bars = [], romans = [];
    for (var bI = 0; bI < Math.ceil(nSeg * L / 4); bI++) {
      var inBar = chosen.slice(bI * (4 / L), bI * (4 / L) + 4 / L), syms = [];
      inBar.forEach(function (c) { if (!syms.length || syms[syms.length - 1] !== c.sym) { syms.push(c.sym); romans.push(c.label); } });
      bars.push(syms);
    }
    return { text: "| " + bars.map(function (b) { return b.join(" "); }).join(" | ") + " |", romans: romans, bars: bars };
  }

  /* ---------- two voices together ---------- */
  function sounding(list, t) { for (var i = 0; i < list.length; i++) if (list[i].t <= t + 1e-6 && t < list[i].t + list[i].d - 1e-6) return i; return -1; }
  function pairs(mel, harm, pos) {
    var times = [], seen = {};
    mel.concat(harm).forEach(function (n) { var k = Math.round(n.t * 1000); if (!seen[k]) { seen[k] = 1; times.push(n.t); } });
    times.sort(function (a, b) { return a - b; });
    var rows = [], prev = null, above = pos !== "below";
    times.forEach(function (t) {
      var mi = sounding(mel, t), hi = sounding(harm, t);
      if (mi < 0 || hi < 0) { prev = null; return; }
      var m = mel[mi], h = harm[hi], iv = h.m - m.m, row = { t: t, mi: mi, hi: hi, m: m.m, h: h.m, iv: iv, name: intervalName(iv), cls: classOf(iv), strong: STRONG(t), newM: near(m.t, t), newH: near(h.t, t), motion: null, flags: [], treat: null };
      if (prev) {
        var dm = m.m - prev.m, dh = h.m - prev.h;
        row.motion = motionOf(dm, dh, prev.iv, iv);
        var bothMove = dm && dh && sgn(dm) === sgn(dh);
        if (row.cls === "perfect" && prev.cls === "perfect" && mod12(iv) === mod12(prev.iv) && bothMove) row.flags.push("parallel " + (mod12(iv) === 7 ? "5ths" : "8ves"));
        else if (row.cls === "perfect" && bothMove && Math.max(Math.abs(dm), Math.abs(dh)) > 2) row.flags.push("direct " + (mod12(iv) === 7 ? "5th" : "8ve"));
        if (Math.abs(dh) > 9 && row.newH) row.flags.push("big leap");
      }
      if ((above && iv < 0) || (!above && iv > 0)) row.flags.push("voice crossing");
      if (row.cls === "dissonant") {
        var nxt = null; for (var q = times.indexOf(t) + 1; q < times.length; q++) { var m2 = sounding(mel, times[q]), h2 = sounding(harm, times[q]); if (m2 >= 0 && h2 >= 0) { nxt = { m: mel[m2].m, h: harm[h2].m, cls: classOf(harm[h2].m - mel[m2].m) }; break; } }
        if ((!row.newH && row.newM) || (row.newH && !row.newM)) {         // one voice held over: a suspension if it resolves down by step onto a consonance
          var heldNow = row.newM ? h.m : m.m, heldNext = nxt ? (row.newM ? nxt.h : nxt.m) : null;
          if (nxt && nxt.cls !== "dissonant" && heldNext !== null && heldNext < heldNow && heldNow - heldNext <= 2 && prev && prev.cls !== "dissonant") row.treat = "suspension";
          else { row.treat = "unprepared"; if (row.strong) row.flags.push("unprepared dissonance"); }
        } else if (!row.strong) {
          var pm = prev ? (row.newH ? prev.h : prev.m) : null, cur = row.newH ? h.m : m.m, nx = nxt ? (row.newH ? nxt.h : nxt.m) : null;
          if (pm !== null && nx !== null && Math.abs(cur - pm) <= 2 && Math.abs(nx - cur) <= 2) row.treat = sgn(cur - pm) === sgn(nx - cur) ? "passing" : "neighbour";
          else row.treat = "unprepared";
        } else { row.treat = "unprepared"; row.flags.push("unprepared dissonance"); }
      }
      rows.push(row); prev = row;
    });
    var mv = { parallel: 0, similar: 0, contrary: 0, oblique: 0 }, cl = { perfect: 0, imperfect: 0, dissonant: 0 }, flagCount = 0, kinds = {}, list = [];
    rows.forEach(function (r, i) {
      if (r.motion && mv[r.motion] !== undefined) mv[r.motion]++;
      cl[r.cls]++;
      r.flags.forEach(function (f) { flagCount++; kinds[f] = (kinds[f] || 0) + 1; if (list.length < 5) list.push({ i: i, t: r.t, text: f }); });
    });
    var moving = mv.parallel + mv.similar + mv.contrary;
    return { rows: rows, summary: { motion: mv, contraryPct: moving ? Math.round(100 * mv.contrary / moving) : 0, classes: cl, flags: flagCount, flagList: list, flagKinds: Object.keys(kinds).map(function (k) { return k + (kinds[k] > 1 ? " ×" + kinds[k] : ""); }) } };
  }

  var api = { parallel: parallel, counterpoint: counterpoint, harmonize: harmonize, pairs: pairs, intervalName: intervalName, classOf: classOf, motionOf: motionOf, parentSemis: parentSemis, scaleLadder: scaleLadder };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.MelodyHarmony = api;
})(typeof self !== "undefined" ? self : this);
