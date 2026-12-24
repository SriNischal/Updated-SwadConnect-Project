"""Deterministic, local, illustrative dish-image selection.

The merchant's stored img remains untouched. All default images are computed
from the current menu name, dietary flag and (only for generic names) section.
No remote image searches, API keys, new DB rows or per-request image generation.
"""
import re
import unicodedata
from pathlib import Path
from functools import lru_cache

FOOD_PREFIX = "/api/v1/food/"
# Works in the source tree and the existing Docker Compose /app/food mount.
FOOD_DIR = Path(__file__).resolve().parents[3] / "apps" / "customer" / "public" / "food"
if not FOOD_DIR.is_dir():
    FOOD_DIR = Path("/app/food")

# The generated serving cloche has no visible food. Never substitute a different
# dish when a reliable match is unavailable.
PLACEHOLDER = "dish-photo-placeholder"
LIBRARY_PATTERN = re.compile(r"^/(?:api/v1/)?food/([a-z0-9-]+)\.webp$")

ALIASES = {
    "biriyani": "biryani", "biriani": "biryani", "briyani": "biryani", "biryanis": "biryani",
    "dosai": "dosa", "dosas": "dosa", "uthappam": "uttapam", "uthapam": "uttapam",
    "utthapam": "uttapam", "idly": "idli", "idlis": "idli", "vadai": "vada", "vadas": "vada",
    "puri": "poori", "pooris": "poori", "puries": "poori", "chapati": "roti",
    "chapathi": "roti", "chapatti": "roti", "rotis": "roti", "parotta": "paratha",
    "parantha": "paratha", "parathas": "paratha", "momo": "momos", "dumplings": "momos",
    "noodle": "noodles", "manchuria": "manchurian", "pakoda": "pakora", "pakodi": "pakora",
    "chicken65": "chicken 65", "gobi65": "gobi 65", "friedrice": "fried rice",
    "kodi": "chicken", "murgh": "chicken", "murg": "chicken", "chkn": "chicken",
    "lamb": "mutton", "goat": "mutton", "eggs": "egg", "anda": "egg",
    "chepa": "fish", "prawns": "prawn", "shrimp": "prawn", "royyala": "prawn",
    "vegetables": "veg", "vegetable": "veg", "vegetarian": "veg", "vegan":"veg", "pilaf":"pulao", "pulav":"pulao",
    "potatoes": "potato", "samosas": "samosa", "tikkas": "tikka", "fries": "fries",
    "lassi": "lassi", "thalis": "thali", "pappu": "dal", "dhal": "dal",
    "perugu": "curd",
}


def normal(value):
    # Treat punctuation/spaces as word boundaries; match words, not substrings.
    words = re.findall(r"[^\W_]+", unicodedata.normalize("NFKC", str(value or "")).casefold(), re.UNICODE)
    return " ".join(ALIASES.get(w, w) for w in words)


@lru_cache(maxsize=256)
def available_asset(name):
    # A typo/missing optional asset must never emit a known broken URL.
    return bool(name and (FOOD_DIR / f"{name}.webp").is_file())


