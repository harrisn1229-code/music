/* Widget: what is on the Calendar, for the garden widget on the musician's iPhone.

   The widget can't sign in, so Music writes down for it the little it shows: for yesterday and the next
   two weeks, each day's flowers, {i: id, n: name, d: 1 when done}:
     - the practice blocks (calendar/plan.js), by kind: "Guitar";
     - your own events and readings (calendar/events.js), by title;
     - what School has due (calendar/app.js's last reading), one per kind: "Homework", "2 quizzes".
   Nothing else: no times, no practice minutes, no School titles.

   It is the account's "widget" document, which like every other one only its owner can read. The widget
   reaches it through cloud/widget.sql, and only for an account that has been given a feed there.

     { v, at, schoolAt, seen: {day, items: {key: {k: kind, d}}}, days: {"YYYY-MM-DD": [{i, n, d}]} }

   School drops an item from its schedule once it is finished, so `seen` remembers what was due today:
   one that is gone, and not on another day, was done, and its flower blooms instead of vanishing.
   Devices read School at different times; the newest reading wins (schoolAt).

   Written when something here changes, never before other devices' practice has been brought in, and
   only when it differs from what the account has. Runs on the home page (its Calendar tab included). */
(function () {
  "use strict";
  var DOC = "widget", BACK = 1, AHEAD = 14, WAIT = 1500, FRESH = 5 * 60e3;
  var SCHOOL = "s:";                                  // ids of School's flowers start so
  var NAMES = { lesson: ["Lesson", "lessons"], teacher: ["Lesson", "lessons"], homework: ["Homework", "homework"], quiz: ["Quiz", "quizzes"],
    test: ["Test", "tests"], retake: ["Retake", "retakes"], start: ["New course", "new courses"], other: ["School item", "School items"] };

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function parse(s) { var p = String(s).split("-").map(Number); return new Date(p[0], (p[1] || 1) - 1, p[2] || 1); }
  function add(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return iso(d); }
  function byTime(a, b) { return (a.at == null ? 1440 : a.at) - (b.at == null ? 1440 : b.at); }
  function keyOf(it) { return it.key || it.kind + ":" + it.name; }

  // School's items of one day, one flower for each kind.
  function kinds(list) {
    var by = {}, order = [];
    list.forEach(function (x) {
      var k = NAMES[x.k] ? (x.k === "teacher" ? "lesson" : x.k) : "other";
      if (!by[k]) { by[k] = { n: 0, left: 0 }; order.push(k); }
      by[k].n++; if (!x.d) by[k].left++;
    });
    return order.map(function (k) { return { i: SCHOOL + k, n: by[k].n > 1 ? by[k].n + " " + NAMES[k][1] : NAMES[k][0], d: by[k].left ? 0 : 1 }; });
  }

  /* o: { today, school: the Calendar's reading of School or null, prior: what the account has or null } */
  function build(o) {
    var today = o.today, prior = o.prior || {}, was = prior.days || {}, snap = o.school, days = {}, weeks = {};
    var use = snap && Array.isArray(snap.items) && (snap.at || 0) >= (prior.schoolAt || 0);
    var seen = prior.seen && prior.seen.day === today ? { day: today, items: Object.assign({}, prior.seen.items) } : { day: today, items: {} };
    var open = {};
    if (use) {
      snap.items.forEach(function (it) {
        if (it.kind === "done") return;
        (open[it.date] || (open[it.date] = [])).push({ key: keyOf(it), k: it.kind, d: it.state === "done" ? 1 : 0 });
      });
      var here = {}, elsewhere = {}, d;
      for (d in open) open[d].forEach(function (x) { (d === today ? here : elsewhere)[x.key] = x; });
      (snap.overdue || []).forEach(function (it) { elsewhere[keyOf(it)] = 1; });
      Object.keys(seen.items).forEach(function (k) {
        if (here[k]) return;
        if (elsewhere[k]) delete seen.items[k];                    // moved
        else seen.items[k] = { k: seen.items[k].k, d: 1 };          // finished
      });
      (open[today] || []).forEach(function (x) { seen.items[x.key] = { k: x.k, d: x.d }; });
      open[today] = Object.keys(seen.items).map(function (k) { return seen.items[k]; });
    }
    for (var n = -BACK; n <= AHEAD; n++) {
      var day = add(today, n), mon = MusicPlan.monday(day), W = weeks[mon] || (weeks[mon] = MusicPlan.week(day)), names = {};
      MusicPlan.CATS.forEach(function (c) { names[c.id] = c.name; });
      days[day] = (W.days[day] || []).slice().sort(byTime).map(function (b) { return { i: "b:" + b.id, n: names[b.cat], d: b.full ? 1 : 0 }; })
        .concat(MusicEvents.on(day).sort(byTime).map(function (x) { return { i: "e:" + x.id, n: x.title.slice(0, 40), d: x.done ? 1 : 0 }; }))
        .concat(use ? kinds(open[day] || []) : (was[day] || []).filter(function (x) { return x.i.indexOf(SCHOOL) === 0; }))
        .slice(0, 24);
    }
    return { v: 1, at: Date.now(), schoolAt: use ? snap.at || 0 : prior.schoolAt || 0, seen: seen, days: days };
  }

  var timer = 0, busy = false, again = false, have, haveFor = null;
  function ready() {
    var c = self.MusicCloud;
    return !!(c && c.configured && c.user() && self.MusicPlan && self.MusicEvents && self.MusicLog && MusicLog.read && MusicLog.sync);
  }
  function syncedAt() { try { return +localStorage.getItem("log:syncedAt") || 0; } catch (e) { return 0; } }
  async function publish() {
    timer = 0;
    if (busy) { again = true; return; }
    if (!ready()) return;
    busy = true;
    try {
      var c = self.MusicCloud, who = c.user().id;
      if (Date.now() - syncedAt() > FRESH) await MusicLog.sync();
      await MusicEvents.sync();
      if (haveFor !== who) { have = await c.load(DOC); haveFor = who; }
      var next = build({ today: iso(new Date()), school: self.MusicCalendar && MusicCalendar.school ? MusicCalendar.school() : null, prior: have });
      if (!have || JSON.stringify(have.days) !== JSON.stringify(next.days)) {
        // Another device may have written since: its School reading and today's list count too.
        have = await c.load(DOC);
        next = build({ today: next.seen.day, school: self.MusicCalendar && MusicCalendar.school ? MusicCalendar.school() : null, prior: have });
        if (!have || JSON.stringify(have.days) !== JSON.stringify(next.days)) await c.save(DOC, next);
        have = next;
      }
    } catch (e) { haveFor = null; }                               // offline: the next change tries again
    busy = false;
    if (again) { again = false; changed(); }
  }
  function changed() { clearTimeout(timer); timer = setTimeout(publish, WAIT); }

  self.MusicWidget = { build: build, changed: changed };

  if (!self.MusicCloud || !MusicCloud.configured) return;
  if (self.MusicPlan) MusicPlan.onChange(changed);
  if (self.MusicEvents) MusicEvents.onChange(changed);
  MusicCloud.onChange(changed);
  (function wait(n) {
    if (self.MusicLog && MusicLog.read && MusicLog.onChange) {
      MusicLog.onChange(changed);
      MusicCloud.ready.then(changed);
    } else if (n < 200) setTimeout(function () { wait(n + 1); }, 50);
  })(0);
  function look() { if (self.MusicCalendar && MusicCalendar.peek) MusicCalendar.peek(); changed(); }
  look();
  window.addEventListener("pageshow", function (e) { if (e.persisted) look(); });
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) look();
    else if (timer) { clearTimeout(timer); publish(); }            // leaving with a change waiting: send it now
  });
})();
