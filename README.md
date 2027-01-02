# Music

One music app with several tools inside it. Open Music, pick a tool. Along the bottom of the
home screen and School is a bar of four tabs: Home (a week card, then the tools in two sections: Apps, then Tools),
School, Calendar and Library (Songs, Reference, then Bookshelf).

Live at <https://harrisn1229-code.github.io/music/> (GitHub Pages, deployed from
`main`).

| Tool | Folder | What it does |
| --- | --- | --- |
| Calendar (Activity) | `calendar/` | The Practice Log: time spent in each tool and what was done, recorded on its own (no timers to start), in the home screen's Calendar tab. `log/` only forwards old links there |
| Calendar (Schedule) | `calendar/` | School, practice and your own events on one calendar: a year of months, months at three densities, list, agenda, day, 3 days, week; tap or drag to change a date or time |
| Plan | `calendar/plan.js`, `calendar/focus.js` | The week's practice as a checklist (Guitar, Production, School, Bass, Piano by day), ticked off by the Practice Log, on the Calendar's Schedule; type what you're working on and it suggests drills, lessons and more from School and Library |
| Timer | `timer/` | Pomodoro, timer and stopwatch for time outside the other tools (production sessions), and time added by hand; logs to the Practice Log by activity. No tile: opened from the Calendar tab |
| Originals | `originals/` | Your own songs: ideas, lyrics, a notes thread, Barline charts filed in Originals, and mix sheets built from the vault (a line in the Library tab) |
| Scratchpad | `scratchpad/` | A daily brain dump; the assistant sorts it into piles and sends song ideas on to Originals |
| Barline | `barline/` | Chord charts with a click track; a Theory tab breaks down the progression (key, Roman numerals, what each section does) on the device |
| Note Cards | `note-cards/` | Flashcards for keys, modes, arpeggios, triads and 7th chords, plus scale degrees, intervals and progressions on the neck; timed, so how fast you know one is its grade |
| Library | `library/` | No tile of its own: its shelves (Modes, Chords, Arpeggios, Chains, Drills, My files) are each a line in the Library tab's menu |
| Bookshelf | `library/books.html`, `library/books/` | Books written from School's classes and the notes, read a chapter at a time; each book is a line in the Library tab's Bookshelf section. Printed as PDFs (a part or the whole book), whose page numbers School shows on every course and lesson |
| School | `school/` | The curriculum and your progress: classes, lessons, quizzes and tests |
| Melody & Harmony | `melody/` | Melodies over your chords, a second voice in thirds, sixths or counterpoint, and a progressions routine (T / PD / D / SD) in every key |
| Ear Training | `ear/` | Scale degrees over a drone: degrees, melodies, singing and hands-free listening |
| Tuner | `tuner/` | Microphone tuner for guitar, bass and ukulele, with reference tones |
| Metronome | `metronome/` | Click with accents, subdivisions, swing, speed trainer, gap click, presets, and Library's drills to practise with it |
| Transcribe | `playalong/` | Photograph sheet music or tab; Claude reads it once, then it plays back with a moving cursor, click, count-in, loop and tempo control |
| Voice Memos | `memos/` | Record yourself playing and listen back: waveform, slow-down, loop, share |
| Looper | `looper/` | A loop pedal: record a loop, trim it to time, layer parts on top (overdubs), export the mix |
| Multitrack | `multitrack/` | A four or eight track recorder in one window: overdub, punch in, loop a section, merge tracks and mix, with a channel strip on every track, one echo and spring reverb, and no undo |
| Circle of Fifths | `circle/` | The circle with key signatures, scales, diatonic chords and common progressions in any key |

Everything runs in the browser and is saved on the device. Three optional
things reach outside it, each only when you turn it on: a Music account (sync
for every tool), Claude (Barline's assistant, School's test marking), and the
older GitHub sync on devices that have not signed in yet.

## What's in here

```
index.html             Home screen: one app icon per tool, in the sections of apps.js, and its Calendar and Library tabs (Library is a plain menu, one line per shelf)
calendar/              The home screen's Calendar tab (app.js, views.js, plan.js, focus.js, events.js, app.css), loaded into index.html
apps.js                The list of tools (read by the home screen and by sw.js)
sw.js                  Service worker: keeps every file available offline
manifest.webmanifest   Name, icon and shortcuts for the installed app
icon*.png, icon.svg    Music's own icon
fonts/                 Big Shoulders Display, the home screen's headline typeface
shared/theory.js       Music theory used by Note Cards and Library
shared/account.js      The one GitHub connection every tool syncs with
shared/ai.js           The one Claude connection (your Anthropic API key) every tool uses
shared/assistant.js    The one AI assistant: a sheet opened from the home screen and every tool's top bar
shared/log.js          The practice log: loaded by settings.js on every page, counts time and records what was done
shared/timer.js        The Timer's clock: loaded by settings.js on every page, so a running timer shows and finishes anywhere
shared/songs.js        Songs and their recordings: connects what Voice Memos, Looper and Multitrack record to a song kept elsewhere
shared/tabbar.js       The bar along the bottom (Home, School, Calendar, Library), on every page
shared/cloud.js        The one email account: sign-in, saved data, private files
shared/cloud-config.js Which Supabase project the account lives in (empty = no accounts)
shared/vendor/         The Supabase browser library, and marked (Markdown for Library's chain notes)
cloud/setup.sql        One-time database setup for accounts
cloud/widget.sql       The iPhone garden widget's read-only way in (see Widget)
barline/               Barline, self-contained
note-cards/            Note Cards (reads shared/theory.js)
library/               Library (reads shared/theory.js; chains.json is built from the vault); books.html, books.js and books/ are Bookshelf; books/pdf/ the printed books (build-pdfs.py, fonts in print-fonts/)
ear/                   Ear Training (index.html, app.js, app.css; synthesizes all its sound)
melody/                Melody & Harmony (index.html, app.js, app.css; gen.js, harmony.js, learn.js and prog.js are pure; routine.js is the Progressions page; sound from playalong/samples.js)
tuner/                 Tuner (index.html, app.js, app.css; pitch detection in the browser)
metronome/             Metronome (index.html, app.js, app.css; look-ahead Web Audio scheduler; drills.js reads Library's drills)
timer/                 Timer (index.html, app.js, app.css; the timing itself is shared/timer.js)
playalong/             Transcribe, formerly Play Along (index.html, app.css and score/store/engine/transcribe/views/abc/viz/app/lists/notebook/sync/fix .js; samples, importer; photos in IndexedDB, scores in localStorage)
memos/                 Voice Memos (index.html, app.js, app.css; recordings kept in IndexedDB on the device)
looper/                Looper (index.html, app.js, app.css; engine.js, dsp.js, worklet.js; loops kept in IndexedDB on the device)
multitrack/            Multitrack (index.html, app.js, app.css, engine.js; tape.js, dsp.js and machine.js are the sound, run by worklet.js live and render.js in the background; store.js, files.js; songs kept in IndexedDB on the device)
circle/                Circle of Fifths (index.html, app.js, app.css; reads shared/theory.js)
originals/             Originals (index.html, app.js, app.css; owns the assistant's Originals tools); mixes.js is its mix sheets, built from the vault by build-mixes.py
scratchpad/            Scratchpad (index.html, app.js, app.css; owns the assistant's Scratchpad tools)
quiz/                  Daily quiz (index.html, pick.js): today's questions from what School says is finished, for Claude Duet to ask
agenda/                Agenda (index.html, agenda.js): a day of the Calendar as plain text, for Claude Duet to remind from
school/                School as built by school-src/'s build. Do not edit by hand.
school-src/            School's source: lesson notes, app code, the build (see School)
```

Each tool is a single `index.html` in its own folder. The home screen only
links to them and reads their saved data to show a small preview (last chart
edited, how the rated cards split, recent lookups). It never writes to it.

`shared/theory.js` holds the note spelling, modes, chord qualities, inversions,
voicings and guitar shapes. Note Cards drills it and Library looks it up, so a
change there shows up in both. Card keys built there are how Note Cards stores
ratings, so do not change how a key is built.

## Adding a tool

1. Put it in its own folder, e.g. `ear-training/`, with an `index.html`.
2. In that page:
   - link the shared install files:
     `<link rel="manifest" href="../manifest.webmanifest">` and
     `<link rel="apple-touch-icon" href="../apple-touch-icon.png">`;
   - register the shared service worker: `navigator.serviceWorker.register("../sw.js")`
     (do not give the tool a service worker or manifest of its own);
   - add a Home button that links to `../`;
   - save data under keys that start with the tool's name (`ear-training:…`)
     so tools never overwrite each other;
   - if it syncs, load `../shared/account.js` and use `MusicAccount` for the
     token instead of keeping its own (see Sync between devices).
3. Add an entry to `apps.js` (name, color, icon, the section its tile goes in, and every file the
   tool needs). The home screen shows the icon and the name, nothing else, grouped by `sections`:
   Apps and Tools on Home; Songs and Reference, drawn on the Library tab (`tab: "library"`).
   Within a section tiles follow its `order`, then the order of the list. `home: false` keeps a
   tool off the home screen (School is in the tab bar) while it is still saved offline and synced. Files used by more than
   one tool go in `shared/` and are listed under `shared` in `apps.js`.
4. Raise `version` in `apps.js`.
5. Optional: add a shortcut for it in `manifest.webmanifest`.

## Tabs

