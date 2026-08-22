"""Assemble TurboQuant fragments into index.html (run after all agent fragments exist)."""
import io, os, shutil, sys

ROOT = r"C:\Projects\AntiGravity Tutorial\kimi-k3-explained\TurboQuant"
ORDER = [
    ("ch01-02.html",  "tq-demos-a.js"),
    ("ch03-04.html",  "tq-demos-b.js"),
    ("ch05-06.html",  "tq-demos-c.js"),
    ("ch07-08.html",  "tq-demos-d.js"),
    ("ch09+14.html",  "tq-demos-e.js"),
    ("ch10-11.html",  "tq-demos-f.js"),
    ("ch12-13.html",  "tq-demos-g.js"),
]

def read(p):
    with io.open(p, "r", encoding="utf-8") as f:
        return f.read()

idx_path = os.path.join(ROOT, "index.html")
html = read(idx_path)

marker = "<!-- @@MORE@@ -->"
if marker not in html:
    print("MARKER MISSING — index.html may already be assembled; aborting.")
    sys.exit(1)

shutil.copyfile(idx_path, os.path.join(ROOT, "index.pre-assembly.html"))

parts, missing = [], []
for frag, js in ORDER:
    fp = os.path.join(ROOT, "fragments", frag)
    if not os.path.exists(fp):
        missing.append(frag)
        continue
    parts.append(read(fp).strip())

if missing:
    print("MISSING FRAGMENTS:", ", ".join(missing))
    sys.exit(2)

html = html.replace(marker, "\n\n".join(parts))

script_tags = "".join('<script src="%s" defer></script>\n' % js for _, js in ORDER)
old_app = '<script src="app.js" defer></script>'
assert old_app in html
html = html.replace(old_app, script_tags + old_app)

with io.open(idx_path, "w", encoding="utf-8") as f:
    f.write(html)

print("Assembled OK:", idx_path)
for frag, js in ORDER:
    fp = os.path.join(ROOT, "fragments", frag)
    print("  %-14s %6d lines" % (frag, read(fp).count("\n") + 1))
