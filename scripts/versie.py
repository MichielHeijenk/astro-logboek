#!/usr/bin/env python3
"""Hoogt het versienummer op in index.html en sw.js. Draai dit voor elke publicatie,
zodat browsers de nieuwe bestanden ophalen in plaats van oude uit hun cache."""
import re
from pathlib import Path

map_ = Path(__file__).resolve().parent.parent
sw = (map_ / "sw.js").read_text(encoding="utf-8")
nieuw = int(re.search(r"astro-app-v(\d+)", sw)[1]) + 1
(map_ / "sw.js").write_text(re.sub(r"astro-app-v\d+", f"astro-app-v{nieuw}", sw), encoding="utf-8")
html = (map_ / "index.html").read_text(encoding="utf-8")
html = re.sub(r'((?:src|href)="[\w-]+\.(?:js|css))(?:\?v=\d+)?"', rf'\1?v={nieuw}"', html)
(map_ / "index.html").write_text(html, encoding="utf-8")
print(f"Versie {nieuw}")
