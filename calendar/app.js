/* Calendar: the home screen's second tab (index.html loads this file and calls MusicCalendar.mount).

   Two sides, Schedule | Activity.

   Schedule is a calendar like any other (calendar/views.js draws it): List, Day, 3 days, Week or Month,
   picked from the menu beside the switch and remembered. On it, together:
     - School: lessons, homework, tests, first quizzes and course starts, coloured by subject;
     - Practice: the week's blocks (calendar/plan.js, MusicPlan), paler, ticked off by the Practice Log;
     - your own events and readings (calendar/events.js, MusicEvents).
   Tap one for its sheet: open it, tick it, give it a time, move it. Or drag it (hold first on a phone)
   to another day, or to an hour. + or a tap on an empty hour adds something. What School calls overdue
   is one line at the top, with Start over from today beside it. Every change has an Undo.

   Activity is the Practice Log: what was practiced, by day, week, month, all time or a range.

   School's dates are School's
     School works out its own schedule (school-src/.../app.js), so this tab asks it rather than doing it
     a second time. It opens school/index.html out of sight with ?bridge=1 and
       - reads the Overview that copy draws: one row per day `.tl > .tl-d[data-date]` with its chips,
         the Overdue band `.tl > .tl-late`, Completed `.tl-done .tl-drow`, and the term from the month
         grids `.cal .cmo` (in-term days marked `.in`);
       - changes dates through that copy's `SchoolDates` (move, startOver, restore), which saves School's
         progress as School does. A change waits for `settled()`: that copy has the account's latest first.
     The last read is kept under calendar:school, so the tab opens at once. School is read again when its
     progress changed, on a new day, or after a few hours. Once opened, the copy stays until the tab is left.

   Times are written short: minutes under an hour, then hours to one decimal (45m, 1.5h).

   Saved on this device: calendar:prefs {mode, view, scope}, calendar:school (the last read of School).
   The practice itself is shared/log.js's (log:v1). */
