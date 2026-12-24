#!/usr/bin/env python3
"""Leest een map met Seestar-FITS-bestanden uit naar SQLite en JSON.

Gebruik:  python seestar_scan.py "D:\\Seestar" --plek Thuis
Resultaat: astro.db (tabel opnames) en astro-import.json (te importeren in het logboek).
Er is geen extra package nodig. Je FITS-bestanden worden alleen gelezen.
"""
import argparse, hashlib, json, re, sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path

KOLOMMEN = ["id", "obj", "start", "exp", "aantal", "totaal", "filter", "ra", "dec",
            "lat", "lon", "temp", "gain", "toestel", "plek", "bestand"]


def lees_header(pad):
    """Header als dict. FITS: blokken van 2880 bytes, met regels van 80 tekens."""
    kop = {}
    with open(pad, "rb") as f:
        for nr in range(60):
            blok = f.read(2880).decode("latin-1")
            if nr == 0 and not blok.startswith("SIMPLE"):
                raise ValueError("geen geldig FITS-bestand")
            if len(blok) < 2880:
                raise ValueError("header is niet compleet")
            for i in range(0, 2880, 80):
                regel = blok[i:i + 80]
                sleutel = regel[:8].strip()
                if sleutel == "END":
                    return kop
                if regel[8] != "=" or sleutel in kop:
                    continue
                tekst = re.match(r"\s*'((?:[^']|'')*)'", regel[10:])
                kop[sleutel] = (tekst[1].replace("''", "'").strip() if tekst
                                else regel[10:].split("/")[0].strip())
    raise ValueError("einde van de header niet gevonden")


def getal(kop, *sleutels):
    for s in sleutels:
        try:
            return float(kop[s])
        except (KeyError, ValueError):
            pass
    return None


def object_id(naam):
    """'M 42' en 'm_42' worden allebei 'M42'."""
    naam = naam.strip()
    m = re.match(r"(M|NGC|IC|SH ?2)[\s_-]*0*(\d+)", naam, re.I)
    if not m:
        return "" if naam.lower() in ("unknown", "onbekend") else naam
    soort = m[1].upper().replace(" ", "")
    return soort + ("-" if soort == "SH2" else "") + m[2]


def lees_opname(pad, plek):
    kop = lees_header(pad)
    naam = re.search(r"Stacked_(\d+)_(.+?)_([\d.]+)s", pad.name, re.I)
    exp = getal(kop, "EXPTIME", "EXPOSURE") or (float(naam[3]) if naam else None)
    aantal = int(getal(kop, "STACKCNT") or (naam[1] if naam else 1))
    totaal = getal(kop, "LIVETIME") or (exp * aantal if exp else None)
    start = None
    if kop.get("DATE-OBS"):
        d = datetime.fromisoformat(kop["DATE-OBS"].replace("Z", "+00:00"))
        start = int((d if d.tzinfo else d.replace(tzinfo=timezone.utc)).timestamp() * 1000)
    rond = lambda x: None if x is None else round(x, 2)  # niet preciezer dan nodig
    return {
        "obj": object_id(kop.get("OBJECT") or (naam[2] if naam else "")),
        "start": start, "exp": exp, "aantal": aantal, "totaal": totaal,
        "filter": kop.get("FILTER", ""), "ra": getal(kop, "RA", "CRVAL1"),
        "dec": getal(kop, "DEC", "CRVAL2"), "lat": rond(getal(kop, "SITELAT")),
        "lon": rond(getal(kop, "SITELONG")), "temp": getal(kop, "CCD-TEMP"),
        "gain": getal(kop, "GAIN"), "toestel": kop.get("INSTRUME", ""),
        "plek": plek, "bestand": pad.name,
        "_los": "STACKCNT" not in kop and not naam,
    }


def voeg_samen(opnames):
    """Losse subs van hetzelfde object, dezelfde nacht en hetzelfde filter worden één opname."""
    klaar, groepen = [], {}
    for o in sorted(opnames, key=lambda o: (o["start"] or 0, o["bestand"])):
        if o.pop("_los"):
            nacht = o["start"] and (datetime.fromtimestamp(o["start"] / 1000) - timedelta(hours=12)).date()
            sleutel = (o["obj"], nacht, o["filter"], o["exp"])
            if sleutel in groepen:
                g = groepen[sleutel]
                g["aantal"] += 1
                g["totaal"] = (g["totaal"] or 0) + (o["exp"] or 0)
                continue
            groepen[sleutel] = o
        klaar.append(o)
    for o in klaar:  # vaste id, zodat opnieuw scannen geen dubbele rijen geeft
        o["id"] = hashlib.sha1(f"{o['obj']}|{o['start']}|{o['bestand']}".encode()).hexdigest()[:16]
    return klaar


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("map", type=Path)
    p.add_argument("--plek", default="")
    p.add_argument("--uit", type=Path, default=Path("."))
    a = p.parse_args()
    if not a.map.is_dir():
        p.error(f"map niet gevonden: {a.map}")
    gelezen = []
    for pad in sorted(a.map.rglob("*")):
        if pad.suffix.lower() not in (".fit", ".fits", ".fts"):
            continue
        try:
            gelezen.append(lees_opname(pad, a.plek))
        except (ValueError, OSError) as fout:
            print(f"Overgeslagen: {pad.name} ({fout})")
    opnames = voeg_samen(gelezen)
    a.uit.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(a.uit / "astro.db")
    with con:
        con.execute("CREATE TABLE IF NOT EXISTS opnames (id TEXT PRIMARY KEY, obj TEXT, start INTEGER, exp REAL, "
                    "aantal INTEGER, totaal REAL, filter TEXT, ra REAL, dec REAL, lat REAL, lon REAL, temp REAL, "
                    "gain REAL, toestel TEXT, plek TEXT, bestand TEXT)")
        con.executemany(f"INSERT OR REPLACE INTO opnames VALUES ({','.join('?' * len(KOLOMMEN))})",
                        [[o[k] for k in KOLOMMEN] for o in opnames])
    con.close()
    (a.uit / "astro-import.json").write_text(
        json.dumps({"versie": 1, "opnames": opnames}, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{len(gelezen)} bestanden gelezen, {len(opnames)} opnames bewaard in astro.db en astro-import.json")
    for obj in sorted({o["obj"] for o in opnames}):
        uren = sum(o["totaal"] or 0 for o in opnames if o["obj"] == obj) / 3600
        print(f"  {obj or 'onbekend object'}: {uren:.1f} uur")


if __name__ == "__main__":
    main()
