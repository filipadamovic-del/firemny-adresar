import type { Metadata } from "next";
import { ResultsView } from "@/components/ResultsView";
import { getCategoryBySlug, getDistrictBySlug } from "@/lib/queries";
import { parseSearchParams } from "@/lib/urls";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const p = parseSearchParams(await searchParams);
  return {
    title: p.q ? `„${p.q}“ – vyhľadávanie` : "Vyhľadávanie",
    // Výsledky s ľubovoľnými filtrami neindexujeme – na to sú SEO stránky /bratislava/…
    robots: { index: false, follow: true },
  };
}

export default async function SearchPage({ searchParams }: Props) {
  const p = parseSearchParams(await searchParams);
  const [cat, dist] = await Promise.all([
    p.category ? getCategoryBySlug(p.category) : null,
    p.district ? getDistrictBySlug(p.district) : null,
  ]);
  const what = p.q ? `„${p.q}“` : cat ? (cat.name_plural ?? cat.name) : "Všetky firmy a lekári";
  const where = dist ? ` – ${dist.name}` : " v Bratislave";
  return <ResultsView params={p} title={`${what}${where}`} />;
}
