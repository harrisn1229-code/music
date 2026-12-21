/* Multitrack's tape: eight tracks of audio in chunks, how they are read at any speed and how a take
   is written onto them. No page and no audio nodes, so the same code runs on the audio thread
   (worklet.js), in the background renderer (render.js) and in Node.

   Storage. A chunk is 32768 samples (CH) kept as 16-bit integers with one scale per 512 of them
   (SUB). The scale is the loudest sample of that stretch, so quiet playing still gets all 16 bits:
   the rounding sits about 96 dB under whatever is being played, not under full scale. The scales are
   also the waveform the screen draws. Blank tape is a missing chunk. A chunk is never changed once it
   is on the tape; a recording puts a new one in its place.

   Reading. Positions are in tape samples. At normal speed a track is read exactly as it was written;
   at any other speed (varispeed, warble, a device running at another sample rate) it goes through a
   windowed sinc, with its cut-off lowered when the tape runs fast so nothing folds back.

   Recording. A Take is one pass of one track. It starts and ends on any sample, joined to what was
   already there by a crossfade of a few milliseconds (XF). */
(function (G) {
  "use strict";
  const CH = 32768, SUB = 512, NS = CH / SUB, TRACKS = 8, XF = 128;

  function pack(f, d, at, s) {            // one SUB of floats into a chunk, at sample `at` of it
    let pk = 0;
    for (let i = 0; i < SUB; i++) { const v = f[i] < 0 ? -f[i] : f[i]; if (v > pk) pk = v; }
    if (!(pk > 1e-7 && pk < 1e6)) { d.fill(0, at, at + SUB); s[at / SUB] = 0; return; }
    const k = 32767 / pk;
    for (let i = 0; i < SUB; i++) d[at + i] = Math.round(f[i] * k);
    s[at / SUB] = pk;
  }
  function blank() { return { d: new Int16Array(CH), s: new Float32Array(NS) }; }

  class Tape {
    constructor() {
      this.tr = [];
      for (let t = 0; t < TRACKS; t++) this.tr.push({ ch: 1, c: [[], []] });
    }
    clear(t, ch) { this.tr[t] = { ch: ch || 1, c: [[], []] }; }
    put(t, c, i, k) { const a = this.tr[t].c[c]; while (a.length <= i) a.push(null); a[i] = k; }
    isBlank(t) {
      const c = this.tr[t].c;
      return !c[0].some(Boolean) && !c[1].some(Boolean);
    }
    // n samples from `at` into out[o…]. Returns false when all of it was blank.
    read(t, c, at, n, out, o) {
      const a = this.tr[t].c[c];
      let any = false;
      while (n > 0) {
        if (at < 0) {
          const z = Math.min(n, -at);
          out.fill(0, o, o + z); at += z; o += z; n -= z;
          continue;
        }
        const i = Math.floor(at / CH), off = at - i * CH, so = off % SUB, k = Math.min(n, SUB - so);
        const ck = i < a.length ? a[i] : null, g = ck ? ck.s[(off - so) / SUB] / 32767 : 0;
        if (g === 0) out.fill(0, o, o + k);
        else { const d = ck.d; any = true; for (let j = 0; j < k; j++) out[o + j] = d[off + j] * g; }
        at += k; o += k; n -= k;
      }
      return any;
    }
    // where the track's sound ends (to within SUB samples); 0 when it is blank
    end(t) {
      let e = 0;
      this.tr[t].c.forEach((a) => {
        for (let i = a.length - 1; i >= 0; i--) {
          if (!a[i]) continue;
          let j = NS - 1; while (j >= 0 && !(a[i].s[j] > 0)) j--;
          if (j >= 0) { e = Math.max(e, i * CH + (j + 1) * SUB); break; }
        }
      });
      return e;
    }
  }

  /* ---------- reading at any speed ---------- */
  const PH = 256;                         // phases between two samples (interpolated in between)
  function kaiser(x, b) { let s = 1, t = 1; for (let k = 1; k < 24; k++) { t *= (b * Math.sqrt(1 - x * x) / 2 / k) ** 2; s += t; } return s; }
  function table(taps, cut) {
    const T = new Float32Array((PH + 1) * taps), h = taps / 2, b = 7;
    for (let p = 0; p <= PH; p++) {
      let sum = 0;
      for (let k = 0; k < taps; k++) {
        const x = k - (h - 1) - p / PH, u = x / h, a = Math.PI * x * cut;
        const v = Math.abs(u) >= 1 ? 0 : (Math.abs(a) < 1e-9 ? 1 : Math.sin(a) / a) * kaiser(u, b);
        T[p * taps + k] = v; sum += v;
      }
      for (let k = 0; k < taps; k++) T[p * taps + k] /= sum;
    }
    return { taps: taps, T: T };
  }
  const TABLES = [];                      // built when first needed: [fastest step it is good for, table]
  function tableFor(step) {
    const want = step <= 1.03 ? 0 : step <= 1.3 ? 1 : step <= 1.65 ? 2 : step <= 2.1 ? 3 : 4;
    if (!TABLES[want]) TABLES[want] = want === 0 ? table(16, 1) : table(32, [0, 1 / 1.3, 1 / 1.65, 1 / 2.1, 1 / 6][want]);
    return TABLES[want];
  }
  /* Every track is read at the same positions, so aim() works those out once and pull() applies
     them to one track. */
  class Reader {
    constructor(block) {
      this.w = new Float32Array(block * 32); this.b = new Int32Array(block);
      this.buf = new Float32Array(block * 7 + 64);
      this.n = 0; this.taps = 16; this.direct = true; this.lo = 0; this.len = 0;
    }
    aim(p, o, n, step) {
      this.n = n;
      if (!n) return;
      const first = p[o], last = p[o + n - 1];
      this.direct = Number.isInteger(first) && (n === 1 || last - first === n - 1);
      if (this.direct) { this.lo = first; return; }
      const tb = tableFor(step), taps = tb.taps, T = tb.T, h = taps / 2, w = this.w, b = this.b;
      this.taps = taps;
      this.lo = Math.floor(Math.min(first, last)) - h + 1;
      this.len = Math.min(this.buf.length, Math.floor(Math.max(first, last)) + h + 1 - this.lo);
      for (let i = 0; i < n; i++) {
        const q = p[o + i], f = Math.floor(q), x = (q - f) * PH, j = Math.floor(x), r = x - j, a = j * taps, z = i * taps;
        b[i] = Math.max(0, Math.min(this.len - taps, f - h + 1 - this.lo));
        for (let k = 0; k < taps; k++) w[z + k] = T[a + k] + (T[a + taps + k] - T[a + k]) * r;
      }
    }
    pull(tape, t, c, out, o) {
      if (!this.n) return false;
      if (this.direct) return tape.read(t, c, this.lo, this.n, out, o);
      const buf = this.buf, any = tape.read(t, c, this.lo, this.len, buf, 0), taps = this.taps, w = this.w, b = this.b;
      if (!any) { out.fill(0, o, o + this.n); return false; }
      for (let i = 0; i < this.n; i++) {
        let s = 0; const z = i * taps, q = b[i];
        for (let k = 0; k < taps; k++) s += buf[q + k] * w[z + k];
        out[o + i] = s;
      }
      return true;
    }
  }

  /* ---------- recording ---------- */
  class Take {
    constructor(tape, t, p0, ch) {
      this.tape = tape; this.t = t; this.ch = ch;
      this.p0 = p0; this.p = p0;           // where it started; the next sample to be written
      this.i = -1; this.k = null;          // the chunk being filled, and its data per channel
      this.done = [];                      // chunks finished: {c, i, k}
      this.f = []; this.pre = [];
      const so = p0 % SUB;
      for (let c = 0; c < ch; c++) {
        const f = new Float32Array(SUB), pre = new Float32Array(XF);
        if (so) tape.read(t, c, p0 - so, so, f, 0);
        tape.read(t, c, p0, XF, pre, 0);
        this.f.push(f); this.pre.push(pre);
      }
    }
    open(i) {
      if (this.k) this.shelve();
      this.i = i; this.k = [];
      for (let c = 0; c < this.ch; c++) {
        const a = this.tape.tr[this.t].c[c], old = i < a.length ? a[i] : null;
        this.k.push(old ? { d: old.d.slice(), s: old.s.slice() } : blank());
      }
    }
    shelve() { for (let c = 0; c < this.ch; c++) this.done.push({ c: c, i: this.i, k: this.k[c] }); }
    write(a, b) {
      const p = this.p, i = Math.floor(p / CH), off = p - i * CH, so = off % SUB;
      if (i !== this.i) this.open(i);
      const n = p - this.p0;
      if (n < XF) {
        const w = (n + 0.5) / XF;
        a = a * w + this.pre[0][n] * (1 - w);
        if (this.ch > 1) b = b * w + this.pre[1][n] * (1 - w);
      }
      this.f[0][so] = a;
      if (this.ch > 1) this.f[1][so] = b;
      if (so === SUB - 1) for (let c = 0; c < this.ch; c++) pack(this.f[c], this.k[c].d, off - so, this.k[c].s);
      this.p = p + 1;
    }
    // finished chunks that nothing can touch any more (close() may still fade the last few samples)
    ready() {
      if (!this.done.length || this.p - (this.done[this.done.length - 1].i + 1) * CH < SUB) return null;
      const d = this.done; this.done = [];
      return d;
    }
    // end it here: fade back into what was on the tape, and hand over every chunk not yet taken
    close() {
      const p1 = this.p, len = p1 - this.p0;
      if (!len || !this.k) return [];
      const so = p1 % SUB, tape = this.tape, t = this.t;
      if (so) {                            // the rest of the stretch being filled is the old tape
        for (let c = 0; c < this.ch; c++) {
          tape.read(t, c, p1, SUB - so, this.f[c], so);
          pack(this.f[c], this.k[c].d, (p1 - so) - this.i * CH, this.k[c].s);
        }
      }
      this.shelve(); this.k = null;
      const X = Math.min(XF, len >> 1), f = new Float32Array(SUB), old = new Float32Array(SUB);
      if (X) for (let c = 0; c < this.ch; c++) {
        for (let q = Math.floor((p1 - X) / SUB) * SUB; q < p1; q += SUB) {
          const ci = Math.floor(q / CH), e = this.done.find((x) => x.c === c && x.i === ci);
          if (!e) continue;
          const at = q - ci * CH, g = e.k.s[at / SUB] / 32767;
          for (let j = 0; j < SUB; j++) f[j] = e.k.d[at + j] * g;
          tape.read(t, c, q, SUB, old, 0);
          for (let j = Math.max(0, p1 - X - q); j < Math.min(SUB, p1 - q); j++) {
            const w = (p1 - (q + j) - 0.5) / X;
            f[j] = f[j] * w + old[j] * (1 - w);
          }
          pack(f, e.k.d, at, e.k.s);
        }
      }
      const d = this.done; this.done = [];
      return d;
    }
  }

  /* Whole stretches of floats onto blank tape (imports, merges): feed it in pieces of any size, from
     position 0 or later; each full chunk goes to `out(c, i, chunk)`. */
  class Writer {
    constructor(ch, at, out) {
      this.ch = ch; this.p = Math.max(0, at | 0); this.out = out; this.f = []; this.k = null; this.i = -1; this.any = false;
      for (let c = 0; c < ch; c++) this.f.push(new Float32Array(SUB));
    }
    push(chs, n) {
      for (let j = 0; j < n; j++) {
        const p = this.p, i = Math.floor(p / CH), off = p - i * CH, so = off % SUB;
        if (i !== this.i) { this.flush(); this.i = i; this.k = []; for (let c = 0; c < this.ch; c++) this.k.push(blank()); }
        for (let c = 0; c < this.ch; c++) this.f[c][so] = chs[c][j];
        if (so === SUB - 1) for (let c = 0; c < this.ch; c++) { pack(this.f[c], this.k[c].d, off - so, this.k[c].s); this.f[c].fill(0); }
        this.p = p + 1;
      }
    }
    flush() { if (this.k) for (let c = 0; c < this.ch; c++) if (this.k[c].s.some((v) => v > 0)) { this.any = true; this.out(c, this.i, this.k[c]); } this.k = null; }
    end() {
      const so = this.p % SUB;
      if (so && this.k) for (let c = 0; c < this.ch; c++) { this.f[c].fill(0, so); pack(this.f[c], this.k[c].d, (this.p - so) - this.i * CH, this.k[c].s); }
      this.flush();
    }
  }

  G.MTTape = { CH: CH, SUB: SUB, NS: NS, TRACKS: TRACKS, XF: XF, Tape: Tape, Reader: Reader, Take: Take, Writer: Writer };
})(globalThis);
