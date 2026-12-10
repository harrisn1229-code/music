/* Progressions for Melody & Harmony: a routine of functional chord progressions to play in every key.
   Pure (no DOM), so it runs in the page and in node.

   MelodyProg.generate({ minor, len, inc, sev, rnd }) -> { minor, chords: [chord], cad }
       inc: { sec, iiv, dim, par, rel, sub } — the moves allowed on top of the diatonic walk
       chord = { st, se, k, fn, to, tag, sub7 }
         st/se: the root's letter steps and semitones above the tonic; k: "M" major, "m" minor, "D" dominant,
         "hd" half-diminished, "d" diminished; fn: "T" "(T)" "PD" "D" "(D)" "SD"; to: the chord it points at;
         tag: "" or why it is outside the key ("parallel minor", "relative minor", "harmonic minor", "tritone sub" ...)
   MelodyProg.rn(chord, sev) -> "V7/ii"           Roman numeral, relative to the major scale of the key (as in Library)
   MelodyProg.tonic(pc, minor) -> { l, a }          the key's tonic spelling (letter index, accidental)
   MelodyProg.sym(chord, tonic, sev) -> { show, parse }  chord symbol to show (B°7, Bm7♭5) and to parse (Bdim7, Bm7b5)
   MelodyProg.tones(chord, sev) -> [[st, se]]       chord tones above the tonic
   MelodyProg.notes(prog, tonic, sev) -> [{ b, t }] short lines naming the actual notes behind each move
   MelodyProg.voice(prog, tonic, sev) -> [{ bass, notes }]  MIDI voicings with smooth voice leading
   MelodyProg.sig(prog) / MelodyProg.fromSig(sig)   a progression as text, to bring back a rusty one in another key */