The bar along the bottom (`shared/tabbar.js`) is on every page: the home screen and School's page
(`data-tab`), and every tool (`data-app`, at the end of its `<body>`), where the tab it was opened from
is lit and every tab is a plain link. A tool's own fixed or sticky bottom bars sit on top of it at
`bottom: var(--tabbar-h, 0px)` and leave the home-indicator padding to it via
`var(--dock-safe, env(safe-area-inset-bottom, 0px))`; toasts add `var(--tabbar-h, …)` to their offset. Home, Calendar and Library are
views of the home page, switched in place; School is its own page (`school/`), so its tab is a link, and School's
Calendar tab links to `../#tab=calendar` (Calendar in whichever view was used last) and its Library
tab to `../#library`. Library is a plain menu (one line per item, no icons), in three sections: Songs (Originals, Covers),
Reference (Circle of Fifths and Library's shelves) and Bookshelf (one line per book). A tool's Home button is a plain link to `../`; the home
page brings you back to the tab whose tile or line opened it (noted for that one return in `sessionStorage`). The bar
carries its own colours and draws nothing inside a frame. Every page with it must run edge to edge
(`viewport-fit=cover` in its viewport tag), or the bar loses its strip over the phone's home
indicator there and shrinks when you switch to that tab. School has no tile on Home (`home: false`
in `apps.js`) and no home button in its header; the bar is the way between them. `library.html`
(the Library shelves) is built without it.

## Printed books

Bookshelf's books print as PDFs in `library/books/pdf/`: each whole book, and each part on its own
(a part is a School course in a class book). They are made, not printed by the browser, so the page
numbers are the same everywhere and School can cite them: every course shows its book, part and
pages (with a Print link for that part), every lesson its chapter and pages. Page 1 is the title
page, so a range School gives is also the range to print from the whole-book PDF.

```
python3 library/build-pdfs.py
```

lays each book out (`MusicBookPrint.layout` in `library/books.js`, the print styles in
`library/books.html`, fonts from `library/print-fonts/`), prints it with Chromium to Letter, reads
where every part and chapter landed from the PDF's outline, stamps the page numbers, and writes
`library/books/pages.js`. When any page moved it rebuilds School too and names the books whose pages
moved (copies printed before no longer match). Run it after `build-books.py` whenever a book
changes, and after any change to the print layout or fonts. The same input gives the same PDFs.

## School

School's source lives in this repo too, in `school-src/`: the lesson notes
(`school-src/00 Human/20 Music/School & Content/`), the app's code
(`school-src/Machine/Scripts/school-artifact/`: `app.js`, `app.css`, `app-shell/`) and the build.
`school/` is what the build writes, so change School in `school-src/` and rebuild, never in
`school/` by hand. From the root of this repo:

```
python3 school-src/Machine/Scripts/school-artifact/build.py
```

then commit the source and the rebuilt `school/` together. `school-src/CLAUDE.md` has the rules
that come with it, the main one being that nothing licensed or personal goes in (this repo is
public; `school-src/.gitignore` lists the known paths). Until 2026-11-25 the source was its own
repo, `music-school`; it was moved in here unchanged (a rebuild from it matched `school/` exactly).

It is much bigger than the other tools (the whole curriculum and a book of scans), so it is the
one exception to "no service worker of its own": `school/sw.js` looks after `school/` and updates
file by file. `apps.js` says so with `worker: "sw.js"`; Music's worker then leaves that folder
alone, and the home screen starts School's worker in the background so School is saved for
offline use as well. School does not need `version` raised when only `school/` changes.

School's Overview no longer shows its calendar or its Schedule timeline: both are the home
screen's Calendar tab now. In the app School draws those two sections only
in its bridge copy, the out-of-sight one the Calendar tab opens to read the term and the schedule
from (`overview()` in `app.js`); the old single-file artifact page still shows them. School's
Overview is the week band and Today.

## Daily quiz

`quiz/` is a page for Claude Duet rather than a tool: Nate gets a quiz in Duet each day on what he has
finished in School (2026-12-28). It has no tile and is not in `apps.js`, since it needs a connection and a
signed-in account. Duet's own browser is signed in to Music and opens `quiz/#day=YYYY-MM-DD&answers`;
without `answers` the page hides them behind a button.

More quizzes can be asked for at any time (Nate, 2026-12-28), in Duet or with the page's own Another quiz
button: `set=2`, `3`… is a further quiz for the same day that leaves out what the earlier sets asked;
`about=cadences` keeps to a class, course, lesson or concept; `only=new` or `only=weak`; `n=10` for length.
All go in the same `#` part and combine.

- **It only reads.** It loads the account's `school` document (and `log`, for the dates lessons were
  finished) and never saves, so a browser that has never run School cannot push stale progress. It does not
  load `shared/settings.js`, so opening it is not logged as practice. Answers given in Duet do not change
  School's ratings or due dates.
- **`pick.js`** chooses the questions (five by default) from the date, those options and the progress alone (same address, same quiz): up to two
  from lessons finished in the last week, up to two weak ones (missed on a test, or rated Rusty or Forgot),
  the rest review. Only finished lessons of enrolled or completed courses; test questions only from tests
  already sat; nothing that needs sound or a picture; quizzes retired as Automatic only if nothing else is left.
- Its Practice Log dates come from School's "Course · Lesson 2 done" line (`completeLesson` in School's
  `app.js`) and from passed lesson tests. If that line's wording changes, change it in `pick.js` too.

## Agenda

`agenda/` is the Calendar for Claude Duet, so it can send reminders (Nate, 2026-12-28): one day as plain
text, with the practice blocks and how much of each is done, your own events, what School has due, what is overdue or
still open, tomorrow, the next 7 days, and the week by kind. Like Daily quiz it has no tile, is not in
`apps.js`, and uses the same sign-in in Duet's browser. `agenda/#day=YYYY-MM-DD` is another day.

- **It works nothing out itself.** Practice is `MusicPlan.week` (`calendar/plan.js`) on the account's `plan`
  and `log`; your own events and times are `MusicEvents.on` (`calendar/events.js`) on `calendar`; School is `MusicCalendar.readSchool` (`calendar/app.js`), the Calendar's own reading.
- **It never writes.** Opening School normally saves to the account as it starts, and from a browser that
  is hours behind that would set newer progress from the phone aside. So School is opened as a peek copy,
  `school/index.html?bridge=1&peek=1`: School's `boot.js` gives it the account's progress in memory only
  (`parent.MusicPeek`), and `shared/cloud.js` never signs in on a page with `peek=1`.
- **Whose day it is.** Duet's browser runs on UTC. `quiz/page.js` reads UTC as Pacific (`tz=` overrides),
  sets `MUSIC_DAY` for the two calendar files, and the log's times are moved to that zone first.
- It shows what has reached the account: practice logged on a phone counts once Music's home screen or
  Calendar has synced it.

`quiz/page.js` and `quiz/page.css` are the frame both pages share: the account, the sign-in form, the look.

## Widget

Nate's iPhone widget is a garden with a flower for everything on the Calendar that day: practice blocks,
your own events, and what School has due, one flower a kind ("2 quizzes"). It is a Claude widget, so its code
is not in this repo; this is Music's half of it (Nate, 2026-12-28).

- **What it gets.** `calendar/widget.js` keeps the account's `widget` document: for yesterday and the next
  14 days, each flower's name and whether it is done. No times, minutes or School titles. It is written when
  the plan, the log, your events or School's reading change, once other devices' practice has come in.
- **When.** The home page writes it, so practice counts there once Music's Home or Calendar has been opened after
  it. If School's progress changed since the Calendar last read it, Home reads School once, out of sight.
- **How it is reached.** A widget can't sign in. `cloud/widget.sql` adds feeds: a random id that stands for an
  account, and a function, `widget_days`, that gives whoever has the id those days and nothing else, read only.
  An account with no feed can't be reached this way. The id is private: never commit it.
- A flower tapped on the phone blooms there only; the Calendar is not told.

## Calendar

The home screen's second tab (listed under `tabs` in `apps.js` so it is kept offline). Two sides, switched
under the heading and remembered in `calendar:prefs`: **Schedule** and **Activity** (`#calendar`, `#activity`;
`#calendar=YYYY-MM-DD` opens that week, `#timeline` the agenda). Times are written short everywhere in the tab:
minutes under an hour, then hours to one decimal (45m, 1.5h).

| File | |
|---|---|
| `calendar/app.js` | the tab: reads School and the Practice Log, gathers either into events, taps, the sheet, drag, undo, Activity's totals |
| `calendar/views.js` | lays events out: the months, year, list, agenda and hours; knows nothing about where they come from |
| `calendar/plan.js`, `focus.js` | the practice week (see Plan) |
| `calendar/events.js` | your own events and readings, and times given to School's items |
| `calendar/widget.js` | what is on, by name, for the iPhone widget (see Widget) |

**Schedule** works like the calendar on an iPhone (Nate, 2026-12-29, from his screenshots), in Music's own
look: levels you go down into by tapping and back up from with the button at the top left (Year, a month, a
day). The tab fills the screen with its own bar in place of Home's (`html.cal-on`), and only `.cal-body` scrolls.

| View | |
|---|---|
| Compact, Stacked, Details | months that run on into each other, with dots, bars or titles under each day |
| List | one month, and the day picked under it (beside it on a computer); swipe for another month |
| Agenda | day by day, only the days with something on them; Completed at the end (once the Timeline tab) |
| Day, 3 days, Week | the hours, under a row for what has no time; Day has its week along the top |
| Year | twelve small months, year after year; tap one to open it |

The menu at the top right picks one and it is remembered; until then a phone opens on List and a computer on
Details. **Search** looks through School, your own events and the week's practice. Over the foot of the
calendar: **Today**, what is **overdue** (the red number, only when there is some) and the week's **practice**
by kind, with Edit plan. School and practice look different everywhere, whatever their colour (`look` on an
event): School is filled in the subject's colour with a cap, practice is pale with a ring that is ticked when
done, your own events are pale with an edge; as dots, a square, a ring and a disc. Practice missed in weeks gone
by is left out.

Three years of days are laid out at once and their heights never change; what is on them is filled in for the
months near the screen (`monthsFill`, `REV`). Later months are added as the end comes near, earlier ones only
once the scroll has come to rest, because adding above a moving page stops it on an iPhone.

