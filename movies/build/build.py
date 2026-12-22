"""Build data.json for Zach's personal Movie Ratings site.

Sources:
  - Movie_Ratings.xlsm (Zach's personal Rewatchability & Movie Quality workbook + Top 100 tracker)
  - Letterboxd profile snapshot JSON (or Letterboxd export folder containing watched.csv / ratings.csv)
  - Optional Letterboxd community ratings cache JSON (aggregateRating, votes, IMDb ID, genres, directors, runtime)
  - Optional IMDb official title.ratings subset JSON
  - Optional movie-map data.json for base franchise series metadata

Ratings made on the website are kept. Each film remembers the scores the workbook had at the last
rebuild ("wb" in data.json), so a rebuild can tell which side changed:
  - only the website changed  -> the website's rating is kept
  - only the workbook changed -> the workbook's rating is used
  - both changed differently  -> nothing is written, and the films are listed for a decision

Any Letterboxd, community or IMDb input left out is taken from the current data.json.

Usage:
  python build/build.py --workbook path/to/Movie_Ratings.xlsm --dry-run
  python build/build.py --workbook path/to/Movie_Ratings.xlsm
  python build/build.py --workbook path/to/Movie_Ratings.xlsm --prefer site
"""

import argparse
import csv
import datetime
import json
import pathlib
import re
import subprocess
import sys
import unicodedata
import zipfile
from decimal import Decimal, ROUND_HALF_UP
import xml.etree.ElementTree as ET


NS = {"main": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}

ALIASES = {
    "harry potter and the sorcerers stone": "harry potter and the philosophers stone",
    "star wars the empire strikes back": "the empire strikes back",
    "star wars episode v the empire strikes back": "the empire strikes back",
    "star wars episode vi return of the jedi": "return of the jedi",
    "star wars return of the jedi": "return of the jedi",
    "star wars episode iv a new hope": "star wars",
    "star wars episode vii the force awakens": "star wars the force awakens",
    "star wars episode viii the last jedi": "star wars the last jedi",
    "star wars episode ix the rise of skywalker": "star wars the rise of skywalker",
    "rogue one": "rogue one a star wars story",
    "a series of unfortunate events": "lemony snickets a series of unfortunate events",
    "national lampoons animal house": "animal house",
    "im westen nichts neues": "all quiet on the western front",
    "dune part one": "dune",
    "happy death day 2 u": "happy death day 2u",
    "x first class": "x men first class",
    "beetle juice": "beetlejuice",
    "bad grandpa 5": "jackass presents bad grandpa 5",
    "the witch a new england folktale": "the witch",
    "spy kids 2 island of lost dreams": "spy kids 2 the island of lost dreams",
    "spy kids 3 game over": "spy kids 3 d game over",
    "a very harold and kumar 3d christmas": "a very harold and kumar christmas",
    "wall e": "walle",
    "monty pythons life of brian": "life of brian",
    "dr seuss the cat in the hat": "the cat in the hat",
    "dr seuss how the grinch stole christmas": "how the grinch stole christmas",
    "dr seuss horton hears a who": "horton hears a who",
    "dr seuss the lorax": "the lorax",
    "the adventures of sharkboy and lavagirl 3 d": "the adventures of sharkboy and lavagirl",
    "schidliers list": "schindlers list",
    "et the extra terrestrial": "e t the extra terrestrial",
}

TOP100_SPELLING_FIXES = {
    "Schidlier's List": "Schindler's List",
}

