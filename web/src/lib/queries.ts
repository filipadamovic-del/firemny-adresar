import { cache } from "react";
import { sql } from "./db";
import { Hours, nowInBratislava } from "./format";

export type Category = {
  id: number;
  parent_id: number | null;
  slug: string;
  name: string;
  name_plural: string | null;
  kind: "firma" | "zdravotnictvo";
  icon: string | null;
  sort: number;
};

export type District = { id: number; slug: string; name: string; okres: string };

export type SubjectRow = {
  id: number;
  slug: string;
  name: string;
  kind: string;
  phones: string[];
  website: string | null;
  opening_hours: Hours | null;
  accepts_new_patients: boolean | null;
  doctor_name: string | null;
  insurers: string[];
  category: string | null;
  category_slug: string | null;
  street: string | null;
  building_no: string | null;
  postal_code: string | null;
  municipality: string | null;
  district: string | null;
  district_slug: string | null;
};

export type SearchParams = {
  q?: string;
  category?: string; // slug
  district?: string; // slug
  insurer?: string;
  newPatients?: boolean;
  openNow?: boolean;
  hasPhone?: boolean;
  hasWeb?: boolean;
  page?: number;
};

export const PAGE_SIZE = 20;
/** Viac strán výsledkov neukazujeme – zabráni prelistovaniu celej databázy. */
export const MAX_PAGES = 10;

// ---------------------------------------------------------------------------
// Číselníky (cache na úrovni requestu)
// ---------------------------------------------------------------------------
export const getCategories = cache(async (): Promise<Category[]> => {
  return sql<Category[]>`select id, parent_id, slug, name, name_plural, kind, icon, sort
                         from categories order by sort, name`;
});

export const getDistricts = cache(async (): Promise<District[]> => {
  return sql<District[]>`select id, slug, name, okres from districts order by name`;
});

export async function getCategoryBySlug(slug: string) {
  return (await getCategories()).find((c) => c.slug === slug) ?? null;
}

export async function getDistrictBySlug(slug: string) {
  return (await getDistricts()).find((d) => d.slug === slug) ?? null;
}

/** Počty aktívnych subjektov: kategória → počet (voliteľne v jednej mestskej časti). */
export const getCategoryCounts = cache(async (districtId?: number | null) => {
  const rows = districtId
    ? await sql<{ category_id: number; n: number }[]>`
        select category_id, n from category_district_counts where district_id = ${districtId}`
    : await sql<{ category_id: number; n: number }[]>`
        select sc.category_id, count(distinct sc.subject_id)::int as n
        from subject_categories sc join subjects s on s.id = sc.subject_id and s.is_active
        group by sc.category_id`;
  return new Map(rows.map((r) => [r.category_id, r.n]));
});

/** Počty v mestských častiach pre kategóriu (alebo celkovo). */
export const getDistrictCounts = cache(async (categoryId?: number | null) => {
  const rows = categoryId
    ? await sql<{ district_id: number; n: number }[]>`
        select district_id, n from category_district_counts
        where category_id = ${categoryId} and district_id is not null`
    : await sql<{ district_id: number; n: number }[]>`
        select l.district_id, count(distinct s.id)::int as n
        from subjects s join locations l on l.subject_id = s.id and l.is_primary
        where s.is_active and l.district_id is not null group by l.district_id`;
  return new Map(rows.map((r) => [r.district_id, r.n]));
});

/** Filtre poisťovňa / noví pacienti ukazujeme, až keď k nim máme dáta. */
export const getHealthExtrasAvailable = cache(async () => {
  const [r] = await sql<{ ok: boolean }[]>`
    select exists(select 1 from subjects
                  where cardinality(insurers) > 0 or accepts_new_patients is not null) as ok`;
  return r.ok;
});

