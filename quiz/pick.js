/* Daily quiz: which questions to ask today, worked out from what has been finished in School.
   Pure (no page, no network, nothing saved), so it can be tested in Node.

     MusicQuiz.pick(curriculum, progress, log, "2026-12-29", 5)
       -> { day, courses: [{name, done, of}], recent: [{date, course, lesson, title}], questions: [...] }

   The rules follow School's own (school-src/.../app.js):
   - Only finished work: a concept whose lesson is done, or one whose quiz has been taken, in a course
     that is enrolled or completed. A course put down goes quiet here too.
   - Test questions come only from tests already sat, so nothing ahead is given away.
   - A quiz rated Automatic is retired in School; here it is asked only when nothing else is left.
   - Questions that need sound or a picture are left out: the quiz is read as text.

   Each day takes up to 2 from lessons finished in the last week, up to 2 weak ones (missed on a test,
   or last rated Rusty or Forgot) and fills up with review. The choice depends only on the date and the
   progress, so opening the page again on the same day gives the same quiz, and each pool is walked
   from end to end before anything comes round again. */
(function (root) {
  "use strict";
  var WEEK = 7;

  function dayNum(iso) { var p = String(iso).split("-").map(Number); return Math.round(Date.UTC(p[0], (p[1] || 1) - 1, p[2] || 1) / 864e5); }
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function localIso(ms) { var d = new Date(ms); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }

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
  function turn(list, day, take) {
    if (!list.length || take < 1) return [];
    var sorted = list.slice().sort(function (a, b) { return hash(a.key) - hash(b.key) || (a.key < b.key ? -1 : 1); });
    var start = (day * take) % sorted.length, out = [];
    for (var i = 0; i < Math.min(take, sorted.length); i++) out.push(sorted[(start + i) % sorted.length]);
    return out;
  }

  function pick(C, P, log, today, want) {
    P = P || {}; want = want || 5;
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
        if (m) note(byName[m[1]], +m[2], localIso(e.end || e.t));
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
    var ask = function (id) {
      var c = concepts[id], ways = needsMedia(c.q) || needsMedia(c.a) ? [] : [{ q: text(c.q), a: text(c.a), why: text(c.why) }];
      ways = ways.concat(sat[id] || []);
      return ways.length ? ways[(day + hash(id)) % ways.length] : null;
    };

    var fresh = [], weak = [], review = [], retired = [];
    Object.keys(concepts).forEach(function (id) {
      var c = concepts[id], s = pk[id] || {}, rating = s.sr_last_rating === "nailed" ? "automatic" : s.sr_last_rating || "";
      if (!active(c.course) || !(c.lesson <= lessonsDone(c.course) || rating)) return;
      var way = ask(id); if (!way) return;
      var item = { key: id, concept: id, name: c.short, course: nameOf(c.course), lesson: c.lesson, q: way.q, a: way.a, why: way.why, rating: rating, last: s.last_practiced || "" };
      if (s.status === "retired") { item.from = "review"; retired.push(item); }
      else if (rating === "rusty" || rating === "forgot") { item.from = rating; weak.push(item); }
      else if (isRecent(c.course, c.lesson)) { item.from = "new"; fresh.push(item); }
      else { item.from = "review"; review.push(item); }
    });
    Object.keys(misses).forEach(function (k) {
      var m = misses[k] || {}, id = idOf[m.concept], c = concepts[id], p = papers[m.test];
      var pq = p && p.qs.find(function (q) { return q.n === m.n; });
      if (m.cleared || !m.q || !m.a || (c && !active(c.course)) || (pq && (pq.audio || needsMedia(pq.q)))) return;
      weak.push({ key: "miss:" + k, concept: id || "", name: c ? c.short : "", course: c ? nameOf(c.course) : p ? nameOf(p.course) : "", lesson: c ? c.lesson : (p && p.lesson) || null,
        q: text(m.q), a: text(m.a), why: text(m.why), rating: "", last: "", from: "missed" });
    });

    var out = [], used = {};
    var add = function (list, take) {
      var left = list.filter(function (x) { return !used[x.key] && !(x.concept && used[x.concept]); });
      turn(left, day, Math.min(take, want - out.length)).forEach(function (x) {
        if (out.length >= want || used[x.key] || (x.concept && used[x.concept])) return;
        used[x.key] = 1; if (x.concept) used[x.concept] = 1; out.push(x);
      });
    };
    add(fresh, 2); add(weak, 2); add(review, want);
    // Short of a full quiz: whatever is left, retired ones last. Twice, as one turn can drop repeats.
    [weak, fresh, review, retired].forEach(function (l) { add(l, want); add(l, want); });

    return {
      day: today,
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

  root.MusicQuiz = { pick: pick, text: text, localIso: localIso };
  if (typeof module !== "undefined" && module.exports) module.exports = root.MusicQuiz;
})(typeof self !== "undefined" ? self : globalThis);
