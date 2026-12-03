"""Kategórie a mestské časti – jediný zdroj pravdy pre seed aj pre mapovanie.

Firmy sa do kategórií zaraďujú podľa NACE Rev. 2.1 (RPO ho používa od 1. 1. 2026,
číselník CL010579, 4-miestne kódy). Prefix '95.3' pokrýva 9531, 9532 … Zdravotníctvo podľa názvu odbornosti z registra poskytovateľov
(regex na normalizovaný názov bez diakritiky), prípadne podľa NACE 86.
"""

from __future__ import annotations

from dataclasses import dataclass, field


@dataclass(frozen=True)
class Cat:
    slug: str
    name: str
    plural: str | None = None
    nace: tuple[str, ...] = ()
    # regexy na normalizovaný názov odbornosti (lowercase, bez diakritiky)
    health: tuple[str, ...] = ()
    icon: str | None = None
    children: tuple["Cat", ...] = field(default_factory=tuple)


def c(slug, name, plural=None, nace=(), health=(), icon=None, children=()):
    return Cat(slug, name, plural, tuple(nace), tuple(health), icon, tuple(children))


# ---------------------------------------------------------------------------
# Zdravotníctvo
# ---------------------------------------------------------------------------
ZDRAVOTNICTVO = c(
    "zdravotnictvo", "Lekári a zdravotníctvo", "Lekári a zdravotníctvo", icon="stethoscope",
    nace=("86",),
    children=(
        c("vseobecni-lekari", "Všeobecný lekár pre dospelých", "Všeobecní lekári pre dospelých",
          nace=("86.21",), health=(r"vseobecne lekarstvo(?!.*det)",)),
        c("detski-lekari", "Všeobecný lekár pre deti a dorast", "Detskí lekári",
          health=(r"deti a dorast", r"^pediatria$")),
        c("zubari", "Zubár", "Zubári", nace=("86.23",),
          health=(r"zubne lekarstvo", r"stomatolog", r"ortodoncia", r"maxilofacial", r"dentalna")),
        c("gynekologia", "Gynekológ", "Gynekológovia",
          health=(r"gynekolog", r"porodnictv")),
        c("ocni-lekari", "Očný lekár", "Očiari", health=(r"oftalmolog",)),
        c("orl", "ORL – ušný, nosný, krčný", "ORL lekári", health=(r"otorinolaryngolog",)),
        c("dermatologia", "Dermatológ", "Dermatológovia", health=(r"dermatovenerolog", r"dermatolog")),
        c("kardiologia", "Kardiológ", "Kardiológovia", health=(r"kardiolog",)),
        c("neurologia", "Neurológ", "Neurológovia", health=(r"neurolog",)),
        c("psychiatria", "Psychiater", "Psychiatri", health=(r"psychiatri",)),
        c("psychologia", "Psychológ", "Psychológovia", nace=("86.93",), health=(r"psycholog",)),
        c("ortopedia", "Ortopéd", "Ortopédi", health=(r"ortoped", r"traumatolog")),
        c("chirurgia", "Chirurg", "Chirurgovia", health=(r"chirurgi",)),
        c("urologia", "Urológ", "Urológovia", health=(r"urolog",)),
        c("vnutorne-lekarstvo", "Internista", "Internisti",
          health=(r"vnutorne lekarstvo", r"gastroenterolog", r"nefrolog", r"angiolog",
                  r"hepatolog", r"pneumolog", r"reumatolog", r"geriatri")),
        c("endokrinologia", "Endokrinológ a diabetológ", "Endokrinológovia a diabetológovia",
          health=(r"endokrinolog", r"diabetolog")),
        c("alergologia", "Alergológ a imunológ", "Alergológovia",
          health=(r"alergolog", r"imunolog")),
        c("rehabilitacia", "Rehabilitácia a fyzioterapia", "Rehabilitácie a fyzioterapia",
          nace=("86.95",), health=(r"fyziatri", r"rehabilit", r"fyzioterap")),
        c("radiologia", "Rádiológia a zobrazovacie metódy", "Rádiológie",
          nace=("86.91",), health=(r"radiolog", r"sonograf", r"nuklearna medicina")),
        c("laboratoria", "Laboratórium", "Laboratóriá", health=(r"laborator", r"biochemi",
                                                               r"mikrobiolog", r"hematolog", r"patolog")),
        c("onkologia", "Onkológ", "Onkológovia", health=(r"onkolog",)),
        c("nemocnice", "Nemocnica a poliklinika", "Nemocnice a polikliniky", nace=("86.1",),
          health=(r"nemocnic", r"poliklinik")),
        c("domaca-starostlivost", "Domáca ošetrovateľská starostlivosť", "Agentúry domácej starostlivosti",
          nace=("86.94",), health=(r"domacej osetrovatel", r"osetrovatel")),
        c("zachranna-sluzba", "Záchranná a dopravná služba", "Záchranné a dopravné služby",
          nace=("86.92",), health=(r"zachrann", r"dopravna zdravotna")),
        c("lekarne", "Lekáreň", "Lekárne", nace=("47.73",), health=(r"lekarenska", r"lekaren")),
        c("zdravotnicke-pomocky", "Zdravotnícke pomôcky a optika", "Zdravotnícke pomôcky a optiky",
          nace=("47.74",), health=(r"pomock", r"optik")),
        c("ine-ambulancie", "Iná ambulancia", "Ostatné ambulancie", nace=("86.2", "86.9")),
    ),
)

