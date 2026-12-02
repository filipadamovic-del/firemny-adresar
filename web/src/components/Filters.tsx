"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { X } from "lucide-react";
import { buildUrl, type UrlParams } from "@/lib/urls";

type Opt = { slug: string; name: string; count?: number };

type Props = {
  params: UrlParams;
  rootCategories: Opt[];
  subCategories: Opt[]; // podkategórie zvolenej hlavnej kategórie
  activeRoot: string | null;
  districts: Opt[];
  isHealth: boolean;
};

export function Filters({ params, rootCategories, subCategories, activeRoot, districts, isHealth }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const set = (patch: Partial<UrlParams>) =>
    start(() => router.push(buildUrl({ ...params, ...patch, page: undefined })));

  const activeCount =
    (params.category ? 1 : 0) +
    (params.district ? 1 : 0) +
    [params.insurer, params.newPatients, params.openNow, params.hasPhone, params.hasWeb].filter(Boolean).length;

  return (
    <div className={`space-y-6 transition-opacity ${pending ? "opacity-60" : ""}`} aria-busy={pending}>
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Filtre</h2>
        {activeCount > 0 && (
          <button
            onClick={() => start(() => router.push(buildUrl({ q: params.q })))}
            className="flex items-center gap-1 text-sm text-brand-600 hover:underline"
          >
            <X className="size-3.5" aria-hidden /> Zrušiť všetky
          </button>
        )}
      </div>

      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-medium">Zameranie</legend>
        <select
          value={activeRoot ?? ""}
          onChange={(e) => set({ category: e.target.value || undefined })}
          className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm"
          aria-label="Hlavná kategória"
        >
          <option value="">Všetky kategórie</option>
          {rootCategories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
              {c.count != null ? ` (${c.count})` : ""}
            </option>
          ))}
        </select>
        {subCategories.length > 0 && (
          <ul className="max-h-72 space-y-0.5 overflow-y-auto pr-1">
            {subCategories.map((c) => {
              const on = params.category === c.slug;
              return (
                <li key={c.slug}>
                  <button
                    onClick={() => set({ category: on ? activeRoot ?? undefined : c.slug })}
                    className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-sm ${
                      on ? "bg-brand-50 font-medium text-brand-700" : "hover:bg-surface"
                    }`}
                    aria-pressed={on}
                  >
                    <span>{c.name}</span>
                    {c.count != null && <span className="text-xs text-muted">{c.count}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-medium">Mestská časť</legend>
        <select
          value={params.district ?? ""}
          onChange={(e) => set({ district: e.target.value || undefined })}
          className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm"
          aria-label="Mestská časť"
        >
          <option value="">Celá Bratislava</option>
          {districts.map((d) => (
            <option key={d.slug} value={d.slug}>
              {d.name}
              {d.count != null ? ` (${d.count})` : ""}
            </option>
          ))}
        </select>
      </fieldset>

      {isHealth && (
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-medium">Pre pacientov</legend>
          <select
            value={params.insurer ?? ""}
            onChange={(e) => set({ insurer: e.target.value || undefined })}
            className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm"
            aria-label="Zdravotná poisťovňa"
          >
            <option value="">Akákoľvek poisťovňa</option>
            <option value="vszp">VšZP</option>
            <option value="dovera">Dôvera</option>
            <option value="union">Union</option>
          </select>
          <Check label="Prijíma nových pacientov" checked={!!params.newPatients} onChange={(v) => set({ newPatients: v })} />
        </fieldset>
      )}

      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-medium">Ďalšie</legend>
        <Check label="Otvorené teraz" checked={!!params.openNow} onChange={(v) => set({ openNow: v })} />
        <Check label="Má telefón" checked={!!params.hasPhone} onChange={(v) => set({ hasPhone: v })} />
        <Check label="Má web" checked={!!params.hasWeb} onChange={(v) => set({ hasWeb: v })} />
      </fieldset>
    </div>
  );
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="size-4 rounded border-line accent-brand-600"
      />
      {label}
    </label>
  );
}
