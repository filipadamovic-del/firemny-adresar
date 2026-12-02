"""Obohatenie subjektov z ich vlastných webov pomocou Scrapling.

Dva režimy:

* ``enrich`` – subjekt už má web (z registra alebo ručne). Stiahne úvodnú stránku
  a kontaktnú podstránku a vytiahne telefóny, e-maily, sociálne siete, popis
  a otváracie hodiny (najmä zo schema.org JSON-LD).
* ``discover`` – subjekt web nemá. Z názvu sa vygenerujú kandidátne domény
  (napr. „Kvetinárstvo Ruža s.r.o.“ → kvetinarstvoruza.sk) a doména sa prijme
  **iba vtedy, ak sa na webe nájde IČO subjektu**. Slovenské weby podnikateľov
  musia IČO uvádzať (§ 3a Obchodného zákonníka), takže to je spoľahlivý dôkaz.

Slušné správanie: rešpektuje robots.txt, identifikuje sa vlastným User-Agentom,
na jednu doménu ide sekvenčne s pauzou, nesťahuje viac ako pár stránok.
"""

from __future__ import annotations

import json
import logging
import re
import time
import urllib.robotparser
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass, field
from urllib.parse import urljoin, urlparse

from scrapling.fetchers import Fetcher

from .. import normalize as N

log = logging.getLogger(__name__)

USER_AGENT = "FiremnyAdresarBot/0.1 (+https://github.com/filipadamovic-del/firemny-adresar)"
HEADERS = {"User-Agent": USER_AGENT, "Accept-Language": "sk,cs;q=0.8,en;q=0.5"}
PAGE_DELAY_S = 1.0
MAX_PAGES = 4
CONTACT_LINK_RE = re.compile(r"kontakt|contact|o-nas|o_nas|about|impressum|ordinacne|otvaracie|ambulanc", re.I)
SOCIAL_HOSTS = {
    "facebook.com": "facebook", "instagram.com": "instagram", "linkedin.com": "linkedin",
    "youtube.com": "youtube", "tiktok.com": "tiktok", "x.com": "x", "twitter.com": "x",
}
LEGAL_SUFFIX_RE = re.compile(
    r",?\s*\b(s\.?\s*r\.?\s*o\.?|spol\.\s*s\s*r\.\s*o\.|a\.\s*s\.|k\.\s*s\.|v\.\s*o\.\s*s\.|"
    r"o\.\s*z\.|n\.\s*o\.|j\.\s*s\.\s*a\.|druzstvo|družstvo|mudr\.?|mddr\.?|ing\.?|mgr\.?|bc\.?|phd\.?)\s*",
    re.I,
)


@dataclass
class SiteData:
    url: str
    ico_found: bool = False
    emails: set[str] = field(default_factory=set)
    phones: set[str] = field(default_factory=set)
    socials: dict[str, str] = field(default_factory=dict)
    description: str | None = None
    opening_hours: dict | None = None
    pages: int = 0


# ---------------------------------------------------------------------------
# HTTP
# ---------------------------------------------------------------------------
_robots_cache: dict[str, urllib.robotparser.RobotFileParser | None] = {}


def _allowed(url: str) -> bool:
    p = urlparse(url)
    base = f"{p.scheme}://{p.netloc}"
    if base not in _robots_cache:
        rp = urllib.robotparser.RobotFileParser()
        try:
            r = Fetcher.get(base + "/robots.txt", headers=HEADERS, stealthy_headers=False,
                            timeout=10, retries=1)
            if r.status == 200:
                rp.parse(r.body.decode("utf-8", "replace").splitlines() if isinstance(r.body, bytes)
                         else str(r.body).splitlines())
            else:
                rp = None  # bez robots.txt = povolené
        except Exception:  # noqa: BLE001
            rp = None
        _robots_cache[base] = rp
    rp = _robots_cache[base]
    return rp is None or rp.can_fetch(USER_AGENT, url)


