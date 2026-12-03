"""Zápis do Postgresu (lokálny alebo Supabase – stačí DATABASE_URL)."""

from __future__ import annotations

import json
import os
from dataclasses import dataclass, field
from datetime import date

import psycopg
from psycopg.rows import dict_row

from . import normalize as N
from .taxonomy import DISTRICTS, Cat, iter_categories


def connect() -> psycopg.Connection:
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise SystemExit("Chýba DATABASE_URL (napr. postgresql://postgres:heslo@db.xxx.supabase.co:5432/postgres)")
    return psycopg.connect(url, row_factory=dict_row, autocommit=False)


# ---------------------------------------------------------------------------
# Seed číselníkov
# ---------------------------------------------------------------------------
def seed(conn: psycopg.Connection) -> None:
    with conn.cursor() as cur:
        for d in DISTRICTS:
            cur.execute(
                """insert into districts(id, slug, name, okres) values (%s,%s,%s,%s)
                   on conflict (id) do update set slug=excluded.slug, name=excluded.name, okres=excluded.okres""",
                (d.id, d.slug, d.name, d.okres),
            )
        for cat, parent_slug, kind, sort in iter_categories():
            cur.execute(
                """insert into categories(parent_id, slug, name, name_plural, kind, nace_codes, icon, sort)
                   values ((select id from categories where slug = %s), %s, %s, %s, %s, %s, %s, %s)
                   on conflict (slug) do update set
                     parent_id = excluded.parent_id, name = excluded.name, name_plural = excluded.name_plural,
                     kind = excluded.kind, nace_codes = excluded.nace_codes, icon = excluded.icon, sort = excluded.sort""",
                (parent_slug, cat.slug, cat.name, cat.plural or cat.name, kind, list(cat.nace), cat.icon, sort),
            )
    conn.commit()


def refresh_counts(conn: psycopg.Connection) -> None:
    with conn.cursor() as cur:
        # Adresy len s „Bratislava“ (bez mestskej časti): doplň MČ podľa PSČ – mapovanie
        # PSČ → MČ sa učí z adries, kde MČ poznáme (väčšinový výskyt).
        cur.execute("""
            with m as (
              select postal_code, district_id,
                     row_number() over (partition by postal_code order by count(*) desc) rn
              from locations where district_id is not null and postal_code is not null
              group by postal_code, district_id)
            update locations l set district_id = m.district_id
            from m where m.rn = 1 and l.district_id is null and l.postal_code = m.postal_code""")
        cur.execute("refresh materialized view category_district_counts")
    conn.commit()


# ---------------------------------------------------------------------------
# Upsert subjektu
# ---------------------------------------------------------------------------
@dataclass
class Address:
    municipality: str
    street: str | None = None
    building_no: str | None = None
    postal_code: str | None = None
    kind: str = "seat"
    lat: float | None = None
    lng: float | None = None


@dataclass
class SubjectRecord:
    source: str
    source_id: str
    kind: str
    name: str
    address: Address
    ico: str | None = None
    legal_form: str | None = None
    established_on: date | None = None
    terminated_on: date | None = None
    nace_code: str | None = None
    categories: list[Cat] = field(default_factory=list)
    website: str | None = None
    emails: list[str] = field(default_factory=list)
    phones: list[str] = field(default_factory=list)
    doctor_name: str | None = None
    specialties: list[str] = field(default_factory=list)
    specialty_names: list[str] = field(default_factory=list)
    insurers: list[str] = field(default_factory=list)
    accepts_new_patients: bool | None = None
    source_url: str | None = None
    raw: dict | None = None
    # Pri zdravotníckych záznamoch: smie sa pripojiť k existujúcej firme s rovnakým IČO
    merge_by_ico: bool = True


