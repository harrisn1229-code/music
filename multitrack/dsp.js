/* Multitrack's sound: the channel strip, the one echo and spring reverb, the master bus and the
   click. Plain signal processing with no page and no audio nodes: the audio thread (worklet.js),
   the background renderer (render.js) and Node all run this same code, so a mix that is rendered
   sounds like the one that was heard.

   Strip   cut -> drive -> low, mid, high -> comp -> fader -> pan, with the echo send after the fader.
           The drive stage is always in the path: at zero it only rounds off what is played very hot.
   Echo    three playback heads on one loop of tape, their repeats fed back through a filter and a
           soft limiter (so it can be pushed until it feeds itself), into a pair of springs.
   Bus     push -> a compressor that leans back harder the more it is fed -> soft saturation ->
           level -> a ceiling just under full scale.

   Curves (knob position to sound) are in K, which the screen also uses for its labels. */
(function (G) {
  "use strict";
  const TAU = Math.PI * 2;
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const db = (x) => 20 * Math.log10(Math.max(1e-9, x));
  const undb = (x) => Math.pow(10, x / 20);

  const K = {
    fader: (x) => { const v = x / 0.75; return x <= 0.002 ? 0 : v * v * v; },   // 0.75 is unity, the top +7.5 dB
    cut: (x) => 25 * Math.pow(20, x),                 // 25 to 500 Hz (0 is off)
    frq: (x) => 200 * Math.pow(25, x),                // 200 Hz to 5 kHz
    send: (x) => x * x * 1.4,
    time: (x) => 0.055 * Math.pow(7.3, x),            // the first head, seconds: 55 to 400 ms
    fb: (x) => x * 1.12,                              // past about 0.9 of the way it feeds itself
    ret: (x) => x * x * 1.6,
    speed: (st) => Math.pow(2, st / 12)
  };

  /* ---------- filters (transposed direct form II, coefficients from the RBJ cookbook) ---------- */
  class Biquad {
    constructor() { this.b0 = 1; this.b1 = 0; this.b2 = 0; this.a1 = 0; this.a2 = 0; this.z = new Float64Array(4); }
    put(b0, b1, b2, a0, a1, a2) { const k = 1 / a0; this.b0 = b0 * k; this.b1 = b1 * k; this.b2 = b2 * k; this.a1 = a1 * k; this.a2 = a2 * k; }
    hp(f, q, sr) { const w = TAU * f / sr, c = Math.cos(w), a = Math.sin(w) / (2 * q); this.put((1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + a, -2 * c, 1 - a); }
    lp(f, q, sr) { const w = TAU * f / sr, c = Math.cos(w), a = Math.sin(w) / (2 * q); this.put((1 - c) / 2, 1 - c, (1 - c) / 2, 1 + a, -2 * c, 1 - a); }
    peak(f, q, g, sr) { const A = Math.pow(10, g / 40), w = TAU * f / sr, c = Math.cos(w), a = Math.sin(w) / (2 * q); this.put(1 + a * A, -2 * c, 1 - a * A, 1 + a / A, -2 * c, 1 - a / A); }
    shelf(high, f, g, sr) {
      const A = Math.pow(10, g / 40), w = TAU * f / sr, c = high ? -Math.cos(w) : Math.cos(w), a = Math.sin(w) / 2 * Math.SQRT2, s = 2 * Math.sqrt(A) * a, m = high ? -1 : 1;
      this.put(A * ((A + 1) - (A - 1) * c + s), m * 2 * A * ((A - 1) - (A + 1) * c), A * ((A + 1) - (A - 1) * c - s),
        (A + 1) + (A - 1) * c + s, m * -2 * ((A - 1) + (A + 1) * c), (A + 1) + (A - 1) * c - s);
    }
    run(x, n, c) {
      const b0 = this.b0, b1 = this.b1, b2 = this.b2, a1 = this.a1, a2 = this.a2, z = this.z, k = c * 2;
      let z1 = z[k], z2 = z[k + 1];
      for (let i = 0; i < n; i++) { const v = x[i], y = b0 * v + z1; z1 = b1 * v - a1 * y + z2; z2 = b2 * v - a2 * y; x[i] = y; }
      z[k] = z1; z[k + 1] = z2;
    }
    reset() { this.z.fill(0); }
  }

  /* Half-band filter for running the saturators at twice the rate: two chains of all-passes
     (polyphase IIR), so it costs next to nothing and is flat up to 20 kHz. */
  const HB = (function () {
    const n = 6, tr = 0.036, k0 = Math.tan((1 - tr * 2) * Math.PI / 4), k = k0 * k0, r = Math.pow(1 - k * k, 0.25);
    const e = 0.5 * (1 - r) / (1 + r), e4 = e * e * e * e, q = e * (1 + e4 * (2 + e4 * (15 + 150 * e4))), order = n * 2 + 1, out = [];
    for (let c = 1; c <= n; c++) {
      let num = 0, den = 0.5;
      for (let i = 0, j = 1; i < 12; i++, j = -j) num += Math.pow(q, i * (i + 1)) * Math.sin((i * 2 + 1) * c * Math.PI / order) * j;
      for (let i = 1, j = -1; i < 12; i++, j = -j) den += Math.pow(q, i * i) * Math.cos(i * 2 * c * Math.PI / order) * j;
      const w = num * Math.pow(q, 0.25) / den, w2 = w * w, x = Math.sqrt((1 - w2 * k) * (1 - w2 / k)) / (1 + w2);
      out.push((1 - x) / (1 + x));
    }
    return out;
  })();
  const H0 = HB[0], H1 = HB[1], H2 = HB[2], H3 = HB[3], H4 = HB[4], H5 = HB[5];

  /* The soft saturator, x / sqrt(1 + x²), at twice the rate. `g` drives it, `o` is the level after,
     `bias` leans it to one side for even harmonics. */
  class Sat {
    constructor() { this.u = new Float64Array(12); this.d = new Float64Array(12); this.dc = 0; this.dx = 0; }
    reset() { this.u.fill(0); this.d.fill(0); this.dc = 0; this.dx = 0; }
    run(x, n, g0, g1, o0, o1, bias) {
      const u = this.u, d = this.d, dg = (g1 - g0) / n, dO = (o1 - o0) / n, fb = bias / Math.sqrt(1 + bias * bias);
      let g = g0, o = o0, dc = this.dc, dx = this.dx;
      for (let i = 0; i < n; i++) {
        g += dg; o += dO;
        const v = x[i] * g + bias;
        let a = v, b = v, t;
        t = (a - u[1]) * H0 + u[0]; u[0] = a; u[1] = t; a = t;
        t = (a - u[3]) * H2 + u[2]; u[2] = a; u[3] = t; a = t;
        t = (a - u[5]) * H4 + u[4]; u[4] = a; u[5] = t; a = t;
        t = (b - u[7]) * H1 + u[6]; u[6] = b; u[7] = t; b = t;
        t = (b - u[9]) * H3 + u[8]; u[8] = b; u[9] = t; b = t;
        t = (b - u[11]) * H5 + u[10]; u[10] = b; u[11] = t; b = t;
        a = a / Math.sqrt(1 + a * a) - fb; b = b / Math.sqrt(1 + b * b) - fb;
        t = a; a = b; b = t;                 // the later of the two goes through the first chain
        t = (a - d[1]) * H0 + d[0]; d[0] = a; d[1] = t; a = t;
        t = (a - d[3]) * H2 + d[2]; d[2] = a; d[3] = t; a = t;
        t = (a - d[5]) * H4 + d[4]; d[4] = a; d[5] = t; a = t;
        t = (b - d[7]) * H1 + d[6]; d[6] = b; d[7] = t; b = t;
        t = (b - d[9]) * H3 + d[8]; d[8] = b; d[9] = t; b = t;
        t = (b - d[11]) * H5 + d[10]; d[10] = b; d[11] = t; b = t;
        const y = 0.5 * (a + b);
        dc = y - dx + 0.9992 * dc; dx = y;   // leaning to one side leaves an offset: take it out
        x[i] = (bias ? dc : y) * o;
      }
      this.dc = dc; this.dx = dx;
    }
  }

  /* First-order high shelf and its exact opposite: the top is lifted into the saturator and let
     back down after it, so the highs soften first, the way tape does it. */
  class Tilt {
    constructor(f, sr) { this.w = Math.tan(Math.PI * f / sr); this.p = new Float64Array(2); this.q = new Float64Array(2); }
    reset() { this.p.fill(0); this.q.fill(0); }
    up(x, n, c, h) { this.go(x, n, this.p, c, h, 1); }
    down(x, n, c, h) { this.go(x, n, this.q, c, 1, h); }
    go(x, n, z, c, num, den) {              // (num·s + w) / (den·s + w)
      const w = this.w, k = 1 / (den + w), b0 = (num + w) * k, b1 = (w - num) * k, a1 = (w - den) * k;
      let s = z[c];
      for (let i = 0; i < n; i++) { const v = x[i], y = b0 * v + s; s = b1 * v - a1 * y; x[i] = y; }
      z[c] = s;
    }
  }

  /* A compressor worked out every 16 samples: soft knee, quick to grab, and a release in two
     stages (what it holds for long lets go slowly). gain[] gets the gain for each sample. */
  const HOP = 16;
  class Squeeze {
    constructor(sr, o) {
      this.sr = sr; const k = (s) => Math.exp(-HOP / (sr * s));
      this.at = k(o.attack); this.rf = k(o.fast); this.as = k(o.hold); this.rs = k(o.slow); this.mix = o.mix;
      this.e = 0; this.s = 0; this.g = 1; this.red = 0;
    }
    reset() { this.e = 0; this.s = 0; this.g = 1; this.red = 0; }
    run(L, R, n, thr, ratio, knee, make, gain) {
      const sl = 1 / ratio - 1;
      for (let o = 0; o < n; o += HOP) {
        const m = Math.min(HOP, n - o);
        let pk = 1e-6;
        for (let i = o; i < o + m; i++) { const a = L[i] < 0 ? -L[i] : L[i]; if (a > pk) pk = a; }
        if (R) for (let i = o; i < o + m; i++) { const a = R[i] < 0 ? -R[i] : R[i]; if (a > pk) pk = a; }
        const over = 8.685889638 * Math.log(pk) - thr;
        const want = over <= -knee / 2 ? 0 : over < knee / 2 ? sl * (over + knee / 2) * (over + knee / 2) / (2 * knee) : sl * over;
        this.e = want < this.e ? want + (this.e - want) * this.at : want + (this.e - want) * this.rf;
        this.s = want < this.s ? want + (this.s - want) * this.as : want + (this.s - want) * this.rs;
        const red = Math.min(this.e, this.s * this.mix), g = Math.exp((red + make) * 0.1151292546), d = (g - this.g) / m;
        let v = this.g;
        for (let i = o; i < o + m; i++) { v += d; gain[i] = v; }
        this.g = g; this.red = red;
      }
    }
  }

  /* ---------- the channel strip ---------- */
  const STRIP = { cut: 0, lo: 0, mid: 0, frq: 0.45, hi: 0, drv: 0, cmp: 0, snd: 0, pan: 0, vol: 0.75 };
  const near = (a, b) => Math.abs(a - b) < 1e-4;
  class Strip {
    constructor(sr) {
      this.sr = sr;
      this.to = Object.assign({}, STRIP);      // where the knobs are
      this.v = Object.assign({}, STRIP);       // where the sound is: it follows in a few hundredths of a second
      this.on = 1; this.o = 1; this.eqDirty = true;
      this.fCut = new Biquad(); this.fLo = new Biquad(); this.fMid = new Biquad(); this.fHi = new Biquad();
      this.sat = [new Sat(), new Sat()]; this.tilt = new Tilt(2600, sr);
      this.sq = new Squeeze(sr, { attack: 0.003, fast: 0.08, hold: 0.2, slow: 0.45, mix: 0.55 });
      this.gain = new Float32Array(128);
      this.gl = 0; this.gr = 0; this.gs = 0; this.dg = 0.5; this.dO = 1;
      this.quiet = 1e9; this.pl = 0; this.pr = 0; this.fresh = true;
      this.make = 0;
    }
    set(k, x) { if (k in this.to) this.to[k] = +x || 0; }
    snap() { Object.assign(this.v, this.to); this.o = this.on; this.eqDirty = true; this.fresh = true; }   // jump there (loading a song)
    glide() {
      const v = this.v, to = this.to;
      let eq = this.eqDirty;
      for (const k in v) {
        if (v[k] === to[k]) continue;
        v[k] += (to[k] - v[k]) * 0.16;
        if (near(v[k], to[k])) v[k] = to[k];
        if (k !== "vol" && k !== "pan" && k !== "snd") eq = true;
      }
      if (!eq) return;
      this.eqDirty = false;
      const sr = this.sr, top = sr * 0.45;
      if (v.cut > 0.01) this.fCut.hp(K.cut(v.cut), 0.72, sr);
      if (v.lo) this.fLo.shelf(false, 120, v.lo, sr);
      if (v.mid) this.fMid.peak(Math.min(top, K.frq(v.frq)), 0.8, v.mid, sr);
      if (v.hi) this.fHi.shelf(true, Math.min(top, 7000), v.hi, sr);
      const nom = -12, thr = -8 - 30 * Math.pow(v.cmp, 0.8), r = 1 + 5 * v.cmp;
      this.make = v.cmp ? 0.85 * Math.max(0, nom - thr) * (1 - 1 / r) + 2 * v.cmp : 0;
    }
    /* L (and R when the track is stereo) are changed in place; the result is added into outL and
       outR and, for the echo, into send. Returns whether the strip made any sound. */
    run(L, R, n, some, outL, outR, send) {
      this.quiet = some ? 0 : this.quiet + n;
      if (this.quiet > this.sr) {
        if (this.quiet < 1e8) {
          this.quiet = 1e9; this.sq.reset(); this.tilt.reset();
          [this.fCut, this.fLo, this.fMid, this.fHi, this.sat[0], this.sat[1]].forEach((f) => f.reset());
        }
        this.snap(); this.pl = 0; this.pr = 0;
        return false;
      }
      this.glide();
      const v = this.v, chs = R ? 2 : 1;
      const g1 = 0.5 * Math.pow(26, v.drv), nom = 0.3 * g1, o1 = 0.3 / (nom / Math.sqrt(1 + nom * nom)), bias = 0.28 * v.drv, h = 1 + 0.7 * v.drv;
      if (this.fresh) { this.dg = g1; this.dO = o1; }
      for (let c = 0; c < chs; c++) {
        const x = c ? R : L;
        if (v.cut > 0.01) this.fCut.run(x, n, c);
        if (v.drv) this.tilt.up(x, n, c, h);
        this.sat[c].run(x, n, this.dg, g1, this.dO, o1, bias);
        if (v.drv) this.tilt.down(x, n, c, h);
        if (v.lo) this.fLo.run(x, n, c);
        if (v.mid) this.fMid.run(x, n, c);
        if (v.hi) this.fHi.run(x, n, c);
      }
      this.dg = g1; this.dO = o1;
      if (v.cmp) {
        const gain = this.gain;
        this.sq.run(L, R, n, -8 - 30 * Math.pow(v.cmp, 0.8), 1 + 5 * v.cmp, 12, this.make, gain);
        for (let i = 0; i < n; i++) L[i] *= gain[i];
        if (R) for (let i = 0; i < n; i++) R[i] *= gain[i];
      } else this.sq.reset();
      // pan: a mono track is unity in the middle and +3 dB hard over; a stereo one is a balance
      this.o += (this.on - this.o) * 0.35; if (near(this.o, this.on)) this.o = this.on;
      const f = K.fader(v.vol) * this.o;
      let gl, gr;
      if (R) { gl = f * Math.min(1, 1 - v.pan); gr = f * Math.min(1, 1 + v.pan); }
      else { const a = (v.pan + 1) * Math.PI / 4; gl = f * Math.cos(a) * Math.SQRT2; gr = f * Math.sin(a) * Math.SQRT2; }
      const gs = f * K.send(v.snd) * (R ? 0.5 : 1);
      if (this.fresh) { this.gl = gl; this.gr = gr; this.gs = gs; this.fresh = false; }
      const dl = (gl - this.gl) / n, dr = (gr - this.gr) / n, ds = (gs - this.gs) / n, S = R || L;
      let a = this.gl, b = this.gr, e = this.gs, pl = 0, pr = 0;
      for (let i = 0; i < n; i++) {
        a += dl; b += dr; e += ds;
        const x = L[i], y = S[i], l = x * a, r = y * b;
        outL[i] += l; outR[i] += r;
        send[i] += (R ? x + y : x) * e;
        const al = l < 0 ? -l : l, ar = r < 0 ? -r : r;
        if (al > pl) pl = al;
        if (ar > pr) pr = ar;
      }
      this.gl = gl; this.gr = gr; this.gs = gs; this.pl = pl; this.pr = pr;
      return true;
    }
  }

  /* ---------- echo and springs ---------- */
  const ECHO = { time: 0.55, fb: 0.35, h1: 1, h2: 0, h3: 0, echo: 0.6, spring: 0.35 };
  function hermite(b, m, p) {               // the loop of echo tape between two samples
    const i = Math.floor(p), f = p - i, y0 = b[(i - 1) & m], y1 = b[i & m], y2 = b[(i + 1) & m], y3 = b[(i + 2) & m];
    const c1 = 0.5 * (y2 - y0), c2 = y0 - 2.5 * y1 + 2 * y2 - 0.5 * y3, c3 = 0.5 * (y3 - y0) + 1.5 * (y1 - y2);
    return ((c3 * f + c2) * f + c1) * f + y1;
  }
  /* A spring, at half the sample rate: a delay line with feedback whose signal passes through a long
     chain of all-passes each time round. They hold the higher notes back more than the low ones,
     which is the chirp and splash of a real one. */
  class Spring {
    constructor(sr, o) {
      this.M = o.stages; this.S = o.stretch; this.a = o.a;
      this.ap = new Float32Array(this.M * this.S); this.r = 0;
      this.len = Math.round(o.delay * sr); this.dl = new Float32Array(4096); this.w = 0;
      this.g = -Math.pow(10, -3 * (o.delay + 0.012) / o.decay); this.lp = 0; this.k = 1 - Math.exp(-TAU * o.damp / sr);
      this.hp = 0; this.ph = o.phase; this.dph = TAU * o.rate / sr; this.dep = o.depth;
      this.f1 = 0; this.f2 = 0; this.kf = 1 - Math.exp(-TAU * o.top / sr);
    }
    reset() { this.ap.fill(0); this.dl.fill(0); this.lp = this.hp = this.f1 = this.f2 = 0; }
    step(x) {
      const dl = this.dl;
      this.ph += this.dph; if (this.ph > TAU) this.ph -= TAU;
      const back = hermite(dl, 4095, this.w - this.len + this.dep * Math.sin(this.ph));
      this.lp += (back - this.lp) * this.k;
      this.hp += (this.lp - this.hp) * 0.012;
      let v = x + (this.lp - this.hp) * this.g;
      const ap = this.ap, M = this.M, S = this.S, a = this.a;
      let j = this.r;
      for (let m = 0; m < M; m++) { const y = a * v + ap[j]; ap[j] = v - a * y; v = y; j += S; }
      this.r = this.r + 1 === S ? 0 : this.r + 1;
      this.w = (this.w + 1) & 4095;
      dl[this.w] = v;
      this.f1 += (back - this.f1) * this.kf; this.f2 += (this.f1 - this.f2) * this.kf;
      return this.f2;
    }
  }
  class Echo {
    constructor(sr) {
      this.sr = sr; this.to = Object.assign({}, ECHO); this.v = Object.assign({}, ECHO);
      this.N = 1; while (this.N < sr * 1.5) this.N *= 2;
      this.b = new Float32Array(this.N); this.w = 0; this.d = 0;
      this.lp = 0; this.lp2 = 0; this.hp = 0; this.sl = 0; this.sh = 0; this.t = 0; this.quiet = 1e9;
      this.kl = 1 - Math.exp(-TAU * 4600 / sr); this.kh = 1 - Math.exp(-TAU * 140 / sr); this.ks = 1 - Math.exp(-TAU * 5600 / sr);
      const h = sr / 2;
      this.s = [
        new Spring(h, { stages: 64, stretch: 2, a: 0.62, delay: 0.0331, decay: 3.3, damp: 3300, top: 5200, phase: 0, rate: 0.61, depth: 1.6 }),
        new Spring(h, { stages: 56, stretch: 2, a: 0.58, delay: 0.0413, decay: 3.7, damp: 2900, top: 4900, phase: 2, rate: 0.47, depth: 1.9 })
      ];
      this.half = new Float64Array(2); this.yl = new Float64Array(3); this.yr = new Float64Array(3); this.odd = 0;
    }
    set(k, x) { if (k in this.to) this.to[k] = +x || 0; }
    snap() { Object.assign(this.v, this.to); this.d = 0; }
    get asleep() { return this.quiet > this.sr * 4; }
    get spent() { return this.quiet > this.d * 3.2 + this.sr * 0.1; }      // nothing on its loop still to come round
    clear() { this.b.fill(0); this.s.forEach((s) => s.reset()); this.lp = this.lp2 = this.hp = this.sl = this.sh = 0; this.yl.fill(0); this.yr.fill(0); this.half.fill(0); this.quiet = 1e9; }
    run(x, n, L, R) {
      let pk = 0;
      for (let i = 0; i < n; i++) { const a = x[i] < 0 ? -x[i] : x[i]; if (a > pk) pk = a; }
      if (pk > 1e-6) { if (this.asleep) this.clear(); this.quiet = 0; }
      if (this.asleep) { this.snap(); return; }
      const v = this.v, to = this.to;
      for (const k in v) if (k !== "time") { v[k] += (to[k] - v[k]) * 0.12; if (near(v[k], to[k])) v[k] = to[k]; }
      const sr = this.sr, b = this.b, m = this.N - 1, want = K.time(to.time) * sr, kd = 1 - Math.exp(-1 / (sr * 0.16));
      if (!this.d) this.d = want;
      const cnt = Math.max(1, v.h1 + v.h2 + v.h3), h1 = v.h1, h2 = v.h2, h3 = v.h3, fb = K.fb(v.fb) / Math.pow(cnt, 0.75);
      const ge = K.ret(v.echo) / Math.sqrt(cnt), gs = K.ret(v.spring) * 0.9, s0 = this.s[0], s1 = this.s[1], yl = this.yl, yr = this.yr;
      const rep = 0.5 * Math.min(1, v.echo * 1.5);
      let loud = 0;
      for (let i = 0; i < n; i++) {
        this.d += (want - this.d) * kd;       // the motor takes a moment to change speed, and the pitch bends with it
        this.t += 1 / sr;
        const wob = 1 + 0.0011 * Math.sin(TAU * 0.83 * this.t) + 0.00022 * Math.sin(TAU * 6.1 * this.t), d = this.d * wob, w = this.w;
        const a1 = h1 > 0.001 ? hermite(b, m, w - d) : 0, a2 = h2 > 0.001 ? hermite(b, m, w - 2 * d) : 0, a3 = h3 > 0.001 ? hermite(b, m, w - 3 * d) : 0;
        const e1 = a1 * h1, e2 = a2 * h2, e3 = a3 * h3;
        let y = x[i] + (e1 + e2 + e3) * fb;
        this.lp += (y - this.lp) * this.kl; this.lp2 += (this.lp - this.lp2) * 0.75; this.hp += (this.lp2 - this.hp) * this.kh;
        y = (this.lp2 - this.hp) * 1.05;
        this.w = (w + 1) & m;
        b[this.w] = y / Math.sqrt(1 + 0.8 * y * y);
        // the springs hear the playing and its repeats; they run on every other sample
        this.sl += (x[i] + rep * (e1 + e2 + e3) - this.sl) * this.ks; this.sh += (this.sl - this.sh) * this.kh;
        this.half[this.odd] = this.sl - this.sh;
        if (this.odd) {
          const z = 0.5 * (this.half[0] + this.half[1]), a = s0.step(z), c = s1.step(z);
          yl[0] = yl[1]; yl[1] = a * 0.92 + c * 0.38; yr[0] = yr[1]; yr[1] = c * 0.92 + a * 0.38;
        }
        const pl = this.odd ? 0.5 * (yl[0] + yl[1]) : yl[1], pr = this.odd ? 0.5 * (yr[0] + yr[1]) : yr[1];
        this.odd ^= 1;
        const l = (e1 * 0.8 + e2 * 0.95 + e3 * 0.62) * ge + pl * gs, r = (e1 * 0.8 + e2 * 0.62 + e3 * 0.95) * ge + pr * gs;
        L[i] += l; R[i] += r;
        const al = l < 0 ? -l : l, ab = b[this.w] < 0 ? -b[this.w] : b[this.w];
        if (al > loud) loud = al;
        if (ab > loud) loud = ab;
      }
      this.quiet = loud > 3e-5 ? 0 : this.quiet + n;
    }
  }

  /* ---------- the master bus ---------- */
  const BUS = { push: 0, vol: 0.75 };
  class Bus {
    constructor(sr) {
      this.sr = sr; this.to = Object.assign({}, BUS); this.v = Object.assign({}, BUS);
      this.sq = new Squeeze(sr, { attack: 0.018, fast: 0.12, hold: 0.25, slow: 1.1, mix: 0.7 });
      this.sat = [new Sat(), new Sat()]; this.gain = new Float32Array(128);
      this.p = 1; this.g = 1; this.fresh = true; this.pl = 0; this.pr = 0; this.red = 0;
    }
    set(k, x) { if (k in this.to) this.to[k] = +x || 0; }
    snap() { Object.assign(this.v, this.to); this.fresh = true; }
    run(L, R, n) {
      const v = this.v, to = this.to;
      for (const k in v) { v[k] += (to[k] - v[k]) * 0.16; if (near(v[k], to[k])) v[k] = to[k]; }
      const p1 = undb(v.push), g1 = K.fader(v.vol);
      if (this.fresh) { this.p = p1; this.g = g1; this.fresh = false; }
      const dp = (p1 - this.p) / n; let p = this.p;
      for (let i = 0; i < n; i++) { p += dp; L[i] *= p; R[i] *= p; }
      this.p = p1;
      const gain = this.gain;
      this.sq.run(L, R, n, -11, 3, 10, 2.2, gain);
      this.red = this.sq.red;
      for (let i = 0; i < n; i++) { L[i] *= gain[i]; R[i] *= gain[i]; }
      this.sat[0].run(L, n, 0.72, 0.72, 1.42, 1.42, 0); this.sat[1].run(R, n, 0.72, 0.72, 1.42, 1.42, 0);
      const dg = (g1 - this.g) / n; let g = this.g, pl = 0, pr = 0;
      for (let i = 0; i < n; i++) {
        g += dg;
        const l = roof(L[i] * g), r = roof(R[i] * g);
        L[i] = l; R[i] = r;
        const al = l < 0 ? -l : l, ar = r < 0 ? -r : r;
        if (al > pl) pl = al;
        if (ar > pr) pr = ar;
      }
      this.g = g1; this.pl = pl; this.pr = pr;
    }
  }
  function roof(x) {                         // straight up to 0.8, then bends to stay under 0.985
    const a = x < 0 ? -x : x;
    if (a <= 0.8) return x;
    const y = 0.8 + 0.185 * (1 - Math.exp(-(a - 0.8) / 0.185));
    return x < 0 ? -y : y;
  }

  /* ---------- the click ---------- */
  class Click {
    constructor(sr) {
      const n = Math.round(sr * 0.05), make = (f, g) => {
        const b = new Float32Array(n); let s = 1;
        for (let i = 0; i < n; i++) {
          const t = i / sr; s = (s * 16807) % 2147483647;
          b[i] = g * (Math.sin(TAU * f * t) * Math.exp(-t / 0.0065) + 0.35 * (s / 1073741823 - 1) * Math.exp(-t / 0.0018)) * Math.min(1, i / (sr * 0.0004));
        }
        return b;
      };
      this.hi = make(2300, 0.62); this.lo = make(1600, 0.42); this.b = null; this.i = 0; this.vol = 0.5;
    }
    hit(acc) { this.b = acc ? this.hi : this.lo; this.i = 0; }
    run(L, R, from, to) {
      const b = this.b; if (!b) return;
      const g = this.vol * this.vol * 1.5;
      let i = this.i;
      for (let j = from; j < to && i < b.length; j++, i++) { const v = b[i] * g; L[j] += v; R[j] += v; }
      this.i = i; if (i >= b.length) this.b = null;
    }
  }

  G.MTDSP = { K: K, STRIP: STRIP, ECHO: ECHO, BUS: BUS, Biquad: Biquad, Sat: Sat, Tilt: Tilt, Squeeze: Squeeze, Strip: Strip, Echo: Echo, Spring: Spring, Bus: Bus, Click: Click, roof: roof, db: db, undb: undb, clamp: clamp };
})(globalThis);