def fetch(url: str):
    if not _allowed(url):
        log.info("robots.txt zakazuje %s", url)
        return None
    try:
        r = Fetcher.get(url, headers=HEADERS, stealthy_headers=False, timeout=15, retries=1)
    except Exception as e:  # noqa: BLE001
        log.debug("fetch %s zlyhal: %s", url, e)
        return None
    if r.status != 200:
        return None
    ctype = (r.headers or {}).get("content-type", "")
    if ctype and "html" not in ctype:
        return None
    return r


# ---------------------------------------------------------------------------
# Extrakcia
# ---------------------------------------------------------------------------
DAYS = {"monday": "mo", "tuesday": "tu", "wednesday": "we", "thursday": "th",
        "friday": "fr", "saturday": "sa", "sunday": "su"}
SK_DAYS = {"po": "mo", "ut": "tu", "st": "we", "stv": "th", "št": "th", "pi": "fr", "pia": "fr",
           "so": "sa", "ne": "su"}
DAY_ORDER = ["mo", "tu", "we", "th", "fr", "sa", "su"]


def _jsonld_objects(page) -> list[dict]:
    out: list[dict] = []
    for raw in page.css('script[type="application/ld+json"]::text').getall():
        try:
            data = json.loads(raw)
        except Exception:  # noqa: BLE001
            continue
        stack = data if isinstance(data, list) else [data]
        while stack:
            obj = stack.pop()
            if isinstance(obj, dict):
                out.append(obj)
                if "@graph" in obj and isinstance(obj["@graph"], list):
                    stack.extend(obj["@graph"])
    return out


def _hours_from_jsonld(objs: list[dict]) -> dict | None:
    hours: dict[str, list[list[str]]] = {}
    for o in objs:
        specs = o.get("openingHoursSpecification")
        if isinstance(specs, dict):
            specs = [specs]
        for s in specs or []:
            days = s.get("dayOfWeek")
            days = days if isinstance(days, list) else [days]
            for d in days:
                key = DAYS.get(str(d).rsplit("/", 1)[-1].lower())
                if key and s.get("opens") and s.get("closes"):
                    hours.setdefault(key, []).append([s["opens"][:5], s["closes"][:5]])
        # "openingHours": "Mo-Fr 08:00-16:00"
        oh = o.get("openingHours")
        for item in ([oh] if isinstance(oh, str) else oh or []):
            m = re.match(r"([A-Za-z]{2})(?:-([A-Za-z]{2}))?\s+(\d\d:\d\d)-(\d\d:\d\d)", str(item))
            if m:
                a, b = m.group(1).lower(), (m.group(2) or m.group(1)).lower()
                if a in DAY_ORDER and b in DAY_ORDER:
                    for d in DAY_ORDER[DAY_ORDER.index(a): DAY_ORDER.index(b) + 1]:
                        hours.setdefault(d, []).append([m.group(3), m.group(4)])
    return hours or None


SK_HOURS_RE = re.compile(
    r"\b(po|ut|st|št|stv|pi|pia|so|ne)[a-zA-Zúňíý]*\.?\s*(?:[-–]\s*(po|ut|st|št|stv|pi|pia|so|ne)[a-zA-Zúňíý]*\.?)?"
    r"\s*:?\s*(\d{1,2})[:.](\d{2})\s*[-–]\s*(\d{1,2})[:.](\d{2})",
    re.I,
)


def _hours_from_text(text: str) -> dict | None:
    hours: dict[str, list[list[str]]] = {}
    for m in SK_HOURS_RE.finditer(text):
        a = SK_DAYS.get(m.group(1).lower())
        b = SK_DAYS.get((m.group(2) or m.group(1)).lower())
        if not a or not b:
            continue
        span = DAY_ORDER[DAY_ORDER.index(a): DAY_ORDER.index(b) + 1] or [a]
        rng = [f"{int(m.group(3)):02d}:{m.group(4)}", f"{int(m.group(5)):02d}:{m.group(6)}"]
        for d in span:
            if rng not in hours.get(d, []):
                hours.setdefault(d, []).append(rng)
    return hours if len(hours) >= 2 else None


