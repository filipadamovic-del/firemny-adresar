import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen } from "lucide-react";
import { TRAP_PATH } from "@/lib/guard/trap";
import "./globals.css";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Firemný adresár Bratislava – firmy, lekári a služby",
    template: "%s | Firemný adresár Bratislava",
  },
  description:
    "Vyhľadajte firmy, živnostníkov a lekárov v Bratislave podľa mestskej časti a zamerania. Kontakty, adresy a ordinačné hodiny na jednom mieste.",
  openGraph: { locale: "sk_SK", type: "website", siteName: "Firemný adresár Bratislava" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="sk">
      <body className="flex min-h-screen flex-col">
        <header className="border-b border-line bg-white">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4">
            <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
              <span className="grid size-8 place-items-center rounded-lg bg-brand-600 text-white">
                <BookOpen className="size-4" aria-hidden />
              </span>
              <span>
                Adresár<span className="text-brand-600">.ba</span>
              </span>
            </Link>
            <nav className="flex items-center gap-1 text-sm">
              <Link href="/bratislava/zdravotnictvo" className="rounded-md px-3 py-2 text-muted hover:bg-surface hover:text-ink">
                Lekári
              </Link>
              <Link href="/hladat" className="rounded-md px-3 py-2 text-muted hover:bg-surface hover:text-ink">
                Firmy
              </Link>
              <Link href="/nahlasit" className="hidden rounded-md px-3 py-2 text-muted hover:bg-surface hover:text-ink sm:block">
                Pridať / opraviť
              </Link>
            </nav>
          </div>
        </header>
        <main className="flex-1">{children}</main>
        {/* Pasca na boty – človek ju nevidí ani na ňu nedotabuje, robots.txt ju zakazuje */}
        <a href={TRAP_PATH} rel="nofollow" tabIndex={-1} aria-hidden="true" style={{ position: "absolute", left: "-9999px", width: 1, height: 1, overflow: "hidden" }}>
          Export kontaktov
        </a>
        <footer className="mt-16 border-t border-line bg-white">
          <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-sm text-muted sm:flex-row sm:justify-between">
            <p>Údaje pochádzajú z verejných registrov (RPO, register poskytovateľov zdravotnej starostlivosti) a z webov subjektov.</p>
            <div className="flex gap-4">
              <Link href="/podmienky" className="hover:text-ink">Podmienky používania</Link>
              <Link href="/ochrana-udajov" className="hover:text-ink">Ochrana údajov</Link>
              <Link href="/nahlasit" className="hover:text-ink">Nahlásiť chybu</Link>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
