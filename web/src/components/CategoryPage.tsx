import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ResultsView } from "./ResultsView";
import { getCategories, getCategoryBySlug, getDistrictBySlug, getDistrictCounts } from "@/lib/queries";
import { categoryCopy } from "@/lib/seo";
import { buildUrl, parseSearchParams } from "@/lib/urls";

export type CategoryRouteProps = {
  params: Promise<{ kategoria: string; mc?: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

async function load(props: CategoryRouteProps) {
  const { kategoria, mc } = await props.params;
  const cat = await getCategoryBySlug(kategoria);
  const district = mc ? await getDistrictBySlug(mc) : null;
  if (!cat || (mc && !district)) notFound();
  const counts = await getDistrictCounts(cat.id);
  const total = district
    ? (counts.get(district.id) ?? 0)
    : [...counts.values()].reduce((a, b) => a + b, 0);
  return { cat, district, total };
}

export async function categoryMetadata(props: CategoryRouteProps): Promise<Metadata> {
  const { cat, district, total } = await load(props);
  const { title, description } = categoryCopy(cat, district, total);
  const sp = await props.searchParams;
  return {
    title,
    description,
    alternates: { canonical: buildUrl({ category: cat.slug, district: district?.slug }) },
    // Prázdne kombinácie a ďalšie strany neindexujeme (tenký obsah)
    robots: total === 0 || sp.strana ? { index: false, follow: true } : undefined,
  };
}

export async function CategoryPage(props: CategoryRouteProps) {
  const { cat, district } = await load(props);
  const sp = parseSearchParams(await props.searchParams);
  const categories = await getCategories();
  const parent = cat.parent_id ? categories.find((c) => c.id === cat.parent_id) : null;
  // počet je v hlavičke výsledkov – v úvodnom texte ho neopakujeme
  const { title, description } = categoryCopy(cat, district, 0);

  const crumbs = [
    ...(parent ? [{ href: buildUrl({ category: parent.slug }), label: parent.name }] : []),
    { href: buildUrl({ category: cat.slug }), label: cat.name_plural ?? cat.name },
    ...(district ? [{ href: buildUrl({ category: cat.slug, district: district.slug }), label: district.name }] : []),
  ];

  return (
    <ResultsView
      params={{ category: cat.slug, district: district?.slug, page: sp.page }}
      title={title}
      intro={description}
      breadcrumbs={crumbs}
    />
  );
}