# Curated chronological franchise definitions (explicit slug order handles exact premiere order!)
# Any movie matching these slugs is guaranteed to appear in exact release order.
CURATED_SERIES = [
    ("star-wars", "Star Wars", [
        "star-wars",
        "the-empire-strikes-back",
        "return-of-the-jedi",
        "star-wars-episode-i-the-phantom-menace",
        "star-wars-episode-ii-attack-of-the-clones",
        "star-wars-episode-iii-revenge-of-the-sith",
        "star-wars-the-force-awakens",
        "rogue-one-a-star-wars-story",
        "star-wars-the-last-jedi",
        "star-wars-the-rise-of-skywalker",
    ]),
    ("harry-potter", "Harry Potter & Wizarding World", [
        "harry-potter-and-the-philosophers-stone",
        "harry-potter-and-the-chamber-of-secrets",
        "harry-potter-and-the-prisoner-of-azkaban",
        "harry-potter-and-the-goblet-of-fire",
        "harry-potter-and-the-order-of-the-phoenix",
        "harry-potter-and-the-half-blood-prince",
        "harry-potter-and-the-deathly-hallows-part-1",
        "harry-potter-and-the-deathly-hallows-part-2",
        "fantastic-beasts-and-where-to-find-them",
    ]),
    ("mcu", "Marvel Cinematic Universe", [
        "iron-man-2008",
        "thor",
        "the-avengers-2012",
        "captain-america-the-winter-soldier",
        "guardians-of-the-galaxy",
        "avengers-age-of-ultron",
        "ant-man",
        "captain-america-civil-war",
        "guardians-of-the-galaxy-vol-2",
        "thor-ragnarok",
        "black-panther",
        "avengers-infinity-war",
        "avengers-endgame",
        "doctor-strange-in-the-multiverse-of-madness",
        "avengers-doomsday",
    ]),
    ("middle-earth", "Middle-earth (LOTR & Hobbit)", [
        "the-lord-of-the-rings-the-fellowship-of-the-ring",
        "the-lord-of-the-rings-the-two-towers",
        "the-lord-of-the-rings-the-return-of-the-king",
        "the-hobbit-an-unexpected-journey",
        "the-hobbit-the-desolation-of-smaug",
        "the-hobbit-the-battle-of-the-five-armies",
    ]),
    ("batman", "Batman", [
        "batman-1989",
        "batman-returns",
        "batman-robin",
        "batman-begins",
        "the-dark-knight",
        "the-dark-knight-rises",
        "the-lego-batman-movie",
        "the-batman",
    ]),
    ("hunger-games", "The Hunger Games", [
        "the-hunger-games",
        "the-hunger-games-catching-fire",
        "the-hunger-games-mockingjay-part-1",
        "the-hunger-games-mockingjay-part-2",
        "the-hunger-games-the-ballad-of-songbirds-snakes",
        "the-hunger-games-sunrise-on-the-reaping",
    ]),
    ("shrek", "Shrek & Puss in Boots", [
        "shrek",
        "shrek-2",
        "shrek-the-third",
        "shrek-forever-after",
        "puss-in-boots",
        "puss-in-boots-the-last-wish",
    ]),
    ("godzilla", "Godzilla & Kong", [
        "king-kong",
        "godzilla-vs-mechagodzilla",
        "godzilla-1998",
        "king-kong-2005",
        "godzilla-2014",
        "kong-skull-island",
        "godzilla-king-of-the-monsters-2019",
        "godzilla-vs-kong",
        "godzilla-minus-one",
    ]),
    ("toy-story", "Toy Story", [
        "toy-story",
        "toy-story-2",
        "toy-story-3",
        "toy-story-4",
        "toy-story-5",
    ]),
    ("halloween", "Halloween", [
        "halloween-1978",
        "halloween-ii-1981",
        "halloween-h20-20-years-later",
        "halloween-2018",
        "halloween-kills",
    ]),
    ("vacation", "National Lampoon's Vacation", [
        "national-lampoons-vacation",
        "national-lampoons-european-vacation",
        "national-lampoons-christmas-vacation",
        "vegas-vacation",
        "vacation-2015",
    ]),
    ("scary-movie", "Scary Movie", [
        "scary-movie-2000",
        "scary-movie-2",
        "scary-movie-3",
        "scary-movie-4",
        "scary-movie-2026",
    ]),
    ("indiana-jones", "Indiana Jones", [
        "raiders-of-the-lost-ark",
        "indiana-jones-and-the-temple-of-doom",
        "indiana-jones-and-the-last-crusade",
        "indiana-jones-and-the-kingdom-of-the-crystal-skull",
    ]),
    ("planet-of-the-apes", "Planet of the Apes", [
        "planet-of-the-apes",
        "rise-of-the-planet-of-the-apes",
        "dawn-of-the-planet-of-the-apes",
        "war-for-the-planet-of-the-apes",
    ]),
    ("spider-man", "Spider-Man", [
        "spider-man",
        "spider-man-2",
        "spider-man-3",
        "spider-man-into-the-spider-verse",
    ]),
    ("despicable-me", "Despicable Me & Minions", [
        "despicable-me",
        "despicable-me-2",
        "minions",
        "minions-the-rise-of-gru",
    ]),
    ("ice-age", "Ice Age", [
        "ice-age",
        "ice-age-the-meltdown",
        "ice-age-dawn-of-the-dinosaurs",
        "ice-age-continental-drift",
    ]),
    ("madagascar", "Madagascar", [
        "madagascar",
        "madagascar-escape-2-africa",
        "madagascar-3-europes-most-wanted",
        "penguins-of-madagascar-2014",
    ]),
    ("high-school-musical", "High School Musical", [
        "high-school-musical",
        "high-school-musical-2",
        "high-school-musical-3-senior-year",
        "sharpays-fabulous-adventure",
    ]),
    ("back-to-the-future", "Back to the Future", [
        "back-to-the-future",
        "back-to-the-future-part-ii",
        "back-to-the-future-part-iii",
    ]),
    ("pirates-of-the-caribbean", "Pirates of the Caribbean", [
        "pirates-of-the-caribbean-the-curse-of-the-black-pearl",
        "pirates-of-the-caribbean-dead-mans-chest",
        "pirates-of-the-caribbean-at-worlds-end",
    ]),
    ("knives-out", "Knives Out", [
        "knives-out-2019",
        "glass-onion",
        "wake-up-dead-man",
    ]),
    ("cornetto", "Three Flavours Cornetto", [
        "shaun-of-the-dead",
        "hot-fuzz",
        "the-worlds-end",
    ]),
    ("diary-of-a-wimpy-kid", "Diary of a Wimpy Kid", [
        "diary-of-a-wimpy-kid",
        "diary-of-a-wimpy-kid-rodrick-rules",
        "diary-of-a-wimpy-kid-dog-days",
    ]),
    ("fear-street", "Fear Street", [
        "fear-street-1994",
        "fear-street-1978",
        "fear-street-1666",
    ]),
    ("the-hangover", "The Hangover", [
        "the-hangover",
        "the-hangover-part-ii",
        "the-hangover-part-iii",
    ]),
    ("austin-powers", "Austin Powers", [
        "austin-powers-international-man-of-mystery",
        "austin-powers-the-spy-who-shagged-me",
        "austin-powers-in-goldmember",
    ]),
    ("men-in-black", "Men in Black", [
        "men-in-black",
        "men-in-black-ii",
        "men-in-black-3",
    ]),
    ("star-trek", "Star Trek (Reboot)", [
        "star-trek",
        "star-trek-into-darkness",
        "star-trek-beyond",
    ]),
    ("transformers", "Transformers", [
        "transformers",
        "transformers-revenge-of-the-fallen",
        "transformers-dark-of-the-moon",
    ]),
    ("the-santa-clause", "The Santa Clause", [
        "the-santa-clause",
        "the-santa-clause-2",
        "the-santa-clause-3-the-escape-clause",
    ]),
    ("meet-the-parents", "Meet the Parents", [
        "meet-the-parents",
        "meet-the-fockers",
        "focker-in-law",
    ]),
    ("final-destination", "Final Destination", [
        "final-destination",
        "final-destination-2",
        "final-destination-bloodlines",
    ]),
    ("harold-and-kumar", "Harold & Kumar", [
        "harold-kumar-go-to-white-castle",
        "harold-kumar-escape-from-guantanamo-bay",
        "a-very-harold-kumar-christmas",
    ]),
    ("spy-kids", "Spy Kids", [
        "spy-kids",
        "spy-kids-2-the-island-of-lost-dreams",
        "spy-kids-3-d-game-over",
    ]),
    ("scooby-doo", "Scooby-Doo", [
        "scooby-doo",
        "scooby-doo-2-monsters-unleashed",
        "scoob",
    ]),
    ("x-men", "X-Men & Deadpool", [
        "x-men-first-class",
        "deadpool",
        "deadpool-2",
    ]),
    ("the-godfather", "The Godfather", [
        "the-godfather",
        "the-godfather-part-ii",
    ]),
    ("jurassic-park", "Jurassic Park", [
        "jurassic-park",
        "the-lost-world-jurassic-park",
    ]),
    ("terminator", "The Terminator", [
        "the-terminator",
        "terminator-2-judgment-day",
    ]),
    ("scream", "Scream", [
        "scream",
        "scream-2",
    ]),
    ("home-alone", "Home Alone", [
        "home-alone",
        "home-alone-2-lost-in-new-york",
    ]),
    ("the-incredibles", "The Incredibles", [
        "the-incredibles",
        "incredibles-2",
    ]),
    ("finding-nemo", "Finding Nemo", [
        "finding-nemo",
        "finding-dory",
    ]),
    ("inside-out", "Inside Out", [
        "inside-out-2015",
        "inside-out-2-2024",
    ]),
    ("monsters-inc", "Monsters, Inc.", [
        "monsters-inc",
        "monsters-university",
    ]),
    ("zootopia", "Zootopia", [
        "zootopia",
        "zootopia-2",
    ]),
    ("cars", "Cars", [
        "cars",
        "cars-2",
    ]),
    ("frozen", "Frozen", [
        "frozen-2013",
        "frozen-2",
    ]),
    ("how-to-train-your-dragon", "How to Train Your Dragon", [
        "how-to-train-your-dragon",
        "how-to-train-your-dragon-2",
    ]),
    ("kung-fu-panda", "Kung Fu Panda", [
        "kung-fu-panda",
        "kung-fu-panda-2",
    ]),
    ("top-gun", "Top Gun", [
        "top-gun",
        "top-gun-maverick",
    ]),
    ("avatar", "Avatar", [
        "avatar",
        "avatar-the-way-of-water",
    ]),
    ("jump-street", "Jump Street", [
        "21-jump-street",
        "22-jump-street",
    ]),
    ("ghostbusters", "Ghostbusters", [
        "ghostbusters",
        "ghostbusters-ii",
    ]),
    ("jaws", "Jaws", [
        "jaws",
        "jaws-2",
    ]),
    ("alien", "Alien", [
        "alien",
        "alien-covenant",
    ]),
    ("it", "It", [
        "it-2017",
        "it-chapter-two",
    ]),
    ("beetlejuice", "Beetlejuice", [
        "beetlejuice",
        "beetlejuice-beetlejuice",
    ]),
    ("the-addams-family", "The Addams Family", [
        "the-addams-family",
        "addams-family-values",
    ]),
    ("happy-death-day", "Happy Death Day", [
        "happy-death-day",
        "happy-death-day-2u",
    ]),
    ("zombieland", "Zombieland", [
        "zombieland",
        "zombieland-double-tap",
    ]),
    ("night-at-the-museum", "Night at the Museum", [
        "night-at-the-museum",
        "night-at-the-museum-battle-of-the-smithsonian",
    ]),
    ("national-treasure", "National Treasure", [
        "national-treasure",
        "national-treasure-book-of-secrets",
    ]),
    ("jumanji", "Jumanji", [
        "jumanji",
        "jumanji-the-next-level",
    ]),
    ("anchorman", "Anchorman", [
        "anchorman-the-legend-of-ron-burgundy",
        "anchorman-2-the-legend-continues",
    ]),
    ("horrible-bosses", "Horrible Bosses", [
        "horrible-bosses",
        "horrible-bosses-2",
    ]),
    ("dumb-and-dumber", "Dumb and Dumber", [
        "dumb-and-dumber",
        "dumb-and-dumber-to",
    ]),
    ("zoolander", "Zoolander", [
        "zoolander",
        "zoolander-2",
    ]),
    ("borat", "Borat", [
        "borat-cultural-learnings-of-america-for-make-benefit-glorious-nation-of-kazakhstan",
        "borat-subsequent-moviefilm-delivery-of-prodigious",
    ]),
    ("daddys-home", "Daddy's Home", [
        "daddys-home",
        "daddys-home-2",
    ]),
    ("grown-ups", "Grown Ups", [
        "grown-ups",
        "grown-ups-2",
    ]),
    ("hot-tub-time-machine", "Hot Tub Time Machine", [
        "hot-tub-time-machine",
        "hot-tub-time-machine-2",
    ]),
    ("the-karate-kid", "The Karate Kid", [
        "the-karate-kid",
        "the-karate-kid-2010",
    ]),
    ("texas-chainsaw", "The Texas Chainsaw Massacre", [
        "the-texas-chain-saw-massacre",
        "texas-chainsaw-massacre",
    ]),
    ("friday-the-13th", "Friday the 13th", [
        "friday-the-13th",
        "friday-the-13th-part-2",
    ]),
    ("the-strangers", "The Strangers", [
        "the-strangers",
        "the-strangers-prey-at-night",
    ]),
    ("the-babysitter", "The Babysitter", [
        "the-babysitter-2017",
        "the-babysitter-killer-queen",
    ]),
    ("jeepers-creepers", "Jeepers Creepers", [
        "jeepers-creepers",
        "jeepers-creepers-2",
    ]),
    ("hannibal-lecter", "Hannibal Lecter", [
        "the-silence-of-the-lambs",
        "hannibal",
    ]),
    ("dollars-trilogy", "Dollars Trilogy", [
        "a-fistful-of-dollars",
        "the-good-the-bad-and-the-ugly",
    ]),
    ("hotel-transylvania", "Hotel Transylvania", [
        "hotel-transylvania",
        "hotel-transylvania-2",
    ]),
    ("cloudy-meatballs", "Cloudy with a Chance of Meatballs", [
        "cloudy-with-a-chance-of-meatballs",
        "cloudy-with-a-chance-of-meatballs-2",
    ]),
    ("paul-blart", "Paul Blart: Mall Cop", [
        "paul-blart-mall-cop",
        "paul-blart-mall-cop-2",
    ]),
    ("alvin-chipmunks", "Alvin and the Chipmunks", [
        "alvin-and-the-chipmunks",
        "alvin-and-the-chipmunks-the-squeakquel",
    ]),
    ("sing", "Sing", [
        "sing-2016",
        "sing-2",
    ]),
    ("happy-feet", "Happy Feet", [
        "happy-feet",
        "happy-feet-two",
    ]),
    ("open-season", "Open Season", [
        "open-season",
        "open-season-2",
    ]),
    ("spongebob", "SpongeBob SquarePants", [
        "the-spongebob-squarepants-movie",
        "the-spongebob-movie-sponge-out-of-water",
    ]),
    ("the-muppets", "The Muppets", [
        "the-muppet-christmas-carol",
        "the-muppets",
    ]),
]


