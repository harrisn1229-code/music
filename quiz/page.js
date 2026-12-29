/* The frame around the pages Claude Duet reads (quiz/, agenda/): the account, the sign-in form, and
   small helpers for writing plain text. These pages only ever read. They load the account's saved
   documents themselves and never write one, and they leave out shared/settings.js on purpose, so
   opening them is not counted by the Practice Log.

     MusicPage.start({ docs: ["school"], optional: ["log"], prepare: async (docs) => {}, draw: (docs) => {} })

   Options are in the address after #, so nothing about the musician is sent to the server. All pages
   take day=YYYY-MM-DD and tz=America/Los_Angeles. */
(function () {
  "use strict";
  var out = document.getElementById("out"), docs = null, loading = null, page = null;

  function hash() { return new URLSearchParams(location.hash.slice(1)); }
  /* Duet's browser runs on a server whose clock is on UTC, where a Portland evening is already
     tomorrow. So UTC is taken to mean "not told" and read as Pacific, which is where Music is used;
     any real browser's own zone is kept, and tz= settles it either way. */
  function zone(h) {
    var z = h.get("tz") || Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    try { new Intl.DateTimeFormat("en", { timeZone: z }); } catch (e) { z = ""; }
    return !z || /^(Etc\/)?(UTC|GMT|UCT|Universal|Zulu)$/i.test(z) ? "America/Los_Angeles" : z;
  }
  function iso(ms, z) { return new Intl.DateTimeFormat("en-CA", { timeZone: z, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms)); }
  function day(h) { var d = h.get("day") || ""; return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : iso(Date.now(), zone(h)); }

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function button(text, act) { var b = el("button", "", text); b.type = "button"; b.addEventListener("click", act); return b; }
  function put(parts) { out.replaceChildren.apply(out, [].concat(parts)); }
  function title(t) { document.getElementById("title").textContent = t; }
  // A heading and its lines, added to `parts` only if there are any.
  function list(parts, head, rows) {
    if (!rows.length) return;
    var u = el("ul"); rows.forEach(function (t) { u.append(el("li", "", t)); });
    parts.push(el("h2", "", head), u);
  }

  function signIn(message) {
    var f = el("form", "card"), err = el("p", "m", message || "");
    function field(name, type, auto) {
      var l = el("label", "", name), i = document.createElement("input");
      i.type = type; i.name = type; i.autocomplete = auto; i.required = true; l.append(i); f.append(l); return i;
    }
    var email = field("Email", "email", "username"), pw = field("Password", "password", "current-password"), b = el("button", "", "Sign in");
    b.type = "submit"; f.append(b, err);
    f.addEventListener("submit", async function (e) {
      e.preventDefault(); b.disabled = true; err.textContent = "";
      try { await MusicCloud.signIn(email.value, pw.value); run(); }
      catch (x) { err.textContent = x.message; b.disabled = false; }
    });
    put([el("h2", "", "Sign in to Music"), f]);
  }

  async function run() {
    if (!self.MusicCloud || !MusicCloud.configured) return put(el("p", "m", "Accounts aren't set up for this copy of Music."));
    await MusicCloud.ready;
    if (!MusicCloud.user()) { docs = null; return signIn(navigator.onLine === false ? "You're offline." : ""); }
    if (loading) return loading;
    put(el("p", "m", "Loading"));
    loading = (async function () {
      try {
        var want = page.docs || [], extra = page.optional || [], d = {};
        await Promise.all(want.map(async function (k) { d[k] = await MusicCloud.load(k); })
          .concat(extra.map(async function (k) { d[k] = await MusicCloud.load(k).catch(function () { return null; }); })));
        if (page.prepare) await page.prepare(d);
        docs = d;
        page.draw(docs);
      } catch (e) { put([el("p", "m", (e && e.message) || "Couldn't load."), button("Try again", run)]); }
      loading = null;
    })();
    return loading;
  }

  self.MusicPage = {
    hash: hash, zone: zone, iso: iso, day: day, el: el, button: button, put: put, title: title, list: list,
    start: function (p) {
      page = p;
      addEventListener("hashchange", function () { if (docs) { if (page.again) run(); else page.draw(docs); } });
      return run();
    }
  };
})();
