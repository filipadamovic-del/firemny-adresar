"""Import poskytovateľov zdravotnej starostlivosti (ambulancie, lekári, lekárne).

Zdroj: ÚDZS – „Kódy poskytovateľov zdravotnej starostlivosti“ (XLSX, ~35 000 riadkov
za celé SK). Odkaz na súbor sa mení s dátumom, preto ho hľadáme na stránke ÚDZS
pomocou Scrapling.

Stĺpce: ico, pzs_kod, nazov_pzs, Obec, PSC, Ulica cislo OU, Obec OU, PSC OU,
Platnost_od, Platnost_do  (OU = miesto prevádzky / ambulancie)

pzs_kod má 12 znakov, znaky 7–9 sú kód odbornosti (číselník NCZI č. 34,
napr. 020 = všeobecné lekárstvo, 802 = zubné lekárstvo, 160 = lekárenstvo).

Jeden poskytovateľ má často viac kódov (napr. nemocnica = desiatky oddelení),
preto riadky zoskupujeme podľa (IČO, adresa prevádzky) → jeden subjekt so
zoznamom odborností.
"""

from __future__ import annotations

import logging
import os
import re
import tempfile
import urllib.request
import xml.etree.ElementTree as ET
from collections import Counter, defaultdict
from datetime import date, datetime

from .. import normalize as N
from ..db import Address, SubjectRecord, Upserter
from ..taxonomy import ZDRAVOTNICTVO, Cat

log = logging.getLogger(__name__)

UDZS_PAGE = ("https://www.udzs-sk.sk/urad/"
             "kody-poskytovatelov-zdravotnej-starostlivosti-a-zdravotnickych-pracovnikov/")
SPECIALTY_XML = ("https://www.nczisk.sk/Documents/standardy/standardy_zdravotnickej_informatiky/"
                 "Ciselniky/34.xml")
NS = {"n": "http://eHealth.gov.sk/JRUZ/v1"}
TITLE_RE = re.compile(r"^(MUDr|MDDr|PharmDr|Mgr|PhDr|Bc|doc|prof|Ing)\.", re.I)
FALLBACK = next(c for c in ZDRAVOTNICTVO.children if c.slug == "ine-ambulancie")


# ---------------------------------------------------------------------------
# Sťahovanie
# ---------------------------------------------------------------------------
def find_xlsx_url() -> str:
    """Nájde aktuálny odkaz na VyberKpWeb_*.xlsx na stránke ÚDZS (Scrapling)."""
    from scrapling.fetchers import Fetcher

    from ..enrich.website import HEADERS

    page = Fetcher.get(UDZS_PAGE, headers=HEADERS, stealthy_headers=False, timeout=30)
    links = [h for h in page.css("a::attr(href)").getall() if re.search(r"VyberKp.*\.xlsx$", h, re.I)]
    if not links:
        raise RuntimeError("Na stránke ÚDZS sa nenašiel odkaz na XLSX s kódmi poskytovateľov")
    # najnovší podľa dátumu v ceste /uploads/RRRR/MM/
    links.sort(key=lambda h: re.findall(r"/(\d{4})/(\d{2})/", h) or [("0", "0")], reverse=True)
    return links[0]


def load_specialties(path: str | None = None) -> dict[str, str]:
    """Kód odbornosti (3 znaky) → názov."""
    if path is None:
        with urllib.request.urlopen(SPECIALTY_XML, timeout=60) as r:
            data = r.read()
    else:
        data = open(path, "rb").read()
    root = ET.fromstring(data)
    out = {}
    for it in root.iterfind(".//n:PolozkaCiselnika", NS):
        code = it.findtext("n:Skratka", namespaces=NS)
        name = it.findtext("n:displayName", namespaces=NS)
        if code and name:
            out[code.strip()] = name.strip()
    return out


# ---------------------------------------------------------------------------
# Spracovanie
# ---------------------------------------------------------------------------
def _split_street(s: str | None) -> tuple[str | None, str | None]:
    s = re.sub(r"\s+", " ", s or "").strip()
    if not s:
        return None, None
    m = re.match(r"^(.*?)[\s,]+(\d+[\w]*(?:[/\-]\d*[\w]*)*)$", s)
    return (m.group(1), m.group(2)) if m else (s, None)


