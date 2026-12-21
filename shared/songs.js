/* Songs and their recordings (window.MusicSongs): lets a recording made in Voice Memos, Looper or
   Multitrack be connected to a song kept elsewhere in Music, and lets a song's own page list the
   recordings connected to it. Always optional: nothing asks for a song.

   A song is named by where it lives: {k, id, name, sub}
     k "original"  an idea in Originals          originals:v1 → ideas
     k "chart"     a Barline chart               barline:charts:v1
     k "piece"     a Transcribe piece            playalong:v1 → pieces
     k "cover"     a song on the Covers shelf    school/data/songs.json (built with School)
   name and sub (the artist) are kept with the connection, so it still reads right if the song goes;
   while the song is there its title is read live, so renaming it shows everywhere.

   The same song is often in two places (an idea in Originals and its Barline chart, a cover and its
   Transcribe piece). Songs with the same title count as one: they are one line in the picker, and
   their recordings show on both pages. An original never counts as the same as a cover, or as a
   chart or piece that names an artist.

   Connections are one small record on this device, "music:songlinks:v1", not in the recordings
   themselves: { "memos:<id>": {k, id, name, sub, no, t}, "looper:<id>": …, "multitrack:<id>": … }.
   `no` numbers a song's recordings ("Vienna", "Vienna 2"). Recordings never leave the device, so
   this doesn't either (no sync, not in the backup; Multitrack's song zip carries its own).

   For a recording tool
     get(app, id)              the song it is connected to, or null
     set(app, id, song|null)   connect or disconnect
     title(app, id)            what to call the recording: "Vienna", "Vienna 2" ("" if the song has no title yet)
     auto(name, app, id)       is this name one the tool made up, so fine to replace?
     button(app, id, opts)     a button that shows the song and opens the picker
     asked()                   the song in the address (#for=cover:<id>:<name>:<artist>): record for this one
     asked(song|null)          …for this one instead, or for none
     clean(app, id)            the recording was deleted
   For a song's page
     count(song)               how many recordings are connected to it
     panel(el, song)           draw its recordings, with a button to record or connect one
     open(song)                the same as a sheet
   Changes made anywhere, in this tab or another, call every on(fn). */