class Upserter:
    def __init__(self, conn: psycopg.Connection):
        self.conn = conn
        self.cat_ids: dict[str, int] = {}
        self.cat_names: dict[str, str] = {}
        with conn.cursor() as cur:
            cur.execute("select id, slug, name, name_plural from categories")
            for r in cur.fetchall():
                self.cat_ids[r["slug"]] = r["id"]
                self.cat_names[r["slug"]] = f'{r["name"]} {r["name_plural"] or ""}'
            cur.execute("select source, source_id from suppressions")
            self.suppressed = {(r["source"], r["source_id"]) for r in cur.fetchall()}
        self.stats = {"inserted": 0, "updated": 0, "merged": 0, "skipped": 0}

    def exists(self, source: str, source_id: str) -> bool:
        with self.conn.cursor() as cur:
            cur.execute("select 1 from subject_sources where source=%s and source_id=%s", (source, source_id))
            return cur.fetchone() is not None

    def _unique_slug(self, cur, base: str, ico: str | None) -> str:
        candidates = [base]
        if ico:
            candidates.append(f"{base}-{ico}")
        for cand in candidates:
            cur.execute("select 1 from subjects where slug = %s", (cand,))
            if not cur.fetchone():
                return cand
        cur.execute("select nextval(pg_get_serial_sequence('subjects','id')) as n")
        return f"{base}-{cur.fetchone()['n']}"

    def _find_existing(self, cur, rec: SubjectRecord) -> tuple[int | None, bool]:
        cur.execute("select subject_id from subject_sources where source=%s and source_id=%s",
                    (rec.source, rec.source_id))
        row = cur.fetchone()
        if row:
            return row["subject_id"], False
        if rec.ico and rec.merge_by_ico:
            # Pripoj sa k subjektu s rovnakým IČO, ktorý ešte nemá záznam z tohto zdroja
            # (napr. ambulancia z registra PZS ↔ s.r.o. z RPO).
            # Zdravotnícky záznam sa pripojí iba k subjektu, ktorý sám je zo zdravotníctva
            # (inak by sa z univerzity alebo mestskej časti s „ambulanciou“ stala ambulancia).
            health_ok = rec.kind != "healthcare"
            cur.execute(
                """select s.id from subjects s
                   where s.ico = %s
                     and not exists (select 1 from subject_sources ss
                                     where ss.subject_id = s.id and ss.source = %s)
                     and (%s or s.kind = 'healthcare'
                          or s.nace_code like '86%%' or s.nace_code in ('4773', '4774')
                          or (s.nace_code is null and s.kind = 'sole_trader'))
                   order by s.id limit 1""",
                (rec.ico, rec.source, health_ok),
            )
            row = cur.fetchone()
            if row:
                return row["id"], True
        return None, False

    def upsert(self, rec: SubjectRecord) -> int | None:
        if (rec.source, rec.source_id) in self.suppressed:
            self.stats["skipped"] += 1
            return None

        district = N.match_district(rec.address.municipality, rec.address.postal_code)
        primary = rec.categories[0] if rec.categories else N.category_for_nace(rec.nace_code)
        cats: list[Cat] = list(rec.categories) or ([primary] if primary else [])
        cat_slugs: set[str] = set()
        for cat in cats:
            cat_slugs.add(cat.slug)
            parent = N.parent_of(cat)
            if parent:
                cat_slugs.add(parent.slug)

        keywords = _dedupe_words(filter(None, [
            *(self.cat_names.get(s, "") for s in cat_slugs),
            *rec.specialty_names,
            district.name if district else None,
            rec.address.street, rec.legal_form, rec.ico,
        ]))
        phones = sorted({p for p in (N.normalize_phone(x) for x in rec.phones) if p})
        emails = sorted({e for e in (N.normalize_email(x) for x in rec.emails) if e})
        is_active = rec.terminated_on is None or rec.terminated_on > date.today()
        primary_id = self.cat_ids.get(primary.slug) if primary else None

        with self.conn.cursor() as cur:
            sid, merged = self._find_existing(cur, rec)
            if sid is None:
                slug = self._unique_slug(cur, N.slugify(rec.name), rec.ico)
                cur.execute(
                    """insert into subjects(kind, name, slug, ico, legal_form, established_on, terminated_on,
                         is_active, website, emails, phones, doctor_name, specialties, insurers,
                         accepts_new_patients, primary_category_id, nace_code, keywords)
                       values (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) returning id""",
                    (rec.kind, N.clean_name(rec.name), slug, rec.ico, rec.legal_form, rec.established_on,
                     rec.terminated_on, is_active, rec.website, emails, phones, rec.doctor_name,
                     rec.specialties, rec.insurers, rec.accepts_new_patients, primary_id,
                     rec.nace_code, keywords),
                )
                sid = cur.fetchone()["id"]
                self.stats["inserted"] += 1
            else:
                # Údaje z registra prepíšu registrové polia; kontakty sa zlúčia.
                # Zdravotnícky záznam má prednosť pri kategórii a druhu subjektu.
                health = rec.kind == "healthcare"
                cur.execute(
                    """update subjects set
                         kind = case when %(health)s then 'healthcare' else kind end,
                         name = case when %(health)s and kind <> 'healthcare' then name else %(name)s end,
                         ico = coalesce(%(ico)s, ico),
                         legal_form = coalesce(%(legal_form)s, legal_form),
                         established_on = coalesce(%(est)s, established_on),
                         terminated_on = case when %(health)s then terminated_on else %(term)s end,
                         is_active = case when %(health)s then is_active or %(active)s else %(active)s end,
                         website = coalesce(website, %(website)s),
                         emails = (select array(select distinct unnest(emails || %(emails)s::text[]))),
                         phones = (select array(select distinct unnest(phones || %(phones)s::text[]))),
                         doctor_name = coalesce(%(doctor)s, doctor_name),
                         specialties = (select array(select distinct unnest(specialties || %(spec)s::text[]))),
                         insurers = case when %(health)s then %(ins)s::text[] else insurers end,
                         accepts_new_patients = coalesce(%(anp)s, accepts_new_patients),
                         primary_category_id = case when %(health)s or primary_category_id is null
                                                    then coalesce(%(pcat)s, primary_category_id)
                                                    else primary_category_id end,
                         nace_code = coalesce(%(nace)s, nace_code),
                         keywords = case when %(merged)s then keywords || ' ' || %(kw)s else %(kw)s end
                       where id = %(id)s""",
                    dict(health=health, name=N.clean_name(rec.name), ico=rec.ico, legal_form=rec.legal_form,
                         est=rec.established_on, term=rec.terminated_on, active=is_active,
                         website=rec.website, emails=emails, phones=phones, doctor=rec.doctor_name,
                         spec=rec.specialties, ins=rec.insurers, anp=rec.accepts_new_patients,
                         pcat=primary_id, nace=rec.nace_code, kw=keywords, merged=merged, id=sid),
                )
                self.stats["merged" if merged else "updated"] += 1

            # kategórie
            for s in cat_slugs:
                if s in self.cat_ids:
                    cur.execute("insert into subject_categories values (%s,%s) on conflict do nothing",
                                (sid, self.cat_ids[s]))

            # adresa zo zdroja – nahradí predchádzajúcu adresu z rovnakého druhu
            a = rec.address
            cur.execute("delete from locations where subject_id=%s and kind=%s", (sid, a.kind))
            cur.execute("select exists(select 1 from locations where subject_id=%s and is_primary) as p", (sid,))
            has_primary = cur.fetchone()["p"]
            # pri ambulanciách je primárna adresa miesto prevádzky, nie sídlo
            make_primary = not has_primary or (rec.kind == "healthcare" and a.kind == "office")
            if make_primary:
                cur.execute("update locations set is_primary=false where subject_id=%s", (sid,))
            cur.execute(
                """insert into locations(subject_id, is_primary, kind, street, building_no, postal_code,
                     municipality, district_id, lat, lng) values (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
                (sid, make_primary, a.kind, a.street, a.building_no, a.postal_code, a.municipality,
                 district.id if district else None, a.lat, a.lng),
            )

            cur.execute(
                """insert into subject_sources(subject_id, source, source_id, source_url, raw)
                   values (%s,%s,%s,%s,%s)
                   on conflict (source, source_id) do update set
                     subject_id=excluded.subject_id, fetched_at=now(), raw=excluded.raw,
                     source_url=excluded.source_url""",
                (sid, rec.source, rec.source_id, rec.source_url, json.dumps(rec.raw, default=str) if rec.raw else None),
            )
            update_completeness(cur, sid)
        return sid


def _dedupe_words(parts) -> str:
    seen: set[str] = set()
    out = []
    for w in " ".join(parts).split():
        k = w.lower()
        if k not in seen:
            seen.add(k)
            out.append(w)
    return " ".join(out)


def update_completeness(cur, sid: int) -> None:
    cur.execute(
        """update subjects s set completeness = least(100,
             20
             + case when website is not null then 20 else 0 end
             + case when cardinality(phones) > 0 then 20 else 0 end
             + case when cardinality(emails) > 0 then 15 else 0 end
             + case when description is not null then 10 else 0 end
             + case when opening_hours is not null then 10 else 0 end
             + case when exists(select 1 from locations l where l.subject_id = s.id and l.district_id is not null)
                    then 5 else 0 end)
           where id = %s""",
        (sid,),
    )
