import Link from "next/link";
import { SearchX } from "lucide-react";
import { Filters } from "./Filters";
import { Pagination } from "./Pagination";
import { ResultCard } from "./ResultCard";
import { SearchBar } from "./SearchBar";
import {
  getCategories,
  getHealthExtrasAvailable,
  getCategoryCounts,
  getDistrictCounts,
  getDistricts,
  search,
} from "@/lib/queries";
import { formatCount, plural } from "@/lib/format";
import { buildUrl, type UrlParams } from "@/lib/urls";

type Props = {
  params: UrlParams;
  title: string;
  intro?: string;
  breadcrumbs?: { href: string; label: string }[];
};

export async function ResultsView({ params, title, intro, breadcrumbs }: Props) {
  const [categories, districts] = await Promise.all([getCategories(), getDistricts()]);
  const result = await search(params);
  const cat = result.category;
  const root = cat ? (cat.parent_id ? categories.find((c) => c.id === cat.parent_id)! : cat) : null;
  const [catCounts, distCounts] = await Promise.all([
    getCategoryCounts(result.district?.id ?? null),
    getDistrictCounts(cat?.id ?? null),
  ]);

  const roots = categories.filter((c) => !c.parent_id);
  const subs = root ? categories.filter((c) => c.parent_id === root.id) : [];
  const isHealth = root?.kind === "zdravotnictvo" && (await getHealthExtrasAvailable());

  // Odkazy na mestské časti pre aktuálnu kategóriu (SEO aj UX)
  const districtLinks = cat && !result.district
    ? districts.filter((d) => (distCounts.get(d.id) ?? 0) > 0)
    : [];

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      {breadcrumbs && (
        <nav aria-label="Navigácia" className="mb-3 text-sm text-muted">
          <ol className="flex flex-wrap items-center gap-1">
            <li>
              <Link href="/" className="hover:text-ink">Bratislava</Link>
            </li>
            {breadcrumbs.map((b) => (
              <li key={b.href} className="flex items-center gap-1">
                <span aria-hidden>/</span>
                <Link href={b.href} className="hover:text-ink">{b.label}</Link>
              </li>
            ))}
          </ol>
        </nav>
      )}

      <div className="mb-6">
        <SearchBar
          districts={districts}
          defaultQuery={params.q ?? ""}
          defaultDistrict={params.district ?? ""}
          key={`${params.q ?? ""}-${params.district ?? ""}`}
        />
      </div>

      <div className="grid gap-8 lg:grid-cols-[260px_1fr]">
        <aside>
          <details className="rounded-xl border border-line bg-white p-4 lg:hidden">
            <summary className="cursor-pointer font-medium">Filtre</summary>
            <div className="mt-4">
              <FiltersBlock />
            </div>
          </details>
          <div className="sticky top-4 hidden rounded-xl border border-line bg-white p-4 lg:block">
            <FiltersBlock />
          </div>
        </aside>

        <section className="min-w-0">
          <header className="mb-4">
            <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
            <p className="mt-1 text-sm text-muted">
              {formatCount(result.total)} {plural(result.total, "výsledok", "výsledky", "výsledkov")}
              {result.pages > 1 && ` · strana ${result.page} z ${result.pages}`}
            </p>
            {intro && <p className="mt-3 max-w-3xl text-ink/80">{intro}</p>}
          </header>

          {result.rows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line bg-white p-10 text-center">
              <SearchX className="mx-auto size-10 text-muted" aria-hidden />
              <p className="mt-3 font-medium">Nič sme nenašli</p>
              <p className="mt-1 text-sm text-muted">Skúste menej filtrov, iné slovo alebo celú Bratislavu.</p>
              <Link href={buildUrl({ q: params.q })} className="mt-4 inline-block text-sm text-brand-600 hover:underline">
                Zrušiť filtre
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {result.rows.map((s) => (
                <ResultCard key={s.id} s={s} />
              ))}
            </div>
          )}

          <Pagination params={params} page={result.page} pages={result.pages} />
          {result.truncated && result.page === result.pages && (
            <p className="mt-4 text-center text-sm text-muted">
              Zobrazujeme prvých {result.pages * 20} výsledkov. Spresnite hľadanie – zvoľte podkategóriu alebo mestskú časť.
            </p>
          )}

          {districtLinks.length > 0 && (
            <section className="mt-10">
              <h2 className="mb-3 text-lg font-semibold">
                {cat!.name_plural ?? cat!.name} podľa mestskej časti
              </h2>
              <ul className="flex flex-wrap gap-2">
                {districtLinks.map((d) => (
                  <li key={d.slug}>
                    <Link
                      href={buildUrl({ category: cat!.slug, district: d.slug })}
                      className="inline-block rounded-full border border-line bg-white px-3 py-1 text-sm hover:border-brand-500 hover:text-brand-600"
                    >
                      {d.name} <span className="text-muted">{distCounts.get(d.id)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </section>
      </div>
    </div>
  );

  function FiltersBlock() {
    return (
      <Filters
        params={params}
        activeRoot={root?.slug ?? null}
        rootCategories={roots.map((c) => ({ slug: c.slug, name: c.name, count: catCounts.get(c.id) }))}
        subCategories={subs.map((c) => ({ slug: c.slug, name: c.name, count: catCounts.get(c.id) ?? 0 }))}
        districts={districts.map((d) => ({ slug: d.slug, name: d.name, count: distCounts.get(d.id) ?? 0 }))}
        isHealth={isHealth}
      />
    );
  }
}