(function () {
  "use strict";
  if (self.MusicSongs) return;

  const KEY = "music:songlinks:v1", DAY = 864e5;
  const src = (document.currentScript && document.currentScript.src) || "";
  const ROOT = src ? new URL("../", src) : new URL("../", location.href);
  const WHERE = { original: "Originals", chart: "Barline", piece: "Transcribe", cover: "Covers" };
  const TOOLS = [
    { app: "memos", name: "Voice Memos", color: "#D9483B", dark: "#EF5B4D", icon: '<rect x="9" y="2.5" width="6" height="11.5" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0"/><path d="M12 17.5v4M8.5 21.5h7"/>' },
    { app: "looper", name: "Looper", color: "#C02D8E", dark: "#E46DBB", icon: '<rect x="4.5" y="2.5" width="15" height="19" rx="2.5"/><path d="M13.84 6.08A3.2 3.2 0 1 1 10.03 6.18"/><path d="M9.64 7.76L10.38 5.9L8.4 6.18"/><circle cx="12" cy="16.6" r="2.2"/>' },
    { app: "multitrack", name: "Multitrack", color: "#7A4E2D", dark: "#C99A74", icon: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><circle cx="8" cy="11" r="2"/><circle cx="16" cy="11" r="2"/><path d="M10 11h4"/><path d="M6.8 19l1.3-3h7.8l1.3 3"/>' }
  ];
  const svg = (d, w) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (w || 1.8) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + "</svg>";
  const NOTE = svg('<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>', 2);
  const X = svg('<path d="M7 7l10 10M17 7 7 17"/>', 2.4), PLUS = svg('<path d="M12 5v14M5 12h14"/>', 2.4), CHECK = svg('<path d="m5.5 12.5 4.5 4.5 9-10"/>', 2.4), GO = svg('<path d="m10 6 6 6-6 6"/>', 2.2);

  /* ---------- small things ---------- */
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };
  const parse = (s) => { try { const v = JSON.parse(s || "null"); return v && typeof v === "object" ? v : null; } catch (e) { return null; } };
  const read = {};                             // other tools' data, parsed again only when it has changed; never written to
  const json = (k) => { const s = lsGet(k), r = read[k]; return r && r.s === s ? r.v : (read[k] = { s: s, v: parse(s) }).v; };
  const str = (v, n) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, n || 200);
  const plain = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/['’]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function btn(cls, html, run) { const b = el("button", cls); b.type = "button"; if (html) b.innerHTML = html; if (run) b.addEventListener("click", run); return b; }
  const clock = (s) => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ":" + (s % 60 < 10 ? "0" : "") + (s % 60); };
  const day = (t) => { const d = new Date(t || 0), o = { month: "short", day: "numeric" }; if (d.getFullYear() !== new Date().getFullYear()) o.year = "numeric"; return d.toLocaleDateString(undefined, o); };

  /* ---------- the songs ---------- */
  const isOriginals = (f) => f && /^(my )?originals?$/i.test(str(f.name));
  function folders() { const f = json("barline:folders:v1"), ids = {}; (Array.isArray(f) ? f : []).forEach((x) => { if (isOriginals(x)) ids[x.id] = 1; }); return ids; }
  const ideas = () => { const d = json("originals:v1"); return ((d && Array.isArray(d.ideas) && d.ideas) || []).filter((o) => o && o.id && !o.del); };
  const charts = () => { const d = json("barline:charts:v1") || {}; return Object.keys(d).map((k) => d[k]).filter((c) => c && c.id); };
  const pieces = () => { const d = json("playalong:v1"); return ((d && Array.isArray(d.pieces) && d.pieces) || []).filter((p) => p && p.id && !p.deleted); };
  const ofIdea = (o) => ({ k: "original", id: o.id, name: str(o.title), sub: "", own: true });
  const ofChart = (c, mine) => ({ k: "chart", id: c.id, name: str(c.title), sub: str(c.artist), own: !!mine[c.folderId] });
  const ofPiece = (p) => ({ k: "piece", id: p.id, name: str(p.title || (p.score && p.score.title)), sub: str(p.composer || (p.score && p.score.composer)) });
  const ofCover = (s) => ({ k: "cover", id: s.id, name: str(s.title), sub: str(s.artist) });
  const named = (s) => s.name && !/^untitled\b/i.test(s.name);

  /* Covers come from a small file School's build writes. The home screen's and School's workers each
     keep their own copies offline, so if the network can't answer, any saved copy will do. */
  let coversP = null, coverList = [];
  function covers() {
    if (coversP) return coversP;
    const url = new URL("school/data/songs.json", ROOT).href;
    const saved = () => (self.caches ? caches.match(url, { ignoreSearch: true, ignoreVary: true }) : Promise.resolve(null));
    coversP = fetch(url).then((r) => (r.ok ? r : saved()), saved).then((r) => (r ? r.json() : null))
      .then((a) => { if (!Array.isArray(a)) throw new Error("none"); return (coverList = a.filter((s) => s && s.id && s.title).map(ofCover)); });
    coversP.catch(() => { coversP = null; });
    return coversP.catch(() => []);
  }
  // The song as it is now: its live title, or what was kept with the connection if it has gone.
  function live(ref) {
    if (!ref || !ref.id) return null;
    let s = null;
    if (ref.k === "original") { const o = ideas().find((x) => x.id === ref.id); s = o && ofIdea(o); }
    else if (ref.k === "chart") { const c = charts().find((x) => x.id === ref.id); s = c && ofChart(c, folders()); }
    else if (ref.k === "piece") { const p = pieces().find((x) => x.id === ref.id); s = p && ofPiece(p); }
    else if (ref.k === "cover") return coverList.find((x) => x.id === ref.id) || { k: "cover", id: ref.id, name: ref.name || "", sub: ref.sub || "" };
    if (s) { if (!s.name) s.name = ref.name || "Untitled"; return s; }
    return { k: ref.k, id: ref.id, name: ref.name || "Untitled", sub: ref.sub || "", gone: true };
  }
  function href(s) {
    const id = encodeURIComponent(s.id);
    return new URL({ original: "originals/#/i/" + id, chart: "barline/#c-" + id, piece: "playalong/#/p/" + id, cover: "school/library.html#" + encodeURIComponent("source:" + s.id) }[s.k] || "", ROOT).href;
  }
  // Two artists agree if either is missing or they share a word ("Beatles", "The Beatles").
  function artists(a, b) {
    if (!a || !b) return true;
    const w = plain(b).split(" ");
    return plain(a).split(" ").some((x) => x.length > 2 && x !== "the" && x !== "and" && w.indexOf(x) >= 0) || plain(a) === plain(b);
  }
  const theirs = (s) => s.k === "cover" || (!s.own && !!s.sub);   // someone else's song: a cover, or it names an artist
  function same(a, b) {
    if (!a || !b) return false;
    if (a.k === b.k && a.id === b.id) return true;
    if (a.k === b.k && a.k !== "chart") return false;
    if (!named(a) || !named(b) || plain(a.name) !== plain(b.name)) return false;
    if ((a.own && theirs(b)) || (b.own && theirs(a))) return false;
    return artists(a.sub, b.sub);
  }
  // Every song, one line each, originals first.
  function songs() {
    const mine = folders(), cs = charts().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).map((c) => ofChart(c, mine)), az = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true });
    const all = ideas().sort((a, b) => (b.t || b.at || 0) - (a.t || a.at || 0)).map(ofIdea).concat(cs.filter((c) => c.own), cs.filter((c) => !c.own), pieces().map(ofPiece).sort(az), coverList.slice().sort(az));
    const by = {}, out = [];
    all.forEach((s) => {
      if (!named(s)) return;
      const k = plain(s.name), l = by[k] || (by[k] = []), hit = l.find((x) => same(x, s));
      if (hit) { if (hit.in.indexOf(WHERE[s.k]) < 0) hit.in.push(WHERE[s.k]); hit.all.push(s); if (!hit.sub) hit.sub = s.sub; return; }
      s.in = [WHERE[s.k]]; s.all = [s]; s.group = s.own ? "Originals" : WHERE[s.k]; l.push(s); out.push(s);
    });
    return out;
  }

  /* ---------- the connections ---------- */
  const subs = [];
  const links = () => parse(lsGet(KEY)) || {};
  const tell = () => subs.slice().forEach((f) => { try { f(); } catch (e) {} });
  function put(all) { lsSet(KEY, JSON.stringify(all)); tell(); }
  function get(app, id) { const l = links()[app + ":" + id]; return l ? live(l) : null; }
  function set(app, id, song) {
    const all = links(), k = app + ":" + id;
    if (!id) return;
    if (!song) { if (!all[k]) return; delete all[k]; put(all); return; }
    const s = live(song), was = all[k];
    if (was && same(live(was), s)) { all[k] = { k: s.k, id: s.id, name: s.name, sub: s.sub, no: was.no || 1, t: was.t || Date.now() }; put(all); return; }
    let no = 0;
    Object.keys(all).forEach((x) => { if (x !== k && same(live(all[x]), s)) no = Math.max(no, all[x].no || 1); });
    all[k] = { k: s.k, id: s.id, name: s.name, sub: s.sub, no: no + 1, t: Date.now() };
    put(all);
  }
  function title(app, id) {
    const l = links()[app + ":" + id], s = l && live(l);
    return s && named(s) ? (s.name.slice(0, 54) + (l.no > 1 ? " " + l.no : "")) : "";
  }
  const auto = (name, app, id) => !str(name) || /^(memo|loop|song) \d+$/i.test(str(name)) || (!!title(app, id) && str(name) === title(app, id));
  function count(song) { const s = live(song), all = links(); return s ? Object.keys(all).filter((k) => same(live(all[k]), s)).length : 0; }

  let want;                                    // the song in the address
  const forHash = (s) => "#for=" + [s.k].concat([s.id, s.name, s.sub].map((x) => encodeURIComponent(x || ""))).join(":");
  function asked(v) {
    if (v !== undefined) {
      want = v ? live(v) : null;
      if (want || /^#for=/.test(location.hash)) try { history.replaceState(history.state, "", location.pathname + location.search + (want ? forHash(want) : "")); } catch (e) {}
      return want;
    }
    if (want === undefined) {
      const m = /^#for=(original|chart|piece|cover):([^:]+)(?::([^:]*))?(?::([^:]*))?$/.exec(location.hash);
      want = null;
      if (m) try { const p = m.slice(2).map((x) => decodeURIComponent(x || "")); want = { k: m[1], id: p[0], name: str(p[1]), sub: str(p[2]) }; } catch (e) {}
    }
    return want ? live(want) : null;
  }
  window.addEventListener("hashchange", () => { if (/^#for=/.test(location.hash)) want = undefined; });

  /* ---------- the recordings, read from each tool's own database ---------- */
  // Opening a database that isn't there would make an empty one and break the tool that owns it.
  function db(name) {
    return new Promise((res) => {
      let r; try { r = indexedDB.open(name); } catch (e) { return res(null); }
      r.onupgradeneeded = () => { try { r.transaction.abort(); } catch (e) {} };
      r.onsuccess = () => res(r.result); r.onerror = (e) => { if (e.preventDefault) e.preventDefault(); res(null); }; r.onblocked = () => res(null);
    });
  }
  const STORES = { memos: ["music-memos", "memos"], looper: ["music-looper", "sessions"], multitrack: ["music-multitrack", "songs"] };
  const READ = {
    memos: (m) => ({ name: m.name, at: m.created, secs: m.duration, href: "memos/#m-" }),
    looper: (d) => (d.layers || []).length ? { name: d.name, at: d.updated || d.created, secs: d.N / (d.sr || 48000), href: "looper/#l-" } : null,
    multitrack: (d) => { const n = Math.max.apply(null, (d.tracks || []).map((t) => t.len || 0).concat(0)); return n ? { name: d.name, at: d.updated || d.created, secs: n / (d.sr || 48000), href: "multitrack/#s-" } : null; }
  };
  async function recordings() {
    const out = [], here = {};
    await Promise.all(TOOLS.map(async (T) => {
      const s = STORES[T.app], d = await db(s[0]);
      if (!d) return;
      try {
        const all = await new Promise((res, rej) => { const q = d.transaction(s[1], "readonly").objectStore(s[1]).getAll(); q.onsuccess = () => res(q.result || []); q.onerror = () => rej(q.error); });
        here[T.app] = {};
        all.forEach((x) => { here[T.app][x.id] = 1; const r = READ[T.app](x); if (r) out.push(Object.assign(r, { app: T.app, id: x.id, tool: T, name: str(r.name) || T.name, href: new URL(r.href + encodeURIComponent(x.id), ROOT).href })); });
      } catch (e) {} finally { d.close(); }
    }));
    // Connections to recordings that are gone go too, unless one was only just made (a song in Multitrack isn't saved until it has something in it).
    const all = links(), gone = Object.keys(all).filter((k) => { const i = k.indexOf(":"), h = here[k.slice(0, i)]; return h && !h[k.slice(i + 1)] && Date.now() - (all[k].t || 0) > DAY; });
    if (gone.length) { gone.forEach((k) => delete all[k]); lsSet(KEY, JSON.stringify(all)); }
    return out.sort((a, b) => b.at - a.at);
  }
  // Connect from a song's page: the recording takes the song's name if it only had a made-up one.
  async function connect(r, song) {
    const plainName = auto(r.name, r.app, r.id);
    set(r.app, r.id, song);
    if (!song || !plainName) return;
    const s = STORES[r.app], d = await db(s[0]), name = title(r.app, r.id);
    if (!d) return;
    try {
      await new Promise((res, rej) => {
        const t = d.transaction(s[1], "readwrite"), o = t.objectStore(s[1]), q = o.get(r.id);
        q.onsuccess = () => { if (q.result && name) { q.result.name = name; o.put(q.result); r.name = name; } };
        t.oncomplete = res; t.onerror = t.onabort = () => rej(t.error);
      });
    } catch (e) {} finally { d.close(); }
  }

  /* ---------- looks ---------- */
  let styled = false;
  function style() {
    if (styled) return; styled = true;
    const L = "--s-bg:#fff;--s-in:#F0F1F5;--s-tx:#14171F;--s-mu:#5F6675;--s-ln:#E3E6EC;--s-on:#fff;--s-fo:#9F2D3F;color-scheme:light", D = "--s-bg:#181A20;--s-in:#21242C;--s-tx:#ECEEF4;--s-mu:#9BA1B0;--s-ln:#292D38;--s-on:#14171F;--s-fo:#F08A9B;color-scheme:dark";
    const css = ".mso{" + L + "}@media (prefers-color-scheme:dark){:root:not([data-theme=light]) .mso{" + D + "}}:root[data-theme=dark] .mso{" + D + "}" +
      ".mso,.mso *{box-sizing:border-box}.mso{font:16px/1.35 -apple-system,BlinkMacSystemFont,'SF Pro Text',system-ui,Roboto,'Segoe UI',sans-serif;color:var(--s-tx);letter-spacing:normal;text-align:left;-webkit-tap-highlight-color:transparent}" +
      ".mso button,.mso a,.mso input,.mso h2,.mso h3{font:inherit;color:inherit;letter-spacing:inherit;text-transform:none;text-decoration:none;margin:0;padding:0;border:0;background:none;box-shadow:none;min-width:0;width:auto}.mso button{cursor:pointer;touch-action:manipulation;text-align:left}" +
      ".mso :focus-visible,.mso-b:focus-visible{outline:3px solid var(--s-fo,#9F2D3F);outline-offset:2px}.mso [hidden]{display:none!important}.mso svg{width:1.25rem;height:1.25rem;flex:none;display:block}" +
      "dialog.mso{position:fixed;inset:auto 0 0 0;margin:0 auto;width:100%;max-width:32rem;height:min(86vh,44rem);height:min(86dvh,44rem);max-height:none;padding:0;border:0;border-radius:1.5rem 1.5rem 0 0;background:var(--s-bg);overflow:hidden;overscroll-behavior:contain}" +
      "dialog.mso.fit{height:auto;max-height:min(86vh,44rem);max-height:min(86dvh,44rem)}dialog.mso[open]{display:flex;flex-direction:column}dialog.mso::backdrop{background:rgb(10 12 20/.45)}" +
      "@media (min-width:40rem) and (min-height:34rem){dialog.mso{inset:0;margin:auto;border-radius:1.5rem;height:min(80vh,40rem)}dialog.mso.fit{height:fit-content}}" +
      ".mso-h{display:flex;align-items:center;gap:.75rem;padding:1.1rem 1.1rem .75rem 1.25rem;flex:none}.mso .mso-h h2{flex:1;font-size:1.25rem;font-weight:800;letter-spacing:-.015em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
      ".mso .mso-x{width:2.25rem;height:2.25rem;border-radius:50%;background:var(--s-in);display:grid;place-items:center;flex:none}.mso-x svg{width:1.1rem;height:1.1rem}" +
      ".mso-q{padding:0 1.1rem .6rem;flex:none}.mso .mso-q input{display:block;width:100%;height:2.75rem;padding:0 1rem;border-radius:999px;background:var(--s-in);font-size:1rem;-webkit-appearance:none;appearance:none;outline-offset:0}.mso .mso-q input::placeholder{color:var(--s-mu)}" +
      ".mso-l{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:0 1.1rem calc(1.1rem + env(safe-area-inset-bottom,0px))}dialog.mso.fit .mso-l{flex:0 1 auto}" +
      ".mso .mso-l h3{font-size:.8125rem;font-weight:700;color:var(--s-mu);padding:.9rem .15rem .3rem}" +
      ".mso .mso-r{display:flex;align-items:center;gap:.75rem;width:100%;min-height:3.25rem;padding:.45rem .15rem;border-bottom:1px solid var(--s-ln)}.mso .mso-r:last-child{border-bottom:0}.mso-r:active{opacity:.6}" +
      ".mso-t{flex:1;min-width:0;display:grid}.mso-t b,.mso-t span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mso-t b{font-weight:700}.mso-t span{font-size:.8125rem;font-weight:500;color:var(--s-mu);font-variant-numeric:tabular-nums}" +
      ".mso-r[aria-current=true] b,.mso-r[aria-pressed=true] b{font-weight:800}.mso-r>svg:last-child{color:var(--s-mu)}.mso-i{width:2.25rem;height:2.25rem;border-radius:.65rem;background:var(--s-in);display:grid;place-items:center;flex:none;color:var(--c)}.mso-i svg{width:1.3rem;height:1.3rem}" +
      ":root[data-theme=dark] .mso-i{color:var(--d)}@media (prefers-color-scheme:dark){:root:not([data-theme=light]) .mso-i{color:var(--d)}}" +
      ".mso-cur{display:flex;gap:.5rem;padding:0 1.1rem .75rem;flex:none}.mso .mso-p{display:inline-flex;align-items:center;justify-content:center;gap:.45rem;min-height:2.75rem;padding:0 1.1rem;border-radius:999px;background:var(--s-in);font-weight:700;font-size:.9375rem;white-space:nowrap}.mso .mso-p.k{background:var(--s-tx);color:var(--s-on)}.mso-p:active{transform:scale(.97)}.mso-p svg{width:1.1rem;height:1.1rem}.mso-cur .mso-p{flex:1}" +
      ".mso-e{color:var(--s-mu);font-weight:600;padding:1.5rem .15rem;text-align:center}.mso-box{background:none}.mso-box .mso-p{margin-top:.5rem}.mso-box:not(:has(.mso-r)) .mso-p{margin-top:0}.mso.mso-box .mso-p,.mso.mso-box .mso-i{background:var(--s-bg);box-shadow:0 0 0 1px var(--s-ln)}" +
      ".mso-b svg{width:1.1rem;height:1.1rem;flex:none}.mso-b>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}";
    const s = document.createElement("style"); s.textContent = css; (document.head || document.documentElement).appendChild(s);
  }

  /* ---------- sheets: <dialog>, so they sit above whatever sheet a tool already has open ---------- */
  let dlg = null;
  function sheet(name, fit, build) {
    style(); shut();
    const d = dlg = el("dialog", "mso" + (fit ? " fit" : "")), h = el("div", "mso-h");
    d.setAttribute("aria-label", name);
    h.appendChild(el("h2", "", name)); const x = btn("mso-x", X, () => shut()); x.setAttribute("aria-label", "Close"); h.appendChild(x); d.appendChild(h);
    build(d);
    // Keys belong to this sheet while it is open (a tool's own shortcuts listen on the page).
    ["keydown", "keyup", "keypress"].forEach((n) => d.addEventListener(n, (e) => e.stopPropagation()));
    d.addEventListener("click", (e) => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) shut(); } });
    d.addEventListener("close", () => { d.remove(); if (dlg === d) dlg = null; });
    document.body.appendChild(d);
    d.showModal();
    return d;
  }
  function shut() { const d = dlg; dlg = null; if (d) { try { d.close(); } catch (e) {} d.remove(); } }
  function row(main, sub, icon) {
    const b = btn("mso-r"), t = el("span", "mso-t");
    if (icon) { const i = el("span", "mso-i"); i.style.setProperty("--c", icon.color); i.style.setProperty("--d", icon.dark); i.innerHTML = svg(icon.icon); b.appendChild(i); }
    t.appendChild(el("b", "", main)); if (sub) t.appendChild(el("span", "", sub));
    b.appendChild(t);
    return b;
  }

  /* The picker. done(song) with a song, done(null) to disconnect. */
  function pick(cur, done) {
    const fine = self.matchMedia && matchMedia("(pointer:fine)").matches;
    const d = sheet("Song", false, (sh) => {
      if (cur) {
        const c = el("div", "mso-cur"), off = btn("mso-p", X + "Disconnect", () => { shut(); done(null); });
        if (!cur.gone) { const o = el("a", "mso-p"); o.innerHTML = NOTE + "Open song"; o.href = href(cur); c.appendChild(o); }
        c.appendChild(off); sh.appendChild(c);
      }
      const q = el("div", "mso-q"), i = el("input"), l = el("div", "mso-l");
      i.type = "search"; i.placeholder = "Search"; i.setAttribute("aria-label", "Search songs"); i.autocomplete = "off"; i.spellcheck = false; i.enterKeyHint = "search";
      q.appendChild(i); sh.appendChild(q); sh.appendChild(l);
      let all = songs(), ready = false;
      const draw = () => {
        const w = plain(i.value).split(" ").filter(Boolean), hit = all.filter((s) => { const h = plain(s.name + " " + s.all.map((x) => x.sub).join(" ")); return w.every((x) => h.indexOf(x) >= 0); });
        l.textContent = "";
        ["Originals", "Barline", "Transcribe", "Covers"].forEach((g) => {
          const in_ = hit.filter((s) => s.group === g); if (!in_.length) return;
          l.appendChild(el("h3", "", g));
          in_.forEach((s) => {
            const more = s.in.filter((x) => x !== g), on = cur && s.all.some((x) => same(x, cur)), b = row(s.name, [s.sub].concat(more).filter(Boolean).join(" · "));
            if (on) { b.setAttribute("aria-current", "true"); b.insertAdjacentHTML("beforeend", CHECK); }
            b.addEventListener("click", () => { shut(); done({ k: s.k, id: s.id, name: s.name, sub: s.sub }); });
            l.appendChild(b);
          });
        });
        if (!hit.length && ready) l.appendChild(el("p", "mso-e", w.length ? "Nothing found" : "No songs yet"));
      };
      i.addEventListener("input", () => { draw(); l.scrollTop = 0; });
      i.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); const f = l.querySelectorAll(".mso-r"); if (f.length === 1 || (i.value && f.length)) f[0].click(); } });
      draw();
      covers().then(() => { ready = true; const y = l.scrollTop; all = songs(); draw(); l.scrollTop = y; });
    });
    if (fine) d.querySelector("input").focus();
    else d.querySelector(".mso-x").focus({ preventScroll: true });
    return d;
  }

  /* A button for a recording tool, in the tool's own looks (opts.class). opts.change(song) runs after
     the connection is made; opts.set replaces the saving (for a song chosen before recording). */
  function button(app, id, o) {
    o = o || {};
    style();
    const b = btn((o.class || "") + " mso-b"), show = () => {
      const s = o.get ? o.get() : get(app, id);
      b.innerHTML = NOTE; b.appendChild(el("span", "", s ? s.name : o.empty || "Connect a song"));
      b.setAttribute("aria-label", s ? "Song: " + s.name : "Connect a song"); b.dataset.on = s ? "1" : "";
    };
    b.addEventListener("click", () => pick(o.get ? o.get() : get(app, id), (s) => { if (o.set) o.set(s); else set(app, id, s); show(); if (o.change) o.change(s); }));
    show(); covers().then(show);
    return b;
  }

  /* ---------- a song's page ---------- */
  const recRow = (r, sub) => row(r.name, [sub, day(r.at), clock(r.secs)].filter(Boolean).join(" · "), r.tool);
  let last = null;                             // the recordings as last read, so a redraw doesn't blink
  const panels = [];
  function panel(box, song, back) {            // back: what to show again once a recording has been connected
    style();
    box.classList.add("mso", "mso-box");
    const s = live(song), draw = () => {
      const all = links(), mine = (last || []).filter((r) => { const l = all[r.app + ":" + r.id]; return l && same(live(l), s); });
      box.textContent = "";
      mine.forEach((r) => { const b = recRow(r), a = el("a", "mso-r"); a.href = r.href; while (b.firstChild) a.appendChild(b.firstChild); a.insertAdjacentHTML("beforeend", GO); box.appendChild(a); });
      box.appendChild(btn("mso-p", PLUS + "Recording", () => add(live(song), back || fresh)));
    };
    const fresh = () => recordings().then((r) => { last = r; if (box.isConnected) draw(); });
    draw(); covers().then(fresh);
    panels.push({ box: box, fresh: fresh });
  }
  // Back from recording one: the page may be as it was left.
  const again = () => { for (let i = panels.length - 1; i >= 0; i--) if (panels[i].box.isConnected) panels[i].fresh(); else panels.splice(i, 1); };
  window.addEventListener("pageshow", (e) => { if (e.persisted) again(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) again(); });
  function open(song) {
    const s = live(song);
    return sheet("Recordings", true, (sh) => { const l = el("div", "mso-l"), p = el("div"); l.appendChild(p); sh.appendChild(l); panel(p, s, () => open(s)); p.classList.remove("mso"); });
  }
  // Record a new one for this song, or connect ones already made.
  function add(song, done) {
    sheet(song.name || "Recording", true, (sh) => {
      const l = el("div", "mso-l"); sh.appendChild(l);
      l.appendChild(el("h3", "", "Record"));
      TOOLS.forEach((T) => { const b = row(T.name, "", T), a = el("a", "mso-r"); a.href = new URL(T.app + "/" + forHash(song), ROOT).href; while (b.firstChild) a.appendChild(b.firstChild); a.insertAdjacentHTML("beforeend", GO); l.appendChild(a); });
      const w = el("div"); l.appendChild(w);
      const draw = () => {
        const all = links(); w.textContent = "";
        if (!last || !last.length) return;
        w.appendChild(el("h3", "", "Connect"));
        last.forEach((r) => {
          const k = all[r.app + ":" + r.id], to = k && live(k), on = same(to, song), b = recRow(r, to && !on && r.name.toLowerCase().indexOf(to.name.toLowerCase()) < 0 ? to.name : "");
          b.setAttribute("aria-pressed", String(!!on)); if (on) b.insertAdjacentHTML("beforeend", CHECK);
          b.addEventListener("click", () => { connect(r, on ? null : song).then(() => { draw(); }); });
          w.appendChild(b);
        });
      };
      draw(); recordings().then((r) => { last = r; draw(); });
    }).addEventListener("close", () => { if (done) done(); });
  }

  window.addEventListener("storage", (e) => { if (e.key === KEY) tell(); });
  self.MusicSongs = {
    KEY: KEY, list: () => covers().then(songs), live: live, href: href, same: same,
    get: get, set: set, title: title, auto: auto, count: count, asked: asked, clean: (app, id) => set(app, id, null),
    pick: pick, button: button, panel: panel, open: open, recordings: recordings, on: (f) => { subs.push(f); }, NOTE: NOTE
  };
})();
