"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, MapPin, Search, Tag } from "lucide-react";
import { buildUrl } from "@/lib/urls";
import type { Suggestion } from "@/lib/queries";

type Props = {
  districts: { slug: string; name: string }[];
  defaultQuery?: string;
  defaultDistrict?: string;
  size?: "lg" | "md";
};

export function SearchBar({ districts, defaultQuery = "", defaultDistrict = "", size = "md" }: Props) {
  const router = useRouter();
  const [q, setQ] = useState(defaultQuery);
  const [district, setDistrict] = useState(defaultDistrict);
  const [items, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (q.trim().length < 2) {
      setItems([]);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/suggest?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        if (r.ok) {
          setItems(await r.json());
          setActive(-1);
        }
      } catch {
        /* zrušené */
      }
    }, 150);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  function go(s?: Suggestion) {
    setOpen(false);
    if (s?.type === "subject") return router.push(`/firma/${s.slug}`);
    if (s?.type === "category") return router.push(buildUrl({ category: s.slug, district: district || undefined }));
    router.push(buildUrl({ q: q.trim() || undefined, district: district || undefined }));
  }

  const lg = size === "lg";
  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        go(active >= 0 ? items[active] : undefined);
      }}
      className={`flex w-full flex-col gap-2 rounded-2xl border border-line bg-white p-2 shadow-sm sm:flex-row sm:items-center ${lg ? "sm:p-2.5" : ""}`}
    >
      <div ref={boxRef} className="relative flex flex-1 items-center">
        <Search className="pointer-events-none absolute left-3 size-5 text-muted" aria-hidden />
        <input
          type="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (!open || !items.length) return;
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => (a + 1) % items.length);
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => (a <= 0 ? items.length - 1 : a - 1));
            } else if (e.key === "Escape") setOpen(false);
          }}
          placeholder="Čo hľadáte? Napr. zubár, autoservis, názov firmy, IČO…"
          aria-label="Čo hľadáte"
          role="combobox"
          aria-expanded={open && items.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          autoComplete="off"
          className={`w-full rounded-xl bg-transparent pl-10 pr-3 outline-none placeholder:text-muted ${lg ? "h-12 text-lg" : "h-10"}`}
        />
        {open && items.length > 0 && (
          <ul
            id={listId}
            role="listbox"
            className="absolute left-0 right-0 top-full z-20 mt-2 overflow-hidden rounded-xl border border-line bg-white py-1 shadow-lg"
          >
            {items.map((s, i) => (
              <li
                key={`${s.type}-${s.slug}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => {
                  e.preventDefault();
                  go(s);
                }}
                onMouseEnter={() => setActive(i)}
                className={`flex cursor-pointer items-center gap-3 px-3 py-2 text-sm ${i === active ? "bg-brand-50" : ""}`}
              >
                {s.type === "category" ? (
                  <Tag className="size-4 shrink-0 text-brand-600" aria-hidden />
                ) : (
                  <Building2 className="size-4 shrink-0 text-muted" aria-hidden />
                )}
                <span className="truncate">
                  <span className="font-medium">{s.name}</span>
                  {s.type === "category" && <span className="ml-2 text-muted">kategória</span>}
                  {s.type === "subject" && s.meta && <span className="ml-2 text-muted">{s.meta}</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="relative flex items-center sm:w-56 sm:border-l sm:border-line">
        <MapPin className="pointer-events-none absolute left-3 size-5 text-muted" aria-hidden />
        <select
          value={district}
          onChange={(e) => setDistrict(e.target.value)}
          aria-label="Mestská časť"
          className={`w-full appearance-none rounded-xl bg-transparent pl-10 pr-3 outline-none ${lg ? "h-12 text-lg" : "h-10"}`}
        >
          <option value="">Celá Bratislava</option>
          {districts.map((d) => (
            <option key={d.slug} value={d.slug}>
              {d.name}
            </option>
          ))}
        </select>
      </div>
      <button
        type="submit"
        className={`rounded-xl bg-brand-600 px-6 font-medium text-white hover:bg-brand-700 ${lg ? "h-12 text-lg" : "h-10"}`}
      >
        Hľadať
      </button>
    </form>
  );
}
