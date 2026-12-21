/* Multitrack's machine: the transport, the tape, the strips, the echo and the bus put together, one
   block of up to 128 frames at a time. The audio thread runs it live (worklet.js) and the renderer runs
   it as fast as it can (render.js), so both make the same sound.

   Position is in tape samples and may be negative (a count-in before the start of the tape). Speed
   and warble only change how fast the position moves and where the tape is read; nothing is resampled
   ahead of time.

   Recording lines up like this. Every frame that goes out is noted with the tape position it played
   (hist). What the player heard at frame F left the speaker a little after F, and what they played
   along with it comes back into the input at F + lat (the round trip, measured by the timing test). So
   an input frame G is written at the position that went out at G - lat, whatever the speed was and
   however often a loop has come round since. Punching in and out marks those same frames, so a tap
   takes effect where the player heard it, not where the audio thread had got to.

   Loops while recording: every time round is a new pass over the last. A pass stopped before
   it is half way leaves the one before it alone, so "play it until it is right, then stop" keeps the
   last full one. */
(function (G) {
  "use strict";
  const { TRACKS, Tape, Reader, Take } = G.MTTape;
  const { K, Strip, Echo, Bus, Click } = G.MTDSP;
  const BL = 128, HN = 1 << 16, HM = HN - 1, JF = 256, TAU = Math.PI * 2;
  const ROLL = 1, REC = 2;
  const SL = 2;                            // frames a sound takes to get through a strip, and again through the bus: what is heard is that much late

  class Machine {
    constructor(sr) {
      this.sr = sr; this.tsr = sr;
      this.tape = new Tape();
      this.strips = []; for (let t = 0; t < TRACKS; t++) this.strips.push(new Strip(sr));
      this.echo = new Echo(sr); this.bus = new Bus(sr); this.click = new Click(sr);
      this.frame = 0;
      // transport
      this.on = false; this.stopping = false; this.pos = 0; this.env = 0;
      this.loop = null;                       // {a, b} in tape samples
      this.preTo = null; this.preMute = false; // rolling up to this position (the count-in); tracks silent until it
      this.preClick = false;
      this.spd = 1; this.spdTo = 1; this.wob = 0; this.wobTo = 0.25; this.wt = 0; this.wIn = 0; this.w0 = 0;
      this.tailN = 0; this.tail = 0;          // the old place, fading out after a jump
      // recording
      this.arm = new Uint8Array(TRACKS); this.src = []; for (let t = 0; t < TRACKS; t++) this.src.push([0, -1]);
      this.gate = false; this.recAt = null; this.hold = false; this.passes = 0; this.loopLen = 0;
      this.lat = 0; this.out = 0;             // round trip and output latency, in frames
      this.hp = new Float64Array(HN); this.hf = new Uint8Array(HN);
      this.takes = new Array(TRACKS).fill(null); this.q0 = null;
      this.hot = new Uint8Array(TRACKS);      // armed while the red light was on: only these are ever written to
      this.monitor = false; this.inGain = 1;
      this.tg = new Float32Array(TRACKS).fill(1); this.mg = new Float32Array(TRACKS);
      this.solo = new Uint8Array(TRACKS); this.mute = new Uint8Array(TRACKS);
      // tempo
      this.bpm = 100; this.beats = 4; this.clicking = false; this.org = 0;
      this.idle = null;                       // the click on its own while the tape stands still: beats so far, or null
      // mix
      this.fx = true; this.master = true; this.maxLen = Infinity;   // the tape runs out here
      // what it tells whoever runs it: a finished chunk, a take starting, a recording all on the tape,
      // the transport stopping, mix audio, the end of a mix
      this.onChunk = null; this.onTake = null; this.onSaved = null; this.onStop = null; this.onMix = null; this.onMixEnd = null;
      this.cap = 0;                           // recording the mix: 1 waiting for the tape to roll, 2 rolling, 3 the echo dying away
      this.capN = 0;
      this.endAt = Infinity;                  // playing past here stops the machine (the end of the song)
      // scratch
      this.P = new Float64Array(BL + 1); this.T = new Float64Array(BL); this.W = new Float32Array(BL); this.E = new Float32Array(BL);
      this.r1 = new Reader(BL); this.r2 = new Reader(BL); this.r3 = new Reader(BL);
      this.L = new Float32Array(BL); this.R = new Float32Array(BL); this.x = new Float32Array(BL);
      this.oL = new Float32Array(BL); this.oR = new Float32Array(BL); this.sd = new Float32Array(BL);
      this.dl = []; for (let c = 0; c < 8; c++) this.dl.push(new Float32Array(BL + 3));
      this.Q = new Float64Array(BL); this.F = new Uint8Array(BL); this.ln = BL; this.done = 0;
      this.vu = new Float32Array(TRACKS * 2); this.inPk = new Float32Array(8);
    }

    /* ---------- controls ---------- */
    strip(t, k, v) {
      if (k === "mute") { this.mute[t] = v ? 1 : 0; this.gates(); } else if (k === "solo") { this.solo[t] = v ? 1 : 0; this.gates(); }
      else this.strips[t].set(k, v);
    }
    gates() { const any = this.solo.some(Boolean); this.strips.forEach((s, t) => { s.on = any ? this.solo[t] : this.mute[t] ? 0 : 1; }); }
    set(k, v) {
      if (k === "spd") this.spdTo = K.speed(v); else if (k === "wbl") this.wobTo = v;
      else this.bus.set(k, v);
    }
    snap() { this.strips.forEach((s) => s.snap()); this.echo.snap(); this.bus.snap(); this.spd = this.spdTo; this.wob = this.wobTo; }

    /* Roll. Recording starts by itself at `to` when o.rec is set. From o.from to there is the count-in:
       clicks over silence (o.mute, o.count) or the song running up to it. */
    play(to, o) {
      o = o || {};
      if (this.on) this.halt();
      const from = o.from == null ? to : o.from;
      this.on = true; this.stopping = false; this.pos = Math.round(from); this.env = 0; this.wIn = 0; this.tailN = 0;
      this.preTo = from < to ? to : null; this.preMute = !!o.mute; this.preClick = !!o.count;
      this.org = this.clicking ? 0 : to;      // the count is on the song's own beats when the click is part of it
      this.spd = this.spdTo;
      this.gate = false; this.recAt = null;
      if (o.rec) this.record(to);
    }
    record(at) {
      this.hold = !!this.loop; this.passes = 0; this.loopLen = this.loop ? this.loop.b - this.loop.a : 0;
      if (at != null) { this.recAt = at; return; }
      this.recAt = null; this.gate = true;
      for (let k = 1; k <= this.out && k < HN; k++) { const j = (this.frame - k) & HM; if (!(this.hf[j] & ROLL)) break; this.hf[j] |= REC; }
    }
    punchOut() {
      this.recAt = null;
      if (!this.gate) return;
      this.gate = false;
      for (let k = 1; k <= this.out && k < HN; k++) this.hf[(this.frame - k) & HM] &= ~REC;
    }
    get recording() { return this.gate || this.recAt != null || this.q0 != null; }
    stop() {
      this.punchOut();
      if (!this.on || this.stopping) return;
      this.stopping = true; this.stopPos = this.pos;
      if (this.env <= 0) this.halt();
    }
    halt() {
      const p = this.preTo != null ? this.preTo : this.stopPos != null ? this.stopPos : this.pos;
      this.on = false; this.stopping = false; this.preTo = null; this.env = 0; this.tailN = 0; this.stopPos = null;
      this.pos = Math.max(0, Math.round(p));
      if (this.cap === 2) { this.cap = 3; this.capN = 0; }
      if (this.onStop) this.onStop();
    }
    mix(on) { if (on) this.cap = this.on ? 2 : 1; else if (this.cap) { this.cap = 0; if (this.onMixEnd) this.onMixEnd(); } }
    seek(p) {
      p = Math.round(p);
      if (!this.on) { this.pos = Math.max(0, p); return; }
      this.tail = this.pos; this.tailN = JF; this.pos = p; this.preTo = null;
    }

    // a loop's end pulled back past the playhead takes the playhead with it
    around(a, b) {
      const was = this.loop; this.loop = b > a ? { a: Math.round(a), b: Math.round(b) } : null;
      if (this.on && this.loop && was && this.pos < was.b && this.pos >= this.loop.b) this.seek(this.loop.a);
    }

    // nothing playing, recording or ringing: only keep time, so an idle app costs nothing
    rest(n) { for (let i = 0; i < n; i++) this.hf[(this.frame + i) & HM] = 0; this.frame += n; }

    /* ---------- one block ----------
       inp: up to 8 channels of input (or none), outL/outR: where the sound goes. */
    run(inp, outL, outR, n) {
      const P = this.P, T = this.T, W = this.W, E = this.E, F0 = this.frame, base = this.tsr / this.sr;
      if (this.spd !== this.spdTo) { this.spd += (this.spdTo - this.spd) * 0.03; if (Math.abs(this.spd - this.spdTo) < 2e-5) this.spd = this.spdTo; }
      const step = base * this.spd;
      let cut = n;                              // where in this block a loop comes round
      if (this.on) {
        let p = this.pos; const lp = this.loop;
        for (let i = 0; i < n; i++) {
          P[i] = p;
          const q = p + step;
          if (lp && p < lp.b && q >= lp.b - 1e-6 && this.preTo == null && cut === n) {
            this.tail = q; this.tailN = JF; cut = i + 1; p = lp.a + (q - lp.b); if (Math.abs(p - Math.round(p)) < 1e-6) p = Math.round(p);
          } else p = q;
          let want = this.stopping ? 0 : 1;
          if (this.preTo != null) { if (P[i] >= this.preTo - 1e-6) this.preTo = null; else if (this.preMute) want = 0; }
          this.env = want > this.env ? Math.min(want, this.env + 1 / 64) : Math.max(want, this.env - 1 / 128);
          E[i] = this.env;
          let f = ROLL;
          if (this.recAt != null && P[i] >= this.recAt - 1e-6) { this.recAt = null; this.gate = true; }
          if (this.gate) f |= REC;
          const j = (F0 + i) & HM; this.hp[j] = P[i]; this.hf[j] = f;
        }
        P[n] = p; this.pos = p;
        if (this.gate) for (let t = 0; t < TRACKS; t++) if (this.arm[t]) this.hot[t] = 1;
        if (!this.gate && this.recAt == null && !lp && p >= this.endAt && !this.stopping) { this.stopping = true; this.stopPos = p; }
        if (p >= this.maxLen) this.stop();
      } else for (let i = 0; i < n; i++) { E[i] = 0; this.hf[(F0 + i) & HM] = 0; }

      // warble: a slow drift of a few hundredths of a semitone and a faster flutter, as an offset in time
      this.wob += (this.wobTo - this.wob) * 0.05; if (Math.abs(this.wob - this.wobTo) < 1e-4) this.wob = this.wobTo;
      const w0 = this.w0; let w1 = 0;
      if (this.on && this.wob > 0.002) {
        this.wIn = Math.min(1, this.wIn + n / (this.sr * 0.35)); this.wt += n / this.sr;
        const t = this.wt, dev = 0.011 * Math.pow(this.wob, 1.6);
        w1 = this.wIn * dev * this.tsr * (0.7 * Math.sin(TAU * 0.61 * t) / (TAU * 0.61) + 0.35 * Math.sin(TAU * 1.43 * t + 1) / (TAU * 1.43) + 0.3 * Math.sin(TAU * 6.7 * t) / (TAU * 6.7));
      } else if (Math.abs(w0) > 1e-3) w1 = w0 * 0.6;
      this.w0 = w1;
      const bend = w0 !== 0 || w1 !== 0;

      // where each part of the block is read
      const play = this.on;
      let tn = 0;
      if (play) {
        if (this.tailN > 0) {                  // the fade out of the old place starts at the jump
          const s = cut < n ? cut : 0;
          for (let i = 0; i < n; i++) { if (i < s || this.tailN <= 0) { W[i] = 0; T[i] = this.tail; continue; } T[i] = this.tail; this.tail += step; W[i] = (this.tailN - 0.5) / JF; this.tailN--; tn = i + 1; }
          if (tn) this.r3.aim(T, s, tn - s, step);
          this.t0 = s; this.t1 = tn;
        }
        if (bend) { const d = (w1 - w0) / n; for (let i = 0; i < n; i++) P[i] += w0 + d * i; }
        this.r1.aim(P, 0, cut, step); this.r2.aim(P, cut, n - cut, step);
      }

      const oL = this.oL, oR = this.oR, sd = this.sd, L = this.L, R = this.R, x = this.x;
      oL.fill(0); oR.fill(0); sd.fill(0);
      const nin = inp ? Math.min(8, inp.length) : 0, live = this.gate;
      for (let t = 0; t < TRACKS; t++) {
        const tr = this.tape.tr[t], armed = this.arm[t], st = this.strips[t], two = tr.ch > 1;
        const a0 = this.tg[t], a1 = armed && live ? 0 : 1, m0 = this.mg[t], m1 = armed && this.monitor && (!this.on || live || this.preTo != null) ? 1 : 0;
        this.tg[t] = a1; this.mg[t] = m1;
        let some = false, stereo = two;
        if (play && (a0 > 0 || a1 > 0)) {
          for (let c = 0; c < (two ? 2 : 1); c++) {
            const o = c ? R : L;
            let any = this.r1.pull(this.tape, t, c, o, 0);
            if (cut < n) any = this.r2.pull(this.tape, t, c, o, cut) || any;
            if (tn && this.r3.pull(this.tape, t, c, x, this.t0)) {
              for (let i = this.t0; i < tn; i++) o[i] = o[i] * (1 - W[i]) + x[i] * W[i];
              any = true;
            } else if (tn && any) for (let i = this.t0; i < tn; i++) o[i] *= 1 - W[i];
            if (any) { const da = (a1 - a0) / n; let a = a0; for (let i = 0; i < n; i++) { a += da; o[i] *= E[i] * a; } some = true; }
          }
        }
        if ((m0 > 0 || m1 > 0) && nin) {       // the player's own sound, through the strip
          const s = this.src[t], i0 = inp[s[0]], i1 = s[1] >= 0 ? inp[s[1]] : null, g = this.inGain;
          if (!some) { L.fill(0); if (two) R.fill(0); }
          if (i1 && !two) { if (!some) { R.fill(0); stereo = true; } }
          const dm = (m1 - m0) / n; let m = m0;
          if (i0) for (let i = 0; i < n; i++) {
            m += dm;
            const u = i0[i] * g * m, w = i1 ? i1[i] * g * m : u;
            if (stereo) { L[i] += u; R[i] += w; } else L[i] += i1 ? (u + w) * 0.5 : u;
          }
          some = true;
        }
        if (some || st.quiet < 1e9) {
          if (!some) { L.fill(0); if (two) R.fill(0); }
          st.run(L, stereo ? R : null, n, some, oL, oR, sd);
        }
        if (st.pl > this.vu[t * 2]) this.vu[t * 2] = st.pl;
        if (st.pr > this.vu[t * 2 + 1]) this.vu[t * 2 + 1] = st.pr;
      }
      if (this.fx) this.echo.run(sd, n, oL, oR);
      if (this.master) this.bus.run(oL, oR, n);
      if (this.cap) this.tap(oL, oR, n);
      for (let i = 0; i < n; i++) { outL[i] = oL[i]; outR[i] = oR[i]; }

      this.done = 0;
      if (this.on && !this.stopping && (this.clicking || (this.preTo != null && this.preClick))) {
        this.tick(outL, outR, 0, cut, this.hp[F0 & HM], step);
        if (cut < n) this.tick(outL, outR, cut, n, this.hp[(F0 + cut) & HM], step);
      } else if (this.idle != null && !this.on) {
        const b = this.idle, e = b + n * this.bpm / 60 / this.sr, k = Math.ceil(b - 1e-9);
        if (k < e - 1e-9) { const i = Math.min(n - 1, Math.max(0, Math.ceil((k - b) / (e - b) * n))); this.click.run(outL, outR, 0, i); this.done = i; this.click.hit(k % this.beats === 0); }
        this.idle = e;
      }
      this.click.run(outL, outR, this.done, n);
      this.listen(inp, nin, n);
      this.frame = F0 + n;
      if (this.stopping && this.env <= 0) this.halt();
    }

    // the click, on every beat the tape passes between frames `from` and `to`, the first of them at p0
    tick(L, R, from, to, p0, step) {
      const bl = 60 / this.bpm * this.tsr, p1 = p0 + step * (to - from);
      let k = Math.ceil((p0 - this.org) / bl - 1e-7);
      for (let b = this.org + k * bl; b < p1 - 1e-7; k++, b = this.org + k * bl) {
        const i = Math.min(to - 1, from + Math.max(0, Math.ceil((b - p0) / step - 1e-7)));
        this.click.run(L, R, this.done, i); this.done = i;
        this.click.hit((((k % this.beats) + this.beats) % this.beats) === 0);
      }
    }

    // the mix as it leaves the bus (no click), from the tape rolling until the echo has died away
    tap(L, R, n) {
      if (this.cap === 1 && this.on) this.cap = 2;
      if (this.cap === 2 && this.preTo == null) this.onMix(L, R, n);
      else if (this.cap === 3) {
        const g = Math.max(0, Math.min(1, 4 - this.capN / this.sr / 2));      // one that feeds itself is faded out from 6 s to 8
        if (g < 1) { const a = this.x, b = this.R; for (let i = 0; i < n; i++) { a[i] = L[i] * g; b[i] = R[i] * g; } this.onMix(a, b, n); } else this.onMix(L, R, n);
        this.capN += n;
        if (this.on || g <= 0 || (this.echo.spent && Math.max(this.bus.pl, this.bus.pr) < 1e-4)) this.mix(false);
      }
    }

    /* ---------- the input ---------- */
    listen(inp, nin, n) {
      for (let c = 0; c < nin; c++) {
        const x = inp[c]; let pk = this.inPk[c];
        for (let i = 0; i < n; i++) { const v = x[i] < 0 ? -x[i] : x[i]; if (v > pk) pk = v; }
        this.inPk[c] = pk;
      }
      const any = this.arm.some(Boolean) || this.q0 != null;
      const m = this.ln; this.ln = n;
      for (let c = 0; c < nin; c++) {        // the last three samples of the block before, then this block
        const d = this.dl[c], x = inp[c];
        d[0] = d[m]; d[1] = d[m + 1]; d[2] = d[m + 2];
        for (let i = 0; i < n; i++) d[i + 3] = x[i];
      }
      if (!any) return;
      const Q = this.Q, F = this.F, f0 = this.frame - 1 - this.lat - (this.master ? SL * 2 : SL);
      let hot = this.q0 != null;
      for (let i = 0; i < n; i++) {
        const g = f0 + i;
        if (g < 0 || this.frame - g > HN - BL) { F[i] = 0; continue; }
        F[i] = this.hf[g & HM]; Q[i] = this.hp[g & HM];
        if (F[i] & REC) hot = true;
      }
      if (hot) this.write(nin, n);
    }
    /* Input samples onto the tape. Sample i of this block (one behind, so there is always a next one
       to interpolate towards) sits at tape position Q[i]; the whole positions passed since the last
       one are filled in from the curve through it. At normal speed that is the sample itself. */
    write(nin, n) {
      const Q = this.Q, F = this.F, g = this.inGain;
      for (let i = 0; i < n; i++) {
        if (!(F[i] & REC)) { if (this.q0 != null) this.pass(true); continue; }
        const q = Q[i]; let a = this.q0;
        if (a != null && (q <= a || q - a > 16)) { this.pass(false); a = null; }
        if (a == null) a = q - this.tsr / this.sr * this.spd;
        this.q0 = q;
        const from = Math.floor(a + 1e-6) + 1, to = Math.floor(q + 1e-6);
        if (from > to) continue;
        for (let t = 0; t < TRACKS; t++) {
          if (!this.hot[t]) continue;
          if (!this.arm[t] && this.gate) {    // taken off record mid-take (after a stop, the last of it still lands)
            if (this.takes[t]) this.finish(t, false);
            this.hot[t] = 0; continue;
          }
          const s = this.src[t], c0 = s[0] < nin ? s[0] : 0, c1 = s[1] >= 0 && s[1] < nin ? s[1] : -1;
          let k = this.takes[t];
          if (!k) {
            const tr = this.tape.tr[t], ch = this.tape.isBlank(t) ? (c1 >= 0 ? 2 : 1) : tr.ch;
            if (ch !== tr.ch) this.tape.clear(t, ch);
            k = this.takes[t] = new Take(this.tape, t, Math.max(0, from), ch);
            if (this.onTake) this.onTake(t, ch, k.p0, this.passes);
          }
          const d0 = nin ? this.dl[c0] : null, d1 = c1 >= 0 ? this.dl[c1] : null;
          for (let p = from; p <= to; p++) {
            if (p < k.p) continue;
            const f = Math.min(1, (p - a) / (q - a));
            const u = d0 ? curve(d0, i, f) * g : 0, v = d1 ? curve(d1, i, f) * g : u;
            if (k.ch > 1) k.write(u, v); else k.write(d1 ? (u + v) * 0.5 : u);
          }
          if (!this.hold) { const r = k.ready(); if (r) this.commit(t, r); }
        }
      }
    }
    // the loop has come round, or recording has stopped
    pass(last) {
      this.q0 = null;
      for (let t = 0; t < TRACKS; t++) if (this.takes[t]) this.finish(t, last);
      this.passes++;
      if (last && !this.gate) this.hot.fill(0);
      if (last && this.onSaved) this.onSaved();
    }
    finish(t, last) {
      const k = this.takes[t]; this.takes[t] = null;
      const short = last && this.hold && this.passes > 0 && k.p - k.p0 < this.loopLen * 0.5;
      if (!short) this.commit(t, k.close());
    }
    commit(t, list) {
      list.forEach((e) => { this.tape.put(t, e.c, e.i, e.k); if (this.onChunk) this.onChunk(t, e.c, e.i, e.k); });
    }
  }
  function curve(d, i, f) {                    // between samples i+1 and i+2 of the delayed input
    const y1 = d[i + 1], y2 = d[i + 2];
    if (f >= 1) return y2;
    const y0 = d[i], y3 = d[i + 3], c1 = 0.5 * (y2 - y0), c2 = y0 - 2.5 * y1 + 2 * y2 - 0.5 * y3, c3 = 0.5 * (y3 - y0) + 1.5 * (y1 - y2);
    return ((c3 * f + c2) * f + c1) * f + y1;
  }

  G.MTMachine = { Machine: Machine, BL: BL };
})(globalThis);
