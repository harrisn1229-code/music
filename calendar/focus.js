/* Focus: what you're working on in one kind of practice, and what in Music would help with it.

   The Calendar's practice plan (calendar/plan.js) has a "Working on" line in each block. As it is
   typed, this file looks through School and Library for things that match and lists them under it:
   drills, practice routines, videos and methods (Library's Drills shelf), School's courses, lessons
   and concepts, Covers, production chains, your Originals, and the tools and reference shelves
   that fit ("rushing" finds the Metronome, "dorian" the Modes shelf). Each opens where it lives.

   Where it looks
     School's curriculum (school/data/curriculum.json, School's own saved copy first) and Library's
     production chains (library/chains.json) are boiled down once into a small index: a title, a
     line about it, where it opens, and the words to match. The index is kept in the browser's
     Cache Storage ("plan-index", left alone by Music's worker), and built again when School's copy
     of the curriculum changes. Originals are read live from originals:v1.

   How it ranks
     Every word typed is matched against titles first and the rest after, word starts counting
     ("dor" finds Dorian). More of the words matched ranks higher. The kind of block weighs in:
     a Guitar block puts guitar drills first and other instruments' last, a Production block
     production, a School block courses, lessons and concepts.

   Ask Claude (with an API key set in Settings) sends the focus and a list of candidates to Claude,
   which picks the few that would help most and says why in a few words.

   MusicFocus.search(text, kind) -> [{k, t, s, go, why?}]; MusicFocus.ready() -> Promise (index
   loaded); MusicFocus.ask(text, kind) -> Promise of the same, from Claude. */
