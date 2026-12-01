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
    startChord: false, endRoot: true, drone: false, countIn: false, loop: false, show: "hidden" };
  function cleanPrefs(p) {
    p = p && typeof p === "object" ? p : {};
    return {
      key: p.key === "r" ? "r" : String(Math.round(num(p.key, 0, 11, 2))),
      mode: p.mode === "r" ? "r" : SCALE_BY[p.mode] ? p.mode : DEFAULTS.mode,
      len: pick(+p.len, LENS, 8), rhythm: pick(p.rhythm, RHYTHMS.map((x) => x[0]), "even"), motion: pick(p.motion, MOTIONS.map((x) => x[0]), "mixed"),
      range: pick(String(p.range), RANGES.map((x) => x[0]), "1.5"), tempo: Math.round(num(p.tempo, 40, 200, 80)),
      sound: pick(p.sound, SOUNDS.map((x) => x[0]), "guitar"), startChord: p.startChord === true, endRoot: p.endRoot !== false,
      drone: p.drone === true, countIn: p.countIn === true, loop: p.loop === true, show: pick(p.show, SHOWS.map((x) => x[0]), "hidden")
    };
  }
  let prefs = cleanPrefs(lsGet(K.prefs));
  const savePrefs = () => lsSet(K.prefs, prefs);

  /* ---------- the melody ---------- */
  function cleanMel(m) {
    if (!m || typeof m !== "object" || !SCALE_BY[m.scale] || !Array.isArray(m.notes) || !m.notes.length) return null;
    const notes = m.notes.map((n) => ({ m: Math.round(+n.m), i: Math.round(+n.i), t: +n.t, d: +n.d })).filter((n) => isFinite(n.m + n.i + n.t + n.d));
    if (notes.length !== m.notes.length) return null;
    return Object.assign({}, m, { pc: Math.round(num(m.pc, 0, 11, 0)), notes: notes, beats: +m.beats || 4, oct: Math.round(+m.oct || 0), done: m.done && typeof m.done === "object" ? m.done : {} });
  }
  let cur = cleanMel(lsGet(K.cur));
  let saved = (lsGet(K.saved) || []).map(cleanMel).filter(Boolean);
  let recent = (lsGet(K.recent) || []).map(cleanMel).filter(Boolean).slice(0, 20);
  const persistCur = () => lsSet(K.cur, cur);
  const strip = (m) => Object.assign({}, m, { done: {} });
  const isSaved = () => !!cur && saved.some((s) => s.id === cur.id);

  const scOf = (m) => SCALE_BY[m.scale];
  const rootOf = (m) => scaleRoot(m.pc, scOf(m));
  function noteInfo(m, n) {
    const sc = scOf(m), root = rootOf(m), steps = sc.steps[n.i], semis = sc.semis[n.i];
    const deg = degLabel(steps, semis), a = accOf(root, steps, semis);
    return { deg: deg, cls: degClass(deg), alt: /[♭♯]/.test(deg), name: spell(root, steps, semis) + (Math.floor((n.m - a) / 12) - 1) };
  }
  const slotOf = (m, k) => (k < m.notes.length - 1 ? m.notes[k + 1].t : m.beats) - m.notes[k].t;

  function makeMelody() {
    const pc = prefs.key === "r" ? Math.floor(Math.random() * 12) : +prefs.key;
    const sc = prefs.mode === "r" ? SCALES[Math.floor(Math.random() * SCALES.length)] : SCALE_BY[prefs.mode];
    const seed = (Math.floor(Math.random() * 2147483646) + 1);
    const g = MelodyGen.generate({ pc: pc, semis: sc.semis, len: prefs.len, rhythm: prefs.rhythm, motion: prefs.motion, range: +prefs.range,
      startChord: prefs.startChord, endRoot: prefs.endRoot, seed: seed });
    return { id: "m" + Date.now().toString(36) + seed.toString(36), pc: pc, scale: sc.id, name: rootName(scaleRoot(pc, sc)) + " " + sc.name + " · " + prefs.len,
      len: prefs.len, rhythm: prefs.rhythm, motion: prefs.motion, range: prefs.range, tempo: prefs.tempo, seed: seed,
      notes: g.notes, beats: g.beats, oct: 0, done: {}, at: Date.now() };
  }

  /* ---------- sound ---------- */
  const Snd = (function () {
    let ctx = null, master, noteBus, clickBus, droneBus, drone = null;
    const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
    function ensure() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!ctx) {
        try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) {}   // plays through an iPhone's silent switch
        ctx = new AC();
        const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
        master = ctx.createGain(); master.gain.value = 0.9; master.connect(comp); comp.connect(ctx.destination);
        noteBus = ctx.createGain(); noteBus.connect(master);
        clickBus = ctx.createGain(); clickBus.gain.value = 0.5; clickBus.connect(master);
        droneBus = ctx.createGain(); droneBus.gain.value = 0.15; droneBus.connect(master);
        try { const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate); s.connect(ctx.destination); s.start(0); } catch (e) {}
      }
      if (ctx.state !== "running") { try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
      load(prefs.sound);
      return ctx;
    }
    function load(name) { if (ctx && name !== "synth" && window.PASamples && !PASamples.ready(name)) { try { PASamples.load(ctx, name).catch(() => {}); } catch (e) {} } }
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
      if (!ensure()) return;
      at = Math.max(at, ctx.currentTime);
      if (inst !== "synth" && window.PASamples && PASamples.ready(inst)) { try { if (PASamples.play(ctx, noteBus, inst, midi, at, dur, vel)) return; } catch (e) {} }
      synth(midi, at, dur, vel, inst === "piano");
    }
    function click(at, accent) {
      if (!ensure()) return;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "square"; o.frequency.value = accent ? 1500 : 1000;
      g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(accent ? 0.5 : 0.32, at + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
      o.connect(g); g.connect(clickBus); o.start(at); o.stop(at + 0.07);
    }
    function startDrone(pc) {
      if (!ensure() || drone) return;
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
    return { ensure: ensure, load: load, note: note, click: click, startDrone: startDrone, stopDrone: stopDrone, stopNotes: stopNotes, now: () => (ctx ? ctx.currentTime : 0) };
  })();

  /* ---------- playback: count-in, the melody, then (looping) a silent bar of the same length to echo it ---------- */
  const Play = (function () {
    let st = null, timer = 0, runId = 0, lastIdx = -1, lastPhase = "";
    const playing = () => !!st;
    const logText = () => cur.name + " notes · " + prefs.tempo + " bpm";
    function addCycle(start) {
      const mel = cur, len = mel.beats * st.spb;
      mel.notes.forEach((n) => Snd.note(n.m, start + n.t * st.spb, Math.max(0.08, n.d * st.spb * 0.96), 0.85, prefs.sound));
      st.cycles.push({ start: start, end: start + len, echoEnd: start + 2 * len, mel: mel });
      if (st.cycles.length > 3) st.cycles.shift();
    }
    function start(slow) {
      if (!cur) return;
      stop(true);
      if (!Snd.ensure()) return;
      const spb = 60 / (prefs.tempo * (slow ? 0.6 : 1)), t0 = Snd.now() + 0.12;
      st = { id: ++runId, spb: spb, cycles: [], count: null, slow: !!slow };
      let at = t0;
      if (prefs.countIn) { for (let k = 0; k < 4; k++) Snd.click(t0 + k * spb, k === 0); st.count = [t0, t0 + 4 * spb]; at = t0 + 4 * spb; }
      if (prefs.drone) Snd.startDrone(cur.pc);
      addCycle(at);
      if (window.MusicLog) MusicLog.playing("melody", true, { text: logText() });
      lastIdx = -1; lastPhase = "";
      clearInterval(timer); timer = setInterval(tick, 30);
      ui.played = true; syncButtons(); tick();
    }
    function tick() {
      if (!st) return;
      const now = Snd.now(), last = st.cycles[st.cycles.length - 1];
      if (prefs.loop && !last.queued && now > last.echoEnd - 1) { last.queued = true; addCycle(last.echoEnd); }
      const c = st.cycles.filter((x) => now >= x.start && now < (prefs.loop ? x.echoEnd : x.end))[0];
      let phase = "", idx = -1;
      if (st.count && now < st.count[1]) phase = "Count";
      else if (c) {
        const beat = (now - c.start) / st.spb;
        if (beat < c.mel.beats) { phase = "Listen"; for (let k = 0; k < c.mel.notes.length; k++) if (c.mel.notes[k].t <= beat + 1e-6) idx = k; if (idx >= 0 && beat >= c.mel.notes[idx].t + slotOf(c.mel, idx)) idx = -1; }
        else phase = "Echo";
      }
      if (!c && now >= last.end && !(prefs.loop && now < last.echoEnd)) { finish(); return; }
      if (idx !== lastIdx) { lastIdx = idx; mark(idx); }
      if (phase !== lastPhase) { lastPhase = phase; setPhase(phase); }
    }
    function finish() {
      if (!st) return;
      st = null; clearInterval(timer); Snd.stopDrone();
      if (window.MusicLog) MusicLog.playing("melody", false);
      mark(-1); setPhase(""); syncButtons();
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
    return { start: start, stop: stop, playing: playing, loopChanged: loopChanged, tick: tick };
  })();

  /* ---------- the page ---------- */
  const view = $("view");
  const ui = { neck: false, lib: false, tab: "saved", pos: [], sel: 0, played: false };
  const ICON = {
    chev: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 8l5 5 5-5"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z"/></svg>',
    x: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15"/></svg>',
    play: '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M6 3.8v12.4L16.2 10z"/></svg>',
    stop: '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><rect x="4.5" y="4.5" width="11" height="11" rx="1.5"/></svg>',
    new: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M10 4v12M4 10h12"/></svg>'
  };
  const seg = (items, sel, cur2, name) => '<div class="seg" role="group" aria-label="' + name + '">' + items.map((x) => '<button type="button" class="sg" data-sel="' + sel + '" data-v="' + x[0] + '" aria-pressed="' + (String(cur2) === String(x[0])) + '">' + x[1] + "</button>").join("") + "</div>";
  const fld = (label, body) => '<div class="fld"><span class="lbl">' + label + "</span>" + body + "</div>";
  const tog = (key, label, on) => '<button type="button" class="chip" data-tog="' + key + '" aria-pressed="' + !!on + '">' + label + "</button>";

  view.innerHTML =
    '<section class="card" id="player"></section>' +
    '<section class="card" id="settings"></section>' +
    '<section class="card" id="neck-card"></section>' +
    '<section class="card" id="lib-card"></section>';

  /* player */
  function renderPlayer() {
    const el = $("player");
    const shown = prefs.show !== "hidden";
    let chips;
    if (!cur) chips = '<span class="nempty">—</span>';
    else chips = cur.notes.map((n, k) => {
      const inf = noteInfo(cur, n), s = slotOf(cur, k);
      const label = prefs.show === "degrees" ? inf.deg : prefs.show === "notes" ? inf.name : '<i class="dot"></i>';
      return '<button type="button" class="nchip ' + inf.cls + (inf.alt ? " alt" : "") + '" data-k="' + k + '" style="--s:' + s + '" aria-label="Note ' + (k + 1) + '">' + label + "</button>";
    }).join("");
    el.innerHTML =
      '<div class="phead"><h2 class="mname' + (cur ? "" : " dim") + '" id="mname">' + esc(cur ? cur.name : currentName()) + "</h2>" +
      '<button type="button" class="star" data-a="star" aria-label="Save" aria-pressed="' + isSaved() + '"' + (cur ? "" : " disabled") + ">" + ICON.star + "</button></div>" +
      '<div class="notes' + (shown ? " shown" : "") + '" id="notes">' + chips + "</div>" +
      seg(SHOWS, "show", prefs.show, "Display") +
      '<div class="ctl"><button type="button" class="btn big" data-a="new">' + ICON.new + 'New</button>' +
      '<button type="button" class="btn quiet" data-a="play" id="b-play"></button>' +
      '<button type="button" class="btn quiet" data-a="stop" id="b-stop">' + ICON.stop + "Stop</button></div>" +
      '<div class="ctl2"><button type="button" class="chip" data-a="slow" id="b-slow">Slow</button>' + tog("loop", "Loop", prefs.loop) +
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
  function mark(idx) {
    document.querySelectorAll("#notes .nchip.on").forEach((c) => c.classList.remove("on"));
    const c = idx >= 0 && document.querySelector('#notes .nchip[data-k="' + idx + '"]');
    if (c) c.classList.add("on");
    document.querySelectorAll(".neck .cell.on").forEach((c2) => c2.classList.remove("on"));
    if (idx >= 0) document.querySelectorAll(".neck .cell").forEach((c2) => { if ((" " + c2.dataset.ks + " ").indexOf(" " + idx + " ") >= 0) c2.classList.add("on"); });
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
    $("settings").innerHTML =
      fld("Key", '<select class="vsel" id="s-key" data-sel="key" aria-label="Key">' + keyOptions() + "</select>") +
      fld("Scale", '<select class="vsel" id="s-mode" data-sel="mode" aria-label="Scale">' + modeOpts + "</select>") +
      fld("Length", seg(LENS.map((n) => [n, n]), "len", prefs.len, "Length")) +
      fld("Rhythm", seg(RHYTHMS, "rhythm", prefs.rhythm, "Rhythm")) +
      fld("Motion", seg(MOTIONS, "motion", prefs.motion, "Motion")) +
      fld("Range", seg(RANGES, "range", prefs.range, "Range in octaves")) +
      fld("Sound", seg(SOUNDS, "sound", prefs.sound, "Sound")) +
      '<div class="fld"><label class="lbl" for="s-tempo">Tempo</label><div style="display:flex;align-items:center;gap:.5rem"><input type="range" id="s-tempo" min="40" max="200" step="1" value="' + prefs.tempo + '" aria-label="Tempo"><b class="lbl" id="s-tempo-v" style="min-width:2.25rem;text-align:right;color:var(--text);font-size:.9375rem">' + prefs.tempo + "</b></div></div>" +
      '<div class="tgl">' + tog("startChord", "Chord start", prefs.startChord) + tog("endRoot", "End on 1", prefs.endRoot) + tog("drone", "Drone", prefs.drone) + tog("countIn", "Count-in", prefs.countIn) + "</div>";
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
      const c = by[key], inf = noteInfo(cur, notes[c.ks[0]]);
      const cx = c.fr === 0 ? NUT - 13 : xF(c.fr) - FW / 2, cy = yS(c.s), r = Math.min(17, 10 + (c.ks.length - 1) * 3.5);
      const fill = inf.cls !== "d-n" && !inf.alt;
      g += '<g class="cell ' + inf.cls + (fill ? " fill" : "") + '" data-ks="' + c.ks.join(" ") + '"><circle cx="' + cx + '" cy="' + cy + '" r="' + r + '"/><text x="' + cx + '" y="' + (cy + 4) + '"' + (c.ks.length > 1 ? ' style="font-size:' + (c.ks.length > 2 ? 8 : 9) + 'px"' : "") + ">" + c.ks.map((k) => k + 1).join(",") + "</text></g>";
    });
    return '<svg class="neck" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Fretboard">' + g + "</svg>";
  }
  const octLabel = (o) => o === 0 ? "Original" : (o > 0 ? "Oct ↑" : "Oct ↓") + (Math.abs(o) > 1 ? Math.abs(o) : "");
  const octSign = (o) => o === 0 ? "0" : (o > 0 ? "+" : "−") + Math.abs(o);
  function guitarRange() {
    const ms = cur.notes.map((n) => n.m), lo = Math.min.apply(null, ms), hi = Math.max.apply(null, ms);
    return { down: lo - 12 >= 40, up: hi + 12 <= 64 + MelodyGen.MAXFRET };
  }
  function renderNeck() {
    const el = $("neck-card");
    let html = '<button type="button" class="hd" data-a="neck" aria-expanded="' + ui.neck + '"><span class="t">Neck</span>' + ICON.chev + "</button>";
    if (ui.neck && cur) {
      ui.pos = MelodyGen.positions(cur.notes.map((n) => n.m));
      if (ui.sel >= ui.pos.length) ui.sel = 0;
      const p = ui.pos[ui.sel], gr = guitarRange();
      const visited = { 0: 1 }; visited[cur.oct] = 1; Object.keys(cur.done).forEach((k) => { if (k.indexOf("o:") === 0) visited[k.slice(2)] = 1; });
      const offs = Object.keys(visited).map(Number).sort((a, b) => a - b);
      html += ui.pos.length
        ? '<div class="pos" role="group" aria-label="Position">' + ui.pos.map((q, i) => '<button type="button" class="chip" data-pos="' + i + '" aria-pressed="' + (i === ui.sel) + '">' + q.label + "</button>").join("") + "</div>" +
          '<div class="neckwrap" id="neckwrap">' + neckSVG(p.cells, cur.notes) + "</div>"
        : '<div class="nopos">—</div>';
      html += '<div class="oct"><button type="button" class="chip" data-a="oct-" ' + (gr.down ? "" : "disabled") + '>Octave ↓</button><span class="pill" id="octv">' + octSign(cur.oct) + '</span><button type="button" class="chip" data-a="oct+" ' + (gr.up ? "" : "disabled") + ">Octave ↑</button></div>" +
        '<div class="played"><span class="lbl">Played in</span><div class="chips">' +
        ui.pos.map((q) => { const key = "p:" + cur.oct + ":" + q.f; return '<button type="button" class="chip" data-done="' + key + '" aria-pressed="' + !!cur.done[key] + '">' + q.label + "</button>"; }).join("") +
        offs.map((o) => { const key = "o:" + o; return '<button type="button" class="chip" data-done="' + key + '" aria-pressed="' + !!cur.done[key] + '">' + octLabel(o) + "</button>"; }).join("") +
        "</div></div>";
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
    const el = $("lib-card"), list = ui.tab === "saved" ? saved : recent;
    let html = '<button type="button" class="hd" data-a="lib" aria-expanded="' + ui.lib + '"><span class="t">Saved</span><span class="n">' + (saved.length || "") + "</span>" + ICON.chev + "</button>";
    if (ui.lib) {
      html += '<div class="seg" role="group" aria-label="List"><button type="button" class="sg" data-tab="saved" aria-pressed="' + (ui.tab === "saved") + '">Saved</button><button type="button" class="sg" data-tab="recent" aria-pressed="' + (ui.tab === "recent") + '">Recent</button></div>';
      html += list.length ? '<div class="rows">' + list.map((m, i) => '<div class="mrow"><button type="button" class="open" data-load="' + i + '"><span class="nm">' + esc(m.name) + '</span><span class="meta">' + esc((RHYTHMS.filter((r) => r[0] === m.rhythm)[0] || ["", "Even"])[1] + " · " + m.tempo + " bpm" + (m.oct ? " · " + octSign(m.oct) : "")) + "</span></button>" +
        (ui.tab === "saved" ? '<button type="button" class="del" data-del="' + i + '" aria-label="Delete">' + ICON.x + "</button>" : "") + "</div>").join("") + "</div>"
        : '<div class="none">—</div>';
    }
    el.innerHTML = html;
  }

  /* ---------- actions ---------- */
  function setCur(m) {
    Play.stop();
    cur = m; ui.sel = 0; ui.played = false;
    recent = [strip(m)].concat(recent.filter((r) => r.id !== m.id)).slice(0, 20); lsSet(K.recent, recent);
    persistCur(); renderPlayer(); renderNeck(); if (ui.lib) renderLib();
    if (window.MusicLog) MusicLog.event("melody", m.name + " notes");
    Play.start();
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
    cur.oct += d; persistCur();
    ui.sel = 0; renderPlayer(); renderNeck();
    Play.start();
  }

  view.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const a = b.dataset.a;
    if (b.dataset.k !== undefined && cur) { const n = cur.notes[+b.dataset.k]; Snd.note(n.m, Snd.ensure() ? Snd.now() + 0.01 : 0, 0.9, 0.85, prefs.sound); b.classList.add("on"); setTimeout(() => { if (!Play.playing()) b.classList.remove("on"); }, 350); return; }
    if (a === "new") setCur(makeMelody());
    else if (a === "play") Play.start();
    else if (a === "slow") Play.start(true);
    else if (a === "stop") Play.stop();
    else if (a === "star") toggleSave();
    else if (a === "neck") { ui.neck = !ui.neck; renderNeck(); }
    else if (a === "lib") { ui.lib = !ui.lib; renderLib(); }
    else if (a === "oct-") octave(-1);
    else if (a === "oct+") octave(1);
    else if (b.dataset.sel) {
      const s = b.dataset.sel, v = b.dataset.v;
      if (s === "len") prefs.len = +v; else prefs[s] = v;
      prefs = cleanPrefs(prefs); savePrefs();
      if (s === "show") renderPlayer(); else if (s === "sound") { Snd.load(prefs.sound); renderSettings(); } else renderSettings();
    } else if (b.dataset.tog) {
      const k = b.dataset.tog; prefs[k] = !prefs[k]; savePrefs();
      b.setAttribute("aria-pressed", String(prefs[k]));
      if (k === "loop") Play.loopChanged();
      if (k === "drone" && Play.playing()) { if (prefs.drone) Snd.startDrone(cur.pc); else Snd.stopDrone(); }
    } else if (b.dataset.pos !== undefined) { ui.sel = +b.dataset.pos; renderNeck(); }
    else if (b.dataset.done) { const k = b.dataset.done; if (cur.done[k]) delete cur.done[k]; else cur.done[k] = 1; persistCur(); b.setAttribute("aria-pressed", String(!!cur.done[k])); }
    else if (b.dataset.tab) { ui.tab = b.dataset.tab; renderLib(); }
    else if (b.dataset.load !== undefined) { const m = (ui.tab === "saved" ? saved : recent)[+b.dataset.load]; if (m) setCur(cleanMel(JSON.parse(JSON.stringify(m))));}
    else if (b.dataset.del !== undefined) { saved.splice(+b.dataset.del, 1); lsSet(K.saved, saved); renderLib(); renderPlayer(); }
  });
  view.addEventListener("change", (e) => {
    const s = e.target.dataset && e.target.dataset.sel;
    if (s === "key" || s === "mode") {
      prefs[s] = e.target.value; prefs = cleanPrefs(prefs); savePrefs();
      if (s === "mode") { const k = $("s-key"); if (k) k.innerHTML = keyOptions(); }
      if (!cur) renderPlayer();
    }
  });
  view.addEventListener("input", (e) => {
    if (e.target.id === "s-tempo") { prefs.tempo = Math.round(+e.target.value); $("s-tempo-v").textContent = prefs.tempo; savePrefs(); }
  });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") Play.stop(); });
  window.addEventListener("pagehide", () => Play.stop());
  window.addEventListener("storage", (e) => { if (e.key === K.prefs) { prefs = cleanPrefs(lsGet(K.prefs)); renderSettings(); renderPlayer(); } });

  renderPlayer(); renderSettings(); renderNeck(); renderLib();

  if (window.MusicAssistant) MusicAssistant.mount({
    app: "melody", button: $("b-ai"),
    context: () => cur ? "In Melody: " + cur.name + " notes at " + prefs.tempo + " bpm, " + prefs.sound + ", " + (Play.playing() ? "playing" : "stopped") + "." : "In Melody: no melody yet."
  });

  // offline: Music's shared service worker, one folder up
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
    window.addEventListener("load", () => { navigator.serviceWorker.register("../sw.js").catch(() => {}); });
  }
})();
