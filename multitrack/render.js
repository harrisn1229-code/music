/* Multitrack's background renderer, a worker: everything that turns tape into files or into new tape
   without playing it. It runs the same machine as the audio thread, as fast as the device can, reading the
   audio from storage a few seconds at a time so a long song never has to fit in memory twice.

   In   {job, song, ...}; a song here is the saved document plus end (tape samples)
   Out  {p: 0..1} as it goes, then {ok: result} or {err: text}

   mix      the whole song through the master, echo tail and all: WAV, or M4A where the browser has an AAC encoder
   tracks   each track as a WAV of its own, all the same length: dry (as recorded) or through its strip
   zip      the whole song to keep or move: song.json with every setting, and the dry tracks
   merge    some tracks through their strips onto one new stereo tape
   lay      sound from a file onto a new tape
   unzip    a song from its zip */
importScripts("tape.js", "dsp.js", "machine.js", "store.js", "files.js");
const { CH, Writer } = MTTape, { Machine, BL } = MTMachine, { WavOut, readWav, zip, unzip, entry, m4a } = MTFiles;
const TAIL = 8;                             // seconds the echo may ring on

let told = 0, part = [0, 1];                // part: the share of the whole job the step under way covers
function tell(p) { const t = Date.now(); if (t - told > 80) { told = t; postMessage({ p: part[0] + (part[1] - part[0]) * Math.max(0, Math.min(1, p)) }); } }

// keeps the stretch of tape around the render on hand
class Feed {
  constructor(song, m, list) { this.song = song; this.m = m; this.list = list; this.i = 0; this.lo = 0; }
  async to(p) {
    const want = Math.floor(p / CH) + 1;
    while (this.i <= want) {
      const a = this.i, b = a + 7;
      for (const t of this.list) for (let c = 0; c < this.song.tracks[t].ch; c++) {
        const got = await MTStore.chunks(this.song.id, this.song.tracks[t].tape, c, a, b);
        got.forEach((k) => this.m.tape.put(t, c, k.i, { d: new Int16Array(k.d), s: new Float32Array(k.s) }));
      }
      this.i = b + 1;
    }
  }
  drop(p) {
    const hi = Math.floor(p / CH) - 1;
    for (; this.lo < hi; this.lo++) for (const t of this.list) this.m.tape.tr[t].c.forEach((a) => { if (this.lo < a.length) a[this.lo] = null; });
  }
}
const filled = (song) => song.tracks.map((_, t) => t).filter((t) => song.tracks[t].len > 0);
function machine(song) {
  const m = new Machine(song.sr);
  song.tracks.forEach((tr, t) => { m.tape.clear(t, tr.ch); for (const k in tr.k) m.strip(t, k, tr.k[k]); m.strip(t, "mute", tr.mute); m.strip(t, "solo", tr.solo); });
  for (const k in song.main) m.set(k, song.main[k]);
  for (const k in song.echo) m.echo.set(k, song.echo[k]);
  m.snap();
  return m;
}
/* Play the machine from the top to the end of the song and on until the echo has died away.
   out(L, R, n) gets every block. */