- **Tap** something for its sheet: open it, tick it, change its date, time and length. On a phone a tap in
  a month opens the day. **+**, or a tap on an empty hour, adds an Event, a **Read** (tied to a Bookshelf book,
  which it opens) or a practice block. Events can repeat; each day is ticked, skipped or moved by itself.
- **Drag** to another day, onto the hours (sets a time, by the quarter hour) or back to the row above them
  (takes it off). Held at the top or bottom of a month it scrolls on. A finger holds first. Swiping sideways goes to the next days.
- **Lessons:** Move later lessons too shifts the rest of the course by as many days. Moving one onto or past
  the next takes the rest along by itself, so lessons never end up out of order.
- **Overdue** opens the list, with **Start over from today** to give everything unfinished a new date (see
  School's dates).
- Every change shows a line with **Undo**.
- Your own events and times are saved under `calendar:events:v1`, and in the account as `calendar`, merged
  item by item. A practice block's time is in the plan (`at`), for one week or every week.

**Activity** is the same calendar with the Practice Log on it (Nate, 2026-12-28; once a page of its own, `log/`
now only forwards to `../#activity`, and `log/#day=YYYY-MM-DD` to `../#activity=YYYY-MM-DD`, that day). Every view,
gesture and button is Schedule's, and switching keeps the view, the day and the place on screen. In the months
each day has a line per tool with its time, and is shaded by how long was practiced (under 15 minutes, 30, an
hour, more), in Year too; in List, Agenda and the hours each session is where it happened. The Agenda goes back in
time. Tap a session for what was done in it and Delete (tap twice); a Timer line opens in the Timer to change or
delete (`timer/#edit=<id>&back=calendar`). + adds time by hand, and a tap on an hour gone by adds it there
(`timer/#add&day=YYYY-MM-DD&at=HH:MM&back=calendar`); either way closing the Timer comes back here.

**Its totals** are a panel at the foot of the calendar, pulled up or tapped open, and always open beside it on a
wide screen (`totals()`; `WIDE` in `app.js` and the same query in `app.css`). They add up what is on screen, and
follow it as it scrolls, or a span picked there until the view changes: Day, Week, Month, Year, **All**, or
**Range** (tap the first day, then the last, in any view, across months). For that span:

- the total, the daily average (over the days of it that have happened) or, for a day, its number of
  sessions, and the streak (days in a row with 5 minutes or more, today not yet counted against it);
- a chart that fits: a day's timeline midnight to midnight; a bar per day stacked by tool (up to 62 days), per
  month for a year, per week over longer ranges; and for All, half a year or more of squares, Sunday at the
  top. Tapping one opens that day, week or month on the calendar;
- By tool, and Timed (the Timer's blocks by activity, whole blocks): every bar's track is the same
  length (the time has a fixed column beside it) and fills by how much;
- for All and Range, the sessions, newest first.

With an account it merges with the account (`MusicLog.sync`) when Activity opens and at most every 5
minutes after; the home screen's Sync now does the same, right there (`sync.here` on the `log` entry
in `apps.js`, which is otherwise only the forwarding page).

School works out its own schedule, so the Calendar asks School instead of doing it a second time:
it opens `school/index.html?bridge=1#overview` out of sight (School's bridge mode: no history, no
change to the page School reopens on, never counted by the Practice Log) and reads what the Overview
draws, the same contract School's Google Calendar sync relies on: Schedule rows
`.tl > .tl-d[data-date]` and their chips (kind and key from the chip's data attributes, `open through` from a
lane's title), the Overdue band `.tl > .tl-late`, Completed lessons `.tl-done .tl-drow`, and the term
from the month grids `.cal .cmo` (in-term days are `.in`), which School draws only in that bridge copy. The
result is kept under `calendar:school` and read again when `school:progress` changes, on a new day or after
3 hours. The copy stays open while the tab is up and is read again each time it redraws.

### School's dates

School places lessons by itself and dates homework, quizzes and tests from them (due the day before the next
lesson). `P.dates` in School's progress holds the exceptions (`lesson:01:3`, `homework:…`, `test:…`, `start:05`,
`quiz:…`, `ext:…` → a day); `setDay` in School's `app.js` describes them. The Calendar changes them through
`SchoolDates` on its bridge copy:

- `move(key, day, following)`; `restore(now())` undoes it.
- `startOver()`: nothing overdue, everything unfinished ahead. What is still owed on lessons already passed comes
  first, a lesson every other day; then the lessons to come, on the course's weekdays or at the usual pace;
  piled-up reviews come back three a day, the shakiest first. The term restarts this week. No rating, tick or
  result changes. Starting or resuming a course deals its lessons from today the same way.
- `settled()` is awaited first, so a change is made on the account's latest progress.

School no longer saves when it only re-dates quizzes on opening (`reconcileQuietly`). It used to, which let a
device that was behind overwrite newer progress from another one.

### Plan

The week's practice, as a checklist the Practice Log ticks off on its own (`calendar/plan.js`,
`MusicPlan`). Drawn on the Schedule with everything else (struck through when done, outlined when missed
this week), with the week's totals by kind under it. The week's totals are same-length
bars filling toward each kind's target, with done/target beside them (`1.5/6h`).

- **Edit plan** opens on the week being looked at (Week), Monday to Sunday with dates and arrows to
  other weeks: change a block's kind or length for that week alone, take it off that week (it stays
  greyed out with Add back) or add one. Reset to the default week (shown once the week has changes)
  undoes them; hand ticks stay.
- **The default week** is set on Edit plan's Default side: for each weekday, blocks of a kind
  (Guitar, Production, School, Bass, Piano) and a length. It starts as 17 hours, Guitar and
  Production 6 each. Weeks run Monday to Sunday, so the weekend can catch up.
- **This week only:** tap a block to open the Timer on its activity (School opens School), tick it
  by hand, skip it, give it a time or move it (to another week too); + adds a block. A time and length can
  be for this week or for every week. Reset
  week (shown once a week has changes) puts the default back, keeping hand ticks.
- **What fills a block:** the Timer's blocks by activity (Production, Mixing and Songwriting are
  Production); School and Ear Training count as School; Originals, Scratchpad, Barline and Multitrack as Production;
  the Metronome as the instrument picked at its top (Guitar | Bass | Piano), its time in a session
  shared out by how long it played on each (logged stretches carry `inst`); every other tool as
  Guitar. Bass and Piano also fill from the Timer (tapping one of those blocks opens the Timer on
  it, and tools used while it runs are held by the block). The Calendar's own Playing switch was
  taken out (2026-12-04); the Metronome's switch replaced it where it mattered. Time tools counted while a Timer block ran is left out, as the block holds it. A day's
  blocks fill from that day's time first; time past them, from any day of the week, fills blocks
  of the same kind missed on days already gone by (shown as caught up). Today and days to come are
  never filled by other days' time.
- Saved under `plan:v1`; signed in, it is also the account's `plan` document (the copy changed last
  wins), read when the Calendar opens and at most every 5 minutes. The Calendar's Schedule view also
  fetches other devices' practice (`MusicLog.sync`), so time logged on the Mac ticks the phone's list.
- The Timer takes `timer/#tag=Guitar` to pick an activity (not while a block runs).
- **The week card** sits at the top of Home (`MusicPlan.recapHtml`, drawn by `index.html`): Last week or This
  week (the pick is kept in `music:week`), the same same-length bars by kind and total as the Schedule
  view's week, what was missed grouped by kind (`Production Wed Fri`), and for last week how its total
  moved on the week before (▲/▼). Its body opens the Calendar's Schedule on that week
  (`#calendar=<Monday>`). Its header row (switch, total, chevron) folds the card; the state is kept in `music:weekcard` (default open). Home draws it once the log has loaded, again when the log or plan changes,
  and signed in it syncs the log (at most every 5 minutes) and pulls the plan.
- **Working on:** an opened block has a line for what you're working on in that kind (one per kind,
  kept until changed, shown under the block's name, saved in the plan). Under **Suggestions**, a fold at the foot of the
  block's sheet that stays as it was left (`sheetFoot`), as it is typed,
  `calendar/focus.js` (`MusicFocus`) lists what would help: Library's drills, routines, videos and
  methods, School's courses, lessons and concepts, Covers, production chains, your Originals, and the
  tools and reference shelves whose purpose matches ("rushing" finds the Metronome). The kind of block
  weighs in (a Guitar block puts guitar drills first). Each line opens where it lives. With an API key,
  Ask Claude sends the focus and the candidates to Claude, which picks up to six and says why.
  School's curriculum and the chains are boiled down once into a small index kept in Cache Storage
  (`plan-index`), built again when School's copy of the curriculum changes. The Calendar doesn't
  redraw while the line is being typed in.

### Library's shelves

School is just the curriculum and your progress. Covers, Drills (and every drill page), Tools,
My files and Ear training are Library's. They are built from the same notes as School, so they
run on the same engine opened in a second mode, `school/library.html`, which the Library tool's
front page links to; nothing is shipped twice. Each page sends the other's routes across: a
lesson's link to a drill opens it in Library, a drill's link to a course opens it in School.

The practice history (drill tempo logs) belongs to Library: `library:practice` on the device and
the `practice` document in the account, merged drill by drill. School's Hanon lessons log into
it too; School's own progress (`school:progress`) no longer holds it, and any copy found there (an
older device, an old backup) is folded in on load.

Library has no front page of its own (`library/` with no shelf opens the home screen's Library tab): each
shelf is its own line in that tab's Reference section (`shortcuts` in `apps.js`): Modes, Chords and Arpeggios (`library/#/modes`
etc.), Production chains, Drills and My files.
Each page's bar shows that shelf's name and icon, with Home. All of them, and School, share one look — School's
is `school/music-skin.css`, built from `school-src/Machine/Scripts/school-artifact/app-shell/music-skin.css`.

### Production chains

