"""Provider adapters. Explicit configuration only; never fabricate provider successes."""
import base64, hmac, hashlib, json, os, re
from urllib.request import Request, urlopen
from urllib.parse import urlencode, quote
from urllib.error import HTTPError, URLError
from fastapi import HTTPException

def env(name): return os.environ.get(name,"").strip()
def razorpay_enabled(): return bool(env("RAZORPAY_KEY_ID") and env("RAZORPAY_KEY_SECRET"))
def otp_enabled(): return bool(env("TWILIO_ACCOUNT_SID") and env("TWILIO_AUTH_TOKEN") and env("TWILIO_VERIFY_SERVICE_SID"))
def maps_enabled(): return bool(env("GOOGLE_MAPS_SERVER_KEY"))
def push_enabled(): return bool(env("GOOGLE_APPLICATION_CREDENTIALS") and env("FIREBASE_PROJECT_ID"))

def basic(user,password):
    return {"Authorization":"Basic "+base64.b64encode((user+":"+password).encode()).decode()}

def http_json(url, method="GET", data=None, headers=None, form=False):
    h={"Accept":"application/json",**(headers or {})}; raw=None
    if data is not None:
        h["Content-Type"]="application/x-www-form-urlencoded" if form else "application/json"
        raw=urlencode(data).encode() if form else json.dumps(data,allow_nan=False).encode()
    try:
        with urlopen(Request(url,data=raw,headers=h,method=method),timeout=12) as response:
            return json.load(response)
    except (HTTPError,URLError,TimeoutError,ValueError,OSError):
        # Provider response bodies may contain phone numbers or payment details.
        raise HTTPException(502,"External service unavailable or rejected the request. Check configuration and provider dashboard.")

def razorpay(path, data=None):
    if not razorpay_enabled(): raise HTTPException(503,"Online payments are not configured")
    # Path segments come from provider IDs validated by the caller.
    return http_json("https://api.razorpay.com/v1"+path,"POST" if data is not None else "GET",data,basic(env("RAZORPAY_KEY_ID"),env("RAZORPAY_KEY_SECRET")))

def sign_valid(message,signature,secret):
    if not secret or not isinstance(signature,str) or not re.fullmatch(r"[0-9a-fA-F]{64}",signature):return False
    return hmac.compare_digest(hmac.new(secret.encode(), message, hashlib.sha256).hexdigest(),signature.lower())

def verify_api(action,data):
    if not otp_enabled():raise HTTPException(503,"SMS verification is not configured")
    sid=env("TWILIO_VERIFY_SERVICE_SID")
    if not re.fullmatch(r"VA[a-fA-F0-9]{32}",sid):raise HTTPException(503,"Verification service configuration is invalid")
    return http_json("https://verify.twilio.com/v2/Services/"+sid+"/"+action,"POST",data,basic(env("TWILIO_ACCOUNT_SID"),env("TWILIO_AUTH_TOKEN")),form=True)

def route(origin,dest):
    if not maps_enabled():raise HTTPException(503,"Google Routes API is not configured")
    def waypoint(p):return {"location":{"latLng":{"latitude":p["lat"],"longitude":p["lng"]}}}
    result=http_json("https://routes.googleapis.com/directions/v2:computeRoutes","POST",{
        "origin":waypoint(origin),"destination":waypoint(dest),"travelMode":"DRIVE","routingPreference":"TRAFFIC_AWARE",
    },{"X-Goog-Api-Key":env("GOOGLE_MAPS_SERVER_KEY"),"X-Goog-FieldMask":"routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline"})
    if not result.get("routes"):raise HTTPException(404,"No route available")
    r=result["routes"][0]
    return {"distanceMeters":r.get("distanceMeters"),"duration":r.get("duration"),"polyline":r.get("polyline",{}).get("encodedPolyline")}
