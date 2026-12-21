/* Multitrack on the audio thread: runs the machine (machine.js, loaded before this file into the same
   scope) and passes messages to and from the page (engine.js).

   In   {c: "song"|"chunks"|"clear"|"strip"|"set"|"echo"|"play"|"stop"|"rec"|"seek"|"loop"|"arm"|"input"|
         "lat"|"tempo"|"end"|"mix"|"cal", ...}
   Out  {m: "st"}      where the tape is and what the meters read, about 45 times a second while anything is going on
        {m: "chunk"}   a finished chunk of a recording, to be saved
        {m: "take"}    a track has started recording; {m: "saved"} the whole recording is on the tape
        {m: "stop"}    the transport has stopped
        {m: "mix"}     sound of a mix being recorded; {m: "mixend"}
        {m: "cal"}     what the input heard during the timing test */
class MultitrackProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    const m = this.m = new globalThis.MTMachine.Machine(sampleRate);
    this.box = []; this.n = 0; this.cal = null; this.was = -1; this.still = 0; this.nin = 0;
    this.mb = null; this.mn = 0; this.bl = 0; this.br = 0;
    m.onChunk = (t, c, i, k) => this.box.push([t, c, i, k]);
    m.onTake = (t, ch, p, pass) => this.port.postMessage({ m: "take", t: t, ch: ch, p: p, pass: pass });
    m.onSaved = () => { this.box.push("saved"); };
    m.onStop = () => { this.port.postMessage({ m: "stop", p: m.pos }); };
    m.onMix = (L, R, n) => this.mixing(L, R, n);
    m.onMixEnd = () => { this.mixOut(); this.box.push("mixend"); };
    this.port.onmessage = (e) => { try { this.msg(e.data); } catch (x) { this.port.postMessage({ m: "err", e: String(x && x.stack || x) }); } };
  }
  msg(d) {
    const m = this.m;
    switch (d.c) {
      case "song": {
        if (m.on) { m.stop(); m.halt(); }
        m.takes.fill(null); m.q0 = null; m.gate = false; m.recAt = null; m.loop = null; m.arm.fill(0); this.box.length = 0;
        for (let t = 0; t < 8; t++) m.tape.clear(t, d.ch[t]);
        m.tsr = d.sr; m.pos = d.pos || 0; m.maxLen = d.max; m.endAt = Infinity; m.echo.clear();
        m.strips.forEach((s) => { s.quiet = 1e9; });
        d.strips.forEach((s, t) => { for (const k in s) m.strip(t, k, s[k]); });
        for (const k in d.main) m.set(k, d.main[k]);
        for (const k in d.echo) m.echo.set(k, d.echo[k]);
        m.gates(); m.snap();
        break;
      }
      case "chunks": d.list.forEach((x) => m.tape.put(d.t, x[0], x[1], { d: new Int16Array(x[2]), s: new Float32Array(x[3]) })); break;
      case "clear": m.tape.clear(d.t, d.ch); m.takes[d.t] = null; break;
      case "strip": m.strip(d.t, d.k, d.v); break;
      case "set": m.set(d.k, d.v); break;
      case "echo": m.echo.set(d.k, d.v); break;
      case "play": m.play(d.to, d); break;
      case "stop": m.stop(); break;
      case "rec": if (d.on) m.record(); else m.punchOut(); break;
      case "seek": m.seek(d.p); break;
      case "loop": m.around(d.a, d.b); break;
      case "arm": for (let t = 0; t < 8; t++) { m.arm[t] = d.on[t] ? 1 : 0; m.src[t] = d.src[t]; } break;
      case "input": m.monitor = !!d.monitor; m.inGain = d.gain; break;
      case "lat": m.lat = d.lat; m.out = d.out; break;
      case "tempo": m.bpm = d.bpm; m.beats = d.beats; m.clicking = !!d.on; m.click.vol = d.vol; if (d.on) m.org = 0; break;
      case "tick": m.idle = d.on ? 0 : null; break;
      case "end": m.endAt = d.p; break;
      case "mix": m.mix(d.on); break;
      case "cal": this.cal = { f: 0, x: new Float32Array(Math.round(sampleRate * d.secs)), at: d.at, w: d.w }; break;
    }
  }
  /* the timing test: plays the ticks it is given and keeps what comes back */
  test(inp, L, R) {
    const c = this.cal, n = L.length, x = inp && inp[0];
    for (let i = 0; i < n; i++) {
      let v = 0;
      for (let k = 0; k < c.at.length; k++) { const j = c.f + i - c.at[k]; if (j >= 0 && j < c.w.length) { v = c.w[j]; break; } }
      L[i] = R[i] = v;
      if (x && c.f + i < c.x.length) c.x[c.f + i] = x[i];
    }
    c.f += n;
    if (c.f >= c.x.length) { this.port.postMessage({ m: "cal", x: c.x }, [c.x.buffer]); this.cal = null; }
  }
  mixing(L, R, n) {
    if (!this.mb) { this.mb = [new Float32Array(16384), new Float32Array(16384)]; this.mn = 0; }
    this.mb[0].set(L.length === n ? L : L.subarray(0, n), this.mn); this.mb[1].set(R.length === n ? R : R.subarray(0, n), this.mn);
    this.mn += n;
    if (this.mn >= 16384) this.mixOut();
  }
  mixOut() { if (this.mb && this.mn) this.port.postMessage({ m: "mix", l: this.mb[0], r: this.mb[1], n: this.mn }, [this.mb[0].buffer, this.mb[1].buffer]); this.mb = null; this.mn = 0; }

  process(inputs, outputs) {
    const o = outputs[0], L = o[0], R = o[1] || o[0], n = L.length, m = this.m, inp = inputs[0] && inputs[0].length ? inputs[0] : null;
    this.nin = inp ? inp.length : 0;
    if (this.cal) { this.test(inp, L, R); m.rest(n); return true; }
    const busy = m.on || m.idle != null || m.recording || m.cap || inp || !m.echo.asleep || m.strips.some((s) => s.quiet < 1e8);
    this.still = busy ? 0 : this.still + n;
    if (this.still > sampleRate) m.rest(n);
    else {
      m.run(inp, L, R, n);
      if (m.bus.pl > this.bl) this.bl = m.bus.pl;
      if (m.bus.pr > this.br) this.br = m.bus.pr;
    }

    // one saved chunk a block, so a long loop pass never lands on the audio thread all at once
    if (this.box.length) {
      const b = this.box.shift();
      if (typeof b === "string") this.port.postMessage({ m: b });
      else { const d = b[3].d.slice(), s = b[3].s.slice(); this.port.postMessage({ m: "chunk", t: b[0], c: b[1], i: b[2], d: d.buffer, s: s.buffer }, [d.buffer, s.buffer]); }
    }
    this.n += n;
    if (this.n >= 1024) {
      this.n = 0;
      const f = (m.on ? 1 : 0) | (m.gate ? 2 : 0) | (m.recAt != null ? 4 : 0) | (m.preTo != null ? 8 : 0) | (m.cap ? 16 : 0) | (this.nin << 8);
      if (this.still < sampleRate || f !== this.was) {
        const v = new Float32Array(27);        // 16 strips (left, right), 8 inputs, the bus left and right, how hard it is leaning (dB)
        v.set(m.vu, 0); v.set(m.inPk, 16); v[24] = this.bl; v[25] = this.br; v[26] = m.bus.red;
        this.port.postMessage({ m: "st", p: m.pos, sp: m.spd, f: f, pre: m.preTo, v: v }, [v.buffer]);
        m.vu.fill(0); m.inPk.fill(0); this.bl = this.br = 0; this.was = f;
      }
    }
    return true;
  }
}
registerProcessor("multitrack", MultitrackProcessor);
