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

## GDPR

Pri lekároch a živnostníkoch ide o osobné údaje. Právny základ je oprávnený záujem a v projekte je naň pripravené:

- **Pôvod údajov:** každý údaj má záznam v `subject_sources` (odkiaľ a kedy prišiel).
- **Žiadosti:** formulár `/nahlasit` slúži na opravu, prevzatie profilu aj výmaz. Žiadosti sa ukladajú do `change_requests`.
- **Výmaz:** po vybavení sa zdrojové ID zapíše do `suppressions` a importér ho už znovu nenačíta.
- **Ochrana údajov:** stránka `/ochrana-udajov` je **návrh textu**. Pred spustením ho treba dať skontrolovať právnikovi a doplniť prevádzkovateľa.
