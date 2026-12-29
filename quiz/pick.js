/* Daily quiz: which questions to ask today, worked out from what has been finished in School.
   Pure (no page, no network, nothing saved), so it can be tested in Node.

     MusicQuiz.pick(curriculum, progress, log, "2026-12-29", { n: 5, set: 1, about: "", only: "" })
       -> { day, set, courses: [{name, done, of}], recent: [{date, course, lesson, title}], questions: [...] }

   n      how many questions (1 to 20).
   set    1 is the day's own quiz; 2, 3... are further quizzes asked for the same day. Each leaves out what
          the sets before it asked, until everything has been asked; then it starts over with another
          wording where there is one.
   about  only questions whose class, course, lesson or concept has all these words ("cadences").
   zone   the time zone the log's times are read in (the browser's if left out).
   only   "new" (lessons finished in the last week) or "weak" (missed, Rusty, Forgot).

   The rules follow School's own (school-src/.../app.js):
   - Only finished work: a concept whose lesson is done, or one whose quiz has been taken, in a course
     that is enrolled or completed. A course put down goes quiet here too.
   - Test questions come only from tests already sat, so nothing ahead is given away.
   - A quiz rated Automatic is retired in School; here it is asked only when nothing else is left.
   - Questions that need sound or a picture are left out: the quiz is read as text.

   Each quiz takes up to 2 from lessons finished in the last week, up to 2 weak ones (missed on a test,
   or last rated Rusty or Forgot) and fills up with review. The choice depends only on the date and the
   progress, so opening the page again on the same day gives the same quiz, and each pool is walked
   from end to end before anything comes round again. */