def extract(page, data: SiteData, ico: str | None) -> list[str]:
    """Vytiahne údaje z jednej stránky; vráti odkazy na kontaktné podstránky."""
    data.pages += 1
    text = page.get_all_text(separator=" ") or ""
    text_compact = re.sub(r"\s+", "", text)
    if ico and ico in text_compact:
        data.ico_found = True

    for href in page.css('a[href^="mailto:"]::attr(href)').getall():
        if (e := N.normalize_email(href)):
            data.emails.add(e)
    for m in N.EMAIL_RE.finditer(text):
        if (e := N.normalize_email(m.group(0))):
            data.emails.add(e)
    for href in page.css('a[href^="tel:"]::attr(href)').getall():
        if (p := N.normalize_phone(href[4:])):
            data.phones.add(p)
    # telefóny z textu len ak sú pri slove tel/mobil (inak by sme chytali IČO, IBAN…)
    for m in re.finditer(r"(?:tel|mobil|mob|phone|telef[oó]n)[^0-9+]{0,12}((?:\+|00)?[\d\s/\-()]{9,20})", text, re.I):
        if (p := N.normalize_phone(m.group(1))):
            data.phones.add(p)

    for href in page.css("a[href]::attr(href)").getall():
        host = urlparse(href).netloc.lower().removeprefix("www.")
        for h, key in SOCIAL_HOSTS.items():
            if host == h or host.endswith("." + h):
                path = urlparse(href).path.strip("/")
                if path and "sharer" not in href and "share" not in path:
                    data.socials.setdefault(key, href.split("?")[0])

    objs = _jsonld_objects(page)
    for o in objs:
        if isinstance(o.get("telephone"), str) and (p := N.normalize_phone(o["telephone"])):
            data.phones.add(p)
        if isinstance(o.get("email"), str) and (e := N.normalize_email(o["email"])):
            data.emails.add(e)
    data.opening_hours = data.opening_hours or _hours_from_jsonld(objs) or _hours_from_text(text)

    if not data.description:
        desc = (page.css('meta[name="description"]::attr(content)').get()
                or page.css('meta[property="og:description"]::attr(content)').get())
        if desc and len(desc.strip()) >= 30:
            data.description = re.sub(r"\s+", " ", desc).strip()[:500]

    links = []
    base_host = urlparse(data.url).netloc
    for href in page.css("a[href]::attr(href)").getall():
        absu = urljoin(str(page.url), href)
        if urlparse(absu).netloc == base_host and CONTACT_LINK_RE.search(href):
            links.append(absu.split("#")[0])
    return list(dict.fromkeys(links))


def scrape_site(url: str, ico: str | None = None) -> SiteData | None:
    home = fetch(url)
    if home is None:
        return None
    data = SiteData(url=str(home.url))
    queue = extract(home, data, ico)
    for link in queue[: MAX_PAGES - 1]:
        time.sleep(PAGE_DELAY_S)
        page = fetch(link)
        if page is not None:
            extract(page, data, ico)
    return data


# ---------------------------------------------------------------------------
# Hľadanie webu podľa názvu
# ---------------------------------------------------------------------------
def candidate_domains(name: str) -> list[str]:
    base = LEGAL_SUFFIX_RE.sub(" ", name)
    base = re.sub(r"[\"'„“”()]", " ", base)
    words = [w for w in re.split(r"[^a-z0-9]+", N.norm(base)) if w]
    if not words:
        return []
    joined = "".join(words)
    dashed = "-".join(words)
    cands = [joined, dashed]
    if len(words) > 2:
        cands.append("".join(words[:2]))
    out = []
    for c in dict.fromkeys(cands):
        if 3 <= len(c) <= 40:
            out += [f"https://www.{c}.sk", f"https://{c}.sk"]
    return out