Library's Production chains shelf (`library/#/chains`) is every FX chain note in the vault: the
track, group, bus, send and master chains and the artist chains, searchable and filterable by
family and type, with a picks list kept on the device (`library:chain-picks:v1`). The notes stay in
the vault (`00 Human/20 Music/School & Content/Production/Chains/`); `library/chains.json` is built
from them, never edited by hand:

```
python3 library/build-chains.py ~/Documents/hyperion
```

Links between chain notes become links inside Library and `FX Chain System.md` becomes the shelf's
"How the chains fit together" page; links to any other vault note become plain text, and vault
paths are left out. Rebuild after editing a chain note, raise `version` in `apps.js`, and publish.

Plugin screenshots come from the vault too (`Production/Plugins/Images/`). Each chain step that
links a plugin note gets its screenshot under the heading, and each signal-chain step opens it.
The numbered (`.annotated.png`) version is used where there is one, so the ① ② ③ in the notes
match the badges, and the caption names them from the plugin note's Key Parameters table. The
build shrinks them to WebP in `library/plugins/` (needs Pillow: `pip3 install pillow`). They are
not saved for offline use up front; each is kept once it has been viewed. Screenshots that show
the wrong thing (a YouTube thumbnail, an empty device) are listed in `SKIP` in the build script
until they are re-shot.

### Bookshelf

Books to read, not look things up in: one per School class (Music Fundamentals, Reading & Rhythm, …
Jazz Harmony) and books on a topic (Guitar, Bass). The Library tab's Bookshelf section shows them
face-out on shelves, each with its own cover; a book opens `library/books.html#/<book>`, its cover and
contents, and `#/<book>/<n>` is a chapter. `#/` is the same shelves, with a search across every book.

- **Covers and shelves** are `library/covers.js`, shared by the home screen and Bookshelf: each book's
  cover is an SVG drawn there (a cloth colour, a line drawing of its subject, the title; `DESIGNS`, by
  book id), so a new book wants a design of its own there too, or it gets a plain one in its colour.
  The book being read wears a ribbon and a book in progress a reading strip along its foot. Shelves
  hold as many as fit (three on a phone).

- **The books** are Markdown, one file each in `library/books/` (`<id>.md`). `#` is a part (a course,
  in a class book), `##` a chapter (a lesson), `###` a section; what comes before the first part is
  the foreword. A class book marks each part `<!-- course: NN -->` and each chapter
  `<!-- lesson: NN.L -->`. Two callouts: a blockquote starting **Try it.** or **In short.** A fenced
  ```` ```abc ```` block is drawn as notation (Barline's abcjs). Frontmatter: `id`, `title`, `subtitle`,
  `shelf` (`classes` or `topics`) and, for a class book, `class`.
- **The index**: `python3 library/build-books.py` checks every book (no wikilinks, checkboxes or
  stray headings) and writes `library/books/index.js` (`self.MUSIC_BOOKS`), which the home screen and
  Bookshelf both load. Run it after adding or changing a book, then raise `version` in `apps.js`.
- **Where they came from**: the class books were written from School's own notes (the class, its
  courses, every concept card and the reference notes each lesson cites, in `school-src/`); the topic
  books from the vault's Guitar and Bass folders. They are written in their own words, like everything
  in this public repo: no lyrics, nothing copied from a method book or a video (Guitar Sight Reading is
  a companion to Leavitt's book, which stays out of the repo). When the notes change a lot, a book can
  be rewritten from them the same way.
- **Reading**: the place in each book (chapter and how far down it), the chapters finished (at the end
  of a chapter) and the text size and face (Book or Plain) are kept on the device under
  `library:books:v1`; with a Music account the `books` document follows you between devices, merged
  book by book (the newer place wins, finished chapters add up). The home screen's sync opens
  `library/books.html` out of sight for it (`sync.page` in `apps.js`).
- **Practice Log**: reading counts as time in Library like any of its pages; a chapter read for 45
  seconds is noted (`read`), and so is each chapter finished.
- **Offline**: the pages and the index are saved with the rest of Music; the books themselves are
  fetched and kept once Bookshelf has been opened.
- **The assistant** sees the chapter you are reading, so "explain this" or "quiz me on this chapter"
  works from any chapter.

## Claude

`shared/ai.js` is the one connection to Claude. The key is the musician's own Anthropic API key,
saved on the device under `music:aiKey` (never in a backup, never synced), and requests go
straight from the device to Anthropic. A key added in any tool works in all of them. A tool calls
`MusicAI.call({ system, messages, tools, tool_choice })`. For long answers, `stream: true` reads the reply as it is
written (with `onDelta` as it grows), so a request is never silent for minutes; the result has the same shape.

`shared/assistant.js` is the one assistant for the whole app (`MusicAssistant`). A page mounts it
with `MusicAssistant.mount({ app, button, context, tools })` and puts the sparkle button in its top
bar (any element with `data-assistant` opens it). `context()` says where the musician is; it is sent
in square brackets at the start of each message. The tools a page owns go in `tools` (Barline: the
chart tools; Originals and Scratchpad: their own tools; Ear Training: the feeling tools). From any other page the
assistant opens the owner in a hidden frame (`?bridge=1`, which shows nothing and opens no sheets)
and calls it with `postMessage`. A tool result may carry an `action` with plain-data `undo`
(handed back to the owner's `__undo`) and a `link` (`href` relative to the Music root). The theory,
stats and settings tools are in `assistant.js` itself. The conversation is kept in sessionStorage
so it follows the musician from tool to tool.

## Originals

Originals is the musician's own songs, a tool of its own (it used to be a shelf inside School). An
idea has a title, a status (spark, working, parked, done), key, tempo and feel, the idea, its
lyrics and a thread of notes. Any Barline chart in a folder called "Originals" is listed too, read
live from Barline's storage and opened in Barline. Saved under `originals:v1`; with an account it
syncs idea by idea. On first open it brings over the ideas from School's old board
(`school:progress` → `originals`, on the device and in the account), keeping their ids. The
assistant's tools: `list_originals`, `get_original`, `add_original_idea`, `update_original`
(`add_lyrics` and `add_note` append, so nothing written is lost).

### Mix sheets

A song's mix sheet is the mix as it stands: what each track does, its EQ and Strata settings and why,
what was measured, the open items and a change log. It is written in the vault, never in the app:
each note under `00 Human/20 Music/` with `type: mix-notes` in its front matter (its `song:` names the
original, like `"[[I would hate me now]]"`). `originals/mixes.js` is built from those notes, never
edited by hand:

```
python3 originals/build-mixes.py ~/Documents/hyperion
```

Originals lists every sheet under "Mix sheets" on the board, links it from the idea with the same
title (`#/m/<song>`), and draws it with marked. `get_original` hands it to the assistant as
`mix_sheet`. This repo is public, so the build leaves out any section whose heading starts with
"Appendix" (where the notes keep paths on the Mac and plug-in ids), turns wiki links into plain text,
and writes nothing if what is left still holds a Mac path, a local address or an email address.
Rebuild after editing a mix note, raise `version` in `apps.js`, and publish.

## Scratchpad

Scratchpad is a brain dump: type or dictate a note, save it, move on. A note is kept exactly as
written. Sorting splits it into pieces filed in piles (Song ideas, Lyrics, Chords & riffs, Practice,
Production, Gear, To do, Other). The Sort button asks the assistant to do it (`MusicAssistant.ask`):
it reads the unsorted notes (`list_scratch`), sends a new song idea to Originals (lyrics for a song already
there are added to it) and kept chords to a Barline chart in Originals, and files every piece with `sort_scratch`, noting where each
went. A note can also be filed by hand from its sheet. `add_scratch` lets the assistant jot a note
from anywhere in Music. Notes are saved under `scratchpad:v1`; with an account they sync note by
note (newest change wins, deletions kept as tombstones for 120 days).

## Practice Log

What it records is shown in the Calendar's Activity view (see Calendar). `shared/log.js` runs on every page in Music, because `shared/settings.js` (which every tool loads,
School included) loads it. Nothing has to be started:

- A tool's time counts while it is on screen and was touched in the last 8 minutes, or while it
  is making sound. A chart left open on the stand keeps counting while you play; a locked phone
  stops the clock. Hidden frames (the assistant's bridges, the home screen's sync, the Calendar's
  read of School) never count, and neither does the home screen (Calendar included).
- Time goes into sessions; moving between tools stays in one session, a 15-minute gap starts a
  new one.
- What was done comes from small calls in each tool: `MusicLog.playing(key, on, {text})` for
  sound (the metronome and Barline's click with their tempos, the tuner, Ear Training's drone and
  hands-free), `MusicLog.count(key, text, {unit, ok})` for cards rated and questions answered, and
  `MusicLog.event(key, text)` for charts opened, keys and lookups that stayed on screen. Drill
  tempos (`library:practice`) and the School page open for 30 seconds are picked up without
  School being changed.

Saved under `log:v1`; with an account the Calendar's Activity view merges it with the `log` document (sessions by
id, deletions kept). The assistant reads it with `practice_log`.

## Timer

It has no tile on Home (`home: false` in `apps.js`; Nate, 2026-12-21: he enters time from the Calendar tab). The
Calendar's + and the practice plan's blocks open it, and so does the pill of a running timer.

For time the other tools can't see: a production session in the DAW, practice away from the
phone, or a pomodoro around work in other tools. Three modes: Pomodoro (focus, break, a long break
every few rounds), Timer (a countdown) and Stopwatch. Each block is for an activity (Production,
Mixing, Songwriting, Guitar, Bass, Piano, or your own), picked from a row of chips.

- `shared/timer.js` does the timing, and `settings.js` loads it on every page. The run is saved as
  timestamps under `timer:run`, so it keeps time with the phone locked or the page closed. A running
  timer shows as a pill in the top bar of the home screen and every tool, and
  whichever page is open when a block runs out finishes it: a chime, a notification if turned on, the
  block logged, the pomodoro on to its break. A worker ticks once a second so a background tab on a
  computer finishes on time.
