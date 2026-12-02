import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { CategoryIcon } from "@/components/CategoryIcon";
import { SearchBar } from "@/components/SearchBar";
import { getCategories, getCategoryCounts, getDistrictCounts, getDistricts } from "@/lib/queries";
import { formatCount } from "@/lib/format";

export const revalidate = 3600;

const POPULAR = ["vseobecni-lekari", "zubari", "autoservisy", "restauracie", "kadernictva-kozmetika", "advokati", "uctovnici", "elektrikari"];

export default async function Home() {
  const [categories, districts, catCounts, distCounts] = await Promise.all([
    getCategories(),
    getDistricts(),
    getCategoryCounts(),
    getDistrictCounts(),
  ]);
  const roots = categories.filter((c) => !c.parent_id);
  const popular = POPULAR.map((s) => categories.find((c) => c.slug === s)).filter((c) => c != null);
  const total = [...catCounts.entries()]
    .filter(([id]) => roots.some((r) => r.id === id))
    .reduce((a, [, n]) => a + n, 0);

  return (
    <>
      <section className="border-b border-line bg-gradient-to-b from-brand-50 to-surface">
        <div className="mx-auto max-w-4xl px-4 pb-14 pt-12 text-center sm:pt-20">
          <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">
            Firmy a lekári v Bratislave
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-muted">
            {total > 0 ? `${formatCount(total)} subjektov` : "Tisíce subjektov"} z verejných registrov. Hľadajte podľa
            názvu, zamerania alebo mestskej časti.
          </p>
          <div className="mt-8 text-left">
            <SearchBar districts={districts} size="lg" />
          </div>
          <div className="mt-5 flex flex-wrap justify-center gap-2 text-sm">
            <span className="text-muted">Často hľadané:</span>
            {popular.map((c) => (
              <Link
                key={c.slug}
                href={`/bratislava/${c.slug}`}
                className="rounded-full border border-line bg-white px-3 py-1 hover:border-brand-500 hover:text-brand-600"
              >
                {c.name_plural ?? c.name}
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12">
        <h2 className="mb-6 text-xl font-semibold">Kategórie</h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {roots.map((root) => {
            const children = categories
              .filter((c) => c.parent_id === root.id)
              .sort((a, b) => (catCounts.get(b.id) ?? 0) - (catCounts.get(a.id) ?? 0))
              .slice(0, 4);
            return (
              <li key={root.slug} className="rounded-xl border border-line bg-white p-4">
                <Link href={`/bratislava/${root.slug}`} className="group flex items-center gap-3">
                  <span className={`grid size-10 place-items-center rounded-lg ${root.kind === "zdravotnictvo" ? "bg-rose-50 text-rose-600" : "bg-brand-50 text-brand-600"}`}>
                    <CategoryIcon name={root.icon} className="size-5" />
                  </span>
                  <span className="flex-1">
                    <span className="block font-medium group-hover:text-brand-600">{root.name}</span>
                    <span className="text-xs text-muted">{formatCount(catCounts.get(root.id) ?? 0)}</span>
                  </span>
                  <ChevronRight className="size-4 text-muted" aria-hidden />
                </Link>
                {children.length > 0 && (
                  <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1 pl-[52px] text-sm text-muted">
                    {children.map((c) => (
                      <li key={c.slug}>
                        <Link href={`/bratislava/${c.slug}`} className="hover:text-brand-600 hover:underline">
                          {c.name_plural ?? c.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="mx-auto max-w-6xl px-4">
        <h2 className="mb-6 text-xl font-semibold">Mestské časti</h2>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {districts.map((d) => (
            <li key={d.slug}>
              <Link
                href={`/bratislava/mestska-cast/${d.slug}`}
                className="flex items-center justify-between rounded-lg border border-line bg-white px-3 py-2 text-sm hover:border-brand-500 hover:text-brand-600"
              >
                <span>{d.name}</span>
                <span className="text-xs text-muted">{formatCount(distCounts.get(d.id) ?? 0)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
