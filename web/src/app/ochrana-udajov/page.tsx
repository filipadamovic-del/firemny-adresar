import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Ochrana osobných údajov" };

// POZOR: návrh textu – pred spustením ho musí skontrolovať právnik a doplniť prevádzkovateľa.
export default function PrivacyPage() {
  return (
    <article className="mx-auto max-w-3xl px-4 py-10 leading-relaxed [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-semibold [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-6">
      <h1 className="text-3xl font-bold tracking-tight">Ochrana osobných údajov</h1>

      <h2>Odkiaľ údaje pochádzajú</h2>
      <p>Adresár zostavujeme z verejne dostupných zdrojov:</p>
      <ul>
        <li>Register právnických osôb, podnikateľov a orgánov verejnej moci (Štatistický úrad SR),</li>
        <li>register poskytovateľov zdravotnej starostlivosti,</li>
        <li>verejné webové stránky samotných subjektov (kontaktné údaje, otváracie hodiny).</li>
      </ul>

      <h2>Aké údaje spracúvame</h2>
      <p>
        Pri firmách obchodné meno, IČO, sídlo, predmet činnosti a pracovné kontakty. Pri živnostníkoch a lekároch aj meno
        a priezvisko v rozsahu, v akom ich uvádza verejný register alebo web subjektu. Nezbierame súkromné kontakty ani
        údaje o zdravotnom stave.
      </p>

      <h2>Právny základ</h2>
      <p>
        Oprávnený záujem (čl. 6 ods. 1 písm. f) GDPR) – sprístupnenie prehľadných kontaktných informácií o podnikateľoch
        a poskytovateľoch zdravotnej starostlivosti verejnosti.
      </p>

      <h2>Vaše práva</h2>
      <p>
        Máte právo na prístup k údajom, ich opravu, námietku voči spracúvaniu a výmaz. Žiadosť podáte cez{" "}
        <Link href="/nahlasit" className="text-brand-600 underline">formulár</Link>. Záznam po výmaze už znovu
        neimportujeme.
      </p>

      <h2>Prevádzkovateľ</h2>
      <p className="rounded-lg bg-amber-50 p-3 text-amber-900">[Doplniť názov, IČO, sídlo a kontakt prevádzkovateľa.]</p>
    </article>
  );
}
