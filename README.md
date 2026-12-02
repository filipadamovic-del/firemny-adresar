# Firemný adresár Bratislava

Adresár firiem, živnostníkov a lekárov v Bratislave. Dá sa v ňom hľadať podľa názvu, zamerania a mestskej časti.

```
scraper/   Python – import z verejných registrov + obohatenie kontaktov z webov (Scrapling)
supabase/  SQL migrácie (Postgres / Supabase)
web/       Next.js 15 (App Router, server-side rendering kvôli SEO)
```

## Ako to funguje

1. **Kostra dát pochádza z oficiálnych registrov**, nie zo scrapingu:
   - **RPO** (Register právnických osôb, Štatistický úrad SR): firmy a živnostníci so sídlom v Bratislave, IČO, právna forma, SK NACE, dátum vzniku a zániku.
   - **Register poskytovateľov zdravotnej starostlivosti**: ambulancie, odbornosti, lekári, adresy prevádzok.
2. **Scrapling** dopĺňa kontakty z vlastných webov subjektov: telefóny, e-maily, popis, otváracie hodiny (schema.org JSON-LD alebo text typu „Po – Pi 8:00 – 16:00“) a sociálne siete.
   - `enrich`: subjekt už má web, stiahne sa úvodná a kontaktná stránka.
   - `discover`: subjekt web nemá. Skúšajú sa domény odvodené z názvu a web sa prijme **iba ak na ňom je IČO subjektu**. Slovenské weby podnikateľov musia IČO uvádzať (§ 3a Obchodného zákonníka).
   - Scraper rešpektuje robots.txt, používa vlastný User-Agent, ide max. 4 stránky na web a medzi stránkami čaká 1 s.
3. **Kategórie** (`scraper/adresar/taxonomy.py`) sú zrozumiteľné pre ľudí: „Autoservisy“, „Zubári“ a pod.
   - Firmy sa do nich zaraďujú podľa prefixu SK NACE.
   - Lekári podľa názvu odbornosti.
4. **Vyhľadávanie** beží na Postgres fulltexte bez diakritiky („kosice“ nájde „Košice“) s prefixovým hľadaním a `pg_trgm` na preklepy.
5. **SEO stránky** majú tvar `/bratislava/{kategória}` a `/bratislava/{kategória}/{mestská-časť}`, k tomu detail `/firma/{slug}` so schema.org `LocalBusiness`/`Physician` a sitemap.

## Lokálny štart

```bash
# 1) databáza (alebo Supabase projekt)
createdb adresar
psql adresar -f supabase/migrations/20261202000000_init.sql
export DATABASE_URL=postgresql://localhost/adresar

# 2) dáta
cd scraper
python -m venv .venv && . .venv/bin/activate
pip install -e '.[dev]'
python -m adresar seed
python -m adresar import-rpo --download     # firmy a živnostníci v Bratislave
python -m adresar import-pzs --download     # lekári a ambulancie
python -m adresar enrich --limit 500        # Scrapling: kontakty z webov
python -m adresar discover --limit 500      # Scrapling: nájdi chýbajúce weby
pytest

# 3) web
cd ../web
cp .env.example .env.local   # nastav DATABASE_URL
npm install
npm run dev                  # http://localhost:3000
```

## Nasadenie

- **DB:** Supabase. Migráciu spustíš v SQL editore alebo cez `supabase db push`. Do webu dáš connection string z *Transaction pooler* (port 6543).
- **Web:** Vercel s root directory `web/` a env premennými `DATABASE_URL` a `NEXT_PUBLIC_SITE_URL`.
- **Aktualizácia dát:** `.github/workflows/data.yml`. Registre sa obnovujú týždenne, Scrapling beží denne po dávkach. Workflow potrebuje secret `DATABASE_URL`.

## Ochrana proti scrapingu

Úplne zabrániť sťahovaniu verejnej stránky nejde, lebo čo vidí človek alebo Google, môže vidieť aj bot. Cieľ je, aby hromadné kopírovanie bolo pomalé, drahé a odhaliteľné. Ochrana má tieto vrstvy:

