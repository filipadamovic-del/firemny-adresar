import type { Metadata } from "next";

export const metadata: Metadata = { title: "Podmienky používania" };

// POZOR: návrh textu – pred spustením ho musí skontrolovať právnik a doplniť prevádzkovateľa.
export default function TermsPage() {
  return (
    <article className="mx-auto max-w-3xl px-4 py-10 leading-relaxed [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-semibold [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-6">
      <h1 className="text-3xl font-bold tracking-tight">Podmienky používania</h1>

      <h2>Databáza je chránená</h2>
      <p>
        Adresár je databáza, do ktorej zostavenia, overenia a doplnenia prevádzkovateľ podstatne investoval. Ako celok je
        chránený osobitným právom zhotoviteľa databázy podľa zákona č. 185/2015 Z. z. (Autorský zákon) a smernice
        96/9/ES.
      </p>

      <h2>Čo je zakázané</h2>
      <ul>
        <li>automatizované sťahovanie obsahu (scraping, crawling, boty, skripty) bez písomného súhlasu,</li>
        <li>vyťažovanie alebo opakované využívanie podstatnej časti databázy,</li>
        <li>systematické opakované vyťažovanie aj nepodstatných častí, ak to odporuje bežnému využívaniu databázy,</li>
        <li>obchádzanie technických obmedzení (limity požiadaviek, skrytie kontaktov, blokovanie botov),</li>
        <li>použitie údajov na rozosielanie nevyžiadanej pošty alebo telemarketing.</li>
      </ul>

      <h2>Čo je dovolené</h2>
      <p>Bežné prezeranie a vyhľadávanie pre osobnú alebo pracovnú potrebu. Indexovanie vyhľadávačmi podľa robots.txt.</p>

      <h2>Dôsledky</h2>
      <p>
        Pri porušení môžeme obmedziť prístup a uplatniť nároky na náhradu škody.
      </p>

      <h2>Údaje z verejných registrov</h2>
      <p>
        Časť údajov pochádza z Registra právnických osôb (licencia CC BY 4.0) a ďalších verejných registrov. Tie si
        môžete prevziať priamo od ich správcov. Tieto podmienky sa týkajú databázy adresára ako celku a údajov, ktoré
        sme doplnili sami.
      </p>

      <h2>Prevádzkovateľ</h2>
      <p className="rounded-lg bg-amber-50 p-3 text-amber-900">[Doplniť názov, IČO, sídlo a kontakt prevádzkovateľa.]</p>
    </article>
  );
}