# ---------------------------------------------------------------------------
# Firmy
# ---------------------------------------------------------------------------
FIRMY: tuple[Cat, ...] = (
    c("stavebnictvo", "Stavebníctvo a remeslá", icon="hammer", children=(
        c("vystavba-budov", "Výstavba budov", "Stavebné firmy", nace=("41",)),
        c("inzinierske-stavby", "Inžinierske stavby", "Inžinierske stavby", nace=("42",)),
        c("elektrikari", "Elektroinštalácie", "Elektrikári", nace=("43.21",)),
        c("instalateri", "Voda, kúrenie, plyn", "Inštalatéri a kúrenári", nace=("43.22",)),
        c("dokoncovacie-prace", "Maľovanie, podlahy, obklady", "Dokončovacie práce", nace=("43.3",)),
        c("ostatne-stavebne", "Ostatné stavebné práce", "Ostatné stavebné práce",
          nace=("43.1", "43.29", "43.9", "43")),
    )),
    c("auto-doprava", "Autá a doprava", icon="car", children=(
        c("predaj-aut", "Predaj áut", "Autopredajne", nace=("47.81", "46.7")),
        c("autoservisy", "Autoservis", "Autoservisy", nace=("95.3",)),
        c("autodiely", "Autodiely a motocykle", "Autodiely", nace=("47.82", "47.83")),
        c("cerpacie-stanice", "Čerpacia stanica", "Čerpacie stanice", nace=("47.3",)),
        c("taxi", "Taxi a osobná doprava", "Taxi a osobná doprava", nace=("49.3",)),
        c("stahovanie", "Sťahovanie", "Sťahovacie služby", nace=("49.42",)),
        c("nakladna-doprava", "Nákladná doprava", "Nákladní dopravcovia", nace=("49.41", "49.4")),
        c("logistika", "Sklady, logistika a kuriéri", "Logistické firmy", nace=("52", "53", "49.2", "50", "51")),
    )),
    c("gastro-ubytovanie", "Gastro a ubytovanie", icon="utensils", children=(
        c("restauracie", "Reštaurácia", "Reštaurácie", nace=("56.1", "56.4")),
        c("kaviarne-bary", "Kaviareň a bar", "Kaviarne a bary", nace=("56.3",)),
        c("catering", "Catering", "Cateringové služby", nace=("56.2",)),
        c("hotely", "Hotel", "Hotely", nace=("55.1",)),
        c("ubytovanie", "Penzión a ubytovanie", "Penzióny a ubytovanie", nace=("55",)),
    )),
    c("obchod", "Obchody", icon="shopping-bag", children=(
        c("potraviny", "Potraviny", "Potraviny", nace=("47.1", "47.2")),
        c("elektronika", "Elektronika a počítače", "Obchody s elektronikou", nace=("47.4",)),
        c("domacnost-nabytok", "Domácnosť, nábytok, stavebniny", "Obchody pre domácnosť", nace=("47.5",)),
        c("oblecenie", "Oblečenie a obuv", "Obchody s oblečením", nace=("47.71", "47.72")),
        c("kvetinarstva", "Kvetinárstvo a chovateľské potreby", "Kvetinárstva", nace=("47.76",)),
        c("drogerie-kozmetika", "Drogéria a kozmetika", "Drogérie a parfumérie", nace=("47.75",)),
        c("sport-hracky-knihy", "Šport, hračky a knihy", "Športové potreby, hračky a kníhkupectvá", nace=("47.6",)),
        c("sperky", "Hodinky a šperky", "Klenotníctva", nace=("47.77",)),
        c("velkoobchod", "Veľkoobchod", "Veľkoobchody", nace=("46",)),
        c("ostatne-obchody", "Ostatné obchody", "Ostatné obchody", nace=("47",)),
    )),
    c("it", "IT a telekomunikácie", icon="laptop", children=(
        c("vyvoj-softveru", "Vývoj softvéru", "Softvérové firmy", nace=("62.1", "58.2")),
        c("it-sluzby", "IT služby a poradenstvo", "IT firmy", nace=("62",)),
        c("hosting-data", "Hosting a dátové služby", "Hostingové a dátové firmy", nace=("63",)),
        c("telekomunikacie", "Telekomunikácie", "Telekomunikačné firmy", nace=("61",)),
    )),
    c("financie", "Financie a poistenie", icon="landmark", children=(
        c("banky", "Banka a úverová spoločnosť", "Banky", nace=("64",)),
        c("poistovne", "Poisťovňa", "Poisťovne", nace=("65",)),
        c("financni-poradcovia", "Finančné sprostredkovanie", "Finanční poradcovia", nace=("66",)),
    )),
    c("reality", "Reality", icon="home", children=(
        c("realitne-kancelarie", "Realitná kancelária", "Realitné kancelárie", nace=("68.31",)),
        c("sprava-nehnutelnosti", "Správa nehnuteľností", "Správcovia nehnuteľností", nace=("68.32",)),
        c("prenajom-nehnutelnosti", "Prenájom a predaj nehnuteľností", "Prenájom nehnuteľností", nace=("68",)),
    )),
    c("pravo-uctovnictvo", "Právo, účtovníctvo a poradenstvo", icon="scale", children=(
        c("advokati", "Advokát a notár", "Advokáti a notári", nace=("69.1",)),
        c("uctovnici", "Účtovníctvo a dane", "Účtovníci a daňoví poradcovia", nace=("69.2",)),
        c("poradenstvo", "Podnikové poradenstvo", "Poradenské firmy", nace=("70",)),
        c("architekti", "Architektúra a projektovanie", "Architekti a projektanti", nace=("71.1",)),
        c("technicke-skusky", "Technické skúšky a revízie", "Revízni technici", nace=("71.2",)),
        c("vyskum", "Výskum a vývoj", "Výskumné firmy", nace=("72",)),
    )),
    c("marketing-media", "Marketing a médiá", icon="megaphone", children=(
        c("reklama", "Reklama a marketing", "Reklamné agentúry", nace=("73",)),
        c("dizajn", "Dizajn", "Dizajnéri", nace=("74.1",)),
        c("fotografi", "Fotograf", "Fotografi", nace=("74.2",)),
        c("preklady", "Preklady a tlmočenie", "Prekladatelia", nace=("74.3",)),
        c("vydavatelstva", "Vydavateľstvo a tlač", "Vydavateľstvá a tlačiarne", nace=("58.1", "18")),
        c("film-video", "Film, video a hudba", "Filmové a video štúdiá", nace=("59", "60")),
    )),
    c("sluzby-firmy", "Služby pre firmy a domácnosti", icon="briefcase", children=(
        c("personalne-agentury", "Personálna agentúra", "Personálne agentúry", nace=("78",)),
        c("upratovanie", "Upratovanie", "Upratovacie služby", nace=("81.2",)),
        c("sprava-budov", "Správa budov a facility", "Facility služby", nace=("81.1",)),
        c("zahradnici", "Záhradníctvo a údržba zelene", "Záhradníci", nace=("81.3",)),
        c("bezpecnost", "Bezpečnostná služba", "Bezpečnostné služby", nace=("80",)),
        c("cestovne-kancelarie", "Cestovná kancelária", "Cestovné kancelárie", nace=("79",)),
        c("prenajom", "Prenájom a lízing", "Požičovne a lízing", nace=("77",)),
        c("administrativa", "Administratívne služby", "Administratívne služby", nace=("82",)),
        c("opravy", "Opravy počítačov a spotrebičov", "Opravovne", nace=("95.1", "95.2", "95.4")),
    )),
    c("krasa-osobne", "Krása a osobné služby", icon="sparkles", children=(
        c("kadernictva-kozmetika", "Kaderníctvo a kozmetika", "Kaderníctva a kozmetické salóny", nace=("96.21", "96.22")),
        c("wellness", "Wellness a masáže", "Wellness a masáže", nace=("96.23",)),
        c("cistiarne", "Čistiareň a práčovňa", "Čistiarne", nace=("96.1",)),
        c("pohrebnictvo", "Pohrebná služba", "Pohrebné služby", nace=("96.3",)),
        c("veterinari", "Veterinár", "Veterinári", nace=("75",)),
        c("ostatne-osobne", "Ostatné osobné služby", "Ostatné osobné služby", nace=("96",)),
    )),
    c("vzdelavanie", "Vzdelávanie", icon="graduation-cap", children=(
        c("skolky", "Materská škola", "Škôlky", nace=("85.1",)),
        c("autoskoly", "Autoškola", "Autoškoly", nace=("85.53",)),
        c("kurzy", "Jazykové a iné kurzy", "Jazykové školy a kurzy", nace=("85.5", "85.6")),
        c("skoly", "Škola", "Školy", nace=("85",)),
    )),
    c("volny-cas", "Šport, kultúra a voľný čas", icon="dumbbell", children=(
        c("fitness-sport", "Fitness a šport", "Fitnescentrá a športoviská", nace=("93.1",)),
        c("zabava", "Zábava a rekreácia", "Zábavné podniky", nace=("93.2",)),
        c("kultura", "Kultúra a umenie", "Kultúrne inštitúcie", nace=("90", "91")),
        c("herne", "Herne a stávkovanie", "Herne", nace=("92",)),
    )),
    c("vyroba", "Výroba a priemysel", icon="factory", children=(
        c("potravinarstvo", "Potravinárska výroba", "Potravinárske firmy", nace=("10", "11", "12")),
        c("textil", "Textil a odevy", "Textilné firmy", nace=("13", "14", "15")),
        c("drevo-nabytok", "Drevo a nábytok", "Výrobcovia nábytku", nace=("16", "31")),
        c("chemia-farmacia", "Chémia a farmácia", "Chemické a farmaceutické firmy", nace=("19", "20", "21", "22")),
        c("kovovyroba", "Kovovýroba a strojárstvo", "Strojárske firmy", nace=("24", "25", "28", "33")),
        c("elektrotechnika", "Elektrotechnika", "Elektrotechnické firmy", nace=("26", "27")),
        c("automotive", "Automobilový priemysel", "Automobilové firmy", nace=("29", "30")),
        c("ostatna-vyroba", "Ostatná výroba", "Ostatní výrobcovia", nace=("17", "23", "32")),
    )),
    c("energetika-odpad", "Energetika, voda a odpad", icon="zap", children=(
        c("energetika", "Energetika", "Energetické firmy", nace=("35",)),
        c("voda-odpad", "Voda, odpad a recyklácia", "Odpadové firmy", nace=("36", "37", "38", "39")),
    )),
    c("polnohospodarstvo", "Poľnohospodárstvo a ťažba", icon="wheat", children=(
        c("polnohospodari", "Poľnohospodárstvo a lesníctvo", "Poľnohospodári", nace=("01", "02", "03")),
        c("tazba", "Ťažba", "Ťažobné firmy", nace=("05", "06", "07", "08", "09")),
    )),
    c("socialne-neziskove", "Sociálne služby a neziskovky", icon="heart-handshake", children=(
        c("socialne-sluzby", "Sociálne služby a opatrovanie", "Sociálne služby", nace=("87", "88")),
        c("zdruzenia", "Združenia a neziskové organizácie", "Občianske združenia", nace=("94",)),
        c("verejna-sprava", "Verejná správa", "Úrady a verejná správa", nace=("84",)),
    )),
)

