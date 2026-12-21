/* Multitrack UI: the strips, the tape, the transport and the sheets. All sound and saving is engine.js
   (window.Multitrack); this file shows it and passes taps on.

   One window. Where there is room (body.full) every knob is out; on a phone the strips show pan, level
   and the buttons, and tapping a strip's number opens that strip (or Echo, or Main) in the strips' place, with
   the tape and the transport still under it. */
(function () {
  "use strict";
  const M = window.Multitrack, S = M.S, P = M.P, K = window.MTDSP.K, { CH, SUB, NS } = window.MTTape;
  const $ = (id) => document.getElementById(id), song = () => S.song, body = document.body, rack = $("rack");
  const COLORS = ["#E0782B", "#2E7FD6", "#2F9E5B", "#B547C9", "#C9A21A", "#1BA3A3", "#6E6BE0", "#D2577F"];

  const I = (d, f) => '<svg viewBox="0 0 24 24" fill="' + (f ? "currentColor" : "none") + '" stroke="' + (f ? "none" : "currentColor") + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + "</svg>";
  const ICON = {
    play: I('<path d="M8 5.5v13a1 1 0 0 0 1.5.86l11-6.5a1 1 0 0 0 0-1.720l-11-6.500A1 1 0 0 0 8 5.500z"/>', 1),
    stop: I('<rect x="6" y="6" width="12" height="12" rx="2"/>', 1),
    start: I('<rect x="4.500" y="5.500" width="2.600" height="13" rx="1"/><path d="M19.500 6.500v11a1 1 0 0 1-1.560.830l-8.400-5.500a1 1 0 0 1 0-1.660l8.400-5.500a1 1 0 0 1 1.560.830z"/>', 1),
    back: I('<path d="M11.800 7v10a.900.900 0 0 1-1.420.740l-7-5a.900.900 0 0 1 0-1.480l7-5A.900.900 0 0 1 11.800 7zM21 7v10a.900.900 0 0 1-1.420.740l-7-5a.900.900 0 0 1 0-1.480l7-5A.900.900 0 0 1 21 7z"/>', 1),
    fwd: I('<path d="M12.200 7v10a.900.900 0 0 0 1.420.740l7-5a.900.900 0 0 0 0-1.480l-7-5A.900.900 0 0 0 12.200 7zM3 7v10a.900.900 0 0 0 1.420.740l7-5a.900.900 0 0 0 0-1.480l-7-5A.900.900 0 0 0 3 7z"/>', 1),
    x: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>',
    more: I('<circle cx="5" cy="12" r="1.900"/><circle cx="12" cy="12" r="1.900"/><circle cx="19" cy="12" r="1.900"/>', 1),
    trash: I('<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/>'),
    share: I('<path d="M12 15V3"/><path d="M7.500 7.500 12 3l4.500 4.500"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>'),
    down: I('<path d="M12 3v12"/><path d="M7.500 10.500 12 15l4.500-4.500"/><path d="M5 17v2a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2"/>'),
    plus: I('<path d="M12 5v14M5 12h14"/>'),
    file: I('<path d="M12 21V9"/><path d="M7.500 13.500 12 9l4.500 4.500"/><path d="M5 8V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3"/>'),
    merge: I('<path d="M5 4v4.500a4 4 0 0 0 4 4h6a4 4 0 0 1 4 4V20"/><path d="M19 4v3a5 5 0 0 1-5 5.500"/><path d="M15.500 17 19 20.500l3.500-3.500"/>')
  };

  /* ---------- helpers ---------- */
  function el(tag, attrs, html) { const e = document.createElement(tag); if (attrs) for (const k in attrs) { if (k === "class") e.className = attrs[k]; else e.setAttribute(k, attrs[k]); } if (html != null) e.innerHTML = html; return e; }
  const btn = (cls, html, fn, attrs) => { const b = el("button", Object.assign({ class: cls, type: "button" }, attrs), html); if (fn) b.addEventListener("click", fn); return b; };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  function text(e, t) { if (e._t !== t) { e._t = t; e.textContent = t; } }
  function put(e, k, v) { const n = "_" + k; if (e[n] !== v) { e[n] = v; e.style.setProperty(k, v); } }
  function clock(s, tenths) { s = Math.max(0, s || 0); if (!tenths) s = Math.floor(s); const m = Math.floor(s / 60), r = s - m * 60; return m + ":" + (r < 10 ? "0" : "") + (tenths ? (Math.floor(r * 10) / 10).toFixed(1) : r); }
  function fit(c) {
    const d = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight; if (!w || !h) return null;
    if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); }
    const g = c.getContext("2d"); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); return { g: g, w: w, h: h };
  }
  function hold(b, fn, first, every) {        // once, then over and over while held
    let a = 0, z = 0; const end = () => { clearTimeout(a); clearInterval(z); };
    b.addEventListener("pointerdown", (e) => { if (e.button) return; e.preventDefault(); b.focus({ preventScroll: true }); fn(0); let n = 0; a = setTimeout(() => { z = setInterval(() => fn(++n), every || 60); }, first || 380); });
    ["pointerup", "pointercancel", "pointerleave"].forEach((n) => b.addEventListener(n, end));
    b.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fn(0); } });
  }
  function twice(b, label, fn) {              // tap, then tap again to mean it
    const was = b.innerHTML; let t = 0;
    const off = () => { clearTimeout(t); b.classList.remove("arm"); b.innerHTML = was; };
    b.addEventListener("click", () => { if (!b.classList.contains("arm")) { b.classList.add("arm"); if (label) b.textContent = label; t = setTimeout(off, 3000); } else { off(); fn(); } });
    return b;
  }
  const errEl = $("err");
  function showErr(msg) {                      // over the transport, or at the top of whatever sheet is open
    const sh = !$("scrim").hidden && $("scrim").querySelector(".sheet"), old = document.querySelector(".flash"); if (old) old.remove();
    clearTimeout(showErr.t); errEl.hidden = !msg || !!sh; errEl.textContent = msg || "";
    if (msg && sh) sh.firstChild.after(el("p", { class: "flash", role: "status" }, esc(msg)));
    if (msg) showErr.t = setTimeout(() => { errEl.hidden = true; const f = document.querySelector(".flash"); if (f) f.remove(); }, 5000);
  }

  /* ---------- knobs and faders ----------
     Drag up or right to turn up, anywhere on it; double-tap puts it back. The label shows the value while
     it turns. Arrow keys and the wheel work too. */
  const sgn = (v, d) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(d);
  const pc = (v) => String(Math.round(v * 100)), hz = (f) => f >= 1000 ? (f / 1000).toFixed(1) + " k" : Math.round(f) + " Hz";
  const DEFS = {
    lo: { name: "Low", min: -12, max: 12, def: 0, fmt: (v) => sgn(v, 1) + " dB", snap: 0.7 },
    mid: { name: "Mid", min: -12, max: 12, def: 0, fmt: (v) => sgn(v, 1) + " dB", snap: 0.7 },
    hi: { name: "High", min: -12, max: 12, def: 0, fmt: (v) => sgn(v, 1) + " dB", snap: 0.7 },
    cut: { name: "Low cut", min: 0, max: 1, def: 0, fmt: (v) => v > 0.01 ? hz(K.cut(v)) : "Off" },
    frq: { name: "Freq", min: 0, max: 1, def: 0.45, fmt: (v) => hz(K.frq(v)) },
    drv: { name: "Drive", min: 0, max: 1, def: 0, fmt: pc },
    cmp: { name: "Comp", min: 0, max: 1, def: 0, fmt: pc },
    snd: { name: "Echo", min: 0, max: 1, def: 0, fmt: pc },
    pan: { name: "Pan", min: -1, max: 1, def: 0, fmt: (v) => Math.abs(v) < 0.005 ? "C" : (v < 0 ? "L " : "R ") + Math.round(Math.abs(v) * 100), snap: 0.06 },
    vol: { name: "Level", min: 0, max: 1, def: 0.75, fmt: (v) => { const g = K.fader(v); return g ? sgn(20 * Math.log10(g), 1) + " dB" : "Off"; }, snap: 0.012 },
    time: { name: "Time", min: 0, max: 1, def: 0.55, fmt: (v) => Math.round(K.time(v) * 1000) + " ms" },
    fb: { name: "Repeat", min: 0, max: 1, def: 0.35, fmt: pc },
    echo: { name: "Echo", min: 0, max: 1, def: 0.6, fmt: pc },
    spring: { name: "Spring", min: 0, max: 1, def: 0.35, fmt: pc },
    push: { name: "Push", min: -12, max: 12, def: 0, fmt: (v) => sgn(v, 1) + " dB", snap: 0.6 },
    spd: { name: "Speed", min: -12, max: 12, def: 0, fmt: (v) => Math.abs(v) < 0.005 ? "1×" : sgn(v, 1) + " st", snap: 0.35 },
    wbl: { name: "Warble", min: 0, max: 1, def: 0.25, fmt: pc }
  };
  const A0 = -225, A1 = 45;                    // the sweep of a knob, in degrees from three o'clock
  const pt = (r, a) => { const x = a * Math.PI / 180; return (24 + r * Math.cos(x)).toFixed(2) + " " + (24 + r * Math.sin(x)).toFixed(2); };
  const arc = (a, b) => { if (b < a) { const t = a; a = b; b = t; } if (b - a < 0.6) return ""; return "M" + pt(20, a) + "A20 20 0 " + (b - a > 180 ? 1 : 0) + " 1 " + pt(20, b); };
  function control(e, d, get, set, draw) {    // what knobs and faders share: dragging, keys, wheel, double-tap
    let y0 = 0, x0 = 0, v0 = 0, last = 0, t = 0, moved = false;
    const span = d.max - d.min;
    const go = (v, snap) => { v = clamp(v, d.min, d.max); if (snap && d.snap && Math.abs(v - d.def) < d.snap) v = d.def; v = Math.round(v * 1000) / 1000; if (v !== get()) set(v); draw(); show(); };
    const show = () => { e.classList.add("turning"); clearTimeout(t); t = setTimeout(() => { e.classList.remove("turning"); draw(); }, 900); };
    e.addEventListener("pointerdown", (ev) => {
      if (ev.button) return;
      ev.preventDefault(); try { e.setPointerCapture(ev.pointerId); } catch (x) {}
      const now = performance.now();
      if (now - last < 320 && !moved) { last = 0; go(d.def); e._p = null; return; }
      last = now; moved = false; y0 = ev.clientY; x0 = ev.clientX; v0 = get(); e._p = ev.pointerId; show();
    });
    e.addEventListener("pointermove", (ev) => {
      if (e._p !== ev.pointerId) return;
      const dy = y0 - ev.clientY, dx = e._fader ? 0 : ev.clientX - x0;
      if (!moved && Math.abs(dy) + Math.abs(dx) < 3) return;
      moved = true;
      const travel = e._fader ? Math.max(60, e.clientHeight - 21) : 170, fine = ev.shiftKey ? 0.2 : 1;
      go(v0 + (dy + dx) / travel * span * fine, true);
    });
    ["pointerup", "pointercancel"].forEach((n) => e.addEventListener(n, (ev) => { if (e._p === ev.pointerId) e._p = null; }));
    e.addEventListener("wheel", (ev) => { ev.preventDefault(); go(get() - Math.sign(ev.deltaY || ev.deltaX) * span / (ev.shiftKey ? 400 : 80)); }, { passive: false });
    e.addEventListener("keydown", (ev) => {
      const k = ev.key, s = span / 50; let v = get();
      if (k === "ArrowUp" || k === "ArrowRight") v += s; else if (k === "ArrowDown" || k === "ArrowLeft") v -= s;
      else if (k === "PageUp") v += s * 5; else if (k === "PageDown") v -= s * 5; else if (k === "Home") v = d.min; else if (k === "End") v = d.max;
      else if (k === "Backspace" || k === "Delete") v = d.def; else return;
      ev.preventDefault(); ev.stopPropagation(); go(v);
    });
    e.setAttribute("role", "slider"); e.tabIndex = 0; e.setAttribute("aria-valuemin", d.min); e.setAttribute("aria-valuemax", d.max);
  }
  function knob(k, get, set, who) {
    const d = DEFS[k], e = el("div", { class: "knob", "data-k": k, "aria-label": (who ? who + " " : "") + d.name },
      '<svg viewBox="0 0 48 48" aria-hidden="true"><path class="kt" d="' + arc(A0, A1) + '"/><path class="kv"/><circle class="kb" cx="24" cy="24" r="14.500"/><path class="kp"/></svg><span></span>');
    const kv = e.querySelector(".kv"), kp = e.querySelector(".kp"), lab = e.querySelector("span"), zero = d.min < 0 ? 0 : d.min;
    const at = (v) => A0 + (v - d.min) / (d.max - d.min) * (A1 - A0);
    e.draw = () => {
      const v = get(), a = at(v);
      if (e._v !== v) { e._v = v; kv.setAttribute("d", arc(at(zero), a)); kp.setAttribute("d", "M" + pt(5.5, a) + "L" + pt(13.5, a)); e.setAttribute("aria-valuenow", v); e.setAttribute("aria-valuetext", d.fmt(v)); }
      text(lab, e.classList.contains("turning") ? d.fmt(v) : d.name);
    };
    control(e, d, get, set, e.draw); e.draw();
    return e;
  }
  function fader(e, k, get, set, who) {
    const d = DEFS[k]; e._fader = true; e.setAttribute("aria-label", (who ? who + " " : "") + d.name); e.setAttribute("aria-orientation", "vertical");
    e.innerHTML = '<div class="cap"></div><output></output>';
    const out = e.querySelector("output");
    e.draw = () => { const v = get(); put(e, "--v", String(v)); text(out, d.fmt(v)); if (e._v !== v) { e._v = v; e.setAttribute("aria-valuenow", v); e.setAttribute("aria-valuetext", d.fmt(v)); } };
    control(e, d, get, set, e.draw); e.draw();
    return e;
  }

  /* ---------- meters ---------- */
  function Meter(root) {                       // bars with a mark that stays at the loudest for a moment
    const c = Array.from(root.querySelectorAll("i")).map((i) => ({ b: i.firstElementChild, em: i.firstElementChild.firstElementChild, u: i.lastElementChild, v: 0, h: 0, t: 0 }));
    return (vals, now) => c.forEach((x, i) => {
      const db = 20 * Math.log10(Math.max(1e-6, vals[i] || 0)), v = clamp((db + 51) / 54, 0, 1);
      x.v = v > x.v ? v : Math.max(v, x.v - 0.022);
      if (x.v >= x.h) { x.h = x.v; x.t = now; } else if (now - x.t > 900) x.h = Math.max(x.v, x.h - 0.012);
      const s = x.v < 0.004 ? "102" : ((1 - x.v) * 100).toFixed(1), u = ((1 - x.h) * 100).toFixed(1);
      if (x.s !== s) { x.s = s; x.b.style.transform = "translateY(" + s + "%)"; x.em.style.transform = "translateY(-" + s + "%)"; }
      if (x.us !== u) { x.us = u; x.u.style.transform = "translateY(" + u + "%)"; x.u.style.opacity = x.h > 0.01 ? "1" : "0"; }
    });
  }

  /* ---------- the strips ---------- */
  const strips = [];
  const ORDER = ["lo", "mid", "hi", "cut", "frq", "drv", "cmp", "snd", "pan"];
  function makeStrip(t) {
    const e = el("section", { class: "strip", "aria-label": "Track " + (t + 1) });
    const get = (k) => () => song().tracks[t].k[k], set = (k) => (v) => M.knob(t, k, v), who = "Track " + (t + 1);
    const head = btn("s-head", "<b>" + (t + 1) + "</b><span></span>", () => { if (body.classList.contains("full")) trackSheet(t); else open(page === t ? "mix" : t); });
    const knobs = el("div", { class: "knobs" }), ks = ORDER.map((k) => knobs.appendChild(knob(k, get(k), set(k), who)));
    const main = el("div", { class: "s-main" }), f = fader(el("div", { class: "fader" }), "vol", get("vol"), set("vol"), who), m = el("div", { class: "meter", "aria-hidden": "true" }, "<i><b><em></em></b><u></u></i><i><b><em></em></b><u></u></i>");
    main.appendChild(f); main.appendChild(m);
    const bs = el("div", { class: "btns" });
    const r = btn("r", "<i></i>", () => M.arm(t, !S.arm[t]), { "aria-label": "Record track " + (t + 1) });
    const mu = btn("m", "M", () => M.flag(t, "mute", !song().tracks[t].mute), { "aria-label": "Mute track " + (t + 1) });
    const so = btn("s", "S", () => M.flag(t, "solo", !song().tracks[t].solo), { "aria-label": "Solo track " + (t + 1) });
    [r, mu, so].forEach((b) => bs.appendChild(b));
    [head, knobs, main, bs].forEach((x) => e.appendChild(x));
    e.style.setProperty("--c", COLORS[t]);
    rack.insertBefore(e, $("echo"));
    return { e: e, t: t, name: head.lastElementChild, head: head, ks: ks, f: f, r: r, m: mu, s: so, vu: Meter(m), redraw() { ks.forEach((k) => k.draw()); f.draw(); } };
  }
  for (let t = 0; t < 8; t++) strips.push(makeStrip(t));

  /* echo and main */
  const EK = ["time", "fb", "echo", "spring"].map((k) => $("echo-knobs").appendChild(knob(k, () => song().echo[k], (v) => M.echo(k, v), "Echo")));
  const heads = ["h1", "h2", "h3"].map((k, i) => $("heads").appendChild(btn("", String(i + 1), () => { M.echo(k, song().echo[k] ? 0 : 1); drawHeads(); }, { "aria-label": "Head " + (i + 1) })));
  const drawHeads = () => heads.forEach((b, i) => b.setAttribute("aria-pressed", String(!!song().echo["h" + (i + 1)])));
  const MK = ["push", "spd", "wbl"].map((k) => $("main-knobs").appendChild(knob(k, () => song().main[k], (v) => M.main(k, v), "Main")));
  const MF = fader($("main-fader"), "vol", () => song().main.vol, (v) => M.main("vol", v), "Main");
  const mainVu = Meter($("main-meter")), lean = $("main-meter").querySelector("s b");
  $("mixrec").addEventListener("click", () => M.recordMix());

  /* ---------- pages: the mixer, or one strip, the echo or the master ---------- */
  let page = "mix", bank = 0;
  function open(p) { page = p; if (typeof p === "number") bank = p >= 4 ? 1 : 0; layout(); }
  function layout() {
    const n = song().n, w = rack.clientWidth || window.innerWidth, full = window.innerWidth >= (n + 2.6) * 104 && window.innerHeight >= 600;
    if (full) page = "mix";
    body.classList.toggle("full", full);
    const all = full || w >= 600 || n === 4, from = all ? 0 : bank * 4, to = all ? n : from + 4;
    rack.style.setProperty("--cols", String(to - from));
    rack.dataset.page = page;
    rack.classList.toggle("paged", page !== "mix");
    strips.forEach((s, t) => { s.e.hidden = page === "mix" ? t < from || t >= to : t !== page; s.e.classList.toggle("on", t === page); });
    ["echo", "main"].forEach((k) => { $(k === "main" ? "mains" : k).classList.toggle("on", page === k); $(k + "-chip").setAttribute("aria-pressed", String(page === k)); });
    $("bank").hidden = all; $("bank").textContent = bank ? "1–4" : "5–8";
    const pg = $("pager"); pg.hidden = page === "mix"; pg.innerHTML = "";
    if (page !== "mix") {
      const a = typeof page === "number" && !all ? Math.floor(page / 4) * 4 : from;
      for (let t = a; t < a + (all ? n : 4); t++) pg.appendChild(btn("", String(t + 1), () => open(page === t ? "mix" : t), { "aria-pressed": String(page === t), "aria-label": "Track " + (t + 1) }));
      pg.appendChild(el("span", { class: "sp" }, typeof page === "number" ? esc(song().tracks[page].name) : ""));
      if (typeof page === "number") pg.appendChild(btn("rnd", ICON.more, () => trackSheet(page), { "aria-label": "Name, input, import, merge, clear" }));
      pg.appendChild(btn("rnd", ICON.x, () => open("mix"), { "aria-label": "Back to the mixer" }));
    }
    $("tape").style.setProperty("--reel", full ? Math.max(5.5, n * 1.15 + 1) + "rem" : "");
    waveKey = ""; redraw();
  }
  $("bank").addEventListener("click", () => { bank = bank ? 0 : 1; if (typeof page === "number") page = "mix"; layout(); });
  $("echo-chip").addEventListener("click", () => open(page === "echo" ? "mix" : "echo"));
  $("main-chip").addEventListener("click", () => open(page === "main" ? "mix" : "main"));
  $("main-open").addEventListener("click", () => open("main"));

  function redraw() {
    const d = song();
    strips.forEach((s, t) => {
      const x = d.tracks[t], solo = d.tracks.some((y, i) => i < d.n && y.solo);
      text(s.name, x.name); s.redraw();
      s.r.setAttribute("aria-pressed", String(S.arm[t])); s.m.setAttribute("aria-pressed", String(x.mute)); s.s.setAttribute("aria-pressed", String(x.solo));
      s.e.classList.toggle("armed", S.arm[t]); s.e.classList.toggle("quiet", solo ? !x.solo : x.mute);
    });
    EK.concat(MK).forEach((k) => k.draw()); MF.draw(); drawHeads();
    text($("song-name"), d.name || (M.linked() || {}).name || "New song");
    $("loop-chip").setAttribute("aria-pressed", String(d.loop.on)); $("start").classList.toggle("loop", d.loop.on);
    $("click-chip").innerHTML = "Click" + (d.click.on ? " " + d.click.bpm : ""); $("click-chip").setAttribute("aria-pressed", String(d.click.on));
    drawBeat();
  }

  /* ---------- transport ---------- */
  $("start").innerHTML = ICON.start; $("back").innerHTML = ICON.back; $("fwd").innerHTML = ICON.fwd; $("play").innerHTML = ICON.play;
  (function () {                               // tap: back to the start. Hold: loop a section
    const b = $("start"); let t = 0, held = false;
    b.addEventListener("pointerdown", () => { held = false; t = setTimeout(() => { held = true; M.setLoop(!song().loop.on); }, 550); });
    ["pointerup", "pointercancel", "pointerleave"].forEach((n) => b.addEventListener(n, () => clearTimeout(t)));
    b.addEventListener("contextmenu", (e) => e.preventDefault());
    b.addEventListener("click", () => { if (held) { held = false; return; } M.home(); follow = true; });
  })();
  function jump(dir, n) {                      // a bar at a time with the click on, five seconds without; held, it winds
    const c = song().click.on, step = c ? M.bar() : 5 * song().sr;
    if (n) { M.locate(S.pos + dir * song().sr * Math.min(3, 0.3 + n * 0.05)); return; }
    let p = S.pos + dir * step;
    if (c) { const b = M.bar(), k = S.pos / b; p = (dir > 0 ? Math.floor(k + 1e-3) + 1 : Math.ceil(k - (S.rolling ? 0.25 : 1e-3)) - 1) * b; }
    M.locate(p);
  }
  hold($("back"), (n) => { follow = true; jump(-1, n); }, 420, 70); hold($("fwd"), (n) => { follow = true; jump(1, n); }, 420, 70);
  $("play").addEventListener("click", () => { showErr(""); follow = true; M.toggle(); });
  $("rec").addEventListener("click", () => { showErr(""); follow = true; M.rec(); });
  $("loop-chip").addEventListener("click", () => M.setLoop(!song().loop.on));
  $("click-chip").addEventListener("click", clickSheet);

  /* ---------- the tape ---------- */
  const reel = $("reel"), wave = $("wave"), live = $("live"), headEl = $("head"), band = $("band"), gA = $("grip-a"), gB = $("grip-b");
  let zoom = null, follow = true, waveKey = "";   // zoom: the stretch shown, {a, b} in samples; null is the whole song
  function span() {                            // what the tape shows, left to right
    const sr = song().sr, e = M.end(), least = song().click.on ? 4 * M.bar() : 10 * sr;
    if (zoom) return zoom;
    let b = Math.max(e, least); const p = S.gate ? S.pos : 0;
    if (S.gate || p > b) while (p > b * 0.94) b *= 1.5;
    if (song().loop.on) b = Math.max(b, song().loop.b * 1.02);
    return { a: 0, b: b };
  }
  function lanes() { return song().tracks.map((x, t) => t).slice(0, song().n); }
  function drawWave(v) {
    const roll = !body.classList.contains("still"), key = [v.a, v.b, reel.clientWidth, reel.clientHeight, S.pkv || 0, roll, song().click.on, song().click.bpm, song().click.beats, document.documentElement.dataset.theme, dark(), song().tracks.map((x) => x.mute + "" + x.solo + x.len).join()].join("|");
    if (key === waveKey) return; waveKey = key;
    const f = fit(wave); if (!f) { waveKey = ""; return; }
    const g = f.g, w = f.w, h = f.h, L = lanes(), top = 2, lh = (h - top * 2) / L.length, spp = (v.b - v.a) / w, ink = css("--muted"), line = css("--surface-3"), solo = song().tracks.some((x, t) => x.solo && t < song().n);
    if (song().click.on) {                     // bar lines
      const b = M.bar(); let s = 1; while (b * s / spp < 9) s *= 2;
      g.fillStyle = line;
      for (let k = Math.max(0, Math.ceil(v.a / (b * s))); k * b * s < v.b; k++) { const x = Math.round((k * b * s - v.a) / spp); g.globalAlpha = (k * s) % (4 * s) ? 0.55 : 1; g.fillRect(x, 0, 1, h); }
      g.globalAlpha = 1;
    }
    L.forEach((t, j) => {
      const pk = S.pk[t], mid = top + lh * (j + 0.5), hh = Math.max(1.5, lh * 0.46), x0 = song().tracks[t], off = solo ? !x0.solo : x0.mute;
      if (j) { g.fillStyle = line; g.globalAlpha = 0.5; g.fillRect(0, Math.round(top + lh * j), w, 1); g.globalAlpha = 1; }
      if (!pk.length) return;
      g.fillStyle = roll && !off ? tint(COLORS[t]) : ink; g.globalAlpha = off ? 0.3 : roll ? 1 : 0.8;
      const step = 3, bw = 2;
      for (let x = 0; x < w; x += step) {
        let i = Math.floor((v.a + x * spp) / SUB); const z = Math.max(i + 1, Math.floor((v.a + (x + step) * spp) / SUB)); let m = 0;
        for (; i < z; i++) { const c = pk[(i / NS) | 0]; if (c) { const q = c[i % NS]; if (q > m) m = q; } }
        if (m > 0) { const a = Math.max(0.6, Math.min(1, Math.pow(m, 0.6) * 1.1) * hh); g.fillRect(x, mid - a, bw, a * 2); }
      }
      g.globalAlpha = 1;
    });
  }
  /* What is being recorded, over the old: each new moment is added as it arrives, and all of it is drawn again
     only when the view moves. */
  let lKey = "", lAt = 0, lX = 0, lCol = -1, lMax = [];
  function drawLive(v) {
    if (!S.gate || !S.live.length) { if (lKey) { fit(live); lKey = ""; } return; }
    const key = [v.a, v.b, reel.clientWidth, reel.clientHeight, dark()].join(), w = live.clientWidth, h = live.clientHeight, k = w / (v.b - v.a);
    if (key !== lKey || S.live.length < lAt) { if (!fit(live)) return; lKey = key; lAt = 0; lCol = -1; lX = (S.live[0][0] - v.a) * k; }
    const g = live.getContext("2d"), L = lanes(), top = 2, lh = (h - top * 2) / L.length, hh = Math.max(1.5, lh * 0.46), red = css("--rec"), bg = css("--surface-2");
    for (; lAt < S.live.length; lAt++) {
      const q = S.live[lAt], x = (q[0] - v.a) * k, col = Math.floor(x / 3);
      if (col !== lCol) { lCol = col; lMax = []; }
      L.forEach((t, j) => {
        if (!S.arm[t]) return;
        const mid = top + lh * (j + 0.5), a = Math.max(0.6, Math.min(1, Math.pow(q[1][t], 0.6) * 1.1) * hh);
        if (x > lX) { g.fillStyle = bg; g.fillRect(lX, top + lh * j + 1, x - lX, lh - 1); }
        if (a > (lMax[t] || 0)) lMax[t] = a;
        g.fillStyle = red; g.fillRect(col * 3, mid - lMax[t], 2, lMax[t] * 2);
      });
      lX = Math.max(lX, x);
    }
  }
  const dark = () => { const t = document.documentElement.getAttribute("data-theme"); return t ? t === "dark" : matchMedia("(prefers-color-scheme: dark)").matches; };
  function tint(c) { if (!dark()) return c; const n = parseInt(c.slice(1), 16), up = (x) => Math.round(x + (255 - x) * 0.22); return "rgb(" + up(n >> 16) + " " + up((n >> 8) & 255) + " " + up(n & 255) + ")"; }

  // finger on the tape: drag the playhead, pinch to zoom, double-tap for the whole song
  const pts = new Map(); let pinch = null, tapT = 0;
  const at = (x, v) => { const r = reel.getBoundingClientRect(); return v.a + (x - r.left) / r.width * (v.b - v.a); };
  function setZoom(a, b) {
    const sr = song().sr, top = Math.max(M.end() * 1.05, 10 * sr, song().loop.on ? song().loop.b * 1.1 : 0), w = clamp(b - a, 1.5 * sr, top);
    a = clamp(a, 0, top - w); zoom = w >= top * 0.985 ? null : { a: a, b: a + w }; waveKey = "";
  }
  reel.addEventListener("pointerdown", (e) => {
    if (e.button || e.target.closest(".grip")) return;
    e.preventDefault(); reel.focus({ preventScroll: true }); try { reel.setPointerCapture(e.pointerId); } catch (x) {}
    pts.set(e.pointerId, e.clientX);
    if (pts.size === 2) { const x = Array.from(pts.values()), v = span(); pinch = { v: { a: v.a, b: v.b }, d: Math.max(24, Math.abs(x[0] - x[1])), m: at((x[0] + x[1]) / 2, v) }; return; }
    const now = performance.now(); if (now - tapT < 300) { zoom = null; waveKey = ""; } tapT = now;
    follow = true; M.locate(at(e.clientX, span()));
  });
  reel.addEventListener("pointermove", (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, e.clientX);
    if (pinch && pts.size >= 2) {
      const x = Array.from(pts.values()), r = reel.getBoundingClientRect(), d = Math.max(24, Math.abs(x[0] - x[1])), w = (pinch.v.b - pinch.v.a) * pinch.d / d, f = ((x[0] + x[1]) / 2 - r.left) / r.width;
      setZoom(pinch.m - f * w, pinch.m + (1 - f) * w); follow = false; return;
    }
    if (!pinch) M.locate(at(e.clientX, span()));
  });
  ["pointerup", "pointercancel"].forEach((n) => reel.addEventListener(n, (e) => { pts.delete(e.pointerId); if (!pts.size) pinch = null; }));
  reel.addEventListener("wheel", (e) => {
    e.preventDefault(); const v = span(), w = v.b - v.a;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { const d = e.deltaX / reel.clientWidth * w; setZoom(v.a + d, v.b + d); follow = false; return; }
    const m = at(e.clientX, v), k = Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.002)), f = (m - v.a) / w; setZoom(m - f * w * k, m + (1 - f) * w * k); follow = false;
  }, { passive: false });
  reel.addEventListener("keydown", (e) => { const s = song().click.on ? M.beat() : song().sr; if (e.key === "ArrowLeft") M.locate(S.pos - s); else if (e.key === "ArrowRight") M.locate(S.pos + s); else return; e.preventDefault(); e.stopPropagation(); });
  [[gA, "a"], [gB, "b"]].forEach(([g, k]) => {
    let id = null;
    const move = (p) => {
      const L = song().loop, least = 0.25 * song().sr, u = song().click.on ? M.bar() : 0;
      if (u) { const q = Math.round(p / u) * u; if (Math.abs(q - p) < (span().b - span().a) * 0.03 || u > (span().b - span().a) / 40) p = q; }
      if (k === "a") M.setLoop(true, clamp(p, 0, L.b - least), L.b); else M.setLoop(true, L.a, Math.max(L.a + least, p));
    };
    g.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); id = e.pointerId; g.focus({ preventScroll: true }); try { g.setPointerCapture(id); } catch (x) {} });
    g.addEventListener("pointermove", (e) => { if (e.pointerId === id) move(at(e.clientX, span())); });
    ["pointerup", "pointercancel"].forEach((n) => g.addEventListener(n, () => { id = null; }));
    g.addEventListener("keydown", (e) => { const s = song().click.on ? M.bar() : 0.1 * song().sr, L = song().loop; if (e.key === "ArrowLeft") move(L[k] - s); else if (e.key === "ArrowRight") move(L[k] + s); else return; e.preventDefault(); e.stopPropagation(); });
  });

  /* ---------- every frame ---------- */
  const nowEl = $("now"), bbEl = $("bb"), leftEl = $("left"), playB = $("play"), recB = $("rec"), recIn = $("rec-in"), zeros = [0, 0];
  let lastPlay = null, lastRec = "";
  function frame(t) {
    requestAnimationFrame(frame);
    if (document.hidden) return;
    const v = M.view(), d = song(), roll = v.rolling, stale = v.idle;
    if (!roll && stale && waveKey && !pts.size && t - (frame.at || 0) < 200) return;     // nothing moving: five looks a second are plenty
    frame.at = t;
    if (body.classList.contains("still") === (roll && v.count === 0)) { body.classList.toggle("still", !(roll && v.count === 0)); waveKey = ""; }
    body.classList.toggle("recording", v.gate);
    // where it shows, and following the playhead when zoomed in
    let sp = span();
    if (zoom && roll && follow && (v.pos > zoom.b - (zoom.b - zoom.a) * 0.06 || v.pos < zoom.a)) { const w = zoom.b - zoom.a; setZoom(v.pos - w * 0.08, v.pos + w * 0.92); sp = span(); }
    drawWave(sp); drawLive(sp);
    const k = 100 / (sp.b - sp.a), x = (v.pos - sp.a) * k;
    headEl.style.transform = "translateX(" + (x / 100 * reel.clientWidth).toFixed(1) + "px)"; headEl.style.opacity = x < -0.5 || x > 100.5 ? "0" : "1";
    const on = d.loop.on; band.hidden = !on; gA.hidden = gB.hidden = !on;
    if (on) {
      const a = (d.loop.a - sp.a) * k, b = (d.loop.b - sp.a) * k;
      band.style.left = clamp(a, 0, 100) + "%"; band.style.width = clamp(b, 0, 100) - clamp(a, 0, 100) + "%";
      gA.style.left = a + "%"; gB.style.left = b + "%"; gA.style.visibility = a < -1 || a > 101 ? "hidden" : ""; gB.style.visibility = b < -1 || b > 101 ? "hidden" : "";
    }
    const e = M.end() / v.sr, p = v.pos / v.sr;
    text(nowEl, clock(p, true)); text(leftEl, e ? "−" + clock(Math.max(0, Math.ceil(e - p - 0.05))) : "");
    const sec = Math.floor(p); if (sec !== frame.sec) { frame.sec = sec; reel.setAttribute("aria-valuenow", sec); reel.setAttribute("aria-valuemax", Math.ceil(Math.max(e, sp.b / v.sr))); reel.setAttribute("aria-valuetext", clock(p)); }
    text(bbEl, d.click.on ? (Math.floor(v.pos / M.bar() + 1e-4) + 1) + "." + (Math.floor((v.pos / M.beat() + 1e-4) % d.click.beats) + 1) : "");
    // meters: an armed track shows what is coming in
    for (let i = 0; i < d.n; i++) { const s = strips[i]; if (s.e.hidden) continue; const m = v.v, a = S.arm[i] && v.mic && (!roll || v.gate || v.count) ? M.level(i, m) : -1; s.vu(stale ? zeros : a >= 0 ? [a, a] : [m[i * 2], m[i * 2 + 1]], t); }
    mainVu(stale ? zeros : [v.v[24], v.v[25]], t);
    const l = stale ? 0 : clamp(-v.v[26] / 14, 0, 1); frame.l = l > (frame.l || 0) ? l : (frame.l || 0) * 0.92 + l * 0.08; lean.style.transform = "scaleY(" + (frame.l < 0.004 ? 0 : frame.l.toFixed(3)) + ")";
    // buttons
    if (roll !== lastPlay) { lastPlay = roll; playB.innerHTML = roll ? ICON.stop : ICON.play; playB.setAttribute("aria-label", roll ? "Stop" : "Play"); }
    const r = v.gate ? "live" : v.waiting ? "wait" : "";
    if (r !== lastRec) { lastRec = r; recB.className = "rec " + r; recB.setAttribute("aria-label", v.gate ? "Stop recording" : v.waiting ? "Cancel" : "Record"); }
    text(recIn, v.waiting ? String(v.count) : "");
  }

  /* ---------- keys ----------
     Space plays and stops, R records, 1 to 8 arm a track, L loops, K the click, Home goes back to the start.
     A page-turner pedal: page down records, page up plays and stops. */
  document.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const g = e.target, k = e.key;
    if (k === "Escape") { if (!$("scrim").hidden) closeSheet(); else if (page !== "mix") open("mix"); return; }
    if (!$("scrim").hidden || (g && /^(INPUT|SELECT|TEXTAREA)$/.test(g.tagName))) return;
    if (document.querySelector(".ma-root:not([hidden])")) return;
    let hit = true;
    if (k === " ") { if (!e.repeat) { follow = true; M.toggle(); } } else if (k === "r" || k === "R" || k === "PageDown") { if (!e.repeat) { follow = true; M.rec(); } } else if (k === "PageUp") M.toggle();
    else if (k >= "1" && k <= "8" && +k <= song().n) M.arm(+k - 1, !S.arm[+k - 1]);
    else if (k === "l" || k === "L") M.setLoop(!song().loop.on); else if (k === "k" || k === "K") M.setClick({ on: !song().click.on });
    else if (k === "Home" || k === "Enter" && g === body) M.home(); else if (k === "ArrowLeft") jump(-1); else if (k === "ArrowRight") jump(1); else hit = false;
    if (hit) e.preventDefault();
  });

  /* ---------- sheets ---------- */
  const scrim = $("scrim"); let opener = null, onClose = null;
  function sheet(title, build, close) {
    closeSheet(true); opener = document.activeElement; onClose = close || null; scrim.innerHTML = "";
    const sh = el("div", { class: "sheet", role: "dialog", "aria-modal": "true", "aria-label": title, tabindex: "-1" }), hd = el("div", { class: "sheet-head" }, "<h2>" + esc(title) + "</h2>");
    hd.appendChild(btn("x-btn", ICON.x, () => closeSheet(), { "aria-label": "Close" })); sh.appendChild(hd);
    build(sh); scrim.appendChild(sh); scrim.hidden = false; sh.focus({ preventScroll: true });
    return sh;
  }
  function closeSheet(quiet) {
    if (scrim.hidden) return;
    if (scrim.contains(document.activeElement)) document.activeElement.blur();      // a name still being typed is kept
    const f = onClose; onClose = null; scrim.hidden = true; scrim.innerHTML = "";
    if (f) f(); if (!quiet && opener && opener.focus && opener.isConnected) opener.focus({ preventScroll: true });
  }
  scrim.addEventListener("click", (e) => { if (e.target === scrim) closeSheet(); });
  function grp(sh, title) { const g = el("div", { class: "grp" }); if (title) g.appendChild(el("h3", null, esc(title))); sh.appendChild(g); return g; }
  function seg(items, cur, fn, label, even) {
    const box = el("div", { class: "seg" + (even ? " even" : ""), role: "radiogroup", "aria-label": label || "" });
    const draw = (v) => { box.innerHTML = ""; items.forEach((it) => box.appendChild(btn("chip", esc(it[1]), () => { draw(it[0]); fn(it[0]); }, { role: "radio", "aria-checked": String(it[0] === v) }))); };
    draw(cur); return box;
  }
  function sw(label, on, fn) {
    const row = el("div", { class: "sw-row" }), id = "s" + Math.random().toString(36).slice(2, 7); row.innerHTML = '<span id="' + id + '">' + esc(label) + "</span>";
    const b = btn("sw", "", () => { const v = b.getAttribute("aria-checked") !== "true"; b.setAttribute("aria-checked", String(v)); fn(v); }, { role: "switch", "aria-checked": String(!!on), "aria-labelledby": id });
    row.appendChild(b); row.set = (v) => b.setAttribute("aria-checked", String(!!v)); return row;
  }
  function range(label, min, max, val, fmt, fn) {
    const w = el("div"), id = "r" + Math.random().toString(36).slice(2, 7), lb = el("div", { class: "lbl" }, '<label for="' + id + '">' + label + "</label><output>" + fmt(val) + "</output>"), r = el("input", { class: "range", id: id, type: "range", min: min, max: max, step: 1, value: val });
    r.addEventListener("input", () => { lb.querySelector("output").textContent = fmt(+r.value); fn(+r.value); }); w.appendChild(lb); w.appendChild(r); return w;
  }
  function field(val, label, fn, max) { const f = el("input", { class: "field", type: "text", maxlength: max || 60, "aria-label": label, enterkeyhint: "done", autocomplete: "off" }); f.value = val; f.addEventListener("change", () => fn(f.value)); f.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); f.blur(); } }); return f; }

  /* tempo: the same controls in the click sheet and on the big desk */
  const taps = [];
  function tap() {
    const n = performance.now(); if (taps.length && n - taps[taps.length - 1] > 2000) taps.length = 0;
    taps.push(n); if (taps.length > 8) taps.shift();
    if (taps.length > 1) M.setClick({ bpm: clamp(Math.round(60000 * (taps.length - 1) / (n - taps[0])), 40, 240) });
  }
  function tempo() {
    const row = el("div", { class: "tempo" }), inp = el("input", { class: "bpm", type: "text", inputmode: "numeric", pattern: "[0-9]*", maxlength: 3, "aria-label": "Beats a minute" }), step = (d) => () => M.setClick({ bpm: clamp(song().click.bpm + d, 40, 240) });
    const a = btn("mini", "−", null, { "aria-label": "Slower" }), b = btn("mini", "+", null, { "aria-label": "Faster" }); hold(a, step(-1)); hold(b, step(1));
    inp.addEventListener("change", () => { const v = parseInt(inp.value, 10); if (v) M.setClick({ bpm: clamp(v, 40, 240) }); inp.value = song().click.bpm; });
    inp.addEventListener("focus", () => inp.select()); inp.addEventListener("keydown", (e) => { if (e.key === "Enter") inp.blur(); });
    row.appendChild(a); row.appendChild(inp); row.appendChild(b);
    row.draw = () => { if (document.activeElement !== inp) inp.value = song().click.bpm; }; row.draw(); return row;
  }
  const beatBox = $("beat-in"), bigTempo = tempo(), bigTwo = el("div", { class: "two" }), bigOn = btn("chip", "On", () => M.setClick({ on: !song().click.on })), bigTap = btn("chip", "Tap", tap), bigMore = btn("chip", "", clickSheet, { "aria-label": "Beats and count-in" });
  bigTwo.appendChild(bigOn); bigTwo.appendChild(bigTap); beatBox.appendChild(bigTempo); beatBox.appendChild(bigTwo); beatBox.appendChild(bigMore);
  const SIG = [[3, "3/4"], [4, "4/4"], [5, "5/4"], [6, "6/8"], [7, "7/8"]];
  function drawBeat() { bigTempo.draw(); bigOn.setAttribute("aria-pressed", String(song().click.on)); text(bigOn, song().click.on ? "On" : "Off"); text(bigMore, (SIG.find((s) => s[0] === song().click.beats) || SIG[1])[1] + " · " + (P.pre ? P.pre + (P.pre > 1 ? " bars in" : " bar in") : "no count")); }
  function clickSheet() {
    let quiet = null;
    sheet("Click", (sh) => {
      const g = grp(sh), t = tempo(), on = sw("While playing", song().click.on, (v) => M.setClick({ on: v }));
      let hear = false; const two = el("div", { class: "two" }), ear = btn("btn", "Listen", () => { hear = !hear; M.hearClick(hear); ear.setAttribute("aria-pressed", String(hear)); ear.textContent = hear ? "Stop" : "Listen"; });
      quiet = () => { if (hear) M.hearClick(false); };
      two.appendChild(ear); two.appendChild(btn("btn solid", "Tap", tap)); g.appendChild(on); g.appendChild(t); g.appendChild(two);
      g.appendChild(seg(SIG, song().click.beats, (v) => M.setClick({ beats: v }), "Beats in a bar", true));
      g.appendChild(range("Volume", 0, 100, P.clickVol, (v) => v + "%", (v) => M.setPref("clickVol", v)));
      const c = grp(sh, "Before recording"), how = seg([["click", "Count in"], ["song", "Play into it"]], P.preHow, (v) => { M.setPref("preHow", v); drawBeat(); }, "What plays first", true);
      c.appendChild(seg([[0, "Nothing"], [1, "1 bar"], [2, "2 bars"]], P.pre, (v) => { M.setPref("pre", v); how.hidden = !v; drawBeat(); }, "How long", true)); how.hidden = !P.pre; c.appendChild(how);
      sheetSync = () => { t.draw(); on.set(song().click.on); };
    }, () => { sheetSync = null; if (quiet) quiet(); });
  }
  let sheetSync = null;

  /* one track: its name, its input, and what can be done to it */
  const NAMES = ["Guitar", "Bass", "Keys", "Vocals", "Drums", "Synth"];
  function trackSheet(t) {
    const x = song().tracks[t];
    sheet("Track " + (t + 1), (sh) => {
      const g = grp(sh), f = field(x.name, "Name", (v) => M.nameTrack(t, v), 24); f.placeholder = "Name"; g.appendChild(f);
      const nm = el("div", { class: "seg" }); NAMES.forEach((n) => nm.appendChild(btn("chip sm", n, () => { f.value = n; M.nameTrack(t, n); }))); g.appendChild(nm);
      const mic = M.mic(), n = mic ? Math.min(8, mic.chans) : 1;
      if (n > 1) {
        const i = grp(sh, "Input"), it = []; for (let c = 1; c <= n; c++) it.push([String(c), String(c)]);
        for (let c = 1; c < n; c += 2) it.push([c + "+" + (c + 1), c + "+" + (c + 1)]);
        i.appendChild(seg(it, M.inputOf(t), (v) => M.setInput(t, v), "Input"));
      }
      const a = grp(sh), row = el("div", { class: "row" });
      row.appendChild(btn("btn", ICON.file + "Import", () => importSheet(t)));
      if (song().tracks.filter((y, i) => i < song().n && y.len).length) row.appendChild(btn("btn", ICON.merge + "Merge", () => mergeSheet(t)));
      if (x.len) row.appendChild(twice(btn("btn", ICON.trash + "Clear"), "Clear for good", () => { M.clear(t).then(() => closeSheet(), () => showErr("Couldn't clear it")); }));
      a.appendChild(row);
    });
  }
  function mergeSheet(t0) {
    const d = song(), full = d.tracks.map((x, t) => t).filter((t) => t < d.n && d.tracks[t].len), pick = {}; full.forEach((t) => { pick[t] = !d.tracks[t].mute; });
    let to = null, echo = true;
    sheet("Merge", (sh) => {
      const g = grp(sh, "From"), a = el("div", { class: "seg" }), h = grp(sh, "To"), b = el("div", { class: "seg", role: "radiogroup", "aria-label": "To" }), note = el("p", { class: "note" }), go = btn("btn solid", "Merge");
      const label = (t) => (t + 1) + (d.tracks[t].name ? " " + esc(d.tracks[t].name) : "");
      const draw = () => {
        const from = full.filter((t) => pick[t]), can = d.tracks.map((x, t) => t).filter((t) => t < d.n && (!d.tracks[t].len || pick[t]));
        if (to == null || can.indexOf(to) < 0) { const free = can.filter((t) => !d.tracks[t].len); to = free.length ? free[0] : from.length ? from[0] : null; }
        a.innerHTML = ""; full.forEach((t) => a.appendChild(btn("chip", label(t), () => { pick[t] = !pick[t]; draw(); }, { "aria-pressed": String(!!pick[t]) })));
        b.innerHTML = ""; can.forEach((t) => b.appendChild(btn("chip", label(t), () => { to = t; draw(); }, { role: "radio", "aria-checked": String(t === to) })));
        go.disabled = !from.length || to == null;
        const gone = from.filter((t) => t !== to).map((t) => t + 1);
        note.textContent = from.length ? "Printed to " + (to + 1) + " as it sounds." + (gone.length ? " " + gone.join(", ") + (gone.length > 1 ? " are" : " is") + " left empty." : "") : "";
      };
      g.appendChild(a); h.appendChild(b); const k = grp(sh); k.appendChild(sw("With its echo", echo, (v) => { echo = v; })); k.appendChild(note); k.appendChild(go); draw();
      go.addEventListener("click", () => { const from = full.filter((t) => pick[t]); working(k, go, M.merge(from, to, echo)).then(() => { closeSheet(); open("mix"); }, () => {}); });
    });
  }
  // a job under way: a bar in place of its button
  function working(box, b, job) {
    const p = el("div", { class: "prog", role: "progressbar" }, "<i></i>"); b.hidden = true; box.appendChild(p); progress = (v) => { p.firstChild.style.transform = "scaleX(" + v + ")"; };
    const end = () => { progress = null; p.remove(); b.hidden = false; };
    return job.then((r) => { end(); return r; }, (e) => { end(); showErr(e && e.user ? e.message : "That didn't work"); throw e; });
  }
  let progress = null;

  /* sound from files, or from Voice Memos */
  const file = $("file"); let fileFor = null;
  function memos() {                           // only looks: if Voice Memos has never been used, its database is left unmade
    return new Promise((res) => {
      const r = indexedDB.open("music-memos");
      r.onupgradeneeded = () => { r.transaction.abort(); }; r.onerror = (e) => { e.preventDefault(); res([]); };
      r.onsuccess = () => { const d = r.result; if (!d.objectStoreNames.contains("memos")) { d.close(); res([]); return; } const q = d.transaction("memos").objectStore("memos").getAll(); q.onsuccess = () => { d.close(); res((q.result || []).sort((a, b) => b.created - a.created)); }; q.onerror = () => { d.close(); res([]); }; };
    });
  }
  function importSheet(t) {
    sheet(t == null ? "Import" : "Import to track " + (t + 1), (sh) => {
      const g = grp(sh), b = btn("btn solid", ICON.file + "Choose files", () => { fileFor = { t: t, box: g, b: b }; file.value = ""; file.click(); }); g.appendChild(b);
      const say = []; if (t != null && song().tracks[t].len) say.push("Replaces what is on it."); if (S.pos > 0) say.push("Starts at " + clock(S.pos / song().sr, true) + ".");
      if (say.length) g.appendChild(el("p", { class: "note" }, say.join(" ")));
      memos().then((all) => {
        if (!all.length || !sh.isConnected) return;
        const m = grp(sh, "Voice Memos"), ul = el("ul", { class: "songs" }); m.appendChild(ul);
        all.slice(0, 30).forEach((x) => { const li = el("li", { class: "lp" }), o = btn("lp-open", '<span class="lp-t"><span class="lp-n">' + esc(x.name || "Memo") + '</span><span class="lp-m">' + clock(x.duration) + " · " + day(x.created) + "</span></span>", () => { const s = window.MusicSongs && MusicSongs.get("memos", x.id); if (s && !song().name && !M.linked()) M.link(s); bring([new File([x.blob], (x.name || "Memo") + ".wav", { type: x.blob.type || x.type })], t, g, b); }); li.appendChild(o); ul.appendChild(li); });
      });
    });
  }
  function bring(files, t, box, b) { return working(box, b, M.importFiles(files, t)).then(() => { closeSheet(); }, () => {}); }
  file.addEventListener("change", () => { if (file.files.length && fileFor) bring(file.files, fileFor.t, fileFor.box, fileFor.b); });
  const day = (ms) => new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  // files dropped on the window (on a computer)
  document.addEventListener("dragover", (e) => { if (e.dataTransfer && Array.from(e.dataTransfer.types).indexOf("Files") >= 0) e.preventDefault(); });
  document.addEventListener("drop", (e) => { const f = e.dataTransfer && e.dataTransfer.files; if (!f || !f.length) return; e.preventDefault(); importSheet(null); const g = scrim.querySelector(".grp"); bring(f, null, g, g.querySelector(".btn")); });

  /* songs */
  $("song-btn").addEventListener("click", songsSheet);
  function songsSheet() {
    sheet("Songs", (sh) => {
      const g = grp(sh), f = field(song().name, "Name", (v) => M.rename(v)); f.placeholder = "Name this song"; g.appendChild(f);
      if (window.MusicSongs) g.appendChild(MusicSongs.button("multitrack", song().id, { class: "btn song", get: M.linked, set: (s) => { M.link(s); f.value = song().name; } }));
      const n = el("div"), size = () => { n.innerHTML = ""; n.appendChild(seg([[4, "4 tracks"], [8, "8 tracks"]], song().n, (v) => { if (!M.setTracks(v)) { size(); showErr("Tracks 5 to 8 have sound on them"); } }, "Tracks", true)); };
      size(); g.appendChild(n);
      const row = el("div", { class: "row" }); g.appendChild(row);
      row.appendChild(btn("btn solid", ICON.plus + "New song", () => { M.newSong().then(() => { zoom = null; open("mix"); closeSheet(); }); }));
      row.appendChild(btn("btn", ICON.file + "Import", () => importSheet(null)));
      const l = grp(sh), ul = el("ul", { class: "songs", "aria-label": "Songs" }); l.appendChild(ul);
      M.flush().then(() => M.list()).then((all) => {
        if (!all.length) l.remove();
        all.forEach((d) => {
          const li = el("li", { class: "lp", "aria-current": String(d.id === song().id) }), used = d.tracks.filter((x) => x.len), secs = used.reduce((m, x) => Math.max(m, x.len), 0) / d.sr;
          const o = btn("lp-open", '<span class="lp-t"><span class="lp-n">' + esc(d.name || "Song") + '</span><span class="lp-m">' + esc(day(d.updated) + " · " + clock(secs) + " · " + used.length + (used.length === 1 ? " track" : " tracks")) + "</span></span>", () => { if (d.id === song().id) { closeSheet(); return; } M.open(d.id).then(() => { zoom = null; open("mix"); closeSheet(); }, () => showErr("Couldn't open it")); });
          const cv = el("canvas", { "aria-hidden": "true" }); o.appendChild(cv); li.appendChild(o);
          li.appendChild(twice(btn("x-btn", ICON.trash, null, { "aria-label": "Delete " + (d.name || "song") }), "", () => { M.remove(d.id).then(() => { li.remove(); if (d.id === song().id) closeSheet(); }); }));
          ul.appendChild(li);
          requestAnimationFrame(() => { const c = fit(cv); if (!c || !d.wave) return; const w = c.w / d.wave.length; c.g.fillStyle = css("--muted"); d.wave.forEach((v, i) => { const h = Math.max(1.5, v * (c.h - 2)); c.g.fillRect(i * w, (c.h - h) / 2, Math.max(1, w - 1), h); }); });
        });
      }).catch(() => { l.remove(); });
    });
  }

  /* share: the mix, the tracks, the whole song, and mixes recorded live */
  $("share-btn").addEventListener("click", shareSheet);
  const canShare = (fs) => { try { return matchMedia("(pointer: coarse)").matches && navigator.canShare && navigator.canShare({ files: fs }); } catch (e) { return false; } };
  function give(box, files) {                  // the phone's share sheet needs a fresh tap; a computer just downloads
    const fs = files.map((f) => new File([f.blob], f.name, { type: f.blob.type }));
    if (canShare(fs)) {
      const b = btn("btn solid", ICON.share + "Share " + esc(fs.length > 1 ? fs.length + " files" : fs[0].name), () => { navigator.share({ files: fs }).then(() => b.remove(), (e) => { if (e && e.name !== "AbortError") save(fs); }); });
      box.querySelectorAll(".ready").forEach((x) => x.remove()); b.classList.add("ready"); box.appendChild(b); return;
    }
    save(fs);
  }
  function save(fs) { fs.forEach((f, i) => setTimeout(() => { const u = URL.createObjectURL(f), a = el("a", { href: u, download: f.name }); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); }, i * 400)); }
  let how = "dry", player = null;
  function shareSheet() {
    const some = M.any(), coarse = matchMedia("(pointer: coarse)").matches;
    sheet("Share", (sh) => {
      const run = (g, row, job) => { if (S.busy) return; working(g, row, job).then((r) => give(g, r.files), () => {}); };
      if (some) {
        const a = grp(sh, "Mix"), r = el("div", { class: "row" }); r.appendChild(btn("btn", "WAV", () => run(a, r, M.exportMix("wav")))); a.appendChild(r);
        M.canM4a().then((ok) => { if (ok) r.appendChild(btn("btn", "M4A", () => run(a, r, M.exportMix("m4a")))); });
        const b = grp(sh, "Tracks"), s = el("div", { class: "row" }); b.appendChild(seg([["dry", "As recorded"], ["wet", "With their knobs"]], how, (v) => { how = v; }, "Tracks", true));
        s.appendChild(btn("btn", "WAV files", () => run(b, s, M.exportTracks(how, !coarse)))); b.appendChild(s);
        const c = grp(sh, "Whole song"), u = el("div", { class: "row" }); u.appendChild(btn("btn", "Song zip", () => run(c, u, M.exportSong()))); c.appendChild(u); c.appendChild(el("p", { class: "note" }, "Opens in Multitrack on another device"));
      } else sh.appendChild(el("p", { class: "note" }, "Nothing recorded yet"));
      const m = grp(sh, "Recorded mixes"), ul = el("ul", { class: "songs" }); m.appendChild(ul); m.hidden = true;
      const list = () => M.mixes().then((all) => {
        m.hidden = !all.length; ul.innerHTML = "";
        all.forEach((x) => {
          const li = el("li", { class: "lp" }), o = btn("lp-open", '<span class="lp-t"><span class="lp-n">' + esc(x.name) + '</span><span class="lp-m">' + clock(x.secs) + " · " + day(x.created) + "</span></span>", () => { if (player && player.id === x.id) { player.a.pause(); player = null; return; } if (player) player.a.pause(); M.halt(); const a = new Audio(URL.createObjectURL(x.blob)); player = { id: x.id, a: a }; a.play().catch(() => {}); });
          o.insertAdjacentHTML("afterbegin", ICON.play); o.firstChild.style.cssText = "width:1.25rem;height:1.25rem;flex:none";
          li.appendChild(o); li.appendChild(btn("x-btn", coarse ? ICON.share : ICON.down, () => { const f = [new File([x.blob], x.name.replace(/[\\/:*?"<>|&#%']+/g, " ") + ".wav", { type: "audio/wav" })]; if (canShare(f)) navigator.share({ files: f }).catch(() => {}); else save(f); }, { "aria-label": "Share " + x.name }));
          li.appendChild(twice(btn("x-btn", ICON.trash, null, { "aria-label": "Delete " + x.name }), "", () => { M.deleteMix(x.id).then(list); })); ul.appendChild(li);
        });
      }).catch(() => {});
      list();
    }, () => { if (player) { player.a.pause(); player = null; } });
  }

  /* settings */
  $("set-btn").addEventListener("click", settings);
  function latRow(g) {
    const lat = el("div", { class: "lat" }), out = el("output"), a = btn("mini", "−", null, { "aria-label": "Less" }), b = btn("mini", "+", null, { "aria-label": "More" }), test = btn("btn solid", "Test"), note = el("p", { class: "note", role: "status" });
    const show = () => { out.textContent = Math.round(M.rtl() * 1000) + " ms"; }, step = (d) => () => { M.setLat(M.rtl() + d / 1000); show(); };
    hold(a, step(-1)); hold(b, step(1)); [a, out, b, test].forEach((x) => lat.appendChild(x)); g.appendChild(lat); g.appendChild(note); show();
    note.textContent = M.tested() ? "" : "Not tested on this input";
    test.addEventListener("click", () => {
      test.disabled = true; note.textContent = "Listening…";
      M.timing().then((r) => { test.disabled = false; show(); note.textContent = r.ok ? "Set to " + r.ms + " ms" : "Couldn't hear the ticks. Turn it up, hold a headphone to the mic, or set the number by hand."; if (r.ok && lat.done) lat.done(); }, (e) => { test.disabled = false; note.textContent = e && e.user ? e.message : "Mic unavailable"; });
    });
    return lat;
  }
  function settings() {
    sheet("Settings", (sh) => {
      let g = grp(sh, "Input"); const box = el("div"); g.appendChild(box);
      M.devices().then((ds) => { if (ds.length < 2 || !box.isConnected) return; const s = el("select", { class: "field", "aria-label": "Input" }); s.innerHTML = '<option value="">Default input</option>' + ds.map((d) => '<option value="' + esc(d.id) + '"' + (d.id === P.device ? " selected" : "") + ">" + esc(d.label) + "</option>").join(""); s.addEventListener("change", () => M.setPref("device", s.value)); box.appendChild(s); });
      g.appendChild(range("Gain", 0, 200, P.inGain, (v) => v + "%", (v) => M.setPref("inGain", v)));
      g.appendChild(sw("Hear yourself (headphones only)", P.monitor, (v) => M.setPref("monitor", v)));
      g = grp(sh, "Timing"); latRow(g);
      g = grp(sh, "How it works");
      g.appendChild(el("div", { class: "keys" }, [["Red button", "Records the next empty track, or the one you arm with ●"], ["While playing", "The red button punches in, and out"], ["Hold " + ICON.start, "Loop a section. Drag the blue ends"], ["In a loop", "Keeps going round. Stop, and the last full take stays"], ["Pinch", "Zoom the tape. Double-tap for all of it"], ["Double-tap", "Puts a knob or fader back"], ["Headphones", "Wired, so the mic hears only you"], ["No undo", "What you record over is gone"]].map((x) => "<b>" + x[0] + "</b><span>" + x[1] + "</span>").join("")));
      if (!matchMedia("(pointer: coarse)").matches) { g = grp(sh, "Keys"); g.appendChild(el("div", { class: "keys" }, [["Space", "Play, stop"], ["R", "Record, punch"], ["1–8", "Arm a track"], ["L", "Loop"], ["K", "Click"], ["Home", "Back to the start"]].map((x) => "<b>" + x[0] + "</b><span>" + x[1] + "</span>").join(""))); }
    });
  }
  // before the first overdub on an input that hasn't been measured
  function timingSheet() {
    sheet("Line up the timing", (sh) => {
      const g = grp(sh); g.appendChild(el("p", { class: "note" }, "Eight ticks, so new parts land on the beat. On headphones, hold one side to the mic."));
      const l = latRow(g); l.done = () => { setTimeout(() => { closeSheet(); M.rec(); }, 700); };
      g.appendChild(btn("btn", "Skip", () => { M.skipTiming(); closeSheet(); M.rec(); }));
    });
  }

  /* ---------- what the engine says ---------- */
  M.on((what, x) => {
    frame.at = 0;
    if (what === "error") { showErr(x); return; }
    if (what === "progress") { if (progress) progress(x); return; }
    if (what === "asktiming") { timingSheet(); return; }
    if (what === "needarm") { rack.classList.add("nudge"); setTimeout(() => rack.classList.remove("nudge"), 1000); showErr("Arm the track to record over"); return; }
    if (what === "tape" || what === "song") { S.pkv = (S.pkv || 0) + 1; waveKey = ""; }
    if (what === "song") { layout(); return; }
    if (what === "transport") { $("mixrec").setAttribute("aria-pressed", String(!!S.mixing)); return; }
    if (what === "saved" || what === "pos" || what === "mic" || what === "busy") return;
    if (what === "click" && sheetSync) sheetSync();
    if (what === "click") waveKey = "";
    if (what === "names" && page !== "mix") { layout(); return; }
    redraw();
  });

  window.__multitrackContext = function () {
    const d = song(), e = M.end() / d.sr, on = d.tracks.map((x, t) => t).filter((t) => t < d.n && (d.tracks[t].len || d.tracks[t].name)), tw = (t) => { const x = d.tracks[t], k = x.k, a = []; ORDER.forEach((n) => { if (Math.abs(k[n] - DEFS[n].def) > 0.004) a.push(DEFS[n].name.toLowerCase() + " " + DEFS[n].fmt(k[n])); }); return (t + 1) + " " + (x.name || "unnamed") + (x.len ? "" : " (empty)") + (x.mute ? " muted" : "") + ", level " + DEFS.vol.fmt(k.vol) + (a.length ? ", " + a.join(", ") : ""); };
    return "In Multitrack (a " + d.n + "-track recorder with no undo): " + (d.name || "a new song") + ", " + clock(e) + " long" + (M.linked() ? ", a recording of " + M.linked().name : "") + (d.click.on ? ", click " + d.click.bpm + " bpm" : "") + ". Tracks: " + (on.map(tw).join("; ") || "none recorded") + ". Echo: " + ["time", "fb", "echo", "spring"].map((k) => DEFS[k].name.toLowerCase() + " " + DEFS[k].fmt(d.echo[k])).join(", ") + ". Main: push " + DEFS.push.fmt(d.main.push) + ", speed " + DEFS.spd.fmt(d.main.spd) + ". You can't turn the knobs yourself; suggest settings by these names.";
  };

  let rz = 0; const resized = () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(layout); };
  window.addEventListener("resize", resized); if (window.ResizeObserver) new ResizeObserver(() => { waveKey = ""; }).observe(reel);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { waveKey = ""; });
  if (window.MusicSettings) MusicSettings.onChange(() => { waveKey = ""; });
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) {}
  layout(); requestAnimationFrame(frame); M.boot();
  if (window.MusicSongs) { MusicSongs.on(redraw); MusicSongs.list().then(() => { if (song()) redraw(); }); }
  window.addEventListener("hashchange", () => {
    const id = M.arrive();
    if (id) M.open(id).then(() => { zoom = null; open("mix"); }, () => showErr("Couldn't open it"));
    else if (window.MusicSongs && MusicSongs.asked()) M.newSong();
  });
})();
