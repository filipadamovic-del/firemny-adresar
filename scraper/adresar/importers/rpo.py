"""Import z RPO – Register právnických osôb, podnikateľov a orgánov verejnej moci.

Zdroj: dávkové súbory (licencia CC BY 4.0) v S3-kompatibilnom úložisku
  batch-init/init_YYYY-MM-DD_NNN.json.gz   – mesačný úplný snapshot (~1 GB, 23 súborov)
  batch-daily/actual_YYYY-MM-DD.json.gz    – denné zmeny (každý záznam je celý aktuálny stav)
Úložisko drží len posledných ~45 dní.

Formát: {"exportDate":"…","results":[ + jeden JSON objekt na riadok (riadky začínajú
čiarkou) + ]}. Čítame ho po riadkoch, takže pamäť nerastie.

Do adresára berieme subjekty s **aktuálnou** adresou v Bratislave (kód obce
SK0101–SK0105 z číselníka CL000025, prípadne názov obce, ak kód chýba).
"""

from __future__ import annotations

import gzip
import json
import logging
import os
import re
import tempfile
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import date
from typing import Iterator

from .. import normalize as N
from ..db import Address, SubjectRecord, Upserter
from ..taxonomy import DISTRICTS_BY_CODE

log = logging.getLogger(__name__)

BUCKET = "https://frkqbrydxwdp.compat.objectstorage.eu-frankfurt-1.oraclecloud.com/susr-rpo/"
BA_CODE_PREFIXES = ("SK0101", "SK0102", "SK0103", "SK0104", "SK0105")


# ---------------------------------------------------------------------------
# Sťahovanie
# ---------------------------------------------------------------------------
def list_bucket(prefix: str) -> list[str]:
    keys: list[str] = []
    token = None
    while True:
        url = f"{BUCKET}?list-type=2&prefix={prefix}"
        if token:
            url += f"&continuation-token={urllib.parse.quote(token)}"
        with urllib.request.urlopen(url, timeout=60) as r:
            root = ET.fromstring(r.read())
        ns = {"s3": root.tag.split("}")[0].strip("{")} if root.tag.startswith("{") else {}
        q = (lambda t: f"s3:{t}") if ns else (lambda t: t)
        keys += [c.findtext(q("Key"), namespaces=ns) for c in root.findall(q("Contents"), ns)]
        if (root.findtext(q("IsTruncated"), namespaces=ns) or "false") != "true":
            break
        token = root.findtext(q("NextContinuationToken"), namespaces=ns)
    return keys


def latest_files() -> list[str]:
    """Najnovší init snapshot + všetky denné súbory po ňom (v poradí)."""
    init = [k for k in list_bucket("batch-init/") if k.endswith(".json.gz")]
    dates = sorted({m.group(1) for k in init if (m := re.search(r"init_(\d{4}-\d{2}-\d{2})_", k))})
    if not dates:
        raise RuntimeError("V úložisku RPO nie je žiadny init snapshot")
    snap = dates[-1]
    files = sorted(k for k in init if f"init_{snap}_" in k)
    daily = sorted(
        k for k in list_bucket("batch-daily/")
        if (m := re.search(r"actual_(\d{4}-\d{2}-\d{2})", k)) and m.group(1) > snap
    )
    log.info("RPO snapshot %s: %d súborov + %d denných zmien", snap, len(files), len(daily))
    return files + daily


def download_file(key: str, dest_dir: str) -> str:
    path = os.path.join(dest_dir, os.path.basename(key))
    log.info("sťahujem %s", key)
    urllib.request.urlretrieve(BUCKET + key, path)
    return path


# ---------------------------------------------------------------------------
# Parsovanie
# ---------------------------------------------------------------------------
def iter_records(path: str) -> Iterator[dict]:
    opener = gzip.open if path.endswith(".gz") else open
    with opener(path, "rt", encoding="utf-8") as f:
        try:
            yield from _parse_lines(f, path)
        except EOFError:
            log.error("%s je neúplný (prerušené sťahovanie?) – spracované po koniec dát", path)


def _parse_lines(f, path: str) -> Iterator[dict]:
        for i, line in enumerate(f):
            line = line.strip()
            if i == 0 and '"results":[' in line:
                line = line.split('"results":[', 1)[1]
            line = line.lstrip(",")
            if line.endswith("]}"):
                line = line[:-2]
            if not line or line in ("[", "]"):
                continue
            try:
                yield json.loads(line)
            except json.JSONDecodeError:
                log.warning("%s: neplatný riadok %d", os.path.basename(path), i)


def _current(items: list[dict] | None) -> dict | None:
    """Platná položka (bez validTo), inak najnovšia."""
    if not items:
        return None
    live = [x for x in items if not x.get("validTo")]
    pool = live or items
    return max(pool, key=lambda x: x.get("validFrom") or "")


