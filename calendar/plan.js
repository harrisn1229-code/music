/* Plan: the week's practice, as a checklist the Practice Log ticks off on its own.

   The plan is a default week: for each weekday, blocks of time for one kind of practice
   (Guitar 60m, Production 60m, School, Bass, Piano). Every week starts from it, Monday to Sunday
   so the weekend can catch up, and can be changed for that week alone: a block moved to another
   day, skipped, ticked by hand, made longer, shorter or another kind, or one added. Edit plan opens
   on the week being looked at (Monday to Sunday, with arrows to other weeks), where blocks can be
   taken off that week and added back; its Default side changes the default week.

   Nothing has to be ticked: shared/log.js's sessions say how long went to what.
     - The Timer's blocks count by their activity: Guitar, Bass and Piano as themselves;
       Production, Mixing and Songwriting as Production; an activity named School as School.
     - School and Ear Training count as School; Originals, Scratchpad, Barline and Multitrack as Production.
     - A tool that says which instrument it was played on (the Metronome's Guitar | Bass | Piano
       switch, as `inst` on its logged stretches) counts toward that instrument: its time in a
       session is shared out by how long it played on each.
     - Every other tool (Note Cards, Transcribe, Looper, Tuner, Library...) counts as
       Guitar. Bass and Piano also fill from the Timer: tapping one of those blocks opens the
       Timer on it, and whatever tools run while it does are held by that block. (A Playing
       switch for which instrument tool time counted as was taken out on 2026-12-04: Nate didn't
       need it, and the Timer already covers it.)
     - Time tools counted while a Timer block ran is left out: the block already holds it.
   A day's blocks fill from that day's time first. Time past them, from any day of the week,
   fills blocks of the same kind that were missed on days already gone by (catch-up). A day still
   to come is never filled ahead, and today only from today's own time.

   The Calendar's Schedule view draws it (calendar/app.js): the picked day's blocks above School's
   items, the week's totals by kind under them, and a tick on each day of the month whose blocks
   were all done. Edit plan is a sheet of its own.

   Working on: an opened block has a line for what you're working on in that kind (one per kind,
   kept until changed, shown under the block's name). As it is typed, calendar/focus.js lists what
   in School and Library would help (drills, lessons, concepts, covers, chains, tools), and Ask
   Claude has Claude pick from them. The line is saved as it is typed without redrawing the
   Calendar, which waits until the line is left before it draws again.

   Saved under plan:v1 {v, at, days: {0..6 (Sunday = 0): [{id, cat, min}]}, weeks: {Monday
   "YYYY-MM-DD": {moved: {id: day}, skip: {id: 1}, done: {id: 1}, edit: {id: {cat, min}}, added: [{id, cat, min, day}]}},
   focus: {cat: text}}. With a Music account it is also the "plan" document; whichever copy
   was changed last wins. */
