import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ResultsView } from "@/components/ResultsView";
import { getDistrictBySlug } from "@/lib/queries";
import { parseSearchParams } from "@/lib/urls";

export const revalidate = 3600;

type Props = {
  params: Promise<{ mc: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const d = await getDistrictBySlug((await params).mc);
  if (!d) return {};
  return {
    title: `Firmy a lekári – Bratislava ${d.name}`,
    description: `Firmy, živnostníci, lekári a služby v mestskej časti ${d.name} (${d.okres}). Kontakty, adresy a otváracie hodiny.`,
    alternates: { canonical: `/bratislava/mestska-cast/${d.slug}` },
  };
}

export default async function Page({ params, searchParams }: Props) {
  const d = await getDistrictBySlug((await params).mc);
  if (!d) notFound();
  const sp = parseSearchParams(await searchParams);
  return (
    <ResultsView
      params={{ district: d.slug, page: sp.page }}
      title={`Firmy a lekári – ${d.name}`}
      breadcrumbs={[{ href: `/bratislava/mestska-cast/${d.slug}`, label: d.name }]}
    />
  );
}
