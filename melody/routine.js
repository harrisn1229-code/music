/* Progressions: the routine page of Melody & Harmony. A functional progression in a key (Roman numerals,
   each chord tagged T, PD, D or SD), to play on the instrument, then rate and move to the next key.
   The progressions come from prog.js; sound is Melody's (window.MelodyApp.Snd from app.js).
   Kept under melody:prog (settings, the current progression, the day counts and the rusty ones to bring back). */
(function () {
  "use strict";
  const P = window.MelodyProg;
  if (!P) return;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const lsGet = (k) => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const K = "melody:prog", TAB = "melody:tab";
  const pick = (v, list, d) => (list.indexOf(v) >= 0 ? v : d);
  const num = (v, lo, hi, d) => { v = Number(v); return isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };

  /* ---------- settings and record ---------- */
  const MOVES = [["sec", "Secondary V"], ["iiv", "ii–V of"], ["dim", "°7 of"], ["par", "Parallel"], ["rel", "Relative"], ["sub", "Tritone sub"]];
  const CIRCLE = [0, 5, 10, 3, 8, 1, 6, 11, 4, 9, 2, 7];            // round the circle in 4ths: C F B♭ E♭ A♭ D♭ G♭ B E A D G
  const KEY_NAMES = ["C", "D♭", "D", "E♭", "E", "F", "G♭", "G", "A♭", "A", "B♭", "B"];
  function cleanPrefs(p) {
    p = p && typeof p === "object" ? p : {};
    const inc = p.inc && typeof p.inc === "object" ? p.inc : { sec: true, par: true, rel: true };
    return {
      keys: pick(p.keys, ["maj", "min", "both"], "maj"), order: pick(p.order, ["circle", "random", "one"], "circle"), fixed: Math.round(num(p.fixed, 0, 11, 9)),
      inc: MOVES.reduce((o, m) => { o[m[0]] = inc[m[0]] === true; return o; }, {}),
      sev: p.sev !== false, len: pick(+p.len, [4, 6, 8], 6), beats: pick(+p.beats, [2, 4], 4), tempo: Math.round(num(p.tempo, 40, 200, 80)),
      sound: pick(p.sound, ["guitar", "piano", "synth"], "piano"), show: pick(p.show, ["rn", "sym"], "rn"), loop: p.loop !== false, set: p.set === true
    };
  }
  const st = lsGet(K) || {};
  let prefs = cleanPrefs(st.prefs);
  let cur = st.cur && typeof st.cur.sig === "string" ? st.cur : null;
  let ci = Math.round(num(st.ci, -1, 11, -1));
  const rec = { days: st.rec && st.rec.days && typeof st.rec.days === "object" ? st.rec.days : {}, rusty: st.rec && Array.isArray(st.rec.rusty) ? st.rec.rusty.filter((s) => typeof s === "string").slice(0, 30) : [] };
  const save = () => lsSet(K, { prefs: prefs, cur: cur, ci: ci, rec: rec });

  let prog = cur ? P.fromSig(cur.sig) : null;
  if (!prog) cur = null;
  const T = () => P.tonic(cur.pc, prog.minor);
  const today = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  function streak() {
    let n = 0; const d = new Date();
    if (!rec.days[today()]) d.setDate(d.getDate() - 1);
    for (;;) { const k = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); if (!rec.days[k]) break; n++; d.setDate(d.getDate() - 1); }
    return n;
  }

  /* ---------- the next progression ---------- */
  function next() {
    const minor = prefs.keys === "min" ? true : prefs.keys === "maj" ? false : Math.random() < 0.5;
    let pc;
    if (prefs.order === "circle") { ci = (ci + 1) % 12; pc = CIRCLE[ci]; }
    else if (prefs.order === "one") pc = prefs.fixed;
    else { do { pc = Math.floor(Math.random() * 12); } while (cur && pc === cur.pc); }
    // A rusty one comes back now and then, in the new key.
    let p = null, again = false;
    const r = rec.rusty.filter((s) => (s.slice(0, 2) === "m:") === minor);
    if (r.length && Math.random() < 0.3) { p = P.fromSig(r[0]); again = !!p; }
    if (!p) p = P.generate({ minor: minor, len: prefs.len, inc: prefs.inc, sev: prefs.sev });
    prog = p; cur = { sig: P.sig(p), pc: pc, again: again };
    save();
  }

  /* ---------- sound ---------- */
  const Pl = { on: false, id: 0, t0: 0, n: 0, dur: 0, cycles: 0, idx: -1 };
  const Snd = () => (window.MelodyApp && window.MelodyApp.Snd) || null;
  function voices() { return P.voice(prog, T(), prefs.sev); }
  function strum(S, v, at, dur, vel) {
    S.note(v.bass, at, dur, vel * 1.1, prefs.sound);
    v.notes.forEach((m, i) => S.note(m, at + 0.018 * (i + 1), dur, vel, prefs.sound));
  }
  function cycle(S, vs, start) { vs.forEach((v, i) => strum(S, v, start + i * Pl.dur, Pl.dur * 0.94, 0.5)); }
  function play() {
    const S = Snd(); if (!S || !prog) return;
    if (window.MelodyApp.stop) window.MelodyApp.stop();
    if (!S.ensure()) return;
    S.load(prefs.sound);
    const vs = voices();
    Pl.dur = prefs.beats * 60 / prefs.tempo; Pl.n = vs.length; Pl.t0 = S.now() + 0.12; Pl.cycles = 1; Pl.on = true; Pl.idx = -1; Pl.vs = vs;
    cycle(S, vs, Pl.t0);
    clearInterval(Pl.id); Pl.id = setInterval(tick, 40);
    if (window.MusicLog) MusicLog.playing("melody", true, { text: "Progressions · " + P.keyName(T(), prog.minor) });
    syncPlay();
  }
  function tick() {
    const S = Snd(); if (!S || !Pl.on) return;
    const t = S.now() - Pl.t0, i = Math.floor(t / Pl.dur);
    if (prefs.loop && i >= Pl.cycles * Pl.n - 1) { cycle(S, Pl.vs, Pl.t0 + Pl.cycles * Pl.n * Pl.dur); Pl.cycles++; }
    if (i >= Pl.cycles * Pl.n) { stop(); return; }
    const k = i < 0 ? -1 : i % Pl.n;
    if (k !== Pl.idx) { Pl.idx = k; lit(k); }
  }
  function stop() {
    clearInterval(Pl.id);
    if (Pl.on) { const S = Snd(); if (S) S.stopNotes(); if (window.MusicLog) MusicLog.playing("melody", false); }
    Pl.on = false; Pl.idx = -1; lit(-1); syncPlay();
  }
  function tapChord(i) {
    const S = Snd(); if (!S || !prog || Pl.on) return;
    if (window.MelodyApp.stop) window.MelodyApp.stop();
    if (!S.ensure()) return;
    S.load(prefs.sound);
    strum(S, voices()[i], S.now() + 0.02, 1.4, 0.5);
    lit(i); setTimeout(() => { if (!Pl.on) lit(-1); }, 600);
  }
  function lit(k) { document.querySelectorAll("#pview .ptile").forEach((e) => e.classList.toggle("on", +e.dataset.ci === k)); }

  /* ---------- the page ---------- */
  const ICON = {
    play: '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M6 3.8v12.4L16.2 10z"/></svg>',
    stop: '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><rect x="4.5" y="4.5" width="11" height="11" rx="1.5"/></svg>',
    next: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10h11M11 5l5 5-5 5"/></svg>',
    chev: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 8l5 5 5-5"/></svg>'
  };
  const FN_CLS = { T: "fn-T", "(T)": "fn-T", PD: "fn-PD", D: "fn-D", "(D)": "fn-D", SD: "fn-SD" };
  const LANE = { T: "T", "(T)": "T", PD: "PD", D: "D", "(D)": "D" };
  /* The lane a chord sits in: its job; SD sits in the D lane and takes its colour from the job of the chord it points at. */
  function target(a, i) { for (let j = i + 1; j < a.length; j++) if (a[j].fn !== "SD") return LANE[a[j].fn] || "out"; return "D"; }
  const laneOf = (c) => (c.fn === "SD" ? "D" : LANE[c.fn] || "PD");
  const LANES = ["T", "PD", "D"];
  const TAG = { "parallel minor": "borrowed", "parallel major": "borrowed", "relative minor": "rel. minor", "relative major": "rel. major", "harmonic minor": "harm. minor", "tritone sub": "tritone sub", "leading-tone": "" };
  const seg = (items, key, cur2, name) => '<div class="seg" role="group" aria-label="' + name + '">' + items.map((x) => '<button type="button" class="sg" data-ps="' + key + '" data-v="' + x[0] + '" aria-pressed="' + (String(cur2) === String(x[0])) + '">' + x[1] + "</button>").join("") + "</div>";
  const fld = (label, body) => '<div class="fld"><span class="lbl">' + label + "</span>" + body + "</div>";
  const pv = $("pview");
  pv.innerHTML = '<section class="card" id="p-player"></section><section class="card" id="p-notes"></section><section class="card" id="p-set"></section>';

  function renderPlayer() {
    const el = $("p-player");
    if (!prog) { el.innerHTML = '<div class="ctl"><button type="button" class="btn big" data-pa="next">' + ICON.next + "Start</button></div>"; return; }
    const Tn = T(), sev = prefs.sev, a = prog.chords, showSym = prefs.show === "sym";
    // Rows of up to 4 chords (6 → 3 + 3, 8 → 4 + 4), each with its own three lanes, so a phone shows every chord.
    const rows = Math.ceil(a.length / 4), per = Math.ceil(a.length / rows), blocks = [];
    for (let r0 = 0; r0 < a.length; r0 += per) {
    const grid = [];
    LANES.forEach((L, r) => grid.push('<div class="lband lb-' + L + '" style="grid-row:' + (r + 1) + '"><span class="llab">' + L + "</span></div>"));
    a.slice(r0, r0 + per).forEach((c, j) => {
      const i = r0 + j;
      const lab = P.label(c, sev, a[i + 1]), fn = c.fn + ((c.fn === "SD" || (c.ins && c.fn === "PD")) && c.to ? " → " + c.to : ""), tag = TAG[c.tag] !== undefined ? TAG[c.tag] : c.tag;
      const cls = FN_CLS[c.fn] || "fn-out", tg = c.fn === "SD" ? " to-" + target(a, i) : "";
      const sh = " s" + (c.st + 1);   // the shade: the root's degree (app.css only shades a root in the job's family)
      grid.push('<button type="button" class="ptile ' + cls + tg + sh + (lab.length > 6 ? " long" : "") + '" data-ci="' + i + '" style="grid-row:' + (LANES.indexOf(laneOf(c)) + 1) + ";grid-column:" + (j + 2) + '">' +
        '<span class="prn">' + esc(lab) + '</span><span class="pfn">' + esc(fn) + "</span>" +
        '<span class="psym">' + (showSym ? esc(P.sym(c, Tn, sev).show) : "·") + "</span>" +
        (tag ? '<span class="ptag">' + esc(tag) + "</span>" : "") + "</button>");
    });
    blocks.push('<div class="lanes" style="--n:' + per + '">' + grid.join("") + "</div>");
    }
    const tiles = blocks.join("");
    const n = rec.days[today()] || 0, sk = streak();
    el.innerHTML =
      '<div class="phead"><h2 class="mname">' + esc(P.keyName(Tn, prog.minor)) + "</h2>" +
      (cur.again ? '<span class="pill hot">Again</span>' : "") +
      (prefs.order === "circle" ? '<span class="pill">' + (ci + 1) + "/12</span>" : "") + "</div>" +
      '<div class="lanebox">' + tiles + "</div>" +
      seg([["rn", "Numerals"], ["sym", "Chords"]], "show", prefs.show, "Show") +
      '<div class="ctl"><button type="button" class="btn big quiet" data-pa="play" id="p-play"></button>' +
      '<button type="button" class="btn big" data-pa="next">' + ICON.next + "Next</button></div>" +
      '<div class="prate" role="group" aria-label="How it went">' +
      '<button type="button" class="chip r-rusty" data-rate="rusty">Rusty</button><button type="button" class="chip r-solid" data-rate="solid">Solid</button><button type="button" class="chip r-nailed" data-rate="nailed">Nailed</button></div>' +
      '<div class="ctl2"><button type="button" class="chip" data-pt="loop" aria-pressed="' + prefs.loop + '">Loop</button>' +
      '<button type="button" class="chip" data-pa="melody">Melody over it</button><span class="sp"></span>' +
      '<span class="pill">' + n + " today" + (sk > 1 ? " · " + sk + " days" : "") + "</span></div>";
    syncPlay();
  }
  function syncPlay() { const b = $("p-play"); if (b) b.innerHTML = Pl.on ? ICON.stop + "Stop" : ICON.play + "Play"; }

  // Note names stand out in the lines (G♯, B♭, C𝄪), chord names don't.
  const hiNotes = (t) => esc(t).replace(/(^|[\s(–])([A-G](?:𝄪|𝄫|♯|♭)?)(?![A-Za-z0-9°ø♯♭𝄪𝄫])/gu, '$1<b class="nn">$2</b>');
  function renderNotes() {
    const el = $("p-notes");
    if (!prog) { el.hidden = true; return; }
    el.hidden = false;
    const all = P.notes(prog, T(), prefs.sev), lines = prefs.show === "sym" ? all : all.slice(0, 1);
    const fns = prog.chords.map((c, i) => '<b class="' + (FN_CLS[c.fn] || "fn-out") + (c.fn === "SD" ? " to-" + target(prog.chords, i) : "") + '">' + esc(c.fn) + "</b>").join(" → ");
    el.innerHTML = '<ul class="plines"><li><span class="k">Shape</span><span class="pshape">' + fns + "</span></li>" +
      lines.map((l) => '<li><span class="k">' + esc(l.b) + "</span><span>" + hiNotes(l.t) + "</span></li>").join("") +
      (prefs.show === "sym" || all.length < 2 ? "" : '<li class="hint"><span class="k">Notes</span><span>shown with Chords</span></li>') + "</ul>";
  }

  function renderSet() {
    const el = $("p-set"), open = prefs.set;
    let h = '<button type="button" class="hd" data-pa="set" aria-expanded="' + open + '"><span class="t">Settings</span>' + ICON.chev + "</button>";
    if (open) {
      const allOn = MOVES.every((m) => prefs.inc[m[0]]);
      h += fld("Keys", seg([["maj", "Major"], ["min", "Minor"], ["both", "Both"]], "keys", prefs.keys, "Keys")) +
        fld("Order", seg([["circle", "Circle"], ["random", "Random"], ["one", "One key"]], "order", prefs.order, "Order")) +
        (prefs.order === "one" ? fld("Key", '<select class="vsel" data-pf="fixed" aria-label="Key">' + KEY_NAMES.map((k, i) => '<option value="' + i + '"' + (i === prefs.fixed ? " selected" : "") + ">" + k + "</option>").join("") + "</select>") : "") +
        '<div class="fld stack"><span class="lbl">Moves</span><div class="chips">' +
        MOVES.map((m) => '<button type="button" class="chip" data-pm="' + m[0] + '" aria-pressed="' + prefs.inc[m[0]] + '">' + m[1] + "</button>").join("") +
        '<button type="button" class="chip" data-pm="all" aria-pressed="' + allOn + '">All</button></div></div>' +
        fld("Chords", seg([["0", "Triads"], ["1", "7ths"]], "sev", prefs.sev ? "1" : "0", "Chords")) +
        fld("Length", seg([["4", "4"], ["6", "6"], ["8", "8"]], "len", prefs.len, "Length")) +
        fld("Beats", seg([["2", "2 per chord"], ["4", "4 per chord"]], "beats", prefs.beats, "Beats per chord")) +
        '<div class="fld"><span class="lbl">Tempo</span><div class="trow"><input type="range" id="p-tempo" min="40" max="200" step="1" value="' + prefs.tempo + '" aria-label="Tempo"><b id="p-tempo-v">' + prefs.tempo + "</b></div></div>" +
        fld("Sound", seg([["guitar", "Guitar"], ["piano", "Piano"], ["synth", "Synth"]], "sound", prefs.sound, "Sound"));
    }
    el.innerHTML = h;
  }
  const renderAll = () => { renderPlayer(); renderNotes(); renderSet(); };

  /* ---------- rating: counts the day, logs it, keeps the rusty ones to bring back ---------- */
  function rate(r) {
    if (!prog) return;
    const sig = cur.sig, d = today();
    rec.days[d] = (rec.days[d] || 0) + 1;
    const keys = Object.keys(rec.days).sort(); while (keys.length > 400) delete rec.days[keys.shift()];
    rec.rusty = rec.rusty.filter((s) => s !== sig);
    if (r === "rusty") rec.rusty.push(sig);
    rec.rusty = rec.rusty.slice(-30);
    if (window.MusicLog) MusicLog.event("melody", "Progressions · " + P.keyName(T(), prog.minor) + " · " + prog.chords.map((c, i) => P.label(c, prefs.sev, prog.chords[i + 1])).join(" ") + " · " + r[0].toUpperCase() + r.slice(1));
    stop(); next(); renderAll(); play();
  }

  /* ---------- events ---------- */
  pv.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const a = b.dataset.pa;
    if (b.dataset.ci !== undefined) { tapChord(+b.dataset.ci); return; }
    if (a === "next") { stop(); next(); renderAll(); play(); }
    else if (a === "play") { if (Pl.on) stop(); else play(); }
    else if (a === "set") { prefs.set = !prefs.set; save(); renderSet(); }
    else if (a === "melody") {
      if (!prog || !window.MelodyApp || !window.MelodyApp.useProgression) return;
      stop();
      const text = "| " + prog.chords.map((c, i) => P.label(c, prefs.sev, prog.chords[i + 1])).join(" | ") + " |";
      showTab("melody");
      window.MelodyApp.useProgression(text, cur.pc, prog.minor);
      window.scrollTo(0, 0);
    }
    else if (b.dataset.rate) rate(b.dataset.rate);
    else if (b.dataset.pt === "loop") { prefs.loop = !prefs.loop; save(); b.setAttribute("aria-pressed", String(prefs.loop)); }
    else if (b.dataset.pm) {
      const m = b.dataset.pm;
      if (m === "all") { const on = !MOVES.every((x) => prefs.inc[x[0]]); MOVES.forEach((x) => { prefs.inc[x[0]] = on; }); }
      else prefs.inc[m] = !prefs.inc[m];
      save(); renderSet();
    }
    else if (b.dataset.ps) {
      const k = b.dataset.ps, v = b.dataset.v;
      if (k === "show") { prefs.show = v; save(); renderPlayer(); renderNotes(); return; }
      if (k === "sev") prefs.sev = v === "1"; else if (k === "len" || k === "beats") prefs[k] = +v; else prefs[k] = v;
      prefs = cleanPrefs(prefs); save();
      if (k === "sound" && Snd()) Snd().load(prefs.sound);
      renderSet();
      if (k === "sev") { renderPlayer(); renderNotes(); if (Pl.on) play(); }
      if (k === "beats" && Pl.on) play();
    }
  });
  pv.addEventListener("change", (e) => { if (e.target.dataset.pf === "fixed") { prefs.fixed = +e.target.value; save(); } });
  pv.addEventListener("input", (e) => {
    if (e.target.id === "p-tempo") { prefs.tempo = Math.round(+e.target.value); $("p-tempo-v").textContent = prefs.tempo; save(); }
  });
  pv.addEventListener("change", (e) => { if (e.target.id === "p-tempo" && Pl.on) play(); });

  /* ---------- Melody | Progressions ---------- */
  const modes = $("modes");
  function showTab(t) {
    t = t === "prog" ? "prog" : "melody";
    lsSet(TAB, t);
    modes.innerHTML = '<div class="seg" role="tablist" aria-label="Page">' + [["melody", "Melody"], ["prog", "Progressions"]].map((x) => '<button type="button" class="sg" role="tab" data-tab2="' + x[0] + '" aria-pressed="' + (t === x[0]) + '" aria-selected="' + (t === x[0]) + '">' + x[1] + "</button>").join("") + "</div>";
    $("view").hidden = t !== "melody";
    pv.hidden = t !== "prog";
    if (t === "prog") { if (window.MelodyApp && window.MelodyApp.stop) window.MelodyApp.stop(); renderAll(); }
    else stop();
  }
  modes.addEventListener("click", (e) => { const b = e.target.closest("[data-tab2]"); if (b) showTab(b.dataset.tab2); });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") stop(); });
  window.addEventListener("pagehide", stop);
  window.MelodyRoutine = { stop: stop };

  showTab(/progress/i.test(location.hash) ? "prog" : lsGet(TAB) === "prog" ? "prog" : "melody");
})();