def matched_asset(name, section="", vegetarian=False):
    n = normal(name)
    sec = normal(section)
    if not n:
        return PLACEHOLDER
    words = set(n.split())
    meats = words.intersection({"chicken", "mutton", "egg", "fish", "prawn", "beef", "pork", "duck", "crab", "liver", "keema", "seafood"})
    # A veg menu must not receive a meat image, and mixed/unknown meat types
    # are safer with the neutral placeholder than an image of the wrong protein.
    nonveg_label=" non veg " in f" {n} " or "nonveg" in words
    explicit_veg="veg" in words and not nonveg_label
    if ((vegetarian or explicit_veg) and meats) or (vegetarian and nonveg_label) or len(meats) > 1 or meats.intersection({"beef", "pork", "duck", "crab", "liver", "keema", "seafood"}):
        return PLACEHOLDER
    meat = next(iter(meats), "")
    tagged_veg = not nonveg_label and (vegetarian or explicit_veg or bool(words.intersection({"paneer", "mushroom", "gobi", "aloo", "potato", "soya", "tofu"})))

    def has(*phrases):
        return any(f" {phrase} " in f" {n} " for phrase in phrases)

    # Use a specific section for generic menu names, never for an unrelated
    # named dish. Qualifying protein in a generic name still wins.
    generic = words.issubset({"special", "house", "chef", "s", "signature", "regular", "full", "half", "family", "pack", "combo", "deluxe", "classic", "large", "small", "medium", "chicken", "mutton", "egg", "fish", "prawn", "veg", "paneer", "mushroom"})
    if generic and sec in {"biryani", "dosa", "fried rice", "noodles", "pizza", "burger", "momos", "thali"}:
        n += " " + sec

    if has("biryani"):
        if meat:
            return {"chicken":"biryani","mutton":"mutton-biryani","egg":"egg-biryani","fish":"fish-biryani","prawn":"prawn-biryani"}[meat]
        if has("paneer"): return "paneer-biryani"
        if has("mushroom"): return "mushroom-biryani"
        return "veg-biryani" if tagged_veg else "biryani"
    if has("pulao"):
        if meat:return "chicken-pulao" if meat=="chicken" else PLACEHOLDER
        return "veg-pulao" if tagged_veg else PLACEHOLDER
    if has("fried rice"):
        if meat: return {"chicken":"chicken-fried-rice","egg":"egg-fried-rice"}.get(meat,PLACEHOLDER)
        return "veg-fried-rice" if tagged_veg else PLACEHOLDER
    if has("noodles", "chow mein", "chowmein"):
        if meat: return {"chicken":"chicken-noodles","egg":"egg-noodles"}.get(meat,PLACEHOLDER)
        return "veg-noodles" if tagged_veg else PLACEHOLDER
    if has("pizza"):
        if meat: return "chicken-pizza" if meat == "chicken" else PLACEHOLDER
        return "veg-pizza" if tagged_veg else PLACEHOLDER
    if has("burger"):
        if meat: return "chicken-burger" if meat == "chicken" else PLACEHOLDER
        return "veg-burger" if tagged_veg else PLACEHOLDER
    if has("momos"):
        if meat: return "chicken-momos" if meat == "chicken" else PLACEHOLDER
        return "veg-momos" if tagged_veg else "momos"
    if has("sandwich"):
        if meat: return "chicken-sandwich" if meat == "chicken" else PLACEHOLDER
        return "veg-sandwich" if tagged_veg or has("cheese") else PLACEHOLDER
    if has("spring roll", "spring rolls"):
        return "veg-spring-roll" if not meat else PLACEHOLDER
    if has("manchurian"):
        if meat: return PLACEHOLDER
        return "gobi-manchurian" if has("gobi", "cauliflower") else "veg-manchurian" if tagged_veg else PLACEHOLDER
    if has("bowl", "protein bowl"):
        if meat: return "chicken-bowl" if meat == "chicken" else PLACEHOLDER
        if has("paneer", "soya"): return "paneer-bowl"
        if has("rajma"): return "rajma-rice"
    if has("butter chicken", "chicken makhani") and meat == "chicken": return "butter-chicken"
    if has("chicken 65") and meat == "chicken": return "chicken-65"
    if has("lollipop", "lollipops") and meat == "chicken": return "chicken-lollipop"
    if has("tikka") and not has("masala", "gravy", "curry", "roll"):
        if meat: return "chicken-tikka" if meat == "chicken" else PLACEHOLDER
        if has("paneer"): return "paneer-tikka"
    if has("curry", "gravy", "pulusu", "masala", "korma", "kurma"):
        if meat: return {"chicken":"chicken-curry","mutton":"mutton-curry","egg":"egg-curry","fish":"fish-curry","prawn":"prawn-curry"}[meat]
        if has("paneer") and has("butter", "makhani"): return "paneer-butter-masala"
    # Unqualified vegetarian dishes can be recognised by their distinctive name,
    # but never map a named meat variant to a plain vegetarian photo.
    if meat:
        return PLACEHOLDER
    if has("mini tiffin", "mini breakfast"): return "mini-tiffin"
    if has("idli") and has("vada"): return "idli-vada"
    if has("pesarattu"): return "pesarattu"
    if has("dosa"): return "dosa"
    if has("uttapam"): return "uttapam"
    if has("idli"): return "idli"
    if has("vada"): return "medu-vada"
    if has("upma"): return "upma"
    if has("pongal"): return "pongal"
    if has("poori"): return "poori-masala"
    if has("lemon rice"): return "lemon-rice"
    if has("curd rice", "daddojanam"): return "curd-rice"
    if has("chole bhature", "chana bhatura", "chole bhatura", "chana bhature"): return "chole-bhature"
    if has("rajma rice", "rajma chawal"): return "rajma-rice"
    if has("paneer butter masala", "paneer makhani", "butter paneer"): return "paneer-butter-masala"
    if has("paneer 65"): return "paneer-65"
    if has("palak paneer", "paneer palak"): return "palak-paneer"
    if has("kadai paneer", "kadhai paneer", "karahi paneer"): return "kadai-paneer"
    if has("dal makhani"): return "dal-makhani"
    if has("dal") and not has("makhani", "palak"): return "dal-tadka"
    if has("chana masala", "chole masala"): return "chana-masala"
    if has("mixed veg curry", "mix veg curry", "veg curry"): return "veg-curry"
    if has("pulihora", "tamarind rice"): return "pulihora"
    if has("jeera rice", "cumin rice"): return "jeera-rice"
    if has("plain rice", "steamed rice", "white rice", "basmati rice") or n=="rice": return "plain-rice"
    if has("sambar") and not has("rice"): return "sambar"
    if has("rasam") and not has("rice"): return "rasam"
    if has("thali", "veg meals", "andhra meals", "south indian meals", "north indian meals"):
        return "thali" if tagged_veg else PLACEHOLDER
    if has("naan"): return "naan"
    if has("roti", "phulka"): return "roti"
    if has("aloo paratha", "potato paratha"): return "aloo-paratha"
    if has("samosa"): return "samosa"
    if has("pakora", "bhaji", "bajji"): return "pakora"
    if has("gulab jamun"): return "gulab-jamun"
    if has("jalebi", "jilebi"): return "jalebi"
    if has("double ka meetha", "double ka mita"): return "double-ka-meetha"
    if has("chocolate cake", "chocolate pastry"): return "chocolate-cake"
    if has("ice cream", "icecream", "gelato") and not has("chocolate", "strawberry", "mango"): return "ice-cream"
    if has("chai", "tea") and not has("green", "black", "lemon", "iced"): return "chai"
    if has("coffee"): return "coffee"
    if has("lassi") and not has("mango", "strawberry", "rose"): return "lassi"
    if has("orange juice", "fresh orange juice"): return "fruit-juice"
    if has("salad"): return "veg-salad"
    if has("soup") and not has("tomato", "corn", "mushroom", "cream"): return "veg-soup"
    if has("fries", "french fries"): return "fries"
    return PLACEHOLDER


def photo_source(value):
    if not value:
        return None
    if LIBRARY_PATTERN.fullmatch(value):
        return "placeholder" if value.endswith(f"/{PLACEHOLDER}.webp") else "illustrative"
    return "restaurant"


def dish_photo(data):
    """One authoritative presentation value for both roles; explicit image wins."""
    stored = data.get("img") or ""
    if stored:
        match = LIBRARY_PATTERN.fullmatch(stored)
        return {"img": FOOD_PREFIX + match.group(1) + ".webp" if match else stored,
                "imageSource": photo_source(stored)}
    name = matched_asset(data.get("n"), data.get("sec"), data.get("veg", False))
    if not available_asset(name):
        name = PLACEHOLDER
    # Tests and startup package checks ensure the neutral photo is always shipped.
    return {"img": FOOD_PREFIX + name + ".webp", "imageSource": "placeholder" if name == PLACEHOLDER else "illustrative"}