GENRE_NORMALIZE = {
    "Science Fiction": "Sci-Fi",
}


def clean_genres(genres):
    out = []
    for g in genres or []:
        g = GENRE_NORMALIZE.get(g.strip(), g.strip())
        if g and g not in out:
            out.append(g)
    return out


def excel_round(val, digits=0):
    q = Decimal("1") if digits == 0 else Decimal("1." + "0" * digits)
    res = Decimal(str(val)).quantize(q, rounding=ROUND_HALF_UP)
    return int(res) if digits == 0 else float(res)


def norm_title(s):
    if not s:
        return ""
    s = re.sub(r"\s*\((19|20)\d{2}\)\s*$", "", s.strip())
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode("ascii").lower()
    s = s.replace("&", " and ")
    s = re.sub(r"['\u2019]", "", s)
    s = re.sub(r"[^a-z0-9]+", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def canon(s):
    n = norm_title(s)
    return ALIASES.get(n, n)


def slugify(title, year=None):
    base = re.sub(r"[^a-z0-9]+", "-", norm_title(title)).strip("-")
    return f"{base}-{year}" if year else base


def compact_poster(url):
    if not url:
        return None
    prefix = "https://a.ltrbxd.com/resized/"
    if url.startswith(prefix):
        return url[len(prefix):]
    return url


def parse_xlsm(path):
    with zipfile.ZipFile(path) as z:
        ss = [
            "".join(t.text or "" for t in si.iter("{http://schemas.openxmlformats.org/spreadsheetml/2006/main}t"))
            for si in ET.fromstring(z.read("xl/sharedStrings.xml")).findall("main:si", NS)
        ]
        wb = ET.fromstring(z.read("xl/workbook.xml"))
        rels = ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))
        rel_map = {r.attrib["Id"]: r.attrib["Target"] for r in rels}
        sheets = {}
        for sh in wb.findall(".//main:sheet", NS):
            name = sh.attrib["name"]
            rid = sh.attrib["{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"]
            sheets[name] = "xl/" + rel_map[rid].lstrip("/")

        def read_sheet(sheet_name):
            rows = ET.fromstring(z.read(sheets[sheet_name])).findall(".//main:sheetData/main:row", NS)
            out = []
            for r in rows:
                d = {}
                for c in r.findall("main:c", NS):
                    col = "".join(ch for ch in c.attrib.get("r", "") if ch.isalpha())
                    t = c.attrib.get("t", "")
                    v = c.find("main:v", NS)
                    val = v.text if (v is not None and v.text is not None) else ""
                    if t == "s" and val.isdigit():
                        val = ss[int(val)]
                    elif val and not t:
                        d.setdefault("_numeric", set()).add(col)
                    d[col] = val
                out.append(d)
            return out

        return read_sheet("All Movies"), read_sheet("Top 100")


