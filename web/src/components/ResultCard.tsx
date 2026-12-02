import Link from "next/link";
import { Globe, MapPin, Phone, ShieldCheck, UserRound } from "lucide-react";
import type { SubjectRow } from "@/lib/queries";
import { displayUrl, formatAddress, formatPhone, INSURERS, isOpenNow } from "@/lib/format";

export function ResultCard({ s }: { s: SubjectRow }) {
  const open = isOpenNow(s.opening_hours);
  const address = formatAddress(s);
  return (
    <article className="rounded-xl border border-line bg-white p-4 transition hover:border-brand-500/40 hover:shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-base font-semibold leading-snug">
            <Link href={`/firma/${s.slug}`} className="hover:text-brand-600 hover:underline">
              {s.name}
            </Link>
          </h3>
          <p className="mt-0.5 text-sm text-muted">
            {[s.category, s.district].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {open === true && <Badge tone="green">Otvorené</Badge>}
          {open === false && <Badge tone="gray">Zatvorené</Badge>}
          {s.accepts_new_patients && <Badge tone="blue">Prijíma pacientov</Badge>}
        </div>
      </div>

      <dl className="mt-3 grid gap-1.5 text-sm sm:grid-cols-2">
        {s.doctor_name && (
          <Row icon={<UserRound className="size-4" />} label="Lekár">
            {s.doctor_name}
          </Row>
        )}
        {address && (
          <Row icon={<MapPin className="size-4" />} label="Adresa">
            {address}
          </Row>
        )}
        {s.phones[0] && (
          <Row icon={<Phone className="size-4" />} label="Telefón">
            <a href={`tel:${s.phones[0]}`} className="hover:text-brand-600">
              {formatPhone(s.phones[0])}
            </a>
          </Row>
        )}
        {s.website && (
          <Row icon={<Globe className="size-4" />} label="Web">
            <a href={s.website} rel="nofollow noopener" target="_blank" className="truncate hover:text-brand-600">
              {displayUrl(s.website)}
            </a>
          </Row>
        )}
        {s.insurers.length > 0 && (
          <Row icon={<ShieldCheck className="size-4" />} label="Poisťovne">
            {s.insurers.map((i) => INSURERS[i] ?? i).join(", ")}
          </Row>
        )}
      </dl>
    </article>
  );
}

function Row({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-2 text-ink/80">
      <dt className="shrink-0 text-muted" title={label}>
        {icon}
        <span className="sr-only">{label}</span>
      </dt>
      <dd className="min-w-0 truncate">{children}</dd>
    </div>
  );
}

export function Badge({ tone, children }: { tone: "green" | "gray" | "blue"; children: React.ReactNode }) {
  const cls = {
    green: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    gray: "bg-slate-50 text-slate-600 ring-slate-500/20",
    blue: "bg-brand-50 text-brand-700 ring-brand-600/20",
  }[tone];
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${cls}`}>{children}</span>;
}
