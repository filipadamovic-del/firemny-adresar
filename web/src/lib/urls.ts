export type UrlParams = {
  q?: string;
  category?: string;
  district?: string;
  insurer?: string;
  newPatients?: boolean;
  openNow?: boolean;
  hasPhone?: boolean;
  hasWeb?: boolean;
  page?: number;
};

/**
 * Ak sú nastavené iba kategória a/alebo mestská časť, vráti čistú SEO URL
 * (/bratislava/zubari/petrzalka). Inak /hladat?… s query parametrami.
 */
export function buildUrl(p: UrlParams): string {
  const extra = p.q || p.insurer || p.newPatients || p.openNow || p.hasPhone || p.hasWeb;
  const page = p.page && p.page > 1 ? p.page : undefined;
  if (!extra && p.category) {
    const base = `/bratislava/${p.category}${p.district ? `/${p.district}` : ""}`;
    return page ? `${base}?strana=${page}` : base;
  }
  if (!extra && p.district && !p.category) {
    const base = `/bratislava/mestska-cast/${p.district}`;
    return page ? `${base}?strana=${page}` : base;
  }
  const qs = new URLSearchParams();
  if (p.q) qs.set("q", p.q);
  if (p.category) qs.set("kategoria", p.category);
  if (p.district) qs.set("mc", p.district);
  if (p.insurer) qs.set("poistovna", p.insurer);
  if (p.newPatients) qs.set("novi", "1");
  if (p.openNow) qs.set("otvorene", "1");
  if (p.hasPhone) qs.set("telefon", "1");
  if (p.hasWeb) qs.set("web", "1");
  if (page) qs.set("strana", String(page));
  const s = qs.toString();
  return s ? `/hladat?${s}` : "/hladat";
}

type Raw = Record<string, string | string[] | undefined>;

export function parseSearchParams(sp: Raw): UrlParams {
  const get = (k: string) => {
    const v = sp[k];
    return (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
  };
  const page = Number(get("strana") ?? 1);
  return {
    q: get("q")?.slice(0, 100),
    category: get("kategoria"),
    district: get("mc"),
    insurer: get("poistovna"),
    newPatients: get("novi") === "1",
    openNow: get("otvorene") === "1",
    hasPhone: get("telefon") === "1",
    hasWeb: get("web") === "1",
    page: Number.isFinite(page) && page > 0 ? Math.min(page, 500) : 1,
  };
}