(function () {
  "use strict";
  var CACHE = "plan-index", IDX_URL = "plan-index.json", V = 3;
  // Music's root, wherever the page that loaded this file lives (Melody & Harmony is one folder down).
  var ROOT = document.currentScript && document.currentScript.src ? new URL("../", document.currentScript.src).href : document.baseURI;
  var CURR = new URL("school/data/curriculum.json", ROOT);
  var CHAINS = new URL("library/chains.json", ROOT);
  var SCHOOL_CACHE = "school-app";

  // Library's shelves and Music's tools, found by the words a focus would use.
  var TOOLS = [
    { k: "Library", t: "Modes", go: "library/#/modes", w: "mode modes modal scale scales dorian phrygian lydian mixolydian aeolian locrian ionian melodic harmonic minor major pentatonic altered whole tone diminished" },
    { k: "Library", t: "Chords", go: "library/#/chords", w: "chord chords voicing voicings inversion inversions drop shell shells triad triads seventh sevenths maj7 m7 dominant extended extensions slash comping" },
    { k: "Library", t: "Arpeggios", go: "library/#/arps", w: "arpeggio arpeggios arp arps sweep outline outlining" },
    { k: "Library", t: "Circle of Fifths", go: "circle/", w: "circle fifths key keys signature signatures diatonic progression progressions modulation cadence" },
    { k: "Library", t: "Production chains", go: "library/#/chains", d: "production", w: "chain chains plugin plugins fx effect effects mix mixing eq compression compressor reverb delay vocal vocals master mastering saturation" },
    { k: "Tool", t: "Note Cards", go: "note-cards/", w: "flashcards flashcard cards memorize memorise fretboard notes neck degrees intervals triads" },
    { k: "Tool", t: "Ear Training", go: "ear/", w: "ear hearing listening intervals degrees transcribing transcription singing pitch" },
    { k: "Tool", t: "Melody & Harmony", go: "melody/", w: "harmony harmonize harmonise counterpoint species cantus thirds sixths parallel contrary cadence suspension passing neighbor voice leading second voice melody melodies phrase phrases position positions octave octaves echo call response play back by ear sight chord progression changes analysis analyze songwriting writing melody over chords" },
    { k: "Tool", t: "Metronome", go: "metronome/", w: "tempo timing time rhythm rushing dragging speed bpm click groove subdivision subdivisions swing pocket" },
    { k: "Tool", t: "Barline", go: "barline/", w: "chart charts changes lead sheet progression form comping standard standards tune tunes" },
    { k: "Tool", t: "Transcribe", go: "playalong/", w: "sheet music notation reading sight read tab tablature play along etude" },
    { k: "Tool", t: "Looper", go: "looper/", w: "loop looping backing track jam improvise improvising improvisation solo soloing" },
    { k: "Tool", t: "Multitrack", go: "multitrack/", d: "production", w: "record recording overdub overdubs overdubbing layer layers demo demos song songs track tracks multitrack tape bounce mix mixing arrange arranging arrangement harmony harmonies double doubling punch" },
    { k: "Tool", t: "Voice Memos", go: "memos/", w: "record recording yourself listen back" },
    { k: "Tool", t: "Scratchpad", go: "scratchpad/", d: "production", w: "ideas idea lyrics lyric brain dump notes songwriting writing" }
  ];
  var STOP = " a an and the of to in on for with my i im i'm at by from into is it its this that some more get better work working practice practicing practise practising learn learning on up out do how what".split(" ");
  var SYN = {
    arp: ["arpeggio"], arps: ["arpeggio"], comp: ["comping", "voicing"], comping: ["comp", "voicing", "shell"],
    sight: ["reading"], reading: ["sight", "notation"], improv: ["improvis", "solo"], soloing: ["improvis", "solo"],
    mix: ["mixing"], mixing: ["mix"], eq: ["equaliz"], vox: ["vocal"], vocals: ["vocal"], drums: ["drum"],
    standards: ["standard", "jazz"], tune: ["standard"], fretboard: ["neck", "position"], speed: ["tempo", "fast"],
    timing: ["rhythm", "tempo"], rushing: ["timing", "tempo"], groove: ["rhythm", "pocket"], finish: ["arrangement", "mix"],
    finishing: ["arrangement", "mix"], arrangement: ["arranging", "song form"], bassline: ["bass line", "walking"], walking: ["bass line"],
    voice: ["voicing", "vocal"], leading: ["voice leading"], scales: ["scale", "mode"], modes: ["mode", "scale"], picking: ["alternate", "pick"]
  };

  /* ---------- words ---------- */
  function norm(s) {
    var s2 = " " + String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/g, " ").replace(/[^a-z0-9#]+/g, " ").replace(/\s+/g, " ").trim() + " ";
    // ii–V–I however it is written, as one word, so "ii" alone doesn't find Hanon II.
    return s2.replace(/ (ii v7? i|ii7? v7? imaj7|2 5 1|251|two five one) /g, " iivi ").replace(/ (ii v i|2 5 1) /g, " iivi ");
  }
  function stem(w) {
    if (w.length > 5 && /ings$/.test(w)) return w.slice(0, -4);
    if (w.length > 4 && /ing$/.test(w)) return w.slice(0, -3);
    if (w.length > 4 && /ies$/.test(w)) return w.slice(0, -3) + "y";
    if (w.length > 4 && /es$/.test(w) && !/(ss|us)es$/.test(w)) return w.slice(0, -1);
    if (w.length > 3 && /s$/.test(w) && !/ss$/.test(w)) return w.slice(0, -1);
    return w;
  }
  function stems(s) { return " " + norm(s).trim().split(" ").map(stem).join(" ") + " "; }
  function words(q) {
    var out = [];
    norm(q).trim().split(" ").forEach(function (w) {
      if (!w || (w.length < 2 && !/^\d$/.test(w)) || STOP.indexOf(w) >= 0) return;
      if (out.indexOf(w) < 0) out.push(w);
    });
    return out;
  }
  function plain(html, n) { var t = norm(html).trim(); return n ? t.slice(0, n) : t; }

  /* ---------- the index ---------- */
  function src(s) { return String(s || "").replace(/\s*\((music_enrich|video_enrich)[^)]*\)/i, "").trim(); }
  function lib(route) { return "school/library.html#" + encodeURIComponent(route); }
  function build(C, chains) {
    var out = [], DR = (C && C.drills) || {}, ST = (C && C.config && C.config.strands) || {}, CO = (C && C.courses) || {};
    // A tool's or shelf's words count as much as a title: they say what it is for.
    function put(e) { e.tt = stems(e.k === "Tool" || e.k === "Library" ? e.t + " " + e.x : e.t); e.w = stems(e.t + " " + (e.s || "") + " " + (e.x || "")).slice(0, 700); delete e.x; out.push(e); }
    function strandName(id) { return ST[id] && ST[id].label || ""; }
    Object.keys(DR.technique || {}).forEach(function (inst) {
      (DR.technique[inst] || []).forEach(function (d) {
        var tempo = d.tempo_start && d.tempo_target ? d.tempo_start + "–" + d.tempo_target + " bpm" : "";
        put({ k: "Drill", t: d.short || d.title, s: [d.minutes ? d.minutes + "m" : "", tempo].filter(Boolean).join(" · "), go: lib("technique:" + d.id),
          i: d.instrument || inst, d: "instrument", x: d.title + " " + src(d.source) + " " + (d.instrument || inst) });
      });
    });
    (DR.routines || []).forEach(function (d) {
      put({ k: "Routine", t: d.short || d.title, s: src(d.source), go: lib("routine:" + d.id), i: d.instrument || "", d: "instrument",
        x: d.title + " " + (d.reinforces || []).join(" ") + " " + (d.instrument || "") });
    });
    (DR.watch || []).forEach(function (d) {
      put({ k: "Video", t: d.short || d.title, s: [d.channel, String(d.duration || "").replace(/^00:/, "")].filter(Boolean).join(" · "), go: lib("watch:" + d.id),
        i: d.instrument || "", d: "instrument", x: d.title + " " + (d.channel || "") + " " + (d.instrument || "") });
    });
    (DR.methodology || []).forEach(function (d) {
      put({ k: "Method", t: d.short || d.title, s: "", go: lib("method:" + d.id), i: "", d: "instrument", x: d.title + " " + plain(d.lede, 200) });
    });
    Object.keys(CO).forEach(function (id) {
      var c = CO[id], strands = (c.strands || []).map(strandName).join(" ");
      put({ k: "Course", t: c.short || c.title, s: (c.class || "").replace(/^Class \d+ — /, ""), go: "school/#course:" + id, d: c.domain || "",
        x: c.title + " " + strands + " " + plain(c.intro, 300) });
      (c.lessons || []).forEach(function (l) {
        if (!l || !l.title) return;
        var first = (l.blocks || [])[0];
        put({ k: "Lesson", t: l.title, s: (c.short || c.title) + " · " + l.n, go: "school/#course:" + id, d: c.domain || "",
          x: (c.short || "") + " " + strands + " " + plain(l.lead, 160) + " " + plain(first && first.html, 200) });
      });
    });
    var CN = (C && C.concepts) || {};
    Object.keys(CN).forEach(function (id) {
      var c = CN[id];
      put({ k: "Concept", t: c.short || c.title, s: strandName(c.strand), go: "school/#concept:" + encodeURIComponent(id), d: c.domain || "",
        x: strandName(c.strand) + " " + plain(c.q, 200) + " " + (c.source || "") });
    });
    var SG = (C && C.songs) || {};
    Object.keys(SG).forEach(function (id) {
      var s = SG[id];
      put({ k: "Cover", t: s.title, s: [s.artist, s.key].filter(Boolean).join(" · "), go: lib("source:" + id), i: "",
        x: [s.artist, s.album, s.key, s.genre, s.feel, s.structure, (s.tags || []).join(" "), (s.instruments || []).join(" ")].join(" ") });
    });
    ((chains && chains.chains) || []).forEach(function (c) {
      put({ k: "Chain", t: c.title, s: c.family || "", go: "library/#/chain/" + encodeURIComponent(c.id), d: "production",
        x: [c.family, c.kind, c.source, c.routing, "chain mix mixing plugin"].join(" ") });
    });
    TOOLS.forEach(function (x) { put({ k: x.k, t: x.t, s: "", go: x.go, d: x.d || "", x: x.w }); });
    return out;
  }

  // School's saved copy of the curriculum, if School has been opened on this device.
  async function schoolCopy() {
    if (!self.caches) return null;
    try {
      if (!(await caches.has(SCHOOL_CACHE))) return null;
      var c = await caches.open(SCHOOL_CACHE), keys = await c.keys();
      var hit = keys.filter(function (r) { return new URL(r.url).pathname === CURR.pathname; }).pop();
      return hit ? { src: "school" + new URL(hit.url).search, cache: c, req: hit } : null;
    } catch (e) { return null; }
  }
  async function stored() {
    try { var c = await caches.open(CACHE), r = await c.match(IDX_URL); return r ? await r.json() : null; } catch (e) { return null; }
  }
  async function store(x) {
    try { var c = await caches.open(CACHE); await c.put(IDX_URL, new Response(JSON.stringify(x), { headers: { "content-type": "application/json" } })); } catch (e) {}
  }
  var index = null, loading = null;
  function ready() {
    if (index) return Promise.resolve(index);
    if (loading) return loading;
    loading = (async function () {
      var have = await stored(), sc = await schoolCopy();
      if (have && have.v !== V) have = null;
      var C = null, tag = null;
      if (sc) {
        if (have && have.src === sc.src) return (index = have.items);
        try { var res = await sc.cache.match(sc.req); if (res) { C = await res.json(); tag = sc.src; } } catch (e) {}
      }
      if (!C) {
        if (have && (Date.now() - have.at < 7 * 864e5 || navigator.onLine === false)) return (index = have.items);
        try {
          var r = await fetch(CURR.href, { cache: "no-cache" });
          if (!r.ok) throw new Error("status " + r.status);
          tag = "net:" + (r.headers.get("etag") || r.headers.get("last-modified") || Date.now());
          if (have && have.src === tag) { have.at = Date.now(); store(have); return (index = have.items); }
          C = await r.json();
        } catch (e) {
          if (have) return (index = have.items);
          C = {};
        }
      }
      var chains = null;
      try { var cr = await fetch(CHAINS.href); if (cr.ok) chains = await cr.json(); } catch (e) {}
      var items = build(C, chains);
      if (tag) store({ v: V, src: tag, at: Date.now(), items: items });
      return (index = items);
    })().finally(function () { loading = null; });
    return loading;
  }

  /* ---------- your Originals, read live ---------- */
  function originals() {
    var d = null;
    try { d = JSON.parse(localStorage.getItem("originals:v1") || "null"); } catch (e) {}
    return ((d && Array.isArray(d.ideas)) ? d.ideas : []).filter(function (o) { return o && o.id && !o.del && o.title; }).map(function (o) {
      var t = String(o.title);
      return { k: "Original", t: t, s: o.status || "", go: "originals/#/i/" + encodeURIComponent(o.id), d: "production", tt: stems(t), w: stems(t + " " + (o.key || "") + " original song " + (o.status || "")) };
    });
  }

  /* ---------- ranking ---------- */
  var INST = { guitar: 1, bass: 1, piano: 1 };
  function fit(e, kind) {
    var f = 1;
    if (INST[kind]) {
      if (e.i && e.i === kind) f *= 1.4;
      else if (e.i && INST[e.i]) f *= 0.3;
      if (e.d === "production") f *= 0.45;
      if (e.k === "Chain") f *= 0.3;
    } else if (kind === "production") {
      if (e.d === "production" || e.k === "Original" || e.k === "Chain") f *= 1.5;
      else if (e.i || e.d === "instrument") f *= 0.45;
    } else if (kind === "school") {
      if (e.k === "Course" || e.k === "Lesson" || e.k === "Concept") f *= 1.35;
    }
    return f;
  }
  function score(e, ws) {
    var total = 0, hit = 0;
    ws.forEach(function (w) {
      var tries = [stem(w)].concat(SYN[w] || []).map(function (x) { return stems(x).trim(); }), best = 0;
      tries.forEach(function (x, j) {
        if (!x) return;
        var syn = j > 0 ? 0.6 : 1, s = 0;
        if (e.tt.indexOf(" " + x + " ") >= 0) s = 8;
        else if (e.tt.indexOf(" " + x) >= 0) s = 6;
        else if (e.w.indexOf(" " + x + " ") >= 0) s = 2.5;
        else if (x.length > 2 && e.w.indexOf(" " + x) >= 0) s = 1.5;
        best = Math.max(best, s * syn);
      });
      if (best) { hit++; total += best; }
    });
    if (!hit) return 0;
    total *= hit / ws.length;
    if (hit === ws.length) total += ws.length > 1 ? 6 : 2;
    // Named outright: every word of a song's, course's or drill's title is in what was typed.
    if (e.k !== "Tool" && e.k !== "Library") {
      var tw = e.tt.trim().split(" ").filter(function (x) { return x.length > 1 && STOP.indexOf(x) < 0; }), qs = " " + ws.map(stem).join(" ") + " ";
      if (tw.length && tw.length <= 4 && tw.every(function (x) { return qs.indexOf(" " + x + " ") >= 0; })) total += 10;
    }
    return total;
  }
  var CAP = { Drill: 3, Routine: 2, Video: 2, Method: 1, Course: 2, Lesson: 2, Concept: 2, Cover: 2, Chain: 2, Original: 2, Library: 2, Tool: 2 };
  function search(q, kind, n) {
    var ws = words(q);
    if (!ws.length) return [];
    var list = (index || []).concat(originals()), ranked = [];
    list.forEach(function (e) {
      var s = score(e, ws);
      if (s > 0) ranked.push({ e: e, s: s * fit(e, kind) });
    });
    ranked.sort(function (a, b) { return b.s - a.s; });
    if (!ranked.length) return [];
    var top = ranked[0].s, out = [], per = {};
    for (var i = 0; i < ranked.length && out.length < (n || 6); i++) {
      var r = ranked[i];
      if (r.s < top * 0.25) break;
      per[r.e.k] = (per[r.e.k] || 0) + 1;
      if (per[r.e.k] > (CAP[r.e.k] || 2)) continue;
      out.push({ k: r.e.k, t: r.e.t, s: r.e.s, go: r.e.go });
    }
    return out;
  }

  /* ---------- Ask Claude ---------- */
  var asked = {};
  function pool(q, kind) {
    var ws = words(q), list = (index || []).concat(originals()), seen = {}, out = [];
    function add(e) { if (!e || seen[e.go + e.t] || out.length >= 160) return; seen[e.go + e.t] = 1; out.push(e); }
    // What the words found, then everything of the kind that suits the block.
    if (ws.length) list.map(function (e) { return { e: e, s: score(e, ws) * fit(e, kind) }; }).filter(function (x) { return x.s > 0; })
      .sort(function (a, b) { return b.s - a.s; }).slice(0, 60).forEach(function (x) { add(x.e); });
    list.forEach(function (e) {
      if (INST[kind] ? (e.i === kind || ((e.k === "Routine" || e.k === "Method") && (!e.i || e.i === kind)) || e.k === "Library" || e.k === "Tool")
        : kind === "production" ? (e.d === "production" && e.k !== "Lesson")
        : kind === "school" ? (e.k === "Course") : false) add(e);
    });
    return out;
  }
  async function ask(q, kind) {
    q = String(q || "").trim();
    var key = kind + "|" + q.toLowerCase();
    if (asked[key]) return asked[key];
    if (!self.MusicAI || !MusicAI.has()) throw new Error("Add your Anthropic API key in Settings first.");
    await ready();
    var cands = pool(q, kind);
    if (!cands.length) return [];
    var lines = cands.map(function (e, i) { return (i + 1) + ". [" + e.k + "] " + e.t + (e.s ? " — " + e.s : ""); }).join("\n");
    var data = await MusicAI.call({
      system: "You help a musician choose what to practise. He plays guitar (main), bass and piano and produces his own songs in Ableton. Pick only from the numbered list.",
      messages: [{ role: "user", content: "Practice block: " + kind + "\nWhat I'm working on: " + q + "\n\nFrom this list, pick the up-to-6 items that would help most with that, best first, each with a reason of at most 10 words:\n\n" + lines }],
      tools: [{ name: "pick", description: "The chosen items, best first.", input_schema: { type: "object", properties: { picks: { type: "array", items: { type: "object", properties: { n: { type: "integer" }, why: { type: "string" } }, required: ["n", "why"] } } }, required: ["picks"] } }],
      tool_choice: { type: "tool", name: "pick" },
      max_tokens: 1200, effort: "low"
    });
    var use = (data.content || []).filter(function (b) { return b.type === "tool_use" && b.name === "pick"; })[0];
    var picks = (use && use.input && Array.isArray(use.input.picks)) ? use.input.picks : [];
    var out = picks.map(function (p) { var e = cands[(+p.n || 0) - 1]; return e ? { k: e.k, t: e.t, s: e.s, go: e.go, why: String(p.why || "").slice(0, 90) } : null; })
      .filter(Boolean).filter(function (x, i, a) { return a.findIndex(function (y) { return y.go === x.go && y.t === x.t; }) === i; }).slice(0, 6);
    asked[key] = out;
    return out;
  }
  function cached(q, kind) { return asked[kind + "|" + String(q || "").trim().toLowerCase()] || null; }

  self.MusicFocus = { ready: ready, loaded: function () { return !!index; }, search: search, ask: ask, cached: cached, canAsk: function () { return !!(self.MusicAI && MusicAI.has()); } };
})();