def _ba_address(rec: dict) -> dict | None:
    for a in rec.get("addresses") or []:
        if a.get("validTo"):
            continue
        muni = a.get("municipality") or {}
        code = muni.get("code") or ""
        if code.startswith(BA_CODE_PREFIXES) or (not code and N.is_bratislava(muni.get("value"))):
            return a
    return None


def _fmt_psc(psc: str | None) -> str | None:
    d = re.sub(r"\D", "", psc or "")
    return f"{d[:3]} {d[3:]}" if len(d) == 5 else (psc or None)


def _kind(legal_form: str | None, nace: str | None, source_register: str) -> str:
    lf = N.norm(legal_form)
    if (nace or "").startswith("86") or "zdravotn" in N.norm(source_register):
        return "healthcare"
    if "fyzick" in lf or "rolnik" in lf or "slobodne povolanie" in lf:
        return "sole_trader"
    if re.search(r"\bobec\b|mesto|rozpoctov|prispevkov|statn|verejnopravn|samospravn|vysoka skola", lf):
        return "public_body"
    if re.search(r"zdruzen|nadacia|nezisk|cirkev|nabozen|spolok|fond|politick|odborov|komora|zvaz", lf):
        return "nonprofit"
    return "company"


def _date(s: str | None) -> date | None:
    try:
        return date.fromisoformat(s[:10]) if s else None
    except ValueError:
        return None


def to_record(rec: dict) -> SubjectRecord | None:
    addr = _ba_address(rec)
    if addr is None:
        return None
    name = (_current(rec.get("fullNames")) or {}).get("value")
    if not name:
        return None
    ico = (_current(rec.get("identifiers")) or {}).get("value")
    lf = ((_current(rec.get("legalForms")) or {}).get("value") or {}).get("value")
    main = ((rec.get("statisticalCodes") or {}).get("mainActivity") or {})
    nace = main.get("code")
    src = ((rec.get("sourceRegister") or {}).get("value") or {}).get("value") or ""
    muni = addr.get("municipality") or {}
    district = DISTRICTS_BY_CODE.get(muni.get("code") or "")
    building = addr.get("buildingNumber") or ""
    reg = addr.get("regNumber")
    if reg and str(reg) != "0":
        building = f"{reg}/{building}" if building else str(reg)
    return SubjectRecord(
        source="rpo",
        source_id=str(rec["id"]),
        kind=_kind(lf, nace, src),
        name=name,
        ico=ico,
        legal_form=lf,
        established_on=_date(rec.get("establishment")),
        terminated_on=_date(rec.get("termination")),
        nace_code=nace,
        specialty_names=[main["value"]] if main.get("value") else [],
        address=Address(
            # názov MČ z kódu je presnejší ako voľný text
            municipality=f"Bratislava - {district.name}" if district else (muni.get("value") or "Bratislava"),
            street=addr.get("street"),
            building_no=building or None,
            postal_code=_fmt_psc((addr.get("postalCodes") or [None])[0]),
            kind="seat",
        ),
        raw={"sourceRegister": src, "mainActivity": main.get("value"), "legalForm": lf},
    )


# ---------------------------------------------------------------------------
# Beh
# ---------------------------------------------------------------------------
def import_file(up: Upserter, path: str, limit: int | None = None, commit_every: int = 1000) -> int:
    n = 0
    seen = 0
    for raw in iter_records(path):
        seen += 1
        rec = to_record(raw)
        if rec is None:
            continue
        if rec.terminated_on and rec.terminated_on <= date.today():
            # zaniknuté nové subjekty nepridávame, existujúce deaktivujeme
            if not up.exists(rec.source, rec.source_id):
                continue
        up.upsert(rec)
        n += 1
        if n % commit_every == 0:
            up.conn.commit()
            log.info("%s: %d bratislavských z %d záznamov", os.path.basename(path), n, seen)
        if limit and n >= limit:
            break
    up.conn.commit()
    log.info("%s: hotovo, %d bratislavských z %d záznamov", os.path.basename(path), n, seen)
    return n


def sample_files(days: int) -> list[str]:
    """Posledných N denných súborov – malá ukážka reálnych dát na lokálny vývoj."""
    daily = sorted(k for k in list_bucket("batch-daily/") if k.endswith(".json.gz"))
    return daily[-days:]


def run(conn, files: list[str], download: bool = False, limit: int | None = None,
        sample_days: int | None = None) -> dict:
    up = Upserter(conn)
    total = 0
    if files:
        for path in files:
            total += import_file(up, path, limit=limit and limit - total)
            if limit and total >= limit:
                break
    elif download:
        with tempfile.TemporaryDirectory(prefix="rpo-") as tmp:
            for key in (sample_files(sample_days) if sample_days else latest_files()):
                path = download_file(key, tmp)
                try:
                    total += import_file(up, path, limit=limit and limit - total)
                finally:
                    os.remove(path)
                if limit and total >= limit:
                    break
    else:
        raise SystemExit("Zadaj --file alebo --download")
    return {"bratislava": total, **up.stats}