(function () {
  "use strict";
  var PREFS = "calendar:prefs", SNAP = "calendar:school", V = 2;
  var STALE = 3 * 3600e3;            // read School again after this long even if nothing changed here
  var LOAD_LIMIT = 30000;            // give up on School's frame after this long
  var LOG_SYNC = 5 * 60e3;           // fetch other devices' practice at most this often
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var KIND = { lesson: "Lesson", homework: "Homework", quiz: "Quiz", test: "Test", start: "Starts", retake: "Retake", teacher: "Lesson", done: "Completed", other: "" };

  /* ---------- small helpers ---------- */
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function lsJson(k) { try { return JSON.parse(lsGet(k) || "null"); } catch (e) { return null; } }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function txt(n) { return n ? n.textContent.replace(/\s+/g, " ").trim() : ""; }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  // Dates are local calendar days, written YYYY-MM-DD, the same as School writes them.
  function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function parse(s) { var p = String(s).split("-").map(Number); return new Date(p[0], (p[1] || 1) - 1, p[2] || 1); }
  function add(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return iso(d); }
  function diff(a, b) { var x = parse(a), y = parse(b); return Math.round((Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()) - Date.UTC(y.getFullYear(), y.getMonth(), y.getDate())) / 864e5); }
  // agenda/ sets MUSIC_DAY to read a day in the musician's time zone rather than the browser's.
  function today() { return self.MUSIC_DAY || iso(new Date()); }
  function monthOf(s) { var d = parse(s); return new Date(d.getFullYear(), d.getMonth(), 1); }
  // Short, so nothing looks busy: 45m under an hour, then hours to one decimal (1.3h, 2h).
  function dur(secs) {
    secs = Math.round(secs || 0);
    if (secs < 60) return secs ? "<1m" : "0m";
    var m = Math.round(secs / 60);
    return m < 60 ? m + "m" : +(m / 60).toFixed(1) + "h";
  }
  function clock(t) { return new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); }
  function longDay(s) { return parse(s).toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" }); }
  function shortDay(s) { return parse(s).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" }); }

  var APPS = {};
  ((self.MUSIC && self.MUSIC.apps) || []).forEach(function (a) { APPS[a.id] = a; });
  function appName(id) { return (APPS[id] && APPS[id].name) || (id ? id.charAt(0).toUpperCase() + id.slice(1) : "Other"); }
  var APP_I = {};
  ((self.MUSIC && self.MUSIC.apps) || []).forEach(function (a, i) { APP_I[a.id] = i; });
  // Each tool keeps its own colour, the one on its Home icon (apps.js), so every tool is unique.
  function appColor(id) { return (APPS[id] && APPS[id].color) || "#8A90A0"; }

  /* ---------- state ---------- */
  var VIEWS = [["list", "List"], ["day", "Day"], ["3day", "3 days"], ["week", "Week"], ["month", "Month"]], VIEW = {};
  VIEWS.forEach(function (v) { VIEW[v[0]] = v[1]; });
  var SPAN = { day: 1, "3day": 3, week: 7 };
  var S = {
    root: null, shown: false,
    month: monthOf(today()), sel: today(),
    mode: "schedule", scope: "week", range: null, picking: null,   // Activity: what to add up
    view: innerWidth < 700 ? "list" : "week", ahead: 28, allOpen: false, scroll: null,         // Schedule: which view, how far the list goes
    open: {}, confirm: null, days: 10,                              // Activity: sessions opened, delete asked, days listed
    snap: null, loading: false, failed: false,
    logSyncAt: 0, openedDay: today()
  };
  (function () {
    var p = lsJson(PREFS) || {};
    S.mode = p.mode === "activity" ? "activity" : "schedule";
    if (VIEW[p.view]) S.view = p.view;
    else if (p.mode === "timeline") S.view = "list";             // the Timeline tab became the List view
    if (/^(day|week|month|all)$/.test(p.scope)) S.scope = p.scope;
  })();
  (function () { var s = lsJson(SNAP); if (s && s.v === V) S.snap = s; })();

  /* ---------- School ---------- */
  // A cheap fingerprint of School's saved progress: when it changes, School's schedule may have too.
  function progressSig() {
    var t = lsGet("school:progress") || "", h = 5381;
    for (var i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0;
    return t.length + ":" + (h >>> 0).toString(36);
  }
  function stale(s) {
    return !s || s.v !== V || s.day !== today() || s.sig !== progressSig() || Date.now() - (s.at || 0) > STALE;
  }

  // One chip from School's Schedule, as plain data.
  function chip(b) {
    var d = b.dataset, cl = b.classList, k = txt(b.querySelector(".tl-k")), tip = b.getAttribute("title") || "";
    var kind = cl.contains("tl-xl") ? "teacher"
      : cl.contains("tl-l") ? "lesson"
      : d.courseStart ? "start"
      : d.drillMiss ? "retake"
      : d.hwOpen != null || /homework/i.test(k) ? "homework"
      : d.drillQuiz != null || /quiz/i.test(k) ? "quiz"
      : /test/i.test(k) ? "test" : "other";
    var name = txt(b.querySelector(".tl-n")) || txt(b.querySelector(".tl-t")) || k;
    var sub = txt(b.querySelector(".tl-s"));
    var parts = tip.split(" · ");
    var cls = d.classShort || (kind === "lesson" ? k : kind === "teacher" || parts.length < 2 ? "" : parts[parts.length - 1]);
    var route = d.hwOpen ? "homework:" + d.hwOpen
      : d.courseLesson ? "course:" + d.courseLesson.split(":")[0]
      : d.course ? "course:" + d.course
      : (d.drillQuiz != null || d.drillMiss) ? "drill"
      : d.nav || "overview";
    var it = { kind: kind, name: name, dom: d.domain || "" , route: route };
    // What School calls it (SchoolDates.move): none for a teacher's own lesson, which the teacher sets.
    var key = kind === "homework" && d.hwOpen ? (/^ext:/.test(d.hwOpen) ? d.hwOpen : "homework:" + d.hwOpen)
      : (kind === "lesson" || kind === "test") && d.courseLesson ? kind + ":" + d.courseLesson
      : kind === "start" ? "start:" + d.course
      : d.drillMiss ? "miss:" + d.drillMiss
      : d.drillQuiz ? "quiz:" + d.drillQuiz : "";
    if (key) it.key = key;
    if (kind === "start") it.name = d.courseShort || name.replace(/^Course \S+ · /, "");
    if (sub) it.sub = sub;
    if (cls) it.cls = cls;
    if (/↻/.test(k)) it.label = k.replace(/↻\s*/, "");
    var until = /open through (\d{4}-\d\d-\d\d)/.exec(tip);
    if (until) it.until = until[1];
    var st = cl.contains("late") ? "late" : cl.contains("done") ? "done" : cl.contains("pend") ? "pending" : "";
    if (st) it.state = st;
    return it;
  }
  // "Nov 20" from School's Completed list, which leaves the year off: the latest such day not after today.
  function pastDay(s, now) {
    var m = /([A-Za-z]{3})\s+(\d{1,2})/.exec(s || "");
    if (!m || MON.indexOf(m[1]) < 0) return "";
    var y = parse(now).getFullYear(), d = iso(new Date(y, MON.indexOf(m[1]), +m[2]));
    return d > now ? iso(new Date(y - 1, MON.indexOf(m[1]), +m[2])) : d;
  }
  // The term, from the month grids School draws: every in-term day of the months it shows.
  function readTerm(doc, now) {
    var days = [], year = parse(now).getFullYear();
    Array.prototype.forEach.call(doc.querySelectorAll(".cal .cmo"), function (mo) {
      var m = /([A-Za-z]+)\s*(\d{4})?/.exec(txt(mo.querySelector(".cmo-h")));
      var mi = m ? MONTHS.indexOf(m[1]) : -1;
      if (mi < 0) return;
      var y = m[2] ? +m[2] : year, n = 0;   // School names the year only when it isn't this one
      Array.prototype.forEach.call(mo.querySelectorAll(".cd:not(.out)"), function (c) {
        n++;
        if (c.classList.contains("in")) days.push(iso(new Date(y, mi, n)));
      });
    });
    if (!days.length) return null;
    days.sort();
    var start = days[0], end = days[days.length - 1];
    return { start: start, end: end, weeks: Math.max(1, Math.round((diff(end, start) + 1) / 7)) };
  }
  function readSchool(doc) {
    var now = today(), items = [], overdue = [], more = 0;
    Array.prototype.forEach.call(doc.querySelectorAll(".tl > .tl-d[data-date]"), function (row) {
      var date = row.getAttribute("data-date");
      Array.prototype.forEach.call(row.querySelectorAll("button.tl-lnh, button.tl-i"), function (b) {
        if (b.classList.contains("tl-more")) { more += +((/\+(\d+)/.exec(txt(b)) || [])[1] || 0); return; }
        var it = chip(b); it.date = date; items.push(it);
      });
    });
    Array.prototype.forEach.call(doc.querySelectorAll(".tl > .tl-late button.tl-i"), function (b) {
      if (b.classList.contains("tl-more")) { more += +((/\+(\d+)/.exec(txt(b)) || [])[1] || 0); return; }
      overdue.push(chip(b));
    });
    // Lessons already finished, on the day they were finished: School's Completed list.
    Array.prototype.forEach.call(doc.querySelectorAll(".tl-done .tl-drow"), function (row) {
      var date = pastDay(txt(row.querySelector(".tl-dh em")), now), les = row.querySelector("button.tl-l");
      if (!date) return;
      items.push({ kind: "done", date: date, name: txt(row.querySelector(".tl-dh b")), sub: txt(row.querySelector(".tl-dh span")) || undefined,
        dom: row.getAttribute("data-domain") || "", route: les && les.dataset.course ? "course:" + les.dataset.course : "overview", state: "done" });
    });
    return { term: readTerm(doc, now), items: items, overdue: overdue, more: more };
  }

  // School out of sight: opened when it has to be read or changed, kept while the tab is up.
  var sch = null;                                   // { frame, obs, poll, quiet, gone }
  function schoolDoc() {
    var doc = null; try { doc = sch && sch.frame.contentDocument; } catch (e) {}
    // The Overview is drawn once its Schedule section is there (it always is, empty or not).
    return doc && doc.getElementById("app") && doc.querySelector('#app .ovsec[data-sec="term"]') ? doc : null;
  }
  function take(doc) {
    var r;
    try { r = readSchool(doc); } catch (e) { return false; }
    var was = S.snap && JSON.stringify([S.snap.term, S.snap.items, S.snap.overdue]), now = JSON.stringify([r.term, r.items, r.overdue]);
    S.snap = { v: V, at: Date.now(), day: today(), sig: progressSig(), term: r.term, items: r.items, overdue: r.overdue, more: r.more };
    lsSet(SNAP, JSON.stringify(S.snap));
    S.loading = false; S.failed = false;
    if (was !== now) render();
    if (self.MusicWidget) MusicWidget.changed();
    return true;
  }
  function openSchool() {
    if (sch) { clearTimeout(sch.gone); return; }
    var frame = document.createElement("iframe"), started = Date.now(), seen = null;
    frame.setAttribute("aria-hidden", "true"); frame.tabIndex = -1; frame.title = "School schedule";
    frame.style.cssText = "position:absolute;width:0;height:0;border:0;visibility:hidden";
    sch = { frame: frame };
    // Read it when it is drawn, and again each time it redraws: signed in, School may bring in newer
    // progress (and reload itself) a moment after it first opens.
    sch.poll = setInterval(function () {
      var doc = schoolDoc();
      if (!doc) { if (S.loading && Date.now() - started > LOAD_LIMIT) { S.loading = false; S.failed = true; closeSchool(); render(); } return; }
      if (doc === seen) return;
      seen = doc;
      take(doc);
      if (sch.obs) sch.obs.disconnect();
      sch.obs = new MutationObserver(function () { clearTimeout(sch && sch.quiet); if (sch) sch.quiet = setTimeout(function () { var d = schoolDoc(); if (d) take(d); }, 250); });
      sch.obs.observe(doc.getElementById("app"), { childList: true, subtree: true });
    }, 200);
    frame.src = "school/index.html?bridge=1#overview";
    document.body.appendChild(frame);
  }
  function closeSchool() {
    if (!sch) return;
    clearInterval(sch.poll); clearTimeout(sch.quiet); clearTimeout(sch.gone);
    if (sch.obs) sch.obs.disconnect();
    sch.frame.remove(); sch = null;
  }
  function refresh(force) {
    if (!S.root) return;
    if (sch) { var d = schoolDoc(); if (d) { take(d); return; } }
    if (!force && !stale(S.snap)) return;
    S.loading = true; S.failed = false;
    if (!S.snap) render();
    openSchool();
  }
  /* School's SchoolDates, once that copy is up to date with the account. A copy that reloads itself on the
     way (it brought in newer progress) is waited for again. An installed copy can be a version behind
     for one opening; reloading it brings the new one. */
  function school() {
    openSchool();
    return new Promise(function (resolve, reject) {
      var began = Date.now(), asked = null, askedAt = 0, tries = 0, bare = 0;
      (function look() {
        if (!sch) return reject(new Error("Couldn’t reach School."));
        var api = null, doc = schoolDoc();
        if (doc) { try { api = sch.frame.contentWindow.SchoolDates || null; } catch (e) {} }
        if (api && api !== asked) {
          asked = api; askedAt = Date.now();
          api.settled().then(function () { if (asked === api) finish(api); }, function () { finish(api); });
        } else if (doc && !api) {
          if (!bare) bare = Date.now();
          else if (Date.now() - bare > 2500 && tries++ < 3) { bare = 0; sch.frame.contentWindow.location.reload(); }
        }
        if (asked && api === asked && Date.now() - askedAt > 10000) return finish(api);     // a slow connection
        if (Date.now() - began > LOAD_LIMIT) return reject(new Error("Couldn’t reach School. Try again."));
        if (began) setTimeout(look, 150);
      })();
      function finish(api) {
        if (!began) return;
        var live = null; try { live = sch && schoolDoc() && sch.frame.contentWindow.SchoolDates; } catch (e) {}
        if (live !== api) return;                    // reloaded meanwhile: look() is waiting for the new one
        began = 0; resolve(api);
      }
    });
  }

  /* ---------- Practice Log (Activity) ----------
     Everything shared/log.js recorded in every tool: sessions with time per tool and what was
     done. This used to be the Practice Log page; it is the Calendar's Activity view now. */
  var PRACTICE_DAY = 5 * 60;          // seconds in a day for it to count toward the streak
  var TIMELINE = { 0: "12 AM", 6: "6 AM", 12: "Noon", 18: "6 PM" };
  function sessTotal(s) { var n = 0; for (var k in s.apps || {}) n += s.apps[k] || 0; return n; }
  function sessShown(s) { return sessTotal(s) >= 60 || (s.events || []).length; }   // what's worth listing
  function logData() {
    var list = [], by = {};
    if (self.MusicLog && MusicLog.read) { try { list = (MusicLog.read().sessions || []).filter(sessShown); } catch (e) {} }
    list.sort(function (a, b) { return b.start - a.start; });
    list.forEach(function (s) {
      var k = iso(new Date(s.start)), d = by[k] || (by[k] = { secs: 0, apps: {}, sessions: [] });
      d.secs += sessTotal(s); d.sessions.push(s);
      for (var a in s.apps) d.apps[a] = (d.apps[a] || 0) + s.apps[a];
    });
    return { sessions: list, byDay: by, first: list.length ? iso(new Date(list[list.length - 1].start)) : null };
  }
  function secsOn(L, s) { return L.byDay[s] ? L.byDay[s].secs : 0; }
  function streak(L) {
    var t = today(), n = 0;
    if (secsOn(L, t) < PRACTICE_DAY) t = add(t, -1);   // today isn't over yet
    while (secsOn(L, t) >= PRACTICE_DAY) { n++; t = add(t, -1); }
    return n;
  }
  function heat(secs) { var m = secs / 60; return m <= 0 ? 0 : m < 15 ? 1 : m < 30 ? 2 : m < 60 ? 3 : 4; }
  function weekOf(s) { return add(s, -parse(s).getDay()); }   // the Sunday a day's week starts on
  function dayLabel(s) {
    var t = today();
    return s === t ? "Today" : s === add(t, -1) ? "Yesterday" : parse(s).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
  }
  function spanLabel(a, b) {
    var x = parse(a), y = parse(b), yr = new Date().getFullYear();
    var right = x.getMonth() === y.getMonth() && x.getFullYear() === y.getFullYear() ? String(y.getDate()) : MON[y.getMonth()] + " " + y.getDate();
    return MON[x.getMonth()] + " " + x.getDate() + (x.getFullYear() !== y.getFullYear() ? ", " + x.getFullYear() : "") + " – " + right +
      (y.getFullYear() !== yr || x.getFullYear() !== y.getFullYear() ? ", " + y.getFullYear() : "");
  }
  // The days the Activity view is adding up: from–to (null for all time) and what to call them.
  function span() {
    var s = S.sel;
    if (S.scope === "day") return { from: s, to: s, label: dayLabel(s) };
    if (S.scope === "week") { var w = weekOf(s); return { from: w, to: add(w, 6), label: w === weekOf(today()) ? "This week" : spanLabel(w, add(w, 6)) }; }
    if (S.scope === "month") {
      var y = S.month.getFullYear(), m = S.month.getMonth();
      return { from: iso(S.month), to: iso(new Date(y, m + 1, 0)), label: MONTHS[m] + (y !== new Date().getFullYear() ? " " + y : "") };
    }
    if (S.scope === "range" && S.range) return { from: S.range.from, to: S.range.to, label: S.range.from === S.range.to ? dayLabel(S.range.from) : spanLabel(S.range.from, S.range.to) };
    return { from: null, to: null, label: "All time" };
  }
  function inSpan(sp, s) { return (!sp.from || s >= sp.from) && (!sp.to || s <= sp.to); }
  function syncLog() {
    if ((S.mode !== "activity" && !self.MusicPlan) || !self.MusicLog || !MusicLog.sync || !MusicLog.read || Date.now() - S.logSyncAt < LOG_SYNC) return;
    S.logSyncAt = Date.now();
    MusicLog.sync().then(function () { if (S.shown) render(); }, function () {});
  }
  function tagColor(t) { return self.MusicTimer && MusicTimer.color ? MusicTimer.color(t) : "#707786"; }

  /* ---------- drawing: shared ---------- */
  function byDate(items) {
    var m = {};
    (items || []).forEach(function (it) { (m[it.date] || (m[it.date] = [])).push(it); });
    return m;
  }
  function termWeek(term, s) {
    if (!term || s < term.start || s > term.end) return 0;
    return Math.floor(diff(s, term.start) / 7) + 1;
  }
  var ICON = {
    prev: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m12 4.5-5.5 5.5 5.5 5.5"/></svg>',
    next: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m8 4.5 5.5 5.5L8 15.5"/></svg>',
    close: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/></svg>',
    plus: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4.5v11M4.5 10h11"/></svg>'
  };

  var MODES = [["schedule", "Schedule"], ["activity", "Activity"]];
  // The first day a view shows: the week's Sunday, the day itself, or three from it.
  function viewFrom() { return S.view === "week" ? weekOf(S.sel) : S.sel; }
  function title() {
    var t = today(), yr = parse(t).getFullYear();
    if (S.mode === "schedule" && SPAN[S.view]) {
      var a = viewFrom();
      if (S.view === "day") return parse(a).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
      var b = parse(add(a, SPAN[S.view] - 1)), x = parse(a);
      return MON[x.getMonth()] + " " + x.getDate() + " – " + (x.getMonth() === b.getMonth() ? "" : MON[b.getMonth()] + " ") + b.getDate();
    }
    var m = S.mode === "schedule" && S.view === "list" ? parse(S.sel) : S.month;
    return MONTHS[m.getMonth()] + (m.getFullYear() !== yr ? " <span>" + m.getFullYear() + "</span>" : "");
  }
  function head() {
    var t = today(), act = S.mode === "activity", what = act || S.view === "month" ? "month" : S.view === "day" ? "day" : S.view === "3day" ? "3 days" : "week";
    var here = act || S.view === "month" ? S.sel === t && S.month.getTime() === monthOf(t).getTime() : S.view === "list" || S.view === "day" || S.view === "3day" ? S.sel === t : weekOf(S.sel) === weekOf(t);
    return '<div class="cal-top"><h2 class="cal-m">' + title() + "</h2>" +
        (here ? "" : '<button class="cal-pill" type="button" data-go="today">Today</button>') +
        '<div class="cal-arrows"><button class="cal-arr" type="button" data-go="prev" aria-label="Previous ' + what + '">' + ICON.prev + "</button>" +
        '<button class="cal-arr" type="button" data-go="next" aria-label="Next ' + what + '">' + ICON.next + "</button></div></div>" +
      '<div class="cal-opts"><div class="cal-seg" role="group" aria-label="Show">' + MODES.map(function (x) {
        return '<button type="button" data-go="mode" data-mode="' + x[0] + '" aria-pressed="' + (S.mode === x[0]) + '">' + x[1] + "</button>";
      }).join("") + "</div>" +
      (act ? '<a class="cal-arr cal-add" href="timer/#add&amp;back=calendar" aria-label="Add time">' + ICON.plus + "</a>"
        : '<div class="cal-view"><button class="cal-pill" type="button" data-go="views" aria-haspopup="menu" aria-expanded="' + !!S.menu + '">' + VIEW[S.view] + '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5.500 8 4.500 4.500L14.500 8"/></svg></button>' +
          (S.menu ? '<div class="cal-menu" role="menu">' + VIEWS.map(function (v) {
            return '<button type="button" role="menuitemradio" aria-checked="' + (S.view === v[0]) + '" data-go="view" data-view="' + v[0] + '">' + v[1] + "</button>";
          }).join("") + "</div>" : "") + "</div>") +
      "</div>";
  }

  // Activity's month: each day shaded by how long was practiced, with its time; days outside the chosen
  // week or range fade back.
  function grid(L) {
    var t = today(), sp = span(), fade = (S.scope === "week" || S.scope === "range") && !S.picking;
    var first = iso(S.month), start = add(first, -S.month.getDay());
    var last = new Date(S.month.getFullYear(), S.month.getMonth() + 1, 0);
    var rows = Math.ceil((S.month.getDay() + last.getDate()) / 7);
    var out = '<div class="cal-grid is-act" role="grid" aria-label="' + MONTHS[S.month.getMonth()] + " " + S.month.getFullYear() + '">';
    out += '<div class="cal-row cal-dow" role="row">' +
      ["S", "M", "T", "W", "T", "F", "S"].map(function (d, i) { return '<span class="dh" role="columnheader" aria-label="' + ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][i] + '">' + d + "</span>"; }).join("") + "</div>";
    for (var r = 0; r < rows; r++) {
      out += '<div class="cal-row" role="row">';
      for (var i = 0; i < 7; i++) {
        var s = add(start, r * 7 + i), d = parse(s), cls = "cd" + (d.getMonth() !== S.month.getMonth() ? " out" : "") + (s === t ? " today" : ""), label = longDay(s);
        var picked = S.picking ? S.picking === "to" && S.range && s === S.range.from : S.scope === "day" && s === S.sel, secs = secsOn(L, s), h = heat(secs);
        if (picked) cls += " sel";
        if (h) cls += " h" + h;
        if (fade && !inSpan(sp, s)) cls += " dim";
        if (secs) label += ", " + dur(secs) + " practiced";
        out += '<button class="' + cls + '" type="button" role="gridcell" data-day="' + s + '" aria-label="' + esc(label) + '"' + (picked ? ' aria-selected="true"' : "") + (s === t ? ' aria-current="date"' : "") + ">" +
          '<span class="n">' + d.getDate() + '</span><span class="am">' + (secs ? dur(secs) : "") + "</span></button>";
      }
      out += "</div>";
    }
    return out + "</div>";
  }

  /* ---------- Schedule: everything on it, as events for calendar/views.js ---------- */
  var DOM = { theory: "var(--d-theory)", instrument: "var(--d-instrument)", production: "var(--d-production)", teacher: "var(--d-teacher)" };
  var ORDER = { lesson: 0, teacher: 0, test: 1, homework: 2, start: 3, quiz: 4, retake: 5, other: 6, done: 9 };
  var WAIT = {};                                     // School items moved here that School has not confirmed yet: key -> day
  function schoolEvent(it, i) {
    var kind = it.label || KIND[it.kind] || "", tm = it.key && self.MusicEvents ? MusicEvents.time(it.key) : null, day = WAIT[it.key] || it.date || "";
    var e = { id: "S|" + (it.key || it.kind + "|" + i + "|" + day), src: "school", key: it.key || "", kind: it.kind, day: day, title: it.name, meta: it.cls || kind, sub: it.sub || "",
      color: DOM[it.dom] || "var(--muted)", state: it.state === "pending" ? "" : it.state || "", href: "school/#" + encodeURIComponent(it.route || "overview") };
    if (it.kind === "homework" || it.kind === "test" || it.kind === "quiz") e.title = kind + ": " + it.name;
    if (it.kind === "start") e.title = "Starts: " + it.name;
    if (it.kind === "lesson") e.meta = [kind, it.cls].filter(Boolean).join(" · ");
    if (it.kind === "done") { e.meta = "Completed"; }
    if (tm && tm.at != null && it.kind !== "done") { e.at = tm.at; e.min = tm.min; }
    else if (it.until && it.until > day && day) e.until = it.until;
    return e;
  }
  function planEvent(b, mon) {
    var c = MusicPlan.CATS.filter(function (x) { return x.id === b.cat; })[0], f = MusicPlan.focus(b.cat);
    return { id: "P|" + mon + "|" + b.id, src: "plan", mon: mon, bid: b.id, cat: b.cat, day: b.day, at: b.at, min: b.min, title: c.name + (b.at == null ? " " + dur(b.min * 60) : ""),
      meta: b.full ? "Done" : b.secs >= 60 ? dur(b.secs) + " done" : "", sub: f, color: c.color, state: b.full ? "done" : b.state === "missed" ? "missed" : "", added: b.added };
  }
  function ownEvent(x) {
    var book = x.book && (self.MUSIC_BOOKS || []).filter(function (b) { return b.id === x.book; })[0];
    return { id: "E|" + x.id + "|" + x.day, src: "own", oid: x.id, kind: x.kind, rep: x.rep, day: x.day, at: x.at, min: x.min, title: x.title,
      meta: x.kind === "read" ? "Reading" : "", sub: book && book.title !== x.title ? book.title : "", color: x.kind === "read" ? "var(--cal-read)" : "var(--cal-own)", state: x.done ? "done" : "",
      href: x.kind === "read" ? "library/books.html" + (x.book ? "#/" + encodeURIComponent(x.book) : "") : "" };
  }
  var BYID = {};
  function gather(from, to) {
    var ctx = { today: today(), sel: S.sel, evs: {}, spans: [], narrow: innerWidth < 700, allOpen: S.allOpen, weekNo: function (d) { return termWeek(S.snap && S.snap.term, d); } }, now = new Date();
    ctx.now = now.getHours() * 60 + now.getMinutes();
    BYID = {};
    function put(e) { BYID[e.id] = e; if (e.until) { if (e.until >= from && e.day <= to) ctx.spans.push(e); } else if (e.day >= from && e.day <= to) (ctx.evs[e.day] || (ctx.evs[e.day] = [])).push(e); }
    // What to see first when a day is full: your own, then School's work, then practice, then quizzes.
    var sc = ((S.snap && S.snap.items) || []).map(schoolEvent).sort(function (a, b) { return (ORDER[a.kind] || 0) - (ORDER[b.kind] || 0); });
    var small = function (e) { return e.kind === "quiz" || e.kind === "retake" || e.kind === "done"; };
    if (self.MusicEvents) for (var d = from; d <= to; d = add(d, 1)) MusicEvents.on(d).map(ownEvent).forEach(put);
    sc.filter(function (e) { return !small(e); }).forEach(put);
    if (self.MusicPlan) for (d = from; d <= to; d = add(d, 1)) {
      var mon = MusicPlan.monday(d), W = weeks[mon] || (weeks[mon] = MusicPlan.week(d));
      (W.days[d] || []).forEach(function (b) {
        // Practice missed in weeks gone by is Activity's business; here it would only bury what is ahead.
        if (b.state !== "missed" || mon >= MusicPlan.monday(ctx.today)) put(planEvent(b, mon));
      });
    }
    sc.filter(small).forEach(put);
    ctx.spans.sort(function (a, b) { return a.day < b.day ? -1 : a.day > b.day ? 1 : 0; });
    return ctx;
  }
  var weeks = {};                                    // practice weeks worked out once per drawing
  function overdue() { return ((S.snap && S.snap.overdue) || []).filter(function (it) { return !WAIT[it.key]; }); }
  function scheduleView() {
    weeks = {};
    var V2 = self.MusicCalViews, over = overdue(), out = "", from, n = SPAN[S.view];
    if (over.length) out += '<div class="cal-over"><button type="button" class="n" data-go="over">' + over.length + ' overdue</button><button type="button" class="cal-pill" data-go="fresh">Start over from today</button></div>';
    if (S.view === "month") {
      from = add(iso(S.month), -S.month.getDay());
      out += V2.month(gather(from, add(from, 41)), iso(S.month));
    } else if (n) {
      from = viewFrom();
      var ctx = gather(from, add(from, n - 1));
      if (S.scroll == null) S.scroll = V2.scrollFor(ctx, from, n);
      out += V2.days(ctx, from, n);
    } else {
      var to = add(S.sel, S.ahead - 1);
      out += V2.list(gather(S.sel, to), S.sel, to) + '<button class="cal-pill act-more" type="button" data-go="further">Show more</button>' + completed();
    }
    if (!S.snap) out += '<p class="ag-empty">' + (S.failed ? 'Couldn’t read School. <button type="button" class="ag-retry" data-go="reload">Try again</button>' : "Reading School…") + "</p>";
    return out + (self.MusicPlan ? MusicPlan.weekHtml(S.view === "month" && S.sel.slice(0, 7) !== iso(S.month).slice(0, 7) ? iso(S.month) : S.sel) : "") +
      '<button type="button" class="cal-fab" data-go="new" aria-label="Add">' + ICON.plus + "</button>";
  }
  function row(e, note) {
    return '<li><button type="button" class="ag-it' + (e.state ? " " + e.state : "") + '" data-ev="' + esc(e.id) + '"><span class="ag-bar" style="background:' + e.color + '" aria-hidden="true"></span><span class="ag-tx">' +
      (e.meta ? '<span class="ag-k">' + esc(e.meta) + "</span>" : "") + '<span class="ag-t">' + esc(e.title) + "</span>" + (note || e.sub ? '<span class="ag-s">' + esc(note || e.sub) + "</span>" : "") + "</span></button></li>";
  }
  function completed() {
    var done = ((S.snap && S.snap.items) || []).filter(function (it) { return it.kind === "done"; }).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
    if (!done.length) return "";
    return '<details class="ag-over tlv-done"' + (S.doneOpen ? " open" : "") + '><summary class="ag-h">Completed<span>' + done.length + "</span></summary>" +
      '<ul class="ag-list">' + done.map(function (it, i) { var e = schoolEvent(it, "c" + i); BYID[e.id] = e; return row(e, [it.sub, shortDay(it.date)].filter(Boolean).join(" · ")); }).join("") + "</ul></details>";
  }

  /* ---------- drawing: Activity ---------- */
  var SCOPES = [["day", "Day"], ["week", "Week"], ["month", "Month"], ["all", "All"], ["range", "Range"]];
  function scopeBar() {
    if (S.picking) return '<div class="act-pick"><span>' + (S.picking === "from" ? "Tap the first day" : "Tap the last day") + "</span>" +
      '<button class="cal-pill" type="button" data-go="pick-cancel">Cancel</button></div>';
    return '<div class="act-scope" role="group" aria-label="Add up">' + SCOPES.map(function (x) {
      return '<button type="button" data-go="scope" data-scope="' + x[0] + '" aria-pressed="' + (S.scope === x[0]) + '">' + x[1] + "</button>";
    }).join("") + "</div>";
  }
  function stack(apps, secs) {
    return Object.keys(apps).sort(function (a, b) { return apps[b] - apps[a]; }).map(function (a) {
      return '<i style="height:' + (100 * apps[a] / secs).toFixed(1) + "%;background:" + esc(appColor(a)) + '"></i>';
    }).join("");
  }
  // Bars, one per day (or per week over a long range), stacked by tool; tapping one opens it.
  function bars(cols, max, labelOf) {
    max = Math.max(max, 30 * 60);
    return '<div class="act-bars' + (cols.length > 14 ? " thin" : "") + '" style="--n:' + cols.length + '">' + cols.map(function (c, i) {
      var h = c.secs ? Math.max(4, 100 * c.secs / max) : 3;
      return '<button class="bar' + (c.now ? " now" : "") + (c.on ? " on" : "") + '" type="button" data-' + c.kind + '="' + c.key + '" aria-label="' + esc(c.name + ", " + dur(c.secs)) + '">' +
        '<span class="col" style="height:' + h.toFixed(1) + '%">' + (c.secs ? stack(c.apps, c.secs) : "") + "</span>" +
        '<span class="d">' + esc(labelOf(c, i)) + "</span></button>";
    }).join("") + "</div>";
  }
  function dayCols(L, from, to) {
    var cols = [], t = today();
    for (var s = from; s <= to; s = add(s, 1)) {
      var d = L.byDay[s];
      cols.push({ kind: "day", key: s, name: longDay(s), secs: d ? d.secs : 0, apps: d ? d.apps : {}, now: s === t, on: S.scope === "day" && s === S.sel });
    }
    return cols;
  }
  function weekCols(L, from, to) {
    var cols = [], t = weekOf(today());
    for (var w = weekOf(from); w <= to; w = add(w, 7)) {
      var c = { kind: "week", key: w, name: "Week of " + shortDay(w), secs: 0, apps: {}, now: w === t };
      for (var i = 0; i < 7; i++) { var d = L.byDay[add(w, i)]; if (d) { c.secs += d.secs; for (var a in d.apps) c.apps[a] = (c.apps[a] || 0) + d.apps[a]; } }
      cols.push(c);
    }
    return cols;
  }
  // Practice over the last half year, a square per day (the shape GitHub uses), Sunday at the top.
  function heatmap(L) {
    var t = today(), lastWk = weekOf(t), weeks = 26;
    if (L.first) weeks = Math.min(52, Math.max(18, Math.floor(diff(lastWk, weekOf(L.first)) / 7) + 1));
    var from = add(lastWk, -7 * (weeks - 1)), cells = "";
    for (var s = from; s <= add(lastWk, 6); s = add(s, 1)) {
      if (s > t) { cells += '<i class="fut"></i>'; continue; }
      var secs = secsOn(L, s);
      cells += '<button type="button" class="l' + heat(secs) + (s === t ? " now" : "") + '" data-day="' + s + '" aria-label="' + esc(longDay(s) + ", " + dur(secs)) + '"></button>';
    }
    return '<div class="act-heat" style="--w:' + weeks + '">' + cells + "</div>";
  }
  // One day, midnight to midnight, with each session where it happened.
  function timeline(L, s) {
    var day = L.byDay[s], base = parse(s).getTime(), blocks = "";
    (day ? day.sessions : []).forEach(function (x) {
      var a = Math.max(0, (x.start - base) / 864e5), b = Math.min(1, (x.end - base) / 864e5), top = Object.keys(x.apps || {}).sort(function (p, q) { return x.apps[q] - x.apps[p]; })[0];
      blocks += '<i style="left:' + (100 * a).toFixed(2) + "%;width:" + Math.max(0.8, 100 * (b - a)).toFixed(2) + "%;background:" + esc(top ? appColor(top) : "var(--cal-act)") + '" title="' + esc(clock(x.start) + " – " + clock(x.end)) + '"></i>';
    });
    return '<div class="act-tl" aria-hidden="true"><div class="act-tl-track">' + blocks + '</div><div class="act-tl-ax">' +
      Object.keys(TIMELINE).map(function (h) { return '<span style="left:' + (100 * h / 24) + '%">' + TIMELINE[h] + "</span>"; }).join("") + "</div></div>";
  }
  function chart(L, sp) {
    if (S.scope === "day") return timeline(L, sp.from);
    if (S.scope === "all") return heatmap(L);
    var n = diff(sp.to, sp.from) + 1;
    if (n <= 62) {
      var cols = dayCols(L, sp.from, sp.to), max = 0;
      cols.forEach(function (c) { max = Math.max(max, c.secs); });
      return bars(cols, max, n <= 7
        ? function (c) { return parse(c.key).toLocaleDateString([], { weekday: "narrow" }); }
        : function (c, i) {
          // A date every week; the month's name too where it changes (a range across months).
          if (i % 7 || i > n - 3) return "";
          var d = parse(c.key), prev = i ? parse(cols[i - 7].key) : null;
          return (S.scope === "range" && (!prev || prev.getMonth() !== d.getMonth()) ? MON[d.getMonth()] + " " : "") + d.getDate();
        });
    }
    var w = weekCols(L, sp.from, sp.to), mx = 0;
    w.forEach(function (c) { mx = Math.max(mx, c.secs); });
    return bars(w, mx, function (c, i) { return i % 4 === 0 ? MON[parse(c.key).getMonth()] + " " + parse(c.key).getDate() : ""; });
  }
  function summary(L, sp) {
    var t = today(), total = 0, ndays = 0, sessions = 0;
    Object.keys(L.byDay).forEach(function (k) { if (inSpan(sp, k)) { total += L.byDay[k].secs; sessions += L.byDay[k].sessions.length; } });
    // Average over the days of the span that have happened (all time: since the first one logged).
    var from = sp.from || L.first, to = sp.to && sp.to < t ? sp.to : t;
    if (from && from <= to) ndays = diff(to, from) + 1;
    var st = streak(L), second = S.scope === "day"
      ? ["Sessions", String(sessions)]
      : ["Daily avg", ndays ? dur(total / ndays) : "–"];
    return '<section class="act-card"><div class="act-stats">' +
      '<div class="st big"><span class="lbl">' + esc(sp.label) + '</span><span class="num">' + dur(total) + "</span></div>" +
      '<div class="st-pair"><div class="st"><span class="lbl">' + second[0] + '</span><span class="num">' + second[1] + "</span></div>" +
      '<div class="st"><span class="lbl">Streak</span><span class="num">' + st + (st === 1 ? " day" : " days") + "</span></div></div>" +
      "</div>" + chart(L, sp) + "</section>";
  }
  function meter(title, rows) {
    if (!rows.length) return "";
    var max = 0;
    rows.forEach(function (r) { max = Math.max(max, r.secs); });
    return '<section class="act-card"><span class="lbl">' + title + '</span><div class="act-tools">' + rows.map(function (r) {
      return '<div class="tool"><span class="n">' + esc(r.name) + '</span><span class="b"><i style="width:' + (100 * r.secs / max).toFixed(1) + "%;background:" + esc(r.color) + '"></i></span><span class="t">' + dur(r.secs) + "</span></div>";
    }).join("") + "</div></section>";
  }
  function byTool(L, sp) {
    var by = {};
    Object.keys(L.byDay).forEach(function (k) { if (inSpan(sp, k)) { var a = L.byDay[k].apps; for (var id in a) by[id] = (by[id] || 0) + a[id]; } });
    return meter("By tool", Object.keys(by).filter(function (a) { return by[a] >= 30; }).sort(function (a, b) { return by[b] - by[a]; })
      .map(function (a) { return { name: appName(a), secs: by[a], color: appColor(a) }; }));
  }
  // The Timer's blocks by what they were for (Production, Guitar...): whole blocks, including time
  // other tools counted while they ran, so this is a view of its own rather than a share of By tool.
  function timed(L, sp) {
    var by = {};
    L.sessions.forEach(function (s) {
      (s.events || []).forEach(function (e) {
        if (e.app === "timer" && e.secs && inSpan(sp, iso(new Date(e.end || s.start)))) { var k = e.tag || "Timer"; by[k] = (by[k] || 0) + e.secs; }
      });
    });
    return meter("Timed", Object.keys(by).sort(function (a, b) { return by[b] - by[a]; }).map(function (k) { return { name: k, secs: by[k], color: tagColor(k) }; }));
  }
  function evRight(e) {
    var bits = [];
    if (e.n != null) bits.push(e.n + " " + (e.unit || ""));
    if (e.tried) bits.push(Math.round(100 * e.ok / e.tried) + "%");
    if (e.secs != null) bits.push(dur(e.secs));
    return bits.join(" · ").replace(/\s+·/g, " ·").trim();
  }
  function sessionCard(s) {
    var open = !!S.open[s.id], evs = s.events || [];
    var chips = Object.keys(s.apps || {}).filter(function (a) { return s.apps[a] >= 30; }).sort(function (a, b) { return s.apps[b] - s.apps[a]; }).map(function (a) {
      return '<span class="chip"><i style="--c:' + esc(appColor(a)) + '"></i>' + esc(appName(a)) + ' <span class="m">' + dur(s.apps[a]) + "</span></span>";
    }).join("");
    var list = open ? evs : evs.slice(-5), hidden = evs.length - list.length;
    var lines = list.slice().reverse().map(function (e) {
      var inner = '<i style="--c:' + esc(e.app === "timer" && e.tag ? tagColor(e.tag) : appColor(e.app)) + '"></i><span class="x">' + esc(e.text) + '</span><span class="r">' + esc(evRight(e)) + "</span>";
      // Timer blocks (and time added by hand) open in the Timer to be changed or deleted.
      if (e.app === "timer" && e.rid) return '<li><a class="ev link" href="timer/#edit=' + encodeURIComponent(e.rid) + '&amp;back=calendar">' + inner + "</a></li>";
      return '<li class="ev">' + inner + "</li>";
    }).join("") + (hidden ? '<li class="ev more"><span></span><span>+' + hidden + " more</span><span></span></li>" : "");
    return '<article class="act-sess">' +
      '<button class="act-top" type="button" data-toggle="' + esc(s.id) + '" aria-expanded="' + open + '"><span class="when">' + esc(clock(s.start) + " – " + clock(s.end)) + '</span><span class="len">' + dur(sessTotal(s)) + "</span></button>" +
      (chips ? '<div class="chips">' + chips + "</div>" : "") +
      (lines ? '<ul class="evs">' + lines + "</ul>" : "") +
      (open ? '<div class="acts"><button class="del" type="button" data-del="' + esc(s.id) + '">' + (S.confirm === s.id ? "Tap again to delete" : "Delete session") + "</button></div>" : "") +
      "</article>";
  }
  function sessions(L, sp) {
    var keys = Object.keys(L.byDay).filter(function (k) { return inSpan(sp, k); }).sort().reverse();
    if (!keys.length) return '<p class="ag-empty">' + (L.sessions.length ? "Nothing logged" : "Open any tool and play, or add time with +.") + "</p>";
    var more = keys.length > S.days;
    return keys.slice(0, S.days).map(function (k) {
      var d = L.byDay[k];
      return '<div class="act-dh"><h4>' + esc(dayLabel(k)) + "</h4><span>" + dur(d.secs) + "</span></div>" + d.sessions.map(sessionCard).join("");
    }).join("") + (more ? '<button class="cal-pill act-more" type="button" data-go="more">Show more</button>' : "");
  }
  function activity(L) {
    var sp = span();
    return scopeBar() + summary(L, sp) + byTool(L, sp) + timed(L, sp) + '<div class="act-list">' + sessions(L, sp) + "</div>";
  }

  function render() {
    if (!S.root || !S.shown) return;
    if (drag && drag.on) { drag.late = true; return; }           // drawn when it is dropped
    var act = S.mode === "activity";
    S.root.classList.toggle("sched", !act);
    if (self.MusicPlan) MusicPlan.begin();
    if (act) { var L = logData(); S.root.innerHTML = head() + '<section class="cal-card">' + grid(L) + '</section><div class="act">' + activity(L) + "</div>"; return; }
    S.root.innerHTML = head() + scheduleView();
    var box = S.root.querySelector("[data-scroll]");
    if (box) box.scrollTop = S.scroll || 0;
  }

  /* ---------- moving around ---------- */
  function savePrefs() { lsSet(PREFS, JSON.stringify({ mode: S.mode, view: S.keep || S.view, scope: S.scope === "range" ? "week" : S.scope })); }
  function setHash() {
    if (!S.shown) return;
    try { history.replaceState(history.state, "", S.mode === "activity" ? "#activity" : "#calendar"); } catch (e) {}
  }
  function setMonth(d) { S.month = new Date(d.getFullYear(), d.getMonth(), 1); }
  function step(n) {
    if (S.mode === "schedule" && S.view !== "month") {
      S.sel = add(S.sel, n * (SPAN[S.view] || 7));
      setMonth(monthOf(S.sel));
      render(); return;
    }
    setMonth(new Date(S.month.getFullYear(), S.month.getMonth() + n, 1));
    // Keep the selected day in view: today if this is today's month, otherwise the 1st.
    var t = today(), tm = monthOf(t);
    S.sel = tm.getTime() === S.month.getTime() ? t : iso(S.month);
    S.days = 10;
    render();
  }
  function setView(v, day) {
    if (day) { S.sel = day; setMonth(monthOf(day)); }
    if (v !== S.view) S.scroll = null;
    S.view = v; S.menu = false; S.ahead = 28;
    render();
  }
  function pick(s) {
    var m = monthOf(s);
    if (m.getTime() !== S.month.getTime()) setMonth(m);
    if (S.mode === "activity") {
      if (S.picking === "from") { S.range = { from: s, to: s }; S.picking = "to"; render(); return; }
      if (S.picking === "to") {
        var a = S.range.from;
        S.range = a <= s ? { from: a, to: s } : { from: s, to: a };
        S.picking = null; S.scope = "range"; S.sel = S.range.to; S.days = 10;
        render(); return;
      }
      S.scope = "day"; S.days = 10;
    }
    S.sel = s;
    render();
  }
  function onClick(e) {
    if (Date.now() - dropped < 350) return;                      // the click that ends a drag
    var b = e.target.closest("[data-ev],[data-plan],[data-day],[data-week],[data-go],[data-toggle],[data-del],[data-open],[data-slot],[data-allday]");
    if (S.menu && !(b && /^views?$/.test(b.dataset.go || ""))) { S.menu = false; if (!b) { render(); return; } }
    if (!b || !S.root.contains(b)) return;
    var d = b.dataset;
    if (d.ev) {
      // On a phone a month's lines are too small to aim at: a tap opens the day, as in other calendars.
      if (S.view === "month" && innerWidth < 700) { var cell = under(e.clientX, e.clientY); setView("day", (cell && cell.dataset.drop) || BYID[d.ev].day); return; }
      openEvent(BYID[d.ev]); return;
    }
    // The plan's own buttons (calendar/plan.js); some carry a day too, so they go first.
    if (d.plan) { if (self.MusicPlan && MusicPlan.click(b) !== false) render(); return; }
    if (d.open) { setView("day", d.open); return; }
    if (d.slot) { var y = e.clientY - b.getBoundingClientRect().top; openNew({ day: d.slot, at: Math.max(0, Math.min(1410, Math.floor(y / MusicCalViews.HOUR * 2) * 30)) }); return; }
    if (d.allday) { openNew({ day: d.drop }); return; }
    if (d.day) { pick(d.day); return; }
    if (d.week) { S.sel = d.week; setMonth(monthOf(S.sel)); S.scope = "week"; S.days = 10; render(); return; }
    if (d.toggle) { var id = d.toggle; S.open[id] = !S.open[id]; S.confirm = null; render(); return; }
    if (d.del) {
      if (S.confirm === d.del) {
        if (self.MusicLog) { MusicLog.remove(d.del); MusicLog.sync().catch(function () {}); }
        S.confirm = null; render();
      } else { S.confirm = d.del; render(); }
      return;
    }
    switch (d.go) {
      case "prev": step(-1); break;
      case "next": step(1); break;
      case "today": S.picking = null; S.scroll = null; pick(today()); break;
      case "mode":
        if (S.mode === d.mode) return;
        S.mode = d.mode; S.picking = null; S.menu = false; savePrefs(); setHash();
        render();
        syncLog();
        if (S.mode !== "activity") refresh();
        break;
      case "views": S.menu = !S.menu; render(); break;
      case "view": S.keep = d.view; setView(d.view); savePrefs(); break;
      case "all": S.allOpen = !S.allOpen; render(); break;
      case "further": S.ahead += 28; render(); break;
      case "new": openNew({ day: S.view === "month" && S.sel.slice(0, 7) !== iso(S.month).slice(0, 7) ? iso(S.month) : S.sel }); break;
      case "over": openOver(); break;
      case "fresh": startOver(b); break;
      case "scope":
        if (d.scope === "range") { S.picking = "from"; render(); break; }
        // Day, Week and Month go from the day picked (or today) and the month on screen.
        if (d.scope === "day" || d.scope === "week") {
          if (monthOf(S.sel).getTime() !== S.month.getTime()) S.sel = monthOf(today()).getTime() === S.month.getTime() ? today() : iso(S.month);
        }
        S.scope = d.scope; S.days = 10; savePrefs(); render(); break;
      case "pick-cancel": S.picking = null; render(); break;
      case "more": S.days += 14; render(); break;
      case "reload": refresh(true); break;
    }
  }
  // Swipe a month, a week or a day sideways to change it; vertical scrolling is left alone.
  function swipe(root) {
    var x0 = null, y0 = 0, id = null;
    root.addEventListener("pointerdown", function (e) {
      if (!e.target.closest(".cal-grid,.cv-month,.cv-days") || e.pointerType === "mouse") return;
      x0 = e.clientX; y0 = e.clientY; id = e.pointerId;
    });
    root.addEventListener("pointerup", function (e) {
      if (x0 == null || e.pointerId !== id) return;
      var dx = e.clientX - x0, dy = e.clientY - y0;
      x0 = null;
      if (Date.now() - dropped < 350) return;
      if (Math.abs(dx) > 60 && Math.abs(dx) > 1.8 * Math.abs(dy)) { dropped = Date.now(); step(dx < 0 ? 1 : -1); }
    });
    root.addEventListener("pointercancel", function () { x0 = null; });
  }

  /* ---------- changing things: every change says what it did and can be undone ---------- */
  var tip = null, tipT = 0;
  function toast(text, undo) {
    if (!tip) { tip = document.createElement("div"); tip.className = "cal-toast"; tip.setAttribute("role", "status"); document.body.appendChild(tip); }
    tip.innerHTML = "<span>" + esc(text) + "</span>" + (undo ? '<button type="button">Undo</button>' : "");
    if (undo) tip.lastChild.onclick = function () { tip.classList.remove("on"); undo(); };
    tip.classList.add("on");
    clearTimeout(tipT); tipT = setTimeout(function () { tip.classList.remove("on"); }, undo ? 9000 : 4000);
  }
  function reread() { var d = schoolDoc(); if (d) take(d); }
  // A change to School's dates. `fn` gets SchoolDates; `text` says it; `also` undoes what went with it.
  function schoolChange(fn, text, also, after) {
    toast(text);
    return school().then(function (api) {
      var was = JSON.parse(JSON.stringify(api.now()));
      if (fn(api) === false) throw new Error("School couldn’t move that.");
      if (after) after();
      reread(); render();
      toast(text, function () {
        if (also) also();
        school().then(function (a) { a.restore(was); reread(); render(); toast("Put back"); }, function (e) { toast(e.message); });
      });
    }).catch(function (e) { if (after) after(); if (also) also(); render(); toast(e.message); });
  }
  function movable(e) { return !!e && (e.src !== "school" || (!!e.key && e.state !== "done")); }
  function lessonOf(key) { var m = /^lesson:([^:]+):(\d+)$/.exec(key || ""); return m && { c: m[1], n: +m[2] }; }
  // Would this lesson land on or past the next one of its course? Then the rest have to go along.
  function passes(e, day) {
    var me = lessonOf(e.key);
    return !!me && ((S.snap && S.snap.items) || []).some(function (it) { var o = lessonOf(it.key); return o && o.c === me.c && o.n > me.n && it.date <= day; });
  }
  /* Put an event somewhere: `to` {day, at, min}, each optional (at: null = no time). `opt.following`: a
     lesson takes the later ones along; `opt.every`: a practice block, that weekday every week. */
  function place(e, to, opt) {
    opt = opt || {};
    var day = to.day || e.day, moved = day !== e.day, text = moved ? "Moved to " + shortDay(day) : to.at != null ? "Set for " + MusicCalViews.clock(to.at) : "Saved", was;
    if (e.src === "plan") {
      was = MusicPlan.snapshot();
      MusicPlan.place(e.mon, e.bid, { day: moved ? day : undefined, at: to.at, min: to.min }, opt.every);
      render(); toast(opt.every ? "Saved for every week" : text, function () { MusicPlan.restore(was); render(); });
      return;
    }
    was = MusicEvents.snapshot();
    var back = function () { MusicEvents.restore(was); };
    if (e.src === "own") {
      MusicEvents.place(e.oid, e.day, { day: day, at: to.at, min: to.min });
      render(); toast(text, function () { back(); render(); });
      return;
    }
    var timed = to.at !== undefined && (to.at !== (e.at == null ? null : e.at) || (to.at != null && to.min && to.min !== e.min));
    if (timed) MusicEvents.setTime(e.key, to.at, to.min || e.min || 30);
    if (!moved) { render(); if (timed) toast(text, function () { back(); render(); }); return; }
    var all = opt.following || passes(e, day);
    WAIT[e.key] = day; render();
    schoolChange(function (api) { return api.move(e.key, day, all); }, all ? text + ", with later lessons" : text, timed ? back : null, function () { delete WAIT[e.key]; });
  }
  function startOver(b) {
    if (b) { b.disabled = true; b.textContent = "Rescheduling…"; }
    schoolChange(function (api) { api.startOver(); }, "Rescheduled from today");
  }

  /* ---------- the sheet: one event, a new one, or the overdue list ---------- */
  var sheet = null, SH = null;
  function openSheet(st) {
    SH = st;
    if (!sheet) {
      sheet = document.createElement("dialog");
      sheet.id = "cal-sheet"; sheet.setAttribute("aria-labelledby", "cs-title");
      document.body.appendChild(sheet);
      sheet.addEventListener("click", onSheet);
      sheet.addEventListener("change", onSheetChange);
      sheet.addEventListener("submit", function (e) { e.preventDefault(); saveSheet(); });
      if (self.MusicPlan) MusicPlan.mount(sheet, function () { render(); });
    }
    drawSheet();
    if (!sheet.open) { if (sheet.showModal) sheet.showModal(); else sheet.setAttribute("open", ""); }
    sheet.scrollTop = 0;
  }
  function closeSheet() { if (sheet) { if (sheet.close) sheet.close(); else sheet.removeAttribute("open"); } }
  function openEvent(e) { if (e) openSheet({ type: e.src === "own" ? "own" : "event", ev: e, f: { kind: e.kind, day: e.day, at: e.at == null ? null : e.at, min: e.min || 30 } }); }
  function openNew(o) { openSheet({ type: "new", f: { kind: S.lastKind || "event", day: o.day, at: o.at == null ? null : o.at, min: 60, rep: "", title: "", book: "", cat: "guitar" } }); }
  function openOver() { openSheet({ type: "over" }); }

  var MINS = [15, 30, 45, 60, 90, 120, 180];
  function hhmm(m) { return m == null ? "" : pad(Math.floor(m / 60)) + ":" + pad(m % 60); }
  function when(f, o) {
    var mins = MINS.indexOf(f.min) < 0 ? MINS.concat(f.min).sort(function (a, b) { return a - b; }) : MINS;
    return '<div class="cs-when"><label>Date<input type="date" name="day" value="' + f.day + '" required></label>' +
      '<label>Time<input type="time" name="at" value="' + hhmm(f.at) + '"></label>' +
      '<label>Length<select name="min">' + mins.map(function (m) { return '<option value="' + m + '"' + (m === f.min ? " selected" : "") + ">" + dur(m * 60) + "</option>"; }).join("") + "</select></label></div>" + (o || "");
  }
  function quick(f) {
    var t = today(), list = [["Today", t], ["Tomorrow", add(t, 1)], [f.day >= t ? "+1 week" : "Next week", add(f.day >= t ? f.day : t, 7)]];
    return '<div class="pl-chips cs-quick">' + list.filter(function (x) { return x[1] !== f.day; }).map(function (x) { return '<button type="button" class="pl-chip" data-cs="to" data-to="' + x[1] + '">' + x[0] + "</button>"; }).join("") +
      (f.at != null ? '<button type="button" class="pl-chip" data-cs="anytime">Any time</button>' : "") + "</div>";
  }
  function sheetHead(t, meta, color) {
    return '<div class="set-head"><h2 id="cs-title">' + esc(t) + '</h2><button class="set-x" type="button" data-cs="close" aria-label="Close">' + ICON.close + "</button></div>" +
      (meta ? '<p class="cs-meta">' + (color ? '<i style="background:' + color + '"></i>' : "") + esc(meta) + "</p>" : "");
  }
  function bookPick(f) {
    return '<label class="cs-f">Book<select name="book"><option value="">Any</option>' + (self.MUSIC_BOOKS || []).map(function (b) { return '<option value="' + esc(b.id) + '"' + (b.id === f.book ? " selected" : "") + ">" + esc(b.title) + "</option>"; }).join("") + "</select></label>";
  }
  function repPick(f) {
    return '<label class="cs-f">Repeat<select name="rep">' + MusicEvents.REPS.map(function (r) { return '<option value="' + r[0] + '"' + (r[0] === f.rep ? " selected" : "") + ">" + r[1] + "</option>"; }).join("") + "</select></label>";
  }
  function drawSheet() {
    var f = SH.f, e = SH.ev, h = "";
    if (SH.type === "over") {
      var list = overdue().map(schoolEvent);
      list.forEach(function (x) { BYID[x.id] = x; });
      if (!list.length) { closeSheet(); return; }
      h = sheetHead(list.length + " overdue") + '<ul class="ag-list cs-list">' + list.map(function (x) { return row(x); }).join("") + "</ul>" +
        '<button type="button" class="sheet-done" data-cs="fresh">Start over from today</button>';
    } else if (SH.type === "new" || SH.type === "own") {
      var kinds = [["event", "Event"], ["read", "Read"]].concat(SH.type === "new" && self.MusicPlan ? [["practice", "Practice"]] : []);
      h = sheetHead(SH.type === "new" ? "Add" : "Edit") + '<form><div class="pl-seg cs-kind" role="group" aria-label="Kind">' + kinds.map(function (k) { return '<button type="button" data-cs="kind" data-kind="' + k[0] + '" aria-pressed="' + (f.kind === k[0]) + '">' + k[1] + "</button>"; }).join("") + "</div>" +
        (SH.type === "own" ? '<div class="pl-row2">' + (f.kind === "read" ? '<a class="pl-btn pri" href="' + esc(e.href) + '">Open book</a>' : "") +
          '<button type="button" class="pl-btn' + (f.kind === "read" ? "" : " pri") + '" data-cs="done">' + (e.state === "done" ? "Not done" : "Done") + "</button>" +
          (e.rep ? '<button type="button" class="pl-btn" data-cs="skip">Skip this day</button>' : "") + '<button type="button" class="pl-btn" data-cs="delete">Delete' + (e.rep ? " all" : "") + "</button></div>" : "") +
        (f.kind === "practice" ? '<div class="pl-chips">' + MusicPlan.CATS.map(function (c) { return '<button type="button" class="pl-chip" data-cs="cat" data-cat="' + c.id + '" aria-pressed="' + (f.cat === c.id) + '" style="--c:' + c.color + '"><i></i>' + c.name + "</button>"; }).join("") + "</div>"
          : '<input class="cs-in" type="text" name="title" maxlength="120" value="' + esc(f.title) + '" placeholder="' + (f.kind === "read" ? "Read" : "Title") + '" aria-label="Title" autocomplete="off" autocapitalize="sentences" enterkeyhint="done">' + (f.kind === "read" ? bookPick(f) : "")) +
        when(f) + (f.kind === "practice" ? "" : repPick(f)) + '<button type="submit" class="sheet-done">' + (SH.type === "new" ? "Add" : "Save") + "</button></form>";
    } else {
      var practice = e.src === "plan", wd = e.day ? parse(e.day).toLocaleDateString([], { weekday: "long" }) : "";
      h = sheetHead(e.title, [e.meta, e.state === "late" ? "Overdue" : ""].filter(Boolean).join(" · "), e.color) + (e.sub && !practice ? '<p class="cs-sub">' + esc(e.sub) + "</p>" : "") +
        (practice ? '<div class="pl-acts">' + MusicPlan.sheetPart(e.mon, e.bid) + "</div>" : '<div class="pl-row2"><a class="pl-btn pri" href="' + esc(e.href) + '">Open in School</a></div>');
      if (movable(e)) {
        if (!f.day) f.day = today();
        h += "<form>" + quick(f) + when(f) +
          (lessonOf(e.key) ? '<label class="cs-check"><input type="checkbox" name="following"' + (SH.following ? " checked" : "") + "> Move later lessons too</label>" : "") +
          (practice && !e.added ? '<label class="cs-f">For<select name="every"><option value="">This week</option><option value="1"' + (SH.every ? " selected" : "") + ">Every " + esc(wd) + "</option></select></label>" : "") +
          '<button type="submit" class="sheet-done">Save</button></form>';
      }
    }
    sheet.innerHTML = h;
  }
  // What the fields say now, kept so a redraw of the sheet loses nothing.
  function readSheet() {
    var form = sheet.querySelector("form"), f = SH.f;
    if (!form) return f;
    var v = function (n) { var x = form.elements[n]; return x ? x.value : undefined; }, t = v("at");
    if (/^\d{4}-\d\d-\d\d$/.test(v("day") || "")) f.day = v("day");
    if (t !== undefined) f.at = /^\d\d:\d\d/.test(t) ? +t.slice(0, 2) * 60 + +t.slice(3, 5) : null;
    if (v("min")) f.min = +v("min");
    ["title", "book", "rep"].forEach(function (n) { if (v(n) !== undefined) f[n] = v(n); });
    if (form.elements.following) SH.following = form.elements.following.checked;
    SH.every = v("every") === "1";
    return f;
  }
  function onSheetChange() { readSheet(); }
  function saveSheet() {
    var f = readSheet(), e = SH.ev, was;
    closeSheet();
    if (SH.type === "event") {
      var to = { day: f.day, min: f.min };
      if (f.at !== (e.at == null ? null : e.at) || f.at != null) to.at = f.at;
      if (e.src === "plan" && SH.every) delete to.day;           // the time and length, every week; the day stays
      place(e, to, { following: SH.following, every: SH.every });
      return;
    }
    if (f.kind === "practice") {
      was = MusicPlan.snapshot();
      MusicPlan.add(f.day, { cat: f.cat, min: f.min, at: f.at });
      S.lastKind = f.kind; render(); toast("Added to " + shortDay(f.day), function () { MusicPlan.restore(was); render(); });
      return;
    }
    was = MusicEvents.snapshot();
    var book = f.kind === "read" && (self.MUSIC_BOOKS || []).filter(function (b) { return b.id === f.book; })[0];
    var o = { title: f.title.trim() || (book ? book.title : ""), kind: f.kind, book: f.kind === "read" ? f.book : "", at: f.at, min: f.min, rep: f.rep };
    if (SH.type === "new") { MusicEvents.save(Object.assign(o, { day: f.day })); S.lastKind = f.kind; }
    else {
      var x = MusicEvents.get(e.oid);
      if (!x) return;
      // A repeating event: a new date moves that day only; anything else is the whole series.
      if (x.rep && f.day !== e.day && o.rep === x.rep) MusicEvents.place(e.oid, e.day, { day: f.day, at: f.at, min: f.min });
      else MusicEvents.save(Object.assign(x, o, x.rep && f.day === e.day ? {} : { day: f.day }));
    }
    render();
    toast(SH.type === "new" ? "Added to " + shortDay(f.day) : "Saved", function () { MusicEvents.restore(was); render(); });
  }
  function onSheet(ev) {
    if (ev.target === sheet) { closeSheet(); return; }
    var b = ev.target.closest("[data-cs],[data-ev],[data-plan]"), e = SH.ev, was;
    if (!b || !sheet.contains(b)) return;
    if (b.dataset.ev) { openEvent(BYID[b.dataset.ev]); return; }
    if (b.dataset.plan) {
      was = MusicPlan.snapshot();
      if (MusicPlan.click(b) === false) return;
      closeSheet(); render();
      toast(b.dataset.plan === "tick" ? (b.textContent === "Tick" ? "Ticked" : "Unticked") : "Taken off " + shortDay(e.day), function () { MusicPlan.restore(was); render(); });
      return;
    }
    switch (b.dataset.cs) {
      case "close": closeSheet(); break;
      case "fresh": closeSheet(); startOver(S.root.querySelector('[data-go="fresh"]')); break;
      case "kind": readSheet(); SH.f.kind = b.dataset.kind; drawSheet(); break;
      case "cat": readSheet(); SH.f.cat = b.dataset.cat; drawSheet(); break;
      case "to": readSheet(); SH.every = false; SH.f.day = b.dataset.to; closeSheet(); place(e, { day: b.dataset.to }, { following: SH.following }); break;
      case "anytime": closeSheet(); place(e, { at: null }, {}); break;
      case "done": case "skip": case "delete":
        was = MusicEvents.snapshot();
        if (b.dataset.cs === "done") MusicEvents.tick(e.oid, e.day); else if (b.dataset.cs === "skip") MusicEvents.skip(e.oid, e.day); else MusicEvents.remove(e.oid);
        closeSheet(); render();
        toast(b.dataset.cs === "done" ? (e.state === "done" ? "Not done" : "Done") : b.dataset.cs === "skip" ? "Skipped" : "Deleted", function () { MusicEvents.restore(was); render(); });
        break;
    }
  }

  /* ---------- drag ----------
     A mouse drags at once; a finger holds first, so scrolling still works. Onto a day it changes the
     day; onto the hours it sets a time too (quarter hours); onto the row above them it takes it off. */
  var drag = null, dropped = 0;
  function under(x, y) { return document.elementsFromPoint(x, y).filter(function (n) { return n.dataset && n.dataset.drop; })[0] || null; }
  function lift() {
    if (!drag) return;
    var r = drag.el.getBoundingClientRect(), g = drag.el.cloneNode(true);
    drag.on = true; drag.dy = drag.y - r.top; drag.dx = Math.min(drag.x - r.left, 60);
    g.className += " ghost"; g.removeAttribute("data-ev");
    g.style.cssText = "--c:" + drag.ev.color + ";width:" + Math.min(r.width, 180) + "px;height:" + Math.min(r.height, 60) + "px";
    document.body.appendChild(g); drag.ghost = g;
    drag.el.classList.add("lifted"); document.documentElement.classList.add("cal-dragging");
    if (drag.touch && navigator.vibrate) navigator.vibrate(10);
    track();
    drag.tick = setInterval(function () { if (drag && drag.way) track(); }, 30);
  }
  function track() {
    var g = drag.ghost, box = S.root.querySelector("[data-scroll]"), n = under(drag.x, drag.y), note = "";
    g.style.transform = "translate(" + (drag.x - drag.dx) + "px," + (drag.y - Math.min(drag.dy, 50)) + "px)";
    if (box) {                                                     // held near the top or bottom of the hours: scroll them
      var r = box.getBoundingClientRect(), way = !n || !n.dataset.slot ? 0 : drag.y < r.top + 36 ? -1 : drag.y > r.bottom - 36 ? 1 : 0;
      if (way !== drag.way) { drag.way = way; drag.wayAt = Date.now(); }
      if (way && Date.now() - drag.wayAt > 350) box.scrollTop += way * 8;
    }
    if (drag.over) drag.over.classList.remove("drop");
    drag.over = n; drag.to = null;
    if (n) {
      n.classList.add("drop");
      drag.to = { day: n.dataset.drop };
      if (n.dataset.slot) {
        var top = drag.y - (drag.el.classList.contains("timed") ? drag.dy : 8) - n.getBoundingClientRect().top;
        drag.to.at = Math.max(0, Math.min(1425, Math.round(top / MusicCalViews.HOUR * 4) * 15));
        note = MusicCalViews.clock(drag.to.at);
      } else if (n.dataset.allday) drag.to.at = null;
      if (S.view !== "day") note = parse(drag.to.day).toLocaleDateString([], { weekday: "short" }) + " " + parse(drag.to.day).getDate() + (note ? ", " + note : "");
    }
    g.dataset.note = note;
  }
  function endDrag(ok) {
    var d = drag; drag = null;
    if (!d) return;
    clearTimeout(d.timer); clearInterval(d.tick);
    if (!d.on) return;
    dropped = Date.now();
    d.ghost.remove(); d.el.classList.remove("lifted"); if (d.over) d.over.classList.remove("drop");
    document.documentElement.classList.remove("cal-dragging");
    var e = d.ev, to = d.to, same = !to || (to.day === e.day && (to.at === undefined || to.at === (e.at == null ? null : e.at)));
    if (ok && !same) { if (to.at != null && !e.min) to.min = 30; place(e, to, {}); }
    else if (d.late) render();
  }
  function dragging(root) {
    root.addEventListener("pointerdown", function (e) {
      var el = e.target.closest("[data-ev]"), ev = el && BYID[el.dataset.ev];
      if (!el || e.button || drag || !movable(ev) || ev.state === "late") return;
      drag = { ev: ev, el: el, id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, touch: e.pointerType !== "mouse" };
      if (drag.touch) drag.timer = setTimeout(lift, 380);
    });
    window.addEventListener("pointermove", function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      drag.x = e.clientX; drag.y = e.clientY;
      if (drag.on) { track(); return; }
      if (Math.hypot(drag.x - drag.x0, drag.y - drag.y0) < (drag.touch ? 9 : 5)) return;
      if (drag.touch) endDrag(false); else lift();                 // a finger that moves first is scrolling
    });
    window.addEventListener("pointerup", function (e) { if (drag && e.pointerId === drag.id) endDrag(true); });
    window.addEventListener("pointercancel", function (e) { if (drag && e.pointerId === drag.id) endDrag(false); });
    window.addEventListener("keydown", function (e) { if (e.key === "Escape") { if (drag) endDrag(false); else if (S.menu) { S.menu = false; render(); } } });
    root.addEventListener("touchmove", function (e) { if (drag && drag.on) e.preventDefault(); }, { passive: false });
    root.addEventListener("contextmenu", function (e) { if (drag && drag.touch) e.preventDefault(); });
    root.addEventListener("dragstart", function (e) { e.preventDefault(); });
  }

  /* ---------- the tab ---------- */
  function mount(root) {
    S.root = root;
    root.addEventListener("click", onClick);
    root.addEventListener("toggle", function (e) {
      var c = e.target.classList;
      if (c && c.contains("tlv-done")) S.doneOpen = e.target.open;
      else if (c && c.contains("ag-over")) S.overOpen = e.target.open;
    }, true);
    root.addEventListener("scroll", function (e) { if (e.target.dataset && e.target.dataset.scroll != null) S.scroll = e.target.scrollTop; }, true);
    dragging(root);                                               // before swipe: a drop is not a swipe
    swipe(root);
    // Turning a phone, or a window made narrow, changes what fits.
    var wide = innerWidth < 700;
    window.addEventListener("resize", function () { if ((innerWidth < 700) !== wide) { wide = innerWidth < 700; if (S.mode === "schedule") render(); } });
    document.addEventListener("click", function (e) { if (S.menu && S.shown && e.target.isConnected && !root.contains(e.target)) { S.menu = false; render(); } });
    // shared/log.js arrives a moment after this page (settings.js loads it; until then MusicLog
    // only queues): once it is here, follow its changes and draw what it has.
    (function waitLog(n) {
      if (self.MusicLog && MusicLog.read && MusicLog.onChange) {
        MusicLog.onChange(function () { if (S.shown && (S.mode === "activity" || self.MusicPlan)) render(); });
        if (S.shown) { render(); syncLog(); }
      } else if (n < 200) setTimeout(function () { waitLog(n + 1); }, 50);
    })(0);
    if (self.MusicPlan) MusicPlan.onChange(function () { if (S.shown && S.mode === "schedule") render(); });
    if (self.MusicEvents) MusicEvents.onChange(function () { if (S.shown && S.mode === "schedule") render(); });
    window.addEventListener("storage", function (e) {
      if (!S.shown || S.mode === "activity") return;
      if (e.key === "school:progress") refresh();
      else if (e.key === SNAP && !sch) { var s = lsJson(SNAP); if (s && s.v === V) { S.snap = s; render(); } }
    });
  }
  function show() {
    if (!S.root) return;
    S.shown = true;
    // A new day since the tab was last looked at: start from it.
    var t = today();
    if (S.openedDay !== t) { S.openedDay = t; S.sel = t; setMonth(monthOf(t)); }
    setHash();
    render();
    syncLog();
    if (self.MusicPlan) MusicPlan.pull();
    if (self.MusicEvents) MusicEvents.sync();
    if (S.mode !== "activity") refresh();
  }
  function hide() {
    S.shown = false; S.menu = false;
    // School's copy goes a little after the tab does, so a change just made reaches the account.
    if (sch) { clearTimeout(sch.gone); sch.gone = setTimeout(function () { if (!S.shown) closeSchool(); }, 12000); }
  }
  // School's progress changed since it was last read and the tab isn't up: read it once, out of sight, for
  // the widget (calendar/widget.js). hide() closes the copy again.
  function peek() {
    if (!S.root || S.shown || sch || !S.snap || S.snap.sig === progressSig()) return;
    refresh(); hide();
  }
  // Links into the tab: #calendar (Schedule), #calendar=2026-11-30 (that week), #timeline (its List view),
  // #activity, #activity=2026-11-21 (that day's practice).
  function route(h) {
    var m = /^#activity(?:=(\d{4}-\d\d-\d\d))?$/.exec(h || "");
    if (m) {
      S.mode = "activity"; S.picking = null;
      if (m[1]) { S.sel = m[1]; S.scope = "day"; setMonth(monthOf(m[1])); S.openedDay = today(); }
    } else if (/^#calendar(=\d{4}-\d\d-\d\d)?$/.test(h || "")) {
      // #calendar=2026-11-30: that week (the Home screen's week card opens its week this way).
      S.mode = "schedule";
      var d = (h.split("=")[1]) || "";
      if (d) { S.sel = d; setMonth(monthOf(d)); S.openedDay = today(); S.view = "week"; }
    }
    else if (h === "#timeline") { S.mode = "schedule"; S.view = "list"; }
    savePrefs();
  }

  // For the assistant: what the Calendar is showing.
  function context() {
    if (S.mode === "activity") {
      var L = logData(), sp = span(), total = 0, by = {};
      Object.keys(L.byDay).forEach(function (k) { if (inSpan(sp, k)) { total += L.byDay[k].secs; for (var a in L.byDay[k].apps) by[a] = (by[a] || 0) + L.byDay[k].apps[a]; } });
      var top = Object.keys(by).sort(function (a, b) { return by[b] - by[a]; }).slice(0, 4).map(function (a) { return appName(a) + " " + dur(by[a]); });
      return "On the Music Calendar's Activity view (the Practice Log), showing " + sp.label + ": " + dur(total) + " practiced" +
        (top.length ? " (" + top.join(", ") + ")" : "") + ". Streak " + streak(L) + " days.";
    }
    var s = S.sel, items = byDate(S.snap && S.snap.items)[s] || [], own = self.MusicEvents ? MusicEvents.on(s) : [], out = "On the Music Calendar (" + VIEW[S.view] + " view), looking at " + longDay(s) + ".";
    if (own.length) out += " Their own events that day: " + own.map(function (x) { return x.title + (x.at != null ? " at " + MusicCalViews.clock(x.at) : "") + (x.done ? " (done)" : ""); }).join("; ") + ".";
    var wk = termWeek(S.snap && S.snap.term, today());
    if (wk) out += " School week " + wk + " of " + S.snap.term.weeks + ".";
    if (items.length) out += " School that day: " + items.map(function (it) { return (it.label || KIND[it.kind]) + " " + it.name + (it.state ? " (" + it.state + ")" : ""); }).join("; ") + ".";
    if (s === today() && S.snap && S.snap.overdue && S.snap.overdue.length) out += " Overdue in School: " + S.snap.overdue.length + ".";
    if (self.MusicPlan) { MusicPlan.begin(); out += " " + MusicPlan.context(s); }
    return out;
  }

  self.MusicCalendar = { readSchool: readSchool, KIND: KIND, mount: mount, show: show, hide: hide, route: route, context: context, refresh: function () { refresh(true); }, school: function () { return S.snap; }, peek: peek };
})();
