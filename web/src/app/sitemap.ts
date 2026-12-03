import type { MetadataRoute } from "next";
import { sql } from "@/lib/db";
import { getSitemapEntries } from "@/lib/queries";

export const revalidate = 86400;

const BASE = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [subjects, combos, districts] = await Promise.all([
    getSitemapEntries(),
    sql<{ cat: string; mc: string | null }[]>`
      select c.slug as cat, d.slug as mc
      from category_district_counts x
      join categories c on c.id = x.category_id
      left join districts d on d.id = x.district_id
      where x.n > 0`,
    sql<{ slug: string }[]>`select slug from districts`,
  ]);
  const cats = [...new Set(combos.map((c) => c.cat))];
  // So SITEMAP_TOKEN sú detaily firiem iba v tajnom sitemape (app/sitemaps/[file]),
  // aby verejný /sitemap.xml nebol hotový zoznam všetkého na stiahnutie.
  const hideSubjects = !!process.env.SITEMAP_TOKEN;
  // Google: max 50 000 URL na sitemap. Pri raste rozdeliť cez generateSitemaps().
  return [
    { url: `${BASE}/`, changeFrequency: "daily", priority: 1 },
    ...cats.map((c) => ({ url: `${BASE}/bratislava/${c}`, priority: 0.8 })),
    ...combos.filter((c) => c.mc).map((c) => ({ url: `${BASE}/bratislava/${c.cat}/${c.mc}`, priority: 0.7 })),
    ...districts.map((d) => ({ url: `${BASE}/bratislava/mestska-cast/${d.slug}`, priority: 0.6 })),
    ...(hideSubjects ? [] : subjects.map((s) => ({ url: `${BASE}/firma/${s.slug}`, lastModified: s.updated_at, priority: 0.5 }))),
  ];
}
