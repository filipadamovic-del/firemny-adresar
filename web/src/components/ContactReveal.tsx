"use client";

import { useState } from "react";
import { Eye, Mail, Phone } from "lucide-react";
import { formatPhone } from "@/lib/format";

type Props = {
  slug: string;
  /** Maskované náhľady, napr. „+421 905 •••“ – plné kontakty v HTML nie sú. */
  phonePreview: string[];
  emailPreview: string[];
  variant?: "card" | "detail";
};

export function ContactReveal({ slug, phonePreview, emailPreview, variant = "detail" }: Props) {
  const [data, setData] = useState<{ phones: string[]; emails: string[] } | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "error" | "limit">("idle");

  async function reveal() {
    setState("loading");
    try {
      const r = await fetch("/api/kontakt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug }),
      });
      if (r.status === 429) return setState("limit");
      if (!r.ok) return setState("error");
      setData(await r.json());
      setState("idle");
    } catch {
      setState("error");
    }
  }

  const iconCls = variant === "detail" ? "size-5" : "size-4";
  const phones = data?.phones ?? phonePreview;
  const emails = variant === "detail" ? (data?.emails ?? emailPreview) : [];
  if (!phones.length && !emails.length) return null;

  return (
    <div className={variant === "detail" ? "space-y-3" : "flex min-w-0 items-center gap-2 text-ink/80"}>
      {phones.map((p, i) => (
        <div key={`p${i}`} className="flex min-w-0 items-center gap-2 sm:gap-3">
          <Phone className={`${iconCls} shrink-0 text-muted`} aria-label="Telefón" />
          {data ? (
            <a href={`tel:${p}`} className="font-medium hover:text-brand-600">{formatPhone(p)}</a>
          ) : (
            <span className="text-muted">{p}</span>
          )}
          {!data && i === 0 && <RevealButton onClick={reveal} state={state} />}
        </div>
      ))}
      {emails.map((e, i) => (
        <div key={`e${i}`} className="flex min-w-0 items-center gap-3">
          <Mail className={`${iconCls} shrink-0 text-muted`} aria-label="E-mail" />
          {data ? (
            <a href={`mailto:${e}`} className="break-all hover:text-brand-600">{e}</a>
          ) : (
            <span className="text-muted">{e}</span>
          )}
          {!data && !phones.length && i === 0 && <RevealButton onClick={reveal} state={state} />}
        </div>
      ))}
      {state === "limit" && (
        <p className="text-sm text-amber-700">Zobrazili ste veľa kontaktov za krátky čas. Skúste to neskôr.</p>
      )}
      {state === "error" && <p className="text-sm text-red-700">Kontakt sa nepodarilo načítať.</p>}
    </div>
  );
}

function RevealButton({ onClick, state }: { onClick: () => void; state: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={state === "loading"}
      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-line bg-white px-2 py-0.5 text-sm text-brand-600 hover:border-brand-500 disabled:opacity-50"
    >
      <Eye className="size-3.5" aria-hidden />
      {state === "loading" ? "Načítavam…" : "Zobraziť"}
    </button>
  );
}
