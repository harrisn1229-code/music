/* Multitrack's file formats: WAV out and in, zip out and in, and the M4A box around AAC. All plain
   functions on typed arrays, used by the background renderer (render.js) and in Node.

   WavOut   24-bit WAV written as it is rendered, keeping its checksum so it can go straight into a zip
   readWav  16, 24, 32-bit and float WAV
   zip      an uncompressed zip from pieces already checksummed
   unzip    any ordinary zip (stored or deflated)
   m4a      an audio-only MP4 around AAC frames from the browser's own encoder */
(function (G) {
  "use strict";
  const CRC = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; }
  function crc(c, b) { c = ~c; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; }
  const text = (s) => new TextEncoder().encode(s);

  class WavOut {
    /* frames: how long it will be, when that is known (a zip needs it, for the checksum); without it the
       header is filled in at the end */
    constructor(sr, ch, frames) {
      this.sr = sr; this.ch = ch; this.known = frames != null; this.left = this.known ? frames : Infinity; this.frames = 0; this.crc = 0; this.parts = [];
      if (this.known) this.size = 44 + frames * ch * 3;
      this.add(this.head(frames || 0));
    }
    head(frames) {
      const ch = this.ch, sr = this.sr, h = new DataView(new ArrayBuffer(44)), n = frames * ch * 3, str = (o, s) => { for (let i = 0; i < s.length; i++) h.setUint8(o + i, s.charCodeAt(i)); };
      str(0, "RIFF"); h.setUint32(4, 36 + n, true); str(8, "WAVEfmt "); h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, ch, true);
      h.setUint32(24, sr, true); h.setUint32(28, sr * ch * 3, true); h.setUint16(32, ch * 3, true); h.setUint16(34, 24, true); str(36, "data"); h.setUint32(40, n, true);
      return new Uint8Array(h.buffer);
    }
    add(b) { if (this.known) this.crc = crc(this.crc, b); this.parts.push(b); }
    push(chs, n, from) {
      n = Math.min(n, this.left); this.left -= n; from = from || 0;
      if (n <= 0) return;
      this.frames += n;
      const C = this.ch, b = new Uint8Array(n * C * 3);
      for (let i = 0, o = 0; i < n; i++) for (let c = 0; c < C; c++, o += 3) {
        let v = chs[c][from + i]; v = v > 1 ? 1 : v < -1 ? -1 : v;
        const q = Math.round(v * 8388607); b[o] = q & 255; b[o + 1] = (q >> 8) & 255; b[o + 2] = (q >> 16) & 255;
      }
      this.add(b);
    }
    end() {
      if (!this.known) { this.parts[0] = this.head(this.frames); return this; }
      while (this.left > 0) { const n = Math.min(this.left, 48000), z = []; for (let c = 0; c < this.ch; c++) z.push(new Float32Array(n)); this.push(z, n); }
      return this;
    }
    blob() { return new Blob(this.parts, { type: "audio/wav" }); }
  }

  function readWav(buf) {
    const v = new DataView(buf), id = (o) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
    if (buf.byteLength < 44 || id(0) !== "RIFF" || id(8) !== "WAVE") throw new Error("not a WAV");
    let o = 12, f = null, at = 0, len = 0;
    while (o + 8 <= buf.byteLength) {
      const n = v.getUint32(o + 4, true);
      if (id(o) === "fmt ") { f = { tag: v.getUint16(o + 8, true), ch: v.getUint16(o + 10, true), sr: v.getUint32(o + 12, true), bits: v.getUint16(o + 22, true) }; if (f.tag === 0xFFFE && n >= 26) f.tag = v.getUint16(o + 32, true); }
      else if (id(o) === "data") { at = o + 8; len = Math.min(n, buf.byteLength - at); break; }
      o += 8 + n + (n & 1);
    }
    if (!f || !at) throw new Error("not a WAV");
    const by = f.bits >> 3, frames = Math.floor(len / (by * f.ch)), chs = [], b = new Uint8Array(buf);
    for (let c = 0; c < f.ch; c++) {
      const x = new Float32Array(frames);
      for (let i = 0, p = at + c * by; i < frames; i++, p += by * f.ch) {
        if (f.tag === 3 && by === 4) x[i] = v.getFloat32(p, true);
        else if (by === 3) x[i] = ((b[p] | b[p + 1] << 8 | b[p + 2] << 16) << 8 >> 8) / 8388607;
        else if (by === 2) x[i] = v.getInt16(p, true) / 32767;
        else if (by === 4) x[i] = v.getInt32(p, true) / 2147483647;
        else throw new Error("unknown WAV");
      }
      chs.push(x);
    }
    return { sr: f.sr, chs: chs, frames: frames };
  }

  // files: [{name, parts: [Uint8Array], size, crc}]
  function zip(files) {
    const out = [], dir = []; let at = 0;
    const d = new Date(), tm = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, dt = d.getFullYear() - 1980 << 9 | d.getMonth() + 1 << 5 | d.getDate();
    files.forEach((f) => {
      const nm = text(f.name), h = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); h.setUint16(10, tm, true); h.setUint16(12, dt, true);
      h.setUint32(14, f.crc, true); h.setUint32(18, f.size, true); h.setUint32(22, f.size, true); h.setUint16(26, nm.length, true);
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x800, true); c.setUint16(12, tm, true); c.setUint16(14, dt, true);
      c.setUint32(16, f.crc, true); c.setUint32(20, f.size, true); c.setUint32(24, f.size, true); c.setUint16(28, nm.length, true); c.setUint32(42, at, true);
      out.push(new Uint8Array(h.buffer), nm, ...f.parts); dir.push(new Uint8Array(c.buffer), nm);
      at += 30 + nm.length + f.size;
    });
    const n = dir.reduce((s, b) => s + b.length, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, n, true); e.setUint32(16, at, true);
    return new Blob(out.concat(dir, new Uint8Array(e.buffer)), { type: "application/zip" });
  }
  function entry(name, b) { return { name: name, parts: [b], size: b.length, crc: crc(0, b) }; }

  // {name: async () => ArrayBuffer} for everything in a zip (folders and the Mac's own extras left out)
  async function unzip(blob) {
    const tail = new DataView(await blob.slice(Math.max(0, blob.size - 65557)).arrayBuffer());
    let o = tail.byteLength - 22;
    while (o >= 0 && tail.getUint32(o, true) !== 0x06054b50) o--;
    if (o < 0) throw new Error("not a zip");
    const n = tail.getUint16(o + 10, true), size = tail.getUint32(o + 12, true), at = tail.getUint32(o + 16, true);
    const v = new DataView(await blob.slice(at, at + size).arrayBuffer()), out = {};
    for (let i = 0, p = 0; i < n && p + 46 <= v.byteLength; i++) {
      const how = v.getUint16(p + 10, true), len = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true);
      const name = new TextDecoder().decode(new Uint8Array(v.buffer, p + 46, nl));
      p += 46 + nl + xl + cl;
      if (/\/$|^__MACOSX|(^|\/)\._/.test(name)) continue;
      out[name] = async () => {
        const h = new DataView(await blob.slice(lo, lo + 30).arrayBuffer()), s = lo + 30 + h.getUint16(26, true) + h.getUint16(28, true), b = blob.slice(s, s + len);
        if (how === 0) return b.arrayBuffer();
        if (how !== 8 || typeof DecompressionStream === "undefined") throw new Error("can't read this zip");
        return new Response(b.stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer();
      };
    }
    return out;
  }

  /* ---------- M4A ---------- */
  function box(type, ...kids) {
    const n = 8 + kids.reduce((s, k) => s + k.length, 0), b = new Uint8Array(n); let o = 8;
    new DataView(b.buffer).setUint32(0, n); b.set(text(type), 4);
    kids.forEach((k) => { b.set(k, o); o += k.length; });
    return b;
  }
  const u32 = (...a) => { const v = new DataView(new ArrayBuffer(a.length * 4)); a.forEach((x, i) => v.setUint32(i * 4, x >>> 0)); return new Uint8Array(v.buffer); };
  const u16 = (...a) => { const v = new DataView(new ArrayBuffer(a.length * 2)); a.forEach((x, i) => v.setUint16(i * 2, x)); return new Uint8Array(v.buffer); };
  const desc = (tag, ...b) => { const n = b.reduce((s, x) => s + x.length, 0), o = new Uint8Array(5 + n); o.set([tag, 0x80 | n >> 21 & 127, 0x80 | n >> 14 & 127, 0x80 | n >> 7 & 127, n & 127]); let p = 5; b.forEach((x) => { o.set(x, p); p += x.length; }); return o; };
  /* frames: [Uint8Array] of 1024 samples each, asc: the encoder's AudioSpecificConfig, skip: samples of
     run-in the encoder put at the front, len: samples of real sound */
  function m4a(o) {
    const { frames, sr, ch, asc, skip, len } = o, total = frames.length * 1024, bytes = frames.reduce((s, f) => s + f.length, 0);
    const mat = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000), bps = Math.round(bytes * 8 / (total / sr));
    const esds = box("esds", u32(0), desc(3, u16(1), new Uint8Array([0]), desc(4, new Uint8Array([0x40, 0x15, 0, 0, 0]), u32(bps, bps), desc(5, asc)), desc(6, new Uint8Array([2]))));
    const mp4a = box("mp4a", u32(0), u16(0, 1), u32(0, 0), u16(ch, 16, 0, 0), u32((sr << 16) >>> 0), esds);
    const sizes = new Uint8Array(12 + frames.length * 4), sv = new DataView(sizes.buffer);
    sv.setUint32(8, frames.length); frames.forEach((f, i) => sv.setUint32(12 + i * 4, f.length));
    const ftyp = box("ftyp", text("M4A "), u32(0), text("M4A mp42isom"));
    const moov = (at) => box("moov",
      box("mvhd", u32(0, 0, 0, sr, len, 0x10000), u16(0x100, 0), u32(0, 0), mat, u32(0, 0, 0, 0, 0, 0, 2)),
      box("trak", box("tkhd", u32(7, 0, 0, 1, 0, len, 0, 0), u16(0, 0, 0x100, 0), mat, u32(0, 0)),
        box("edts", box("elst", u32(0, 1, len, skip, 0x10000))),
        box("mdia", box("mdhd", u32(0, 0, 0, sr, total), u16(0x55C4, 0)), box("hdlr", u32(0, 0), text("soun"), u32(0, 0, 0), new Uint8Array(1)),
          box("minf", box("smhd", u32(0, 0)), box("dinf", box("dref", u32(0, 1), box("url ", u32(1)))),
            box("stbl", box("stsd", u32(0, 1), mp4a), box("stts", u32(0, 1, frames.length, 1024)), box("stsc", u32(0, 1, 1, frames.length, 1)), box("stsz", sizes), box("stco", u32(0, 1, at)))))));
    const at = ftyp.length + moov(0).length + 8, head = new Uint8Array(8);
    new DataView(head.buffer).setUint32(0, 8 + bytes); head.set(text("mdat"), 4);
    return new Blob([ftyp, moov(at), head].concat(frames), { type: "audio/mp4" });
  }

  G.MTFiles = { WavOut: WavOut, readWav: readWav, zip: zip, unzip: unzip, entry: entry, m4a: m4a, crc: crc };
})(globalThis);
