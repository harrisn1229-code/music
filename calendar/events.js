/* Events: what the musician puts on the Calendar themself, and times for things that only have a day.

   - Events of your own ("Read", a gig, a lesson): a title, a day, and optionally a time, a length and a
     repeat. One can be a reading, tied to a book on the Bookshelf, which it then opens. Each day of a
     repeating one is ticked, skipped or moved by itself.
   - Times: School and its dates belong to School (school-src, SchoolDates), and a School item has a day
     but no hour. The hour someone gives it here is kept here, by the same key ("lesson:01:3").

   Saved under calendar:events:v1 {v, items: {id: {id, title, kind: event|read, book, day, at, min, rep,
   done: {day: 1}, skip: {day: 1}, t}}, times: {key: {at, min, t}}, gone: {id: t}}. `at` is minutes from
   midnight. With a Music account it is also the "calendar" document, merged item by item (the newest
   change to an item wins, `t`), so two devices never undo each other. */
(function () {
  "use strict";
  var KEY = "calendar:events:v1", DOC = "calendar", PULL_EVERY = 5 * 60e3, KEEP_GONE = 120 * 864e5;
  var REPS = [["", "Doesn't repeat"], ["daily", "Every day"], ["weekdays", "Weekdays"], ["weekly", "Every week"]];
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function parse(s) { var p = String(s).split("-").map(Number); return new Date(p[0], (p[1] || 1) - 1, p[2] || 1); }
  function add(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function isDay(s) { return /^\d{4}-\d\d-\d\d$/.test(s || ""); }
  function num(v, lo, hi) { v = Math.round(+v); return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : null; }
  function at(v) { return v == null || v === "" ? null : num(v, 0, 1439); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  function item(x) {
    if (!x || typeof x !== "object" || !x.id || !isDay(x.day)) return null;
    var o = { id: String(x.id).slice(0, 24), title: String(x.title || "").slice(0, 120), kind: x.kind === "read" ? "read" : "event", day: x.day,
      at: at(x.at), min: num(x.min, 5, 1439) || 30, rep: /^(daily|weekdays|weekly)$/.test(x.rep) ? x.rep : "", done: {}, skip: {}, t: +x.t || 0 };
    if (o.kind === "read" && x.book) o.book = String(x.book).slice(0, 60);
    ["done", "skip"].forEach(function (f) { Object.keys(x[f] || {}).filter(isDay).sort().slice(-400).forEach(function (d) { if (x[f][d]) o[f][d] = 1; }); });
    return o;
  }
  function clean(d) {
    var out = { v: 1, items: {}, times: {}, gone: {} }, k, now = Date.now();
    d = d && typeof d === "object" ? d : {};
    for (k in d.gone || {}) if (now - d.gone[k] < KEEP_GONE) out.gone[k] = +d.gone[k];
    for (k in d.items || {}) { var i = item(d.items[k]); if (i && !(out.gone[i.id] >= i.t)) out.items[i.id] = i; }
    for (k in d.times || {}) { var x = d.times[k] || {}; out.times[k] = { at: at(x.at), min: num(x.min, 5, 1439) || 30, t: +x.t || 0 }; }
    return out;
  }
  function read() { try { return clean(JSON.parse(lsGet(KEY) || "null")); } catch (e) { return clean(null); } }
  function merge(a, b) {
    var out = { v: 1, items: {}, times: {}, gone: {} };
    [a, b].forEach(function (d) {
      var k;
      for (k in d.gone) out.gone[k] = Math.max(out.gone[k] || 0, d.gone[k]);
      for (k in d.items) if (!out.items[k] || d.items[k].t > out.items[k].t) out.items[k] = d.items[k];
      for (k in d.times) if (!out.times[k] || d.times[k].t > out.times[k].t) out.times[k] = d.times[k];
    });
    return clean(out);
  }
  // The same whatever order the items were added in.
  function same(a, b) {
    function flat(o) { return o && typeof o === "object" ? "{" + Object.keys(o).sort().map(function (k) { return k + ":" + flat(o[k]); }).join() + "}" : JSON.stringify(o); }
    return flat(a) === flat(b);
  }

  var cache = null, listeners = [], pushT = 0, lastPull = 0;
  function data() { return cache || (cache = read()); }
  function emit() { listeners.forEach(function (f) { try { f(); } catch (e) {} }); }
  function write(fn) {
    cache = read(); fn(cache);
    lsSet(KEY, JSON.stringify(cache));
    emit();
    clearTimeout(pushT); pushT = setTimeout(function () { sync(true); }, 1500);
  }
  function sync(force) {
    var c = self.MusicCloud;
    if (!c || !c.configured || (!force && Date.now() - lastPull < PULL_EVERY)) return Promise.resolve();
    lastPull = Date.now();
    return c.ready.then(function () {
      if (!c.user()) return;
      return c.load(DOC).then(function (r) {
        var theirs = clean(r), mine = read(), both = merge(mine, theirs);
        if (!same(both, mine)) { cache = both; lsSet(KEY, JSON.stringify(both)); emit(); }
        if (!same(both, theirs)) return c.save(DOC, both);
      });
    }).catch(function () {});
  }

  function falls(x, day) {
    if (day < x.day || x.skip[day]) return false;
    if (day === x.day) return true;
    var w = parse(day).getDay();
    return x.rep === "daily" || (x.rep === "weekdays" && w > 0 && w < 6) || (x.rep === "weekly" && w === parse(x.day).getDay());
  }
  function on(day, d) {
    d = d || data();
    return Object.keys(d.items).map(function (k) { return d.items[k]; }).filter(function (x) { return falls(x, day); }).map(function (x) {
      return { id: x.id, title: x.title || (x.kind === "read" ? "Read" : "Event"), kind: x.kind, book: x.book || "", at: x.at, min: x.min, rep: x.rep, day: day, done: !!x.done[day] };
    });
  }

  self.MusicEvents = {
    REPS: REPS, clean: clean, on: on, add: add,
    all: function () { var d = data(); return Object.keys(d.items).map(function (k) { return d.items[k]; }); },
    get: function (id) { var x = data().items[id]; return x ? JSON.parse(JSON.stringify(x)) : null; },
    // Add one (no id) or change one; returns its id.
    save: function (x) {
      var id = x.id || uid();
      write(function (d) { var i = item(Object.assign({}, d.items[id], x, { id: id, t: Date.now() })); if (i) { d.items[id] = i; delete d.gone[id]; } });
      return id;
    },
    remove: function (id) { write(function (d) { delete d.items[id]; d.gone[id] = Date.now(); }); },
    tick: function (id, day) { write(function (d) { var x = d.items[id]; if (!x) return; if (x.done[day]) delete x.done[day]; else x.done[day] = 1; x.t = Date.now(); }); },
    skip: function (id, day) { write(function (d) { var x = d.items[id]; if (x) { x.skip[day] = 1; x.t = Date.now(); } }); },
    /* One day of an event moved. A repeating one keeps its pattern: that day is taken out of it and
       becomes an event of its own. */
    place: function (id, day, to) {
      var me = this, x = me.get(id);
      if (!x) return;
      var n = { day: to.day || day, at: to.at === undefined ? x.at : to.at, min: to.min || x.min };
      if (!x.rep) { if (x.done[day] && n.day !== day) { delete x.done[day]; x.done[n.day] = 1; } me.save(Object.assign(x, n)); return; }
      me.skip(id, day);
      me.save(Object.assign({}, x, n, { id: "", rep: "", done: x.done[day] ? mark(n.day) : {}, skip: {} }));
    },
    time: function (key) { return data().times[key] || null; },
    setTime: function (key, a, min) { write(function (d) { d.times[key] = { at: at(a), min: num(min, 5, 1439) || 30, t: Date.now() }; }); },
    // For Undo: everything as it stood, written back as the newest change.
    snapshot: function () { return JSON.stringify(data()); },
    restore: function (s) {
      var was = clean(JSON.parse(s)), now = Date.now();
      write(function (d) {
        var k;
        for (k in d.items) if (!was.items[k]) { delete d.items[k]; d.gone[k] = now; }
        for (k in was.items) if (!d.items[k] || !same(d.items[k], was.items[k])) { d.items[k] = was.items[k]; d.items[k].t = now; delete d.gone[k]; }
        for (k in d.times) if (!was.times[k]) d.times[k] = { at: null, min: 30, t: now };
        for (k in was.times) if (!same(d.times[k], was.times[k])) { d.times[k] = was.times[k]; d.times[k].t = now; }
      });
    },
    sync: sync,
    onChange: function (f) { listeners.push(f); }
  };
  function mark(day) { var o = {}; o[day] = 1; return o; }
  if (self.addEventListener) self.addEventListener("storage", function (e) { if (e.key === KEY || e.key === null) { cache = null; emit(); } });
})();