| Vrstva | Čo robí | Kde |
|---|---|---|
| **Databáza** | Verejné Supabase API (`anon`, `authenticated`) nemá žiadne práva. Web používa vlastnú rolu `adresar_web` iba na čítanie + vkladanie žiadostí, s limitom 5 s na dopyt. | `supabase/migrations/20261203000000_lockdown.sql` |
| **Limity na IP** | Stránky: 40/min, 400/hod a 1 500/deň. Po prekročení denného limitu je IP zablokovaná do konca dňa. Našepkávač aj kontakty majú vlastné limity. | `web/src/middleware.ts` |
| **Kontakty** | Telefóny a e-maily nie sú v HTML ani v JSON-LD. Zobrazia sa až po kliknutí cez `/api/kontakt` s limitom 20 za 10 min a 80 za deň na IP. | `ContactReveal.tsx`, `api/kontakt` |
| **Boty** | Blokuje HTTP knižnice (requests, curl, Scrapy, Scrapling…), headless prehliadače a AI/SEO crawlery. Falošný Googlebot (bez overenia cez DNS) dostane 403. | `lib/guard/bots.ts` |
| **Pasca** | Neviditeľný odkaz zakázaný v `robots.txt`. Kto ho otvorí, je bot, ktorý ignoruje pravidlá, a dostane IP blok na 7 dní. | `lib/guard/trap.ts` |
| **Stránkovanie** | Najviac 10 strán výsledkov (200 záznamov) na jedno hľadanie, takže sa nedá prelistovať celá databáza. | `lib/queries.ts` |
| **Sitemap** | So `SITEMAP_TOKEN` nie sú detaily firiem vo verejnom `/sitemap.xml`, iba v tajnom sitemape zadanom do Search Console. | `app/sitemaps/[file]` |
| **Právo** | Podmienky používania zakazujú scraping a odvolávajú sa na ochranu databázy (zákon č. 185/2015 Z. z.). | `/podmienky` |

**Overené vyhľadávače** (Google, Bing, Seznam…) idú bez limitov, aby neutrpelo SEO.

**Pri nasadení:**
1. Spusti lockdown migráciu. Potom `create user adresar_web_app password '…' in role adresar_web;` a `alter role adresar_web_app set statement_timeout = '5s';`. Web pripoj cez tohto používateľa, **nie cez `postgres`**.
2. V Supabase nikde nepoužívaj `anon` kľúč na klientovi. Ideálne vypni Data API (Settings → API), web ho nepotrebuje.
3. Nastav Upstash Redis (`UPSTASH_REDIS_REST_*`), inak limity platia len v rámci jednej inštancie.
4. Odporúčam doménu za **Cloudflare**: Bot Fight Mode, rate-limit pravidlo na `/api/*` a Managed Challenge pre podozrivé ASN (dátové centrá). To zastaví aj boty s rotujúcimi IP, ktoré aplikácia sama nerozozná. Middleware berie IP z `cf-connecting-ip`.
5. Vygeneruj `SITEMAP_TOKEN` (napr. `openssl rand -hex 16`) a adresu `/sitemaps/<token>.xml` zadaj do Google Search Console a Bing Webmaster Tools.

## GDPR

Pri lekároch a živnostníkoch ide o osobné údaje. Právny základ je oprávnený záujem a v projekte je naň pripravené:

- **Pôvod údajov:** každý údaj má záznam v `subject_sources` (odkiaľ a kedy prišiel).
- **Žiadosti:** formulár `/nahlasit` slúži na opravu, prevzatie profilu aj výmaz. Žiadosti sa ukladajú do `change_requests`.
- **Výmaz:** po vybavení sa zdrojové ID zapíše do `suppressions` a importér ho už znovu nenačíta.
- **Ochrana údajov:** stránka `/ochrana-udajov` je **návrh textu**. Pred spustením ho treba dať skontrolovať právnikovi a doplniť prevádzkovateľa.