// ---------------------------------------------------------------------------
// Vyhľadávanie
// ---------------------------------------------------------------------------
function normalize(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** "zubar ruzin" → "zubar:* & ruzin:*" (prefixové hľadanie, bez diakritiky). */
export function toTsQuery(q: string): string | null {
  const words = normalize(q)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2)
    .slice(0, 6);
  if (!words.length) return null;
  return words.map((w) => `${w}:*`).join(" & ");
}

export async function search(p: SearchParams) {
  const page = Math.min(MAX_PAGES, Math.max(1, p.page ?? 1));
  const tsq = p.q ? toTsQuery(p.q) : null;
  const qn = p.q ? normalize(p.q.trim()) : null;
  const cat = p.category ? await getCategoryBySlug(p.category) : null;
  const dist = p.district ? await getDistrictBySlug(p.district) : null;
  const now = nowInBratislava();

  const where = sql`
    s.is_active
    ${tsq ? sql`and (s.search_tsv @@ to_tsquery('simple', ${tsq}) or f_norm(s.name) % ${qn})` : sql``}
    ${cat ? sql`and exists (select 1 from subject_categories sc where sc.subject_id = s.id and sc.category_id = ${cat.id})` : sql``}
    ${dist ? sql`and l.district_id = ${dist.id}` : sql``}
    ${p.insurer ? sql`and ${p.insurer} = any(s.insurers)` : sql``}
    ${p.newPatients ? sql`and s.accepts_new_patients` : sql``}
    ${p.hasPhone ? sql`and cardinality(s.phones) > 0` : sql``}
    ${p.hasWeb ? sql`and s.website is not null` : sql``}
    ${
      p.openNow
        ? sql`and exists (select 1 from jsonb_array_elements(s.opening_hours -> ${now.day}::text) r
                          where (r->>0) <= ${now.time} and ${now.time} < (r->>1))`
        : sql``
    }`;

  const order = tsq
    ? sql`ts_rank(s.search_tsv, to_tsquery('simple', ${tsq})) + similarity(f_norm(s.name), ${qn}) desc, s.completeness desc, s.name`
    : sql`s.completeness desc, s.name`;

  const [rows, [{ total }]] = await Promise.all([
    sql<SubjectRow[]>`
      select s.id, s.slug, s.name, s.kind, s.phones, s.website, s.opening_hours,
             s.accepts_new_patients, s.doctor_name, s.insurers,
             c.name as category, c.slug as category_slug,
             l.street, l.building_no, l.postal_code, l.municipality,
             d.name as district, d.slug as district_slug
      from subjects s
      left join locations l on l.subject_id = s.id and l.is_primary
      left join districts d on d.id = l.district_id
      left join categories c on c.id = s.primary_category_id
      where ${where}
      order by ${order}
      limit ${PAGE_SIZE} offset ${(page - 1) * PAGE_SIZE}`,
    sql<{ total: number }[]>`
      select count(*)::int as total
      from subjects s left join locations l on l.subject_id = s.id and l.is_primary
      where ${where}`,
  ]);

  const allPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return { rows, total, page, pages: Math.min(allPages, MAX_PAGES), truncated: allPages > MAX_PAGES, category: cat, district: dist };
}

// ---------------------------------------------------------------------------
// Našepkávač
// ---------------------------------------------------------------------------
export type Suggestion =
  | { type: "category"; slug: string; name: string }
  | { type: "subject"; slug: string; name: string; meta: string | null };

export async function suggest(q: string): Promise<Suggestion[]> {
  const tsq = toTsQuery(q);
  if (!tsq) return [];
  const qn = normalize(q);
  const cats = (await getCategories())
    .filter((c) => normalize(`${c.name} ${c.name_plural ?? ""}`).includes(qn))
    .slice(0, 4)
    .map((c) => ({ type: "category" as const, slug: c.slug, name: c.name_plural ?? c.name }));
  const subjects = await sql<{ slug: string; name: string; meta: string | null }[]>`
    select s.slug, s.name, concat_ws(' · ', c.name, d.name) as meta
    from subjects s
    left join categories c on c.id = s.primary_category_id
    left join locations l on l.subject_id = s.id and l.is_primary
    left join districts d on d.id = l.district_id
    where s.is_active and s.search_tsv @@ to_tsquery('simple', ${tsq})
    order by ts_rank(s.search_tsv, to_tsquery('simple', ${tsq})) desc, s.completeness desc
    limit 6`;
  return [...cats, ...subjects.map((s) => ({ type: "subject" as const, ...s }))];
}