def discover_website(name: str, ico: str) -> SiteData | None:
    for url in candidate_domains(name):
        data = scrape_site(url, ico)
        if data and data.ico_found:
            return data
    return None


# ---------------------------------------------------------------------------
# Práca s DB
# ---------------------------------------------------------------------------
def _save(conn, sid: int, data: SiteData | None, set_website: bool) -> None:
    from ..db import update_completeness

    with conn.cursor() as cur:
        if data is None:
            cur.execute("update subjects set enriched_at = now() where id = %s", (sid,))
        else:
            cur.execute(
                """update subjects set
                     website = case when %(setweb)s then %(url)s else website end,
                     emails = (select array(select distinct unnest(emails || %(emails)s::text[]))),
                     phones = (select array(select distinct unnest(phones || %(phones)s::text[]))),
                     socials = socials || %(socials)s::jsonb,
                     description = coalesce(description, %(desc)s),
                     opening_hours = coalesce(%(hours)s::jsonb, opening_hours),
                     enriched_at = now()
                   where id = %(id)s""",
                dict(setweb=set_website, url=data.url, emails=sorted(data.emails)[:5],
                     phones=sorted(data.phones)[:5], socials=json.dumps(data.socials),
                     desc=data.description, hours=json.dumps(data.opening_hours) if data.opening_hours else None,
                     id=sid),
            )
            cur.execute(
                """insert into subject_sources(subject_id, source, source_id, source_url, raw)
                   values (%s, 'web', %s, %s, %s)
                   on conflict (source, source_id) do update set fetched_at = now(), raw = excluded.raw""",
                (sid, f"{sid}", data.url, json.dumps({"pages": data.pages, "ico_found": data.ico_found})),
            )
        update_completeness(cur, sid)
    conn.commit()


def run(conn, mode: str = "enrich", limit: int = 100, workers: int = 8, kind: str | None = None) -> dict:
    """mode = 'enrich' (subjekty s webom) alebo 'discover' (hľadanie webu)."""
    with conn.cursor() as cur:
        if mode == "enrich":
            cur.execute(
                """select id, name, ico, website from subjects
                   where is_active and website is not null
                     and (enriched_at is null or enriched_at < now() - interval '30 days')
                     and (%(kind)s::text is null or kind = %(kind)s)
                   order by enriched_at nulls first, id limit %(limit)s""",
                dict(kind=kind, limit=limit),
            )
        else:
            cur.execute(
                """select id, name, ico, null as website from subjects
                   where is_active and website is null and ico is not null and enriched_at is null
                     and kind in ('company', 'sole_trader', 'healthcare')
                     and (%(kind)s::text is null or kind = %(kind)s)
                   order by completeness desc, id limit %(limit)s""",
                dict(kind=kind, limit=limit),
            )
        rows = cur.fetchall()
    conn.commit()

    stats = {"processed": 0, "found": 0}

    def work(row):
        if mode == "enrich":
            url = row["website"] if row["website"].startswith("http") else "https://" + row["website"]
            return row, scrape_site(url, row["ico"])
        return row, discover_website(row["name"], row["ico"])

    with ThreadPoolExecutor(max_workers=workers) as pool:
        futures = [pool.submit(work, r) for r in rows]
        for fut in as_completed(futures):
            try:
                row, data = fut.result()
            except Exception as e:  # noqa: BLE001
                log.warning("chyba pri spracovaní: %s", e)
                continue
            stats["processed"] += 1
            if data:
                stats["found"] += 1
                log.info("%s → %s (tel %d, email %d)", row["name"], data.url, len(data.phones), len(data.emails))
            _save(conn, row["id"], data, set_website=(mode == "discover" and data is not None))
    return stats