- Focus time is logged, breaks are not. A block goes into the log with `MusicLog.record` as one line
  ("Production · Pomodoro", 25m) with its activity in `tag`. Time other tools counted while it ran is
  left out of the Timer's share of the session (`covered`), so nothing is counted twice; the Calendar's
  Activity view's "Timed" card shows whole blocks by activity. Stretches under a minute are not logged.
- A block that ran out while nobody was looking is logged with the time it really ended, without a
  late chime, and a pomodoro never starts its next focus block on its own unless someone is there.
- After logging: Undo or Edit (length, when, activity, a note). Today's blocks are listed under the dial
  and can be edited or deleted. A stopwatch stopped after more than 3 hours asks how much to log.
- Add time (+ in the Timer's bar, or beside the Calendar's Schedule | Activity): time spent away from the phone, entered by
  hand with its length, day, start time, activity and note (`MusicTimer.add`). It goes into the session
  it falls in, or one of its own on that day, so it counts toward that day's total and streak. Tapping a
  Timer line in the Calendar's Activity view opens it in the Timer to change or delete (`timer/#edit=<id>&back=calendar`).
- Settings (`timer:prefs:v1`): pomodoro lengths and rounds, starting breaks / focus on their own,
  sound, keep the screen on (on by default, so a phone on the stand chimes), notifications, and the
  activity list. Tapping the time when stopped types its minutes.

## Melody & Harmony

Melody & Harmony (`melody/`; the folder and the `melody:` storage keys keep the old name) makes a short melody in a key and scale, plays it, and shows where it sits on the neck, for the exercise
of hearing a line and then playing it on guitar in one position, another position, another octave.

- Settings (kept in `melody:prefs`): key and scale (every entry of `MODES` and `SCALES` in `shared/theory.js`, or Random for either, re-rolled on each New),
  length (4 to 16 notes), rhythm (Even, Eighths, Mixed; always whole bars of 4/4), motion (Steps, Mixed, Leaps), range (1, 1½, 2 octaves, inside E3 to E5),
  tempo, sound (Guitar, Piano, Synth), and Chord start, End on 1, Drone, Count-in and Loop. Loop plays the melody, then a silent bar of the same length to echo it, and repeats.
- `gen.js` is pure (it also runs in node): `MelodyGen.generate({pc, semis, len, rhythm, motion, range, startChord, endRoot, seed})` walks the scale with weighted step sizes,
  never more than two equal notes in a row, a step back after a leap, no long leap into the last note. `MelodyGen.positions(midis)` lists the four-fret windows (frets 0 to 15, standard tuning)
  where every note fits, with a string and fret for each note.
- Notes are shown as chips, one per note and as wide as its slot, lit as they play: Hidden (dots), Degrees or Notes. Tapping a chip plays that note. Slow replays at 60% tempo.
- Sound: the guitar and piano sample packs (Transcribe's `PASamples`) get a per-instrument boost (guitar ×5, piano ×7) so they play as loud as the synth.
  An iPhone can leave the audio context stuck (suspended or interrupted after the lock screen, another app or a call, or "running" with a frozen clock);
  any tap that needs sound (Play, Replay, New, Random, a chip, a Learn example) checks, and a stuck context is closed and a fresh one made inside that tap.
  Notes, clicks and the drone never replace it mid-phrase.
- Neck (collapsed): position chips, the fretboard with the notes numbered in order (1, 3, 5 and 7 coloured like Library), Octave ↓ / ↑ (moves the melody 12 semitones when it stays on the neck, and replays),
  and a Played in checklist of ticks per position and octave version. The ticks reset on New.
- A star saves the melody (settings and the explicit notes) under `melody:saved`; Saved lists them and the last 20 generated (`melody:recent`). The current melody is `melody:current`.
- Chords mode (Scale | Chords at the top of the settings): the progression comes from typed chord symbols (`| Am7 | D7 | Gmaj7 Em7 |`; bars split on `|`, several chords share a bar,
  without `|` each chord is a bar), Roman numerals in the chosen key (`ii V I vi`; case gives the quality, `°` `ø` `7` `maj7`, `bVII`, `V/V`; numerals are relative to the major scale of the key, as in Library),
  or a Barline chart read live from `barline:charts:v1` (Originals first, whole chart or one section). The key and scale are suggested from the chords unless set by hand. `chords.js` parses the symbols.
  The melody is as long as the progression (×1 or ×2): chord tones, the 3rd and 7th most, on beats 1 and 3 and every change, passing and neighbour tones on weak beats, an approach note before a change,
  and an end on a chord tone of the last chord. The Chords toggle comps quiet block chords under the melody.
- Breakdown (`analyze.js`, collapsed): per note the degree in the key, its interval over the current chord, chord tone / tension / non-chord tone (passing, neighbour, appoggiatura, escape tone, suspension,
  retardation, anticipation, pedal, chromatic approach), beat and motion; and a summary (range, contour, chord tones on strong beats, steps and leaps, repeated bars, notes outside the key, the ending, the tensest notes).
  Ask Claude (only with an API key) sends the key, chords and labelled notes and shows a short explanation.
- Yours (collapsed): a melody typed as note names (`E4 q, G4 e, A4 e, B4 h, r q`; durations w h q e s, `.` dots, `r` rests) or played into the microphone (`PAListen.mic`, one bar of count-in, onsets quantized
  to 8ths or 16ths, the chords comping in Chords mode). It becomes the current melody; with Edit on, tap a chip to move it a semitone, change its length or delete it.
- Harmony card (`harmony.js`, pure, also runs in node; prefs `hkind`, `hpos`, `hsp`, `hstep`, `hsound`, `mm`, `hm`, `solo` in `melody:prefs`; the line is kept on the melody as `harm`): Off, 3rds, 6ths, Counterpoint or Chords, above or below.
  3rds and 6ths are diatonic parallel lines, bent to a consonant chord tone on strong beats when the melody has chords. Counterpoint treats the melody as the cantus firmus and runs a seeded beam search
  for species 1 (1:1), 2 (2:1), 3 (4:1), 4 (syncopated, suspensions resolving down by step) and 5 (florid): perfect consonances at the ends, a cadence by step, consonances on strong beats, dissonance only as passing or
  neighbour notes (or prepared suspensions), no parallel or direct 5ths and 8ves, unisons only at the ends, limited leaps, no crossing. Melody notes too short to split stay note against note. If a rule cannot be kept it is
  relaxed and named under the card. Chords harmonizes the melody with diatonic triads and 7ths, one per bar or half bar, with tonic, predominant, dominant, tonic motion and an end cadence; Use these chords makes them the melody's progression.
  Sound per voice (melody Sound, harmony Voice) and Mute/Solo for M and H. A second chip row sits under the melody, aligned to each note; the Neck has a Melody | Harmony switch.
  The Breakdown adds, per sonority, the interval and its class (perfect, imperfect, dissonance), the motion (parallel, similar, contrary, oblique), passing/neighbour/suspension treatment and rule flags, with a summary; Ask Claude gets the harmony line too.
- Random (next to New, with a dice icon): re-rolls key, scale, length (Scale mode), rhythm, motion and range, then makes and plays a melody like New. In Chords mode it also picks a common progression that suits the new mode (I–V–vi–IV, ii–V–I, 12-bar blues in 7ths, i–♭VII–♭VI–♭VII, Dorian i–IV, Mixolydian I–♭VII–IV and others) and writes it into the Roman entry; with Harmony on it re-rolls the type, above/below and species. Tempo, sounds, toggles and display are left alone.
- Target (a toggle next to End on 1, off by default, `target` and `tsel` in `melody:prefs`): aims the melody at the scale's characteristic tone (Lydian ♯4, Dorian 6, Phrygian ♭2, Mixolydian ♭7, ... `MelodyGen.charTones`; other scales compute the degrees that differ from Ionian or Aeolian; plain pentatonics have none, so the toggle hides). Scales with two such tones get Aim at chips (each, or Both). `applyTarget` in `gen.js` puts the tone about once a bar (at least twice), one on a strong beat or long note, steps into it and resolves it by step to a stable tone, and in Scale mode leans the rest on the tonic triad; over chords it is an allowed colour tone. Target notes get a dot and ring in Degrees/Notes view and "target" in the Breakdown; names carry the tone (`C Lydian · ♯4 · 8`); Saved has filter chips by scale with counts.
- Learn (`learn.js`): six short topics (intervals and their classes, the four motions, the species, harmony basics, cadences, non-chord tones), each with ▶ examples played in the current key, and up to three "In School"
  links found by `MusicFocus` (`calendar/focus.js`, which now finds Music's root from its own script address so it works from this folder). The words are written for this app, not taken from a book.
- Saved and Recent keep the progression (`over`) and the harmony, and reload them.
- Sound comes from Transcribe's sample packs (`playalong/samples.js`), with a small synth until a pack has loaded. Practice Log: `MusicLog.playing("melody")` while it sounds, `MusicLog.event("melody")` for each new melody.

## Colours (shared/colors.css)

**Chords are coloured by their job, single notes by their degree.** The same line opens Library's Colours page
(`library/#colours`) and sits under Settings › Key colours on the home screen.

- One palette for every tool: `shared/colors.css`, linked before each tool's own stylesheet. No tool keeps its own degree hexes.
- Chord tones `--ct-r --ct-3 --ct-5 --ct-7 --ct-n`: a note's place in its chord, for shapes on an instrument (chords,
  arpeggios, scale and mode shapes, voicings, fretboards), labelled R 3 5 ♭7.
- Key degrees `--kd-1…7`: a single note's place in the key, coloured by its function family — T 1 3 6 orange, PD 4 2
  violet, D 5 7 green (1, 4, 5 strongest); ♭/♯ degrees take their number's colour; labelled 1–7 with the accidental.
- Functions `--fn-t --fn-pd --fn-d` (+ `-soft` lane tint, `-ink` text on it), `--fn-out` for a chord with no job: a chord's
  job from the analysis, not its root. SD = dashed outline in its target's function colour.
- Shades: a chord in its job's family is shaded by its root's degree — T: I dark, iii mid, vi light orange; PD: IV strong,
  ii light violet; D: V dark, vii° light green (`s1…s7` class from the root, `--kd-N` fill). A root outside the family
  (♭VI as PD, ♭II7 as D) keeps the job's anchor colour. Function mode only; Classic ignores the shade classes.
- Time tracking has colours of its own, every one unique: `shared/timer.js` injects a theme-aware palette (`--mt-c1…12`,
  `--mt-on` for text on a fill) picked away from the music hues where there was room — Guitar red, Production lime,
  Mixing slate, Songwriting fuchsia, Bass gold, Piano cyan, School indigo; tags of your own take the next free extra
  (brown, navy, olive, maroon, pine) in tag-list order (`MusicTimer.color` / `swatch`). The plan's kinds use the same
  colours; Calendar's tools keep their Home icon colour (`apps.js`), so each tool is unique too.
- Settings › Key colours: Function (default) or Classic (`music:settings.keyColours`; `data-keycolours="classic"` on
  `<html>`), which brings back the old key colours (1 orange, 3 blue, 5 green, 7 pink, 2 4 6 greys) and each tool's old
  chord colouring. Chord-tone colours are the same in both.
- No colour means two things in a note view: selection, playing and status marks are ink; Barline has no violet accent.
- Where: key degrees in Ear Training, Progressions, Barline's key strip / keyboard / chart (chords by job), Note Cards'
  degree and feelings decks and Circle's scale; chord tones in Library shapes, Note Cards' shape decks and fretboards; a
  "Chord tones | Key degrees" switch on Melody's neck and Note Cards' progressions deck.
- Ear Training: every degree marker, pill and toggle uses `--kd-*` with its `-text`; the accent is ink; result dots and level
  badges are ink.
- Melody & Harmony: the Neck card's switch (`melody:prefs.ncol`, default chord tones) recolours the neck and note chips; the
  analysis rows use ink marks (solid, double, dashed).
- Barline: chart chords, the key's chords and the song's chord chips by job (Theory's analysis; SD dashed in its target's
  colour; no job = neutral outline); key strip notes and keyboard dots by degree. Theory's chips, time bar and legend use the
  function colours. Classic: chart back to root-degree colours, Theory marks back to ink shapes.
- Note Cards: shape decks (modes, arpeggios, triads, 7ths, intervals from their start note) in chord tones; scale-degree and
  feelings decks in key degrees; the progressions deck's switch is `shed-deck:v1.progColors`.
- Circle of Fifths: scale degrees by `--kd-*`; the key's chords (pills, tiles, progression steps) by job with T/PD/D labels.

### Note Cards

- **Timed** (Nate, 2026-12-28: he knows things when he thinks about them and wants to know them at once): a clock on
  every card, and the speed is the grade. Tap the moment you know; the answer shows, then **Right** or **Missed**.
  Within the limit is Nailed, up to three times it Solid; past that the card turns itself and is Rusty, as is Missed.
  The limit is 2, 3 or 5 seconds (Timer, at the top of a card), times the deck's `PACE` (chords, modes and
  progressions have more to them). The clock stops while a sheet is open or the page is hidden.