// ---------------------------------------------------------------------------
// Detail
// ---------------------------------------------------------------------------
export type SubjectDetail = SubjectRow & {
  ico: string | null;
  legal_form: string | null;
  description: string | null;
  established_on: Date | null;
  emails: string[];
  socials: Record<string, string>;
  specialties: string[];
  nace_code: string | null;
  updated_at: Date;
  category_parent_slug: string | null;
  lat: number | null;
  lng: number | null;
  keywords: string;
  activity: string | null;
};

export async function getSubject(slug: string) {
  const [s] = await sql<SubjectDetail[]>`
    select s.*, (select ss.raw->>'mainActivity' from subject_sources ss
                 where ss.subject_id = s.id and ss.source = 'rpo' limit 1) as activity,
           c.name as category, c.slug as category_slug, pc.slug as category_parent_slug,
           l.street, l.building_no, l.postal_code, l.municipality, l.lat, l.lng,
           d.name as district, d.slug as district_slug
    from subjects s
    left join locations l on l.subject_id = s.id and l.is_primary
    left join districts d on d.id = l.district_id
    left join categories c on c.id = s.primary_category_id
    left join categories pc on pc.id = c.parent_id
    where s.slug = ${slug} and s.is_active`;
  if (!s) return null;
  const [locations, sources, categories] = await Promise.all([
    sql<{ kind: string; street: string | null; building_no: string | null; postal_code: string | null; municipality: string; district: string | null }[]>`
      select l.kind, l.street, l.building_no, l.postal_code, l.municipality, d.name as district
      from locations l left join districts d on d.id = l.district_id
      where l.subject_id = ${s.id} order by l.is_primary desc`,
    sql<{ source: string; source_url: string | null; fetched_at: Date }[]>`
      select source, source_url, fetched_at from subject_sources where subject_id = ${s.id} order by fetched_at desc`,
    sql<{ slug: string; name: string }[]>`
      select c.slug, c.name from subject_categories sc join categories c on c.id = sc.category_id
      where sc.subject_id = ${s.id} and c.parent_id is not null order by c.name`,
  ]);
  return { ...s, locations, sources, categories };
}

export async function getSimilar(id: number, categorySlug: string | null, districtSlug: string | null) {
  if (!categorySlug) return [];
  return sql<{ slug: string; name: string; district: string | null }[]>`
    select s.slug, s.name, d.name as district
    from subjects s
    join categories c on c.id = s.primary_category_id and c.slug = ${categorySlug}
    left join locations l on l.subject_id = s.id and l.is_primary
    left join districts d on d.id = l.district_id
    where s.is_active and s.id <> ${id}
    order by (d.slug is not distinct from ${districtSlug}) desc, s.completeness desc
    limit 6`;
}

export async function createChangeRequest(input: {
  slug: string | null;
  type: "correction" | "removal" | "claim";
  message: string;
  contact: string | null;
}) {
  await sql`
    insert into change_requests(subject_id, type, message, contact)
    values ((select id from subjects where slug = ${input.slug}), ${input.type}, ${input.message}, ${input.contact})`;
}

export async function getSitemapEntries() {
  return sql<{ slug: string; updated_at: Date }[]>`
    select slug, updated_at from subjects where is_active order by id limit 45000`;
}

/** Plné kontakty – iba pre /api/kontakt (s limitom), nikdy nie priamo do HTML. */
export async function getContacts(slug: string) {
  const [c] = await sql<{ phones: string[]; emails: string[] }[]>`
    select phones, emails from subjects where slug = ${slug} and is_active`;
  return c ?? null;
}
