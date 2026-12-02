import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Flag, Globe, Mail, MapPin, Phone, ShieldCheck, UserRound } from "lucide-react";
import { Badge } from "@/components/ResultCard";
import { getSimilar, getSubject } from "@/lib/queries";
import {
  DAY_KEYS,
  DAY_NAMES,
  displayUrl,
  formatAddress,
  formatPhone,
  INSURERS,
  isOpenNow,
  KIND_LABEL,
  nowInBratislava,
} from "@/lib/format";
import { buildUrl } from "@/lib/urls";

export const revalidate = 86400;

type Props = { params: Promise<{ slug: string }> };

const SOURCE_LABEL: Record<string, string> = {
  rpo: "Register právnických osôb (ŠÚ SR)",
  pzs: "Register poskytovateľov zdravotnej starostlivosti",
  web: "Web subjektu",
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = await getSubject((await params).slug);
  if (!s) return {};
  const where = s.district ? `Bratislava – ${s.district}` : "Bratislava";
  return {
    title: `${s.name} – ${s.category ?? KIND_LABEL[s.kind]}, ${where}`,
    description:
      s.description ??
      `${s.name}${s.category ? `, ${s.category.toLowerCase()}` : ""}. Adresa: ${formatAddress(s)}.${
        s.phones[0] ? ` Telefón: ${formatPhone(s.phones[0])}.` : ""
      }`,
    alternates: { canonical: `/firma/${s.slug}` },
  };
}