def _fmt_psc(psc) -> str | None:
    d = re.sub(r"\D", "", str(psc or ""))
    return f"{d[:3]} {d[3:]}" if len(d) == 5 else None


def _active(valid_to) -> bool:
    if valid_to in (None, ""):
        return True
    if isinstance(valid_to, datetime):
        valid_to = valid_to.date()
    if isinstance(valid_to, str):
        try:
            valid_to = date.fromisoformat(valid_to[:10])
        except ValueError:
            return True
    return valid_to > date.today()


def read_rows(path: str):
    import openpyxl

    wb = openpyxl.load_workbook(path, read_only=True)
    rows = wb.active.iter_rows(values_only=True)
    header = [str(h).strip() for h in next(rows)]
    idx = {h: i for i, h in enumerate(header)}
    for r in rows:
        yield {h: r[i] for h, i in idx.items()}


def build_records(rows, specialties: dict[str, str]) -> list[SubjectRecord]:
    groups: dict[tuple[str, str], list[dict]] = defaultdict(list)
    for r in rows:
        if not N.is_bratislava(r.get("Obec OU")) or not _active(r.get("Platnost_do")):
            continue
        ico = str(r.get("ico") or "").strip().zfill(8) if r.get("ico") else ""
        key = (ico or str(r.get("nazov_pzs")), N.norm(str(r.get("Ulica cislo OU") or "")))
        groups[key].append(r)

    out: list[SubjectRecord] = []
    for (ico, street_key), rs in groups.items():
        name = Counter(re.sub(r"\s+", " ", str(r["nazov_pzs"])).strip() for r in rs).most_common(1)[0][0]
        codes = [str(r["pzs_kod"])[6:9] for r in rs if r.get("pzs_kod")]
        code_counts = Counter(codes)
        spec_names = [specialties.get(c, "") for c, _ in code_counts.most_common()]
        if not any(spec_names):
            # kódy mimo číselníka odborností (napr. 647, 993 – školy, domovy seniorov,
            # úrady) nie sú ambulancie pre verejnosť
            continue
        cats: list[Cat] = []
        for sn in spec_names:
            for cat in N.categories_for_specialty(sn):
                if cat not in cats:
                    cats.append(cat)
        if not cats:
            cats = [FALLBACK]
        street, number = _split_street(rs[0].get("Ulica cislo OU"))
        out.append(SubjectRecord(
            source="pzs",
            source_id=f"{ico}|{street_key}",
            kind="healthcare",
            name=name,
            ico=ico or None,
            categories=cats,
            doctor_name=name if TITLE_RE.match(name) else None,
            specialties=sorted(set(codes)),
            specialty_names=[s for s in spec_names if s],
            address=Address(
                municipality=str(rs[0].get("Obec OU") or "Bratislava"),
                street=street,
                building_no=number,
                postal_code=_fmt_psc(rs[0].get("PSC OU")),
                kind="office",
            ),
            raw={"pzs_kody": sorted(str(r["pzs_kod"]) for r in rs)},
        ))
    return out


def run(conn, files: list[str], download: bool = False, limit: int | None = None,
        specialties_file: str | None = None) -> dict:
    specialties = load_specialties(specialties_file)
    log.info("číselník odborností: %d položiek", len(specialties))
    up = Upserter(conn)

    def process(path: str) -> int:
        recs = build_records(read_rows(path), specialties)
        log.info("%s: %d bratislavských prevádzok", os.path.basename(path), len(recs))
        n = 0
        for rec in recs[:limit] if limit else recs:
            up.upsert(rec)
            n += 1
            if n % 500 == 0:
                conn.commit()
        conn.commit()
        return n

    if files:
        total = sum(process(p) for p in files)
    elif download:
        url = find_xlsx_url()
        log.info("sťahujem %s", url)
        with tempfile.TemporaryDirectory(prefix="pzs-") as tmp:
            path = os.path.join(tmp, "pzs.xlsx")
            req = urllib.request.Request(url, headers={"User-Agent": "FiremnyAdresarBot/0.1"})
            with urllib.request.urlopen(req, timeout=120) as r, open(path, "wb") as f:
                f.write(r.read())
            total = process(path)
    else:
        raise SystemExit("Zadaj --file alebo --download")
    return {"prevadzky": total, **up.stats}