(function (root) {
  "use strict";
  var WEEK = 7;

  function dayNum(iso) { var p = String(iso).split("-").map(Number); return Math.round(Date.UTC(p[0], (p[1] || 1) - 1, p[2] || 1) / 864e5); }
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  // A moment's calendar day: in a time zone if one is named, else in the browser's.
  function localIso(ms, zone) { var d = new Date(ms); if (zone) return new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }

  var ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
  function text(html) {
    return String(html || "")
      .replace(/<br\s*\/?>/gi, "\n").replace(/<li[^>]*>/gi, "\n- ").replace(/<\/(p|div|ol|ul|h\d|tr)>/gi, "\n")
      .replace(/<\/t[dh]>/gi, "  ").replace(/<[^>]+>/g, "")
      .replace(/&#x([0-9a-f]+);/gi, function (_, n) { return String.fromCodePoint(parseInt(n, 16)); })
      .replace(/&#(\d+);/g, function (_, n) { return String.fromCodePoint(+n); })
      .replace(/&([a-z]+);/gi, function (m, n) { return ENT[n.toLowerCase()] || m; })
      .replace(/\*\*/g, "")                      // test answers are written in markdown
      .replace(/[ \t]+\n/g, "\n").replace(/\n\s*\n+/g, "\n").trim();
  }
  var needsMedia = function (h) { return /<(img|audio|video|svg|iframe|canvas)\b|class="[^"]*byo/i.test(String(h || "")); };

  // `take` of a list, starting further along each day, so the whole list is walked before it repeats.
  // `skip` starts it further on: extra sets begin half the list away, so they are not tomorrow's quiz early.
  function turn(list, day, take, skip) {
    if (!list.length || take < 1) return [];
    var sorted = list.slice().sort(function (a, b) { return hash(a.key) - hash(b.key) || (a.key < b.key ? -1 : 1); });
    var start = (day * take + (skip ? sorted.length >> 1 : 0)) % sorted.length, out = [];
    for (var i = 0; i < Math.min(take, sorted.length); i++) out.push(sorted[(start + i) % sorted.length]);
    return out;
  }

  // Plain words to compare: no case, "flat" and "sharp" for the signs, no plural s.
  function words(t) {
    return String(t || "").toLowerCase().replace(/♭/g, "flat").replace(/♯/g, "sharp").split(/[^a-z0-9]+/).filter(Boolean)
      .map(function (w) { return w.length > 3 ? w.replace(/s$/, "") : w; });
  }

  function pick(C, P, log, today, o) {
    P = P || {}; o = o || {};
    var want = Math.max(1, Math.min(20, Math.floor(+o.n) || 5)), set = Math.max(1, Math.min(200, Math.floor(+o.set) || 1));
    var day = dayNum(today), concepts = C.concepts || {}, courses = C.courses || {}, papers = C.papers || {};
    var pc = P.courses || {}, pk = P.concepts || {}, tests = P.tests || {}, misses = P.misses || {};
    var course = function (id) { return pc[id] || {}; };
    var active = function (id) { var s = course(id).status; return s === "enrolled" || s === "completed"; };
    var lessonsDone = function (id) {
      var c = courses[id], o = course(id), all = ((c && c.lessons) || []).length;
      return o.status === "completed" ? all : Math.min(all, o.lessons_complete || 0);
    };
    var nameOf = function (id) { var c = courses[id]; return c ? c.short || c.title : ""; };

    /* When lessons were finished: the Practice Log's "Course · Lesson 2 done" lines, and passed lesson
       tests. Either may be missing; the latest date wins. */
    var when = {}, byName = {};
    Object.keys(courses).forEach(function (id) { byName[nameOf(id)] = id; });
    var note = function (id, n, date) { var k = id + ":" + n; if (id && n && date && date <= today && (!when[k] || when[k] < date)) when[k] = date; };
    ((log && log.sessions) || []).forEach(function (s) {
      ((s && s.events) || []).forEach(function (e) {
        var m = e && e.app === "school" && e.key === "lesson" && /^(.*) · Lesson (\d+) done$/.exec(e.text || "");
        if (m) note(byName[m[1]], +m[2], localIso(e.end || e.t, o.zone));
      });
    });
    Object.keys(tests).forEach(function (name) {
      var p = papers[name];
      if (p && p.kind === "lesson") (tests[name].attempts || []).forEach(function (a) { if (a.result === "passed") note(p.course, p.lesson, a.date); });
    });
    var isRecent = function (id, n) { var d = when[id + ":" + n]; return !!d && active(id) && n <= lessonsDone(id) && day - dayNum(d) < WEEK; };

    // Every way a concept can be asked: its own card, and the questions on it from tests already sat.
    var idOf = {}, sat = {};
    Object.keys(concepts).forEach(function (id) { idOf[id] = id; idOf[id.split(" ")[0]] = id; });
    Object.keys(tests).forEach(function (name) {
      if (!papers[name] || !(tests[name].attempts || []).length) return;
      papers[name].qs.forEach(function (q) {
        var id = idOf[q.concept];
        if (id && !q.audio && !needsMedia(q.q) && q.a) (sat[id] = sat[id] || []).push({ q: text(q.qt || q.q), a: text(q.a), why: text(q.why || q.rubric) });
      });
    });
    var ask = function (id, again) {
      var c = concepts[id], ways = needsMedia(c.q) || needsMedia(c.a) ? [] : [{ q: text(c.q), a: text(c.a), why: text(c.why) }];
      ways = ways.concat(sat[id] || []);
      return ways.length ? ways[(day + hash(id) + again) % ways.length] : null;
    };
    // Is this question about what was asked for? `more` is the test a missed question came from.
    var about = words(o.about);
    var fits = function (id, courseId, more) {
      if (!about.length) return true;
      var c = concepts[id] || {}, u = courses[courseId], l = ((u && u.lessons) || []).find(function (x) { return x.n === c.lesson; });
      var have = words([u && u.class, u && u.title, l && l.title, c.short, more].join(" "));
      return about.every(function (w) { return have.some(function (h) { return h === w || (w.length > 3 && h.indexOf(w) === 0); }); });
    };

    // Everything that can be asked, sorted into pools. `again` counts how often it has all been round.
    function pools(again) {
      var r = { fresh: [], weak: [], review: [], retired: [] };
      Object.keys(concepts).forEach(function (id) {
        var c = concepts[id], s = pk[id] || {}, rating = s.sr_last_rating === "nailed" ? "automatic" : s.sr_last_rating || "";
        if (!active(c.course) || !(c.lesson <= lessonsDone(c.course) || rating) || !fits(id, c.course)) return;
        var way = ask(id, again); if (!way) return;
        var item = { key: id, concept: id, name: c.short, course: nameOf(c.course), lesson: c.lesson, q: way.q, a: way.a, why: way.why, rating: rating, last: s.last_practiced || "" };
        if (s.status === "retired") { item.from = "review"; r.retired.push(item); }
        else if (rating === "rusty" || rating === "forgot") { item.from = rating; r.weak.push(item); }
        else if (isRecent(c.course, c.lesson)) { item.from = "new"; r.fresh.push(item); }
        else { item.from = "review"; r.review.push(item); }
      });
      Object.keys(misses).forEach(function (k) {
        var m = misses[k] || {}, id = idOf[m.concept], c = concepts[id], p = papers[m.test], cid = c ? c.course : (p && p.course) || "";
        var pq = p && p.qs.find(function (q) { return q.n === m.n; });
        if (m.cleared || !m.q || !m.a || (c && !active(c.course)) || (pq && (pq.audio || needsMedia(pq.q))) || !fits(id, cid, p && p.title)) return;
        r.weak.push({ key: "miss:" + k, concept: id || "", name: c ? c.short : "", course: nameOf(cid), lesson: c ? c.lesson : (p && p.lesson) || null,
          q: text(m.q), a: text(m.a), why: text(m.why), rating: "", last: "", from: "missed" });
      });
      if (o.only === "new") r.weak = r.review = r.retired = [];
      if (o.only === "weak") r.fresh = r.review = r.retired = [];
      return r;
    }

    /* One quiz. `asked` is what earlier sets used and is added to; when that leaves too few, it is
       cleared and the rest comes from the start again (never the same thing twice in one quiz). */
    var asked = {}, again = 0;
    function quiz(n) {
      var out = [], used = {}, r = pools(again);
      var add = function (list, take) {
        var left = list.filter(function (x) { return !used[x.key] && !asked[x.key] && !(x.concept && used[x.concept]); });
        turn(left, day, Math.min(take, want - out.length), n > 1).forEach(function (x) {
          if (out.length >= want || used[x.key] || (x.concept && used[x.concept])) return;
          used[x.key] = 1; if (x.concept) used[x.concept] = 1; out.push(x);
        });
      };
      var fill = function () { [r.weak, r.fresh, r.review, r.retired].forEach(function (l) { add(l, want); add(l, want); }); };
      add(r.fresh, 2); add(r.weak, 2); add(r.review, want);
      fill();                                             // short of a full quiz: whatever is left, retired last
      if (out.length < want && Object.keys(asked).length) { asked = {}; again++; r = pools(again); fill(); }
      out.forEach(function (x) { asked[x.key] = 1; });
      return out;
    }
    var out = [];
    for (var i = 1; i <= set; i++) out = quiz(i);

    return {
      day: today, set: set,
      courses: Object.keys(courses).filter(function (id) { return active(id) && lessonsDone(id) > 0; })
        .map(function (id) { return { name: nameOf(id), done: lessonsDone(id), of: courses[id].lessons.length }; }),
      recent: Object.keys(when).filter(function (k) { var p = k.split(":"); return isRecent(p[0], +p[1]); })
        .map(function (k) {
          var p = k.split(":"), u = courses[p[0]].lessons.find(function (x) { return x.n === +p[1]; });
          return { date: when[k], course: nameOf(p[0]), lesson: +p[1], title: (u && u.title) || "" };
        }).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; }),
      questions: out
    };
  }

  root.MusicQuiz = { pick: pick, text: text };
  if (typeof module !== "undefined" && module.exports) module.exports = root.MusicQuiz;
})(typeof self !== "undefined" ? self : globalThis);
