/* Multitrack engine (window.Multitrack): the song, its saving, the input, the transport and the jobs
   done in the background, with no page. The sound itself is on the audio thread (worklet.js running
   machine.js); this keeps the song's document, passes knobs and taps on to it, and puts what it
   records into storage chunk by chunk as it arrives.

   There is no undo, on purpose: recording over something replaces it, clearing clears it, merging
   prints it. So it is careful about what the red button can reach. A track goes off record by itself after
   its first take, and with nothing armed the red button takes the next empty track; one armed by hand to
   be fixed stays armed. With a single input only one track can be armed. And in machine.js: recording
   round a loop, a pass stopped early leaves the full one before it.

   Timing. What is played along with the tape reaches the input a little late (the round trip: out of the
   speaker, in through the microphone). The timing test measures it for the input in use, by playing eight
   ticks and listening; it is kept per input (P.lat) and taken off everything recorded. Until it has been
   run, Looper's measurement is used, or the browser's own guess.

   Prefs: localStorage "multitrack:prefs:v1"; the open song: "multitrack:current"; audio and songs: store.js. */
(function () {
  "use strict";
  const { CH, NS, SUB, TRACKS } = window.MTTape, D = window.MTDSP, St = window.MTStore;
  const MAX = 20 * 60;                       // the tape is twenty minutes long
  const subs = [];
  function emit(what, x) { subs.forEach((f) => { try { f(what, x); } catch (e) { console.error(e); } }); }

  /* ---------- prefs ---------- */
  const PKEY = "multitrack:prefs:v1";
  const DEF = { lat: {}, asked: {}, inGain: 100, monitor: false, device: "", pre: 1, preHow: "click", clickVol: 60 };
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const parse = (s) => { try { const v = JSON.parse(s); return v && typeof v === "object" ? v : null; } catch (e) { return null; } };
  const P = Object.assign({}, DEF, { lat: {}, asked: {} }, parse(lsGet(PKEY)) || {});
  const savePrefs = () => lsSet(PKEY, JSON.stringify(P));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const err = (msg) => { const e = new Error(msg); e.user = true; return e; };
  const phone = () => matchMedia("(pointer: coarse)").matches;

  /* ---------- the song ---------- */
  function newTrack() { return { name: "", ch: 1, tape: uid(), in: "", len: 0, k: Object.assign({}, D.STRIP), mute: false, solo: false }; }
  function newDoc(n) {
    const bpm = (parse(lsGet("metronome:prefs:v1")) || {}).bpm;
    return {
      id: uid(), v: 1, name: "", created: Date.now(), updated: Date.now(), sr: S.sr || 48000, n: n || (phone() ? 4 : 8),
      tracks: Array.from({ length: TRACKS }, newTrack), main: { push: 0, vol: 0.75, spd: 0, wbl: 0.25 }, echo: Object.assign({}, D.ECHO),
      click: { on: false, bpm: bpm >= 40 && bpm <= 240 ? Math.round(bpm) : 100, beats: 4 }, loop: { on: false, a: 0, b: 0 }, pos: 0
    };
  }
  function mend(d) {                         // a saved or imported document, with anything missing filled in
    const b = newDoc(d.n), num = (x, y) => typeof x === "number" && isFinite(x) ? x : y;
    const o = Object.assign(b, d);
    ["main", "echo", "click", "loop"].forEach((k) => { o[k] = Object.assign(newDoc()[k], d[k]); });
    o.n = d.n === 8 ? 8 : 4;
    o.tracks = Array.from({ length: TRACKS }, (_, t) => {
      const x = Object.assign(newTrack(), (d.tracks || [])[t]);
      x.k = Object.assign({}, D.STRIP, x.k); for (const k in D.STRIP) x.k[k] = num(x.k[k], D.STRIP[k]);
      return x;
    });
    return o;
  }
  const S = {
    song: null, saved: false, pk: Array.from({ length: TRACKS }, () => []), arm: new Array(TRACKS).fill(false),
    sr: 0, pos: 0, at: 0, speed: 1, rolling: false, gate: false, waiting: false, pre: null, mixing: 0,
    v: new Float32Array(27), nin: 0, live: [], busy: "", loading: false, rec0: 0
  };
  S.song = newDoc();
  const song = () => S.song;
  const len = (t) => { const a = S.pk[t]; for (let i = a.length - 1; i >= 0; i--) if (a[i]) for (let j = NS - 1; j >= 0; j--) if (a[i][j] > 0) return i * CH + (j + 1) * SUB; return 0; };
  const end = () => S.song.tracks.reduce((m, x, t) => t < S.song.n ? Math.max(m, x.len) : m, 0);
  const any = () => S.song.tracks.some((x) => x.len > 0);
  const beat = () => 60 / S.song.click.bpm * S.song.sr;
  const bar = () => beat() * S.song.click.beats;

  /* ---------- the audio thread ---------- */
  let ctx = null, node = null, ready = null;
  function ensure() {
    if (ready) return ready;
    ready = (async () => {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) throw err("No audio here");
      try { ctx = new AC({ latencyHint: "interactive" }); } catch (e) { ctx = new AC(); }
      if (!ctx.audioWorklet || !window.AudioWorkletNode) throw err("Multitrack needs a newer browser");
      setSession("playback");
      S.sr = ctx.sampleRate;
      if (!S.saved && !any()) S.song.sr = S.sr;
      for (const f of ["tape.js", "dsp.js", "machine.js", "worklet.js"]) await ctx.audioWorklet.addModule(f);
      node = new AudioWorkletNode(ctx, "multitrack", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCountMode: "max", channelInterpretation: "discrete" });
      node.port.onmessage = heard;
      node.connect(ctx.destination);
      // a phone call or the system taking the sound away: stop, so nothing rolls on by itself afterwards
      ctx.onstatechange = () => {
        if (ctx.state === "running" || !S.rolling) return;
        if (performance.now() - swapped < 2000) { resume(); return; }     // only the microphone opening or closing
        post({ c: "stop" }); S.rolling = S.gate = S.waiting = false; S.pre = null; changed("transport");
      };
      sendAll();
      return node;
    })();
    ready.catch(() => { ready = null; });
    return ready;
  }
  const post = (o, tr) => { if (node) node.port.postMessage(o, tr || []); };
  // wake the sound; true once it runs. An iPhone in the middle of something else can leave the answer hanging, so don't wait for ever
  function resume() {
    if (!ctx) return Promise.resolve(false);
    if (ctx.state === "running") return Promise.resolve(true);
    let p; try { p = ctx.resume().catch(() => {}); } catch (e) { p = null; }
    return Promise.race([p, sleep(1500)]).then(() => ctx.state === "running");
  }
  let swapped = 0;                            // when the microphone last opened or closed: iPhones pause the sound for it
  function setSession(type) { swapped = performance.now(); try { if (navigator.audioSession) navigator.audioSession.type = type; } catch (e) {} }
  function sendAll() {                       // everything but the audio
    const d = S.song;
    post({ c: "song", sr: d.sr, pos: S.pos, max: MAX * d.sr, ch: d.tracks.map((t) => t.ch), strips: d.tracks.map((t) => Object.assign({ mute: t.mute, solo: t.solo }, t.k)), main: d.main, echo: d.echo });
    sendTempo(); sendLoop(); sendInput(); sendLat(); sendArm();
  }
  // where playing stops by itself: at the end of the song, unless there is something to go on for
  const sendEnd = () => post({ c: "end", p: any() && !S.song.click.on && !S.arm.some(Boolean) ? end() : Infinity });
  const sendTempo = () => { sendEnd(); post({ c: "tempo", bpm: S.song.click.bpm, beats: S.song.click.beats, on: S.song.click.on, vol: P.clickVol / 100 }); };
  const sendLoop = () => post(S.song.loop.on ? { c: "loop", a: S.song.loop.a, b: S.song.loop.b } : { c: "loop", a: 0, b: 0 });
  const sendInput = () => post({ c: "input", monitor: P.monitor, gain: Math.pow(P.inGain / 100, 2) });
  const sendArm = () => { sendEnd(); post({ c: "arm", on: S.arm, src: S.song.tracks.map((t, i) => source(i)) }); };
  function sendLat() {
    if (!ctx) return;
    const l = rtl();
    post({ c: "lat", lat: Math.round(l * ctx.sampleRate), out: Math.round(Math.min(l, outLat()) * ctx.sampleRate) });
  }

  function heard(e) {
    const d = e.data;
    switch (d.m) {
      case "st": {
        const f = d.f, was = S.rolling + ":" + S.gate + ":" + S.waiting + ":" + S.mixing;
        S.at = performance.now(); S.speed = d.sp; S.v = d.v; S.nin = f >> 8;
        if (S.nin && mic && mic.chans !== S.nin) { mic.chans = S.nin; sendArm(); emit("mic"); }
        S.rolling = !!(f & 1); S.gate = !!(f & 2); S.waiting = !!(f & 4); S.pre = f & 8 ? d.pre : null; S.mixing = f & 16 ? S.mixing || 1 : 0;
        if (S.rolling) S.pos = d.p;
        if (S.gate) { const p = d.p, k = S.arm.map((on, t) => on ? level(t, d.v) : 0); S.live.push([p, k]); if (S.live.length > 60000) S.live.shift(); }
        if (was !== S.rolling + ":" + S.gate + ":" + S.waiting + ":" + S.mixing) changed("transport");
        break;
      }
      case "take": {
        const t = S.song.tracks[d.t];
        t.ch = d.ch; if (!S.recs) S.recs = {}; if (!S.recs[d.t]) S.recs[d.t] = t.len ? "again" : "first";
        if (d.pass > 0) S.live = [];
        break;
      }
      case "chunk": {
        const s = new Float32Array(d.s), a = S.pk[d.t];
        while (a.length <= d.i) a.push(null);
        a[d.i] = d.c && a[d.i] ? a[d.i].map((v, j) => Math.max(v, s[j])) : s.slice();
        queue({ tape: S.song.tracks[d.t].tape, c: d.c, i: d.i, d: d.d, s: d.s });
        // the song knows about the take from its first second, so one cut short by the page closing is still there
        S.song.tracks[d.t].len = len(d.t); if (!S.song.name) nameIt();
        dirty();
        break;
      }
      case "saved": {
        const recs = S.recs || {}, done = Object.keys(recs).map(Number); S.recs = null; S.live = [];
        done.forEach((t) => { S.song.tracks[t].len = len(t); if (recs[t] === "first" && !S.gate) arm(t, false); });
        rest(); sendEnd(); dirty(); emit("song"); changed("transport");
        if (done.length) logEvent("Recorded " + done.map((t) => S.song.tracks[t].name || "track " + (t + 1)).join(", ") + " · " + S.song.name);
        break;
      }
      case "stop": S.rolling = S.gate = S.waiting = false; S.pre = null; S.pos = d.p; S.song.pos = d.p; changed("transport"); break;
      case "mix": if (!cap) cap = new window.MTFiles.WavOut(ctx.sampleRate, 2); cap.push([d.l, d.r], d.n); break;
      case "mixend": keepMix(); break;
      case "cal": if (calDone) calDone(d.x); break;
      case "err": console.error(d.e); emitErr("Something went wrong with the sound"); break;
    }
  }

  /* ---------- saving ---------- */
  let q = [], writing = Promise.resolve(), saveT = 0, full = false;
  function queue(x) {
    q.push(x);
    if (q.length > 1) return;
    writing = writing.then(() => new Promise((r) => setTimeout(r, 0))).then(() => {
      const l = q, id = S.song.id; q = [];
      return St.putChunks(id, l).catch(() => { if (!full) emitErr("Storage is full: this take isn't saved"); full = true; });
    });
  }
  function dirty() { clearTimeout(saveT); saveT = setTimeout(save, 400); }
  function save() {
    clearTimeout(saveT); saveT = 0;
    if (!S.saved && !any() && !S.song.name) return writing;       // nothing in it yet
    const d = S.song;
    d.updated = Date.now(); d.pos = S.pos; d.wave = thumb();
    S.saved = true; lsSet("multitrack:current", d.id);
    const doc = JSON.parse(JSON.stringify(d));
    unsaved = doc.updated;
    writing = writing.then(() => St.putSong(doc)).then(() => { if (unsaved === doc.updated) { unsaved = 0; lsSet(DRAFT, ""); } emit("saved"); }, () => emitErr("Couldn't save"));
    return writing;
  }
  /* The page can close before storage has caught up, so on the way out the song's knobs (not its audio,
     which was saved as it was recorded) are put where writing is immediate; boot() picks them up. */
  const DRAFT = "multitrack:draft"; let unsaved = 0;
  function leave() { flush(); if (unsaved) lsSet(DRAFT, JSON.stringify(S.song)); }
  function flush() { if (saveT) save(); return writing; }
  function thumb() {                          // the whole song in 48 bars, for the list
    const e = end(), n = 48, out = new Array(n).fill(0);
    if (!e) return null;
    S.pk.forEach((a, t) => { if (t < S.song.n) a.forEach((s, i) => { if (s) for (let j = 0; j < NS; j++) { const b = Math.min(n - 1, Math.floor((i * CH + j * SUB) / e * n)); if (s[j] > out[b]) out[b] = s[j]; } }); });
    const m = Math.max.apply(null, out) || 1;
    return out.map((v) => Math.round(v / m * 100) / 100);
  }
  /* The song in Originals, Barline and so on that this one is for (shared/songs.js), if any. While nothing
     is on the tape it is only asked for; the first take or import names the song after it. */
  const MS = window.MusicSongs, blank = () => !S.saved && !S.song.name && !any();
  const linked = () => !MS || !S.song ? null : MS.get("multitrack", S.song.id) || (blank() ? MS.asked() : null);
  function link(s) {
    if (blank()) { MS.asked(s); emit("song"); return; }
    const fine = MS.auto(S.song.name, "multitrack", S.song.id);
    MS.set("multitrack", S.song.id, s);
    if (s && fine) { S.song.name = MS.title("multitrack", S.song.id) || S.song.name; dirty(); }
    emit("song");
  }
  function nameIt() {
    const s = MS && MS.asked();
    if (s) { MS.set("multitrack", S.song.id, s); S.song.name = MS.title("multitrack", S.song.id); MS.asked(null); if (S.song.name) return; }
    const n = (parseInt(lsGet("multitrack:counter"), 10) || 0) + 1; lsSet("multitrack:counter", String(n)); S.song.name = "Song " + n;
  }

  /* ---------- opening songs ---------- */
  let turn = 0, loadP = Promise.resolve();    // turn: which song was asked for last, so a slow one can't open over it
  function load(doc) { const p = fill(doc); loadP = p.catch(() => {}); return p; }
  async function fill(doc) {                  // make this the open song: knobs first, then its audio
    S.loading = true;
    S.song = mend(doc); S.arm.fill(false); S.pos = Math.min(S.song.pos || 0, MAX * S.song.sr); S.live = []; S.recs = null; full = false;
    S.pk = Array.from({ length: TRACKS }, () => []);
    closeMic(); sendAll(); emit("song");
    const me = S.song;
    try { for (let t = 0; t < TRACKS && S.song === me; t++) await pull(t); }
    finally { if (S.song === me) S.loading = false; }
    if (S.song !== me) return;
    sendEnd(); emit("tape"); changed("transport");
  }
  async function pull(t) {                    // a track's audio from storage to the audio thread
    const x = S.song.tracks[t], id = S.song.id, a = S.pk[t] = [];
    post({ c: "clear", t: t, ch: x.ch });
    if (!x.len) return;
    for (let c = 0; c < x.ch; c++) for (let i = 0; i * CH < x.len; i += 64) {
      const got = await St.chunks(id, x.tape, c, i, i + 63);
      if (S.song.id !== id) return;
      if (!got.length) continue;
      const list = got.map((k) => {
        while (a.length <= k.i) a.push(null);
        const s = new Float32Array(k.s);
        a[k.i] = a[k.i] ? a[k.i].map((v, j) => Math.max(v, s[j])) : s.slice();
        return [c, k.i, k.d, k.s];
      });
      post({ c: "chunks", t: t, list: list }, list.reduce((r, k) => r.concat(k[2], k[3]), []));
    }
    x.len = len(t);
  }
  async function halt() { if (S.rolling || S.gate || S.waiting) { stop(); for (let i = 0; i < 40 && (S.rolling || S.recs); i++) await sleep(25); } await flush(); }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function newSong(n) { turn++; await halt(); S.saved = false; lsSet("multitrack:current", ""); await load(newDoc(n || S.song.n)); }
  async function open(id) {
    const me = ++turn;
    await halt();
    let doc = await St.song(id); const dr = parse(lsGet(DRAFT));
    if (dr && dr.id === id && (!doc || dr.updated > doc.updated)) { doc = dr; St.putSong(dr).catch(() => {}); }
    if (me !== turn) return;
    lsSet(DRAFT, "");
    if (!doc) throw new Error("gone");
    if (MS) MS.asked(null);
    S.saved = true; lsSet("multitrack:current", id);
    await load(doc);
    St.sweep(id, S.song.tracks.map((t) => t.tape)).catch(() => {});
  }
  const list = () => St.songs().then((a) => (a || []).sort((x, y) => y.updated - x.updated));
  function rename(name) { name = String(name || "").trim().slice(0, 60); if (!name || name === S.song.name) return; S.song.name = name; dirty(); emit("song"); }
  async function remove(id) { if (MS) MS.clean("multitrack", id); if (id === S.song.id) { turn++; await halt(); await St.deleteSong(id); S.saved = false; lsSet("multitrack:current", ""); await load(newDoc(S.song.n)); } else await St.deleteSong(id); }
  function setTracks(n) { if (n === 4 && S.song.tracks.slice(4).some((t) => t.len)) return false; S.song.n = n; if (n === 4) for (let t = 4; t < 8; t++) if (S.arm[t]) arm(t, false); dirty(); emit("song"); return true; }

  /* ---------- the input ---------- */
  let mic = null, micP = null, closeT = 0, told = false;
  function micMsg(e) {
    const n = e && e.name;
    if (n === "NotAllowedError" || n === "SecurityError") return "Mic blocked: allow it in Settings";
    if (n === "NotFoundError" || n === "OverconstrainedError") return "No mic found";
    if (n === "NotReadableError" || n === "AbortError") return "Mic is busy: close other apps using it";
    return "Couldn't start recording";
  }
  function openMic() {
    clearTimeout(closeT);
    if (micP) return micP;
    micP = (async () => {
      await ensure();
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
        throw err(ios || window.top !== window.self || !window.isSecureContext ? "Open Music in Safari to record" : "This browser can't record");
      }
      setSession("play-and-record");
      const c = { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 8 } };
      if (P.device) c.deviceId = { exact: P.device };
      let stream;
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: c }); }
      catch (e) {
        if (!P.device || !(e && (e.name === "OverconstrainedError" || e.name === "NotFoundError"))) throw e;
        P.device = ""; savePrefs(); delete c.deviceId;
        stream = await navigator.mediaDevices.getUserMedia({ audio: c });
      }
      const m = { stream: stream, src: ctx.createMediaStreamSource(stream), chans: 1, label: "", inLat: 0 };
      m.src.connect(node);
      try {
        const tr = stream.getAudioTracks()[0], st = tr.getSettings ? tr.getSettings() : {};
        m.chans = st.channelCount || 1; m.label = tr.label || ""; m.inLat = st.latency > 0 ? Math.min(0.2, st.latency) : 0;
        tr.addEventListener("ended", () => { if (mic === m) { closeMic(); S.arm.fill(false); sendArm(); emit("arm"); emitErr("The input was unplugged"); } });
      } catch (e) {}
      mic = m; await resume(); sendLat(); emit("mic");
      if (!told && /airpods|bluetooth|buds|beats/i.test(m.label) && (told = true)) emitErr("Bluetooth is late and thin: wired headphones record better");
      return m;
    })();
    micP.catch(() => { micP = null; });
    return micP;
  }
  function closeMic() {
    const m = mic; mic = null; micP = null; clearTimeout(closeT);
    if (!m) return;
    try { m.src.disconnect(); } catch (e) {}
    m.stream.getTracks().forEach((t) => { try { t.stop(); } catch (e) {} });
    setSession("playback"); emit("mic");
  }
  // nothing armed: let go of the microphone (which also gives an iPhone its full sound back)
  function rest() { clearTimeout(closeT); if (!S.arm.some(Boolean)) closeT = setTimeout(() => { if (!S.arm.some(Boolean) && !S.recs && !calDone) closeMic(); }, 800); }
  function outLat() { return ctx ? ctx.outputLatency || ctx.baseLatency || 0.012 : 0; }
  const micLabel = () => mic && mic.label || "input";
  function rtl() {                            // the round trip, in seconds
    const l = P.lat[micLabel()];
    if (l != null) return l;
    const o = parse(lsGet("looper:prefs:v1"));
    if (o && o.calibrated && o.latency > 0) return o.latency;
    return Math.min(0.25, outLat() + (mic && mic.inLat || 0.01));
  }
  const tested = () => P.lat[micLabel()] != null || !!(parse(lsGet("looper:prefs:v1")) || {}).calibrated;
  function devices() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return Promise.resolve([]);
    return navigator.mediaDevices.enumerateDevices().then((ds) => ds.filter((d) => d.kind === "audioinput" && d.deviceId !== "default" && d.deviceId !== "communications").map((d, i) => ({ id: d.deviceId, label: d.label || "Input " + (i + 1) }))).catch(() => []);
  }
  // a track's input: "" (the first free one), "1", "2"... or a pair, "1+2"
  function inputOf(t) {
    const own = S.song.tracks[t].in, n = mic ? mic.chans : 1;
    if (own && !own.split("+").some((x) => +x > n)) return own;
    if (n < 2) return "1";
    const used = {}; let mine = 0;
    S.arm.forEach((on, i) => { const x = S.song.tracks[i].in; if (on && i !== t && x) x.split("+").forEach((y) => { used[y] = 1; }); });
    for (let i = 0; i <= t; i++) if (i === t || (S.arm[i] && !S.song.tracks[i].in)) { mine++; while (used[mine]) mine++; }
    return String(mine <= n ? mine : 1);
  }
  function source(t) { const a = inputOf(t).split("+").map((x) => +x - 1); return [a[0], a.length > 1 ? a[1] : -1]; }
  function level(t, v) { const s = source(t); return Math.max(v[16 + s[0]] || 0, s[1] >= 0 ? v[16 + s[1]] || 0 : 0) * Math.pow(P.inGain / 100, 2); }

  async function arm(t, on) {
    if (on === S.arm[t]) return;
    S.arm[t] = on; emit("arm");
    if (on) {
      resume();
      try { await openMic(); } catch (e) { S.arm[t] = false; emit("arm"); emitErr(e && e.user ? e.message : micMsg(e)); return; }
      if (mic && mic.chans < 2 && !S.gate) { S.arm = S.arm.map((x, i) => i === t && x); emit("arm"); }
    } else rest();
    sendArm();
  }
  function setInput(t, v) { S.song.tracks[t].in = v; sendArm(); dirty(); emit("arm"); }

  /* ---------- transport ---------- */
  function start(rec) {
    const d = S.song, L = d.loop.on ? d.loop : null; let to = Math.round(S.pos);
    if (L && (to < L.a || to >= L.b)) to = L.a;
    else if (!L && !rec && to >= end() - 0.03 * d.sr) to = 0;
    const o = { c: "play", to: to, rec: !!rec };
    if (rec && P.pre) {
      const run = P.preHow === "song" && to > 0 && any();
      o.from = Math.round(to - P.pre * bar()); o.mute = !run; o.count = !run;
    }
    S.rolling = true; S.gate = !!rec && !P.pre; S.waiting = !!rec && !!P.pre; S.pre = o.from != null ? to : null; S.pos = o.from != null ? o.from : to; S.at = performance.now(); S.live = []; S.rec0 = to;
    post(o); changed("transport");
  }
  async function play() {
    if (S.rolling) return;
    resume();                                  // straight from the tap, before anything is waited for: Safari insists
    try { await ensure(); } catch (e) { emitErr(e.user ? e.message : "No audio here"); return; }
    if (!(await resume())) { emitErr("The sound is asleep: tap again"); return; }
    await loadP;
    if (!S.rolling) start(false);
  }
  function stop() { post({ c: "stop" }); }
  function toggle() { if (S.rolling) stop(); else play(); }
  let recBusy = false;
  async function rec() {
    if (S.waiting || S.pre != null) { stop(); return; }              // the count-in: never mind
    if (S.gate) { post({ c: "rec", on: false }); S.gate = false; changed("transport"); return; }  // punch out, tape keeps rolling
    if (recBusy || S.busy) return;
    recBusy = true; resume();
    try {
      await ensure(); await loadP;
      if (!(await resume())) { emitErr("The sound is asleep: tap again"); return; }
      if (!S.arm.some(Boolean)) {
        const t = S.song.tracks.findIndex((x, i) => i < S.song.n && !x.len);
        if (t < 0) { emit("needarm"); return; }
        await arm(t, true);
        if (!S.arm[t]) return;
      }
      await openMic(); sendLat();
      const others = S.song.tracks.some((x, t) => x.len && !S.arm[t]);
      if (others && !tested() && !P.asked[micLabel()]) { emit("asktiming"); return; }
      if (S.rolling) { post({ c: "rec", on: true }); S.gate = true; changed("transport"); }
      else start(true);
    } catch (e) { emitErr(e && e.user ? e.message : micMsg(e)); }
    finally { recBusy = false; }
  }
  function locate(p) {
    if (S.gate || S.waiting) return;
    p = Math.max(0, Math.min(MAX * S.song.sr, Math.round(p)));
    S.pos = p; S.at = performance.now(); post({ c: "seek", p: p });
    if (!S.rolling) { S.song.pos = p; dirty(); }
    emit("pos");
  }
  function home() { locate(S.song.loop.on ? S.song.loop.a : 0); }
  function setLoop(on, a, b) {
    if (S.gate || S.waiting) return;
    const L = S.song.loop, min = 0.25 * S.song.sr;
    if (a != null) { L.a = Math.max(0, Math.round(a)); L.b = Math.max(L.a + min, Math.round(b)); }
    if (on && !(L.b - L.a >= min)) {          // first time: four bars from here, or eight seconds without a click
      const s = S.song.click.on ? Math.floor(S.pos / bar() + 1e-6) * bar() : S.pos;
      L.a = Math.round(s); L.b = Math.round(s + (S.song.click.on ? 4 * bar() : 8 * S.song.sr));
    }
    L.on = !!on; sendLoop(); dirty(); emit("loop");
  }
  function setClick(p) { Object.assign(S.song.click, p); sendTempo(); dirty(); emit("click"); }
  function hearClick(on) { resume(); post({ c: "tick", on: on }); }    // the click on its own, with the tape still

  /* ---------- knobs ---------- */
  function knob(t, k, v) { S.song.tracks[t].k[k] = v; post({ c: "strip", t: t, k: k, v: v }); dirty(); }
  function main(k, v) { S.song.main[k] = v; post({ c: "set", k: k, v: v }); dirty(); }
  function echo(k, v) { S.song.echo[k] = v; post({ c: "echo", k: k, v: v }); dirty(); }
  function flag(t, k, on) { S.song.tracks[t][k] = !!on; post({ c: "strip", t: t, k: k, v: on ? 1 : 0 }); dirty(); emit("flags"); }
  function nameTrack(t, name) { S.song.tracks[t].name = String(name || "").trim().slice(0, 24); dirty(); emit("names"); }

  /* ---------- clear, merge, import, export ---------- */
  function swapTape(t, tape, ch) {            // the track now plays another tape; the old one goes once that is saved
    const x = S.song.tracks[t], old = x.tape, id = S.song.id;
    x.tape = tape; x.ch = ch;
    return () => St.deleteTape(id, old).catch(() => {});
  }
  async function clear(t) {
    await halt();
    const gone = swapTape(t, uid(), 1); S.song.tracks[t].len = 0; S.pk[t] = [];
    post({ c: "clear", t: t, ch: 1 }); sendEnd();
    emit("tape"); await save(); gone();
  }
  let worker = null;
  function job(msg, name) {
    return new Promise((res, rej) => {
      const w = worker = new Worker("render.js"), done = (f, x) => { w.terminate(); if (worker === w) worker = null; f(x); };
      w.onmessage = (e) => { const d = e.data; if (d.p != null) emit("progress", d.p); else if (d.err) done(rej, new Error(d.err)); else done(res, d.ok); };
      w.onerror = (e) => done(rej, new Error(e.message || "worker"));
      w.postMessage(msg);
    });
  }
  function plan() {                            // the song as the renderer wants it
    const d = JSON.parse(JSON.stringify(S.song));
    d.tracks.forEach((x, t) => { if (t >= d.n) x.len = 0; x.peak = S.pk[t].reduce((m, s) => s ? s.reduce((a, b) => Math.max(a, b), m) : m, 0); });
    d.end = end(); d.link = linked();
    return d;
  }
  async function work(what, fn) {              // one job at a time, with the tape stopped and saved
    if (S.busy) throw err("Still working");
    S.busy = what; emit("busy");
    try { await halt(); return await fn(); } finally { S.busy = ""; emit("busy"); }
  }
  async function reload(ts) { for (const t of ts) await pull(t); sendEnd(); emit("tape"); }
  function flatten(t) { const x = S.song.tracks[t]; x.k = Object.assign({}, D.STRIP); x.mute = x.solo = false; for (const k in x.k) post({ c: "strip", t: t, k: k, v: x.k[k] }); post({ c: "strip", t: t, k: "mute", v: 0 }); post({ c: "strip", t: t, k: "solo", v: 0 }); }
  const merge = (from, to, withEcho) => work("merge", async () => {
    const tape = uid(), e = end(), names = from.map((t) => S.song.tracks[t].name).filter(Boolean);
    await job({ job: "merge", song: plan(), from: from, tape: tape, echo: withEcho });
    const gone = [];
    from.forEach((t) => { gone.push(swapTape(t, uid(), 1)); S.song.tracks[t].len = 0; S.song.tracks[t].name = ""; flatten(t); });
    gone.push(swapTape(to, tape, 2)); flatten(to);
    S.song.tracks[to].len = e + 10 * S.song.sr;                 // how far to look; pull() finds the real end
    S.song.tracks[to].name = (names.join(" + ") || "Merge").slice(0, 24);
    await reload(from.concat(from.indexOf(to) < 0 ? [to] : []));
    emit("song"); await save(); gone.forEach((f) => f());
    logEvent("Merged " + from.map((t) => t + 1).join(", ") + " to " + (to + 1) + " · " + S.song.name);
  });
  const exportMix = (fmt) => work("mix", () => job({ job: "mix", song: plan(), fmt: fmt }).then((r) => { logEvent("Mixed " + S.song.name); return { files: [{ name: fileName(fmt === "m4a" ? ".m4a" : ".wav"), blob: r.blob }] }; }));
  const exportTracks = (how, zipped) => work("tracks", () => job({ job: "tracks", song: plan(), how: how, zip: zipped }).then((r) => r.blob ? { files: [{ name: fileName(" tracks.zip"), blob: r.blob }] } : r));
  const exportSong = () => work("song", () => job({ job: "zip", song: plan() }).then((r) => ({ files: [{ name: fileName(".zip"), blob: r.blob }] })));
  const fileName = (x) => ((S.song.name || "Song").replace(/[\\/:*?"<>|&#%'\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim() || "Song") + x;
  let m4aP = null;
  const canM4a = () => m4aP || (m4aP = job({ job: "canM4a", sr: S.song.sr }).catch(() => false));

  /* Sound from files onto tracks, starting at the playhead: the track asked for first, then blank ones. A
     song's own zip opens as a song. */
  const importFiles = (files, t0) => work("import", async () => {
    files = Array.from(files);
    const z = files.find((f) => /\.zip$/i.test(f.name || "") || /zip/.test(f.type || ""));
    if (z) { await importSong(z); return { song: true }; }
    await ensure();
    const at = Math.round(S.pos), got = [], n = S.song.n, free = [];
    if (t0 != null) free.push(t0);
    for (let t = 0; t < n; t++) if (t !== t0 && !S.song.tracks[t].len) free.push(t);
    if (!free.length) throw err("No empty track: clear or merge one first");
    for (const f of files.slice(0, free.length)) {
      const t = free.shift(), buf = await f.arrayBuffer(), OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      let a;
      try { a = await new OC(1, 1, S.song.sr).decodeAudioData(buf); } catch (e) { throw err("Can't read " + (f.name || "that file")); }
      const chs = []; for (let c = 0; c < Math.min(2, a.numberOfChannels); c++) chs.push(a.getChannelData(c).slice(0, Math.max(0, MAX * S.song.sr - at)));
      if (chs.length > 1 && same(chs[0], chs[1])) chs.pop();
      const tape = uid(), secs = chs[0].length, r = await job({ job: "lay", id: S.song.id, tape: tape, chs: chs, at: at });
      const x = S.song.tracks[t], gone = swapTape(t, tape, r.ch);
      x.len = at + secs; if (!x.name) x.name = String(f.name || "").replace(/\.[a-z0-9]+$/i, "").slice(0, 24);
      if (!S.song.name) nameIt();
      await reload([t]); await save(); gone(); got.push(t);
    }
    emit("song");
    logEvent("Imported " + got.map((t) => S.song.tracks[t].name || "track " + (t + 1)).join(", ") + " · " + S.song.name);
    return { tracks: got };
  });
  function same(a, b) { for (let i = 0; i < a.length; i += 7) if (Math.abs(a[i] - b[i]) > 1e-4) return false; return true; }
  async function importSong(blob) {
    const id = uid(), tapes = Array.from({ length: TRACKS }, uid);
    let r;
    try { r = await job({ job: "unzip", blob: blob, id: id, tapes: tapes }); } catch (e) { St.deleteSong(id).catch(() => {}); throw err("That zip isn't a Multitrack song"); }
    const d = r.doc, doc = mend({ id: id, name: String(d.name || "Song").slice(0, 60), sr: d.sr || 48000, n: d.n, main: d.main, echo: d.echo, click: d.click, loop: d.loop,
      tracks: d.tracks.map((x, t) => ({ name: String(x.name || "").slice(0, 24), k: x.k, mute: !!x.mute, solo: !!x.solo, in: typeof x.in === "string" ? x.in : "", ch: r.tapes[t] ? r.tapes[t].ch : 1, tape: tapes[t], len: r.tapes[t] ? MAX * (d.sr || 48000) : 0 })) });
    turn++; S.saved = true; await load(doc); await save();
    const k = d.link; if (MS && k && typeof k.id === "string" && /^(original|chart|piece|cover)$/.test(k.k)) MS.set("multitrack", id, { k: k.k, id: k.id, name: String(k.name || "").slice(0, 200), sub: String(k.sub || "").slice(0, 200) });
  }

  /* ---------- recording the mix as it plays ---------- */
  let cap = null;
  async function recordMix() {
    if (S.mixing) { post({ c: "mix", on: false }); return; }
    resume(); await ensure(); await loadP;
    if (!(await resume())) { emitErr("The sound is asleep: tap again"); return; }
    if (!S.rolling) home();                    // a mix is the song from the top
    S.mixing = 1; post({ c: "mix", on: true }); changed("transport");
    if (!S.rolling) start(false);
  }
  function keepMix() {
    const w = cap; cap = null; S.mixing = 0; changed("transport");
    if (!w || w.frames < 0.3 * ctx.sampleRate) return;
    w.end();
    const id = S.song.id;
    St.mixes(id).then((a) => {
      const n = (a || []).reduce((m, x) => Math.max(m, x.no || 0), 0) + 1;
      return St.putMix({ id: uid(), song: id, no: n, name: (S.song.name || "Song") + " mix " + n, created: Date.now(), secs: w.frames / ctx.sampleRate, blob: w.blob() });
    }).then(() => { emit("mixes"); logEvent("Recorded a mix · " + S.song.name); }, () => emitErr("Couldn't save the mix"));
    save();
  }

  /* ---------- the timing test ----------
     Eight short rising ticks go out; each is looked for in what comes back by sliding the tick along
     the recording until it matches best. The middle of the eight delays is the round trip. */
  let calDone = null;
  async function timing() {
    try { return await measure(); } finally { rest(); }
  }
  async function measure() {
    resume(); await openMic(); await halt();
    const sr = ctx.sampleRate, n = Math.round(sr * 0.012), w = new Float32Array(n), gap = 0.36, at = [];
    for (let i = 0, ph = 0; i < n; i++) { ph += 2 * Math.PI * (900 + 4600 * i / n) / sr; w[i] = 0.7 * Math.sin(ph) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / n)); }
    for (let k = 0; k < 8; k++) at.push(Math.round((0.3 + k * gap) * sr));
    const x = await new Promise((res, rej) => {
      const t = setTimeout(() => { calDone = null; rej(err("Couldn't run the test")); }, 9000);
      calDone = (v) => { clearTimeout(t); calDone = null; res(v); };
      post({ c: "cal", at: at, w: w, secs: 0.3 + 8 * gap + 0.05 });
    });
    const got = [], span = Math.round((gap - 0.02) * sr);
    at.forEach((a) => {
      const c = new Float32Array(span); let best = 0, bi = -1, sum = 0;
      for (let l = 0; l < span; l++) { let s = 0; const o = a + l; if (o + n > x.length) break; for (let i = 0; i < n; i++) s += x[o + i] * w[i]; c[l] = s = s < 0 ? -s : s; sum += s; if (s > best) { best = s; bi = l; } }
      if (best > 0.02 && best > sum / span * 9) got.push(bi);
    });
    if (got.length < 5) return { ok: false };
    got.sort((a, b) => a - b);
    const mid = got[got.length >> 1], near = got.filter((g) => Math.abs(g - mid) < 0.003 * sr);
    if (near.length < 5) return { ok: false };
    setLat(near.reduce((a, b) => a + b, 0) / near.length / sr);
    return { ok: true, ms: Math.round(rtl() * 1000) };
  }
  function setLat(s) { P.lat[micLabel()] = Math.max(0, Math.min(0.5, Math.round(s * 1e5) / 1e5)); savePrefs(); sendLat(); emit("prefs"); }

  /* ---------- the practice log, the screen, leaving the page ---------- */
  function logEvent(t) { try { if (window.MusicLog) window.MusicLog.event("multitrack", t); } catch (e) {} }
  let logged = "", wake = null;
  function changed(what) {
    const on = S.rolling || S.gate, text = on ? "Multitrack · " + (S.gate || S.waiting ? "recording " : "") + (S.song.name || "a new song") : "";
    if (text !== logged) { logged = text; try { if (window.MusicLog) window.MusicLog.playing("multitrack", on, on ? { text: text } : undefined); } catch (e) {} }
    if (on && !wake && navigator.wakeLock && !document.hidden) {
      wake = 1; navigator.wakeLock.request("screen").then((w) => { wake = w; w.addEventListener("release", () => { if (wake === w) wake = null; }); }).catch(() => { wake = null; });
    } else if (!on && wake && wake !== 1) { try { wake.release(); } catch (e) {} wake = null; }
    emit(what);
  }
  function emitErr(m) { emit("error", m); }
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) { changed("transport"); return; }
    // a phone puts the page to sleep: stop, keep the take and let go of the microphone. On a computer the tape keeps rolling.
    if (phone()) { if (S.rolling) stop(); if (S.arm.some(Boolean)) { S.arm.fill(false); setTimeout(() => { sendArm(); closeMic(); emit("arm"); }, 400); } }
    leave();
  });
  window.addEventListener("pagehide", () => { leave(); if (S.rolling) stop(); if (mic) { S.arm.fill(false); closeMic(); emit("arm"); } });

  function setPref(k, v) {
    if (!(k in DEF)) return;
    P[k] = v; savePrefs();
    if (k === "inGain" || k === "monitor") sendInput();
    if (k === "clickVol") sendTempo();
    if (k === "device" && mic) { closeMic(); openMic().then(sendArm).catch((e) => emitErr(e && e.user ? e.message : micMsg(e))); }
    emit("prefs");
  }

  /* ---------- what the page reads, every frame ---------- */
  function view() {
    const d = S.song, sr = d.sr; let p = S.pos;
    if (S.rolling) {
      p += Math.min(0.08, (performance.now() - S.at) / 1000 - outLat()) * sr * S.speed;
      const L = d.loop; if (L.on && S.pre == null && S.pos < L.b && p >= L.b) p = L.a + (p - L.b);
    }
    const o = { pos: p, sr: sr, rolling: S.rolling, gate: S.gate, waiting: S.waiting, mixing: S.mixing, mic: !!mic, count: 0, v: S.v, idle: performance.now() - S.at > 300 };
    if (S.pre != null && S.rolling) { o.count = Math.max(1, Math.ceil((S.pre - p) / beat() - 0.02)); o.pos = S.pre; }
    o.pos = Math.max(0, o.pos);
    return o;
  }

  // A song's page can open one of its recordings (#s-<id>), or a blank tape for it (#for=…).
  function arrive() {
    const m = /^#s-(.+)$/.exec(location.hash);
    if (m) try { history.replaceState(history.state, "", location.pathname + location.search); } catch (e) {}
    return m ? decodeURIComponent(m[1]) : "";
  }
  async function boot() {
    const id = arrive() || (MS && MS.asked() ? "" : lsGet("multitrack:current"));
    ensure().catch((e) => emitErr(e.user ? e.message : "No audio here"));
    if (id) { try { await ready; await open(id); return; } catch (e) { lsSet("multitrack:current", ""); S.saved = false; } }
    emit("song");
  }

  window.Multitrack = {
    P: P, S: S, song: song, on: (f) => subs.push(f), boot: boot, ensure: ensure, ctx: () => ctx, node: () => node,
    play: play, stop: stop, toggle: toggle, rec: rec, locate: locate, home: home, end: end, any: any, bar: bar, beat: beat, MAX: MAX,
    setLoop: setLoop, setClick: setClick, hearClick: hearClick, arm: arm, setInput: setInput, inputOf: inputOf, level: level, mic: () => mic, devices: devices,
    knob: knob, main: main, echo: echo, flag: flag, nameTrack: nameTrack,
    list: list, linked: linked, link: link, arrive: arrive, newSong: newSong, open: open, rename: rename, remove: remove, setTracks: setTracks, clear: clear, merge: merge,
    exportMix: exportMix, exportTracks: exportTracks, exportSong: exportSong, canM4a: canM4a, importFiles: importFiles,
    recordMix: recordMix, mixes: () => St.mixes(S.song.id).then((a) => (a || []).sort((x, y) => y.created - x.created)), deleteMix: (id) => St.deleteMix(id).then(() => emit("mixes")),
    timing: timing, tested: tested, rtl: rtl, setLat: setLat, skipTiming: () => { P.asked[micLabel()] = 1; savePrefs(); },
    setPref: setPref, view: view, save: save, flush: flush, halt: halt
  };
})();
