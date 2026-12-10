/* Melody: a melody to hear, then play back on the guitar in one position, then another, then another octave.
   The notes come from gen.js (a seeded walk through the scale); sound is Transcribe's sample packs
   (../playalong/samples.js) with a small synth as the fallback while a pack loads. Saved under melody:prefs,
   melody:current, melody:saved and melody:recent. */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const lsGet = (k) => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const K = { prefs: "melody:prefs", cur: "melody:current", saved: "melody:saved", recent: "melody:recent" };
  const num = (v, lo, hi, d) => { v = Number(v); return isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
  const pick = (v, list, d) => (list.indexOf(v) >= 0 ? v : d);

  /* ---------- choices ---------- */
  const LENS = [4, 6, 8, 12, 16];
  const RHYTHMS = [["even", "Even"], ["eighths", "Eighths"], ["mixed", "Mixed"]];
  const MOTIONS = [["steps", "Steps"], ["mixed", "Mixed"], ["leaps", "Leaps"]];
  const RANGES = [["1", "1"], ["1.5", "1½"], ["2", "2"]];
  const SOUNDS = [["guitar", "Guitar"], ["piano", "Piano"], ["synth", "Synth"]];
  const SHOWS = [["hidden", "Hidden"], ["degrees", "Degrees"], ["notes", "Notes"]];
  const MODE_IDS = MODES.map((m) => m.id);
  const GROUPS = [
    ["Major modes", SCALES.filter((s) => MODE_IDS.indexOf(s.id) >= 0)],
    ["Minor", SCALES.filter((s) => s.id === "harmmin" || s.id === "melmin")],
    ["Pentatonic and blues", SCALES.filter((s) => MODE_IDS.indexOf(s.id) < 0 && s.id !== "harmmin" && s.id !== "melmin")]
  ];
  const DEFAULTS = { key: "2", mode: "dorian", len: 8, rhythm: "even", motion: "mixed", range: "1.5", tempo: 80, sound: "guitar",
    startChord: false, endRoot: true, drone: false, countIn: false, loop: false, show: "hidden",
    ncol: "ct", kind: "scale", rep: 1, src: "type", typeText: "", romanText: "", bl: null, comp: true, keyTouched: false, modeTouched: false, ytab: "type", yq: "8", ytext: "" };
  function cleanPrefs(p) {
    p = p && typeof p === "object" ? p : {};
    return {
      key: p.key === "r" ? "r" : String(Math.round(num(p.key, 0, 11, 2))),
      mode: p.mode === "r" ? "r" : SCALE_BY[p.mode] ? p.mode : DEFAULTS.mode,
      len: pick(+p.len, LENS, 8), rhythm: pick(p.rhythm, RHYTHMS.map((x) => x[0]), "even"), motion: pick(p.motion, MOTIONS.map((x) => x[0]), "mixed"),
      range: pick(String(p.range), RANGES.map((x) => x[0]), "1.5"), tempo: Math.round(num(p.tempo, 40, 200, 80)),
      sound: pick(p.sound, SOUNDS.map((x) => x[0]), "guitar"), startChord: p.startChord === true, endRoot: p.endRoot !== false,
      drone: p.drone === true, countIn: p.countIn === true, loop: p.loop === true, show: pick(p.show, SHOWS.map((x) => x[0]), "hidden"),
      ncol: p.ncol === "kd" ? "kd" : "ct", kind: p.kind === "chords" ? "chords" : "scale", rep: p.rep === 2 ? 2 : 1, src: pick(p.src, ["type", "roman", "barline"], "type"),
      typeText: typeof p.typeText === "string" ? p.typeText.slice(0, 2000) : "", romanText: typeof p.romanText === "string" ? p.romanText.slice(0, 2000) : "",
      bl: p.bl && typeof p.bl.id === "string" ? { id: p.bl.id, sec: Math.round(num(p.bl.sec, -1, 99, -1)) } : null,
      comp: p.comp !== false, keyTouched: p.keyTouched === true, modeTouched: p.modeTouched === true,
      target: p.target === true, tsel: /^(all|[0-9])$/.test(String(p.tsel)) ? String(p.tsel) : "0",
      hkind: pick(p.hkind, ["off", "3rds", "6ths", "cp", "chords"], "off"), hpos: p.hpos === "below" ? "below" : "above", hsp: Math.round(num(p.hsp, 1, 5, 1)), hstep: p.hstep === "2" ? "2" : "4",
      hsound: pick(p.hsound, SOUNDS.map((x) => x[0]), "piano"), mm: p.mm === true, hm: p.hm === true, solo: pick(p.solo, ["", "m", "h"], ""),
      ytab: p.ytab === "record" ? "record" : "type", yq: p.yq === "16" ? "16" : "8", ytext: typeof p.ytext === "string" ? p.ytext.slice(0, 2000) : ""
    };
  }
  let prefs = cleanPrefs(lsGet(K.prefs));
  const savePrefs = () => lsSet(K.prefs, prefs);

  /* ---------- the melody ---------- */
  function cleanMel(m) {
    if (!m || typeof m !== "object" || !SCALE_BY[m.scale] || !Array.isArray(m.notes) || !m.notes.length) return null;
    const notes = m.notes.map((n) => ({ m: Math.round(+n.m), i: Math.round(+n.i), t: +n.t, d: +n.d })).filter((n) => isFinite(n.m + n.i + n.t + n.d));
    if (notes.length !== m.notes.length) return null;
    return Object.assign({}, m, { harm: cleanHarm(m.harm), pc: Math.round(num(m.pc, 0, 11, 0)), notes: notes, beats: +m.beats || 4, oct: Math.round(+m.oct || 0), done: m.done && typeof m.done === "object" ? m.done : {} });
  }
  function cleanHarm(h) {
    if (!h || typeof h !== "object" || ["3rds", "6ths", "cp", "chords"].indexOf(h.kind) < 0) return null;
    const out = { kind: h.kind, pos: h.pos === "below" ? "below" : "above", species: Math.round(num(h.species, 1, 5, 1)), seed: Math.round(num(h.seed, 1, 2147483646, 1)), relaxed: Array.isArray(h.relaxed) ? h.relaxed.map(String).slice(0, 6) : [] };
    if (h.kind === "chords") { if (typeof h.text !== "string") return null; out.text = h.text.slice(0, 1000); out.romans = Array.isArray(h.romans) ? h.romans.map(String).slice(0, 64) : []; out.step = h.step === 2 ? 2 : 4; return out; }
    if (!Array.isArray(h.notes) || !h.notes.length) return null;
    out.notes = h.notes.map((n) => ({ m: Math.round(+n.m), t: +n.t, d: +n.d })).filter((n) => isFinite(n.m + n.t + n.d));
    return out.notes.length === h.notes.length ? out : null;
  }
  let cur = cleanMel(lsGet(K.cur));
  let saved = (lsGet(K.saved) || []).map(cleanMel).filter(Boolean);
  let recent = (lsGet(K.recent) || []).map(cleanMel).filter(Boolean).slice(0, 20);
  const persistCur = () => lsSet(K.cur, cur);
  const strip = (m) => Object.assign({}, m, { done: {} });
  const isSaved = () => !!cur && saved.some((s) => s.id === cur.id);

  const scOf = (m) => SCALE_BY[m.scale];
  const rootOf = (m) => scaleRoot(m.pc, scOf(m));
  const CHROM = ["1", "♭2", "2", "♭3", "3", "4", "♯4", "5", "♭6", "6", "♭7", "7"];
  const FLATS = ["C", "D♭", "D", "E♭", "E", "F", "G♭", "G", "A♭", "A", "B♭", "B"], SHARPS = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
  function sharpish(m) {                                   // do this key's own notes lean sharp or flat?
    const sc = scOf(m), root = rootOf(m);
    let n = 0; sc.semis.forEach((se, i) => { n += accOf(root, sc.steps[i], se); });
    return n > 0;
  }
  /* A note of the melody in its key: degree, class for colour, spelling with octave. Notes outside the scale get a chromatic degree. */
  function noteInfo(m, n) {
    const sc = scOf(m), root = rootOf(m), rel = (((n.m - m.pc) % 12) + 12) % 12, i = sc.semis.indexOf(rel);
    if (i >= 0) {
      const steps = sc.steps[i], semis = sc.semis[i], deg = degLabel(steps, semis), a = accOf(root, steps, semis);
      return { deg: deg, cls: degClass(deg), alt: /[♭♯]/.test(deg), out: false, name: spell(root, steps, semis) + (Math.floor((n.m - a) / 12) - 1) };
    }
    const deg = CHROM[rel], pcn = (sharpish(m) ? SHARPS : FLATS)[((n.m % 12) + 12) % 12];
    return { deg: deg, cls: degClass(deg), alt: true, out: true, name: pcn + (Math.floor(n.m / 12) - 1) };
  }
  /* How a note is coloured and labelled. "ct" = its place in the chord sounding under it (or in the key's own 1 3 5 7 stack when there are no chords);
     "kd" = its degree in the key. Colour is never alone: the label says R 3 5 ♭7 or 1-7 with the accidental. */
  const CTC = { 1: "d-r", 3: "d-3", 5: "d-5", 7: "d-7" };
  function nview(m, n) {
    const inf = noteInfo(m, n);
    if (prefs.ncol === "kd") {
      const d = parseInt(String(inf.deg).replace(/[♭♯]/g, ""), 10);
      return { cls: "k" + (d >= 1 && d <= 7 ? d : 1), ring: inf.out, lab: inf.deg, inf: inf };
    }
    const prog = progOf(m);
    if (!prog) return { cls: inf.cls, ring: inf.out, lab: inf.deg === "1" ? "R" : inf.deg, inf: inf };
    const tl = prog.tl || (prog.tl = Ch.timeline(prog)), tp = ((n.t % prog.beats) + prog.beats) % prog.beats;
    let e = tl[tl.length - 1];
    for (let j = 0; j < tl.length; j++) if (tp >= tl[j].start - 1e-6 && tp < tl[j].end - 1e-6) { e = tl[j]; break; }
    const tone = e.chord.tones.filter((t) => ((e.chord.root + t.s) % 12 + 12) % 12 === ((n.m % 12) + 12) % 12)[0];
    const l = tone ? tone.l : Ch.labelOf(e.chord, n.m), b = parseInt(String(l).replace(/[♭♯]/g, ""), 10);
    return { cls: (tone && CTC[b]) || "d-n", ring: inf.out, lab: l === "1" ? "R" : l, inf: inf };
  }
  const nameOf = (m, midi) => noteInfo(m, { m: midi }).name;
  const slotOf = (m, k) => (k < m.notes.length - 1 ? m.notes[k + 1].t : m.beats) - m.notes[k].t;
  const keyName = (pc, sc) => rootName(scaleRoot(pc, sc));

  /* ---------- chords ---------- */
  const Ch = MelodyChords, An = MelodyAnalyze, Hm = MelodyHarmony;
  const progMemo = {};
  const progOf = (m) => { if (!m || !m.prog || !m.prog.text) return null; return progMemo[m.prog.text] || (progMemo[m.prog.text] = Ch.build("type", m.prog.text, {})); };
  const overText = (prog) => { const seen = []; prog.bars.forEach((b) => b.forEach((c) => { if (seen.length < 5 && seen[seen.length - 1] !== c.sym) seen.push(c.sym); })); return seen.join("–"); };
  const hear = (v) => (prefs.solo ? prefs.solo === v : !prefs[v + "m"]);
  const hmemo = {};
  const harmProg = (h) => { if (!h || !h.text) return null; return hmemo[h.text] || (hmemo[h.text] = Ch.build("type", h.text, {})); };
  const hvoice = () => (cur && cur.harm && cur.harm.notes ? cur.harm : null);
  /* The second voice for the melody on screen, from the Harmony card's settings. */
  function makeHarm(m, keep) {
    const kind = prefs.hkind;
    if (!m || kind === "off") return null;
    const sc = scOf(m), prog = progOf(m), pb = m.prog && prog ? Ch.timeline(prog) : null;
    const seed = keep && m.harm && m.harm.seed ? m.harm.seed : Math.floor(Math.random() * 2147483646) + 1;
    const base = { kind: kind, pos: prefs.hpos, species: prefs.hsp, seed: seed, relaxed: [] };
    if (kind === "3rds" || kind === "6ths") { base.notes = Hm.parallel({ notes: m.notes, pc: m.pc, semis: sc.semis, kind: kind, pos: prefs.hpos, tl: pb }).notes; return base; }
    if (kind === "cp") { const r = Hm.counterpoint({ notes: m.notes, beats: m.beats, pc: m.pc, semis: sc.semis, species: prefs.hsp, pos: prefs.hpos, seed: seed }); base.notes = r.notes; base.relaxed = r.relaxed; return base.notes.length ? base : null; }
    const root = rootOf(m), r = Hm.harmonize({ notes: m.notes, beats: m.beats, pc: m.pc, semis: sc.semis, step: +prefs.hstep, spellRoot: (i, se) => spell(root, i, se) });
    base.text = r.text; base.romans = r.romans; base.step = +prefs.hstep; return base;
  }
  function refreshHarm(keep) {
    if (!cur) return;
    cur.harm = makeHarm(cur, keep); persistCur();
    renderPlayer(); renderHarm(); renderNeck(); renderAna();
    if (Play.playing()) Play.start();
  }
  function barlineCharts() {                               // read live from Barline, Originals first
    const charts = lsGet("barline:charts:v1") || {}, folders = lsGet("barline:folders:v1"), ids = {};
    (Array.isArray(folders) ? folders : []).forEach((f) => { if (f && /^(my )?originals?$/i.test(String(f.name || "").trim())) ids[f.id] = 1; });
    return Object.keys(charts).map((k) => charts[k]).filter((c) => c && c.id && Array.isArray(c.sections))
      .map((c) => ({ c: c, orig: !!ids[c.folderId] })).sort((a, b) => (b.orig - a.orig) || ((b.c.updatedAt || 0) - (a.c.updatedAt || 0)));
  }
  function chordText() {                                   // what the Chords card is set to, as symbols
    if (prefs.src === "barline") {
      const charts = lsGet("barline:charts:v1") || {}, c = prefs.bl && charts[prefs.bl.id];
      return c && Array.isArray(c.sections) ? Ch.barlineText(c, prefs.bl.sec) : "";
    }
    return prefs.src === "roman" ? prefs.romanText : prefs.typeText;
  }
  function buildInput() {
    const src = prefs.src === "roman" ? "roman" : "type";
    let pc = prefs.key === "r" ? null : +prefs.key, sc = prefs.mode === "r" || !SCALE_BY[prefs.mode] ? SCALE_BY.ionian : SCALE_BY[prefs.mode];
    const text = chordText(), out = Ch.build(src, text, { pc: pc || 0, spellRoot: (st, se) => spell(scaleRoot(pc || 0, sc), st, se) });
    if (src === "roman" && pc === null && text.trim()) out.errors.unshift("Pick a key");
    if (out.bars.length > 32) out.errors.push("32 bars at most");
    return out;
  }
  function suggestFor(w, first, last, pc, bonus) {
    const list = Ch.suggest(w, first, last, bonus).filter((x) => pc == null || x.pc === pc);
    return list[0];
  }
  /* The key and scale a new melody gets: what was chosen, else what the chords (or the notes) suggest. */
  function resolveKM(w, first, last, bonus) {
    const sug = w ? suggestFor(w, first, last, prefs.key === "r" ? null : +prefs.key, bonus) : null;
    const pc = prefs.key === "r" ? (sug ? sug.pc : Math.floor(Math.random() * 12)) : +prefs.key;
    let sc = prefs.mode === "r" ? null : SCALE_BY[prefs.mode];
    if (!sc) { const s2 = w ? suggestFor(w, first, last, pc, bonus) : null; sc = s2 ? SCALE_BY[s2.id] : SCALES[Math.floor(Math.random() * SCALES.length)]; }
    return { pc: pc, sc: sc };
  }
  const progWeights = (prog) => { const tl = Ch.timeline(prog); return [Ch.chordWeights(prog), tl[0].chord.root, tl[tl.length - 1].chord.root, Ch.cadenceBonus(prog)]; };

  /* Random: re-roll the settings (not tempo, sounds, toggles or display), then make and play a melody like New. */
  const PROGS = [
    { m: "ionian", t: "| I | V | vi | IV |" }, { m: "ionian", t: "| I | vi | IV | V |" }, { m: "ionian", t: "| ii | V | I | I |" }, { m: "ionian", t: "| I | IV | V | IV |" },
    { m: "ionian", t: "| vi | IV | I | V |" }, { m: "ionian", t: "| I | vi | ii | V |" }, { m: "mixolydian", t: "| I7 | I7 | I7 | I7 | IV7 | IV7 | I7 | I7 | V7 | IV7 | I7 | V7 |" },
    { m: "aeolian", t: "| i | bVII | bVI | bVII |" }, { m: "aeolian", t: "| i | iv | v | i |" }, { m: "aeolian", t: "| i | bVI | bIII | bVII |" }, { m: "aeolian", t: "| ii° | V | i | i |" },
    { m: "dorian", t: "| i | IV | i | IV |" }, { m: "mixolydian", t: "| I | bVII | IV | I |" }];
  const rnd = (list) => list[Math.floor(Math.random() * list.length)];
  function randomize() {
    prefs.key = String(Math.floor(Math.random() * 12));
    prefs.rhythm = rnd(RHYTHMS)[0]; prefs.motion = rnd(MOTIONS)[0]; prefs.range = rnd(RANGES)[0];
    if (prefs.kind === "chords") { const pr = rnd(PROGS); prefs.mode = pr.m; prefs.src = "roman"; prefs.romanText = pr.t; ui.err = ""; }
    else { prefs.mode = rnd(SCALES).id; prefs.len = rnd(LENS); }
    prefs.tsel = "0";
    if (prefs.hkind !== "off") { prefs.hkind = rnd(["3rds", "6ths", "cp", "chords"]); prefs.hpos = rnd(["above", "below"]); prefs.hsp = 1 + Math.floor(Math.random() * 5); }
    prefs = cleanPrefs(prefs); savePrefs();
    renderSettings(); renderChords(); renderHarm();
    if (prefs.kind === "chords") updateChordView(false);
    const m = makeMelody(); if (m) setCur(m);
  }
  /* The scale's characteristic tones, and which of them Target is aiming at (the chips: one, or all). */
  const charOf = (sc) => (sc ? MelodyGen.charTones(sc.id, sc.semis) : []);
  const tgLabel = (sc, rel) => { const i = sc.semis.indexOf(rel); return i >= 0 ? degLabel(sc.steps[i], rel) : CHROM[rel]; };
  const tgPick = (sc) => { const all = charOf(sc); return prefs.tsel === "all" ? all : all[+prefs.tsel] !== undefined ? [all[+prefs.tsel]] : all.slice(0, 1); };
  const isTarget = (m, n) => !!(m && m.target && m.target.indexOf((((n.m - m.pc) % 12) + 12) % 12) >= 0);
  function makeMelody() {
    const seed = (Math.floor(Math.random() * 2147483646) + 1), over = prefs.kind === "chords";
    let pc, sc, g, prog = null, tg = [];
    if (over) {
      prog = ui.prog;
      if (!prog || !prog.bars.length || prog.errors.length) { ui.err = prog && prog.errors.length ? prog.errors[0] : "Add chords"; renderChords(); return null; }
      ui.err = "";
      const [w, f, l, bo] = progWeights(prog), km = resolveKM(w, f, l, bo); pc = km.pc; sc = km.sc;
      tg = prefs.target ? tgPick(sc) : [];
      g = MelodyGen.generateOver({ pc: pc, semis: sc.semis, tl: Ch.timeline(prog), rep: prefs.rep, rhythm: prefs.rhythm, motion: prefs.motion, range: +prefs.range, endRoot: prefs.endRoot, seed: seed, target: tg });
    } else {
      pc = prefs.key === "r" ? Math.floor(Math.random() * 12) : +prefs.key;
      sc = prefs.mode === "r" ? SCALES[Math.floor(Math.random() * SCALES.length)] : SCALE_BY[prefs.mode];
      tg = prefs.target ? tgPick(sc) : [];
      g = MelodyGen.generate({ pc: pc, semis: sc.semis, len: prefs.len, rhythm: prefs.rhythm, motion: prefs.motion, range: +prefs.range, startChord: prefs.startChord, endRoot: prefs.endRoot, seed: seed, target: tg });
    }
    const mel = { id: "m" + Date.now().toString(36) + seed.toString(36), pc: pc, scale: sc.id, name: keyName(pc, sc) + " " + sc.name + (tg.length ? " · " + tg.map((r) => tgLabel(sc, r)).join("/") : "") + " · " + (over ? (prog.bars.length * prefs.rep) + " bars" : prefs.len),
      len: g.notes.length, rhythm: prefs.rhythm, motion: prefs.motion, range: prefs.range, tempo: prefs.tempo, seed: seed, src: "gen",
      notes: g.notes, beats: g.beats, oct: 0, done: {}, at: Date.now() };
    if (over) { mel.prog = { text: prog.text }; mel.over = overText(prog); }
    if (tg.length) mel.target = tg;
    return mel;
  }

  /* ---------- sound ---------- */
  const compInst = () => (prefs.sound === "piano" ? "guitar" : "piano");
  const Snd = (function () {
    let ctx = null, master, noteBus, clickBus, droneBus, drone = null, beat = null, fresh = false, born = 0;
    const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
    /* iPhones can leave an audio context stuck: "interrupted" or "suspended" after the screen locks,
       another app plays or a call comes in, or "running" with its clock frozen. resume() doesn't
       always bring it back, and a restart of the app did. So whenever a tap needs sound and the
       context isn't plainly running, it is closed and a fresh one made inside that tap. */
    function stuck() {
      if (fresh) return true;
      if (performance.now() - born < 2000) return false;      // a new one may still be starting up
      if (ctx.state !== "running") return true;
      if (beat) {
        const wall = (performance.now() - beat.w) / 1000, clock = ctx.currentTime - beat.t;
        if (wall > 1.5 && clock < 0.05) return true;           // says running, clock hasn't moved
      }
      return false;
    }
    function drop() {
      if (Play.playing()) Play.stop();
      const old = ctx;
      ctx = null; drone = null; beat = null; fresh = false;
      if (old.state !== "closed") { try { const p = old.close(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
    }
    function build(AC) {
      try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) {}   // plays through an iPhone's silent switch
      ctx = new AC(); born = performance.now();
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
      master = ctx.createGain(); master.gain.value = 0.9; master.connect(comp); comp.connect(ctx.destination);
      noteBus = ctx.createGain(); noteBus.connect(master);
      clickBus = ctx.createGain(); clickBus.gain.value = 0.5; clickBus.connect(master);
      droneBus = ctx.createGain(); droneBus.gain.value = 0.15; droneBus.connect(master);
      try { const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate); s.connect(ctx.destination); s.start(0); } catch (e) {}
      if (ctx.state !== "running") { try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
    }
    // check: a tap that needs sound (Play, New, a chip, an example) — the only time a stuck context is replaced.
    // Notes, clicks and the drone call it with check false, so nothing is torn down mid-phrase.
    function ensure(check) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (ctx && check !== false && stuck()) drop();
      if (!ctx) build(AC);
      else if (ctx.state !== "running") { try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
      if (check !== false) beat = { w: performance.now(), t: ctx.currentTime };
      load(prefs.sound); load(prefs.hsound); load(compInst());
      return ctx;
    }
    // Back from the lock screen or another app: if sound was cut off, start fresh on the next tap.
    document.addEventListener("visibilitychange", () => { if (!document.hidden && ctx && ctx.state !== "running") fresh = true; });
    // The sample packs are recorded far quieter than the synth (about 14 dB, measured), so they get
    // their own boost before the note bus; without it a melody went near-silent once a pack loaded.
    const SMP_GAIN = { guitar: 5, piano: 7 };
    function smpIn(inst) {
      const map = noteBus.smp || (noteBus.smp = {});
      if (!map[inst]) { const g = ctx.createGain(); g.gain.value = SMP_GAIN[inst] || 5; g.connect(noteBus); map[inst] = g; }
      return map[inst];
    }
    // Per context: PASamples.load is a no-op once a pack is in for this context (ready() is global, so not used here).
    function load(name) { if (ctx && name !== "synth" && window.PASamples) { try { PASamples.load(ctx, name).catch(() => {}); } catch (e) {} } }
    function synth(midi, at, dur, vel, keys) {
      const f = hz(midi), out = ctx.createGain(), end = at + (keys ? Math.max(dur, 0.9) + 0.6 : Math.min(dur + 0.2, 2.2) + 0.2);
      out.connect(noteBus);
      const osc = (type, freq, gain, to) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = freq; g.gain.value = gain; o.connect(g); g.connect(to || out); o.start(at); o.stop(end); };
      if (keys) {
        out.gain.setValueAtTime(0.0001, at); out.gain.linearRampToValueAtTime(vel * 0.8, at + 0.006); out.gain.exponentialRampToValueAtTime(vel * 0.25, at + 0.35); out.gain.exponentialRampToValueAtTime(0.0006, end - 0.05);
        osc("sine", f, 1); osc("sine", f * 2, 0.32); osc("sine", f * 3, 0.12); osc("triangle", f * 4, 0.04);
      } else {
        const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = 2; lp.frequency.setValueAtTime(Math.min(f * 9, 9000), at);
        lp.frequency.exponentialRampToValueAtTime(Math.max(f * 1.3, 200), at + 0.35); lp.connect(out);
        out.gain.setValueAtTime(0.0001, at); out.gain.linearRampToValueAtTime(vel * 0.6, at + 0.004); out.gain.exponentialRampToValueAtTime(0.0006, end - 0.05);
        osc("sawtooth", f, 0.7, lp); osc("square", f * 1.003, 0.2, lp);
      }
      setTimeout(() => { try { out.disconnect(); } catch (e) {} }, (end - ctx.currentTime + 0.5) * 1000);
    }
    /* One note at ctx time `at`. A sample pack when it is loaded, else the synth (guitar plucks, piano rings). */
    function note(midi, at, dur, vel, inst) {
      if (!ensure(false)) return;
      at = Math.max(at, ctx.currentTime);
      if (inst !== "synth" && window.PASamples) { try { if (PASamples.play(ctx, smpIn(inst), inst, midi, at, dur, vel)) return; } catch (e) {} }
      synth(midi, at, dur, vel, inst === "piano");
    }
    /* A quiet block chord: the bass, then the chord tones close above it, a hair apart. */
    function chord(ch, at, dur, inst0) {
      const v = Ch.voicing(ch), inst = inst0 || compInst();
      note(v.bass, at, dur, 0.34, inst);
      v.notes.forEach((m, i) => note(m, at + 0.012 * (i + 1), dur, 0.26, inst));
    }
    function click(at, accent) {
      if (!ensure(false)) return;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "square"; o.frequency.value = accent ? 1500 : 1000;
      g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(accent ? 0.5 : 0.32, at + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
      o.connect(g); g.connect(clickBus); o.start(at); o.stop(at + 0.07);
    }
    function startDrone(pc) {
      if (!ensure(false) || drone) return;
      const t = ctx.currentTime, b = 36 + pc;
      const env = ctx.createGain(); env.gain.setValueAtTime(0.0001, t); env.gain.linearRampToValueAtTime(1, t + 0.8);
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 520; lp.Q.value = 0.4; lp.connect(env); env.connect(droneBus);
      const oscs = [];
      [[b, 0.5], [b + 12, 0.36], [b + 19, 0.1]].forEach((p) => [-6, 6].forEach((c) => {
        const o = ctx.createOscillator(), g = ctx.createGain(); o.type = "sawtooth"; o.frequency.value = hz(p[0]); o.detune.value = c; g.gain.value = p[1] * 0.45; o.connect(g); g.connect(lp); o.start(t); oscs.push(o);
      }));
      const so = ctx.createOscillator(), sg = ctx.createGain(); so.type = "sine"; so.frequency.value = hz(b); sg.gain.value = 0.5; so.connect(sg); sg.connect(env); so.start(t); oscs.push(so);
      drone = { env: env, lp: lp, oscs: oscs };
    }
    function stopDrone() {
      if (!drone) return;
      const d = drone; drone = null;
      try { const t = ctx.currentTime; d.env.gain.cancelScheduledValues(t); d.env.gain.setValueAtTime(Math.max(d.env.gain.value, 0.0001), t); d.env.gain.linearRampToValueAtTime(0.0001, t + 0.25); d.oscs.forEach((o) => { try { o.stop(t + 0.3); } catch (e) {} }); } catch (e) {}
      setTimeout(() => { try { d.env.disconnect(); d.lp.disconnect(); } catch (e) {} }, 600);
    }
    function stopNotes() {                                   // everything already scheduled goes quiet
      if (!ctx) return;
      const old = [noteBus, clickBus], t = ctx.currentTime;
      old.forEach((b) => { try { b.gain.cancelScheduledValues(t); b.gain.setTargetAtTime(0, t, 0.01); } catch (e) {} });
      setTimeout(() => old.forEach((b) => { try { b.disconnect(); } catch (e) {} }), 300);
      noteBus = ctx.createGain(); noteBus.connect(master);
      clickBus = ctx.createGain(); clickBus.gain.value = 0.5; clickBus.connect(master);
    }
    return { ensure: ensure, load: load, note: note, chord: chord, click: click, startDrone: startDrone, stopDrone: stopDrone, stopNotes: stopNotes, now: () => (ctx ? ctx.currentTime : 0) };
  })();

  /* ---------- playback: count-in, the melody, then (looping) a silent bar of the same length to echo it ---------- */
  const Play = (function () {
    let st = null, timer = 0, runId = 0, lastIdx = -1, lastH = -1, lastPhase = "", lastBar = -1;
    const playing = () => !!st;
    const logText = () => cur.name + " notes · " + prefs.tempo + " bpm";
    function comp(prog, start, beats, spb, inst) {         // the progression, round and round, under `beats` beats
      const tl = Ch.timeline(prog);
      for (let base = 0; base < beats - 1e-6; base += prog.beats) tl.forEach((e) => { if (base + e.start < beats - 1e-6) Snd.chord(e.chord, start + (base + e.start) * spb, Math.min(e.end - e.start, beats - base - e.start) * spb * 0.97, inst); });
    }
    function addCycle(start) {
      const mel = cur, len = mel.beats * st.spb;
      const h = mel.harm, hp = h && h.kind === "chords" ? harmProg(h) : null;
      if (hear("m")) mel.notes.forEach((n) => Snd.note(n.m, start + n.t * st.spb, Math.max(0.08, n.d * st.spb * 0.96), 0.85, prefs.sound));
      if (h && h.notes && hear("h")) h.notes.forEach((n) => Snd.note(n.m, start + n.t * st.spb, Math.max(0.08, n.d * st.spb * 0.96), 0.8, prefs.hsound));
      if (hp && hear("h")) comp(hp, start, mel.beats, st.spb, prefs.hsound);
      const prog = prefs.comp && !hp ? progOf(mel) : null;
      if (prog) comp(prog, start, prefs.loop ? 2 * mel.beats : mel.beats, st.spb);
      st.cycles.push({ start: start, end: start + len, echoEnd: start + 2 * len, mel: mel, nb: prog ? prog.bars.length : 0 });
      if (st.cycles.length > 3) st.cycles.shift();
    }
    function start(slow) {
      if (!cur) return;
      stop(true); stopEx(true);
      if (!Snd.ensure()) return;
      const spb = 60 / (prefs.tempo * (slow ? 0.6 : 1)), t0 = Snd.now() + 0.12;
      st = { id: ++runId, spb: spb, cycles: [], count: null, slow: !!slow };
      let at = t0;
      if (prefs.countIn) { for (let k = 0; k < 4; k++) Snd.click(t0 + k * spb, k === 0); st.count = [t0, t0 + 4 * spb]; at = t0 + 4 * spb; }
      if (prefs.drone) Snd.startDrone(cur.pc);
      addCycle(at);
      if (window.MusicLog) MusicLog.playing("melody", true, { text: logText() });
      lastIdx = -1; lastH = -1; lastPhase = "";
      clearInterval(timer); timer = setInterval(tick, 30);
      ui.played = true; syncButtons(); tick();
    }
    function tick() {
      if (!st) return;
      const now = Snd.now(), last = st.cycles[st.cycles.length - 1];
      if (prefs.loop && !last.queued && now > last.echoEnd - 1) { last.queued = true; addCycle(last.echoEnd); }
      const c = st.cycles.filter((x) => now >= x.start && now < (prefs.loop ? x.echoEnd : x.end))[0];
      let phase = "", idx = -1, hidx = -1;
      if (st.count && now < st.count[1]) phase = "Count";
      else if (c) {
        const beat = (now - c.start) / st.spb;
        if (beat < c.mel.beats) { phase = "Listen"; for (let k = 0; k < c.mel.notes.length; k++) if (c.mel.notes[k].t <= beat + 1e-6) idx = k; if (idx >= 0 && beat >= c.mel.notes[idx].t + slotOf(c.mel, idx)) idx = -1;
          const hn = c.mel.harm && c.mel.harm.notes; if (hn) for (let k = 0; k < hn.length; k++) if (hn[k].t <= beat + 1e-6 && beat < hn[k].t + hn[k].d) hidx = k; }
        else phase = "Echo";
      }
      if (!c && now >= last.end && !(prefs.loop && now < last.echoEnd)) { finish(); return; }
      let bar = -1;
      if (c && c.nb && !(st.count && now < st.count[1])) bar = Math.floor((now - c.start) / st.spb / 4) % c.nb;
      if (bar !== lastBar) { lastBar = bar; markBar(bar); }
      if (idx !== lastIdx || hidx !== lastH) { lastIdx = idx; lastH = hidx; mark(idx, hidx); }
      if (phase !== lastPhase) { lastPhase = phase; setPhase(phase); }
    }
    function finish() {
      if (!st) return;
      st = null; clearInterval(timer); Snd.stopDrone();
      if (window.MusicLog) MusicLog.playing("melody", false);
      mark(-1, -1); markBar(-1); lastBar = -1; setPhase(""); syncButtons();
    }
    function stop(quiet) {
      if (!st) return;
      Snd.stopNotes();
      finish();
    }
    function loopChanged() {
      if (!st || prefs.loop) return;
      const last = st.cycles[st.cycles.length - 1];
      if (last.start > Snd.now() && st.cycles.length > 1) { Snd.stopNotes(); st.cycles.pop(); }
    }
    return { start: start, stop: stop, playing: playing, loopChanged: loopChanged, tick: tick, comp: comp };
  })();


  /* ---------- harmony: a second voice, or chords for the melody ---------- */
  const HKINDS = [["off", "Off"], ["3rds", "3rds"], ["6ths", "6ths"], ["cp", "Counterpoint"], ["chords", "Chords"]];
  const SPECIES = [["1", "1st"], ["2", "2nd"], ["3", "3rd"], ["4", "4th"], ["5", "5th"]];
  const SPECIES_TEXT = ["1st species: one note against each melody note, all consonant.", "2nd species: two notes against one, dissonance only as a passing note on the weak half.", "3rd species: four notes against one, mostly stepwise.", "4th species: syncopated, ties across the beat and suspensions that resolve down by step.", "5th species: florid, a mix of all of them."];
  const CLASS = { perfect: "perfect consonance", imperfect: "imperfect consonance", dissonant: "dissonance" };
  function renderHarm() {
    const el = $("harm-card"), k = prefs.hkind, h = cur && cur.harm;
    let html = '<button type="button" class="hd" data-a="harm" aria-expanded="' + ui.hopen + '"><span class="t">Harmony</span><span class="n">' + (k === "off" ? "" : esc(HKINDS.filter((x) => x[0] === k)[0][1])) + "</span>" + ICON.chev + "</button>";
    if (ui.hopen) {
      html += seg(HKINDS, "hkind", k, "Harmony type");
      if (k === "3rds" || k === "6ths" || k === "cp") html += seg([["above", "Above"], ["below", "Below"]], "hpos", prefs.hpos, "Harmony position");
      if (k === "cp") html += seg(SPECIES, "hsp", prefs.hsp, "Species") + '<div class="hnote" id="h-sp">' + SPECIES_TEXT[prefs.hsp - 1] + (cur && prefs.hsp > 1 && cur.notes.some((n, j) => (j < cur.notes.length - 1 ? cur.notes[j + 1].t : cur.beats) - n.t < (prefs.hsp > 2 ? 2 : 1)) ? " Melody notes that are too short to split stay note against note." : "") + "</div>";
      if (k === "chords") html += seg([["4", "Per bar"], ["2", "Half bar"]], "hstep", prefs.hstep, "Chord length");
      if (k !== "off" && !cur) html += '<div class="hnote">Make or enter a melody first.</div>';
      if (cur && h && k === "chords" && h.text) {
        const hp = harmProg(h);
        html += '<div class="cbars" id="h-chords">' + (hp ? hp.bars.map((b) => '<div class="cbar" data-b="">' + b.map((c) => '<span class="cc">' + esc(c.sym) + "</span>").join("") + "</div>").join("") : "") + "</div>" +
          '<div class="hnote" id="h-rom">' + esc(h.romans.join("  ")) + '</div><div class="ctl"><button type="button" class="btn" data-a="usech">Use these chords</button></div>';
      }
      if (cur && h && h.relaxed && h.relaxed.length) html += '<div class="hnote warn" id="h-relax">Bent to fit this melody: ' + esc(h.relaxed.join(", ")) + ".</div>";
      if (cur && k === "cp") html += '<div class="ctl"><button type="button" class="btn quiet" data-a="hagain">Another line</button></div>';
      if (k !== "off") {
        html += fld("Voice", seg(SOUNDS, "hsound", prefs.hsound, "Harmony sound")) +
          '<div class="chips" role="group" aria-label="Hear"><button type="button" class="chip" data-mix="mm" aria-pressed="' + prefs.mm + '">Mute M</button><button type="button" class="chip" data-mix="hm" aria-pressed="' + prefs.hm + '">Mute H</button>' +
          '<button type="button" class="chip" data-mix="sm" aria-pressed="' + (prefs.solo === "m") + '">Solo M</button><button type="button" class="chip" data-mix="sh" aria-pressed="' + (prefs.solo === "h") + '">Solo H</button></div>';
      }
    }
    el.innerHTML = html;
  }
  function useChords() {
    if (!cur || !cur.harm || cur.harm.kind !== "chords") return;
    const text = cur.harm.text, prog = Ch.build("type", text, {});
    if (!prog.bars.length || prog.errors.length) return;
    cur.prog = { text: text }; cur.over = overText(prog); cur.beats = Math.max(cur.beats, prog.beats); cur.harm = null; prefs.hkind = "off";
    prefs.kind = "chords"; prefs.src = "type"; prefs.typeText = text; savePrefs(); persistCur();
    renderSettings(); renderChords(); updateChordView(false); renderPlayer(); renderHarm(); renderNeck(); renderAna();
    if (Play.playing()) Play.start();
  }


  /* ---------- learn: short topics with examples that play in the current key ---------- */
  const LEARN_KINDS = ["Course", "Lesson", "Concept"];
  let exTimer = 0;
  const learnPc = () => (cur ? cur.pc : prefs.key === "r" ? 0 : +prefs.key);
  const learnBase = () => { const pc = learnPc(); return 60 + (pc > 6 ? pc - 12 : pc); };
  function stopEx(quiet) {
    clearTimeout(exTimer);
    if (!ui.exOn) return;
    ui.exOn = ""; ui.exCap = "";
    if (window.MusicLog) MusicLog.playing("melody", false);
    if (!quiet) { Snd.stopNotes(); renderLearn(); }
  }
  function playExample(ti, ei) {
    const T = MelodyLearn.TOPICS[ti], E = T && T.ex[ei], id = ti + ":" + ei;
    if (!E) return;
    if (ui.exOn === id) { stopEx(); return; }
    Play.stop(); stopEx(true); Snd.stopNotes();
    if (!Snd.ensure()) return;
    const spec = E.make(learnBase(), Hm), spb = 60 / Math.min(prefs.tempo, 100), t0 = Snd.now() + 0.12;
    spec.c.forEach((n) => Snd.note(n.m, t0 + n.t * spb, n.d * spb * 0.97, n.v, compInst()));
    spec.m.forEach((n) => Snd.note(n.m, t0 + n.t * spb, n.d * spb * 0.97, n.v, prefs.sound));
    spec.h.forEach((n) => Snd.note(n.m, t0 + n.t * spb, n.d * spb * 0.97, n.v, prefs.hsound));
    ui.exOn = id; ui.exCap = spec.cap;
    if (window.MusicLog) MusicLog.playing("melody", true, { text: "Learn: " + T.title + " (" + E.label + ")" });
    exTimer = setTimeout(() => { ui.exOn = ""; ui.exCap = ""; if (window.MusicLog) MusicLog.playing("melody", false); renderLearn(); }, (spec.beats * spb + 0.6) * 1000);
    renderLearn();
  }
  function loadLinks(t) {
    const F = window.MusicFocus;
    if (!F || ui.links[t.id] !== undefined) return;
    ui.links[t.id] = null;
    F.ready().then(() => {
      const seen = {}, out = [];
      t.school.forEach((q) => F.search(q, "school", 14).forEach((x) => { if (LEARN_KINDS.indexOf(x.k) >= 0 && !seen[x.go + x.t]) { seen[x.go + x.t] = 1; out.push(x); } }));
      ui.links[t.id] = out.slice(0, 3);
      renderLearn();
    }, () => { ui.links[t.id] = []; renderLearn(); });
  }
  function renderLearn() {
    const el = $("learn-card"), base = learnBase(), pc = learnPc();
    let html = '<button type="button" class="hd" data-a="learn" aria-expanded="' + ui.learn + '"><span class="t">Learn</span>' + ICON.chev + "</button>";
    if (ui.learn) {
      html += '<div class="hnote">Examples play in ' + esc(KEY_LABELS[pc]) + " major.</div>";
      html += MelodyLearn.TOPICS.map((t, ti) => {
        const open = ui.lt === t.id;
        let b = '<div class="lt"><button type="button" class="lth" data-lt="' + t.id + '" aria-expanded="' + open + '"><span>' + esc(t.title) + "</span>" + ICON.chev + "</button>";
        if (open) {
          b += '<p class="ltx">' + esc(t.text) + '</p><div class="chips">' + t.ex.map((e, ei) => '<button type="button" class="chip ex" data-ex="' + ti + ":" + ei + '" aria-pressed="' + (ui.exOn === ti + ":" + ei) + '">' + (ui.exOn === ti + ":" + ei ? ICON.stop : ICON.play) + esc(e.label) + "</button>").join("") + "</div>";
          if (ui.exOn && ui.exOn.split(":")[0] === String(ti)) b += '<div class="lcap" id="l-cap">' + esc(ui.exCap) + "</div>";
          const L = ui.links[t.id];
          b += '<div class="lsc" id="l-links"><span class="lbl">In School</span>' + (L === null || L === undefined ? '<span class="hnote">Looking…</span>' : L.length ? L.map((x) => '<a class="lk" href="' + esc(/^(https?:|\/)/.test(x.go) ? x.go : "../" + x.go) + '"><span class="k">' + esc(x.k) + "</span><span>" + esc(x.t) + "</span></a>").join("") : '<span class="hnote">Nothing found yet.</span>') + "</div>";
        }
        return b + "</div>";
      }).join("");
    }
    el.innerHTML = html;
  }

  /* ---------- the page ---------- */
  const view = $("view");
  const ui = { neck: false, lib: false, tab: "saved", pos: [], sel: 0, played: false, ana: false, yours: false, prog: null, err: "", edit: false, esel: -1, ai: {}, rec: null, yerr: "", aiBusy: false, nv: "m", sf: "", hopen: true, learn: false, lt: "", exOn: "", exCap: "", links: {} };
  const ICON = {
    chev: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 8l5 5 5-5"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z"/></svg>',
    x: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15"/></svg>',
    play: '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M6 3.8v12.4L16.2 10z"/></svg>',
    stop: '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><rect x="4.5" y="4.5" width="11" height="11" rx="1.5"/></svg>',
    new: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M10 4v12M4 10h12"/></svg>',
    dice: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="14" height="14" rx="3.5"/><circle cx="7.2" cy="7.2" r=".6" fill="currentColor"/><circle cx="12.8" cy="12.8" r=".6" fill="currentColor"/><circle cx="12.8" cy="7.2" r=".6" fill="currentColor"/><circle cx="7.2" cy="12.8" r=".6" fill="currentColor"/></svg>'
  };
  const seg = (items, sel, cur2, name) => '<div class="seg" role="group" aria-label="' + name + '">' + items.map((x) => '<button type="button" class="sg" data-sel="' + sel + '" data-v="' + x[0] + '" aria-pressed="' + (String(cur2) === String(x[0])) + '">' + x[1] + "</button>").join("") + "</div>";
  const fld = (label, body) => '<div class="fld"><span class="lbl">' + label + "</span>" + body + "</div>";
  const tog = (key, label, on) => '<button type="button" class="chip" data-tog="' + key + '" aria-pressed="' + !!on + '">' + label + "</button>";

  view.innerHTML =
    '<section class="card" id="player"></section>' +
    '<section class="card" id="settings"></section>' +
    '<section class="card" id="chords-card"></section>' +
    '<section class="card" id="yours-card"></section>' +
    '<section class="card" id="harm-card"></section>' +
    '<section class="card" id="ana-card"></section>' +
    '<section class="card" id="neck-card"></section>' +
    '<section class="card" id="learn-card"></section>' +
    '<section class="card" id="lib-card"></section>';

  const ncolSeg = () => seg([["ct", "Chord tones"], ["kd", "Key degrees"]], "ncol", prefs.ncol, "Note colours");
  /* player */
  function renderPlayer() {
    const el = $("player");
    const shown = prefs.show !== "hidden";
    let chips;
    if (!cur) chips = '<span class="nempty">—</span>';
    else {
      const hv = hvoice(), lab = (v) => (prefs.show === "degrees" ? v.lab : prefs.show === "notes" ? v.inf.name : '<i class="dot"></i>');
      chips = cur.notes.map((n, k) => {
        const inf = nview(cur, n), s = slotOf(cur, k);
        const chip = '<button type="button" class="nchip ' + inf.cls + (inf.ring ? " alt" : "") + (isTarget(cur, n) ? " tg" : "") + (ui.edit && ui.esel === k ? " sel" : "") + '" data-k="' + k + '" style="--s:' + s + '" aria-label="Note ' + (k + 1) + '">' + lab(inf) + "</button>";
        if (!hv) return chip;
        const end = k < cur.notes.length - 1 ? cur.notes[k + 1].t : 1e9;
        const under = hv.notes.map((h, j) => ({ h: h, j: j })).filter((x) => x.h.t >= n.t - 1e-6 && x.h.t < end - 1e-6 && (k > 0 || x.h.t >= 0)).map((x) => {
          const hi = nview(cur, x.h);
          return '<button type="button" class="nchip h ' + hi.cls + (hi.ring ? " alt" : "") + '" data-h="' + x.j + '" aria-label="Harmony note ' + (x.j + 1) + '">' + lab(hi) + "</button>";
        }).join("");
        return '<div class="col">' + chip + '<div class="hcell">' + (under || '<span class="rest"></span>') + "</div></div>";
      }).join("");
    }
    el.innerHTML =
      '<div class="phead"><h2 class="mname' + (cur ? "" : " dim") + '" id="mname">' + esc(cur ? cur.name : currentName()) + "</h2>" +
      '<button type="button" class="star" data-a="star" aria-label="Save" aria-pressed="' + isSaved() + '"' + (cur ? "" : " disabled") + ">" + ICON.star + "</button></div>" +
      (cur && cur.over ? '<div class="over">over ' + esc(cur.over) + "</div>" : "") +
      '<div class="notes' + (shown ? " shown" : "") + '" id="notes">' + chips + "</div>" +
      (cur && cur.src === "yours" && ui.edit && ui.esel >= 0 ? '<div class="ed"><button type="button" class="chip" data-ed="-1" aria-label="Semitone down">−1</button><button type="button" class="chip" data-ed="1" aria-label="Semitone up">+1</button><button type="button" class="chip" data-ed="short">Shorter</button><button type="button" class="chip" data-ed="long">Longer</button><button type="button" class="chip" data-ed="del">Delete</button></div>' : "") +
      seg(SHOWS, "show", prefs.show, "Display") +
      '<div class="ctl"><button type="button" class="btn big" data-a="new">' + ICON.new + 'New</button>' +
      '<button type="button" class="btn big quiet" data-a="random" id="b-random">' + ICON.dice + 'Random</button></div>' +
      '<div class="ctl"><button type="button" class="btn quiet" data-a="play" id="b-play"></button>' +
      '<button type="button" class="btn quiet" data-a="stop" id="b-stop">' + ICON.stop + "Stop</button></div>" +
      '<div class="ctl2"><button type="button" class="chip" data-a="slow" id="b-slow">Slow</button>' + tog("loop", "Loop", prefs.loop) +
      (cur && cur.prog ? tog("comp", "Chords", prefs.comp) : "") +
      (cur && cur.src === "yours" ? '<button type="button" class="chip" data-a="edit" aria-pressed="' + ui.edit + '">Edit</button>' : "") +
      '<span class="sp"></span><span class="pill" id="phase" hidden></span></div>';
    syncButtons(); mark(-1);
  }
  function currentName() {
    const sc = prefs.mode === "r" ? null : SCALE_BY[prefs.mode];
    return (prefs.key === "r" || !sc ? (prefs.key === "r" ? "Random" : keyLabel(+prefs.key, sc)) : keyLabel(+prefs.key, sc)) + " " + (sc ? sc.name : "Random") + " · " + prefs.len;
  }
  function syncButtons() {
    const p = $("b-play"), s = $("b-stop"), sl = $("b-slow");
    if (!p) return;
    p.innerHTML = ICON.play + (ui.played ? "Replay" : "Play");
    p.disabled = !cur; sl.disabled = !cur; s.disabled = !Play.playing();
  }
  function setPhase(t) { const el = $("phase"); if (!el) return; el.hidden = !t; el.textContent = t; el.classList.toggle("hot", t === "Echo"); }
  function mark(idx, hidx) {
    document.querySelectorAll("#notes .nchip.on").forEach((c) => c.classList.remove("on"));
    const c = idx >= 0 && document.querySelector('#notes .nchip[data-k="' + idx + '"]');
    if (c) c.classList.add("on");
    const hc = hidx >= 0 && document.querySelector('#notes .nchip[data-h="' + hidx + '"]');
    if (hc) hc.classList.add("on");
    document.querySelectorAll(".neck .cell.on").forEach((c2) => c2.classList.remove("on"));
    const ni = ui.nv === "h" ? hidx : idx;
    if (ni >= 0) document.querySelectorAll(".neck .cell").forEach((c2) => { if ((" " + c2.dataset.ks + " ").indexOf(" " + ni + " ") >= 0) c2.classList.add("on"); });
  }

  /* settings */
  function keyLabel(pc, sc) { return sc ? rootName(scaleRoot(pc, sc)) : KEY_LABELS[pc]; }
  function keyOptions() {
    const sc = prefs.mode === "r" ? null : SCALE_BY[prefs.mode];
    return '<option value="r"' + (prefs.key === "r" ? " selected" : "") + ">Random</option>" +
      KEY_LABELS.map((_, pc) => '<option value="' + pc + '"' + (prefs.key === String(pc) ? " selected" : "") + ">" + keyLabel(pc, sc) + "</option>").join("");
  }
  function renderSettings() {
    const modeOpts = '<option value="r"' + (prefs.mode === "r" ? " selected" : "") + ">Random</option>" +
      GROUPS.map((g) => '<optgroup label="' + g[0] + '">' + g[1].map((s) => '<option value="' + s.id + '"' + (prefs.mode === s.id ? " selected" : "") + ">" + esc(s.name) + "</option>").join("") + "</optgroup>").join("");
    const ch = prefs.kind === "chords";
    $("settings").innerHTML =
      seg([["scale", "Scale"], ["chords", "Chords"]], "kind", prefs.kind, "Over") +
      fld("Key", '<select class="vsel" id="s-key" data-sel="key" aria-label="Key">' + keyOptions() + "</select>") +
      fld("Scale", '<select class="vsel" id="s-mode" data-sel="mode" aria-label="Scale">' + modeOpts + "</select>") +
      (ch ? fld("Repeat", seg([["1", "×1"], ["2", "×2"]], "rep", prefs.rep, "Repeat")) : fld("Length", seg(LENS.map((n) => [n, n]), "len", prefs.len, "Length"))) +
      fld("Rhythm", seg(RHYTHMS, "rhythm", prefs.rhythm, "Rhythm")) +
      fld("Motion", seg(MOTIONS, "motion", prefs.motion, "Motion")) +
      fld("Range", seg(RANGES, "range", prefs.range, "Range in octaves")) +
      fld("Sound", seg(SOUNDS, "sound", prefs.sound, "Sound")) +
      '<div class="fld"><label class="lbl" for="s-tempo">Tempo</label><div style="display:flex;align-items:center;gap:.5rem"><input type="range" id="s-tempo" min="40" max="200" step="1" value="' + prefs.tempo + '" aria-label="Tempo"><b class="lbl" id="s-tempo-v" style="min-width:2.25rem;text-align:right;color:var(--text);font-size:.9375rem">' + prefs.tempo + "</b></div></div>" +
      '<div class="tgl">' + (ch ? "" : tog("startChord", "Chord start", prefs.startChord)) + tog("endRoot", "End on 1", prefs.endRoot) + '<span id="s-target">' + targetHtml() + "</span>" + tog("drone", "Drone", prefs.drone) + tog("countIn", "Count-in", prefs.countIn) + "</div>" + '<div class="chips" id="s-tsel">' + tselHtml() + "</div>";
  }
  function targetHtml() {
    const sc = prefs.mode === "r" ? null : SCALE_BY[prefs.mode], all = charOf(sc);
    if (sc && !all.length) return "";
    return tog("target", "Target" + (sc && all.length === 1 ? " " + tgLabel(sc, all[0]) : ""), prefs.target);
  }
  function tselHtml() {
    const sc = prefs.mode === "r" ? null : SCALE_BY[prefs.mode], all = charOf(sc);
    if (!prefs.target || !sc || all.length < 2) return "";
    const chip = (v, t) => '<button type="button" class="chip" data-tsel="' + v + '" aria-pressed="' + (prefs.tsel === v) + '">' + t + "</button>";
    return '<span class="lbl">Aim at</span>' + all.map((r, i) => chip(String(i), tgLabel(sc, r))).join("") + chip("all", all.length === 2 ? "Both" : "All");
  }
  function renderTarget() { const a = $("s-target"), b = $("s-tsel"); if (a) a.innerHTML = targetHtml(); if (b) b.innerHTML = tselHtml(); }

  /* chords */
  const PH = { type: "| Am7 | D7 | Gmaj7 Em7 | Cmaj7 |", roman: "| ii | V | I | vi |" };
  function renderChords() {
    const el = $("chords-card");
    el.hidden = prefs.kind !== "chords";
    if (el.hidden) return;
    let body = "";
    if (prefs.src === "barline") {
      const list = barlineCharts(), sel = prefs.bl && list.filter((x) => x.c.id === prefs.bl.id)[0];
      body = list.length ? '<div class="rows scroll">' + list.map((x) => {
        const n = x.c.sections.reduce((a, sct) => a + sct.bars.length, 0);
        return '<div class="mrow"><button type="button" class="open' + (sel && sel.c.id === x.c.id ? " on" : "") + '" data-bl="' + esc(x.c.id) + '"><span class="nm">' + esc(x.c.title || "Untitled") + '</span><span class="meta">' + (x.orig ? "Originals · " : "") + (x.c.key ? esc(x.c.key) + " · " : "") + n + " bars</span></button></div>";
      }).join("") + "</div>" : '<div class="none">—</div>';
      if (sel) body += '<div class="chips"><button type="button" class="chip" data-blsec="-1" aria-pressed="' + (prefs.bl.sec === -1) + '">All</button>' +
        sel.c.sections.map((sct, i) => '<button type="button" class="chip" data-blsec="' + i + '" aria-pressed="' + (prefs.bl.sec === i) + '">' + esc(sct.name || "Section") + "</button>").join("") + "</div>";
    } else body = '<textarea class="txt" id="c-text" rows="2" spellcheck="false" autocapitalize="off" autocorrect="off" aria-label="Chords" placeholder="' + PH[prefs.src] + '">' + esc(prefs.src === "roman" ? prefs.romanText : prefs.typeText) + "</textarea>";
    el.innerHTML = seg([["type", "Type"], ["roman", "Roman"], ["barline", "Barline"]], "src", prefs.src, "Chords from") + body + '<div class="cerr" id="c-err"></div><div class="cbars" id="c-bars"></div>';
    updateChordView(false);
  }
  function updateChordView(suggest) {
    ui.prog = prefs.kind === "chords" ? buildInput() : null;
    const err = $("c-err"), bars = $("c-bars");
    if (!err || !bars) return;
    err.textContent = ui.err || (ui.prog.errors[0] || "");
    bars.innerHTML = ui.prog.bars.map((b, i) => '<div class="cbar" data-b="' + i + '">' + b.map((c) => '<span class="cc">' + esc(c.sym) + "</span>").join("") + "</div>").join("");
    if (suggest && ui.prog.bars.length && prefs.src !== "roman") applySuggestion();
  }
  function applySuggestion() {                              // key and scale from the chords, unless they were set by hand
    const [w, f, l, bo] = progWeights(ui.prog), best = Ch.suggest(w, f, l, bo)[0];
    if (!best) return;
    let changed = false;
    if (!prefs.keyTouched && prefs.key !== "r" && prefs.key !== String(best.pc)) { prefs.key = String(best.pc); changed = true; }
    if (!prefs.modeTouched && prefs.mode !== "r" && prefs.mode !== best.id) { prefs.mode = best.id; changed = true; }
    if (changed) { savePrefs(); $("s-mode").value = prefs.mode; $("s-key").innerHTML = keyOptions(); }
  }
  function markBar(i) { document.querySelectorAll("#c-bars .cbar.on").forEach((e) => e.classList.remove("on")); const e = i >= 0 && document.querySelector('#c-bars .cbar[data-b="' + i + '"]'); if (e) e.classList.add("on"); }

  /* yours: a melody typed or played in */
  const plainName = (m) => FLATS[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
  function renderYours() {
    const el = $("yours-card");
    let html = '<button type="button" class="hd" data-a="yours" aria-expanded="' + ui.yours + '"><span class="t">Yours</span>' + ICON.chev + "</button>";
    if (ui.yours) {
      html += seg([["type", "Type"], ["record", "Record"]], "ytab", prefs.ytab, "Enter by");
      if (prefs.ytab === "type") html += '<textarea class="txt" id="y-text" rows="2" spellcheck="false" autocapitalize="off" autocorrect="off" aria-label="Notes" placeholder="E4 q, G4 e, A4 e, B4 h, r q">' + esc(prefs.ytext) + '</textarea><div class="cerr" id="y-err">' + esc(ui.yerr) + '</div><div class="ctl"><button type="button" class="btn" data-a="yuse">Use</button></div>';
      else html += seg([["8", "8ths"], ["16", "16ths"]], "yq", prefs.yq, "Grid") + '<div class="ctl"><button type="button" class="btn' + (ui.rec ? " rec" : "") + '" data-a="rec">' + (ui.rec ? ICON.stop + "Stop" : "Record") + '</button></div><div class="live" id="y-live">' + (ui.rec ? ui.rec.events.map((e) => plainName(e.m)).join(" ") : "") + '</div><div class="cerr" id="y-err">' + esc(ui.yerr) + "</div>";
    }
    el.innerHTML = html;
  }
  const melWeights = (notes) => { const w = new Array(12).fill(0); notes.forEach((n) => { w[((n.m % 12) + 12) % 12] += n.d; }); return [w, notes[0].m % 12, notes[notes.length - 1].m % 12]; };
  function reindex(m) { const sc = scOf(m); m.notes.forEach((n) => { n.i = sc.semis.indexOf((((n.m - m.pc) % 12) + 12) % 12); }); }
  function enter(notes, beats) {
    const prog = prefs.kind === "chords" && ui.prog && ui.prog.bars.length && !ui.prog.errors.length ? ui.prog : null;
    const wf = prog ? progWeights(prog) : melWeights(notes), km = resolveKM(wf[0], wf[1], wf[2], wf[3]);
    const m = { id: "m" + Date.now().toString(36), pc: km.pc, scale: km.sc.id, name: keyName(km.pc, km.sc) + " " + km.sc.name + " · yours", len: notes.length, rhythm: "", motion: "", range: "", tempo: prefs.tempo,
      src: "yours", notes: notes, beats: Math.max(beats, prog ? prog.beats : 4), oct: 0, done: {}, at: Date.now() };
    if (prog) { m.prog = { text: prog.text }; m.over = overText(prog); }
    reindex(m);
    ui.edit = false; ui.ana = true;
    setCur(m, { play: false });
  }
  function useTyped() {
    const r = Ch.parseNotes(prefs.ytext);
    ui.yerr = r.errors[0] || (r.notes.length ? "" : "No notes");
    if (ui.yerr) { renderYours(); return; }
    renderYours(); enter(r.notes, r.beats);
  }
  async function recStart() {
    if (ui.rec) return;
    ui.yerr = "";
    if (!window.PAListen) { ui.yerr = "No microphone here"; renderYours(); return; }
    if (!Snd.ensure()) { ui.yerr = "No audio here"; renderYours(); return; }
    Play.stop();
    const r = ui.rec = { events: [], sess: null, timer: 0, perfZero: 0, spb: 60 / prefs.tempo };
    renderYours();
    let sess;
    try { sess = await PAListen.mic({ onNote: (m, info) => { if (!r.perfZero) return; const beat = ((info && info.at ? info.at : performance.now()) - r.perfZero) / (r.spb * 1000); if (beat < -0.3) return; r.events.push({ b: beat, m: m }); const l = $("y-live"); if (l) l.textContent = r.events.map((e) => plainName(e.m)).join(" "); }, onLevel: function () {}, minMidi: 40, maxMidi: 88 }); }
    catch (e) { ui.rec = null; ui.yerr = (e && e.message) || "Microphone not available"; renderYours(); return; }
    if (ui.rec !== r) { try { sess.stop(); } catch (e) {} return; }
    r.sess = sess;
    const spb = r.spb, t0 = Snd.now() + 0.15, z = t0 + 4 * spb, prog = prefs.kind === "chords" && ui.prog && ui.prog.bars.length && !ui.prog.errors.length ? ui.prog : null;
    for (let k = 0; k < 4; k++) Snd.click(t0 + k * spb, k === 0);
    r.perfZero = performance.now() + (z - Snd.now()) * 1000;
    if (prog) {
      if (prefs.comp) Play.comp(prog, z, prog.beats * prefs.rep, spb);
      r.timer = setTimeout(recStop, (z - Snd.now() + prog.beats * prefs.rep * spb) * 1000 + 200);
    }
  }
  function recStop() {
    const r = ui.rec;
    if (!r) return;
    clearTimeout(r.timer); ui.rec = null;
    try { if (r.sess) r.sess.stop(); } catch (e) {}
    Snd.stopNotes();
    if (!r.events.length) { ui.yerr = "Nothing heard"; renderYours(); return; }
    const q = Ch.quantize(r.events, prefs.yq === "16" ? 0.25 : 0.5);
    renderYours(); enter(q.notes, q.beats);
  }
  function editNote(op) {
    if (!cur || cur.src !== "yours" || ui.esel < 0) return;
    const k = ui.esel, n = cur.notes[k], g = prefs.yq === "16" ? 0.25 : 0.5, slot = slotOf(cur, k);
    if (op === "-1" || op === "1") n.m += +op;
    else if (op === "short" || op === "long") {
      const ns = op === "long" ? slot + g : Math.max(g, slot - g), delta = ns - slot;
      n.d = n.d >= slot - 1e-6 ? ns : Math.min(n.d, ns);
      for (let j = k + 1; j < cur.notes.length; j++) cur.notes[j].t += delta;
    } else if (op === "del") {
      cur.notes.splice(k, 1);
      for (let j = k; j < cur.notes.length; j++) cur.notes[j].t -= slot;
      ui.esel = -1;
      if (!cur.notes.length) { cur = null; lsSet(K.cur, null); ui.edit = false; renderPlayer(); renderNeck(); renderAna(); return; }
    }
    const end = cur.notes.reduce((a, x) => Math.max(a, x.t + x.d), 0), pb = progOf(cur);
    cur.beats = Math.max(4, Math.ceil(end / 4 - 1e-9) * 4, pb ? pb.beats : 0); cur.len = cur.notes.length;
    reindex(cur); if (cur.harm) cur.harm = makeHarm(cur, true); persistCur(); renderPlayer(); renderHarm(); renderNeck(); renderAna();
  }

  /* breakdown */
  const ROLE = { ct: "chord tone", tension: "tension", nct: "non-chord tone", scale: "in key", out: "outside key" };
  function analysis() {
    const sc = scOf(cur), degs = [];
    for (let rel = 0; rel < 12; rel++) { const i = sc.semis.indexOf(rel); degs.push(i >= 0 ? degLabel(sc.steps[i], sc.semis[i]) : CHROM[rel]); }
    return An.analyze({ notes: cur.notes, beats: cur.beats, pc: cur.pc, semis: sc.semis, prog: progOf(cur), degs: degs, nm: (x) => nameOf(cur, x) });
  }
  const barBeat = (t) => "bar " + (Math.floor(t / 4 + 1e-9) + 1) + " beat " + (Math.round(((t % 4) + 1) * 100) / 100);
  function harmAnalysis() {
    const h = cur && cur.harm;
    if (!h) return null;
    if (h.kind === "chords") {
      const hp = harmProg(h), sc = scOf(cur), degs = [];
      for (let rel = 0; rel < 12; rel++) { const i = sc.semis.indexOf(rel); degs.push(i >= 0 ? degLabel(sc.steps[i], sc.semis[i]) : CHROM[rel]); }
      const an = hp ? An.analyze({ notes: cur.notes, beats: cur.beats, pc: cur.pc, semis: sc.semis, prog: hp, degs: degs, nm: (x) => nameOf(cur, x) }) : null;
      return { chords: true, romans: h.romans, text: h.text, strongCT: an && an.summary.strongCT };
    }
    const pr = Hm.pairs(cur.notes, h.notes, h.pos);
    return { chords: false, pr: pr, kind: h.kind, species: h.species };
  }
  const motionWord = { parallel: "parallel", similar: "similar", contrary: "contrary", oblique: "oblique" };
  function harmLines(ha) {
    if (!ha) return [];
    if (ha.chords) return ["Chords for the melody: " + ha.text, "Roman numerals: " + ha.romans.join(" ") + (ha.strongCT ? "; strong-beat melody notes on chord tones: " + ha.strongCT.n + " of " + ha.strongCT.total : "")];
    const S = ha.pr.summary, c = S.classes;
    return ["Second voice (" + (ha.kind === "cp" ? "counterpoint, species " + ha.species : ha.kind) + ", " + cur.harm.pos + " the melody): " + cur.harm.notes.map((n) => nameOf(cur, n.m)).join(" "),
      ha.pr.rows.map((r) => nameOf(cur, r.m) + "/" + nameOf(cur, r.h) + " " + r.name + " " + r.cls + (r.motion ? " " + r.motion : "") + (r.flags.length ? " [" + r.flags.join(", ") + "]" : "")).join("; "),
      "Contrary motion " + S.contraryPct + "%; " + c.perfect + " perfect, " + c.imperfect + " imperfect, " + c.dissonant + " dissonant; " + S.flags + " rule flags."];
  }
  function renderHarmAna() {
    const ha = harmAnalysis();
    if (!ha) return "";
    const sl = (l, t) => '<div class="sl"><span class="lbl">' + l + "</span><span>" + esc(t) + "</span></div>";
    let html = '<div class="hh">Harmony</div>';
    if (ha.chords) return html + '<div class="summ">' + sl("Chords", ha.romans.join("  ")) + (ha.strongCT ? sl("Strong beats", ha.strongCT.n + " of " + ha.strongCT.total + " melody notes on chord tones") : "") + "</div>";
    const S = ha.pr.summary, c = S.classes, mv = S.motion;
    html += '<div class="summ" id="h-summ">' + sl("Intervals", c.perfect + " perfect · " + c.imperfect + " imperfect · " + c.dissonant + " dissonant") +
      sl("Motion", S.contraryPct + "% contrary · " + mv.parallel + " parallel · " + mv.similar + " similar · " + mv.oblique + " oblique") +
      sl("Rule flags", S.flags ? S.flags + ": " + S.flagKinds.join(", ") : "None") + "</div>";
    html += '<div class="arows" id="h-rows">' + ha.pr.rows.map((r, i) => {
      const role = r.flags.length ? "out" : r.cls === "dissonant" ? "nct" : r.cls === "perfect" ? "tension" : "ct";
      return '<div class="arow" data-role="' + role + '"><span class="an">' + (i + 1) + '</span><div class="ab"><div class="l1"><b>' + esc(r.name) + '</b><span class="dg">' + esc(nameOf(cur, r.m) + " + " + nameOf(cur, r.h)) + "</span>" + (r.motion && r.motion !== "none" ? '<span class="ov">' + motionWord[r.motion] + "</span>" : "") + '</div><div class="l2"><span class="rl">' + CLASS[r.cls] + (r.treat && r.treat !== "unprepared" ? " · " + r.treat : "") + "</span> · " + barBeat(r.t) + (r.strong ? " ●" : "") + (r.flags.length ? " · " + esc(r.flags.join(", ")) : "") + "</div></div></div>";
    }).join("") + "</div>";
    return html;
  }
  const moveText = (mv) => !mv ? "start" : mv.size === "repeat" ? "repeat" : (mv.dir === "up" ? "↑ " : "↓ ") + mv.size + " " + mv.semis;
  function aiPrompt(an) {
    const sc = scOf(cur), prog = progOf(cur);
    const lines = an.rows.map((r) => (r.k + 1) + ". " + nameOf(cur, r.m) + " (" + r.deg + " of the key" + (r.chord ? "; over " + r.chord + " it is the " + r.ivl + ", " + (r.nct || ROLE[r.role]) : "") + "), bar " + r.bar + " beat " + r.beat + ", " + (r.strong ? "strong beat" : "weak beat") + ", " + moveText(r.move));
    return "Key: " + keyName(cur.pc, sc) + " " + sc.name + ".\n" + (prog ? "Chords, one line per bar: " + prog.bars.map((b) => b.map((c) => c.sym).join(" ")).join(" | ") + "\n" : "No chords given.\n") + "Melody (" + cur.notes.length + " notes, " + cur.tempo + " bpm):\n" + lines.join("\n") + (cur.harm ? "\n" + harmLines(harmAnalysis()).join("\n") : "");
  }
  async function askClaude() {
    if (!cur || ui.aiBusy) return;
    ui.aiBusy = true; renderAna();
    const id = cur.id;
    try {
      const data = await MusicAI.call({
        system: "You are a songwriting coach for a working guitarist who writes his own songs. Be plain and concrete, no jargon without a word of explanation, no headings or bullet symbols.",
        messages: [{ role: "user", content: aiPrompt(analysis()) + "\n\nIn a short paragraph, explain in plain words what this melody does over the chords (where it feels settled, where it leans, why)." + (cur.harm ? " Also say how the second voice relates to the melody (intervals, motion, anything that breaks the usual counterpoint rules) and whether it works." : "") + " Then give 2 or 3 short things to try next, one per line starting with a dash." }],
        max_tokens: 900, effort: "low"
      });
      ui.ai[id] = (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("\n").trim() || "No answer.";
    } catch (e) { ui.ai[id] = "Couldn't ask Claude."; }
    ui.aiBusy = false; renderAna();
  }
  function renderAna() {
    const el = $("ana-card");
    let html = '<button type="button" class="hd" data-a="ana" aria-expanded="' + ui.ana + '"><span class="t">Breakdown</span>' + ICON.chev + "</button>";
    if (ui.ana && cur) {
      const an = analysis(), S = an.summary, sl = (l, t) => '<div class="sl"><span class="lbl">' + l + "</span><span>" + esc(t) + "</span></div>", mv = S.motion;
      html += '<div class="summ">' + sl("Range", S.range.text) + sl("Contour", S.contour) + sl("High point", S.high.text.replace(/^High point /, "")) +
        (S.strongCT ? sl("Strong beats", S.strongCT.n + " of " + S.strongCT.total + " on chord tones (" + S.strongCT.pct + "%)") : "") +
        sl("Motion", mv.step + " steps · " + mv.skip + " skips · " + mv.leap + " leaps" + (mv.repeat ? " · " + mv.repeat + " repeats" : "")) +
        S.motifs.map((t) => sl("Pattern", t)).join("") +
        sl("Key", S.outside.length ? "Outside: " + S.outside.slice(0, 5).map((o) => o.name + " (note " + (o.k + 1) + ")").join(", ") : "All notes in key") +
        sl("Ending", S.end.text) + S.tension.map((t) => sl("Tension", t.text)).join("") + "</div>";
      html += '<div class="arows">' + an.rows.map((r) => {
        const inf = noteInfo(cur, r);
        return '<div class="arow" data-role="' + r.role + '"><span class="an">' + (r.k + 1) + '</span><div class="ab"><div class="l1"><b>' + esc(inf.name) + '</b><span class="dg">' + esc(r.deg) + "</span>" + (r.chord ? '<span class="ov">' + esc(r.chord) + " · " + esc(r.ivl) + "</span>" : "") + '</div><div class="l2"><span class="rl">' + (isTarget(cur, r) ? "target · " : "") + esc(r.nct || ROLE[r.role]) + (r.role === "ct" && !r.inKey ? " · outside key" : "") + (r.avoid ? " · avoid" : "") + "</span> · bar " + r.bar + " beat " + r.beat + (r.strong ? " ●" : "") + " · " + esc(moveText(r.move)) + "</div></div></div>";
      }).join("") + "</div>";
      html += renderHarmAna();
      if (window.MusicAI && MusicAI.has()) html += '<div class="ctl"><button type="button" class="btn quiet" data-a="ask"' + (ui.aiBusy ? " disabled" : "") + ">" + (ui.aiBusy ? "Asking…" : "Ask Claude") + "</button></div>" + (ui.ai[cur.id] ? '<div class="aians">' + esc(ui.ai[cur.id]) + "</div>" : "");
    }
    el.innerHTML = html;
  }

  /* neck */
  const NUT = 34, FW = 42, TOP = 30, GAP = 22, FRETS = 15, W = NUT + FRETS * FW + 12, H = TOP + 5 * GAP + 36;
  function neckSVG(cells, notes) {
    const yS = (s) => TOP + (5 - s) * GAP, xF = (f) => NUT + f * FW;
    let g = "";
    for (let f = 1; f <= FRETS; f++) g += '<line class="fretl" x1="' + xF(f) + '" y1="' + yS(5) + '" x2="' + xF(f) + '" y2="' + yS(0) + '"/>';
    g += '<line class="nut" x1="' + NUT + '" y1="' + (yS(5) - 1) + '" x2="' + NUT + '" y2="' + (yS(0) + 1) + '"/>';
    [3, 5, 7, 9, 12, 15].forEach((f) => {
      const cx = xF(f) - FW / 2;
      (f === 12 ? [(yS(4) + yS(3)) / 2, (yS(2) + yS(1)) / 2] : [(yS(3) + yS(2)) / 2]).forEach((y) => { g += '<circle class="mk" cx="' + cx + '" cy="' + y + '" r="5"/>'; });
      g += '<text x="' + cx + '" y="' + (yS(0) + 22) + '">' + f + "</text>";
    });
    for (let s = 0; s < 6; s++) g += '<line class="str" x1="' + NUT + '" y1="' + yS(s) + '" x2="' + xF(FRETS) + '" y2="' + yS(s) + '" stroke-width="' + (1 + (s < 3 ? (3 - s) * 0.45 : 0)) + '"/>';
    ["E", "A", "D", "G", "B", "e"].forEach((n, s) => { g += '<text x="9" y="' + (yS(s) + 4) + '">' + n + "</text>"; });
    const by = {};
    cells.forEach((c, k) => { const key = c.s + "/" + c.fr; (by[key] = by[key] || { s: c.s, fr: c.fr, ks: [] }).ks.push(k); });
    Object.keys(by).forEach((key) => {
      const c = by[key], inf = nview(cur, notes[c.ks[0]]);
      const cx = c.fr === 0 ? NUT - 13 : xF(c.fr) - FW / 2, cy = yS(c.s), r = Math.min(17, 10 + (c.ks.length - 1) * 3.5);
      const fill = inf.cls !== "d-n" && !inf.ring;
      g += '<g class="cell ' + inf.cls + (fill ? " fill" : "") + '" data-ks="' + c.ks.join(" ") + '"><circle cx="' + cx + '" cy="' + cy + '" r="' + r + '"/><text x="' + cx + '" y="' + (cy + 4) + '"' + (inf.lab.length > 2 ? ' style="font-size:9px"' : "") + ">" + esc(inf.lab) + "</text><title>" + c.ks.map((k) => k + 1).join(", ") + "</title></g>";
    });
    return '<svg class="neck" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Fretboard">' + g + "</svg>";
  }
  const octLabel = (o) => o === 0 ? "Original" : (o > 0 ? "Oct ↑" : "Oct ↓") + (Math.abs(o) > 1 ? Math.abs(o) : "");
  const octSign = (o) => o === 0 ? "0" : (o > 0 ? "+" : "−") + Math.abs(o);
  function guitarRange() {
    const hv = hvoice(), ms = cur.notes.map((n) => n.m).concat(hv ? hv.notes.map((n) => n.m) : []), lo = Math.min.apply(null, ms), hi = Math.max.apply(null, ms);
    return { down: lo - 12 >= 40, up: hi + 12 <= 64 + MelodyGen.MAXFRET };
  }
  function renderNeck() {
    const el = $("neck-card");
    let html = '<button type="button" class="hd" data-a="neck" aria-expanded="' + ui.neck + '"><span class="t">Neck</span>' + ICON.chev + "</button>";
    if (ui.neck && cur) {
      if (ui.nv === "h" && !hvoice()) ui.nv = "m";
      const vn = ui.nv === "h" ? hvoice().notes : cur.notes;
      ui.pos = MelodyGen.positions(vn.map((n) => n.m));
      if (ui.sel >= ui.pos.length) ui.sel = 0;
      const p = ui.pos[ui.sel], gr = guitarRange();
      const visited = { 0: 1 }; visited[cur.oct] = 1; Object.keys(cur.done).forEach((k) => { if (k.indexOf("o:") === 0) visited[k.slice(2)] = 1; });
      const offs = Object.keys(visited).map(Number).sort((a, b) => a - b);
      html += ncolSeg();
      if (hvoice()) html += seg([["m", "Melody"], ["h", "Harmony"]], "nv", ui.nv, "Voice");
      html += ui.pos.length
        ? '<div class="pos" role="group" aria-label="Position">' + ui.pos.map((q, i) => '<button type="button" class="chip" data-pos="' + i + '" aria-pressed="' + (i === ui.sel) + '">' + q.label + "</button>").join("") + "</div>" +
          '<div class="neckwrap" id="neckwrap">' + neckSVG(p.cells, vn) + "</div>"
        : '<div class="nopos">—</div>';
      html += '<div class="oct"><button type="button" class="chip" data-a="oct-" ' + (gr.down ? "" : "disabled") + '>Octave ↓</button><span class="pill" id="octv">' + octSign(cur.oct) + '</span><button type="button" class="chip" data-a="oct+" ' + (gr.up ? "" : "disabled") + ">Octave ↑</button></div>" +
        (ui.nv === "h" ? "" : '<div class="played"><span class="lbl">Played in</span><div class="chips">' +
        ui.pos.map((q) => { const key = "p:" + cur.oct + ":" + q.f; return '<button type="button" class="chip" data-done="' + key + '" aria-pressed="' + !!cur.done[key] + '">' + q.label + "</button>"; }).join("") +
        offs.map((o) => { const key = "o:" + o; return '<button type="button" class="chip" data-done="' + key + '" aria-pressed="' + !!cur.done[key] + '">' + octLabel(o) + "</button>"; }).join("") +
        "</div></div>") ;
    }
    el.innerHTML = html;
    const wrap = $("neckwrap");
    if (wrap && ui.pos[ui.sel]) {
      const fr = ui.pos[ui.sel].cells.map((c) => c.fr).filter((f) => f > 0), lo = fr.length ? Math.min.apply(null, fr) : 0;
      wrap.scrollLeft = Math.max(0, (NUT + (lo - 1.6) * FW) * (wrap.scrollWidth / W));
    }
  }

  /* saved and recent */
  function renderLib() {
    const el = $("lib-card"), base = ui.tab === "saved" ? saved : recent;
    const counts = {}; saved.forEach((m) => { counts[m.scale] = (counts[m.scale] || 0) + 1; });
    if (ui.sf && !counts[ui.sf]) ui.sf = "";
    const list = ui.tab === "saved" && ui.sf ? base.filter((m) => m.scale === ui.sf) : base;
    let html = '<button type="button" class="hd" data-a="lib" aria-expanded="' + ui.lib + '"><span class="t">Saved</span><span class="n">' + (saved.length || "") + "</span>" + ICON.chev + "</button>";
    if (ui.lib) {
      html += '<div class="seg" role="group" aria-label="List"><button type="button" class="sg" data-tab="saved" aria-pressed="' + (ui.tab === "saved") + '">Saved</button><button type="button" class="sg" data-tab="recent" aria-pressed="' + (ui.tab === "recent") + '">Recent</button></div>';
      const ids = Object.keys(counts);
      if (ui.tab === "saved" && ids.length > 1) html += '<div class="chips" role="group" aria-label="Filter by scale"><button type="button" class="chip" data-sf="" aria-pressed="' + !ui.sf + '">All ' + saved.length + "</button>" +
        ids.sort((a, b) => counts[b] - counts[a] || (SCALE_BY[a] ? SCALE_BY[a].name : a).localeCompare(SCALE_BY[b] ? SCALE_BY[b].name : b)).map((id) => '<button type="button" class="chip" data-sf="' + id + '" aria-pressed="' + (ui.sf === id) + '">' + esc(SCALE_BY[id] ? SCALE_BY[id].name : id) + " " + counts[id] + "</button>").join("") + "</div>";
      html += list.length ? '<div class="rows">' + list.map((m) => { const i = base.indexOf(m); return '<div class="mrow"><button type="button" class="open" data-load="' + i + '"><span class="nm">' + esc(m.name) + '</span><span class="meta">' + esc((m.over ? "over " + m.over + " · " : "") + (m.rhythm ? (RHYTHMS.filter((r) => r[0] === m.rhythm)[0] || ["", ""])[1] + " · " : "") + m.tempo + " bpm" + (m.oct ? " · " + octSign(m.oct) : "") + (m.harm ? " · + " + ((HKINDS.filter((x) => x[0] === m.harm.kind)[0] || ["", ""])[1]).toLowerCase() : "")) + "</span></button>" +
        (ui.tab === "saved" ? '<button type="button" class="del" data-del="' + i + '" aria-label="Delete">' + ICON.x + "</button>" : "") + "</div>"; }).join("") + "</div>"
        : '<div class="none">—</div>';
    }
    el.innerHTML = html;
  }

  /* ---------- actions ---------- */
  function setCur(m, o) {
    o = o || {};
    Play.stop();
    cur = m; ui.sel = 0; ui.played = false; ui.esel = -1; ui.nv = "m";
    if (!o.restore && prefs.hkind !== "off") cur.harm = makeHarm(cur, false);
    recent = [strip(m)].concat(recent.filter((r) => r.id !== m.id)).slice(0, 20); lsSet(K.recent, recent);
    persistCur();
    if (o.restore && !m.harm) { prefs.hkind = "off"; savePrefs(); renderHarm(); }
    if (o.restore && m.harm) { prefs.hkind = m.harm.kind; prefs.hpos = m.harm.pos; prefs.hsp = m.harm.species; if (m.harm.step) prefs.hstep = String(m.harm.step); savePrefs(); renderHarm(); }
    if (o.restore && m.prog) { prefs.kind = "chords"; prefs.src = "type"; prefs.typeText = m.prog.text; savePrefs(); renderSettings(); renderChords(); }
    renderPlayer(); renderHarm(); renderNeck(); renderAna(); if (ui.lib) renderLib();
    if (window.MusicLog) MusicLog.event("melody", m.name + " notes");
    if (o.play !== false) Play.start();
  }
  function toggleSave() {
    if (!cur) return;
    if (isSaved()) saved = saved.filter((s) => s.id !== cur.id); else saved = [strip(cur)].concat(saved);
    lsSet(K.saved, saved); renderPlayer(); renderLib();
  }
  function octave(d) {
    if (!cur) return;
    const gr = guitarRange();
    if ((d < 0 && !gr.down) || (d > 0 && !gr.up)) return;
    cur.notes.forEach((n) => { n.m += 12 * d; });
    if (cur.harm && cur.harm.notes) cur.harm.notes.forEach((n) => { n.m += 12 * d; });
    cur.oct += d; persistCur();
    ui.sel = 0; renderPlayer(); renderNeck(); renderAna();
    Play.start();
  }

  view.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const a = b.dataset.a;
    if (b.dataset.h !== undefined && cur && cur.harm && cur.harm.notes) { const n = cur.harm.notes[+b.dataset.h]; if (n) { Snd.note(n.m, Snd.ensure() ? Snd.now() + 0.01 : 0, 0.9, 0.8, prefs.hsound); b.classList.add("on"); setTimeout(() => { if (!Play.playing()) b.classList.remove("on"); }, 350); } return; }
    if (b.dataset.k !== undefined && cur) { if (ui.edit && cur.src === "yours") { ui.esel = +b.dataset.k; renderPlayer(); } const n = cur.notes[+b.dataset.k]; Snd.note(n.m, Snd.ensure() ? Snd.now() + 0.01 : 0, 0.9, 0.85, prefs.sound); b.classList.add("on"); setTimeout(() => { if (!Play.playing()) b.classList.remove("on"); }, 350); return; }
    if (a === "random") randomize();
    else if (a === "new") { const m = makeMelody(); if (m) setCur(m); }
    else if (a === "play") { if (window.MelodyRoutine) MelodyRoutine.stop(); Play.start(); }
    else if (a === "slow") Play.start(true);
    else if (a === "stop") Play.stop();
    else if (a === "star") toggleSave();
    else if (a === "ana") { ui.ana = !ui.ana; renderAna(); }
    else if (a === "yours") { ui.yours = !ui.yours; renderYours(); }
    else if (a === "edit") { ui.edit = !ui.edit; if (!ui.edit) ui.esel = -1; renderPlayer(); }
    else if (a === "yuse") useTyped();
    else if (a === "rec") { if (ui.rec) recStop(); else recStart(); }
    else if (a === "ask") askClaude();
    else if (a === "harm") { ui.hopen = !ui.hopen; renderHarm(); }
    else if (a === "usech") useChords();
    else if (a === "hagain") refreshHarm(false);
    else if (a === "learn") { ui.learn = !ui.learn; renderLearn(); const t = MelodyLearn.TOPICS.filter((x) => x.id === ui.lt)[0]; if (ui.learn && t) loadLinks(t); }
    else if (b.dataset.lt) { ui.lt = ui.lt === b.dataset.lt ? "" : b.dataset.lt; renderLearn(); const t = MelodyLearn.TOPICS.filter((x) => x.id === ui.lt)[0]; if (t) loadLinks(t); }
    else if (b.dataset.ex) { const p = b.dataset.ex.split(":"); playExample(+p[0], +p[1]); }
    else if (b.dataset.tsel) { prefs.tsel = b.dataset.tsel; savePrefs(); renderTarget(); }
    else if (b.dataset.sf !== undefined) { ui.sf = b.dataset.sf; renderLib(); }
    else if (b.dataset.mix) {
      const k = b.dataset.mix;
      if (k === "mm" || k === "hm") prefs[k] = !prefs[k]; else prefs.solo = prefs.solo === k[1] ? "" : k[1];
      savePrefs(); renderHarm(); if (Play.playing()) Play.start();
    }
    else if (b.dataset.ed !== undefined) editNote(b.dataset.ed);
    else if (b.dataset.bl !== undefined) { prefs.bl = { id: b.dataset.bl, sec: -1 }; savePrefs(); ui.err = ""; renderChords(); updateChordView(true); }
    else if (b.dataset.blsec !== undefined) { prefs.bl.sec = +b.dataset.blsec; savePrefs(); renderChords(); updateChordView(true); }
    else if (a === "neck") { ui.neck = !ui.neck; renderNeck(); }
    else if (a === "lib") { ui.lib = !ui.lib; renderLib(); }
    else if (a === "oct-") octave(-1);
    else if (a === "oct+") octave(1);
    else if (b.dataset.sel) {
      const s = b.dataset.sel, v = b.dataset.v;
      if (s === "kind") { prefs.kind = v; if (v === "chords") prefs.drone = false; savePrefs(); renderSettings(); renderChords(); if (v === "chords") updateChordView(true); return; }
      if (s === "src") { prefs.src = v; ui.err = ""; savePrefs(); renderChords(); updateChordView(true); return; }
      if (s === "ytab" || s === "yq") { prefs[s] = v; savePrefs(); renderYours(); return; }
      if (s === "nv") { ui.nv = v; renderNeck(); return; }
      if (s === "ncol") { prefs.ncol = v === "kd" ? "kd" : "ct"; savePrefs(); renderPlayer(); renderNeck(); return; }
      if (["hkind", "hpos", "hsp", "hstep", "hsound"].indexOf(s) >= 0) {
        prefs[s] = v; prefs = cleanPrefs(prefs); savePrefs();
        if (s === "hsound") { Snd.load(prefs.hsound); renderHarm(); return; }
        if (cur) { cur.harm = makeHarm(cur, s !== "hkind"); persistCur(); }
        ui.nv = "m"; renderHarm(); renderPlayer(); renderNeck(); renderAna();
        if (Play.playing()) Play.start();
        return;
      }
      if (s === "rep") { prefs.rep = +v; savePrefs(); renderSettings(); return; }
      if (s === "len") prefs.len = +v; else prefs[s] = v;
      prefs = cleanPrefs(prefs); savePrefs();
      if (s === "show") renderPlayer(); else if (s === "sound") { Snd.load(prefs.sound); renderSettings(); } else renderSettings();
    } else if (b.dataset.tog) {
      const k = b.dataset.tog; prefs[k] = !prefs[k]; savePrefs();
      b.setAttribute("aria-pressed", String(prefs[k]));
      if (k === "loop") Play.loopChanged();
      if (k === "target") renderTarget();
      if (k === "comp" && Play.playing()) Play.start();
      if (k === "drone" && Play.playing()) { if (prefs.drone) Snd.startDrone(cur.pc); else Snd.stopDrone(); }
    } else if (b.dataset.pos !== undefined) { ui.sel = +b.dataset.pos; renderNeck(); }
    else if (b.dataset.done) { const k = b.dataset.done; if (cur.done[k]) delete cur.done[k]; else cur.done[k] = 1; persistCur(); b.setAttribute("aria-pressed", String(!!cur.done[k])); }
    else if (b.dataset.tab) { ui.tab = b.dataset.tab; renderLib(); }
    else if (b.dataset.load !== undefined) { const m = (ui.tab === "saved" ? saved : recent)[+b.dataset.load]; if (m) setCur(cleanMel(JSON.parse(JSON.stringify(m))), { restore: true }); }
    else if (b.dataset.del !== undefined) { saved.splice(+b.dataset.del, 1); lsSet(K.saved, saved); renderLib(); renderPlayer(); }
  });
  view.addEventListener("change", (e) => {
    const s = e.target.dataset && e.target.dataset.sel;
    if (s === "key" || s === "mode") {
      prefs[s] = e.target.value; prefs[s === "key" ? "keyTouched" : "modeTouched"] = true; prefs = cleanPrefs(prefs); savePrefs();
      if (prefs.kind === "chords") updateChordView(false);
      if (s === "mode") { const k = $("s-key"); if (k) k.innerHTML = keyOptions(); prefs.tsel = "0"; savePrefs(); renderTarget(); }
      if (!cur) renderPlayer();
    }
  });
  view.addEventListener("input", (e) => {
    if (e.target.id === "c-text") { prefs[prefs.src === "roman" ? "romanText" : "typeText"] = e.target.value; ui.err = ""; savePrefs(); updateChordView(true); return; }
    if (e.target.id === "y-text") { prefs.ytext = e.target.value; savePrefs(); return; }
    if (e.target.id === "s-tempo") { prefs.tempo = Math.round(+e.target.value); $("s-tempo-v").textContent = prefs.tempo; savePrefs(); }
  });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") { Play.stop(); stopEx(); } });
  window.addEventListener("pagehide", () => { Play.stop(); stopEx(); });
  window.addEventListener("storage", (e) => { if (e.key === K.prefs) { prefs = cleanPrefs(lsGet(K.prefs)); renderSettings(); renderChords(); renderPlayer(); renderHarm(); } });

  renderPlayer(); renderSettings(); renderChords(); renderYours(); renderHarm(); renderAna(); renderNeck(); renderLearn(); renderLib();

  /* Progressions (routine.js) plays through this sound, stops this page's playback, and can hand its progression to Chords mode. */
  window.MelodyApp = {
    Snd: Snd,
    stop: () => { Play.stop(true); stopEx(true); },
    useProgression: (text, pc, minor) => {
      Play.stop(true);
      prefs.kind = "chords"; prefs.src = "roman"; prefs.romanText = text; prefs.key = String(pc); prefs.mode = minor ? "aeolian" : "ionian";
      prefs.keyTouched = true; prefs.modeTouched = true; prefs.drone = false; ui.err = "";
      prefs = cleanPrefs(prefs); savePrefs();
      renderSettings(); renderChords(); updateChordView(false);
      const m = makeMelody(); if (m) setCur(m);
    }
  };

  if (window.MusicAssistant) MusicAssistant.mount({
    app: "melody", button: $("b-ai"),
    context: () => cur ? "In Melody: " + cur.name + " notes at " + prefs.tempo + " bpm, " + prefs.sound + ", " + (Play.playing() ? "playing" : "stopped") + "." : "In Melody: no melody yet."
  });

  // offline: Music's shared service worker, one folder up
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
    window.addEventListener("load", () => { navigator.serviceWorker.register("../sw.js").catch(() => {}); });
  }
})();
