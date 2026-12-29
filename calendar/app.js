/* Calendar: the home screen's second tab (index.html loads this file and calls MusicCalendar.mount).

   Two sides, Schedule | Activity: the same calendar, with what is planned or with what was done.
   calendar/views.js draws both; the view, the day and the place on screen stay as they are when you switch.

   Schedule has, together:
     - School: lessons, homework, tests, first quizzes and course starts, filled, coloured by subject;
     - Practice: the week's blocks (calendar/plan.js, MusicPlan), pale with a ring, ticked by the Practice Log;
     - your own events and readings (calendar/events.js, MusicEvents), pale with an edge.
   Tap one for its sheet: open it, tick it, give it a time, move it. Or drag it (hold first on a phone)
   to another day, or to an hour. + or a tap on an empty hour adds something. What School calls overdue
   is the red number at the foot, with Start over from today. Every change has an Undo.

   Activity has the Practice Log (shared/log.js): each session where it happened, and in the months each
   tool's time that day, the days shaded by how long. Its totals are in a panel at the foot of the calendar
   (beside it on a wide screen) that adds up whatever is on screen, or a span picked in it.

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

   Saved on this device: calendar:prefs {mode, view, sug (Suggestions left open)}, calendar:school (the last read of School).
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
  // Each tool keeps its own colour, the one on its Home icon (apps.js), so every tool is unique; lifted in
  // the dark theme, where some of them would sink into the page (--cal-lift, app.css).
  function appColor(id) { return "color-mix(in srgb, " + ((APPS[id] && APPS[id].color) || "#8A90A0") + ", var(--ink) var(--cal-lift))"; }

  /* ---------- state ---------- */
  // The view menu, in its groups. A month scrolls on into the next at three densities; List is one month
  // over the day picked; Year (above them all) and a tapped day are reached from there.
  var VIEWS = [[["compact", "Compact"], ["stacked", "Stacked"], ["details", "Details"]], [["list", "List"], ["agenda", "Agenda"]], [["day", "Day"], ["3day", "3 days"], ["week", "Week"]]], VIEW = { year: "Year" };
  VIEWS.forEach(function (g) { g.forEach(function (v) { VIEW[v[0]] = v[1]; }); });
  var SPAN = { day: 1, "3day": 3, week: 7 }, MONTH = { compact: 1, stacked: 1, details: 1 };
  function monthly(v) { return !!MONTH[v] || v === "list"; }
  var S = {
    root: null, shown: false,
    month: monthOf(today()), sel: today(),
    mode: "schedule",
    scope: null, range: null, picking: null, totals: false,         // Activity: a span picked to add up (null: what is on screen), its panel open
    view: innerWidth < 700 ? "list" : "details", back: "", built: "", ahead: 28, allOpen: false, scroll: null,         // Schedule: which view, how far the list goes
    days: 10,                                                       // Activity: days listed under a range
    snap: null, loading: false, failed: false,
    logSyncAt: 0, openedDay: today()
  };
  (function () {
    var p = lsJson(PREFS) || {};
    S.mode = p.mode === "activity" ? "activity" : "schedule";
    if (p.mode === "timeline") S.view = "agenda";                // the Timeline tab became the Agenda view
    else if (p.view === "month") S.view = "details";
    else if (VIEW[p.view] && p.view !== "year") S.view = p.view;
    S.keep = S.view; S.back = monthly(S.view) ? S.view : innerWidth < 700 ? "list" : "details";
    S.sug = !!p.sug;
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
     Everything shared/log.js recorded in every tool: sessions with time per tool and what was done. */
  var PRACTICE_DAY = 5 * 60;          // seconds in a day for it to count toward the streak
  var TIMELINE = { 0: "12 AM", 6: "6 AM", 12: "Noon", 18: "6 PM" };
  function sessTotal(s) { var n = 0; for (var k in s.apps || {}) n += s.apps[k] || 0; return n; }
  function sessShown(s) { return sessTotal(s) >= 60 || (s.events || []).length; }   // what's worth listing
  var LOG = null, LOGREV = -1;                       // worked out once per drawing
  function logData() {
    if (LOG && LOGREV === REV) return LOG;
    var list = [], by = {};
    if (self.MusicLog && MusicLog.read) { try { list = (MusicLog.read().sessions || []).filter(sessShown); } catch (e) {} }
    list.sort(function (a, b) { return b.start - a.start; });
    list.forEach(function (s) {
      var k = iso(new Date(s.start)), d = by[k] || (by[k] = { secs: 0, apps: {}, sessions: [] });
      d.secs += sessTotal(s); d.sessions.push(s);
      for (var a in s.apps) d.apps[a] = (d.apps[a] || 0) + s.apps[a];
    });
    LOGREV = REV;
    return (LOG = { sessions: list, byDay: by, first: list.length ? iso(new Date(list[list.length - 1].start)) : null });
  }
  // What a session was made of, longest first: each tool, and for the Timer what its blocks were for.
  function parts(s) {
    var out = [], tags = {}, sum = 0;
    (s.events || []).forEach(function (e) { if (e.app === "timer" && e.secs) { var k = e.tag || "Timer"; tags[k] = (tags[k] || 0) + e.secs; sum += e.secs; } });
    Object.keys(s.apps || {}).forEach(function (a) {
      if (a === "timer" && sum) Object.keys(tags).forEach(function (t) { out.push({ name: t, secs: s.apps[a] * tags[t] / sum, color: tagColor(t) }); });
      else out.push({ name: appName(a), secs: s.apps[a], color: appColor(a), look: a === "school" ? "school" : "" });
    });
    out.sort(function (a, b) { return b.secs - a.secs; });
    var big = out.filter(function (x) { return x.secs >= 30; });
    return big.length ? big : out.slice(0, 1);
  }
  function sessionEvent(s) {
    var p = parts(s), d = new Date(s.start), at = d.getHours() * 60 + d.getMinutes(), did = [];
    (s.events || []).slice().reverse().forEach(function (e) { if (e.text && did.length < 3 && did.indexOf(e.text) < 0) did.push(e.text); });
    return { id: "L|" + s.id, src: "log", sid: s.id, day: iso(d), at: at, min: Math.max(1, Math.min(1440 - at, Math.round((s.end - s.start) / 60000))),
      title: p.slice(0, 3).map(function (x) { return x.name; }).join(", ") + (p.length > 3 ? " +" + (p.length - 3) : "") || "Session", meta: dur(sessTotal(s)), sub: did.join(" · "),
      color: p.length ? p[0].color : "var(--cal-act)", look: p.length ? p[0].look : "", state: "" };
  }
  // A day in the months: a line for each tool, with its time.
  function toolEvents(day, list) {
    var by = {};
    list.forEach(function (s) { parts(s).forEach(function (x) { var y = by[x.name] || (by[x.name] = { name: x.name, secs: 0, color: x.color, look: x.look }); y.secs += x.secs; }); });
    return Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.secs - a.secs; }).map(function (x) {
      return { id: "T|" + day + "|" + x.name, src: "tool", day: day, title: x.name + " " + dur(x.secs), color: x.color, look: x.look || "", state: "" };
    });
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
  // What the totals add up: a span picked in their panel, else what the view shows.
  function scopeNow() { return S.scope || { day: "day", "3day": "3day", week: "week", year: "year" }[S.view] || "month"; }
  // Its days, from–to (null for all time), and what to call them.
  function span() {
    var s = S.sel, sc = scopeNow(), y = S.month.getFullYear(), m = S.month.getMonth();
    if (sc === "day") return { from: s, to: s, label: dayLabel(s) };
    if (sc === "3day") return { from: s, to: add(s, 2), label: spanLabel(s, add(s, 2)) };
    if (sc === "week") { var w = weekOf(s); return { from: w, to: add(w, 6), label: w === weekOf(today()) ? "This week" : spanLabel(w, add(w, 6)) }; }
    if (sc === "month") return { from: iso(S.month), to: iso(new Date(y, m + 1, 0)), label: MONTHS[m] + (y !== new Date().getFullYear() ? " " + y : "") };
    if (sc === "year") return { from: y + "-01-01", to: y + "-12-31", label: String(y) };
    if (sc === "range" && S.range) return { from: S.range.from, to: S.range.to, label: S.range.from === S.range.to ? dayLabel(S.range.from) : spanLabel(S.range.from, S.range.to) };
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
    plus: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4.5v11M4.5 10h11"/></svg>',
    find: '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.8" cy="8.8" r="5.200"/><path d="m12.800 12.800 4 4"/></svg>',
    late: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3 2.800 16.200h14.400z"/><path d="M10 8v3.600M10 13.900v.01"/></svg>',
    plan: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m3 5.500 1.300 1.300L6.600 4.300M3 13.200l1.300 1.300 2.300-2.500M9.500 5.800H17M9.500 13.500H17"/></svg>',
    check: '<svg class="ck" viewBox="0 0 20 20" aria-hidden="true"><path d="m4.500 10.500 3.600 3.600 7.400-8.200"/></svg>'
  };
  // The view menu's drawings: what a week looks like in each.
  var VI = {
    compact: '<path d="M3 6.500h14M3 13.500h14"/><path d="M5.500 10h.01M10 10h.01M14.500 10h.01" stroke-width="2.400"/>',
    stacked: '<path d="M3 4.500h14M3 15.500h14"/><path d="M4 8.500h7M9 11.700h7" stroke-width="2.200"/>',
    details: '<path d="M3 4h14M3 16h14"/><rect x="4" y="7" width="12" height="6" rx="1.500"/><path d="M6.500 10h5"/>',
    list: '<rect x="3.500" y="3" width="13" height="7" rx="1.500"/><path d="M3.500 13.500h.01M6.500 13.500h10M3.500 17h.01M6.500 17h10"/>',
    agenda: '<path d="M3.500 5h.01M3.500 10h.01M3.500 15h.01" stroke-width="2.400"/><path d="M7 5h10M7 10h10M7 15h10"/>',
    day: '<rect x="5" y="3.500" width="10" height="13" rx="1.500"/><path d="M5 8h10"/>',
    "3day": '<rect x="3" y="3.500" width="14" height="13" rx="1.500"/><path d="M7.700 3.500v13M12.300 3.500v13"/>',
    week: '<rect x="2.500" y="3.500" width="15" height="13" rx="1.500"/><path d="M2.500 7.500h15M6.200 7.500v9M10 7.500v9M13.800 7.500v9"/>'
  };
  function vi(v) { return '<svg viewBox="0 0 20 20" aria-hidden="true">' + VI[v] + "</svg>"; }

  var MODES = [["schedule", "Schedule"], ["activity", "Activity"]];
  // The first day the hours show: the week's Sunday, the day itself, or three from it.
  function viewFrom() { return S.view === "week" ? weekOf(S.sel) : S.sel; }
  function title() {
    if (SPAN[S.view]) {
      var a = viewFrom();
      if (S.view === "day") return parse(a).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
      var b = parse(add(a, SPAN[S.view] - 1)), x = parse(a);
      return MON[x.getMonth()] + " " + x.getDate() + " – " + (x.getMonth() === b.getMonth() ? "" : MON[b.getMonth()] + " ") + b.getDate();
    }
    return MONTHS[S.month.getMonth()];
  }
  /* The tab's frame stays put and only the calendar in it scrolls: a bar (up a level at the left; view,
     search and + at the right), the title with Schedule | Activity, the weekday letters, the calendar,
     and Today, overdue and practice over its foot; for Activity, the totals under it all. Each part is redrawn only when it changed, so a
     running timer's pill (shared/timer.js puts it by the assistant button) is left where it is. */
  var P = null;
  function frame() {
    if (P) return;
    var ai = document.getElementById("ai-btn");
    S.root.innerHTML = '<div class="cal-bar"><div class="cb-l"></div><button type="button" class="cb-ai" data-assistant aria-label="Assistant">' + (ai ? ai.innerHTML : "") + '</button><div class="cb-r"></div></div>' +
      '<div class="cal-tt"></div><div class="cal-wk" aria-hidden="true">' + ["S", "M", "T", "W", "T", "F", "S"].map(function (d) { return "<span>" + d + "</span>"; }).join("") + "</div>" +
      '<div class="cal-note" role="status"></div><div class="cal-body"></div><div class="cal-dock"></div><section class="cal-an" aria-label="Totals" hidden></section>';
    var q = function (c) { return S.root.querySelector(c); };
    P = { l: q(".cb-l"), r: q(".cb-r"), t: q(".cal-tt"), dow: q(".cal-wk"), note: q(".cal-note"), body: q(".cal-body"), dock: q(".cal-dock"), an: q(".cal-an") };
    var tick = 0;
    P.body.addEventListener("scroll", function () {
      if (!S.shown || !(MONTH[S.view] || S.view === "year") || tick) return;
      tick = requestAnimationFrame(function () { tick = 0; if (S.view === "year") yearSeen(); else if (MONTH[S.view]) scrolled(); });
    }, { passive: true });
  }
  function put(el, h) { if (el._h !== h) { el._h = h; el.innerHTML = h; } }
  function heads() {
    var act = S.mode === "activity", v = S.view, y = S.month.getFullYear(), m = MONTHS[S.month.getMonth()], late = act ? 0 : overdue().length;
    var step = v === "list" ? "month" : v === "day" ? "day" : v === "3day" ? "3 days" : "week";
    var arrows = '<div class="cal-arrows by-mouse"><button class="cb-b" type="button" data-go="prev" aria-label="Previous ' + step + '">' + ICON.prev + '</button><button class="cb-b" type="button" data-go="next" aria-label="Next ' + step + '">' + ICON.next + "</button></div>";
    S.root.className = "wrap cal v-" + v + (act ? " is-log" : "");
    put(P.l, v === "year" ? "" : '<button type="button" class="cb-back" data-go="up" aria-label="' + (monthly(v) ? "Year " + y : "Month, " + m) + '">' + ICON.prev + "<span>" + (monthly(v) ? y : m) + "</span></button>");
    put(P.r, (v === "year" ? "" : '<button type="button" class="cb-b" data-go="views" aria-haspopup="menu" aria-expanded="' + !!S.menu + '" aria-label="View: ' + VIEW[v] + '">' + vi(v) + "</button>") +
        '<button type="button" class="cb-b" data-go="find" aria-label="Search">' + ICON.find + '</button><button type="button" class="cb-b" data-go="new" aria-label="' + (act ? "Add time" : "Add") + '">' + ICON.plus + "</button>" +
        (S.menu ? '<div class="cal-menu" role="menu">' + VIEWS.map(function (g) {
          return '<div role="group">' + g.map(function (x) { return '<button type="button" role="menuitemradio" aria-checked="' + (v === x[0]) + '" data-go="view" data-view="' + x[0] + '">' + ICON.check + vi(x[0]) + x[1] + "</button>"; }).join("") + "</div>";
        }).join("") + "</div>" : ""));
    put(P.t, '<h2 class="cal-m">' + title() + "</h2>" + (MONTH[v] ? "" : arrows) + '<div class="cal-seg" role="group" aria-label="Show">' + MODES.map(function (x) {
      return '<button type="button" data-go="mode" data-mode="' + x[0] + '" aria-pressed="' + (S.mode === x[0]) + '">' + x[1] + "</button>";
    }).join("") + "</div>");
    P.t.hidden = v === "year";
    P.dow.hidden = !monthly(v);
    var note = act || S.snap ? "" : S.failed ? 'Couldn’t read School. <button type="button" class="ag-retry" data-go="reload">Try again</button>' : "Reading School…";
    put(P.note, note); P.note.hidden = !note;
    put(P.dock, '<button type="button" class="dk" data-go="today">Today</button><div class="dk-r">' +
      (late ? '<button type="button" class="dk late" data-go="over" aria-label="' + late + ' overdue">' + ICON.late + "<span>" + late + "</span></button>" : "") +
      (self.MusicPlan ? '<button type="button" class="dk" data-go="practice" aria-label="Practice this week">' + ICON.plan + "</button>" : "") + "</div>");
    totals();
  }

  /* ---------- Schedule: everything on it, as events for calendar/views.js ---------- */
  var DOM = { theory: "var(--d-theory)", instrument: "var(--d-instrument)", production: "var(--d-production)", teacher: "var(--d-teacher)" };
  var ORDER = { lesson: 0, teacher: 0, test: 1, homework: 2, start: 3, quiz: 4, retake: 5, other: 6, done: 9 };
  var WAIT = {};                                     // School items moved here that School has not confirmed yet: key -> day
  function schoolEvent(it, i) {
    var kind = it.label || KIND[it.kind] || "", tm = it.key && self.MusicEvents ? MusicEvents.time(it.key) : null, day = WAIT[it.key] || it.date || "";
    var e = { id: "S|" + (it.key || it.kind + "|" + i + "|" + day), src: "school", key: it.key || "", kind: it.kind, day: day, title: it.name, meta: it.cls || kind, sub: it.sub || "",
      look: "school", color: DOM[it.dom] || "var(--muted)", state: it.state === "pending" ? "" : it.state || "", href: "school/#" + encodeURIComponent(it.route || "overview") };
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
    return { id: "P|" + mon + "|" + b.id, src: "plan", mon: mon, bid: b.id, cat: b.cat, day: b.day, at: b.at, min: b.min, title: c.name + (b.at == null ? " " + dur(b.min * 60) : ""), name: c.name, len: dur(b.min * 60),
      meta: b.full ? "Done" : b.secs >= 60 ? dur(b.secs) + " done" : "", sub: f, look: "prac", color: c.color, state: b.full ? "done" : b.state === "missed" ? "missed" : "", added: b.added };
  }
  function ownEvent(x) {
    var book = x.book && (self.MUSIC_BOOKS || []).filter(function (b) { return b.id === x.book; })[0];
    return { id: "E|" + x.id + "|" + x.day, src: "own", oid: x.id, kind: x.kind, rep: x.rep, day: x.day, at: x.at, min: x.min, title: x.title,
      meta: x.kind === "read" ? "Reading" : "", sub: book && book.title !== x.title ? book.title : "", color: x.kind === "read" ? "var(--cal-read)" : "var(--cal-own)", state: x.done ? "done" : "",
      href: x.kind === "read" ? "library/books.html" + (x.book ? "#/" + encodeURIComponent(x.book) : "") : "" };
  }
  var BYID = {};                                     // every event drawn so far, by the id its line carries
  // `how` is "tools" for the months of Activity: a line a tool, not a session.
  function gather(from, to, how) {
    var ctx = { none: "Nothing planned", today: today(), sel: S.sel, evs: {}, spans: [], narrow: innerWidth < 700, allOpen: S.allOpen, weekNo: function (d) { return termWeek(S.snap && S.snap.term, d); } }, now = new Date();
    ctx.now = now.getHours() * 60 + now.getMinutes();
    function put(e) { BYID[e.id] = e; if (e.until) { if (e.until >= from && e.day <= to) ctx.spans.push(e); } else if (e.day >= from && e.day <= to) (ctx.evs[e.day] || (ctx.evs[e.day] = [])).push(e); }
    if (S.mode === "activity") {
      var L = logData();
      shade(ctx, L);
      Object.keys(L.byDay).forEach(function (k) { if (k >= from && k <= to) (how === "tools" ? toolEvents(k, L.byDay[k].sessions) : L.byDay[k].sessions.map(sessionEvent)).forEach(put); });
      return ctx;
    }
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
  function shade(ctx, L) {
    var sp = S.scope === "range" || S.picking === "to" ? S.range : null;
    ctx.log = true; ctx.none = "Nothing logged"; ctx.dur = dur; ctx.weekNo = function () { return 0; };
    ctx.secs = function (d) { return secsOn(L, d); };
    ctx.heat = function (d) { return heat(secsOn(L, d)); };
    ctx.inside = function (d) { return !!sp && d >= sp.from && d <= sp.to; };
    return ctx;
  }
  var weeks = {};                                    // practice weeks worked out once per drawing
  function overdue() { return ((S.snap && S.snap.overdue) || []).filter(function (it) { return !WAIT[it.key]; }); }
  /* ---------- months that scroll into each other ----------
     Three years of days are laid out at once (their heights never change, so nothing jumps); what is
     on them is filled in for the months near the screen, and again after a change (REV). */
  var REV = 0;
  function calm() { return !self.matchMedia || matchMedia("(prefers-reduced-motion: reduce)").matches; }
  function run(from, n) {
    var ctx = { today: today(), sel: "" }, out = "";
    for (var i = 0; i < n; i++) out += MusicCalViews.month(iso(new Date(from.getFullYear(), from.getMonth() + i, 1)), ctx, true);
    return out;
  }
  function sections() { return P.body.firstElementChild ? P.body.firstElementChild.children : []; }
  function monthsBuild() {
    P.body.innerHTML = '<div class="cm-all ' + S.view + '">' + run(new Date(S.month.getFullYear(), S.month.getMonth() - 12, 1), 37) + "</div>";
    monthTo(false);
  }
  // Bring S.month to the top, its label just out of sight; if today is in it and too low to see, down to today.
  function monthTo(smooth) {
    var at = iso(S.month).slice(0, 7), el = P.body.querySelector('.cm[data-m="' + at + '"]');
    if (!el) { monthsBuild(); return; }
    var top = el.offsetTop + el.firstElementChild.offsetHeight + 1, now = el.querySelector(".cm-d.today"), room = P.body.clientHeight - 76;
    if (now) { var w = now.parentNode; top = Math.max(top, w.offsetTop + w.offsetHeight - room); }
    smooth = smooth && !calm() && Math.abs(top - P.body.scrollTop) < 4000;
    P.body.scrollTo({ top: top, behavior: smooth ? "smooth" : "auto" });
    monthsFill();
  }
  function monthsFill() {
    var y = P.body.scrollTop, h = P.body.clientHeight, list = sections();
    for (var i = 0; i < list.length; i++) {
      var el = list[i], a = el.offsetTop;
      if (a > y + h * 2) break;
      if (a + el.offsetHeight < y - h || +el.dataset.rev === REV) continue;
      el.dataset.rev = REV;
      marks(el, S.view);
    }
  }
  // Put on a month's weeks what is on their days, and for Activity how long was practiced.
  function marks(el, how) {
    var first = el.dataset.m + "-01", ctx = gather(first, MusicCalViews.lastOf(first), "tools");
    el.querySelectorAll(".cm-d").forEach(function (b) {
      var d = b.dataset.open, h = ctx.log ? ctx.heat(d) : 0;
      if (h) b.dataset.h = h; else b.removeAttribute("data-h");
      b.classList.toggle("in", !!ctx.log && ctx.inside(d));
      b.setAttribute("aria-label", longDay(d) + (h ? ", " + dur(ctx.secs(d)) : ""));
    });
    el.querySelectorAll(".cm-w").forEach(function (w) {
      w.querySelectorAll(".cm-x,.ce,.cv-more").forEach(function (x) { x.remove(); });
      w.insertAdjacentHTML("beforeend", MusicCalViews.week(ctx, w.dataset.w, +w.dataset.a, +w.dataset.n, how));
    });
  }
  var idle = 0;
  function scrolled() {
    var b = P.body, y = b.scrollTop, list = sections(), row = list.length ? list[0].lastElementChild.offsetHeight * 0.9 : 60, el = null;
    for (var i = 0; i < list.length && list[i].offsetTop + list[i].firstElementChild.offsetHeight <= y + row; i++) el = list[i];
    if (el && el.dataset.m !== iso(S.month).slice(0, 7)) { setMonth(parse(el.dataset.m + "-01")); heads(); }
    monthsFill();
    if (y + b.clientHeight * 3 > b.scrollHeight) { var z = parse(list[list.length - 1].dataset.m + "-01"); b.firstElementChild.insertAdjacentHTML("beforeend", run(new Date(z.getFullYear(), z.getMonth() + 1, 1), 12)); }
    // Earlier months go in once the scroll has come to rest: adding above a moving page stops it.
    clearTimeout(idle);
    if (y < b.clientHeight * 3) idle = setTimeout(function () {
      if (!S.shown || !MONTH[S.view] || !sections().length || (drag && drag.on)) return;
      var a = parse(sections()[0].dataset.m + "-01"), h = b.scrollHeight, at = b.scrollTop;
      b.firstElementChild.insertAdjacentHTML("afterbegin", run(new Date(a.getFullYear(), a.getMonth() - 12, 1), 12));
      b.scrollTop = at + b.scrollHeight - h;
      monthsFill();
    }, 160);
  }
  function yearTo(smooth) {
    var el = P.body.querySelector('.cy-y[data-y="' + S.month.getFullYear() + '"]');
    if (el) P.body.scrollTo({ top: el.offsetTop, behavior: smooth && !calm() ? "smooth" : "auto" });
  }
  // The year on screen, for the totals.
  function yearSeen() {
    var y = P.body.scrollTop + P.body.clientHeight * 0.4, all = P.body.querySelectorAll(".cy-y"), on = null;
    for (var i = 0; i < all.length && all[i].offsetTop <= y; i++) on = all[i];
    if (on && +on.dataset.y !== S.month.getFullYear()) { setMonth(new Date(+on.dataset.y, S.month.getMonth(), 1)); totals(); }
  }
  function yearsBuild() {
    var ctx = { today: today() }; if (S.mode === "activity") shade(ctx, logData());
    var t = today(), now = parse(t).getFullYear(), y = S.month.getFullYear(), out = "";
    for (var i = Math.min(y, now) - 2; i <= Math.max(y, now) + 3; i++) out += '<section class="cy-y" data-y="' + i + '"><h3' + (i === now ? ' class="now"' : "") + ">" + i + "</h3>" + MusicCalViews.year(i, ctx) + "</section>";
    P.body.innerHTML = out;
    yearTo(false);
  }
  // The day a month view stands on: the one picked if it is in the month on screen, else today or the 1st.
  function settle() {
    var m = iso(S.month).slice(0, 7);
    if (S.sel.slice(0, 7) !== m) S.sel = today().slice(0, 7) === m ? today() : iso(S.month);
    return S.sel;
  }
  function scheduleView() {
    var V2 = self.MusicCalViews, from, n = SPAN[S.view];
    if (S.view === "list") {
      settle();
      var first = iso(S.month), all = gather(first, V2.lastOf(first));
      return '<div class="cl-wrap"><div class="cl-m compact">' + V2.month(first, all, false) + '</div><div class="cl-day" aria-label="' + esc(longDay(S.sel)) + '">' + V2.dayList(all, S.sel) + "</div></div>";
    }
    if (n) {
      from = viewFrom();
      var ctx = gather(from, add(from, n - 1));
      if (S.scroll == null) S.scroll = V2.scrollFor(ctx, from, n);
      return V2.days(ctx, from, n);
    }
    // The agenda looks ahead; the log looks back.
    var act = S.mode === "activity", to = act ? S.sel : add(S.sel, S.ahead - 1);
    from = act ? add(S.sel, 1 - S.ahead) : S.sel;
    return V2.list(gather(from, to), from, to) + '<button class="cal-pill act-more" type="button" data-go="further">Show more</button>' + (act ? "" : completed());
  }
  // Search. Activity: every session, by its tools, what was done and when. Schedule: School's work, your own events (a repeating one by its next day) and the week's practice.
  function find(q) {
    var words = q.toLowerCase().split(/\s+/).filter(Boolean), t = today(), out = [];
    if (!words.length) return out;
    if (S.mode === "activity") {
      logData().sessions.some(function (s) {
        var e = sessionEvent(s), text = [e.title, longDay(e.day)].concat(Object.keys(s.apps || {}).map(appName), (s.events || []).map(function (x) { return [x.text, x.tag, x.note].filter(Boolean).join(" "); })).join(" ").toLowerCase();
        if (words.every(function (w) { return text.indexOf(w) >= 0; })) { BYID[e.id] = e; out.push(e); }
        return out.length >= 60;
      });
      return out;
    }
    function hit(e) {
      var s = [e.title, e.meta, e.sub, e.day ? longDay(e.day) : "overdue", e.state === "late" ? "overdue" : ""].join(" ").toLowerCase();
      if (words.every(function (w) { return s.indexOf(w) >= 0; })) { BYID[e.id] = e; out.push(e); return true; }
    }
    if (S.snap) (S.snap.overdue || []).concat(S.snap.items || []).map(function (it, i) { return schoolEvent(it, "f" + i); }).forEach(hit);
    var days = []; for (var i = 0; i < 7; i++) days.push(add(t, i));
    if (self.MusicEvents) MusicEvents.all().forEach(function (x) {
      var list = x.rep ? days : [x.day];
      for (var i = 0; i < list.length; i++) { var o = MusicEvents.on(list[i]).filter(function (y) { return y.id === x.id; })[0]; if (o) { hit(ownEvent(o)); break; } }
    });
    if (self.MusicPlan) days.forEach(function (d) { (MusicPlan.week(d).days[d] || []).forEach(function (b) { hit(planEvent(b, MusicPlan.monday(d))); }); });
    var late = function (e) { return !e.day || e.state === "late" ? 0 : e.day >= t ? 1 : 2; };
    return out.sort(function (a, b) { return late(a) - late(b) || (a.day === b.day ? (a.at || 0) - (b.at || 0) : (a.day < b.day ? -1 : 1) * (late(a) === 2 ? -1 : 1)); }).slice(0, 60);
  }
  function row(e, note) {
    return '<li><button type="button" class="ag-it' + (e.state ? " " + e.state : "") + '" data-ev="' + esc(e.id) + '">' + MusicCalViews.mark(e) + '<span class="ag-tx">' +
      (e.meta ? '<span class="ag-k">' + esc(e.meta) + "</span>" : "") + '<span class="ag-t">' + esc(e.title) + "</span>" + (note || e.sub ? '<span class="ag-s">' + esc(note || e.sub) + "</span>" : "") + "</span></button></li>";
  }
  function completed() {
    var done = ((S.snap && S.snap.items) || []).filter(function (it) { return it.kind === "done"; }).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
    if (!done.length) return "";
    return '<details class="ag-over tlv-done"' + (S.doneOpen ? " open" : "") + '><summary class="ag-h">Completed<span>' + done.length + "</span></summary>" +
      '<ul class="ag-list">' + done.map(function (it, i) { var e = schoolEvent(it, "c" + i); BYID[e.id] = e; return row(e, [it.sub, shortDay(it.date)].filter(Boolean).join(" · ")); }).join("") + "</ul></details>";
  }

  /* ---------- Activity's totals ----------
     A panel under the calendar: one line with the time, the average and the streak, and (pulled up, or always
     on a wide screen) charts, time by tool, and which span to add up. */
  var SCOPES = [["day", "Day"], ["week", "Week"], ["month", "Month"], ["year", "Year"], ["all", "All"], ["range", "Range"]];
  var WIDE = "(min-width:56rem), (min-width:36rem) and (max-height:34rem)";     // app.css has the same
  function wide() { return !!self.matchMedia && matchMedia(WIDE).matches; }
  function totals() {
    var act = S.mode === "activity", w = wide(), open = w || (S.totals && !S.picking);
    P.an.hidden = !act;
    if (!act) return;
    var L = logData(), sp = span(), sc = scopeNow(), t = today(), total = 0, sessions = 0, by = {}, ndays = 0;
    Object.keys(L.byDay).forEach(function (k) {
      if (!inSpan(sp, k)) return;
      var d = L.byDay[k];
      total += d.secs; sessions += d.sessions.length;
      for (var a in d.apps) by[a] = (by[a] || 0) + d.apps[a];
    });
    // Average over the days of the span that have happened (all time and a year: since the first one logged).
    var from = !sp.from || (sc === "year" && L.first && L.first > sp.from) ? L.first : sp.from, to = sp.to && sp.to < t ? sp.to : t;
    if (from && from <= to) ndays = diff(to, from) + 1;
    var st = streak(L), was = document.activeElement, key = was && P.an.contains(was) ? (was.dataset.scope ? '[data-scope="' + was.dataset.scope + '"]' : ".an-top") : "", more = P.an.querySelector(".an-more"), y = more ? more.scrollTop : 0;
    var line = '<span class="an-mix" aria-hidden="true">' + Object.keys(by).sort(function (a, b) { return by[b] - by[a]; }).map(function (a) { return '<i style="flex:' + Math.max(1, Math.round(by[a])) + ";background:" + appColor(a) + '"></i>'; }).join("") + "</span>" +
      '<span class="an-st big"><small>' + esc(sp.label) + "</small><b>" + dur(total) + "</b></span>" +
      '<span class="an-st"><small>' + (sc === "day" ? "Sessions" : "Daily avg") + "</small><b>" + (sc === "day" ? sessions : ndays ? dur(total / ndays) : "–") + "</b></span>" +
      '<span class="an-st"><small>Streak</small><b>' + st + (st === 1 ? " day" : " days") + "</b></span>";
    put(P.an, (S.picking ? '<div class="an-top an-pick"><span role="status">' + (S.picking === "from" ? "Tap the first day" : "Tap the last day") + '</span><button class="cal-pill" type="button" data-go="pick-cancel">Cancel</button></div>'
      : w ? '<div class="an-top">' + line + "</div>"
      : '<button type="button" class="an-top" data-go="totals" aria-expanded="' + open + '"><i class="an-grab"></i>' + line + "</button>") +
      '<div class="an-more act"><div class="act-scope" role="group" aria-label="Add up">' + SCOPES.map(function (x) {
        return '<button type="button" data-go="scope" data-scope="' + x[0] + '" aria-pressed="' + (sc === x[0]) + '">' + x[1] + "</button>";
      }).join("") + "</div>" + '<section class="act-card">' + chart(L, sp, sc) + "</section>" + byTool(by) + timed(L, sp) + (sc === "range" || sc === "all" ? '<div class="act-list">' + sessionList(L, sp) + "</div>" : "") + "</div>");
    P.an.classList.toggle("open", open);
    more = P.an.querySelector(".an-more"); more.inert = !open; if (y && more.scrollTop !== y) more.scrollTop = y;
    if (key && !P.an.contains(document.activeElement)) { was = P.an.querySelector(key); if (was) was.focus({ preventScroll: true }); }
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
      return '<button class="bar' + (c.now ? " now" : "") + '" type="button" data-' + c.kind + '="' + c.key + '" aria-label="' + esc(c.name + ", " + dur(c.secs)) + '">' +
        '<span class="col" style="height:' + h.toFixed(1) + '%">' + (c.secs ? stack(c.apps, c.secs) : "") + "</span>" +
        '<span class="d">' + esc(labelOf(c, i)) + "</span></button>";
    }).join("") + "</div>";
  }
  function dayCols(L, from, to) {
    var cols = [], t = today();
    for (var s = from; s <= to; s = add(s, 1)) {
      var d = L.byDay[s];
      cols.push({ kind: "day", key: s, name: longDay(s), secs: d ? d.secs : 0, apps: d ? d.apps : {}, now: s === t });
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
  function monthCols(L, y) {
    var cols = [], t = today().slice(0, 7);
    for (var m = 0; m < 12; m++) {
      var k = y + "-" + pad(m + 1), c = { kind: "month", key: k + "-01", name: MONTHS[m], secs: 0, apps: {}, now: k === t };
      for (var d in L.byDay) if (d.slice(0, 7) === k) { c.secs += L.byDay[d].secs; for (var a in L.byDay[d].apps) c.apps[a] = (c.apps[a] || 0) + L.byDay[d].apps[a]; }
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
  function chart(L, sp, sc) {
    if (sc === "day") return timeline(L, sp.from);
    if (sc === "all") return heatmap(L);
    var n = diff(sp.to, sp.from) + 1, cols, max = 0;
    if (sc === "year") {
      cols = monthCols(L, S.month.getFullYear());
      cols.forEach(function (c) { max = Math.max(max, c.secs); });
      return bars(cols, max, function (c, i) { return MONTHS[i].charAt(0); });
    }
    if (n <= 62) {
      cols = dayCols(L, sp.from, sp.to);
      cols.forEach(function (c) { max = Math.max(max, c.secs); });
      return bars(cols, max, n <= 7
        ? function (c) { return parse(c.key).toLocaleDateString([], { weekday: "narrow" }); }
        : function (c, i) {
          // A date every week; the month's name too where it changes (a range across months).
          if (i % 7 || i > n - 3) return "";
          var d = parse(c.key), prev = i ? parse(cols[i - 7].key) : null;
          return (sc === "range" && (!prev || prev.getMonth() !== d.getMonth()) ? MON[d.getMonth()] + " " : "") + d.getDate();
        });
    }
    var w = weekCols(L, sp.from, sp.to), mx = 0;
    w.forEach(function (c) { mx = Math.max(mx, c.secs); });
    return bars(w, mx, function (c, i) { return i % 4 === 0 ? MON[parse(c.key).getMonth()] + " " + parse(c.key).getDate() : ""; });
  }
  function meter(title, rows) {
    if (!rows.length) return "";
    var max = 0;
    rows.forEach(function (r) { max = Math.max(max, r.secs); });
    return '<section class="act-card"><span class="lbl">' + title + '</span><div class="act-tools">' + rows.map(function (r) {
      return '<div class="tool"><span class="n">' + esc(r.name) + '</span><span class="b"><i style="width:' + (100 * r.secs / max).toFixed(1) + "%;background:" + esc(r.color) + '"></i></span><span class="t">' + dur(r.secs) + "</span></div>";
    }).join("") + "</div></section>";
  }
  function byTool(by) {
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
  // One session, whole, for its sheet.
  function sessionBody(s) {
    var chips = parts(s).map(function (x) { return '<span class="chip"><i style="--c:' + x.color + '"></i>' + esc(x.name) + ' <span class="m">' + dur(x.secs) + "</span></span>"; }).join("");
    var lines = (s.events || []).slice().reverse().map(function (e) {
      var inner = '<i style="--c:' + (e.app === "timer" && e.tag ? tagColor(e.tag) : appColor(e.app)) + '"></i><span class="x">' + esc(e.text) + '</span><span class="r">' + esc(evRight(e)) + "</span>";
      // Timer blocks (and time added by hand) open in the Timer to be changed or deleted.
      if (e.app === "timer" && e.rid) return '<li><a class="ev link" href="timer/#edit=' + encodeURIComponent(e.rid) + '&amp;back=calendar">' + inner + "</a></li>";
      return '<li class="ev">' + inner + "</li>";
    }).join("");
    return '<div class="act-sess"><div class="chips">' + chips + "</div>" + (lines ? '<ul class="evs">' + lines + "</ul>" : "") +
      '<div class="acts"><button class="del" type="button" data-cs="drop">' + (SH.sure ? "Tap again to delete" : "Delete session") + "</button></div></div>";
  }
  // The sessions of a range or of all time, newest first, a list a day.
  function sessionList(L, sp) {
    var keys = Object.keys(L.byDay).filter(function (k) { return inSpan(sp, k); }).sort().reverse();
    if (!keys.length) return '<p class="ag-empty">' + (L.sessions.length ? "Nothing logged" : "Open any tool and play, or add time with +.") + "</p>";
    return keys.slice(0, S.days).map(function (k) {
      var d = L.byDay[k];
      return '<div class="act-dh"><h4>' + esc(dayLabel(k)) + "</h4><span>" + dur(d.secs) + '</span></div><ul class="ag-list">' + d.sessions.map(function (s) {
        var e = sessionEvent(s); BYID[e.id] = e;
        return row(e, [MusicCalViews.clock(e.at), e.sub].filter(Boolean).join(" · "));
      }).join("") + "</ul>";
    }).join("") + (keys.length > S.days ? '<button class="cal-pill act-more" type="button" data-go="more">Show more</button>' : "");
  }

  function render() {
    if (!S.root || !S.shown) return;
    if (drag && drag.on) { drag.late = true; return; }           // drawn when it is dropped
    frame();
    weeks = {}; REV++;
    if (self.MusicPlan) MusicPlan.begin();
    // Switching Schedule | Activity is not a new view: the same days stay where they are, with other things on them.
    var v = S.view, key = v + "|" + today(), fresh = S.built !== key, body = P.body, y = body.scrollTop;
    if (v === "list") settle();
    heads();
    S.built = key;
    if (MONTH[v]) { if (fresh) monthsBuild(); else monthsFill(); }
    else if (v === "year") { yearsBuild(); if (!fresh) body.scrollTop = y; }
    else {
      body.innerHTML = scheduleView();
      if (v === "list") { var mm = body.querySelector(".cm"); marks(mm, "compact"); var on = mm.querySelector('[data-open="' + S.sel + '"]'); on.classList.add("sel"); on.setAttribute("aria-pressed", "true"); }
      body.scrollTop = fresh || S.anim ? 0 : y;
      var box = body.querySelector("[data-scroll]");
      if (box) box.scrollTop = S.scroll || 0;
    }
    var el = v === "year" || MONTH[v] ? body : body.querySelector(".cl-m,.cv-days") || body;
    if (S.anim && !calm()) { el.classList.remove("an-next", "an-prev", "an-in", "an-out"); void el.offsetWidth; el.classList.add("an-" + S.anim); }
    S.anim = "";
  }

  /* ---------- moving around ---------- */
  function savePrefs() { lsSet(PREFS, JSON.stringify({ mode: S.mode, view: S.keep || S.view, sug: S.sug })); }
  function setHash() {
    if (!S.shown) return;
    try { history.replaceState(history.state, "", S.mode === "activity" ? "#activity" : "#calendar"); } catch (e) {}
  }
  function setMonth(d) { S.month = new Date(d.getFullYear(), d.getMonth(), 1); }
  function step(n) {
    S.anim = n > 0 ? "next" : "prev";
    if (!monthly(S.view)) {
      S.sel = add(S.sel, n * (SPAN[S.view] || 7));
      setMonth(monthOf(S.sel));
      render(); return;
    }
    setMonth(new Date(S.month.getFullYear(), S.month.getMonth() + n, 1));
    // Keep the selected day in view: today if this is today's month, otherwise the 1st.
    S.sel = monthOf(today()).getTime() === S.month.getTime() ? today() : iso(S.month);
    render();
  }
  function setView(v, day) {
    if (day) { S.sel = day; setMonth(monthOf(day)); }
    else if (monthly(S.view) && !monthly(v)) settle();
    if (v !== S.view) { S.scroll = null; if (!S.picking) S.scope = null; }   // the totals follow the view again
    if (monthly(v)) S.back = v;
    S.view = v; S.menu = false; S.ahead = 28;
    render();
  }
  function goToday() {
    var t = today();
    S.picking = null; S.scroll = null; S.scope = null;
    S.sel = t; setMonth(monthOf(t));
    if (MONTH[S.view]) { REV++; heads(); monthTo(true); }
    else if (S.view === "year") { heads(); yearTo(true); }
    else render();
  }
  // The first and last day of a range to add up.
  function pick(s) {
    if (S.picking === "from") { S.range = { from: s, to: s }; S.picking = "to"; }
    else {
      var a = S.range.from;
      S.range = a <= s ? { from: a, to: s } : { from: s, to: a };
      S.picking = null; S.scope = "range"; S.days = 10; S.totals = true;
    }
    render();
  }
  // New time by hand, in the Timer: on the day (and hour) tapped if it has been.
  function addTime(day, at) {
    var t = today(), n = new Date();
    if (at != null && (day > t || (day === t && at > n.getHours() * 60 + n.getMinutes()))) return;
    location.href = "timer/#add" + (day < t || at != null ? "&day=" + day : "") + (at != null ? "&at=" + hhmm(at) : "") + "&back=calendar";
  }
  function openDay(day) { S.totals = false; S.scope = null; setView(S.view === "list" ? "list" : "day", day); }
  function onClick(e) {
    if (Date.now() - dropped < 350) return;                      // the click that ends a drag
    var b = e.target.closest("[data-ev],[data-plan],[data-day],[data-week],[data-go],[data-open],[data-month],[data-slot],[data-allday]");
    if (S.menu && !(b && /^views?$/.test(b.dataset.go || ""))) { S.menu = false; heads(); return; }   // a tap outside the menu only closes it
    var log = S.mode === "activity", cell;
    if (log && S.totals && !wide() && P.body.contains(e.target)) { S.totals = false; totals(); return; }   // a tap on the calendar puts the panel away
    if (!b || !S.root.contains(b)) return;
    var d = b.dataset;
    if (log && S.picking && P.body.contains(b)) {
      cell = d.open || ((cell = under(e.clientX, e.clientY)) && cell.dataset.drop);
      if (cell && !d.month) { pick(cell); return; }
    }
    if (d.ev) {
      // On a phone a month's lines are too small to aim at: a tap opens the day, as in other calendars.
      if (P.body.contains(b) && MONTH[S.view] && innerWidth < 700) { cell = under(e.clientX, e.clientY); S.anim = "in"; setView("day", (cell && cell.dataset.drop) || BYID[d.ev].day); return; }
      openEvent(BYID[d.ev]); return;
    }
    // The plan's own buttons (calendar/plan.js); some carry a day too, so they go first.
    if (d.plan) { if (self.MusicPlan && MusicPlan.click(b) !== false) render(); return; }
    if (d.month) { S.totals = false; S.anim = "in"; setMonth(parse(d.month)); settle(); setView(S.back); return; }
    if (d.open) {
      if (S.view === "list" || S.view === "day") { S.sel = d.open; setMonth(monthOf(d.open)); S.scroll = S.view === "day" ? null : S.scroll; render(); return; }
      S.anim = "in"; setView("day", d.open); return;
    }
    if (d.slot) {
      var at = Math.max(0, Math.min(1410, Math.floor((e.clientY - b.getBoundingClientRect().top) / MusicCalViews.HOUR * 2) * 30));
      if (log) addTime(d.slot, at); else openNew({ day: d.slot, at: at });
      return;
    }
    if (d.allday) { openNew({ day: d.drop }); return; }
    // A bar or square of the totals: that day or week on the calendar.
    if (d.day) { openDay(d.day); return; }
    if (d.week) { S.totals = false; setView("week", d.week); return; }
    switch (d.go) {
      case "prev": step(-1); break;
      case "next": step(1); break;
      case "today": goToday(); break;
      case "up": S.anim = "out"; setView(monthly(S.view) ? "year" : S.back); break;
      case "find": openSheet({ type: "find", q: "" }); break;
      case "practice": openSheet({ type: "week" }); break;
      case "mode":
        if (S.mode === d.mode) return;
        S.mode = d.mode; S.picking = null; S.menu = false; S.scope = null; S.totals = false; savePrefs(); setHash();
        render();
        syncLog();
        if (S.mode !== "activity") refresh();
        break;
      case "views": S.menu = !S.menu; heads(); break;
      case "view": S.keep = d.view; setView(d.view); savePrefs(); break;
      case "all": S.allOpen = !S.allOpen; render(); break;
      case "further": S.ahead += 28; render(); break;
      case "new": cell = MONTH[S.view] ? settle() : S.view === "year" ? today() : S.sel; if (log) addTime(cell); else openNew({ day: cell }); break;
      case "totals": S.totals = !S.totals; totals(); break;
      case "over": openOver(); break;
      case "scope":
        if (d.scope === "range") { S.picking = "from"; S.scope = null; S.totals = false; render(); break; }
        // Day, Week and Month go from the day picked (or today) and the month on screen.
        if (d.scope === "day" || d.scope === "week") {
          if (monthOf(S.sel).getTime() !== S.month.getTime()) S.sel = monthOf(today()).getTime() === S.month.getTime() ? today() : iso(S.month);
        }
        S.scope = d.scope; S.days = 10; render(); break;
      case "pick-cancel": S.picking = null; S.totals = true; render(); break;
      case "more": S.days += 14; render(); break;
      case "reload": refresh(true); break;
    }
  }
  // Swipe a month, a week or a day sideways to change it (List's month up and down too); other vertical
  // scrolling is left alone.
  function swipe(root) {
    var x0 = null, y0 = 0, id = null, both = false;
    root.addEventListener("pointerdown", function (e) {
      if (!e.target.closest(".cl-m,.cv-days") || e.pointerType === "mouse") return;
      both = !!e.target.closest(".cl-m"); x0 = e.clientX; y0 = e.clientY; id = e.pointerId;
    });
    root.addEventListener("pointerup", function (e) {
      if (x0 == null || e.pointerId !== id) return;
      var dx = e.clientX - x0, dy = e.clientY - y0;
      x0 = null;
      if ((drag && drag.on) || Date.now() - dropped < 350) return; // letting go of something dragged is not a swipe
      if (Math.abs(dx) > 60 && Math.abs(dx) > 1.8 * Math.abs(dy)) { dropped = Date.now(); step(dx < 0 ? 1 : -1); }
      else if (both && Math.abs(dy) > 45 && Math.abs(dy) > 1.8 * Math.abs(dx)) { dropped = Date.now(); step(dy < 0 ? 1 : -1); }
    });
    root.addEventListener("pointercancel", function () { x0 = null; });
    // The totals: pull their line up, push it down, or tap it. Settled as the finger lifts, since a browser
    // can swallow the click that follows a swipe; onClick has it for the keyboard.
    var p0 = null;
    root.addEventListener("pointerdown", function (e) { p0 = !e.button && e.target.closest("button.an-top") ? e.clientY : null; });
    root.addEventListener("pointercancel", function () { p0 = null; });
    root.addEventListener("pointerup", function (e) {
      if (p0 == null) return;
      var dy = e.clientY - p0; p0 = null; dropped = Date.now();
      S.totals = Math.abs(dy) > 24 ? dy < 0 : !S.totals; totals();
    });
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
  function movable(e) { return !!e && e.src !== "log" && e.src !== "tool" && (e.src !== "school" || (!!e.key && e.state !== "done")); }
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
  function startOver() {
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
      sheet.addEventListener("input", function (e) { if (SH.type === "find" && e.target.classList.contains("cs-q")) { SH.q = e.target.value; sheet.querySelector(".cs-res").innerHTML = results(); } });
      sheet.addEventListener("toggle", function (e) { if (e.target.classList && e.target.classList.contains("pl-more") && S.sug !== e.target.open) { S.sug = e.target.open; savePrefs(); } }, true);
      sheet.addEventListener("submit", function (e) { e.preventDefault(); saveSheet(); });
      if (self.MusicPlan) MusicPlan.mount(sheet, function () { render(); });
    }
    drawSheet();
    if (!sheet.open) { if (sheet.showModal) sheet.showModal(); else sheet.setAttribute("open", ""); }
    sheet.scrollTop = 0;
    if (st.type === "find") sheet.querySelector(".cs-q").focus();
  }
  function closeSheet() { if (sheet) { if (sheet.close) sheet.close(); else sheet.removeAttribute("open"); } }
  function openEvent(e) {
    if (!e) return;
    if (e.src === "tool") { S.anim = "in"; openDay(e.day); return; }
    if (e.src === "log") { openSheet({ type: "session", ev: e }); return; }
    var x = e.src === "own" && MusicEvents.get(e.oid) || {};       // your own: everything the form can change
    openSheet({ type: e.src === "own" ? "own" : "event", ev: e, f: { kind: e.kind, day: e.day, at: e.at == null ? null : e.at, min: e.min || 30, title: x.title || "", book: x.book || "", rep: x.rep || "" } });
  }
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
  function sheetHead(t, meta, e) {
    return '<div class="set-head"><h2 id="cs-title">' + esc(t) + '</h2><button class="set-x" type="button" data-cs="close" aria-label="Close">' + ICON.close + "</button></div>" +
      (meta ? '<p class="cs-meta">' + (e ? MusicCalViews.mark(e) : "") + esc(meta) + "</p>" : "");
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
    } else if (SH.type === "find") {
      h = sheetHead("Search") + '<input class="cs-in cs-q" type="search" value="' + esc(SH.q) + '" placeholder="' + (S.mode === "activity" ? "Tools, songs, days" : "Lessons, practice, events") + '" aria-label="Search the calendar" autocomplete="off" autocapitalize="none" enterkeyhint="search"><div class="cs-res" aria-live="polite">' + results() + "</div>";
    } else if (SH.type === "session") {
      var sess = logData().sessions.filter(function (s) { return s.id === e.sid; })[0];
      if (!sess) { closeSheet(); return; }
      h = sheetHead(e.title, [shortDay(e.day), clock(sess.start) + " – " + clock(sess.end), e.meta].join(" · "), e) + sessionBody(sess);
    } else if (SH.type === "week") {
      if (self.MusicPlan) MusicPlan.begin();
      h = sheetHead("Practice") + MusicPlan.weekHtml(S.view === "year" ? today() : S.sel);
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
      h = sheetHead(e.title, [e.meta, e.state === "late" ? "Overdue" : ""].filter(Boolean).join(" · "), e) + (e.sub && !practice ? '<p class="cs-sub">' + esc(e.sub) + "</p>" : "") +
        (practice ? '<div class="pl-acts">' + MusicPlan.sheetPart(e.mon, e.bid) + "</div>" : '<div class="pl-row2"><a class="pl-btn pri" href="' + esc(e.href) + '">Open in School</a></div>');
      if (movable(e)) {
        if (!f.day) f.day = today();
        h += "<form>" + quick(f) + when(f) +
          (lessonOf(e.key) ? '<label class="cs-check"><input type="checkbox" name="following"' + (SH.following ? " checked" : "") + "> Move later lessons too</label>" : "") +
          (practice && !e.added ? '<label class="cs-f">For<select name="every"><option value="">This week</option><option value="1"' + (SH.every ? " selected" : "") + ">Every " + esc(wd) + "</option></select></label>" : "") +
          '<button type="submit" class="sheet-done">Save</button></form>';
      }
      if (practice) h += MusicPlan.sheetFoot(e.mon, e.bid, S.sug);
    }
    sheet.innerHTML = h;
  }
  function results() {
    var list = find(SH.q);
    if (!list.length) return SH.q.trim() ? '<p class="cl-none">No results</p>' : "";
    return '<ul class="ag-list cs-list">' + list.map(function (e) { return row(e, [e.day && e.state !== "late" ? shortDay(e.day) : "Overdue", e.at != null ? MusicCalViews.clock(e.at) : "", e.sub].filter(Boolean).join(" · ")); }).join("") + "</ul>";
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
    if (b.dataset.plan && SH.type === "week") {                    // the week's own buttons: Edit plan, Reset week
      if (MusicPlan.click(b) === false) closeSheet(); else { render(); drawSheet(); }
      return;
    }
    if (b.dataset.plan) {
      was = MusicPlan.snapshot();
      if (MusicPlan.click(b) === false) return;
      closeSheet(); render();
      toast(b.dataset.plan === "tick" ? (b.textContent === "Tick" ? "Ticked" : "Unticked") : "Taken off " + shortDay(e.day), function () { MusicPlan.restore(was); render(); });
      return;
    }
    switch (b.dataset.cs) {
      case "close": closeSheet(); break;
      case "fresh": closeSheet(); startOver(); break;
      case "drop":
        if (!SH.sure) { SH.sure = true; drawSheet(); break; }
        if (self.MusicLog) { MusicLog.remove(e.sid); MusicLog.sync().catch(function () {}); }
        closeSheet(); render(); toast("Deleted"); break;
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
    var g = drag.ghost, hours = P.body.querySelector("[data-scroll]"), box = hours || (MONTH[S.view] ? P.body : null), n = under(drag.x, drag.y), note = "";
    g.style.transform = "translate(" + (drag.x - drag.dx) + "px," + (drag.y - Math.min(drag.dy, 50)) + "px)";
    if (box) {                                                     // held near the top or bottom: scroll the hours, or on to the next month
      var r = box.getBoundingClientRect(), way = hours && (!n || !n.dataset.slot) ? 0 : drag.y < r.top + 36 ? -1 : drag.y > r.bottom - 36 ? 1 : 0;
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
    window.addEventListener("keydown", function (e) { if (e.key === "Escape") { if (drag) endDrag(false); else if (S.menu) { S.menu = false; heads(); } } });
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
    var size = innerWidth < 700, side = wide();
    window.addEventListener("resize", function () { if ((innerWidth < 700) !== size || wide() !== side) { size = innerWidth < 700; side = wide(); S.built = ""; render(); } });
    document.addEventListener("click", function (e) { if (S.menu && S.shown && e.target.isConnected && !root.contains(e.target)) { S.menu = false; heads(); } });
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
    if (!S.shown) S.built = "";                                  // hidden, its scroll was lost: lay it out again
    S.shown = true;
    document.documentElement.classList.add("cal-on");            // its own bar takes the place of Home's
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
    document.documentElement.classList.remove("cal-on");
    // School's copy goes a little after the tab does, so a change just made reaches the account.
    if (sch) { clearTimeout(sch.gone); sch.gone = setTimeout(function () { if (!S.shown) closeSchool(); }, 12000); }
  }
  // School's progress changed since it was last read and the tab isn't up: read it once, out of sight, for
  // the widget (calendar/widget.js). hide() closes the copy again.
  function peek() {
    if (!S.root || S.shown || sch || !S.snap || S.snap.sig === progressSig()) return;
    refresh(); hide();
  }
  // Links into the tab: #calendar (Schedule), #calendar=2026-11-30 (that week), #timeline (its Agenda),
  // #activity, #activity=2026-11-21 (that day's practice).
  function route(h) {
    var m = /^#activity(?:=(\d{4}-\d\d-\d\d))?$/.exec(h || "");
    if (m) {
      S.mode = "activity"; S.picking = null;
      S.scope = null;
      if (m[1]) { S.sel = m[1]; setMonth(monthOf(m[1])); S.openedDay = today(); S.scroll = null; S.view = "day"; }
    } else if (/^#calendar(=\d{4}-\d\d-\d\d)?$/.test(h || "")) {
      // #calendar=2026-11-30: that week (the Home screen's week card opens its week this way).
      S.mode = "schedule";
      var d = (h.split("=")[1]) || "";
      if (d) { S.sel = d; setMonth(monthOf(d)); S.openedDay = today(); S.scroll = null; S.view = "week"; }
    }
    else if (h === "#timeline") { S.mode = "schedule"; S.view = S.keep = "agenda"; }
    savePrefs();
  }

  // For the assistant: what the Calendar is showing.
  function context() {
    if (S.mode === "activity") {
      var L = logData(), sp = span(), total = 0, by = {};
      Object.keys(L.byDay).forEach(function (k) { if (inSpan(sp, k)) { total += L.byDay[k].secs; for (var a in L.byDay[k].apps) by[a] = (by[a] || 0) + L.byDay[k].apps[a]; } });
      var top = Object.keys(by).sort(function (a, b) { return by[b] - by[a]; }).slice(0, 4).map(function (a) { return appName(a) + " " + dur(by[a]); });
      return "On the Music Calendar's Activity side (the Practice Log, " + VIEW[S.view] + " view), adding up " + sp.label + ": " + dur(total) + " practiced" +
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

  self.MusicCalendar = { readSchool: readSchool, KIND: KIND, mount: mount, show: show, hide: hide, route: route, context: context, top: function () { if (S.shown) goToday(); }, refresh: function () { refresh(true); }, school: function () { return S.snap; }, peek: peek };
})();