async function roll(song, m, list, out, tail) {
  const feed = new Feed(song, m, list), L = new Float32Array(BL), R = new Float32Array(BL), ahead = song.sr * 4;
  m.play(0); m.env = 1;
  while (m.on && m.pos < song.end) {
    await feed.to(m.pos + ahead);
    for (let k = 0; k < 188 && m.pos < song.end; k++) { m.run(null, L, R, BL); out(L, R, BL); }
    feed.drop(m.pos); tell(m.pos / song.end * 0.98);
    if (out.wait) await out.wait();
  }
  m.stop();
  for (let k = 0; tail && k < TAIL * song.sr; k += BL) {
    m.run(null, L, R, BL);
    let pk = 0; const g = Math.min(1, (TAIL - k / song.sr) / 2);       // an echo that feeds itself is faded out over the last two seconds
    for (let i = 0; i < BL; i++) { L[i] *= g; R[i] *= g; pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i])); }
    out(L, R, BL);
    if (pk < 1e-4 && m.echo.spent && !m.on) break;
  }
}
// gathers blocks into pieces a second long before handing them on
function pieces(n, done) {
  const a = [new Float32Array(n), new Float32Array(n)]; let at = 0;
  const f = (L, R, k, from) => { for (let i = from || 0; i < k; i++) { a[0][at] = L[i]; a[1][at] = R[i]; if (++at === n) { done(a, n); at = 0; } } };
  f.end = () => { if (at) done(a, at); at = 0; };
  return f;
}
const safe = (s) => String(s || "").replace(/[\\/:*?"<>|&#%'\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim();
const trackName = (song, t) => (t + 1) + (safe(song.tracks[t].name) ? " " + safe(song.tracks[t].name) : "");

const AAC = (sr) => ({ codec: "mp4a.40.2", sampleRate: sr, numberOfChannels: 2, bitrate: 192000 });
const jobs = {
  async canM4a(d) {
    if (typeof AudioEncoder === "undefined") return false;
    try { return !!(await AudioEncoder.isConfigSupported(AAC(d.sr))).supported; } catch (e) { return false; }
  },
  async mix(d) {
    const song = d.song, m = machine(song), list = filled(song);
    if (d.fmt !== "m4a") {
      const w = new WavOut(song.sr, 2), p = pieces(song.sr, (a, n) => w.push(a, n));
      await roll(song, m, list, p, true); p.end();
      return { blob: w.end().blob(), secs: w.frames / song.sr };
    }
    const frames = []; let asc = null, bad = null, at = 0;
    const enc = new AudioEncoder({
      output: (c, meta) => { const b = new Uint8Array(c.byteLength); c.copyTo(b); frames.push(b); const x = meta && meta.decoderConfig && meta.decoderConfig.description; if (x) asc = new Uint8Array(x.buffer ? x.buffer.slice(x.byteOffset, x.byteOffset + x.byteLength) : x.slice(0)); },
      error: (e) => { bad = e; }
    });
    enc.configure(AAC(song.sr));
    const p = pieces(song.sr, (a, n) => {
      const x = new Float32Array(n * 2); x.set(a[0].subarray(0, n), 0); x.set(a[1].subarray(0, n), n);
      const u = new AudioData({ format: "f32-planar", sampleRate: song.sr, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(at / song.sr * 1e6), data: x });
      at += n; enc.encode(u); u.close();
    });
    p.wait = async () => { while (!bad && enc.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 4)); if (bad) throw bad; };
    await roll(song, m, list, p, true); p.end();
    await enc.flush(); enc.close();
    if (bad || !asc || !frames.length) throw bad || new Error("no M4A here");
    return { blob: m4a({ frames: frames, sr: song.sr, ch: 2, asc: asc, skip: 0, len: frames.length * 1024 }), secs: at / song.sr };
  },
  async tracks(d) {
    const song = d.song, list = filled(song), out = [];
    for (let j = 0; j < list.length; j++) {
      const t = list[j], tr = song.tracks[t], wet = d.how === "wet", ch = wet ? 2 : tr.ch, w = new WavOut(song.sr, ch, song.end), m = machine(song);
      part = [j / list.length, (j + 1) / list.length];
      if (wet) {
        m.master = false; m.fx = false; m.spd = m.spdTo = 1; m.wob = m.wobTo = 0; m.solo.fill(0); m.mute.fill(0); m.gates(); m.snap();
        const p = pieces(song.sr, (a, n) => { for (let c = 0; c < 2; c++) for (let i = 0; i < n; i++) a[c][i] = MTDSP.roof(a[c][i]); w.push(a, n); });
        let skip = 2;                        // what a sound loses in a strip, so the tracks still line up to the sample
        await roll(song, m, [t], (L, R, n) => { p(L, R, n, skip); skip = 0; }, false); p.end();
      } else {
        const feed = new Feed(song, m, [t]), N = song.sr, a = [new Float32Array(N), new Float32Array(N)], g = tr.peak > 0.999 ? 0.999 / tr.peak : 1;
        for (let p = 0; p < song.end; p += N) {
          await feed.to(p + N);
          for (let c = 0; c < ch; c++) { m.tape.read(t, c, p, N, a[c], 0); if (g !== 1) for (let i = 0; i < N; i++) a[c][i] *= g; }
          w.push(a, N); feed.drop(p + N); tell(p / song.end);
        }
      }
      w.end();
      out.push({ t: t, name: trackName(song, t) + ".wav", parts: w.parts, size: w.size, crc: w.crc, g: tr.peak > 0.999 ? 0.999 / tr.peak : 1 });
    }
    if (d.raw) return out;
    if (d.zip) return { blob: zip(out) };
    return { files: out.map((f) => ({ name: f.name, blob: new Blob(f.parts, { type: "audio/wav" }) })) };
  },
  async zip(d) {
    const song = d.song, files = await jobs.tracks({ song: song, how: "dry", raw: true });
    const doc = { app: "Music Multitrack", v: 1, name: song.name, sr: song.sr, n: song.n, main: song.main, echo: song.echo, click: song.click, loop: song.loop, link: song.link || null,
      tracks: song.tracks.map((tr, t) => { const f = files.find((x) => x.t === t); return { name: tr.name, k: tr.k, mute: tr.mute, solo: tr.solo, in: tr.in, file: f ? f.name : null, gain: f && f.g !== 1 ? 1 / f.g : 1 }; }) };
    return { blob: zip([entry("song.json", new TextEncoder().encode(JSON.stringify(doc, null, 1)))].concat(files)) };
  },
  async merge(d) {
    const song = d.song, m = machine(song);
    m.master = false; m.fx = !!d.echo; m.spd = m.spdTo = 1; m.wob = m.wobTo = 0;
    m.solo.fill(0); m.mute.fill(1); d.from.forEach((t) => { m.mute[t] = 0; }); m.gates(); m.snap();
    let list = [];
    const w = new Writer(2, 0, (c, i, k) => list.push({ tape: d.tape, c: c, i: i, d: k.d.buffer, s: k.s.buffer }));
    const save = async () => { const l = list; list = []; if (l.length) await MTStore.putChunks(song.id, l); };
    const p = pieces(CH, (a, n) => w.push(a, n)); let skip = 2;
    const out = (L, R, n) => { p(L, R, n, skip); skip = 0; }; out.wait = save;
    await roll(song, m, d.from, out, m.fx); p.end(); w.end(); await save();
    return { ch: 2 };
  },
  async lay(d) {                            // {id, tape, chs, at}
    let list = [];
    const n = d.chs[0].length, w = new Writer(d.chs.length, d.at, (c, i, k) => list.push({ tape: d.tape, c: c, i: i, d: k.d.buffer, s: k.s.buffer }));
    for (let p = 0; p < n; p += CH * 4) {
      const e = Math.min(n, p + CH * 4);
      w.push(d.chs.map((x) => x.subarray(p, e)), e - p);
      if (e === n) w.end();
      if (list.length) { const l = list; list = []; await MTStore.putChunks(d.id, l); }
      tell(e / n);
    }
    return { ch: d.chs.length, any: w.any };
  },
  async unzip(d) {                          // {blob, id}: writes the tapes and returns the document
    const files = await unzip(d.blob), names = Object.keys(files), js = names.find((n) => /(^|\/)song\.json$/.test(n));
    if (!js) throw new Error("not a song");
    const doc = JSON.parse(new TextDecoder().decode(await files[js]())), dir = js.slice(0, -"song.json".length);
    if (!Array.isArray(doc.tracks)) throw new Error("not a song");
    const tapes = [];
    for (let t = 0; t < 8; t++) {
      const tr = doc.tracks[t], f = tr && tr.file && files[dir + tr.file];
      tapes.push(null);
      if (!f) continue;
      const w = readWav(await f()), g = tr.gain > 0 ? tr.gain : 1, chs = w.chs.slice(0, 2);
      if (g !== 1) chs.forEach((x) => { for (let i = 0; i < x.length; i++) x[i] *= g; });
      if (!doc.sr) doc.sr = w.sr;
      tapes[t] = { tape: d.tapes[t], ch: chs.length };
      part = [t / 8, (t + 1) / 8];
      await jobs.lay({ id: d.id, tape: d.tapes[t], chs: chs, at: 0 });
    }
    return { doc: doc, tapes: tapes };
  }
};
onmessage = async (e) => {
  try { postMessage({ ok: await jobs[e.data.job](e.data) }); }
  catch (x) { postMessage({ err: String(x && x.message || x) }); }
};
