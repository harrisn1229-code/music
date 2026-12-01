/* The Learn section of Melody & Harmony: short plain-words topics, each with examples that play in the current key.
   Pure data and builders (no DOM). MelodyLearn.TOPICS[i].ex[j].make(base, H) -> { cap, beats, m: [], h: [], c: [] }
   with notes { m, t, d, v }; m is the melody voice, h the harmony voice, c the chords. `base` is the key's tonic as a MIDI note. */
(function (root) {
  "use strict";
  var MAJ = [0, 2, 4, 5, 7, 9, 11];
  function deg(base, n) { var k = n - 1, o = Math.floor(k / 7), i = ((k % 7) + 7) % 7; return base + 12 * o + MAJ[i]; }
  function seq(base, degs, t0, d, step) { return degs.map(function (n, i) { return { m: deg(base, n), t: t0 + i * (step || d), d: d, v: 0.85 }; }); }
  function stack(base, root, sev) { var o = [deg(base, root - 7), deg(base, root - 5), deg(base, root - 3)]; if (sev) o.push(deg(base, root - 1)); return o; }
  function block(base, root, t, d, sev) {
    var out = [{ m: deg(base, root - 7) - 12, t: t, d: d, v: 0.5 }];
    stack(base, root, sev).forEach(function (m) { out.push({ m: m, t: t, d: d, v: 0.4 }); });
    return out;
  }
  function chords(base, list, d, sev) { var out = []; list.forEach(function (r, i) { out = out.concat(block(base, r, i * d, d, sev)); }); return out; }
  function dyads(base, pairs, d) { var m = [], h = []; pairs.forEach(function (p, i) { m.push({ m: deg(base, p[0]), t: i * d, d: d * 0.95, v: 0.85 }); h.push({ m: deg(base, p[1]), t: i * d, d: d * 0.95, v: 0.8 }); }); return { m: m, h: h }; }
  function two(cap, base, low, high, d) { var m = seq(base, low, 0, d), h = seq(base, high, 0, d); return { cap: cap, beats: low.length * d, m: m, h: h, c: [] }; }

  var NCT = function (cap, base, mel, ch, beats) { return { cap: cap, beats: beats, m: mel.map(function (n) { return { m: deg(base, n[0]), t: n[1], d: n[2], v: 0.9 }; }), h: [], c: ch }; };
  function species(sp) {
    return function (base, H) {
      var cfD = [1, 3, 2, 1], major = MAJ, notes = cfD.map(function (n, i) { return { m: deg(base, n), t: i * 4, d: 4 }; });
      var r = H.counterpoint({ notes: notes, beats: 16, pc: ((base % 12) + 12) % 12, semis: major, species: sp, pos: "above", seed: 40 + sp });
      return { cap: ["note against note", "two notes against one", "four notes against one", "syncopated: ties across the beat, dissonant suspensions resolve down", "florid: a mix of all the rest"][sp - 1], beats: 16,
        m: notes.map(function (n) { return { m: n.m, t: n.t, d: n.d, v: 0.8 }; }), h: r.notes.map(function (n) { return { m: n.m, t: n.t, d: n.d * 0.97, v: 0.8 }; }), c: [] };
    };
  }
  function cad(label, list) { return { label: label, make: function (base) { return { cap: label, beats: list.length * 2, m: [], h: [], c: chords(base, list, 2) }; } }; }

  var TOPICS = [
    { id: "intervals", title: "Intervals and their classes", school: ["intervals", "consonance", "dissonance"],
      text: "Two notes together make an interval, and counterpoint sorts them by how settled they sound. Perfect consonances (unison, 5th, octave) are hollow and stable, imperfect ones (3rds and 6ths) are warm, and dissonances (2nds, 7ths, and the 4th above the bass) lean toward resolving.",
      ex: [
        { label: "Perfect", make: function (b) { var r = dyads(b, [[1, 5], [1, 8]], 2); return { cap: "5th and octave: perfect consonances", beats: 4, m: r.m, h: r.h, c: [] }; } },
        { label: "Imperfect", make: function (b) { var r = dyads(b, [[1, 3], [1, 6]], 2); return { cap: "3rd and 6th: imperfect consonances", beats: 4, m: r.m, h: r.h, c: [] }; } },
        { label: "Dissonant", make: function (b) { var r = dyads(b, [[1, 2], [1, 7]], 2); return { cap: "2nd and 7th: dissonances", beats: 4, m: r.m, h: r.h, c: [] }; } }
      ] },
    { id: "motion", title: "The four motions", school: ["voice leading", "contrary motion", "parallel motion"],
      text: "Two voices can move in parallel (same direction, same distance), in similar motion (same direction, different distance), in contrary motion (opposite directions) or obliquely (one holds still). Contrary and oblique motion keep the lines independent, while parallel 5ths and octaves make two voices sound like one.",
      ex: [
        { label: "Parallel", make: function (b) { var r = two("both up, the same distance (3rds)", b, [1, 2, 3, 4], [3, 4, 5, 6], 1); return r; } },
        { label: "Similar", make: function (b) { return two("both up, different distances", b, [1, 2, 3, 4], [3, 5, 6, 8], 1); } },
        { label: "Contrary", make: function (b) { return two("one up, one down", b, [1, 2, 3], [10, 9, 8], 1.3); } },
        { label: "Oblique", make: function (b) { return two("one holds, one moves", b, [1, 1, 1, 1], [5, 6, 7, 8], 1); } }
      ] },
    { id: "species", title: "The species of counterpoint", school: ["counterpoint", "voice leading", "cantus firmus"],
      text: "Species counterpoint adds a second line to a fixed melody (the cantus firmus) in stages of rising freedom: 1st is note against note, 2nd two against one, 3rd four against one, 4th syncopated, 5th a free mix. Strong beats get consonances, and a dissonance is allowed only as a passing or neighbour note, or as a prepared suspension.",
      ex: [1, 2, 3, 4, 5].map(function (s) { return { label: ["1st", "2nd", "3rd", "4th", "5th"][s - 1], make: species(s) }; }) },
    { id: "harmony", title: "Harmony basics", school: ["harmony", "triads", "chord function", "seventh chords"],
      text: "Every note of a key can carry a triad, a stack of thirds named with Roman numerals, and a 7th adds colour. Chords work in families: tonic (I, vi) is home, predominant (ii, IV) moves away, and dominant (V, vii°) pulls back home.",
      ex: [
        { label: "Triads", make: function (b) { return { cap: "I ii iii IV V vi vii° I", beats: 8, m: [], h: [], c: chords(b, [1, 2, 3, 4, 5, 6, 7, 8], 1) }; } },
        { label: "7ths", make: function (b) { return { cap: "Imaj7 ii7 iii7 IVmaj7 V7 vi7 viiø7", beats: 7, m: [], h: [], c: chords(b, [1, 2, 3, 4, 5, 6, 7], 1, true) }; } },
        { label: "Functions", make: function (b) { return { cap: "I (tonic), IV (predominant), V (dominant), I", beats: 8, m: [], h: [], c: chords(b, [1, 4, 5, 1], 2) }; } }
      ] },
    { id: "cadences", title: "Cadences", school: ["cadence", "cadences"],
      text: "A cadence is the punctuation at the end of a phrase. Authentic (V–I) is a full stop, plagal (IV–I) a soft amen, half (ending on V) a comma, and deceptive (V–vi) a surprise that dodges the ending.",
      ex: [
        cad("Authentic: I IV V I", [1, 4, 5, 1]), cad("Plagal: I V IV I", [1, 5, 4, 1]), cad("Half: I IV ii V", [1, 4, 2, 5]), cad("Deceptive: I IV V vi", [1, 4, 5, 6])
      ].map(function (c) { return { label: c.label.split(":")[0], make: c.make }; }) },
    { id: "nct", title: "Non-chord tones", school: ["non chord tones", "passing tone", "suspension", "melody against harmony"],
      text: "A non-chord tone is a melody note that is not in the chord under it, and its feel comes from how it arrives and leaves. Passing and neighbour notes move by step, a suspension is held over the change and steps down, an appoggiatura leans in on a strong beat, an anticipation arrives early, and an escape tone steps away then leaps back.",
      ex: [
        { label: "Passing", make: function (b) { return NCT("5 – 4 – 3 over I: the 4 passes between chord tones", b, [[5, 0, 1], [4, 1, 1], [3, 2, 2]], chords(b, [1], 4), 4); } },
        { label: "Neighbour", make: function (b) { return NCT("3 – 4 – 3 over I: the 4 steps away and back", b, [[3, 0, 1], [4, 1, 1], [3, 2, 2]], chords(b, [1], 4), 4); } },
        { label: "Suspension", make: function (b) { var c = block(b, 4, 0, 2).concat(block(b, 1, 2, 2)); return NCT("4 is a chord tone over IV, held over the change to I, then steps down to 3", b, [[4, 0, 3], [3, 3, 1]], c, 4); } },
        { label: "Appoggiatura", make: function (b) { return NCT("6 leaned on over I, then resolves down to 5", b, [[1, 0, 2], [6, 2, 1], [5, 3, 1]], chords(b, [1], 4), 4); } },
        { label: "Anticipation", make: function (b) { var c = block(b, 5, 0, 2).concat(block(b, 1, 2, 2)); return NCT("the 1 arrives early, before the chord changes to I", b, [[9, 0, 1], [7, 1, 0.5], [8, 1.5, 0.5], [8, 2, 2]], c, 4); } },
        { label: "Escape", make: function (b) { return NCT("5 – 6 – 3 over I: step up, then leap down", b, [[5, 0, 1], [6, 1, 1], [3, 2, 2]], chords(b, [1], 4), 4); } }
      ] }
  ];
  var api = { TOPICS: TOPICS, deg: deg };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.MelodyLearn = api;
})(typeof self !== "undefined" ? self : this);