(function (root) {
  "use strict";
  var MAJ = [0, 2, 4, 5, 7, 9, 11], MIN = [0, 2, 3, 5, 7, 8, 10];
  var LET = ["C", "D", "E", "F", "G", "A", "B"], NUM = ["I", "II", "III", "IV", "V", "VI", "VII"];
  var mod = function (n, m) { return ((n % m) + m) % m; };
  var acc = function (a) { return a === 0 ? "" : a === 2 ? "𝄪" : a === -2 ? "𝄫" : (a > 0 ? "♯" : "♭").repeat(Math.abs(a)); };
  var C = function (st, se, k, fn, tag) { return { st: st, se: se, k: k, fn: fn, to: "", tag: tag || "" }; };

  /* ---------- the chords of a key ---------- */
  var KEY = {
    maj: { I: C(0, 0, "M", "T"), ii: C(1, 2, "m", "PD"), iii: C(2, 4, "m", "(T)"), IV: C(3, 5, "M", "PD"), V: C(4, 7, "D", "D"), vi: C(5, 9, "m", "(T)"), vii: C(6, 11, "hd", "D") },
    min: { i: C(0, 0, "m", "T"), ii: C(1, 2, "hd", "PD"), III: C(2, 3, "M", "(T)"), iv: C(3, 5, "m", "PD"), V: C(4, 7, "D", "D", "harmonic minor"), v: C(4, 7, "m", "D"),
           VI: C(5, 8, "M", "PD"), VII: C(6, 10, "D", "(D)"), vii: C(6, 11, "d", "D", "harmonic minor") }
  };
  // From the parallel key: minor chords in a major key, major ones in a minor key.
  var BORROW = {
    maj: { i: C(0, 0, "m", "T"), ii: C(1, 2, "hd", "PD"), III: C(2, 3, "M", "(T)"), iv: C(3, 5, "m", "PD"), VI: C(5, 8, "M", "PD"), VII: C(6, 10, "D", "(D)") },
    min: { I: C(0, 0, "M", "T"), ii: C(1, 2, "m", "PD"), IV: C(3, 5, "M", "PD") }
  };
  // The diatonic walk: from each chord, where it tends to go next (weights).
  var MOVES = {
    maj: { I: { IV: 3, vi: 3, ii: 2, V: 2, iii: 1 }, ii: { V: 4, vii: 0.6 }, iii: { vi: 3, IV: 2 }, IV: { V: 3, ii: 1.5, I: 1.2, vii: 0.4 },
           V: { I: 4, vi: 1.4 }, vi: { ii: 3, IV: 3, V: 0.6, iii: 0.4 }, vii: { I: 1 } },
    min: { i: { iv: 3, VI: 2.5, VII: 2, III: 1.5, ii: 1.5, V: 1 }, ii: { V: 4 }, III: { VI: 2.5, iv: 2, VII: 1 }, iv: { V: 3, VII: 1.5, i: 1, ii: 1, vii: 0.4 },
           VI: { V: 2.5, iv: 1.5, VII: 2, ii: 1.5 }, VII: { i: 2, III: 2, VI: 1 }, V: { i: 4, VI: 1.2 }, vii: { i: 1 }, v: { i: 1 } }
  };
  // How a phrase ends: the chords it must finish on.
  var CADS = {
    maj: [{ id: "authentic", seq: ["V", "I"], w: 5 }, { id: "half", seq: ["V"], w: 1.6 }, { id: "deceptive", seq: ["V", "vi"], w: 1.2 }, { id: "plagal", seq: ["IV", "I"], w: 1.4 }],
    min: [{ id: "authentic", seq: ["V", "i"], w: 5 }, { id: "half", seq: ["V"], w: 1.6 }, { id: "deceptive", seq: ["V", "VI"], w: 1.2 }, { id: "plagal", seq: ["iv", "i"], w: 1 }, { id: "subtonic", seq: ["VII", "i"], w: 1.2 }]
  };
  var clone = function (c) { return { st: c.st, se: c.se, k: c.k, fn: c.fn, to: c.to, tag: c.tag, id: c.id, sub7: c.sub7, ins: c.ins }; };
  function get(minor, id) { var c = clone(KEY[minor ? "min" : "maj"][id]); c.id = id; return c; }
  function wpick(rnd, obj) {
    var keys = Object.keys(obj), tot = 0, i; for (i = 0; i < keys.length; i++) tot += obj[keys[i]];
    var r = rnd() * tot; for (i = 0; i < keys.length; i++) { r -= obj[keys[i]]; if (r <= 0) return keys[i]; } return keys[keys.length - 1];
  }
  var pick = function (rnd, list) { return list[Math.floor(rnd() * list.length)]; };
  var isTonic = function (c) { return c.st === 0 && c.se === 0; };
  var plain = function (c) { return !c.tag && !c.ins && c.fn !== "SD"; };   // a diatonic chord nothing has touched yet

  /* The diatonic walk of length n ending on the cadence. */
  function walk(rnd, minor, n) {
    var K = minor ? "min" : "maj", cad = null, cs = CADS[K], w = {};
    cs.forEach(function (c, i) { w[i] = c.w; });
    for (var tries = 0; tries < 60; tries++) {
      cad = cs[+wpick(rnd, w)];
      var body = n - cad.seq.length; if (body < 1) continue;
      var ids = [minor ? "i" : "I"], ok = true;
      for (var i = 1; i < body && ok; i++) {
        var opts = Object.assign({}, MOVES[K][ids[i - 1]]);
        delete opts[ids[i - 1]];
        if (i === body - 1) Object.keys(opts).forEach(function (x) { if (!(MOVES[K][x] || {})[cad.seq[0]] && x !== cad.seq[0]) delete opts[x]; });
        Object.keys(opts).forEach(function (x) { if (x === cad.seq[0] && i === body - 1) delete opts[x]; });
        if (!Object.keys(opts).length) { ok = false; break; }
        ids.push(wpick(rnd, opts));
      }
      if (!ok) continue;
      if (body === 1 && !(MOVES[K][ids[0]] || {})[cad.seq[0]]) continue;
      if (ids[ids.length - 1] === cad.seq[0]) continue;
      if (!(MOVES[K][ids[ids.length - 1]] || {})[cad.seq[0]]) continue;
      ids = ids.concat(cad.seq);
      return { chords: ids.map(function (id) { return get(minor, id); }), cad: cad.id };
    }
    return null;
  }

  /* ---------- secondary chords ---------- */
  // The chord st/se steps above a target, as a new chord.
  function rel(tgt, st, se, k, fn, tag) { var s = tgt.st + st, e = tgt.se + se; if (s >= 7) { s -= 7; e -= 12; } var c = C(s, e, k, fn, tag); c.ins = true; return c; }
  var targetable = function (c) { return !isTonic(c) && (c.k === "M" || c.k === "m" || c.k === "D"); };
  var V_OF = function (t, tag) { var c = rel(t, 4, 7, "D", "SD", tag); return c; };
  var II_OF = function (t, tag) { return rel(t, 1, 2, t.k === "m" ? "hd" : "m", "PD", tag); };
  var VII_OF = function (t, tag) { return rel(t, 6, 11, "d", "SD", tag || "leading-tone"); };
  var SUB_OF = function (t, tag) { var c = rel(t, 1, 1, "D", "SD", tag || "tritone sub"); c.sub7 = true; return c; };

  // Each move changes the list in place and returns true, or returns false if it doesn't fit.
  // Chords a secondary move can point at: not the tonic, not one already pointed at, not something a move put there.
  function targets(a) { var out = []; for (var j = 1; j < a.length; j++) if (targetable(a[j]) && !a[j].ins && a[j - 1].fn !== "SD" && !a[j - 1].ins) out.push(j); return out; }
  var MOVE = {
    sec: function (a, rnd, minor) {
      var js = targets(a).filter(function (j) { var c = a[j]; return !(minor && c.st === 2 && c.se === 3); });   // ♭VII7 → ♭III belongs to Relative
      if (!js.length) return false;
      var j = pick(rnd, js), t = a[j], sd = V_OF(t);
      if (j - 1 >= 1 && plain(a[j - 1]) && a[j - 1].fn !== "D" && rnd() < 0.5) a[j - 1] = sd; else a.splice(j, 0, sd);
      return true;
    },
    iiv: function (a, rnd) {
      var js = targets(a); if (!js.length) return false;
      var j = pick(rnd, js), t = a[j], pair = [II_OF(t), V_OF(t)];
      if (j - 2 >= 1 && plain(a[j - 1]) && plain(a[j - 2]) && a[j - 1].fn !== "D" && rnd() < 0.5) a.splice(j - 2, 2, pair[0], pair[1]); else a.splice(j, 0, pair[0], pair[1]);
      return true;
    },
    dim: function (a, rnd) {
      var js = targets(a); if (!js.length) return false;
      var j = pick(rnd, js), t = a[j], d = VII_OF(t);
      if (j - 1 >= 1 && plain(a[j - 1]) && a[j - 1].fn !== "D" && rnd() < 0.4) a[j - 1] = d; else a.splice(j, 0, d);
      return true;
    },
    par: function (a, rnd, minor) {
      var B = BORROW[minor ? "min" : "maj"], tag = minor ? "parallel major" : "parallel minor", n = a.length, opts = [];
      var b = function (id) { var c = clone(B[id]); c.id = "b" + id; c.tag = tag; return c; };
      var find = function (id) { var out = []; for (var j = 1; j < a.length; j++) if (a[j].id === id && plain(a[j])) out.push(j); return out; };
      var last = a[n - 1], pen = a[n - 2];
      if (!minor) {
        find("IV").forEach(function (j) { opts.push(function () { a[j] = b("iv"); }); if (j + 1 < a.length && (isTonic(a[j + 1]) || a[j + 1].id === "V")) opts.push(function () { a.splice(j + 1, 0, b("iv")); }); });
        find("ii").forEach(function (j) { opts.push(function () { a[j] = b("ii"); }); });
        find("vi").forEach(function (j) { if (j < a.length - 1) opts.push(function () { a[j] = b("VI"); }); });
        if (pen && pen.id === "V" && isTonic(last) && plain(pen)) {
          opts.push(function () { var x = b("VII"); x.to = "I"; a[n - 2] = x; });                       // backdoor ♭VII → I
          if (n >= 4 && plain(a[n - 3])) opts.push(function () { a.splice(n - 3, 2, b("VI"), b("VII")); }); // ♭VI ♭VII I
        }
        if (pen && pen.id === "V" && last.id === "vi") opts.push(function () { var x = b("VI"); x.fn = "(T)"; a[n - 1] = x; }); // deceptive to ♭VI
        if (a.length >= 2 && plain(a[1])) opts.push(function () { a.splice(1, 0, b("III")); });
      } else {
        if (isTonic(last) && pen && pen.id === "V") opts.push(function () { a[n - 1] = b("I"); });   // Picardy third
        find("iv").forEach(function (j) { opts.push(function () { a[j] = b("IV"); }); });
        find("ii").forEach(function (j) { opts.push(function () { a[j] = b("ii"); }); });
      }
      if (!opts.length) return false;
      pick(rnd, opts)();
      return true;
    },
    rel: function (a, rnd, minor) {
      var tag = minor ? "relative major" : "relative minor", n = a.length, opts = [];
      var home = function () { var c = minor ? get(true, "III") : get(false, "vi"); c.tag = tag; c.ins = true; return c; };
      for (var j = 1; j < n; j++) if ((minor ? a[j].id === "III" : a[j].id === "vi") && !a[j].ins && a[j - 1].fn !== "SD" && !a[j - 1].ins) (function (j) {
        opts.push(function () { var t = a[j]; t.tag = tag; a.splice(j, 0, V_OF(t, tag)); });
        opts.push(function () { var t = a[j]; t.tag = tag; a.splice(j, 0, II_OF(t, tag), V_OF(t, tag)); });
      })(j);
      // End the phrase in the relative key.
      if (n >= 4) opts.push(function () { var t = home(); a.splice(n - 2, 2, V_OF(t, tag), t); });
      if (n >= 5) opts.push(function () { var t = home(); a.splice(n - 3, 3, II_OF(t, tag), V_OF(t, tag), t); });
      if (!opts.length) return false;
      pick(rnd, opts)();
      return true;
    },
    sub: function (a, rnd) {
      var js = []; for (var j = 1; j < a.length; j++) if (a[j].k === "D" && (a[j].fn === "D" || a[j].fn === "SD") && !a[j].sub7 && a[j].st !== 6 && j + 1 < a.length) js.push(j);
      if (!js.length) return false;
      var j = pick(rnd, js), d = a[j], t = a[j + 1], s;
      // the sub sits a tritone from the dominant it replaces: ♭II of its target
      s = rel({ st: d.st - 4 < 0 ? d.st + 3 : d.st - 4, se: d.st - 4 < 0 ? d.se + 5 : d.se - 7 }, 1, 1, "D", d.fn === "D" ? "D" : "SD", "tritone sub");
      s.sub7 = true; s.forDom = { st: d.st, se: d.se }; s.tag = "tritone sub" + (d.tag && d.tag !== "tritone sub" ? "" : "");
      s.relTag = d.tag; a[j] = s;
      return true;
    }
  };

  /* Every secondary chord still resolves the way it should after all the moves: V of x down a 5th,
     vii° of x up a half step, a tritone sub down a half step, and a ii of x straight into its V. */
  function sound(a) {
    return a.every(function (c, j) {
      var nx = a[j + 1];
      if (c.fn === "SD") { if (!nx) return false; var d = mod(nx.se - c.se, 12); return c.sub7 ? d === 11 : c.k === "d" ? d === 1 : d === 5; }
      if (c.ins && c.fn === "PD") return !!nx && nx.fn === "SD" && mod(nx.se - c.se, 12) === 5;
      return true;
    });
  }

  /* Points every secondary chord at the chord after it, and fills `to`. */
  function aim(a, minor) {
    a.forEach(function (c, j) {
      var nx = a[j + 1];
      if ((c.fn === "SD" || (c.ins && c.fn === "PD")) && nx) c.to = rn(nx, false, true);
      if (c.fn === "PD" && c.ins && nx && nx.fn === "SD" && a[j + 2]) c.to = rn(a[j + 2], false, true);
    });
    var last = a[a.length - 1];
    if (last && last.fn === "(T)" && last.tag === (minor ? "relative major" : "relative minor")) last.fn = "T";
  }

  function generate(o) {
    var rnd = o.rnd || Math.random, minor = !!o.minor, len = Math.max(3, Math.min(10, o.len || 6)), inc = o.inc || {};
    var on = ["sec", "iiv", "dim", "par", "rel", "sub"].filter(function (k) { return inc[k]; });
    for (var tries = 0; tries < 400; tries++) {
      var moves = [], cnt = !on.length ? 0 : len <= 4 ? 1 : len <= 6 ? 1 + (rnd() < 0.5 ? 1 : 0) : 2 + (rnd() < 0.4 ? 1 : 0);
      var pool = on.slice();
      for (var m = 0; m < cnt && pool.length; m++) { var x = pick(rnd, pool); moves.push(x); if (pool.length > 1) pool.splice(pool.indexOf(x), 1); }
      if (moves.indexOf("sub") >= 0) moves = moves.filter(function (x) { return x !== "sub"; }).concat(["sub"]);   // a sub needs a dominant first
      var base = Math.max(3, len - Math.floor(rnd() * (moves.length * 2 + 1)));
      var w = walk(rnd, minor, base); if (!w) continue;
      var a = w.chords, ok = true;
      moves.forEach(function (mv) { if (ok && !MOVE[mv](a, rnd, minor)) ok = false; });
      if (!ok || a.length !== len) continue;
      if (a.some(function (c, j) { return j && c.st === a[j - 1].st && c.se === a[j - 1].se && c.k === a[j - 1].k; })) continue;
      if (!sound(a)) continue;
      aim(a, minor);
      var p = { minor: minor, chords: a, moves: moves };
      p.cad = cadence(p);
      return p;
    }
    var f = walk(rnd, minor, len) || walk(Math.random, minor, 4); aim(f.chords, minor);
    var q = { minor: minor, chords: f.chords, moves: [] }; q.cad = cadence(q); return q;
  }

  /* ---------- names ---------- */
  function rn(c, sev, bare) {
    var a = c.se - MAJ[c.st], minorish = c.k === "m" || c.k === "hd" || c.k === "d";
    var base = acc(a) + (minorish ? NUM[c.st].toLowerCase() : NUM[c.st]);
    if (bare) return base + (c.k === "d" || c.k === "hd" ? "°" : "");
    var seven = sev || c.sub7 || (c.fn === "SD" && c.k === "D" && sev);
    var suf = c.k === "d" ? (seven ? "°7" : "°") : c.k === "hd" ? (seven ? "ø7" : "°") : !seven ? "" : c.k === "D" ? "7" : c.k === "M" ? "maj7" : "7";
    return base + suf;
  }
  // The numeral as it reads in the key: secondary chords are named after what they point at (V7/ii).
  function label(c, sev, next) {
    if (c.sub7) return rn(c, sev);
    if (c.fn === "SD" && next) { var t = next; return (c.k === "d" ? "vii" + (sev ? "°7" : "°") : "V" + (sev ? "7" : "")) + "/" + rn(t, false, true).replace("°", ""); }
    if (c.fn === "PD" && c.ins && next && next.fn === "SD") return (c.k === "hd" ? "ii" + (sev ? "ø7" : "°") : "ii" + (sev ? "7" : "")) + "/" + c.to.replace("°", "");
    return rn(c, sev);
  }
  var TONIC = {
    maj: [[0, 0], [1, -1], [1, 0], [2, -1], [2, 0], [3, 0], [3, 1], [4, 0], [5, -1], [5, 0], [6, -1], [6, 0]],
    min: [[0, 0], [0, 1], [1, 0], [2, -1], [2, 0], [3, 0], [3, 1], [4, 0], [4, 1], [5, 0], [6, -1], [6, 0]]
  };
  function tonic(pc, minor) { var t = TONIC[minor ? "min" : "maj"][mod(pc, 12)]; return { l: t[0], a: t[1], pc: mod(pc, 12) }; }
  function spell(T, st, se) { var l = mod(T.l + st, 7), a = mod(T.pc + se - MAJ[l] + 6, 12) - 6; return LET[l] + acc(a); }
  function keyName(T, minor) { return spell(T, 0, 0) + (minor ? " minor" : " major"); }
  var SHOW = { M: ["", "maj7"], m: ["m", "m7"], D: ["", "7"], hd: ["°", "m7♭5"], d: ["°", "°7"] };
  var PARSE = { M: ["", "maj7"], m: ["m", "m7"], D: ["", "7"], hd: ["dim", "m7b5"], d: ["dim", "dim7"] };
  function sym(c, T, sev) {
    var s = sev || c.sub7 ? 1 : 0, r = spell(T, c.st, c.se);
    return { show: r + SHOW[c.k][s], parse: r.replace(/♯/g, "#").replace(/♭/g, "b") + PARSE[c.k][s] };
  }
  var SHAPE = { M: [[0, 0], [2, 4], [4, 7], [6, 11]], m: [[0, 0], [2, 3], [4, 7], [6, 10]], D: [[0, 0], [2, 4], [4, 7], [6, 10]], hd: [[0, 0], [2, 3], [4, 6], [6, 10]], d: [[0, 0], [2, 3], [4, 6], [6, 9]] };
  function tones(c, sev) { return SHAPE[c.k].slice(0, sev || c.sub7 ? 4 : 3).map(function (t) { return [c.st + t[0], c.se + t[1]]; }); }
  // Degree of a note in the key, against the key's own scale (major, or natural minor): ♭6, ♯4, ♯7 ...
  function degOf(st, se, minor) { var s = mod(st, 7), sc = minor ? MIN : MAJ; return acc(mod(se - sc[s] + 6, 12) - 6) + (s + 1); }
  var outside = function (st, se, minor) { return mod(se, 12) !== (minor ? MIN : MAJ)[mod(st, 7)]; };

  /* ---------- what each move is doing, with the notes named ---------- */
  function cadence(p) {
    var a = p.chords, z = a[a.length - 1], y = a[a.length - 2], home = isTonic(z);
    if (!y) return "";
    var dom = y.id === "V" || y.id === "vii" || (y.sub7 && y.fn === "D");
    if (home && dom) return "authentic";
    if (home && y.st === 6 && y.se === 10) return "backdoor";
    if (home && y.st === 3) return "plagal";
    if (z.id === "V" && !z.ins) return "half";
    if (dom && z.st === 5) return "deceptive";
    if (z.tag === "relative minor" || z.tag === "relative major") return z.tag;
    if (y.fn === "SD") return "tonicized";
    return home ? "home" : "open";
  }
  var CAD_TEXT = { authentic: "authentic · full stop", plagal: "plagal · soft amen", half: "half · left open on V", deceptive: "deceptive · V dodges home", backdoor: "backdoor · ♭VII7 home",
    "relative minor": "lands in the relative minor", "relative major": "lands in the relative major", tonicized: "lands on it through its own dominant", home: "home", open: "open" };
  function notes(p, T, sev) {
    var a = p.chords, out = [], minor = p.minor, S = function (c) { return sym(c, T, sev).show; };
    var y = a[a.length - 2], z = a[a.length - 1];
    if (y) out.push({ b: "Cadence", t: label(y, sev, z) + " → " + label(z, sev) + " · " + CAD_TEXT[p.cad || "open"] });
    a.forEach(function (c, j) {
      var nx = a[j + 1], ext = tones(c, sev).filter(function (t) { return outside(t[0], t[1], minor); });
      var name = function (t) { return spell(T, t[0], t[1]) + " (" + degOf(t[0], t[1], minor) + ")"; };
      if (c.sub7 && c.forDom) {
        var d = { st: c.forDom.st, se: c.forDom.se, k: "D" }, d3 = [d.st + 2, d.se + 4], d7 = [d.st + 6, d.se + 10];
        out.push({ b: S(c) + (nx ? " → " + S(nx) : ""), t: "stands in for " + sym(d, T, true).show + " · same tritone " + spell(T, d3[0], d3[1]) + "–" + spell(T, d7[0], d7[1]) });
      } else if (c.fn === "SD" && nx) {
        var lt = c.k === "d" ? [c.st, c.se] : [c.st + 2, c.se + 4], tn = spell(T, nx.st, nx.se);
        var more = ext.filter(function (t) { return mod(t[1], 12) !== mod(lt[1], 12); }).map(name);
        out.push({ b: S(c) + " → " + S(nx), t: spell(T, lt[0], lt[1]) + " leads up to " + tn + (c.k === "d" ? " · built on it" : "") + (more.length ? " · also " + more.join(", ") : "") });
      } else if (c.fn === "PD" && c.ins && nx && nx.fn === "SD" && a[j + 2]) {
        out.push({ b: S(c) + " " + S(nx) + " → " + S(a[j + 2]), t: "a ii–V into " + S(a[j + 2]) + (ext.length ? " · " + ext.map(name).join(", ") : "") });
      } else if (c.tag === "parallel minor" || c.tag === "parallel major") {
        var from = spell(T, 0, 0) + (minor ? " major" : " minor");
        out.push({ b: S(c), t: (ext.length ? ext.map(name).join(", ") : "same notes") + " · from " + from });
      } else if (c.tag === "harmonic minor" && ext.length) {
        out.push({ b: S(c), t: ext.map(name).join(", ") + " · the leading tone, from harmonic minor" });
      } else if ((c.tag === "relative minor" || c.tag === "relative major") && !c.ins && c.fn !== "SD") {
        out.push({ b: S(c), t: c.tag + " of " + keyName(T, minor) });
      } else if (c.tag === "relative minor" || c.tag === "relative major") {
        if (j === a.length - 1) out.push({ b: S(c), t: "ends in the " + c.tag });
      }
    });
    var seen = {};
    return out.filter(function (n) { var k = n.b + "|" + n.t; if (seen[k]) return false; seen[k] = 1; return true; });
  }

  /* ---------- voicing: root in the bass, the rest close above it, each chord as near the last as it can go ---------- */
  function voice(p, T, sev) {
    var prev = null, base = 52;   // around E3 to E4
    return p.chords.map(function (c) {
      var ts = tones(c, sev).map(function (t) { return mod(T.pc + t[1], 12); });
      var rootPc = ts[0], bass = 40 + mod(rootPc - 40, 12);
      var best = null;
      for (var lo = base - 2; lo < base + 12; lo++) {
        if (ts.indexOf(mod(lo, 12)) < 0) continue;
        var v = [lo], used = {}; used[mod(lo, 12)] = 1;
        for (var m = lo + 1; v.length < ts.length && m < lo + 13; m++) if (ts.indexOf(mod(m, 12)) >= 0 && !used[mod(m, 12)]) { v.push(m); used[mod(m, 12)] = 1; }
        if (v.length < ts.length) continue;
        var cost = prev ? v.reduce(function (s, n, i) { return s + Math.abs(n - (prev[Math.min(i, prev.length - 1)])); }, 0) : Math.abs(v[0] - 55) * 2;
        if (v[v.length - 1] > 72) cost += 20;
        if (!best || cost < best.cost) best = { v: v, cost: cost };
      }
      prev = best.v;
      return { bass: bass, notes: best.v };
    });
  }

  /* ---------- a progression as text, to serve again in another key ---------- */
  function sig(p) { return (p.minor ? "m:" : "M:") + p.chords.map(function (c) { return [c.st, c.se, c.k, c.fn, c.to, c.tag, c.sub7 ? 1 : 0, c.ins ? 1 : 0, c.id || "", c.forDom ? c.forDom.st + "." + c.forDom.se : ""].join(","); }).join(";") + "|" + (p.cad || ""); }
  function fromSig(s) {
    try {
      var parts = String(s).split("|"), head = parts[0], minor = head.slice(0, 2) === "m:";
      var chords = head.slice(2).split(";").map(function (x) {
        var f = x.split(","), c = { st: +f[0], se: +f[1], k: f[2], fn: f[3], to: f[4], tag: f[5], sub7: f[6] === "1", ins: f[7] === "1", id: f[8] || undefined };
        if (f[9]) { var d = f[9].split("."); c.forDom = { st: +d[0], se: +d[1] }; }
        if (!SHAPE[c.k] || !isFinite(c.st + c.se)) throw new Error("bad");
        return c;
      });
      return { minor: minor, chords: chords, cad: parts[1] || "", moves: [] };
    } catch (e) { return null; }
  }

  var api = { generate: generate, rn: rn, label: label, tonic: tonic, spell: spell, keyName: keyName, sym: sym, tones: tones, notes: notes, voice: voice, sig: sig, fromSig: fromSig, degOf: degOf };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.MelodyProg = api;
})(typeof self !== "undefined" ? self : this);
