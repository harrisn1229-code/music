#!/usr/bin/env python3
"""
build-mixes.py: builds Originals' mix sheets (originals/mixes.js) from the vault.

Source of truth: every note under <vault>/00 Human/20 Music/ whose front matter says
`type: mix-notes` (for example Users/Nate/Originals/I would hate me now — Mix.md). Its `song:`
names the original it belongs to ("[[I would hate me now]]"). Originals shows the sheet on the
idea with that title and lists every sheet under "Mix sheets". Nothing is hand-copied: rerun this
after editing a mix note, raise `version` in apps.js, and publish.

This repo is public, so the build leaves out:
- every section whose heading starts with "Appendix" (the notes Claude keeps for itself: paths on
  the Mac, plug-in instance ids, local addresses);
- the note's own title line (Originals draws its own);
- wiki links, which become plain text ([[Stereo Field]] -> Stereo Field, [[a|b]] -> b).
It stops without writing anything if what is left still holds a Mac path, a local address or an
email address.

Usage (from anywhere):
  python3 originals/build-mixes.py                     # vault at ~/Documents/hyperion
  python3 originals/build-mixes.py /path/to/hyperion
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "mixes.js")
MUSIC_REL = os.path.join("00 Human", "20 Music")

WIKI = re.compile(r"!?\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]")
HEADING = re.compile(r"^(#{1,6})\s+(.*?)\s*#*\s*$")
PRIVATE = [
    (re.compile(r"/Users/|~/|/private/tmp"), "a path on the Mac"),
    (re.compile(r"localhost|127\.0\.0\.1"), "a local address"),
    (re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+"), "an email address"),
]


def unquote(v):
    v = v.strip()
    if len(v) >= 2 and v[0] == v[-1] and v[0] in "\"'":
        return v[1:-1]
    return v


def front_matter(text):
    """The top-level `key: value` lines of the front matter, and the body after it."""
    if not text.startswith("---\n"):
        return {}, text
    end = text.find("\n---", 4)
    if end < 0:
        return {}, text
    meta = {}
    for line in text[4:end].splitlines():
        m = re.match(r"^([A-Za-z_][\w-]*):\s*(.*)$", line)
        if m:
            meta[m.group(1)] = unquote(m.group(2))
    body = text[end + 4:]
    return meta, body[body.find("\n") + 1:] if "\n" in body else ""


def plain_links(s):
    return WIKI.sub(lambda m: (m.group(2) or m.group(1)).strip(), s)


def public_body(body):
    """The body without its title line and without any Appendix section."""
    out, skip_level, dropped_title, in_code = [], 0, False, False
    for line in body.splitlines():
        if line.lstrip().startswith("```"):
            in_code = not in_code
        h = None if in_code else HEADING.match(line)
        if h:
            level = len(h.group(1))
            if skip_level and level <= skip_level:
                skip_level = 0
            if not skip_level and h.group(2).lower().startswith("appendix"):
                skip_level = level
            if level == 1 and not dropped_title and not skip_level:
                dropped_title = True
                continue
        if not skip_level:
            out.append(line)
    # A section break left hanging where the appendix was.
    while out and out[-1].strip() in ("", "---", "***", "___"):
        out.pop()
    while out and not out[0].strip():
        out.pop(0)
    return plain_links("\n".join(out)) + "\n"


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-") or "mix"


def main():
    vault = os.path.expanduser(sys.argv[1] if len(sys.argv) > 1 else "~/Documents/hyperion")
    root = os.path.join(vault, MUSIC_REL)
    if not os.path.isdir(root):
        sys.exit("No music folder at " + root)
    mixes, problems = [], []
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = sorted(d for d in dirnames if not d.startswith(".") and d != "z Archive")
        for name in sorted(filenames):
            if not name.endswith(".md"):
                continue
            with open(os.path.join(dirpath, name), encoding="utf-8") as f:
                meta, body = front_matter(f.read())
            if meta.get("type") != "mix-notes":
                continue
            title = name[:-3]
            song = plain_links(meta.get("song", "")).strip() or re.sub(r"\s+[—-]\s+Mix$", "", title)
            md = public_body(body)
            for pattern, what in PRIVATE:
                hit = pattern.search(md)
                if hit:
                    problems.append('%s: still holds %s ("%s"); move it into the Appendix section' % (title, what, hit.group(0)))
            mixes.append({
                "id": slug(song),
                "song": song,
                "title": title,
                "status": meta.get("status", ""),
                "updated": meta.get("updated", ""),
                "md": md,
            })
    if problems:
        sys.exit("Nothing written:\n  " + "\n  ".join(problems))
    mixes.sort(key=lambda m: m["song"].lower())
    seen = {}
    for m in mixes:
        n = seen.get(m["id"], 0)
        seen[m["id"]] = n + 1
        if n:
            m["id"] += "-" + str(n + 1)
    js = ("/* Originals' mix sheets. Written by originals/build-mixes.py from the vault's mix notes;\n"
          "   never edit by hand: change the note, rerun the build, raise version in apps.js. */\n"
          "self.ORIGINALS_MIXES = " + json.dumps(mixes, ensure_ascii=False, indent=1) + ";\n")
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(js)
    print("Wrote %d mix sheet%s to %s" % (len(mixes), "" if len(mixes) == 1 else "s", os.path.relpath(OUT)))
    for m in mixes:
        print("  " + m["song"] + (" (updated " + m["updated"] + ")" if m["updated"] else ""))


if __name__ == "__main__":
    main()