- A rating keeps its time (`ms` beside `s` and `t`, only when timed and right), so a card shows its last time and a
  deck its average; it syncs, backs up and imports with the rating, and the assistant reads the averages.
- Leaving a timed run shows its average, grades and slowest cards, with **Again** for those not Nailed.
- Timed is on until turned off (the switch by Start practice, or Timer). Off is the old way, rating each card
  yourself; **Next card after 5 to 30s** (`timer`) is the old Auto-next.
- **Keys** is a deck of its own: which key a signature is, which signature a key has, and its relative, for the 13
  signatures from six flats to six sharps (`KEY_CARDS`; the staff is drawn as on Circle of Fifths).

### Progressions (Melody & Harmony)

A Melody | Progressions switch sits under the header (`melody:tab`; `melody/#progressions` opens it). Progressions is a routine for
playing functional progressions in every key and building the habit of the moves.

- Progressions longer than four chords wrap into rows of up to four (6 → 3 + 3, 8 → 4 + 4), each with its own three lanes, so a phone shows every chord without scrolling sideways.
- Chords sit in three lanes (T, PD, D) coloured by function (shared/colors.css); SD sits in the D lane as a dashed
  tile in its target's colour. Key colours = Classic falls back to neutral tiles with ink-shape chips.
- Function labels, the same everywhere in Music: **T** tonic (**(T)** for vi, iii, ♭III), **PD** predominant, **D** dominant
  (**(D)** for ♭VII), **SD** secondary dominant, shown with its target (`SD → ii`). A ii of a secondary ii–V is `PD → x`.
- `prog.js` is pure (also runs in node). `MelodyProg.generate({ minor, len, inc, sev })` walks the key's chords by function
  (T → PD → D → T, weighted) into a cadence (authentic, half, deceptive, plagal; in minor also ♭VII–i), then applies the moves
  switched on: Secondary V (V/x, inserted or replacing the chord before x), ii–V of, °7 of (vii°7/x), Parallel (major key: iv,
  ♭VI, ♭VII, iiø, ♭III, backdoor ♭VII7–I, ♭VI–♭VII–I; minor key: Picardy I, Dorian IV, ii), Relative (tonicize or end in vi /
  ♭III, with V/x or ii–V), Tritone sub (♭II of the target replaces a dominant 7th). A progression is kept only if every
  secondary chord still resolves the way it should. Numerals are relative to the major scale of the key, as in Library.
- Each chord is a tile: numeral, function, chord name (Numerals | Chords hides or shows names), and why it is outside the key
  (borrowed, rel. minor, harm. minor, tritone sub). Tap a tile to hear it. Under it: the T/PD/D/SD shape, the cadence, and with
  Chords on, one line per move naming the notes (`F♯7 → Bm7 · A♯ leads up to B`, `Fm · A♭ (♭6) · from C minor`).
- Play | Stop is one button; Loop repeats. Voicings keep the root in the bass and move the upper voices as little as they can.
  Sound is Melody's (`window.MelodyApp.Snd`).
- Next moves to the next key: Circle (round the circle in 4ths, with a 1/12 count), Random, or One key. Rusty / Solid / Nailed
  counts the day (`n today · n days`), logs `MusicLog.event("melody", …)` and moves on. Rusty progressions come back now and then
  in a new key (marked Again) until rated Solid or Nailed.
- Melody over it writes the progression into Melody's Chords mode (Roman, in the same key) and makes a melody over it.
- Settings (`melody:prog`): keys (Major, Minor, Both), order, moves (or All), Triads | 7ths, length 4/6/8, 2 or 4 beats per
  chord, tempo, sound.

## Metronome: what's being practised

Guitar | Bass | Piano at the top of the Metronome says what the click is for (`inst` in
`metronome:prefs:v1`, Guitar to start). Each logged stretch is labelled with it ("Bass · 92 bpm ·
4/4") and carries it as `inst` (`MusicLog.playing(key, true, {text, inst})`), so the Calendar's
weekly plan counts that time toward Bass or Piano without the Timer. Changing it while the click
runs starts a new stretch. Choosing a drill for an instrument sets it, and the drill list opens
on the same instrument.

## Metronome drills

The Metronome's Practice section has a Drill row: choose any technique drill or practice routine
from Library's Drills shelf and the metronome is set up for it (its tempo ladder on the speed
trainer, its length on the timer). Whatever is changed while a drill is in use is remembered as
that drill's setup (`drillSetups` in `metronome:prefs:v1`), so it comes back as it was left.

- The list is read from School's curriculum (`school/data/curriculum.json`, School's saved copy
  first), so a drill added to School shows up here with nothing to do; only the drills are kept,
  under `metronome:drills:v1`, and re-read when School's copy changes.
- Every run of 30 seconds or more (count-in not included) is logged into Library's practice history
  (`library:practice`, the same record the drill's page shows): its time, and the fastest bar played
  right through as the tempo. Runs of one drill on one day add up into one entry (`by: "metronome"`).
  Signed in, it is merged into the account's `practice` document the way School does it.
- `metronome/#drill=<id>` opens the Metronome with that drill loaded. Every drill's page in Library
  has a "Practise with metronome" button that links there (built from `school-src/`).

## Transcribe (folder `playalong/`)

Shown as "Transcribe" in the home screen's Apps section; the folder, app id and stored data keep the name `playalong` so saved pieces, sync and the Practice Log carry over.

Photograph (or pick) pages of sheet music, tab or a PDF; Claude reads them once and the piece then plays
back from the app itself, as a practice player. Views: Score (notation and tab stacked, one staff per part),
Notation, Tab, Chords (lead-sheet grid) and Page (the photos, with the current bar boxed). Every bar can carry its own
time signature, key and tempo, a section name, lyrics, dead notes and a box on the photo; extra staves (drums, piano...)
are parts. The dock has speed as a percent of the written tempo (25-200%, shown with the bpm), loop, play and a More
panel (speed presets, click, count-in, speed trainer +2/+5/+10 up to a target, save loop, full screen, keys). Four sheets:
Mixer (volume, mute, solo, show/hide and sound per part, "Your part", click and master), Display (notation, tab, chord
names, pitch names, counts, bar numbers, lyrics, expand repeats, wrapped or horizontal layout, zoom 60-200 with pinch,
focus loop, transpose -12..+12 saved per piece), Sections and a fretboard or keyboard panel that lights the current notes.
Loops are chosen by dragging over bars (handles to adjust) and can be saved as clips; Space, arrows, L, [ ], M, C, F and ? are shortcuts.
Sound comes from `samples.js` (the sampled instruments) with the synthesized models as fallback, so playback works offline.

Real recordings: the Recording pill under the toolbar switches between Synth and recordings of the piece (an audio or video
file kept in IndexedDB `media`, a YouTube link, or your own takes). With a recording the recording is the clock: the cursor follows
its sync map, speed is the player's rate, loops seek the recording, and the click (and optionally the synth parts, with their own
volume) follow the recording's real timing. Video shows in a panel above the music (left of it on wide screens): drag its bottom
edge to resize, hide, mirror. The sync editor (the wave button) is tap-to-sync: press play and tap on each downbeat (or any key),
per bar or per beat; drag a marker on the waveform, nudge it 10 ms, delete it or clear from here. Record (red button, `R`) records the
microphone while playback runs and saves a take with sync from what was playing. Wait (More, `W`) stops the cursor on each note of
your part until you play it (microphone, or MIDI when a keyboard is connected); the hit counter goes into the practice history.
Files: `rec.js` (recordings, driver, video, sync editor, takes) and `wait.js`, using `media.js` and `listen.js`. A recording is
`{id, kind, name, mediaId, mime, video, youtube, sync:[{pos,t}], offset, created, bpm}` in `piece.recordings`; the engine can run on
an external clock (`engine.extStart`), and `PA.app.setDriver` lets another clock replace the synth engine.