def to_float(v, digits=2):
    if v in ("", "None", None):
        return None
    try:
        return excel_round(float(v), digits)
    except (ValueError, TypeError):
        return None


def to_int(v):
    if v in ("", "None", None):
        return None
    try:
        return int(round(float(v)))
    except (ValueError, TypeError):
        return None


def load_letterboxd_csv_dir(folder):
    folder = pathlib.Path(folder)
    films_by_uri = {}

    def read_csv_file(fname):
        fp = folder / fname
        if not fp.exists():
            return []
        with fp.open(encoding="utf-8-sig", newline="") as fh:
            return list(csv.DictReader(fh))

    for row in read_csv_file("watched.csv"):
        uri = (row.get("Letterboxd URI") or "").strip()
        title = (row.get("Name") or "").strip()
        year = to_int(row.get("Year"))
        if not title:
            continue
        slug = slugify(title, year)
        films_by_uri[uri or slug] = {
            "title": title, "year": year, "slug": slug, "lbRating": None, "liked": False, "poster": None
        }

    for row in read_csv_file("ratings.csv"):
        uri = (row.get("Letterboxd URI") or "").strip()
        title = (row.get("Name") or "").strip()
        year = to_int(row.get("Year"))
        rating = to_float(row.get("Rating"), 1)
        key = uri or slugify(title, year)
        if key in films_by_uri:
            films_by_uri[key]["lbRating"] = rating
        elif title:
            films_by_uri[key] = {
                "title": title, "year": year, "slug": slugify(title, year), "lbRating": rating, "liked": False, "poster": None
            }

    return {
        "username": "LiterallyZach",
        "profileUrl": "https://letterboxd.com/LiterallyZach/",
        "fetchedAt": datetime.date.today().isoformat(),
        "favorites": [],
        "films": list(films_by_uri.values()),
        "recentDiary": [],
    }