ALL_ROOTS: tuple[Cat, ...] = (ZDRAVOTNICTVO, *FIRMY)


# ---------------------------------------------------------------------------
# Mestské časti Bratislavy
# ---------------------------------------------------------------------------
@dataclass(frozen=True)
class District:
    id: int
    slug: str
    name: str
    okres: str
    postal_prefixes: tuple[str, ...]  # PSČ prefixy (orientačné – len ako záloha)
    code: str = ""  # kód obce z číselníka CL000025 (používa RPO)


DISTRICTS: tuple[District, ...] = (
    District(1, "stare-mesto", "Staré Mesto", "Bratislava I", ("811", "815"), "SK0101528595"),
    District(2, "ruzinov", "Ružinov", "Bratislava II", ("821", "827"), "SK0102529320"),
    District(3, "vrakuna", "Vrakuňa", "Bratislava II", (), "SK0102529338"),
    District(4, "podunajske-biskupice", "Podunajské Biskupice", "Bratislava II", (), "SK0102529311"),
    District(5, "nove-mesto", "Nové Mesto", "Bratislava III", ("831", "832", "833"), "SK0103529346"),
    District(6, "raca", "Rača", "Bratislava III", ("834", "835"), "SK0103529354"),
    District(7, "vajnory", "Vajnory", "Bratislava III", ("831 07",), "SK0103529362"),
    District(8, "karlova-ves", "Karlova Ves", "Bratislava IV", ("841",), "SK0104529397"),
    District(9, "dubravka", "Dúbravka", "Bratislava IV", ("841 01", "841 02"), "SK0104529389"),
    District(10, "lamac", "Lamač", "Bratislava IV", ("841 03",), "SK0104529419"),
    District(11, "devin", "Devín", "Bratislava IV", ("841 10",), "SK0104529401"),
    District(12, "devinska-nova-ves", "Devínska Nová Ves", "Bratislava IV", ("841 07",), "SK0104529371"),
    District(13, "zahorska-bystrica", "Záhorská Bystrica", "Bratislava IV", ("841 06",), "SK0104529427"),
    District(14, "petrzalka", "Petržalka", "Bratislava V", ("851", "852"), "SK0105529460"),
    District(15, "jarovce", "Jarovce", "Bratislava V", ("851 10",), "SK0105529443"),
    District(16, "rusovce", "Rusovce", "Bratislava V", ("851 10",), "SK0105529494"),
    District(17, "cunovo", "Čunovo", "Bratislava V", ("851 10",), "SK0105529435"),
)


def iter_categories(roots: tuple[Cat, ...] = ALL_ROOTS):
    """(cat, parent_slug, kind, sort) v poradí rodič → deti."""
    for i, root in enumerate(roots):
        kind = "zdravotnictvo" if root.slug == "zdravotnictvo" else "firma"
        yield root, None, kind, i
        for j, ch in enumerate(root.children):
            yield ch, root.slug, kind, j


DISTRICTS_BY_CODE = {d.code: d for d in DISTRICTS}
