/* Calendar views: draws a set of events. Laid out the way a phone's calendar is: a year of small months,
   months that run on into each other at three densities (dots, bars, titles), one month over a day's list,
   1, 3 or 7 days with an hour grid, and an agenda.

   It knows nothing about where events come from. calendar/app.js gathers them (for Schedule: School, the
   practice plan, your own events; for Activity: the Practice Log) and handles every tap, scroll and drag;
   this file only lays them out, the same way for both. An event:
     { id, day, until, at, min, title, name, len, meta, sub, color, state, look }
   `until` (a later day) makes it a bar across days; `at` (minutes from midnight) puts it on the hour
   grid, and without one it sits in the row along the top, like an all-day event.
   `look` tells kinds apart whatever their colour: "school" is filled, with a cap; "prac" is pale, with a
   ring that is ticked when done; anything else is pale with an edge.

   ctx: { today, sel, evs (day -> its events), spans (events with until), weekNo(day) -> 0 or a number,
          narrow, allOpen, now (minutes), none (what an empty day says) }
   and for Activity: log (true: no row for what has no time, newest first in the agenda), secs(day),
   dur(secs), heat(day) -> 0 to 4, inside(day) -> in the range being added up. */
(function () {
  "use strict";
  var HOUR = 48;                       // px an hour; .cv-hours in app.css draws its lines from --hour
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function parse(s) { var p = String(s).split("-").map(Number); return new Date(p[0], (p[1] || 1) - 1, p[2] || 1); }
  function add(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return iso(d); }
  function diff(a, b) { var x = parse(a), y = parse(b); return Math.round((Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()) - Date.UTC(y.getFullYear(), y.getMonth(), y.getDate())) / 864e5); }
  function fmt(s, o) { return parse(s).toLocaleDateString([], o); }
  function long(s) { return fmt(s, { weekday: "long", month: "long", day: "numeric" }); }
  // 6 PM, 6:30 PM: minutes only when there are some.
  function clock(m) { return new Date(2000, 0, 1, 0, m).toLocaleTimeString([], m % 60 ? { hour: "numeric", minute: "2-digit" } : { hour: "numeric" }); }

  function cls(e) { return "ce" + (e.look ? " lk-" + e.look : "") + (e.state ? " " + e.state : ""); }
  // The mark beside a line in a list: School's cap, practice's ring, or a bar.
  function mark(e) { return '<i class="mk' + (e.look ? " mk-" + e.look : "") + (e.state === "done" ? " done" : "") + '" style="--c:' + e.color + '" aria-hidden="true"></i>'; }
  function chip(e, extra, style, inner) {
    return '<button type="button" class="' + cls(e) + (extra || "") + '" data-ev="' + esc(e.id) + '" style="--c:' + e.color + (style ? ";" + style : "") + '" aria-label="' +
      esc([e.title, e.meta, e.at != null ? clock(e.at) : "", e.state].filter(Boolean).join(", ")) + '">' + (inner || '<span class="t">' + (e.at != null && !extra ? "<b>" + clock(e.at) + "</b> " : "") + esc(e.title) + "</span>") + "</button>";
  }

  /* Bars for a run of days: each event gets the lowest free line, longest first, so a bar that crosses
     days stays level. Past `max` lines a day shows how many more there are. */
  function lanes(ctx, days, max, untimedOnly) {
    var n = days.length, list = [], first = days[0], last = days[n - 1];
    ctx.spans.forEach(function (e) {
      if (e.until < first || e.day > last) return;
      list.push({ e: e, a: Math.max(0, diff(e.day, first)), b: Math.min(n - 1, diff(e.until, first)), l: e.day < first, r: e.until > last });
    });
    days.forEach(function (d, i) { (ctx.evs[d] || []).forEach(function (e) { if (!e.until && !(untimedOnly && e.at != null)) list.push({ e: e, a: i, b: i }); }); });
    var used = days.map(function () { return []; }), rows = 0;
    list.forEach(function (x) {
      for (var r = 0; ; r++) {
        for (var i = x.a, free = true; i <= x.b; i++) if (used[i][r]) { free = false; break; }
        if (free) break;
      }
      x.row = r; rows = Math.max(rows, r + 1);
      for (i = x.a; i <= x.b; i++) used[i][r] = x;
    });
    var more = used.map(function (u) { var c = u.filter(Boolean).length; return u.length > max ? u.slice(max - 1).filter(Boolean).length : 0; });
    var shown = list.filter(function (x) {
      if (x.row >= max) return false;
      if (x.row < max - 1) return true;
      for (var i = x.a; i <= x.b; i++) if (more[i]) return false;
      return true;
    });
    // A bar left out because one of its days was full counts there too.
    list.forEach(function (x) { if (x.row === max - 1 && shown.indexOf(x) < 0) for (var i = x.a; i <= x.b; i++) if (!more[i]) more[i] = 1; });
    return { shown: shown, more: more, rows: Math.min(max, rows) };
  }
  function bars(L, max, gut, top) {
    return L.shown.map(function (x) {
      return chip(x.e, (x.l ? " cut-l" : "") + (x.r ? " cut-r" : "") + (x.e.until ? " bar" : ""), "grid-column:" + (x.a + 1 + gut) + "/" + (x.b + 2 + gut) + ";grid-row:" + (x.row + 1 + top),
        '<span class="t">' + (x.e.at != null ? "<b>" + clock(x.e.at) + "</b> " : "") + esc(x.e.title) + "</span>");
    }).join("") + L.more.map(function (m, i) {
      return m ? '<span class="cv-more" style="grid-column:' + (i + 1 + gut) + ";grid-row:" + (max + top) + '">+' + m + "</span>" : "";
    }).join("");
  }

  /* ---------- Months ----------
     A month is a stack of weeks that hold only its own days, so one month ends and the next begins in
     the middle of a line, with its name over its 1st. The days (month) are drawn once; what is on them
     (week) is filled in as a month comes near the screen, and again when something changes. */
  function lastOf(first) { var d = parse(first); return iso(new Date(d.getFullYear(), d.getMonth() + 1, 0)); }
  function month(first, ctx, named) {
    var end = lastOf(first), out = '<section class="cm" data-m="' + first.slice(0, 7) + '" aria-label="' + esc(fmt(first, { month: "long", year: "numeric" })) + '">', d = first;
    if (named) out += '<h3 class="cm-l" style="--at:' + parse(first).getDay() + '">' + esc(fmt(first, { month: "short" })) + "</h3>";
    while (d <= end) {
      var a = parse(d).getDay(), w = d, cells = "";
      do {
        var k = parse(d).getDay();
        cells += '<button type="button" class="cm-d' + (k % 6 ? "" : " we") + (d === ctx.today ? " today" : "") + (d === ctx.sel ? " sel" : "") + '" style="grid-column:' + (k + 1) + '" data-open="' + d + '" data-drop="' + d + '" aria-label="' + esc(long(d)) + '"><span class="n">' + parse(d).getDate() + "</span></button>";
        d = add(d, 1);
      } while (d <= end && parse(d).getDay());
      out += '<div class="cm-w" data-w="' + w + '" data-a="' + a + '" data-n="' + diff(d, w) + '" style="--a:' + a + ";--n:" + diff(d, w) + '">' + cells + "</div>";
    }
    return out + "</section>";
  }
  // What goes on one of those weeks: how = compact (dots), stacked (bars) or details (titles).
  function week(ctx, from, a, n, how) {
    var days = [], i; for (i = 0; i < n; i++) days.push(add(from, i));
    if (how === "compact") return days.map(function (d, k) {
      var by = {}, all = ctx.spans.filter(function (e) { return e.day <= d && d <= e.until; }).concat(ctx.evs[d] || []);
      all.forEach(function (e) { var q = (e.look || "") + "|" + e.color; by[q] = by[q] || { e: e }; by[q].on = by[q].on || e.state !== "done"; });
      var cs = Object.keys(by).slice(0, 3).map(function (q) { return by[q]; });
      return cs.length ? '<span class="cm-x cm-dots" style="grid-column:' + (a + k + 1) + '">' + cs.map(function (x) { return '<i class="' + (x.e.look || "") + (x.on ? "" : " done") + '" style="--c:' + x.e.color + '"></i>'; }).join("") + "</span>" : "";
    }).join("");
    var L = lanes(ctx, days, 4);
    if (how === "details") return bars(L, 4, a, 1);
    return L.shown.map(function (x) {
      return '<i class="cm-x cm-b' + (x.e.look ? " " + x.e.look : "") + (x.e.state === "done" ? " done" : "") + (x.l ? " cut-l" : "") + (x.r ? " cut-r" : "") + '" style="--c:' + x.e.color + ";grid-column:" + (x.a + 1 + a) + "/" + (x.b + 2 + a) + ";grid-row:" + (x.row + 2) + '"></i>';
    }).join("") + L.more.map(function (m, k) { return m ? '<i class="cm-x cm-b more" style="grid-column:' + (k + 1 + a) + ';grid-row:5"></i>' : ""; }).join("");
  }
  function year(y, ctx) {
    var out = '<div class="cy">';
    for (var m = 0; m < 12; m++) {
      var first = iso(new Date(y, m, 1)), n = parse(lastOf(first)).getDate(), at = parse(first).getDay(), now = first.slice(0, 7) === ctx.today.slice(0, 7), days = "";
      for (var i = 1; i <= n; i++) {
        var d = first.slice(0, 8) + pad(i), h = ctx.heat ? ctx.heat(d) : 0, c = (now && d === ctx.today ? "today" : "") + (h ? " h" + h : "") + (ctx.inside && ctx.inside(d) ? " in" : "");
        days += "<i" + (i === 1 ? ' style="grid-column:' + (at + 1) + '"' : "") + (c ? ' class="' + c.trim() + '"' : "") + ">" + i + "</i>";
      }
      out += '<button type="button" class="cy-m' + (now ? " now" : "") + '" data-month="' + first + '" aria-label="' + esc(fmt(first, { month: "long", year: "numeric" })) + '"><b>' + esc(fmt(first, { month: "short" })) + '</b><span class="cy-g" aria-hidden="true">' + days + "</span></button>";
    }
    return out + "</div>";
  }
  // The day picked, under its month: a line each, with its time at the right.
  function dayList(ctx, day) {
    var its = ctx.spans.filter(function (e) { return e.day <= day && day <= e.until; }).concat((ctx.evs[day] || []).slice().sort(function (a, b) { return (a.at == null ? -1 : a.at) - (b.at == null ? -1 : b.at); }));
    var head = ctx.log ? '<div class="cl-h"><b>' + esc(day === ctx.today ? "Today" : fmt(day, { weekday: "short", month: "short", day: "numeric" })) + "</b><span>" + ctx.dur(ctx.secs(day)) + "</span></div>" : "";
    if (!its.length) return head + '<p class="cl-none">' + ctx.none + "</p>";
    return head + '<div class="cl">' + its.map(function (e) {
      var w = e.at != null ? [clock(e.at), clock((e.at + e.min) % 1440)] : e.until ? ["Until", fmt(e.until, { month: "short", day: "numeric" })] : [e.len || "", ""], sub = [e.meta, e.sub].filter(Boolean).join(" · ");
      return '<button type="button" class="cl-r' + (e.state ? " " + e.state : "") + '" data-ev="' + esc(e.id) + '" style="--c:' + e.color + '">' + mark(e) + '<span class="x"><b>' + esc(e.at == null && e.len ? e.name : e.title) + "</b>" + (sub ? "<small>" + esc(sub) + "</small>" : "") + "</span>" +
        (w[0] ? '<span class="w"><b>' + esc(w[0]) + "</b>" + (w[1] ? "<small>" + esc(w[1]) + "</small>" : "") + "</span>" : "") + "</button>";
    }).join("") + "</div>";
  }

  /* ---------- Day, 3 days, Week: a row for what has no time, then the hours ---------- */
  // Things at the same time share the column's width.
  function columns(list) {
    list.sort(function (a, b) { return a.at - b.at || b.min - a.min; });
    var group = [], end = -1, out = [];
    function close() {
      var cols = [];
      group.forEach(function (x) { for (var c = 0; cols[c] > x.e.at; c++); cols[c] = x.e.at + Math.max(30, x.e.min); x.c = c; });
      group.forEach(function (x) { x.of = cols.length; out.push(x); });
      group = [];
    }
    list.forEach(function (e) { if (e.at >= end) { close(); end = -1; } group.push({ e: e }); end = Math.max(end, e.at + Math.max(30, e.min)); });
    close();
    return out;
  }
  function days(ctx, from, n) {
    var list = []; for (var i = 0; i < n; i++) list.push(add(from, i));
    var max = ctx.allOpen ? 60 : n === 1 ? 8 : 5, L = lanes(ctx, list, max, true), any = L.more.some(Boolean);
    // One day shows the week it is in, to step along; several show their own names.
    var tops = list; if (n === 1) { tops = []; for (i = 0; i < 7; i++) tops.push(add(from, i - parse(from).getDay())); }
    var head = '<div class="' + (n === 1 ? "cv-strip" : "cv-heads") + '">' + (n === 1 ? "" : '<span class="cv-corner"></span>') + tops.map(function (d) {
      return '<button type="button" class="cv-head' + (d === ctx.today ? " today" : "") + (n === 1 && d === from ? " sel" : "") + (parse(d).getDay() % 6 ? "" : " we") + '" data-open="' + d + '" aria-label="' + esc(long(d)) + '"' + (n === 1 && d === from ? ' aria-current="true"' : "") + '><span class="w">' +
        esc(fmt(d, { weekday: n === 1 || (n === 7 && ctx.narrow) ? "narrow" : "short" })) + '</span><span class="n">' + parse(d).getDate() + "</span>" + (ctx.log ? '<span class="s">' + (ctx.secs(d) ? ctx.dur(ctx.secs(d)) : "") + "</span>" : "") + "</button>";
    }).join("") + "</div>";
    var all = ctx.log ? '<div class="cv-line"></div>' : '<div class="cv-all" style="--r:' + Math.max(1, L.rows) + '"><span class="cv-corner">' + (any || ctx.allOpen ? '<button type="button" class="cv-fold" data-go="all" aria-expanded="' + !!ctx.allOpen + '" aria-label="' + (ctx.allOpen ? "Show less" : "Show all") + '"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 8 5 5 5-5"/></svg></button>' : "") + "</span>" +
      list.map(function (d, i) { return '<i class="cv-drop" style="grid-column:' + (i + 2) + '" data-drop="' + d + '" data-allday="1"></i>'; }).join("") + bars(L, max, 1, 0) + "</div>";
    var hours = "", cols = "";
    for (var h = 1; h < 24; h++) hours += '<span style="top:' + h * HOUR + 'px">' + clock(h * 60) + "</span>";
    list.forEach(function (d) {
      var ev = columns((ctx.evs[d] || []).filter(function (e) { return e.at != null && !e.until; }).slice());
      cols += '<div class="cv-col' + (d === ctx.today ? " today" : "") + '" data-drop="' + d + '" data-slot="' + d + '">' + ev.map(function (x) {
        var e = x.e, px = Math.max(22, Math.min(e.min, 1440 - e.at) * HOUR / 60 - 2), w = 100 / x.of;
        return chip(e, " timed" + (px < 34 ? " slim" : ""), "top:" + (e.at * HOUR / 60) + "px;height:" + px + "px;left:" + (x.c * w).toFixed(2) + "%;width:calc(" + w.toFixed(2) + "% - 2px)",
          '<span class="t">' + esc(e.title) + '</span><span class="s">' + clock(e.at) + (n < 7 || !ctx.narrow ? " – " + clock((e.at + e.min) % 1440) : "") + "</span>");
      }).join("") + (d === ctx.today ? '<i class="cv-now" style="top:' + (ctx.now * HOUR / 60) + 'px"></i>' : "") + "</div>";
    });
    return '<div class="cv-days" style="--n:' + n + '">' + head + all + '<div class="cv-scroll" data-scroll><div class="cv-hours" style="--hour:' + HOUR + 'px;height:' + 24 * HOUR + 'px"><div class="cv-gut" aria-hidden="true">' + hours + "</div>" + cols + "</div></div></div>";
  }
  // Where the hours open: just before the first thing with a time, or before now.
  function scrollFor(ctx, from, n) {
    var first = 1440;
    for (var i = 0; i < n; i++) (ctx.evs[add(from, i)] || []).forEach(function (e) { if (e.at != null && !e.until) first = Math.min(first, e.at); });
    if (ctx.today >= from && ctx.today < add(from, n)) first = Math.min(first, ctx.now);
    if (first === 1440) first = 17 * 60;
    return Math.max(0, (first - 60) * HOUR / 60);
  }

  /* ---------- Agenda: day by day, only the days with something on them (and today); the log newest first ---------- */
  function list(ctx, from, to) {
    var out = "", wk = "";
    for (var d = ctx.log ? to : from; d >= from && d <= to; d = add(d, ctx.log ? -1 : 1)) {
      var its = (ctx.evs[d] || []).slice(), start = d === from;
      ctx.spans.forEach(function (e) { if (e.day === d || (start && e.day < d && e.until >= d)) its.unshift(e); });
      if (!its.length && d !== ctx.today) continue;
      var sun = add(d, -parse(d).getDay());
      if (sun !== wk) {
        wk = sun;
        var n = ctx.weekNo(d), end = add(sun, 6);
        out += '<div class="cv-lw">' + fmt(sun, { month: "short", day: "numeric" }) + " – " + fmt(end, parse(sun).getMonth() === parse(end).getMonth() ? { day: "numeric" } : { month: "short", day: "numeric" }) + (n ? "<span>Week " + n + "</span>" : "") + "</div>";
      }
      its.sort(function (a, b) { return (a.at == null ? -1 : a.at) - (b.at == null ? -1 : b.at); });
      out += '<section class="cv-ld' + (d === ctx.today ? " today" : "") + '" data-drop="' + d + '"><button type="button" class="cv-ldt" data-open="' + d + '" aria-label="' + esc(long(d)) + '"><span class="w">' + esc(fmt(d, { weekday: "short" })) + '</span><span class="n">' + parse(d).getDate() + "</span></button>" +
        '<div class="cv-lits">' + (its.length ? its.map(function (e) {
          var when = e.at != null ? clock(e.at) + " – " + clock((e.at + e.min) % 1440) : e.until ? "Until " + fmt(e.until, { weekday: "short", month: "short", day: "numeric" }) : "";
          return chip(e, " wide", "", '<span class="t">' + esc(e.title) + '</span><span class="s">' + esc([when, e.meta, e.sub].filter(Boolean).join(" · ")) + "</span>");
        }).join("") : '<p class="cv-none">' + ctx.none + "</p>") + "</div></section>";
    }
    return '<div class="cv-list">' + out + "</div>";
  }

  self.MusicCalViews = { HOUR: HOUR, lastOf: lastOf, month: month, week: week, year: year, dayList: dayList, days: days, list: list, scrollFor: scrollFor, clock: clock, mark: mark };
})();