def same_score(a, b):
    """Compare two (rewatch, quality) pairs."""
    return all((x is None and y is None) or (x is not None and y is not None and abs(x - y) < 0.001) for x, y in zip(a, b))


def scores(m):
    return (m.get("rewatch"), m.get("quality"))


def set_scores(m, pair):
    m["rewatch"], m["quality"] = pair
    if None in pair:
        m["avg"] = m["tier"] = None
        m["status"] = "unrated-wb" if m["inWorkbook"] else "lb-only"
    else:
        m["avg"] = excel_round((pair[0] + pair[1]) / 2.0, 2)
        m["tier"] = excel_round(m["avg"], 0)
        m["status"] = "rated"


def workbook_baseline(r, row_num, display_title, rewatch, quality):
    """What the workbook holds for a film: used to spot changes and to export the sheet unchanged."""
    raw = r.get("A") or ""
    wb = {"row": row_num, "r": rewatch, "q": quality}
    if "A" in r.get("_numeric", ()):
        wb["title"] = int(float(raw))
    elif raw != display_title:
        wb["title"] = raw
    if r.get("I"):
        wb["released"] = (datetime.date(1899, 12, 30) + datetime.timedelta(days=int(float(r["I"])))).isoformat()
    if to_int(r.get("N")) is not None:
        wb["mine"] = to_int(r.get("N"))
    return wb


def sources_from_site(site):
    """Rebuild the Letterboxd, community and IMDb inputs from an existing data.json."""
    films, community, imdb = [], {}, {}
    by_slug = {}
    for m in site["movies"]:
        if not m.get("onLetterboxd") or not m.get("lbSlug"):
            continue
        slug = m["lbSlug"]
        by_slug[slug] = m
        films.append({"title": m["title"], "year": m["year"], "slug": slug, "lbRating": m.get("lbRating"),
                      "liked": m.get("lbLiked"), "poster": m.get("poster")})
        community[slug] = {k: m.get(k) for k in ("lbComm", "lbVotes", "imdbId", "runtime", "genres", "directors")}
        if m.get("imdbId") and m.get("imdbVotes") is not None:
            imdb[m["imdbId"]] = {"rating": m["imdb"], "votes": m["imdbVotes"]}
    meta = site["meta"]
    lb_data = {
        "username": meta.get("letterboxdUser"), "profileUrl": meta.get("letterboxdUrl"),
        "fetchedAt": meta.get("letterboxdFetchedAt"),
        "favorites": [{"slug": s} for s in meta.get("favorites", [])],
        "films": films,
        "recentDiary": [{"slug": s, "watchedDate": m["watchedDate"]} for s, m in by_slug.items() if m.get("watchedDate")],
    }
    return lb_data, community, imdb


