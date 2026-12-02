import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { createChangeRequest, getSubject } from "@/lib/queries";

export const metadata: Metadata = { title: "Nahlásiť chybu, úpravu alebo výmaz", robots: { index: false } };

type Props = { searchParams: Promise<{ subjekt?: string; ok?: string }> };

async function submit(formData: FormData) {
  "use server";
  const slug = String(formData.get("subjekt") ?? "").slice(0, 200) || null;
  const type = String(formData.get("typ"));
  const message = String(formData.get("sprava") ?? "").trim().slice(0, 4000);
  const contact = String(formData.get("kontakt") ?? "").trim().slice(0, 200) || null;
  if (formData.get("web")) redirect("/nahlasit?ok=1"); // honeypot proti botom
  if (!["correction", "removal", "claim"].includes(type) || message.length < 5) {
    redirect(`/nahlasit${slug ? `?subjekt=${slug}` : ""}`);
  }
  await createChangeRequest({ slug, type: type as "correction" | "removal" | "claim", message, contact });
  redirect("/nahlasit?ok=1");
}

export default async function ReportPage({ searchParams }: Props) {
  const { subjekt, ok } = await searchParams;
  const s = subjekt ? await getSubject(subjekt) : null;

  if (ok) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <CheckCircle2 className="mx-auto size-12 text-emerald-600" aria-hidden />
        <h1 className="mt-4 text-2xl font-bold">Ďakujeme, žiadosť sme prijali</h1>
        <p className="mt-2 text-muted">Spracujeme ju zvyčajne do 5 pracovných dní. Žiadosti o výmaz vybavujeme prednostne.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-10">
      <h1 className="text-2xl font-bold tracking-tight">Nahlásiť chybu alebo požiadať o úpravu</h1>
      {s && (
        <p className="mt-2 text-muted">
          Týka sa: <strong className="text-ink">{s.name}</strong>
        </p>
      )}
      <form action={submit} className="mt-6 space-y-5 rounded-2xl border border-line bg-white p-6">
        <input type="hidden" name="subjekt" value={s?.slug ?? ""} />
        <input type="text" name="web" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Čo potrebujete?</legend>
          <div className="space-y-2 text-sm">
            {[
              ["correction", "Opraviť nesprávne údaje"],
              ["claim", "Som majiteľ / lekár a chcem doplniť profil"],
              ["removal", "Odstrániť záznam (GDPR – námietka voči spracúvaniu)"],
            ].map(([v, label], i) => (
              <label key={v} className="flex items-center gap-2">
                <input type="radio" name="typ" value={v} defaultChecked={i === 0} className="accent-brand-600" required />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Správa</span>
          <textarea
            name="sprava"
            required
            minLength={5}
            rows={5}
            className="w-full rounded-lg border border-line px-3 py-2"
            placeholder={s ? "Napr. nové telefónne číslo, zmenené ordinačné hodiny…" : "Názov subjektu a čo treba upraviť"}
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Kontakt na vás (nepovinné)</span>
          <input name="kontakt" type="text" className="w-full rounded-lg border border-line px-3 py-2" placeholder="e-mail alebo telefón" />
        </label>
        <button type="submit" className="h-10 w-full rounded-lg bg-brand-600 font-medium text-white hover:bg-brand-700">
          Odoslať
        </button>
      </form>
    </div>
  );
}