(function () {
  "use strict";
  var KEY = "plan:v1", DOC = "plan", PULL_EVERY = 5 * 60e3, KEEP_WEEKS = 16;
  // Practice kinds: each its own colour, from the tracking palette in shared/timer.js (--mt-c*),
  // the same colour as the Timer tag of that name; the light value is the fallback.
  var FALL = { 1: "#C9323D", 2: "#5A8A0A", 5: "#977400", 6: "#08879B", 7: "#3A4BC8" };
  function g(n) { return "var(--mt-c" + n + "," + FALL[n] + ")"; }
  var CATS = [
    { id: "guitar", name: "Guitar", color: g(1), tags: ["guitar"], inst: true, start: "timer/#tag=Guitar" },
    { id: "production", name: "Production", color: g(2), tags: ["production", "mixing", "songwriting"], start: "timer/#tag=Production" },
    { id: "school", name: "School", color: g(7), tags: ["school"], start: "school/#overview" },
    { id: "bass", name: "Bass", color: g(5), tags: ["bass"], inst: true, start: "timer/#tag=Bass" },
    { id: "piano", name: "Piano", color: g(6), tags: ["piano"], inst: true, start: "timer/#tag=Piano" }
  ];
  var BY = {};
  CATS.forEach(function (c) { BY[c.id] = c; });
  var APP_CAT = { school: "school", ear: "school", originals: "production", scratchpad: "production", barline: "production", multitrack: "production" };
  var NOT_TOOL = { timer: 1, log: 1 };          // the Timer counts through its blocks
  var ORDER = [1, 2, 3, 4, 5, 6, 0];          // Monday first
  var DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var MINS = [15, 30, 45, 60, 90, 120];

  /* ---------- small helpers (dates are local days, YYYY-MM-DD, as in calendar/app.js) ---------- */
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function parse(s) { var p = String(s).split("-").map(Number); return new Date(p[0], (p[1] || 1) - 1, p[2] || 1); }
  function add(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return iso(d); }
  function today() { return self.MUSIC_DAY || iso(new Date()); }      // MUSIC_DAY: see calendar/app.js
  function monday(s) { return add(s, -((parse(s).getDay() + 6) % 7)); }
  function uid() { return Math.random().toString(36).slice(2, 8); }
  // Short, as in calendar/app.js: 45m under an hour, then hours to one decimal (1.5h).
  function dur(secs) {
    var m = Math.round((secs || 0) / 60);
    if (m < 1) return "0m";
    return m < 60 ? m + "m" : +(m / 60).toFixed(1) + "h";
  }
  // Done against a target, in the target's unit: 1.5/6h, or 20/30m for under an hour.
  function frac(got, target) {
    if (target < 3600) return Math.round(got / 60) + "/" + Math.round(target / 60) + "m";
    return +(got / 3600).toFixed(1) + "/" + +(target / 3600).toFixed(1) + "h";
  }
  function mins(m) { return dur(m * 60); }
  function short(s) { return parse(s).toLocaleDateString([], { weekday: "short" }); }

  /* ---------- the saved plan ---------- */
  function defaults() {
    var d = {}, n = 0;
    function b(cat, min) { return { id: "d" + (n++).toString(36), cat: cat, min: min }; }
    d[1] = [b("guitar", 60), b("production", 60)];
    d[2] = [b("guitar", 60), b("school", 60)];
    d[3] = [b("guitar", 60), b("production", 60)];
    d[4] = [b("guitar", 60), b("bass", 60)];
    d[5] = [b("production", 120), b("piano", 60)];
    d[6] = [b("guitar", 60), b("production", 60), b("bass", 60)];
    d[0] = [b("guitar", 60), b("production", 60), b("school", 60)];
    return { v: 1, at: 0, days: d, weeks: {}, focus: {} };
  }
  function block(b) {
    if (!b || !BY[b.cat]) return null;
    var m = Math.round(+b.min);
    return { id: String(b.id || uid()).slice(0, 24), cat: b.cat, min: isFinite(m) ? Math.max(5, Math.min(480, m)) : 60 };
  }
  function clean(p) {
    if (!p || typeof p !== "object" || !p.days) return defaults();
    var out = { v: 1, at: +p.at || 0, days: {}, weeks: {} };
    for (var i = 0; i < 7; i++) out.days[i] = (Array.isArray(p.days[i]) ? p.days[i] : []).map(block).filter(Boolean);
    var wk = p.weeks && typeof p.weeks === "object" ? p.weeks : {};
    Object.keys(wk).filter(function (k) { return /^\d{4}-\d\d-\d\d$/.test(k); }).sort().slice(-KEEP_WEEKS).forEach(function (k) {
      var w = wk[k] || {}, o = {};
      ["moved", "skip", "done"].forEach(function (f) { if (w[f] && typeof w[f] === "object") o[f] = w[f]; });
      if (w.edit && typeof w.edit === "object") {
        var ed = {};
        Object.keys(w.edit).forEach(function (id) { var x = block(w.edit[id]); if (x) ed[id] = { cat: x.cat, min: x.min }; });
        if (Object.keys(ed).length) o.edit = ed;
      }
      if (Array.isArray(w.added)) o.added = w.added.map(function (b) { var x = block(b); if (x && /^\d{4}-\d\d-\d\d$/.test(b.day)) { x.day = b.day; return x; } return null; }).filter(Boolean);
      out.weeks[k] = o;
    });
    out.focus = {};
    if (p.focus && typeof p.focus === "object") CATS.forEach(function (c) { var f = p.focus[c.id]; if (typeof f === "string" && f.trim()) out.focus[c.id] = f.slice(0, 160); });
    return out;
  }
  function read() { try { return clean(JSON.parse(lsGet(KEY) || "null")); } catch (e) { return defaults(); } }
  var listeners = [];
  function emit() { listeners.forEach(function (f) { try { f(); } catch (e) {} }); }
  function write(fn) {
    var p = read();
    fn(p);
    p.at = Date.now();
    lsSet(KEY, JSON.stringify(clean(p)));
    emit();
    push();
  }
  function wk(p, mon) { return p.weeks[mon] || (p.weeks[mon] = {}); }

  /* ---------- the account ---------- */
  function signedIn() { var c = self.MusicCloud; return !!(c && c.configured && c.user && c.user()); }
  var pushT = 0, lastPull = 0;
  function push() {
    clearTimeout(pushT);
    pushT = setTimeout(function () { if (signedIn()) MusicCloud.save(DOC, read()).catch(function () {}); }, 1500);
  }
  function pull(force) {
    var c = self.MusicCloud;
    if (!c || !c.configured || (!force && Date.now() - lastPull < PULL_EVERY)) return;
    lastPull = Date.now();
    c.ready.then(function () {
      if (!signedIn()) return;
      return c.load(DOC).then(function (r) {
        var mine = read(), theirs = r ? clean(r) : null;
        if (theirs && theirs.at > mine.at) { lsSet(KEY, JSON.stringify(theirs)); emit(); }
        else if (mine.at && (!theirs || theirs.at < mine.at)) c.save(DOC, mine).catch(function () {});
      });
    }).catch(function () {});
  }

  /* ---------- where the time went ---------- */
  function tagCat(tag) {
    tag = String(tag || "").trim().toLowerCase();
    if (!tag) return null;
    for (var i = 0; i < CATS.length; i++) if (CATS[i].tags.indexOf(tag) >= 0 || CATS[i].name.toLowerCase() === tag) return CATS[i].id;
    return null;
  }
  // Seconds by day and kind, from..to (both days included).
  function spent(p, from, to) {
    var out = {}, list = [];
    try { list = (self.MusicLog && MusicLog.read ? MusicLog.read().sessions : []) || []; } catch (e) {}
    var lo = parse(add(from, -1)).getTime(), hi = parse(add(to, 2)).getTime();
    function put(day, c, secs) {
      if (!c || !(secs > 0) || day < from || day > to) return;
      var d = out[day] || (out[day] = {});
      d[c] = (d[c] || 0) + secs;
    }
    list.forEach(function (s) {
      if (!s || s.end < lo || s.start > hi) return;
      var covered = 0, tools = 0, apps = s.apps || {}, a, played = {};
      (s.events || []).forEach(function (e) {
        if (!(e.secs > 0)) return;
        if (e.app === "timer") {
          covered += Math.max(0, e.secs - (e.add || 0));
          put(iso(new Date(e.t)), tagCat(e.tag), e.secs);
          return;
        }
        // How long each tool played on each instrument (no instrument named = its usual kind).
        var p = played[e.app] || (played[e.app] = {}), c = BY[e.inst] && BY[e.inst].inst ? e.inst : "";
        p[c] = (p[c] || 0) + e.secs;
      });
      for (a in apps) if (!NOT_TOOL[a]) tools += apps[a] || 0;
      if (!tools) return;
      var keep = Math.max(0, tools - covered) / tools, day = iso(new Date(s.start));
      for (a in apps) if (!NOT_TOOL[a] && apps[a]) {
        var p = played[a], sum = 0, c, home = APP_CAT[a] || "guitar";
        if (p) for (c in p) if (c) sum += p[c];
        if (!sum) { put(day, home, apps[a] * keep); continue; }
        var all = sum + (p[""] || 0);
        for (c in p) put(day, c || home, apps[a] * keep * p[c] / all);
      }
    });
    return out;
  }

  /* ---------- one week ---------- */
  // The week's blocks by day: the default week with this week's changes (moved, edited, added).
  // Skipped blocks are left out, or kept on their own day marked skipped (for Edit plan).
  function layout(p, mon, keepSkipped) {
    var w = p.weeks[mon] || {}, days = {}, list = [], i;
    for (i = 0; i < 7; i++) days[add(mon, i)] = [];
    for (i = 0; i < 7; i++) {
      var home = add(mon, i);
      (p.days[parse(home).getDay()] || []).forEach(function (b) {
        var sk = !!(w.skip && w.skip[b.id]);
        if (sk && !keepSkipped) return;
        var e = w.edit && w.edit[b.id], to = !sk && w.moved && w.moved[b.id], day = to && days[to] ? to : home;
        var x = { id: b.id, cat: e ? e.cat : b.cat, min: e ? e.min : b.min, day: day, home: home, moved: day !== home, edited: !!e, skipped: sk };
        days[day].push(x); list.push(x);
      });
    }
    (w.added || []).forEach(function (b) {
      if (!days[b.day]) return;
      var x = { id: b.id, cat: b.cat, min: b.min, day: b.day, added: true };
      days[b.day].push(x); list.push(x);
    });
    return { w: w, days: days, list: list };
  }
  function weekChanged(w) {
    return !!(Object.keys(w.moved || {}).length || Object.keys(w.skip || {}).length || Object.keys(w.edit || {}).length || (w.added || []).length);
  }
  function week(mon, p) {
    p = p || read();
    var L = layout(p, mon), w = L.w, days = L.days, list = L.list, t = today();
    var S = spent(p, mon, add(mon, 6)), hand = w.done || {};
    list.forEach(function (b) { b.secs = 0; b.caught = 0; });
    CATS.forEach(function (c) {
      var pool = 0, j;
      for (j = 0; j < 7; j++) {
        var day = add(mon, j), have = (S[day] && S[day][c.id]) || 0;
        days[day].forEach(function (b) {
          if (b.cat !== c.id) return;
          var take = Math.min(have, b.min * 60);
          b.secs = take; have -= take;
        });
        pool += have;
      }
      // Catch-up: extra time goes to blocks missed on days already gone by, earliest first.
      for (j = 0; j < 7 && pool > 0; j++) {
        var d2 = add(mon, j);
        if (d2 >= t) break;
        days[d2].forEach(function (b) {
          if (b.cat !== c.id || pool <= 0) return;
          var need = b.min * 60 - b.secs;
          if (need <= 0) return;
          var take = Math.min(need, pool);
          b.secs += take; b.caught += take; pool -= take;
        });
      }
    });
    list.forEach(function (b) {
      b.hand = !!hand[b.id];
      b.full = b.hand || b.secs >= b.min * 60 - 30;
      b.state = b.full ? "done" : b.day < t ? "missed" : b.day === t ? "today" : "later";
    });
    var cats = CATS.map(function (c) {
      var target = 0, got = 0, day;
      list.forEach(function (b) { if (b.cat !== c.id) return; target += b.min * 60; if (b.hand) got += Math.max(0, b.min * 60 - b.secs); });
      for (day in S) got += S[day][c.id] || 0;
      return { id: c.id, name: c.name, color: c.color, target: target, got: got };
    }).filter(function (c) { return c.target || c.got >= 60; });
    return { mon: mon, days: days, list: list, cats: cats, spent: S, changed: weekChanged(w) };
  }
  // Weeks worked out once per drawing.
  var cache = null;
  function weekOf(s) {
    var mon = monday(s);
    if (!cache) cache = { p: read(), weeks: {} };
    return cache.weeks[mon] || (cache.weeks[mon] = week(mon, cache.p));
  }
  function begin() { cache = null; }

  /* ---------- drawing (inside the Calendar's Schedule view) ---------- */
  var ui = { open: null, adding: null, addCat: "guitar", addMin: 30 };
  var CHECK = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 10.5 3.2 3.2L15 6.8"/></svg>';
  function ring(b) {
    var c = BY[b.cat].color, f = b.full ? 1 : Math.min(1, b.secs / (b.min * 60)), r = 9, len = 2 * Math.PI * r;
    if (b.full) return '<span class="pl-ring full" style="--c:' + c + '">' + CHECK + "</span>";
    return '<span class="pl-ring" style="--c:' + c + '"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="' + r + '" class="tr"/>' +
      (f > 0 ? '<circle cx="12" cy="12" r="' + r + '" class="fl" stroke-dasharray="' + (len * f).toFixed(2) + " " + len.toFixed(2) + '"/>' : "") + "</svg></span>";
  }
  function note(b) {
    var bits = [];
    if (b.hand && b.secs < b.min * 60 - 30) bits.push("Ticked");
    else if (b.full) bits.push(mins(b.min));
    else bits.push((b.secs >= 60 ? dur(b.secs) + " of " : "") + mins(b.min));
    if (b.caught >= 60) bits.push("caught up");
    if (b.moved) bits.push("from " + short(b.home));
    if (b.added) bits.push("this week");
    var f = focusOf(b.cat);
    if (f) bits.push(f);
    return bits.join(" · ");
  }
  function startLink(b) {
    var c = BY[b.cat];
    return '<a class="pl-btn pri" href="' + c.start + '">' + (b.cat === "school" ? "Open School" : "Timer") + "</a>";
  }
  function actions(W, b) {
    var t = today(), days = Object.keys(W.days).filter(function (d) { return d !== b.day; });
    var moveTo = days.map(function (d) {
      return '<button type="button" class="pl-chip' + (d === t ? " now" : "") + '" data-plan="move" data-id="' + esc(b.id) + '" data-day="' + d + '" data-mon="' + W.mon + '">' + (d === t ? "Today" : short(d)) + "</button>";
    }).join("");
    var f = focusOf(b.cat);
    return '<div class="pl-acts">' +
      '<div class="pl-focus"><input class="pl-in" type="text" data-focus="' + b.cat + '" value="' + esc(f) + '" placeholder="Working on…" aria-label="Working on in ' + esc(BY[b.cat].name) + '" autocomplete="off" autocapitalize="sentences" enterkeyhint="done">' +
        '<div class="pl-sug" data-sug="' + b.cat + '">' + sugHtml(b.cat, f) + "</div></div>" +
      '<div class="pl-row2">' + startLink(b) +
        '<button type="button" class="pl-btn" data-plan="tick" data-id="' + esc(b.id) + '" data-mon="' + W.mon + '">' + (b.hand ? "Untick" : "Tick") + "</button>" +
        '<button type="button" class="pl-btn" data-plan="' + (b.added ? "remove" : "skip") + '" data-id="' + esc(b.id) + '" data-mon="' + W.mon + '">' + (b.added ? "Remove" : "Skip") + "</button>" +
      "</div>" +
      '<div class="pl-move"><span>Move to</span><div class="pl-chips">' + moveTo + "</div></div>" +
      "</div>";
  }
  function addForm(s, mon) {
    return '<div class="pl-acts pl-addf">' +
      '<div class="pl-chips">' + CATS.map(function (c) {
        return '<button type="button" class="pl-chip" data-plan="add-cat" data-cat="' + c.id + '" aria-pressed="' + (ui.addCat === c.id) + '" style="--c:' + c.color + '"><i></i>' + c.name + "</button>";
      }).join("") + "</div>" +
      '<div class="pl-chips">' + MINS.map(function (m) {
        return '<button type="button" class="pl-chip" data-plan="add-min" data-min="' + m + '" aria-pressed="' + (ui.addMin === m) + '">' + mins(m) + "</button>";
      }).join("") + "</div>" +
      '<div class="pl-row2"><button type="button" class="pl-btn pri" data-plan="add-go" data-day="' + s + '" data-mon="' + mon + '">Add</button>' +
      '<button type="button" class="pl-btn" data-plan="add-x">Cancel</button></div></div>';
  }
  // The day's blocks, for the top of the Schedule view's day.
  function dayHtml(s) {
    var W = weekOf(s), blocks = W.days[s] || [], done = 0, want = 0, got = 0;
    blocks.forEach(function (b) { want += b.min * 60; got += b.full ? b.min * 60 : b.secs; if (b.full) done++; });
    var head = '<h4 class="ag-h pl-h"><span>Practice' + (blocks.length ? '<em>' + done + "/" + blocks.length + "</em>" : "") + "</span>" +
      '<button type="button" class="pl-plus" data-plan="add" data-day="' + s + '" aria-label="Add practice to ' + esc(DAYS[parse(s).getDay()]) + '">+</button></h4>';
    var rows = blocks.map(function (b) {
      var c = BY[b.cat], open = ui.open === b.id + "@" + W.mon, right = b.state === "missed" ? "Missed" : "";
      return '<li class="pl-it ' + b.state + (open ? " open" : "") + '"><button type="button" class="pl-top" data-plan="open" data-id="' + esc(b.id) + '" data-mon="' + W.mon + '" aria-expanded="' + open + '">' +
        ring(b) + '<span class="ag-tx"><span class="ag-t">' + esc(c.name) + '</span><span class="ag-s">' + esc(note(b)) + "</span></span>" +
        (right ? '<span class="ag-r">' + right + "</span>" : "") + "</button>" + (open ? actions(W, b) : "") + "</li>";
    }).join("");
    var body = rows ? '<ul class="ag-list pl-list">' + rows + "</ul>" : (ui.adding === s ? "" : '<p class="ag-empty pl-empty">Rest day</p>');
    if (ui.adding === s) body += '<div class="pl-list ag-list pl-addwrap">' + addForm(s, W.mon) + "</div>";
    return head + body;
  }
  // The week's totals by kind, under the day.
  function weekHtml(s) {
    var W = weekOf(s), t = today(), mon = W.mon, want = 0, got = 0;
    W.cats.forEach(function (c) { want += c.target; got += Math.min(c.got, c.target || c.got); });
    var label = mon === monday(t) ? "This week" : mon === monday(add(t, -7)) ? "Last week" : mon === monday(add(t, 7)) ? "Next week" : short(mon) + " " + parse(mon).getDate() + " – " + parse(add(mon, 6)).getDate();
    var rows = W.cats.map(function (c) {
      // Every bar is the same length and fills toward the week's target for that kind.
      var f = c.target ? Math.min(1, c.got / c.target) : 1;
      return '<div class="pl-cat"><span class="n">' + esc(c.name) + '</span><span class="b"><i style="width:' + (100 * f).toFixed(1) + "%;background:" + c.color + '"></i></span>' +
        '<span class="t">' + (c.target ? frac(c.got, c.target) : dur(c.got)) + "</span></div>";
    }).join("");
    return '<section class="pl-week"><div class="pl-wh"><span class="lbl">' + esc(label) + '</span><span class="pl-tot">' + (want ? frac(got, want) : dur(got)) + "</span></div>" +
      '<div class="pl-cats">' + rows + "</div>" +
      '<div class="pl-foot"><button type="button" class="cal-pill" data-plan="edit" data-mon="' + mon + '">Edit plan</button>' +
      (W.changed ? '<button type="button" class="cal-pill" data-plan="reset" data-mon="' + mon + '">Reset week</button>' : "") + "</div></section>";
  }
  // The Home screen's week card: last week (or this week) kind by kind against the plan, and the
  // blocks missed, grouped by kind. Last week also shows how its total moved on the week before.
  // The body links to the Calendar's Schedule view on that week (#calendar=<Monday>).
  function totals(W) {
    var want = 0, got = 0;
    W.cats.forEach(function (c) { want += c.target; got += Math.min(c.got, c.target || c.got); });
    return { want: want, got: got };
  }
  function recapHtml(which) {
    var t = today(), last = which !== "this", mon = last ? monday(add(t, -7)) : monday(t);
    begin();
    var W = weekOf(mon);
    if (!W.cats.length) return "";
    var T = totals(W), delta = "";
    if (last) {
      var d = T.got - totals(weekOf(add(mon, -7))).got;
      if (Math.abs(d) >= 360) delta = '<span class="wk-d ' + (d > 0 ? "up" : "down") + '">' + (d > 0 ? "▲" : "▼") + dur(Math.abs(d)) + "</span>";
    }
    var seg = '<div class="wk-seg" role="group" aria-label="Week">' + [["last", "Last week"], ["this", "This week"]].map(function (o) {
      return '<button type="button" data-week-pick="' + o[0] + '" aria-pressed="' + ((o[0] === "last") === last) + '">' + o[1] + "</button>";
    }).join("") + "</div>";
    var rows = W.cats.map(function (c) {
      var f = c.target ? Math.min(1, c.got / c.target) : 1;
      return '<div class="pl-cat"><span class="n">' + esc(c.name) + '</span><span class="b"><i style="width:' + (100 * f).toFixed(1) + "%;background:" + c.color + '"></i></span>' +
        '<span class="t">' + (c.target ? frac(c.got, c.target) : dur(c.got)) + "</span></div>";
    }).join("");
    var gone = {}, any = false;
    W.list.forEach(function (b) { if (b.state === "missed") { (gone[b.cat] || (gone[b.cat] = [])).push(short(b.day)); any = true; } });
    var miss = any ? '<div class="wk-miss"><span class="lbl">Missed</span>' + CATS.filter(function (c) { return gone[c.id]; }).map(function (c) {
      return '<span class="m"><i style="--c:' + c.color + '"></i>' + esc(c.name) + " <em>" + esc(gone[c.id].filter(function (x, i, a) { return a.indexOf(x) === i; }).join(" ")) + "</em></span>";
    }).join("") + "</div>" : (last && W.list.length ? '<div class="wk-miss none">Nothing missed</div>' : "");
    return '<section class="wk">' +
      '<div class="wk-h">' + seg + '<button type="button" class="wk-fold" data-week-fold aria-expanded="true"><span class="wk-tot">' + delta + "<b>" + (T.want ? frac(T.got, T.want) : dur(T.got)) + '</b></span><svg class="wk-chev" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div>' +
      '<a class="wk-open" href="#calendar=' + mon + '" data-week-open="' + mon + '" aria-label="Open ' + (last ? "last" : "this") + ' week in the Calendar">' +
        '<div class="pl-cats">' + rows + "</div>" + miss + "</a></section>";
  }
  // For the month grid: "done" when every block of the day is done, "part" when some are, "" otherwise.
  function dayState(s) {
    if (s > today()) return "";
    var b = (weekOf(s).days[s] || []);
    if (!b.length) return "";
    var n = b.filter(function (x) { return x.full; }).length;
    return n === b.length ? "done" : "";
  }

  /* ---------- Edit plan: one week (Monday to Sunday), or the default week ---------- */
  var sheet = null, sheetMode = "week", sheetMon = null;
  var CLOSE = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>';
  function md(s) { return parse(s).toLocaleDateString([], { month: "short", day: "numeric" }); }
  function range(mon) {
    var a = parse(mon), b = parse(add(mon, 6));
    return md(mon) + " – " + (a.getMonth() === b.getMonth() ? b.getDate() : md(add(mon, 6)));
  }
  function sumHtml(tot, all) {
    return '<div class="pl-sum">' + CATS.filter(function (c) { return tot[c.id]; }).map(function (c) {
      return '<span class="pl-sumc" style="--c:' + c.color + '"><i></i>' + c.name + " <b>" + mins(tot[c.id]) + "</b></span>";
    }).join("") + '<span class="pl-sumc all">Week <b>' + mins(all) + "</b></span></div>";
  }
  function edRow(b, attrs) {
    return '<div class="pl-ed-b"><i style="background:' + BY[b.cat].color + '"></i>' +
      '<select data-ped="' + attrs.k + 'cat" ' + attrs.a + ' aria-label="Kind">' + CATS.map(function (c) { return '<option value="' + c.id + '"' + (c.id === b.cat ? " selected" : "") + ">" + c.name + "</option>"; }).join("") + "</select>" +
      '<div class="pl-step"><button type="button" data-ped="' + attrs.k + 'less" ' + attrs.a + ' aria-label="Shorter">−</button><span>' + mins(b.min) + '</span><button type="button" data-ped="' + attrs.k + 'more" ' + attrs.a + ' aria-label="Longer">+</button></div>' +
      '<button type="button" class="pl-del" data-ped="' + attrs.k + 'del" ' + attrs.a + ' aria-label="' + (attrs.k ? "Take off this week" : "Remove") + '">' + CLOSE + "</button></div>";
  }
  function weekSheetHtml() {
    var p = read(), mon = sheetMon, L = layout(p, mon, true), t = today(), tot = {}, all = 0;
    L.list.forEach(function (b) { if (b.skipped) return; tot[b.cat] = (tot[b.cat] || 0) + b.min; all += b.min; });
    var label = mon === monday(t) ? "This week" : mon === monday(add(t, -7)) ? "Last week" : mon === monday(add(t, 7)) ? "Next week" : "";
    var nav = '<div class="pl-wnav"><button type="button" data-ped="wprev" aria-label="Week before"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5"/></svg></button>' +
      '<span class="w"><b>' + (label || range(mon)) + "</b>" + (label ? "<span>" + range(mon) + "</span>" : "") + "</span>" +
      '<button type="button" data-ped="wnext" aria-label="Week after"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5"/></svg></button></div>';
    var days = Object.keys(L.days).map(function (s) {
      var list = L.days[s], day = 0;
      list.forEach(function (b) { if (!b.skipped) day += b.min; });
      return '<section class="pl-ed-day' + (s === t ? " now" : s < t ? " past" : "") + '"><div class="pl-ed-h"><b>' + DAYS[parse(s).getDay()] + "<small>" + (s === t ? "Today" : md(s)) + "</small></b><span>" + (day ? mins(day) : "Rest") + "</span></div>" +
        list.map(function (b) {
          var a = 'data-id="' + esc(b.id) + '"';
          if (b.skipped) return '<div class="pl-ed-b off"><i style="background:' + BY[b.cat].color + '"></i><span class="nm">' + esc(BY[b.cat].name) + '</span><span class="ln">' + mins(b.min) + "</span>" +
            '<button type="button" class="pl-back" data-ped="wback" ' + a + ">Add back</button></div>";
          return edRow(b, { k: "w", a: a });
        }).join("") +
        '<button type="button" class="pl-ed-add" data-ped="wadd" data-day="' + s + '">+ Add</button></section>';
    }).join("");
    return nav + sumHtml(tot, all) + days +
      (weekChanged(L.w) ? '<button type="button" class="sheet-plain" data-ped="wreset">Reset to the default week</button>' : "");
  }
  function sheetHtml() {
    var head = '<div class="set-head"><h2 id="plan-title">Plan</h2><button class="set-x" type="button" data-ped="close" aria-label="Close"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/></svg></button></div>' +
      '<div class="pl-seg pl-mode" role="group" aria-label="Edit">' +
      '<button type="button" data-ped="mode" data-mode="week" aria-pressed="' + (sheetMode === "week") + '">Week</button>' +
      '<button type="button" data-ped="mode" data-mode="default" aria-pressed="' + (sheetMode === "default") + '">Default</button></div>';
    return head + (sheetMode === "week" ? weekSheetHtml() : defaultSheetHtml());
  }
  function defaultSheetHtml() {
    var p = read(), tot = {}, all = 0;
    ORDER.forEach(function (d) { p.days[d].forEach(function (b) { tot[b.cat] = (tot[b.cat] || 0) + b.min; all += b.min; }); });
    var days = ORDER.map(function (d) {
      var list = p.days[d], day = 0;
      list.forEach(function (b) { day += b.min; });
      return '<section class="pl-ed-day"><div class="pl-ed-h"><b>' + DAYS[d] + "</b><span>" + (day ? mins(day) : "Rest") + "</span></div>" +
        list.map(function (b, i) { return edRow(b, { k: "", a: 'data-dow="' + d + '" data-i="' + i + '"' }); }).join("") +
        '<button type="button" class="pl-ed-add" data-ped="add" data-dow="' + d + '">+ Add</button></section>';
    }).join("");
    return sumHtml(tot, all) + days +
      '<button type="button" class="sheet-plain" data-ped="defaults">Start over from the suggested week</button>';
  }
  function drawSheet() { if (sheet) { var y = sheet.scrollTop; sheet.innerHTML = sheetHtml(); sheet.scrollTop = y; } }
  function openSheet(s) {
    sheetMode = "week";
    sheetMon = monday(/^\d{4}-\d\d-\d\d$/.test(s || "") ? s : today());
    if (!sheet) {
      sheet = document.createElement("dialog");
      sheet.id = "plan-sheet"; sheet.setAttribute("aria-labelledby", "plan-title");
      document.body.appendChild(sheet);
      sheet.addEventListener("click", onSheet);
      sheet.addEventListener("change", onSheet);
      sheet.addEventListener("click", function (e) { if (e.target === sheet && sheet.close) sheet.close(); });
    }
    sheet.dataset.confirm = "";
    sheet.innerHTML = sheetHtml();
    if (sheet.showModal) sheet.showModal(); else sheet.setAttribute("open", "");
    sheet.scrollTop = 0;
  }
  // Buttons that ask to be tapped twice.
  function sure(b, k, text) {
    if (sheet.dataset.confirm === k) { sheet.dataset.confirm = ""; return true; }
    sheet.dataset.confirm = k; b.textContent = text; b.classList.add("warn");
    return false;
  }
  function onSheet(e) {
    var b = e.target.closest("[data-ped]");
    if (!b || !sheet.contains(b)) return;
    var k = b.dataset.ped, d = +b.dataset.dow, i = +b.dataset.i, sel = k === "cat" || k === "wcat";
    if (e.type === "change" && !sel) return;
    if (e.type === "click" && sel) return;
    if (k !== "defaults" && k !== "wreset") sheet.dataset.confirm = "";
    if (k === "close") { if (sheet.close) sheet.close(); else sheet.removeAttribute("open"); return; }
    if (k === "mode") { sheetMode = b.dataset.mode === "default" ? "default" : "week"; drawSheet(); sheet.scrollTop = 0; return; }
    if (k === "wprev" || k === "wnext") { sheetMon = add(sheetMon, k === "wprev" ? -7 : 7); drawSheet(); return; }
    if (k === "defaults") {
      if (!sure(b, k, "Tap again to replace your week")) return;
      write(function (p) { p.days = defaults().days; });
      drawSheet(); return;
    }
    if (k === "wreset") {
      if (!sure(b, k, "Tap again to reset this week")) return;
      write(function (p) { resetWeek(p, sheetMon); });
      drawSheet(); return;
    }
    if (k.charAt(0) === "w") { write(function (p) { editWeek(p, sheetMon, k, b); }); drawSheet(); return; }
    write(function (p) {
      var list = p.days[d] || (p.days[d] = []), x = list[i];
      if (k === "add") { var last = list[list.length - 1]; list.push({ id: uid(), cat: last ? last.cat : "guitar", min: 60 }); }
      else if (!x) return;
      else if (k === "cat") x.cat = BY[b.value] ? b.value : x.cat;
      else if (k === "less") x.min = Math.max(15, x.min - 15);
      else if (k === "more") x.min = Math.min(240, x.min + 15);
      else if (k === "del") list.splice(i, 1);
    });
    drawSheet();
  }
  // A change to one week only: the default week stays as it is.
  function editWeek(p, mon, k, b) {
    var w = wk(p, mon), id = b.dataset.id;
    if (k === "wadd") {
      var here = layout(p, mon).days[b.dataset.day] || [], last = here[here.length - 1];
      (w.added || (w.added = [])).push({ id: "a" + uid(), cat: last ? last.cat : "guitar", min: 60, day: b.dataset.day });
      return;
    }
    if (k === "wback") { if (w.skip) delete w.skip[id]; return; }
    var a = (w.added || []).filter(function (x) { return x.id === id; })[0];
    if (k === "wdel") {
      if (a) { w.added = w.added.filter(function (x) { return x.id !== id; }); return; }
      w.skip = w.skip || {}; w.skip[id] = 1;
      if (w.moved) delete w.moved[id];
      return;
    }
    var base = null;
    for (var dw = 0; dw < 7 && !base; dw++) base = (p.days[dw] || []).filter(function (x) { return x.id === id; })[0] || null;
    var cur = a || (w.edit && w.edit[id]) || base;
    if (!cur) return;
    var nx = { cat: cur.cat, min: cur.min };
    if (k === "wcat" && BY[b.value]) nx.cat = b.value;
    else if (k === "wless") nx.min = Math.max(15, nx.min - 15);
    else if (k === "wmore") nx.min = Math.min(240, nx.min + 15);
    if (a) { a.cat = nx.cat; a.min = nx.min; return; }
    if (!base) return;
    w.edit = w.edit || {};
    if (nx.cat === base.cat && nx.min === base.min) delete w.edit[id]; else w.edit[id] = nx;
  }
  // Back to the default week; blocks ticked by hand stay ticked.
  function resetWeek(p, mon) {
    var w = p.weeks[mon];
    if (!w) return;
    ["moved", "skip", "added", "edit"].forEach(function (f) { delete w[f]; });
  }

  /* ---------- Working on (calendar/focus.js finds what would help) ---------- */
  function focusOf(cat) { var p = cache ? cache.p : read(); return (p.focus && p.focus[cat]) || ""; }
  // Saved as it is typed, without telling the Calendar (a redraw would take the keyboard away).
  function setFocus(cat, text) {
    var p = read();
    text = String(text || "").slice(0, 160);
    if (text.trim()) p.focus[cat] = text; else delete p.focus[cat];
    p.at = Date.now();
    lsSet(KEY, JSON.stringify(clean(p)));
    if (cache) cache.p = clean(p);
    push();
  }
  var asking = {}, askErr = {};
  function sugHtml(cat, text) {
    var F = self.MusicFocus;
    if (!F || !String(text || "").trim()) return "";
    if (!F.loaded()) {
      F.ready().then(refreshSug, refreshSug);
      return '<p class="pl-sg-note">Looking through School…</p>';
    }
    var ai = F.cached(text, cat), list = ai || F.search(text, cat), rows = list.map(function (x) {
      return '<li><a class="pl-sg" href="' + esc(x.go) + '"><span class="k">' + esc(x.k) + '</span><span class="t">' + esc(x.t) + "</span>" +
        ((x.why || x.s) ? '<span class="s">' + esc(x.why || x.s) + "</span>" : "") + "</a></li>";
    }).join("");
    var out = rows ? '<ul class="pl-sgs">' + rows + "</ul>" : '<p class="pl-sg-note">Nothing in School or Library matches yet.</p>';
    if (ai) out += '<p class="pl-sg-note">Picked by Claude</p>';
    else if (asking[cat]) out += '<p class="pl-sg-note">Asking Claude…</p>';
    else if (F.canAsk()) out += '<button type="button" class="pl-ask" data-plan="ask" data-cat="' + cat + '">Ask Claude</button>';
    if (askErr[cat]) out += '<p class="pl-sg-note err">' + esc(askErr[cat]) + "</p>";
    return out;
  }
  function refreshSug() {
    if (!root) return;
    Array.prototype.forEach.call(root.querySelectorAll(".pl-sug[data-sug]"), function (box) {
      var cat = box.dataset.sug, inp = root.querySelector('.pl-in[data-focus="' + cat + '"]');
      box.innerHTML = sugHtml(cat, inp ? inp.value : focusOf(cat));
    });
  }
  var root = null, redraw = null, typing = false, missed = false, dirty = false, sugT = 0;
  function mount(el, draw) {
    root = el; redraw = draw;
    el.addEventListener("input", function (e) {
      var inp = e.target.closest && e.target.closest(".pl-in[data-focus]");
      if (!inp) return;
      setFocus(inp.dataset.focus, inp.value);
      dirty = true; askErr[inp.dataset.focus] = "";
      clearTimeout(sugT);
      sugT = setTimeout(refreshSug, 120);
    });
    el.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && e.target.classList && e.target.classList.contains("pl-in")) { e.preventDefault(); e.target.blur(); }
    });
    el.addEventListener("focusin", function (e) { if (e.target.classList && e.target.classList.contains("pl-in")) typing = true; });
    el.addEventListener("focusout", function (e) {
      if (!e.target.classList || !e.target.classList.contains("pl-in")) return;
      typing = false;
      // Wait a moment: a tap on a suggestion lands before the list is drawn again.
      setTimeout(function () { if (!typing && (missed || dirty) && redraw) { missed = dirty = false; redraw(); } }, 400);
    });
  }
  // Asked by the Calendar before it draws: not while the line is being typed in.
  function busy() { if (typing) missed = true; return typing; }
  function askClaude(cat) {
    var F = self.MusicFocus, inp = root && root.querySelector('.pl-in[data-focus="' + cat + '"]'), text = inp ? inp.value : focusOf(cat);
    if (!F || !text.trim() || asking[cat]) return;
    asking[cat] = true; askErr[cat] = "";
    refreshSug();
    F.ask(text, cat).then(function () { asking[cat] = false; refreshSug(); }, function (e) {
      asking[cat] = false; askErr[cat] = (e && e.message) || "Couldn't ask Claude."; refreshSug();
    });
  }

  /* ---------- taps in the Calendar ---------- */
  function click(b) {
    var k = b.dataset.plan, id = b.dataset.id, mon = b.dataset.mon;
    switch (k) {
      case "open": var o = id + "@" + mon; ui.open = ui.open === o ? null : o; ui.adding = null; break;
      case "tick": write(function (p) { var w = wk(p, mon); w.done = w.done || {}; if (w.done[id]) delete w.done[id]; else w.done[id] = 1; }); break;
      case "skip": write(function (p) { var w = wk(p, mon); w.skip = w.skip || {}; w.skip[id] = 1; if (w.moved) delete w.moved[id]; }); ui.open = null; break;
      case "remove": write(function (p) { var w = wk(p, mon); w.added = (w.added || []).filter(function (x) { return x.id !== id; }); }); ui.open = null; break;
      case "move":
        write(function (p) {
          var w = wk(p, mon), a = (w.added || []).filter(function (x) { return x.id === id; })[0];
          if (a) { a.day = b.dataset.day; return; }
          var home = null;
          for (var i = 0; i < 7 && !home; i++) { var d = add(mon, i); if ((p.days[parse(d).getDay()] || []).some(function (x) { return x.id === id; })) home = d; }
          w.moved = w.moved || {};
          if (home === b.dataset.day) delete w.moved[id]; else w.moved[id] = b.dataset.day;
        });
        ui.open = null; break;
      case "add": ui.adding = ui.adding === b.dataset.day ? null : b.dataset.day; ui.open = null; break;
      case "add-cat": ui.addCat = b.dataset.cat; break;
      case "add-min": ui.addMin = +b.dataset.min; break;
      case "add-x": ui.adding = null; break;
      case "add-go":
        write(function (p) { var w = wk(p, b.dataset.mon); (w.added || (w.added = [])).push({ id: "a" + uid(), cat: ui.addCat, min: ui.addMin, day: b.dataset.day }); });
        ui.adding = null; break;
      case "reset":
        if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "Tap again to reset"; return false; }
        write(function (p) { resetWeek(p, mon); }); ui.open = null; break;
      case "edit": openSheet(mon); return false;
      case "ask": askClaude(b.dataset.cat); return false;
    }
    return true;
  }

  // For the assistant: the week and the day, in a line or two.
  function context(s) {
    var W = weekOf(s || today()), day = W.days[s || today()] || [];
    var wkTxt = W.cats.map(function (c) { return c.name + " " + dur(c.got) + "/" + dur(c.target); }).join(", ");
    var dayTxt = day.map(function (b) { return BY[b.cat].name + " " + mins(b.min) + " (" + (b.full ? "done" : b.state === "missed" ? "missed" : dur(b.secs) + " so far") + ")"; }).join(", ");
    var p = cache ? cache.p : read(), foc = CATS.filter(function (c) { return p.focus[c.id]; }).map(function (c) { return c.name + ": " + p.focus[c.id]; }).join("; ");
    return "Practice plan this week (done/planned): " + (wkTxt || "nothing planned") + "." + (dayTxt ? " That day: " + dayTxt + "." : "") + (foc ? " Working on — " + foc + "." : "");
  }

  window.addEventListener("storage", function (e) { if (e.key === KEY) { cache = null; emit(); } });
  self.MusicPlan = {
    CATS: CATS,
    read: read, clean: clean,
    week: function (s, p) { return week(monday(s), p); },       // p: a plan to use instead of this device's
    begin: begin, dayHtml: dayHtml, weekHtml: weekHtml, dayState: dayState, recapHtml: recapHtml,
    click: click, context: context, pull: pull, edit: openSheet, mount: mount, busy: busy,
    onChange: function (f) { listeners.push(f); }
  };
})();
