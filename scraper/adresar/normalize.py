"""Normalizácia údajov: slugy, telefóny, mestské časti, mapovanie kategórií."""

from __future__ import annotations

import re
import unicodedata
from functools import lru_cache

from .taxonomy import ALL_ROOTS, DISTRICTS, ZDRAVOTNICTVO, Cat, District


def strip_accents(s: str) -> str:
    return "".join(ch for ch in unicodedata.normalize("NFKD", s) if not unicodedata.combining(ch))


def norm(s: str | None) -> str:
    """Malé písmená, bez diakritiky, zjednotené medzery."""
    if not s:
        return ""
    return re.sub(r"\s+", " ", strip_accents(s).lower()).strip()


def slugify(s: str, max_len: int = 80) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", norm(s)).strip("-")
    return s[:max_len].rstrip("-") or "subjekt"


def clean_name(name: str) -> str:
    name = re.sub(r"\s+", " ", name or "").strip()
    # registre občas vracajú názov celý veľkými písmenami – necháme tak, je to oficiálny názov
    return name


# ---------------------------------------------------------------------------
# Telefóny a e-maily
# ---------------------------------------------------------------------------
PHONE_RE = re.compile(r"(?:\+|00)?\s*(?:421|420)?[\s/\-().]*0?\d(?:[\s/\-().]*\d){7,10}")


def normalize_phone(raw: str | None) -> str | None:
    """Vráti telefón vo formáte E.164 (+421…) alebo None, ak nedáva zmysel."""
    if not raw:
        return None
    digits = re.sub(r"\D", "", raw)
    if raw.strip().startswith("+"):
        pass
    elif digits.startswith("00"):
        digits = digits[2:]
    elif digits.startswith("0"):
        digits = "421" + digits[1:]
    elif len(digits) == 9:  # 905123456
        digits = "421" + digits
    if digits.startswith("421"):
        national = digits[3:]
        if national.startswith("0"):
            national = national[1:]
        # SK: mobil 9 číslic (9xx), pevná linka 8–9 číslic (2xxxxxxxx pre BA)
        if not 8 <= len(national) <= 9:
            return None
        return "+421" + national
    if digits.startswith("420") and len(digits) == 12:
        return "+" + digits
    return None


def format_phone(e164: str) -> str:
    """+421905123456 → +421 905 123 456, +421252621234 → +421 2 5262 1234."""
    if not e164.startswith("+421"):
        return e164
    n = e164[4:]
    if n.startswith("2") and len(n) == 9:
        return f"+421 2 {n[1:5]} {n[5:]}"
    if len(n) == 9:
        return f"+421 {n[:3]} {n[3:6]} {n[6:]}"
    return f"+421 {n}"


EMAIL_RE = re.compile(r"[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,24}")
_EMAIL_JUNK = re.compile(r"\.(png|jpe?g|gif|svg|webp)$|example\.|sentry|wixpress|@2x", re.I)


def normalize_email(raw: str | None) -> str | None:
    if not raw:
        return None
    raw = raw.strip().strip(".").lower()
    if raw.startswith("mailto:"):
        raw = raw[7:].split("?")[0]
    if not EMAIL_RE.fullmatch(raw) or _EMAIL_JUNK.search(raw):
        return None
    return raw


# ---------------------------------------------------------------------------
# Mestské časti
# ---------------------------------------------------------------------------
_DISTRICTS_BY_LEN = sorted(DISTRICTS, key=lambda d: -len(d.name))


def is_bratislava(municipality: str | None) -> bool:
    m = norm(municipality)
    if not m:
        return False
    if "bratislava" in m:
        return True
    return any(norm(d.name) == m for d in DISTRICTS)


def match_district(municipality: str | None, postal_code: str | None = None) -> District | None:
    """'Bratislava - mestská časť Ružinov' → Ružinov. Ak obec je len 'Bratislava',
    skúsi sa PSČ (orientačne)."""
    m = norm(municipality)
    if m:
        for d in _DISTRICTS_BY_LEN:
            if re.search(rf"(^|[\s\-]){re.escape(norm(d.name))}($|[\s,])", m):
                return d
    if postal_code:
        pc = re.sub(r"\D", "", postal_code)
        best: tuple[int, District] | None = None
        for d in DISTRICTS:
            for p in d.postal_prefixes:
                p = re.sub(r"\D", "", p)
                if pc.startswith(p) and (best is None or len(p) > best[0]):
                    best = (len(p), d)
        if best:
            return best[1]
    return None


# ---------------------------------------------------------------------------
# Kategórie
# ---------------------------------------------------------------------------
def _digits(code: str) -> str:
    return re.sub(r"\D", "", code or "")


@lru_cache(maxsize=1)
def _nace_index() -> list[tuple[str, Cat]]:
    """(prefix číslic, kategória) zoradené od najdlhšieho prefixu."""
    out: list[tuple[str, Cat]] = []
    for root in ALL_ROOTS:
        for ch in root.children:
            for p in ch.nace:
                out.append((_digits(p), ch))
    out.sort(key=lambda t: -len(t[0]))
    return out


def category_for_nace(nace_code: str | None) -> Cat | None:
    """Najšpecifickejšia (najdlhší prefix) podkategória pre SK NACE kód."""
    d = _digits(nace_code or "")
    if len(d) < 2:
        return None
    for prefix, cat in _nace_index():
        if d.startswith(prefix):
            return cat
    return None


def categories_for_specialty(specialty_name: str | None) -> list[Cat]:
    n = norm(specialty_name)
    if not n:
        return []
    hits = [ch for ch in ZDRAVOTNICTVO.children if any(re.search(rx, n) for rx in ch.health)]
    return hits


def parent_of(cat: Cat) -> Cat | None:
    for root in ALL_ROOTS:
        if cat in root.children:
            return root
    return None
