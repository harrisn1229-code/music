/* Multitrack's storage: IndexedDB "music-multitrack" on this device. Used by the page (engine.js) and by
   the background renderer (render.js).

   songs   one document per song: its name, eight tracks of knobs, the echo, the master, tempo, loop
   chunks  the audio, a chunk at a time, under [song, tape, channel, index]. A track points at its tape
           by id (track.tape), so clearing a track, importing onto it or merging into it is a new tape and
           one save of the song: there is never a half-replaced track on disk.
   mixes   recorded mixes, as WAV files */
(function (G) {
  "use strict";
  const NAME = "music-multitrack";
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      if (!G.indexedDB) return rej(new Error("no storage"));
      const r = indexedDB.open(NAME, 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains("songs")) d.createObjectStore("songs", { keyPath: "id" });
        if (!d.objectStoreNames.contains("chunks")) d.createObjectStore("chunks");
        if (!d.objectStoreNames.contains("mixes")) d.createObjectStore("mixes", { keyPath: "id" }).createIndex("song", "song");
      };
      r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); dbp = null; }; r.result.onclose = () => { dbp = null; }; res(r.result); };
      r.onerror = () => rej(r.error);
    });
    dbp.catch(() => { dbp = null; });
    return dbp;
  }
  function tx(stores, mode, fn) {
    return db().then((d) => new Promise((res, rej) => {
      const t = d.transaction(stores, mode), out = fn(t);
      t.oncomplete = () => res(out && "result" in out ? out.result : out);
      t.onerror = t.onabort = () => rej(t.error || new Error("storage"));
    }));
  }
  const all = (a, b) => IDBKeyRange.bound(a, a.concat(b === undefined ? [[]] : b));
  const S = {
    songs: () => tx(["songs"], "readonly", (t) => t.objectStore("songs").getAll()),
    song: (id) => tx(["songs"], "readonly", (t) => t.objectStore("songs").get(id)),
    putSong: (doc) => tx(["songs"], "readwrite", (t) => t.objectStore("songs").put(doc)),
    deleteSong: (id) => tx(["songs", "chunks", "mixes"], "readwrite", (t) => {
      t.objectStore("songs").delete(id);
      t.objectStore("chunks").delete(all([id]));
      const c = t.objectStore("mixes").index("song").openKeyCursor(IDBKeyRange.only(id));
      c.onsuccess = () => { const k = c.result; if (k) { t.objectStore("mixes").delete(k.primaryKey); k.continue(); } };
    }),
    // list: [{tape, c, i, d, s}] with d and s as ArrayBuffers
    putChunks: (id, list) => tx(["chunks"], "readwrite", (t) => { const o = t.objectStore("chunks"); list.forEach((x) => o.put({ c: x.c, i: x.i, d: x.d, s: x.s }, [id, x.tape, x.c, x.i])); }),
    // chunks from..to (indexes) of one channel of a tape, in order
    chunks: (id, tape, c, from, to) => tx(["chunks"], "readonly", (t) => t.objectStore("chunks").getAll(IDBKeyRange.bound([id, tape, c, from], [id, tape, c, to]))),
    deleteTape: (id, tape) => tx(["chunks"], "readwrite", (t) => { t.objectStore("chunks").delete(all([id, tape])); }),
    // tapes no track points at any more (a merge or an import cut short)
    sweep: (id, keep) => tx(["chunks"], "readonly", (t) => t.objectStore("chunks").getAllKeys(all([id]))).then((keys) => {
      const gone = {}; keys.forEach((k) => { if (keep.indexOf(k[1]) < 0) gone[k[1]] = 1; });
      const ids = Object.keys(gone);
      return ids.length ? tx(["chunks"], "readwrite", (t) => { ids.forEach((g) => t.objectStore("chunks").delete(all([id, g]))); }) : null;
    }),
    mixes: (id) => tx(["mixes"], "readonly", (t) => t.objectStore("mixes").index("song").getAll(IDBKeyRange.only(id))),
    putMix: (m) => tx(["mixes"], "readwrite", (t) => t.objectStore("mixes").put(m)),
    deleteMix: (id) => tx(["mixes"], "readwrite", (t) => { t.objectStore("mixes").delete(id); })
  };
  G.MTStore = S;
})(globalThis);
