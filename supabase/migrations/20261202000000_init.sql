-- Firemný adresár – základná schéma
-- Funguje na Supabase (Postgres 15+) aj na čistom Postgres 16.

create extension if not exists unaccent;
create extension if not exists pg_trgm;

-- unaccent() nie je IMMUTABLE, takže ho nejde priamo použiť v indexoch
-- a generovaných stĺpcoch. Toto je štandardný obal.
create or replace function f_unaccent(text) returns text
  language sql immutable parallel safe strict
  as $$ select public.unaccent('public.unaccent'::regdictionary, $1) $$;

-- Normalizovaný text na vyhľadávanie: bez diakritiky, malými písmenami.
create or replace function f_norm(text) returns text
  language sql immutable parallel safe strict
  as $$ select lower(f_unaccent($1)) $$;

-- ---------------------------------------------------------------------------
-- Číselníky
-- ---------------------------------------------------------------------------

-- Mestské časti Bratislavy (a okresy BA I–V).
create table districts (
  id          smallint primary key,
  slug        text not null unique,
  name        text not null,
  okres       text not null,          -- "Bratislava I" ... "Bratislava V"
  aliases     text[] not null default '{}'  -- varianty názvov v registroch
);

-- Stromové kategórie. kind = 'firma' | 'zdravotnictvo'.
create table categories (
  id          serial primary key,
  parent_id   int references categories(id) on delete cascade,
  slug        text not null unique,
  name        text not null,
  name_plural text,                    -- "Zubári", "Autoservisy" – pre SEO nadpisy
  kind        text not null check (kind in ('firma', 'zdravotnictvo')),
  nace_codes  text[] not null default '{}', -- prefixy SK NACE (napr. '45.2', '86.23')
  health_codes text[] not null default '{}',-- kódy odborností (napr. '014' = stomatológia)
  icon        text,
  sort        int not null default 0
);
create index categories_parent_idx on categories(parent_id);

-- ---------------------------------------------------------------------------
-- Subjekty (firmy, živnostníci, ambulancie, lekári)
-- ---------------------------------------------------------------------------

create table subjects (
  id               bigserial primary key,
  kind             text not null check (kind in
                     ('company', 'sole_trader', 'healthcare', 'public_body', 'nonprofit', 'other')),
  name             text not null,
  slug             text not null unique,
  ico              text,
  legal_form       text,
  description      text,
  established_on   date,
  terminated_on    date,
  is_active        boolean not null default true,
  -- Kontakty (z registrov alebo z webu cez Scrapling)
  website          text,
  emails           text[] not null default '{}',
  phones           text[] not null default '{}',   -- E.164, napr. +421905123456
  socials          jsonb  not null default '{}',   -- {"facebook": "...", "instagram": "..."}
  opening_hours    jsonb,                          -- {"mo": [["08:00","16:00"]], ...}
  -- Zdravotníctvo
  doctor_name      text,                           -- odborný zástupca / lekár
  specialties      text[] not null default '{}',   -- kódy odborností
  insurers         text[] not null default '{}',   -- 'vszp' | 'dovera' | 'union'
  accepts_new_patients boolean,
  -- Kategórie
  primary_category_id int references categories(id),
  nace_code        text,
  -- Vyhľadávanie: kľúčové slová (názvy kategórií, mestská časť, ulica …)
  keywords         text not null default '',
  search_tsv       tsvector generated always as (
                     setweight(to_tsvector('simple', f_norm(name)), 'A') ||
                     setweight(to_tsvector('simple', f_norm(coalesce(doctor_name, ''))), 'A') ||
                     setweight(to_tsvector('simple', f_norm(keywords)), 'B') ||
                     setweight(to_tsvector('simple', f_norm(coalesce(description, ''))), 'C')
                   ) stored,
  -- Hodnotenie úplnosti profilu (0–100), používa sa pri radení
  completeness     smallint not null default 0,
  enriched_at      timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index subjects_ico_idx        on subjects(ico);
create index subjects_active_idx     on subjects(is_active);
create index subjects_kind_idx       on subjects(kind);
create index subjects_primary_cat_idx on subjects(primary_category_id);
create index subjects_tsv_idx        on subjects using gin(search_tsv);
create index subjects_name_trgm_idx  on subjects using gin(f_norm(name) gin_trgm_ops);
create index subjects_insurers_idx   on subjects using gin(insurers);

create table subject_categories (
  subject_id  bigint not null references subjects(id) on delete cascade,
  category_id int    not null references categories(id) on delete cascade,
  primary key (subject_id, category_id)
);
create index subject_categories_cat_idx on subject_categories(category_id);

-- Prevádzky / adresy. Subjekt môže mať viac adries (sídlo + prevádzky).
create table locations (
  id           bigserial primary key,
  subject_id   bigint not null references subjects(id) on delete cascade,
  is_primary   boolean not null default false,
  kind         text not null default 'seat' check (kind in ('seat', 'branch', 'office')),
  street       text,
  building_no  text,
  postal_code  text,
  municipality text not null,
  district_id  smallint references districts(id),
  lat          double precision,
  lng          double precision
);
create index locations_subject_idx  on locations(subject_id);
create index locations_district_idx on locations(district_id);

-- Pôvod každého záznamu – audit, deduplikácia a GDPR.
create table subject_sources (
  id          bigserial primary key,
  subject_id  bigint not null references subjects(id) on delete cascade,
  source      text not null,       -- 'rpo' | 'pzs' | 'web' | ...
  source_id   text not null,       -- ID v zdrojovom systéme
  source_url  text,
  fetched_at  timestamptz not null default now(),
  raw         jsonb,
  unique (source, source_id)
);
create index subject_sources_subject_idx on subject_sources(subject_id);

-- Žiadosti o opravu / výmaz (GDPR, „nahlásiť chybu“).
create table change_requests (
  id          bigserial primary key,
  subject_id  bigint references subjects(id) on delete set null,
  type        text not null check (type in ('correction', 'removal', 'claim')),
  message     text not null,
  contact     text,
  status      text not null default 'new' check (status in ('new', 'done', 'rejected')),
  created_at  timestamptz not null default now()
);

-- Subjekty, ktoré nesmú byť znovu importované (vybavená žiadosť o výmaz).
create table suppressions (
  source     text not null,
  source_id  text not null,
  reason     text,
  created_at timestamptz not null default now(),
  primary key (source, source_id)
);

create or replace function touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger subjects_touch before update on subjects
  for each row execute function touch_updated_at();

-- Počty subjektov v kategórii × mestskej časti (pre filtre a SEO stránky).
create materialized view category_district_counts as
  select sc.category_id, l.district_id, count(distinct s.id)::int as n
  from subjects s
  join subject_categories sc on sc.subject_id = s.id
  join locations l on l.subject_id = s.id and l.is_primary
  where s.is_active
  group by sc.category_id, l.district_id;
create unique index category_district_counts_uq
  on category_district_counts(category_id, coalesce(district_id, -1));

-- ---------------------------------------------------------------------------
-- Supabase: verejné čítanie cez RLS (web používa len SELECT)
-- ---------------------------------------------------------------------------
alter table districts          enable row level security;
alter table categories         enable row level security;
alter table subjects           enable row level security;
alter table subject_categories enable row level security;
alter table locations          enable row level security;
alter table subject_sources    enable row level security;
alter table change_requests    enable row level security;
alter table suppressions       enable row level security;

create policy read_all on districts          for select using (true);
create policy read_all on categories         for select using (true);
create policy read_active on subjects        for select using (is_active);
create policy read_all on subject_categories for select using (true);
create policy read_all on locations          for select using (true);