export default async function SubjectPage({ params }: Props) {
  const s = await getSubject((await params).slug);
  if (!s) notFound();
  const similar = await getSimilar(s.id, s.category_slug, s.district_slug);
  const open = isOpenNow(s.opening_hours);
  const today = nowInBratislava().day;
  const address = formatAddress(s);
  const isHealth = s.kind === "healthcare";
  const mapQuery = encodeURIComponent(`${s.name}, ${address}`);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": isHealth ? (s.doctor_name ? "Physician" : "MedicalClinic") : "LocalBusiness",
    name: s.name,
    url: s.website ?? undefined,
    telephone: s.phones[0],
    email: s.emails[0],
    taxID: s.ico ?? undefined,
    address: {
      "@type": "PostalAddress",
      streetAddress: [s.street, s.building_no].filter(Boolean).join(" ") || undefined,
      postalCode: s.postal_code ?? undefined,
      addressLocality: s.municipality ?? "Bratislava",
      addressCountry: "SK",
    },
    geo: s.lat && s.lng ? { "@type": "GeoCoordinates", latitude: s.lat, longitude: s.lng } : undefined,
    openingHoursSpecification: s.opening_hours
      ? DAY_KEYS.flatMap((d) =>
          (s.opening_hours?.[d] ?? []).map(([opens, closes]) => ({
            "@type": "OpeningHoursSpecification",
            dayOfWeek: `https://schema.org/${["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][DAY_KEYS.indexOf(d)]}`,
            opens,
            closes,
          })),
        )
      : undefined,
    sameAs: Object.values(s.socials ?? {}),
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <nav aria-label="Navigácia" className="mb-4 text-sm text-muted">
        <ol className="flex flex-wrap items-center gap-1">
          <li><Link href="/" className="hover:text-ink">Bratislava</Link></li>
          {s.category_slug && (
            <li className="flex items-center gap-1">
              <span aria-hidden>/</span>
              <Link href={buildUrl({ category: s.category_slug })} className="hover:text-ink">{s.category}</Link>
            </li>
          )}
          {s.category_slug && s.district_slug && (
            <li className="flex items-center gap-1">
              <span aria-hidden>/</span>
              <Link href={buildUrl({ category: s.category_slug, district: s.district_slug })} className="hover:text-ink">
                {s.district}
              </Link>
            </li>
          )}
        </ol>
      </nav>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <header className="rounded-2xl border border-line bg-white p-6">
            <div className="flex flex-wrap gap-2">
              <Badge tone="gray">{KIND_LABEL[s.kind] ?? s.kind}</Badge>
              {open === true && <Badge tone="green">Otvorené teraz</Badge>}
              {open === false && <Badge tone="gray">Teraz zatvorené</Badge>}
              {s.accepts_new_patients === true && <Badge tone="blue">Prijíma nových pacientov</Badge>}
              {s.accepts_new_patients === false && <Badge tone="gray">Neprijíma nových pacientov</Badge>}
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">{s.name}</h1>
            {s.category && <p className="mt-1 text-muted">{s.category}{s.district ? ` · ${s.district}` : ""}</p>}
            {s.description && <p className="mt-4 text-ink/80">{s.description}</p>}
            {s.categories.length > 1 && (
              <ul className="mt-4 flex flex-wrap gap-2">
                {s.categories.map((c) => (
                  <li key={c.slug}>
                    <Link href={buildUrl({ category: c.slug })} className="rounded-full bg-surface px-3 py-1 text-sm hover:text-brand-600">
                      {c.name}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </header>

          <section className="rounded-2xl border border-line bg-white p-6">
            <h2 className="mb-4 text-lg font-semibold">Kontakt</h2>
            <dl className="space-y-3">
              {s.doctor_name && (
                <Item icon={<UserRound className="size-5" />} label="Lekár">{s.doctor_name}</Item>
              )}
              {address && (
                <Item icon={<MapPin className="size-5" />} label="Adresa">
                  {address}
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${mapQuery}`}
                    target="_blank"
                    rel="noopener"
                    className="ml-2 text-sm text-brand-600 hover:underline"
                  >
                    Mapa
                  </a>
                </Item>
              )}
              {s.phones.map((p) => (
                <Item key={p} icon={<Phone className="size-5" />} label="Telefón">
                  <a href={`tel:${p}`} className="font-medium hover:text-brand-600">{formatPhone(p)}</a>
                </Item>
              ))}
              {s.emails.map((e) => (
                <Item key={e} icon={<Mail className="size-5" />} label="E-mail">
                  <a href={`mailto:${e}`} className="hover:text-brand-600">{e}</a>
                </Item>
              ))}
              {s.website && (
                <Item icon={<Globe className="size-5" />} label="Web">
                  <a href={s.website} target="_blank" rel="nofollow noopener" className="hover:text-brand-600">
                    {displayUrl(s.website)}
                  </a>
                </Item>
              )}
              {s.insurers.length > 0 && (
                <Item icon={<ShieldCheck className="size-5" />} label="Zmluvné poisťovne">
                  {s.insurers.map((i) => INSURERS[i] ?? i).join(", ")}
                </Item>
              )}
            </dl>
            {Object.keys(s.socials ?? {}).length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2 text-sm">
                {Object.entries(s.socials).map(([k, url]) => (
                  <a key={k} href={url} target="_blank" rel="nofollow noopener" className="rounded-full border border-line px-3 py-1 capitalize hover:text-brand-600">
                    {k}
                  </a>
                ))}
              </div>
            )}
          </section>

          {s.locations.length > 1 && (
            <section className="rounded-2xl border border-line bg-white p-6">
              <h2 className="mb-4 text-lg font-semibold">Adresy</h2>
              <ul className="space-y-2 text-sm">
                {s.locations.map((l, i) => (
                  <li key={i}>
                    <span className="text-muted">{l.kind === "seat" ? "Sídlo" : l.kind === "office" ? "Prevádzka" : "Pobočka"}:</span>{" "}
                    {formatAddress(l)}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="space-y-6">
          {s.opening_hours && Object.keys(s.opening_hours).length > 0 && (
            <section className="rounded-2xl border border-line bg-white p-6">
              <h2 className="mb-3 text-lg font-semibold">{isHealth ? "Ordinačné hodiny" : "Otváracie hodiny"}</h2>
              <table className="w-full text-sm">
                <tbody>
                  {DAY_KEYS.map((d) => (
                    <tr key={d} className={d === today ? "font-semibold" : ""}>
                      <th scope="row" className="py-1 text-left font-normal text-muted">{DAY_NAMES[d]}</th>
                      <td className="py-1 text-right">
                        {(s.opening_hours?.[d] ?? []).map(([a, b]) => `${a}–${b}`).join(", ") || "zatvorené"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          <section className="rounded-2xl border border-line bg-white p-6 text-sm">
            <h2 className="mb-3 text-lg font-semibold">Údaje z registra</h2>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
              {s.ico && (<><dt className="text-muted">IČO</dt><dd>{s.ico}</dd></>)}
              {s.legal_form && (<><dt className="text-muted">Právna forma</dt><dd>{s.legal_form}</dd></>)}
              {s.established_on && (<><dt className="text-muted">Vznik</dt><dd>{new Date(s.established_on).toLocaleDateString("sk-SK")}</dd></>)}
              {s.nace_code && (<><dt className="text-muted">Činnosť</dt><dd>{s.activity ?? "NACE"} <span className="text-muted">({s.nace_code})</span></dd></>)}
            </dl>
            <p className="mt-4 text-xs text-muted">
              Zdroje: {[...new Set(s.sources.map((x) => SOURCE_LABEL[x.source] ?? x.source))].join(", ")}.
              Aktualizované {new Date(s.updated_at).toLocaleDateString("sk-SK")}.
            </p>
            <Link
              href={`/nahlasit?subjekt=${s.slug}`}
              className="mt-4 inline-flex items-center gap-1.5 text-brand-600 hover:underline"
            >
              <Flag className="size-4" aria-hidden /> Nahlásiť chybu alebo požiadať o úpravu
            </Link>
          </section>

          {similar.length > 0 && (
            <section className="rounded-2xl border border-line bg-white p-6">
              <h2 className="mb-3 text-lg font-semibold">Podobné v okolí</h2>
              <ul className="space-y-2 text-sm">
                {similar.map((x) => (
                  <li key={x.slug}>
                    <Link href={`/firma/${x.slug}`} className="font-medium hover:text-brand-600">{x.name}</Link>
                    {x.district && <span className="text-muted"> · {x.district}</span>}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}

function Item({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <dt className="mt-0.5 shrink-0 text-muted" title={label}>
        {icon}
        <span className="sr-only">{label}</span>
      </dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}
