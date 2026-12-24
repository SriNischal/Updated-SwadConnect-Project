import math
import re
from fastapi import HTTPException
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP


def fail(message, status=422):
    raise HTTPException(status, message)


def obj(value):
    if not isinstance(value,dict): fail("Expected an object")
    return value


def text(value, limit=200, required=False):
    if not isinstance(value,str) or len(value)>limit: fail(f"Enter text up to {limit} characters")
    value=value.strip()
    if required and not value: fail("Required text is missing")
    return value


def integer(value, low=0, high=1000000):
    if type(value) not in (int,float) or not math.isfinite(value) or value!=int(value) or not low<=value<=high:
        fail(f"Enter a whole number from {low} to {high}")
    return int(value)


def number(value, low=0, high=1000000):
    if type(value) not in (int,float) or not math.isfinite(value) or not low<=value<=high:
        fail(f"Enter a number from {low} to {high}")
    return float(value)


def money(value, high=1000000):
    # Exact paise, no client float accumulation.
    if type(value) not in (int,float) or not math.isfinite(value) or not 0<=value<=high:
        fail("Invalid amount")
    return int((Decimal(str(value))*100).quantize(Decimal("1"),rounding=ROUND_HALF_UP))


def rupees(paise):
    return round(paise/100,2)


def flag(value):
    if type(value) is not bool: fail("Expected true or false")
    return value


def array(value, max_count=100):
    if not isinstance(value,list) or len(value)>max_count: fail("Invalid list")
    return value


def choice(value, allowed):
    if value not in allowed: fail("Unsupported value")
    return value


def identifier(value):
    return integer(value,1,2**53-1)


def image(value):
    value=text(value, 2_000_000)
    if not value: return ""
    if re.match(r"^(https?://[^\s]+|/api/v1/catalogue-images/[a-f0-9]{32}|/(?:api/v1/)?food/[a-z0-9-]+\.webp|data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=\r\n]+)$",value): return value
    fail("Use a valid HTTP(S) image URL or PNG/JPEG/WebP image")


def coords(value):
    if value is None: return None
    v=obj(value)
    return {"lat":number(v.get("lat"),-90,90),"lng":number(v.get("lng"),-180,180)}


def option_rows(value):
    value=text(value,4000)
    out=[]
    for line in value.splitlines():
        if not line.strip(): continue
        try:
            label, raw=line.rsplit(",",1)
            parsed=money(float(raw.strip()),100000)
        except (ValueError,TypeError): fail("Each option must be Label, price")
        label=text(label,100,True)
        if any(x[0].casefold()==label.casefold() for x in out): fail("Option labels must be unique")
        out.append([label,rupees(parsed)])
    if len(out)>30: fail("At most 30 options")
    return out
