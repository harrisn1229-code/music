/* Agenda: one day of the Calendar as plain data, for agenda/index.html to write out.

   It works nothing out for itself. The practice blocks come from calendar/plan.js, the musician's own
   events and the times they gave things from calendar/events.js, and School's items from calendar/app.js's
   reading of School: the same three that draw the Calendar tab, so what Duet reminds of is what the app shows.

     MusicAgenda.build({ day, zone, plan, log, own: the "calendar" document, school: { items, overdue, more, term } })
*/
(function () {
  "use strict";
  function parse(s) { var p = String(s).split("-").map(Number); return new Date(p[0], (p[1] || 1) - 1, p[2] || 1); }
  function add(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function name(s, o) { return parse(s).toLocaleDateString("en-US", o || { weekday: "short", month: "short", day: "numeric" }); }
  function dur(secs) { var m = Math.round((secs || 0) / 60); return m < 60 ? m + "m" : +(m / 60).toFixed(1) + "h"; }

  /* The log's times, moved so that reading them in this browser's zone gives the clock in `zone`:
     plan.js sorts practice into days with plain local dates. */
  function wall(zone) {
    var f = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });
    return function (ms) {
      if (!ms) return ms;
      var p = {}; f.formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = +x.value; });
      return new Date(p.year, p.month - 1, p.day, p.hour, p.minute, p.second).getTime();
    };
  }
  function shifted(log, zone) {
    var list = (log && Array.isArray(log.sessions) ? log.sessions : []), at = wall(zone);
    if (zone === Intl.DateTimeFormat().resolvedOptions().timeZone) return { sessions: list };
    return { sessions: list.map(function (s) {
      return Object.assign({}, s, { start: at(s.start), end: at(s.end), events: (s.events || []).map(function (e) { return Object.assign({}, e, { t: at(e.t), end: at(e.end) }); }) });
    }) };
  }

  function clock(m) { return new Date(2000, 0, 1, 0, m).toLocaleTimeString("en-US", m % 60 ? { hour: "numeric", minute: "2-digit" } : { hour: "numeric" }); }
  function at(m) { return m == null ? "" : " at " + clock(m); }
  var times = {};                                    // the hours given to School's items, by key
  function item(it) {
    var label = it.label || MusicCalendar.KIND[it.kind] || "";
    return (label ? label + ": " : "") + it.name + (it.sub ? " (" + it.sub + ")" : "") + (it.cls ? ", " + it.cls : "") + at(times[it.key] && times[it.key].at) + (it.state === "pending" ? ", waiting on homework" : "");
  }
  function build(o) {
    var day = o.day, log = shifted(o.log, o.zone), plan = MusicPlan.clean(o.plan), school = o.school || { items: [], overdue: [], more: 0 };
    self.MUSIC_DAY = day;
    self.MusicLog = { read: function () { return log; } };
    var own = MusicEvents.clean(o.own); times = own.times;
    var mine = function (d) { return MusicEvents.on(d, own).sort(function (a, b) { return (a.at == null ? -1 : a.at) - (b.at == null ? -1 : b.at); }); };
    var mineText = function (x) { return x.title + (x.kind === "read" && !/read/i.test(x.title) ? " (reading)" : "") + at(x.at) + (x.at != null ? ", " + dur(x.min * 60) : ""); };
    var CAT = {}; MusicPlan.CATS.forEach(function (c) { CAT[c.id] = c.name; });
    var W = MusicPlan.week(day, plan);
    var focus = function (b) { var f = plan.focus && plan.focus[b.cat]; return f ? ". Working on: " + f : ""; };
    var blocks = function (d) { return (d >= W.mon && d <= add(W.mon, 6) ? W : MusicPlan.week(d, plan)).days[d] || []; };
    var on = function (d) { return school.items.filter(function (it) { return it.date === d && it.kind !== "done" && it.state !== "done"; }); };

    var today = blocks(day), left = today.filter(function (b) { return !b.full; }), due = on(day), tom = add(day, 1), ahead = [];
    for (var i = 2; i <= 7; i++) mine(add(day, i)).filter(function (x) { return !x.rep; }).forEach(function (x) { ahead.push({ d: x.day, t: name(x.day) + ": " + mineText(x) }); });
    for (i = 2; i <= 7; i++) on(add(day, i)).forEach(function (it) { ahead.push({ d: it.date, t: name(it.date) + ": " + item(it) }); });
    ahead = ahead.sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : 0; }).map(function (x) { return x.t; });
    return {
      heading: name(day, { weekday: "long", month: "long", day: "numeric" }),
      left: left.length + due.length + mine(day).filter(function (x) { return !x.done; }).length,
      own: mine(day).map(function (x) { return mineText(x) + (x.done ? ": done" : ""); }),
      practice: today.map(function (b) {
        return CAT[b.cat] + " " + dur(b.min * 60) + at(b.at) + ": " + (b.full ? "done" : (b.secs >= 60 ? dur(b.secs) + " done so far" : "not started") + focus(b));
      }),
      school: due.map(item),
      overdue: school.overdue.map(item),
      open: school.items.filter(function (it) { return it.until && it.date < day && day <= it.until && it.state !== "done"; }).map(function (it) { return item(it) + ", open through " + name(it.until); }),
      more: school.more || 0,
      tomorrow: mine(tom).map(mineText).concat(blocks(tom).map(function (b) { return CAT[b.cat] + " " + dur(b.min * 60) + at(b.at); }), on(tom).map(item)),
      ahead: ahead,
      week: W.cats.map(function (c) { return c.name + ": " + dur(c.got) + (c.target ? " of " + dur(c.target) : ""); }),
      missed: W.list.filter(function (b) { return b.state === "missed"; }).map(function (b) { return name(b.day, { weekday: "short" }) + ": " + CAT[b.cat] + " " + dur(b.min * 60) + (b.secs >= 60 ? " (" + dur(b.secs) + " done)" : ""); })
    };
  }
  self.MusicAgenda = { build: build };
})();
