import Link from "next/link";
import { buildUrl, type UrlParams } from "@/lib/urls";

export function Pagination({ params, page, pages }: { params: UrlParams; page: number; pages: number }) {
  if (pages <= 1) return null;
  const nums = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages));
  const sorted = [...nums].sort((a, b) => a - b);
  const cls = "grid h-9 min-w-9 place-items-center rounded-lg border px-3 text-sm";
  return (
    <nav aria-label="Stránkovanie" className="mt-8 flex flex-wrap items-center justify-center gap-1.5">
      {page > 1 && (
        <Link href={buildUrl({ ...params, page: page - 1 })} rel="prev" className={`${cls} border-line bg-white hover:bg-surface`}>
          ← Predošlá
        </Link>
      )}
      {sorted.map((n, i) => (
        <span key={n} className="flex items-center gap-1.5">
          {i > 0 && n - sorted[i - 1] > 1 && <span className="text-muted">…</span>}
          <Link
            href={buildUrl({ ...params, page: n })}
            aria-current={n === page ? "page" : undefined}
            className={`${cls} ${n === page ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-white hover:bg-surface"}`}
          >
            {n}
          </Link>
        </span>
      ))}
      {page < pages && (
        <Link href={buildUrl({ ...params, page: page + 1 })} rel="next" className={`${cls} border-line bg-white hover:bg-surface`}>
          Ďalšia →
        </Link>
      )}
    </nav>
  );
}