def merge_letterboxd_csv(old, new):
    """Add an export's new films and star ratings while keeping known slugs, posters and likes."""
    by_key = {(canon(f["title"]), f.get("year")): f for f in old["films"]}
    slugs = {f["slug"] for f in old["films"]}
    for f in new["films"]:
        known = by_key.get((canon(f["title"]), f.get("year")))
        if known:
            if f.get("lbRating") is not None:
                known["lbRating"] = f["lbRating"]
        elif f["slug"] not in slugs:
            old["films"].append(f)
            slugs.add(f["slug"])
    old["fetchedAt"] = new["fetchedAt"]
    return old


def merge_site_ratings(movies, site, prefer):
    """Three-way merge of ratings. Returns (report lines, unresolved conflicts)."""
    by_id = {m["id"]: m for m in movies}
    by_key = {(canon(m["title"]), m["year"]): m for m in movies}
    report, conflicts = [], []
    show = lambda p: "unrated" if None in p else f"R {p[0]:g} / Q {p[1]:g}"

    for old in site["movies"]:
        m = by_id.get(old["id"]) or by_key.get((canon(old["title"]), old["year"]))
        name = f'{old["title"]} ({old["year"]})'
        ours = scores(old)
        if m is None:
            # Added on the website, or removed from the workbook and Letterboxd: never drop it silently
            keep = {k: v for k, v in old.items() if k not in ("rank", "wb")}
            keep.update(series=[], inWorkbook=False)
            if None in ours:
                keep["status"] = "lb-only"
            movies.append(keep)
            report.append(f"  kept from website, not in workbook: {name}  {show(ours)}")
            continue
        if not m.get("watchedDate"):
            m["watchedDate"] = old.get("watchedDate")
        theirs = scores(m)
        if same_score(ours, theirs):
            continue
        if m["inWorkbook"]:
            # A film the workbook did not have before starts from "unrated"
            known = "wb" in old or not old.get("inWorkbook")
            base = (old["wb"]["r"], old["wb"]["q"]) if "wb" in old else (None, None)
            if known and same_score(ours, base):
                report.append(f"  workbook changed: {name}  {show(ours)} -> {show(theirs)}")
                continue
            if not (known and same_score(theirs, base)):
                if prefer == "workbook":
                    report.append(f"  disagreed, used workbook: {name}  {show(theirs)} (website had {show(ours)})")
                    continue
                if prefer != "site":
                    conflicts.append(f"  {name}: website {show(ours)}, workbook {show(theirs)}")
                    continue
                report.append(f"  disagreed, used website: {name}  {show(ours)} (workbook had {show(theirs)})")
                set_scores(m, ours)
                continue
        set_scores(m, ours)
        report.append(f"  kept from website: {name}  {show(ours)} (workbook: {show(theirs)})")
    return report, conflicts


def check_up_to_date(folder):
    """Ratings published from the website land on GitHub first, so an old copy here would lose them."""
    def git(*a):
        return subprocess.run(["git", "-C", str(folder), *a], capture_output=True, text=True, timeout=60)
    if git("fetch", "--quiet").returncode:
        sys.exit("Could not reach GitHub to check for newer ratings. Nothing was written. Use --offline to skip this check.")
    behind = git("rev-list", "--count", "HEAD..@{u}")
    if behind.returncode:
        sys.exit("Could not compare this copy with GitHub. Nothing was written. Use --offline to skip this check.")
    if behind.stdout.strip() != "0":
        sys.exit("GitHub has newer changes, which may include ratings from the website. Run 'git pull' first. Nothing was written.")