Files: `score.js` (score v2 helpers: per-bar meta, parts, normalisers, checks, transpose), `store.js` (localStorage + IndexedDB),
`engine.js` (timeline and audio, per-part buses), `transcribe.js` (request and image prep), `views.js` (tab, chords, page, loop
selection), `abc.js` (notation and Score view), `viz.js` (fretboard/keyboard), `app.js` (UI), plus `samples.js`, `import.js`,
`media.js`, `listen.js` from earlier phases (wired in by `rec.js` and `wait.js`). Other tools can hook in with `PA.on` /
`PA.emit` (open, leave, play, pause, seek, speed, frame, view, loop, clips, main, rebuild, session, recordings, sync) and `PA.app`.

Data stays on the device: scores and player settings in `playalong:v1` (localStorage), the page photos (JPEG,
long edge 2400) in IndexedDB `music-playalong` (with recordings' audio and video). Signed in to a Music account, the pieces sync too (see Cloud sync below); otherwise nothing leaves the device except the transcription request, sent through `shared/ai.js` (the musician's own key). PDFs are drawn with School's pdf.js, loaded only when one is picked.

Transcription is one streamed request per page (the dialog shows the bar being read): the whole page and close-ups of its top and bottom halves, with
`save_transcription` forced as the tool. Answers are normalized (fractions to numbers, bad pitches dropped),
tab and staff are made to agree (the staff pitch is what sounds), and every bar is checked against the time
signature. A second request per page, `fix_bars`, re-reads only the bars that don't add up; any still wrong
get an amber dot and play as written.

Phase 3b adds four files: `lists.js` (lists), `notebook.js`, `sync.js` and `fix.js`.

Importing scores: Add > Score file takes Guitar Pro (.gp3-.gp7, .gpx), MusicXML (.musicxml, .xml, .mxl) and MIDI; no AI is used. A
part picker appears when the file has several parts, and the importer's warnings go into the piece's transcription notes. iOS can
grey out files whose type it doesn't know, so the button uses an extension plus MIME accept list; long-pressing it toggles an
"any file" picker (`playalong:anyfile`) as a fallback.

Fixing misreads: the pencil tool (Fix mode) lets you tap a note to change fret, string, pitch or duration, make it a triplet, rest,
tie, add or delete it; per bar you can set chords or clear the bar. The panel shows a live check of the bar's beat sum, and
undo/redo covers every edit. "Read again" (photo pieces) re-reads one bar or the looped range with the page and a close-up crop,
then shows a playable Before/After preview to Keep or Discard.

Notebook (More, or N): free notes per piece plus the practice history and total time. Lists: chips on the list screen (All, your
lists, +), "Add to list..." in a piece's menu, rename/delete/ordering, previous/next inside a list from the player, and a search box
once there are more than about 8 pieces.

Cloud sync: with a Music account (`shared/cloud.js`) the app document `playalong` is merged per piece by its `updated` time (recordings,
clips and lists the same, per item); history is a union. Deletes are tombstones kept 60 days. Musical settings sync (speed, loop, transpose, mix,
click, count-in, speed trainer); device settings (recording choice and volume, overlay, video, wait, view, zoom, layout, full screen,
fretboard) stay on the device. Photos, recordings and takes go to the person's own folder in the `school-files` bucket,
`users/<account id>/playalong/<pieceId>/<blobId>.<ext>`, which only they can see; anyone on the members list gets one (someone signed in
but not on the list keeps them on the device and is told once). An owner's older files at `playalong/<pieceId>/...` are still read, and
an owner still uploads there if the account's rules predate the own-folder rule. Other devices fetch them on first use ("Downloading...").
Over 100 MB gets a note, over 200 MB is skipped. The dot beside the title shows the state; tap it for Sync now or Account.

