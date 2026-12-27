#!/usr/bin/env python3
"""Maakt een nieuwe versie klaar: hoogt het nummer op en zet alle bestanden van de app in sw.js.

Gebruik:  python scripts/versie.py             nieuwe versie, draai dit voor elke publicatie
          python scripts/versie.py --lijst     alleen de bestandslijst bijwerken
"""
import json
import re
import sys
from pathlib import Path

MAP = Path(__file__).resolve().parent.parent


def app_bestanden():
    los = ["index.html", "stijl.css", "manifest.webmanifest", *(p.name for p in MAP.glob("icoon-*.png"))]
    return sorted(los) + sorted(p.relative_to(MAP).as_posix() for p in (MAP / "js").rglob("*.js"))


def vervang(pad, *regels):
    tekst = (MAP / pad).read_text(encoding="utf-8")
    for patroon, nieuw in regels:
        tekst, aantal = re.subn(patroon, lambda _: nieuw, tekst, count=1, flags=re.S)
        if not aantal:
            sys.exit(f"{pad}: regel niet gevonden ({patroon})")
    (MAP / pad).write_text(tekst, encoding="utf-8")


versie = int(re.search(r"VERSIE = (\d+)", (MAP / "js/versie.js").read_text(encoding="utf-8"))[1])
if "--lijst" not in sys.argv:
    versie += 1
lijst = json.dumps(app_bestanden(), indent=2).replace('"', "'").replace("'\n]", "',\n]")
vervang("js/versie.js", (r"VERSIE = \d+", f"VERSIE = {versie}"))
vervang("sw.js", (r"VERSIE = \d+", f"VERSIE = {versie}"), (r"BESTANDEN = \[.*?\];", f"BESTANDEN = {lijst};"))
print(f"Versie {versie}, {len(app_bestanden())} bestanden")