def build(xlsm_path, lb_data, community_map, imdb_map, out_path, site=None, prefer=None, dry_run=False):
    all_rows, top_rows = parse_xlsm(xlsm_path)

    lb_films = lb_data.get("films", [])
    fav_slugs = {f["slug"] for f in lb_data.get("favorites", [])}
    diary_by_slug = {}
    for d in lb_data.get("recentDiary", []):
        if d.get("slug") and d["slug"] not in diary_by_slug:
            diary_by_slug[d["slug"]] = d.get("watchedDate")

    lb_by_key = {}
    lb_by_title = {}
    for f in lb_films:
        c = canon(f["title"])
        lb_by_key[(c, f.get("year"))] = f
        lb_by_title.setdefault(c, []).append(f)

    def enrich_community(m):
        slug = m.get("lbSlug")
        comm = community_map.get(slug) if slug else None
        if not comm:
            return
        if comm.get("lbComm") is not None:
            m["lbComm"] = round(float(comm["lbComm"]), 2)
            m["lbComm10"] = round(float(comm["lbComm"]) * 2.0, 2)
        if comm.get("lbVotes") is not None:
            m["lbVotes"] = int(comm["lbVotes"])
        if comm.get("imdbId"):
            m["imdbId"] = comm["imdbId"]
            im_rec = imdb_map.get(comm["imdbId"])
            if im_rec:
                if m.get("imdb") is None:
                    m["imdb"] = im_rec["rating"]
                m["imdbVotes"] = im_rec["votes"]
        if not m.get("runtime") and comm.get("runtime"):
            m["runtime"] = int(comm["runtime"])
        if not m.get("genres") and comm.get("genres"):
            m["genres"] = clean_genres(comm["genres"])
        if not m.get("directors") and comm.get("directors"):
            m["directors"] = list(comm["directors"])

    movies = []
    matched_lb_slugs = set()

    for row_num, r in enumerate(all_rows[1:], start=2):
        raw_title = (r.get("A") or "").strip()
        if not raw_title:
            continue
        year = to_int(r.get("G"))
        display_title = re.sub(r"\s*\((19|20)\d{2}\)\s*$", "", raw_title).strip()
        rewatch = to_float(r.get("B"), 2)
        quality = to_float(r.get("C"), 2)
        if rewatch is not None and quality is not None:
            avg = excel_round((rewatch + quality) / 2.0, 2)
            tier = excel_round(avg, 0)
            status = "rated"
        else:
            avg = None
            tier = None
            status = "unrated-wb"

        c = canon(raw_title)
        lb = lb_by_key.get((c, year))
        if not lb and year:
            for dy in (-1, 1):
                if (c, year + dy) in lb_by_key:
                    lb = lb_by_key[(c, year + dy)]
                    break
        if not lb and len(lb_by_title.get(c, [])) == 1:
            lb = lb_by_title[c][0]

        if lb:
            matched_lb_slugs.add(lb["slug"])
            movie_id = lb["slug"]
            if raw_title == "Im Westen nichts Neues":
                display_title = lb["title"]
        else:
            movie_id = slugify(display_title, year)

        m = {
            "id": movie_id,
            "title": display_title,
            "year": year,
            "rewatch": rewatch,
            "quality": quality,
            "avg": avg,
            "tier": tier,
            "imdb": to_float(r.get("K"), 1),
            "imdbId": None,
            "imdbVotes": None,
            "lbComm": None,
            "lbComm10": None,
            "lbVotes": None,
            "runtime": to_int(r.get("F")),
            "genres": clean_genres((r.get("H") or "").split(",")),
            "directors": [d.strip() for d in (r.get("J") or "").split(",") if d.strip()],
            "lbSlug": lb["slug"] if lb else None,
            "lbRating": lb.get("lbRating") if lb else None,
            "lbLiked": bool(lb.get("liked")) if lb else False,
            "lbFav": bool(lb and lb["slug"] in fav_slugs),
            "poster": compact_poster(lb.get("poster")) if lb else None,
            "inWorkbook": True,
            "onLetterboxd": bool(lb),
            "watchedDate": diary_by_slug.get(lb["slug"]) if lb else None,
            "status": status,
            "series": [],
            "wb": workbook_baseline(r, row_num, display_title, rewatch, quality),
        }
        enrich_community(m)
        movies.append(m)

    for f in lb_films:
        if f["slug"] in matched_lb_slugs:
            continue
        m = {
            "id": f["slug"],
            "title": f["title"],
            "year": f.get("year"),
            "rewatch": None,
            "quality": None,
            "avg": None,
            "tier": None,
            "imdb": None,
            "imdbId": None,
            "imdbVotes": None,
            "lbComm": None,
            "lbComm10": None,
            "lbVotes": None,
            "runtime": None,
            "genres": [],
            "directors": [],
            "lbSlug": f["slug"],
            "lbRating": f.get("lbRating"),
            "lbLiked": bool(f.get("liked")),
            "lbFav": f["slug"] in fav_slugs,
            "poster": compact_poster(f.get("poster")),
            "inWorkbook": False,
            "onLetterboxd": True,
            "watchedDate": diary_by_slug.get(f["slug"]),
            "status": "lb-only",
            "series": [],
        }
        enrich_community(m)
        movies.append(m)

    if site:
        report, conflicts = merge_site_ratings(movies, site, prefer)
        print("Ratings merge:" if report or conflicts else "Ratings merge: website and workbook already agree.")
        print("\n".join(report))
        if conflicts:
            print(f"\n{len(conflicts)} film(s) were rated differently on the website and in the workbook:")
            print("\n".join(conflicts))
            sys.exit("\nNothing was written. Fix those in the workbook, or rerun with --prefer site or --prefer workbook.")

    # Ranks
    rated_sorted = sorted(
        [m for m in movies if m["avg"] is not None],
        key=lambda m: (-m["avg"], -(m["quality"] or 0), -(m["rewatch"] or 0), m["title"].lower()),
    )
    prev_avg = None
    rank = 0
    for idx, m in enumerate(rated_sorted, start=1):
        if m["avg"] != prev_avg:
            rank = idx
            prev_avg = m["avg"]
        m["rank"] = rank
    for m in movies:
        if "rank" not in m:
            m["rank"] = None

    movies.sort(key=lambda m: (
        0 if m["avg"] is not None else 1,
        m["rank"] if m["rank"] is not None else 999999,
        -(m["year"] or 0),
        m["title"].lower(),
    ))

    by_id = {m["id"]: m for m in movies}

    # Build chronological series list
    series_list = []
    for sid, sname, slugs in CURATED_SERIES:
        present = [s for s in slugs if s in by_id]
        if len(present) < 2:
            continue
        for s in present:
            if sid not in by_id[s]["series"]:
                by_id[s]["series"].append(sid)
        series_list.append({
            "id": sid,
            "name": sname,
            "movieIds": present,
        })

    # Top 100 matching
    movie_by_key = {}
    movie_by_title = {}
    for m in movies:
        c = canon(m["title"])
        movie_by_key[(c, m["year"])] = m
        movie_by_title.setdefault(c, []).append(m)

    top100 = []
    for r in top_rows[2:]:
        raw = (r.get("A") or "").strip()
        if not raw:
            continue
        title = TOP100_SPELLING_FIXES.get(raw, raw)
        yr = to_int(r.get("B"))
        c = canon(title)
        match = movie_by_key.get((c, yr))
        if not match and yr:
            for dy in (-1, 1):
                if (c, yr + dy) in movie_by_key:
                    match = movie_by_key[(c, yr + dy)]
                    break
        if not match and len(movie_by_title.get(c, [])) == 1:
            match = movie_by_title[c][0]

        top100.append({
            "title": title,
            "year": yr,
            "afi1998": to_int(r.get("I")),
            "afi2007": to_int(r.get("J")),
            "thr2014": to_int(r.get("K")),
            "imdbRank": to_int(r.get("L")),
            "highestRank": to_int(r.get("M")),
            "movieId": match["id"] if match else None,
        })

    rated_movies = [m for m in movies if m["status"] == "rated"]
    unrated_wb = [m for m in movies if m["status"] == "unrated-wb"]
    lb_only = [m for m in movies if m["status"] == "lb-only"]
    wb_only = [m for m in movies if m["inWorkbook"] and not m["onLetterboxd"]]
    top100_seen = sum(1 for t in top100 if t["movieId"] is not None)
    top100_rated = sum(1 for t in top100 if t["movieId"] is not None and by_id[t["movieId"]]["avg"] is not None)

    payload = {
        "meta": {
            "generatedAt": datetime.date.today().isoformat(),
            "letterboxdUser": lb_data.get("username", "LiterallyZach"),
            "letterboxdUrl": lb_data.get("profileUrl", "https://letterboxd.com/LiterallyZach/"),
            "letterboxdFetchedAt": lb_data.get("fetchedAt"),
            "posterBase": "https://a.ltrbxd.com/resized/",
            "favorites": [f["slug"] for f in lb_data.get("favorites", [])],
            "githubRepo": "zachzc3/zach-personal",
            "githubPath": "movies/data.json",
            "counts": {
                "total": len(movies),
                "rated": len(rated_movies),
                "missingTotal": len(unrated_wb) + len(lb_only),
                "missingNotInWorkbook": len(lb_only),
                "missingUnratedInWorkbook": len(unrated_wb),
                "workbookNotOnLetterboxd": len(wb_only),
                "letterboxdWatched": len(lb_films),
                "withLbCommunity": sum(1 for m in movies if m["lbComm"] is not None),
                "withImdb": sum(1 for m in movies if m["imdb"] is not None),
                "seriesCount": len(series_list),
                "top100Total": len(top100),
                "top100Seen": top100_seen,
                "top100Rated": top100_rated,
            },
        },
        "movies": movies,
        "series": series_list,
        "top100": top100,
    }

    if dry_run:
        print("Dry run: nothing was written.")
        return payload

    out_path = pathlib.Path(out_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    print(f"Wrote {out_path} ({out_path.stat().st_size:,} bytes)")
    print("Counts:", json.dumps(payload["meta"]["counts"], indent=2))
    print("Top 8 Series:", [(s["name"], len(s["movieIds"])) for s in series_list[:8]])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--workbook", required=True, help="Path to Movie_Ratings.xlsm")
    ap.add_argument("--letterboxd", help="Path to Letterboxd JSON snapshot")
    ap.add_argument("--letterboxd-csv", help="Path to unzipped Letterboxd export folder")
    ap.add_argument("--community", help="Path to Letterboxd community ratings cache JSON")
    ap.add_argument("--imdb-ratings", help="Path to IMDb ratings subset JSON")
    ap.add_argument("--out", default=str(pathlib.Path(__file__).resolve().parent.parent / "data.json"))
    ap.add_argument("--prefer", choices=["site", "workbook"], help="Which rating wins when both sides changed the same film")
    ap.add_argument("--dry-run", action="store_true", help="Show what would change without writing data.json")
    ap.add_argument("--offline", action="store_true", help="Skip checking GitHub for newer website ratings")
    args = ap.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")

    out = pathlib.Path(args.out)
    site, site_lb, site_community, site_imdb = None, None, {}, {}
    if out.exists():
        if not args.offline:
            check_up_to_date(out.resolve().parent)
        site = json.loads(out.read_text(encoding="utf-8"))
        site_lb, site_community, site_imdb = sources_from_site(site)

    if args.letterboxd:
        lb_data = json.loads(pathlib.Path(args.letterboxd).read_text(encoding="utf-8"))
    elif args.letterboxd_csv:
        lb_data = load_letterboxd_csv_dir(args.letterboxd_csv)
        if site_lb:
            lb_data = merge_letterboxd_csv(site_lb, lb_data)
    elif site_lb:
        lb_data = site_lb
    else:
        lb_data = {"username": "LiterallyZach", "profileUrl": "https://letterboxd.com/LiterallyZach/", "favorites": [], "films": [], "recentDiary": []}

    community_map = json.loads(pathlib.Path(args.community).read_text(encoding="utf-8")) if args.community else {}
    imdb_map = json.loads(pathlib.Path(args.imdb_ratings).read_text(encoding="utf-8")) if args.imdb_ratings else {}

    community_map = {**site_community, **community_map}
    imdb_map = {**site_imdb, **imdb_map}

    build(args.workbook, lb_data, community_map, imdb_map, args.out, site, args.prefer, args.dry_run)


if __name__ == "__main__":
    main()