Credits: Instrument sounds (electric bass, electric guitar, steel acoustic guitar, grand piano): samples from the FluidR3_GM SoundFont,
as pre-rendered in gleitz/midi-js-soundfonts (https://github.com/gleitz/midi-js-soundfonts), licensed CC BY 3.0
(https://creativecommons.org/licenses/by/3.0/). Samples were trimmed, resampled to mono 32 kHz, loudness-matched and re-encoded as MP3.
Guitar Pro files are read with alphaTab (MPL-2.0, `playalong/vendor/alphatab/`).

## Songs and recordings

A recording made in Voice Memos, Looper or Multitrack can be connected to a song kept elsewhere in Music: an
idea in Originals, a Barline chart, a cover or a Transcribe piece. It is optional, and nothing asks for it.
`shared/songs.js` (`window.MusicSongs`) does all of it; its first comment is the full description.

- **From the recording:** "Connect a song" (a memo's row of buttons, Looper's Loops sheet, Multitrack's Songs
  sheet) opens a picker with search. Once connected the same button names the song, opens it or lets it go.
- **From the song:** Recordings lists what is connected and opens each one in its tool. It is on the page of an
  original and of a cover, and in a Barline chart's and a Transcribe piece's ⋯ (My recordings there, as Transcribe
  has recordings of its own). "+ Recording" starts a new one in any of the three tools (`#for=<kind>:<id>:<name>:<artist>`)
  or connects one already made.
- A recording still called "Memo 4", "Loop 2" or "Song 1" takes the song's name ("Vienna", then "Vienna 2"). A name
  that was typed is left alone.
- Songs with the same title count as one, so an idea and its Barline chart share their recordings, as do a cover and its
  chart or piece. An original never shares with a cover, or with anything that names an artist.
- Connections are kept in `music:songlinks:v1`, on the device like the recordings, not inside them. Delete a
  recording and its connection goes; delete a song and the recording keeps its name. Multitrack's song zip carries it.
- The Covers list comes from `school/data/songs.json`, which School's build writes (id, title and artist only).

## Voice Memos

Anything that opens the microphone sets `navigator.audioSession.type = "play-and-record"` first and
`"playback"` after. iOS refuses the mic while it is `"playback"`, which the sound engines set, and that
carries over from page to page.

Records with the microphone's raw sound (echo cancelling, noise suppression and auto gain off, so
an instrument sounds like itself), as `audio/mp4` on iPhone and WebM elsewhere. Recordings stay on
the device in IndexedDB (`music-memos`), never in the account. While recording, the screen is kept
awake and the take is saved to a draft every few seconds; leaving the page saves it, and a draft
left behind becomes a memo the next time Voice Memos opens. Playback slows to 0.5× or 0.75×
without changing pitch, loops, and shares the file. Recording and listening back count in the
Practice Log. A memo can be connected to a song (see Songs and recordings); opened from a song's page, the song
shows over the record button and every take goes to it until it is let go.

## Looper

A loop pedal. Record a loop, then layer parts on top of it (bass, keys, another guitar), each its
own layer with volume, mute, timing and a name. Everything stays on the device (IndexedDB
`music-looper`: `sessions` for each loop and its layers, `takes` for each layer's audio as 16-bit);
prefs in `looper:prefs:v1`, the open loop in `looper:current`.

- **First loop, Free**: tap record, play, tap again on the downbeat that would start it over. The loop
  is trimmed to the notes (`LoopDSP.autoTrim`): it starts on the first note after record and ends on
  the note nearest the stop tap (the closing note is lined up with the opening one by the shape of
  its attack, so a strum played over a ringing chord still lands to the sample); with no note there,
  the end goes where the beat of what was played puts the bar line. Bars and tempo are worked out from
  where the notes fall (shown with ≈). It plays on in time with you, from wherever you are in it.
- **First loop, Tempo**: tempo, metre and bars (or Tap: until tapped, to the nearest bar line), a
  count-in, and a click while recording. The length is exact.
- **Overdubs** start at the next loop start (a count-in for the last bar) or right away, and last 1, 2 or 4
  loops or until tapped (rounded to whole loops). The new layer starts playing the instant its recording
  ends: it starts from audio already captured, and the final render takes over at the same phase.
- **Trim** (the first layer, while it's the only one): the whole take with start and end handles
  that snap to notes, close-ups of each for millisecond moves, bars, beats and a BPM box (typing a tempo
  sets the end from the start), Auto, and Seam (plays across the join). The loop keeps playing as it changes.
- **Timing**: the input is captured continuously by an AudioWorklet (`worklet.js`) with each sample
  stamped with the audio clock, so recordings are cut by time, not by when a tap arrived. The round-trip
  latency (Settings, Test: eight clicks through the speaker heard back by the mic) is taken off every
  overdub. Each layer also has a Timing slider (±150 ms) and a seam crossfade.
- **Undo** (tap) cancels a recording or removes the last layer; hold it to redo. **Click** plays the beat
  while looping. Export (Loops sheet) mixes 1-8 times round to a WAV to share, or straight into Voice Memos.
- A Bluetooth page-turner pedal works as a foot switch: → (or Space, ↓, Page Down) records, ← plays and
  stops, holding ← undoes.

Practice Log counts the time looping or recording (`loop`). Files: `dsp.js` (onsets, trimming, tempo
fit, layer rendering, WAV; plain functions that run in Node too), `engine.js` (`window.Looper`: mic,
capture, clock, layers, recording, saving), `app.js` (UI).

## Multitrack

A tape-style recorder for songs: four tracks (eight on a computer, or whenever a song is switched to
eight in Songs). It keeps to a few limits on purpose: one window, no plugins, one echo, and no undo.
What you record over is gone, clearing clears, merging prints. Everything stays on the device (IndexedDB
`music-multitrack`); prefs in `multitrack:prefs:v1`, the open song in `multitrack:current`.

- **Recording.** ● arms a track (which opens the microphone; it closes again when nothing is armed) and
  the red button records, after a count-in if one is set. With nothing armed it takes the first empty track,
  and a track goes off record by itself after its first take, so the next press never lands on it; one armed by
  hand to be fixed stays armed. While the tape rolls the red button punches in and out. With an interface,
  each armed track takes its own input, or a pair makes a stereo track, all at once; with a single
  microphone only one track is armed at a time.
- **Loop.** Hold ⏮ (or tap Loop) and drag the blue ends; they snap to bars when the click is on. Recording
  round a loop keeps going: each pass replaces the last, and a pass stopped before half way leaves the one
  before it.
- **Strip.** Low cut, Low, Mid, Freq, High, Drive, Comp, Echo (the send), Pan and the fader; double-tap puts one back.
  Knobs shape playback, not the recording, until tracks are merged. On a phone, tap a strip's number for its
  knobs; its ⋯ has the name, input, Import, Merge and Clear.
- **Echo.** Three playback heads, Repeat (past about 90 it feeds itself), and a spring reverb.
- **Main.** Push drives the bus, which leans back harder the more it is fed (the amber bar is how
  hard). Speed runs the tape faster or slower, pitch and all, while playing or recording; Warble is the
  tape's wander (0 turns it off). Record mix takes the main output down live from the top, fader moves included.
- **Merge** prints the chosen tracks through their strips onto one stereo track, with their share of the echo if
  asked, and empties the rest. Speed, Warble and the master are left out, as they still apply afterwards.
- **Share.** The mix as WAV (or M4A where the browser can make one), the tracks as WAVs that line up from the
  start, or the whole song as a zip that opens in Multitrack on another device with every knob where it was.
  Import (Songs, or a track's ⋯) takes sound files, Voice Memos and those zips, starting at the playhead.
- **Click.** Tempo by typing or tapping, five metres, and what comes before a recording: one or two bars counted in,
  or the song itself playing into it. The count is on the song's own bars when the click is on.
- **Timing.** Before the first overdub on an input it offers a test: eight ticks out, listened for coming back.
  The round trip is kept per input and taken off everything recorded there. (Until then it uses Looper's.)
- Keys: Space, R, 1-8 to arm, L, K for the click, Home, arrows. A page-turner pedal: page down records, page up
  plays and stops.

How it is built:

- `tape.js` stores the tracks (16-bit chunks with a scale per 512 samples, so quiet playing keeps its detail; the
  scales are also the waveform drawn), reads them at any speed, and writes takes onto them with a short crossfade at each end.
- `dsp.js` is the strip, the echo and springs, the bus and the click. `machine.js` puts them together with
  the transport. Each input frame is written where the tape was when the player heard it: every frame sent out is
  noted with its tape position, and a recording looks up the one from a round trip ago. That is what keeps overdubs,
  punches and loop passes on the sample at any speed.
- `worklet.js` runs the machine on the audio thread. `render.js` is a worker that runs the same machine faster than
  real time for mixes, tracks and merges, reading the audio from storage a few seconds at a time.
- `engine.js` (`window.Multitrack`) is the song, saving, the input and the transport; `store.js` the database;
  `files.js` WAV, zip and M4A; `app.js` the screen.
- A track points at its tape by id, so clearing, importing and merging are a new tape and one save: a track is
  never half replaced. Tapes nothing points at are swept when a song opens.

Practice Log counts the time rolling (`multitrack`), and the plan files it under Production.

## Accounts

A Music account is an email and a password, and it is one sign-in for the whole app: the cloud
button on the home screen opens it (the first time Music is opened on a device it is offered
once), and a tool that needs it links there with `../#account`. Signed in, every tool that syncs
keeps its data in the account: Barline its charts (`barline`), Note Cards its ratings
(`note-cards`), School its progress (`school`), Library's shelves their practice history
(`practice`), Scratchpad its notes (`scratchpad`), Originals its songs (`originals`). A device that was syncing through GitHub keeps
doing so until someone signs in on it; after that the account is what the tools use, and what was
on the device is merged in. If a different person signs in on a device, Barline and Note Cards
will not hand the first person's charts and ratings to them, and School starts them fresh.

`shared/cloud.js` gives a tool three things: sign-in,
one saved document per tool that follows the account (`MusicCloud.load` / `save`), and private
files for the people on a members list (`member`, `listFiles`, `download`, `upload`). School
keeps its progress there and gets its chord charts, album art and book scans from there: files
that cannot be published with the app, so they live in a private bucket, never in this repo.

Accounts run on a Supabase project. Until one is named in `shared/cloud-config.js`, Music has no
accounts and everything simply stays on the device. To set it up:

1. Create a free project at supabase.com.
2. In the project's SQL Editor, paste and run `cloud/setup.sql`.
3. Run the two `insert into public.members` lines at the bottom of that file with real emails:
   `true` for an owner (may add School's shared files), `false` for a member (may see them). Both get a
   private folder of their own (Transcribe's photos and recordings).
4. Authentication, URL Configuration: set Site URL to `https://harrisn1229-code.github.io/music/`.
5. Project Settings, API: copy the Project URL and the `anon` `public` key into
   `shared/cloud-config.js`, raise `version` in `apps.js`, and publish.

Both values are meant to be public; what each signed-in person can read or write is decided by
the rules `setup.sql` puts on the database. Never put the `service_role` key anywhere in this repo.

An owner fills the files bucket from inside School: sign in, open My files, add a folder. Each
file that matches a slot is kept on the device and sent to the account.

`widget.sql` is only for the iPhone widget (see Widget). `setup.sql` is safe to run again, and should be after it changes: the 2026-12-04 version gave each
person their own folder in the bucket and stopped members reading Transcribe's older shared folder.

### Sharing Music with someone else

Music is one app for everyone who opens it: a push to `main` reaches every person's copy the same
way it reaches yours (the second time they open it). What is theirs comes from their own account.

| | Shared by everyone | Each person's own |
| --- | --- | --- |
| The app, every tool, School's curriculum, Library, Covers' song list | yes | |
| School's chord charts, album art, book scans (the bucket's shared files) | members can see them | |
| School progress, Originals, Barline charts, Note Cards ratings, Scratchpad, practice log and plan, Library's practice history, Bookshelf, Transcribe's pieces | | in their account (`app_data`, only ever theirs) |
| Transcribe's photos and recordings | | their own folder in the bucket |
| Voice Memos, Looper, Multitrack, settings, the Claude API key | | on each device only |

No GitHub token is needed: the email account is the sync (the gist token in Sync between devices is
the older way, for devices that never signed in). To bring someone in:

1. Run the current `cloud/setup.sql` again in the SQL Editor (once; it is safe to repeat).
2. Add their email to the members list: `insert into public.members (email, owner) values
   ('their@email', false) on conflict (email) do nothing;`
3. They open <https://harrisn1229-code.github.io/music/>, add it to their Home Screen, tap the
   cloud button, choose Create account with that email and confirm it from the email they get.
4. Claude features (the assistant, School's test marking, Transcribe's reading, Barline's fill-in)
   need an Anthropic API key on each of their devices: their own from console.anthropic.com, or
   the owner's if the owner is paying.
5. To bring School progress from the old shared Music School, export or copy their
   `Machine/School/progress-<name>.json` and use School's Import a backup while signed in as them.
6. They start with the default weekly plan in Calendar; Edit plan makes it theirs.
7. Optional, once everyone has an account: Authentication, Sign In / Providers, turn off "Allow new
   users to sign up", so nobody else can make one. (Anyone who did could only ever see their own
   saved data; the files need the members list.)

## Updating

Raise `version` in `apps.js` whenever any file changes. Installed copies open
from their saved files first and fetch the new ones in the background, so a
change shows up the second time the app is opened after it is published.

## Sync between devices

Sync is set up once for the whole of Music, with the cloud button on the home
screen (or from inside any tool). A device connects with a GitHub token that
can only read and write gists; the token is saved on that device under
`music:ghToken` (`shared/account.js`).

Each tool that syncs keeps its own secret gist ("Barline sync", "Note Cards
sync") and does its own merging whenever it is open. To sync everything at
once, the home screen opens each of those tools out of sight for a moment and
lets it run its normal sync. A tool takes part by listing `sync` in `apps.js`:
`at` is the saved-data key where it notes the time of its last finished sync,
and `gist` is the key where it remembers its gist. Its sync should run on load
whenever `MusicAccount.token()` is set.

The gists are the same ones the older standalone Barline and Note Cards use,
so a device that connects here picks up everything those apps have synced.

## Bringing data over from the older separate apps

Barline and Note Cards used to live at `/barline/` and `/shed-deck/`. They use
the same saved-data names here, so in the same browser your charts and ratings
are already there. An app installed to a phone's Home Screen or the Mac Dock
keeps its own storage, so for those turn on sync in the old app, then connect
Music with the same token. (Exporting a backup from the old app and importing
it into the new one also works.)
