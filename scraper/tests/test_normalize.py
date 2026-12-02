from adresar import normalize as N
from adresar.enrich.website import _hours_from_text, candidate_domains


def test_phone():
    assert N.normalize_phone("0905 123 456") == "+421905123456"
    assert N.normalize_phone("+421 905 123 456") == "+421905123456"
    assert N.normalize_phone("02/5262 1234") == "+421252621234"
    assert N.normalize_phone("00421 2 5262 1234") == "+421252621234"
    assert N.normalize_phone("+421 (0)905 123 456") == "+421905123456"
    assert N.normalize_phone("123") is None
    assert N.format_phone("+421252621234") == "+421 2 5262 1234"
    assert N.format_phone("+421905123456") == "+421 905 123 456"


def test_email():
    assert N.normalize_email("mailto:Info@Firma.sk?subject=x") == "info@firma.sk"
    assert N.normalize_email("logo@2x.png") is None


def test_districts():
    assert N.match_district("Bratislava - mestská časť Ružinov").slug == "ruzinov"
    assert N.match_district("Bratislava-Nové Mesto").slug == "nove-mesto"
    assert N.match_district("Bratislava - Staré Mesto").slug == "stare-mesto"
    assert N.match_district("Devínska Nová Ves").slug == "devinska-nova-ves"
    assert N.match_district("Bratislava-Devín").slug == "devin"
    assert N.match_district("Bratislava", "851 01").slug == "petrzalka"
    assert N.match_district("Senec") is None
    assert N.is_bratislava("Bratislava - mestská časť Petržalka")
    assert not N.is_bratislava("Senec")


def test_nace():
    # RPO používa NACE Rev. 2.1 (4-miestne kódy)
    assert N.category_for_nace("9531").slug == "autoservisy"
    assert N.category_for_nace("95.31").slug == "autoservisy"
    assert N.category_for_nace("4321").slug == "elektrikari"
    assert N.category_for_nace("4322").slug == "instalateri"
    assert N.category_for_nace("4399").slug == "ostatne-stavebne"
    assert N.category_for_nace("6210").slug == "vyvoj-softveru"
    assert N.category_for_nace("6220").slug == "it-sluzby"
    assert N.category_for_nace("8623").slug == "zubari"
    assert N.category_for_nace("8621").slug == "vseobecni-lekari"
    assert N.category_for_nace("4773").slug == "lekarne"
    assert N.category_for_nace("9621").slug == "kadernictva-kozmetika"
    assert N.category_for_nace("5611").slug == "restauracie"
    assert N.category_for_nace("99") is None


def test_specialty():
    slugs = lambda s: [c.slug for c in N.categories_for_specialty(s)]
    assert slugs("všeobecné lekárstvo") == ["vseobecni-lekari"]
    assert "detski-lekari" in slugs("všeobecná starostlivosť o deti a dorast")
    assert slugs("zubné lekárstvo") == ["zubari"]
    assert slugs("gynekológia a pôrodníctvo") == ["gynekologia"]
    assert slugs("oftalmológia") == ["ocni-lekari"]


def test_slug():
    assert N.slugify("Kvetinárstvo Ruža, s.r.o.") == "kvetinarstvo-ruza-s-r-o"


def test_hours_text():
    h = _hours_from_text("Ordinačné hodiny: Po - Pi 7:30 - 15:30, So 8:00-12:00")
    assert h["mo"] == [["07:30", "15:30"]]
    assert h["fr"] == [["07:30", "15:30"]]
    assert h["sa"] == [["08:00", "12:00"]]
    assert "su" not in h


def test_candidate_domains():
    d = candidate_domains("Kvetinárstvo Ruža s.r.o.")
    assert "https://www.kvetinarstvoruza.sk" in d
    assert "https://kvetinarstvo-ruza.sk" in d
