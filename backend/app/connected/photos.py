"""Public menu/storefront images, never identity documents or private attachments.

A partner saves the image with an existing authenticated restaurant/dish command.
The photo and its reference commit in the same transaction. Public display URLs
are opaque, versioned and intentionally readable without a session (HTML img).
"""
import base64
import binascii
import hashlib
import io
import re
import uuid

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response
from PIL import Image, ImageOps, UnidentifiedImageError

from .db import now, one, transaction, load
from .validation import fail

PATH = "/api/v1/catalogue-images/"
REFERENCE = re.compile(r"/api/v1/catalogue-images/([a-f0-9]{32})")
MAX_BYTES = 1_500_000
MAX_PIXELS = 20_000_000
MAX_SIDE = 1200
router = APIRouter(tags=["Catalogue photos"])


def photo_id(value):
    match = REFERENCE.fullmatch(value or "")
    return match.group(1) if match else None


def jpeg_content(value):
    """Decode real raster pixels, limit dimensions, strip metadata, encode JPEG."""
    try:
        header, encoded = value.split(",", 1)
        kind = {"data:image/jpeg;base64": "JPEG", "data:image/png;base64": "PNG",
                "data:image/webp;base64": "WEBP"}[header]
        raw = base64.b64decode(encoded.replace("\r", "").replace("\n", ""), validate=True)
        if not raw or len(raw) > MAX_BYTES:
            fail("Photo is too large. Choose a smaller image.")
        with Image.open(io.BytesIO(raw)) as original:
            if original.format != kind or getattr(original, "is_animated", False):
                fail("Choose a static JPEG, PNG or WebP photo.")
            width, height = original.size
            if width <= 0 or height <= 0 or width * height > MAX_PIXELS:
                fail("Photo dimensions are too large.")
            image = ImageOps.exif_transpose(original)
            image.thumbnail((MAX_SIDE, MAX_SIDE), Image.Resampling.LANCZOS)
            # Flatten transparency on white; save only pixel data, not EXIF/GPS.
            rgba = image.convert("RGBA")
            rgb = Image.new("RGB", rgba.size, "white")
            rgb.paste(rgba, mask=rgba.getchannel("A"))
            out = io.BytesIO()
            rgb.save(out, format="JPEG", quality=85, optimize=True)
            result = out.getvalue()
            if len(result) > MAX_BYTES:
                fail("Photo is too large after processing.")
            return result
    except (ValueError, KeyError, binascii.Error, OSError, UnidentifiedImageError, Image.DecompressionBombError):
        fail("Invalid photo. Choose a valid JPEG, PNG or WebP image.")


def save_photo(db, restaurant_id, value):
    """Return a compact reference. Reject references to another restaurant."""
    ref = photo_id(value)
    if ref:
        if not one(db, "SELECT id FROM catalogue_photos WHERE id=? AND restaurant_id=?", (ref, restaurant_id)):
            fail("Photo not found for this restaurant", 404)
        return value
    if not value.startswith("data:"):
        return value  # Preserve valid external URLs, existing demo paths and empty values.
    content = jpeg_content(value)
    digest = hashlib.sha256(content).hexdigest()
    candidate = uuid.uuid4().hex
    saved = one(db, """INSERT INTO catalogue_photos(id,restaurant_id,digest,content,created_at)
        VALUES(?,?,?,?,?) ON CONFLICT(restaurant_id,digest) DO NOTHING RETURNING id""",
        (candidate, restaurant_id, digest, content, now()))
    if not saved:
        saved = one(db, "SELECT id FROM catalogue_photos WHERE restaurant_id=? AND digest=?",
                    (restaurant_id, digest))
    return PATH + saved["id"]


def remove_unused_photo(db, restaurant_id, previous):
    """After the new reference is written, remove an old photo only if no longer used."""
    ref = photo_id(previous)
    if not ref:
        return
    restaurant = one(db, "SELECT profile FROM restaurants WHERE id=?", (restaurant_id,))
    profile = load(restaurant["profile"])
    if previous in (profile.get("cover"), profile.get("logo")):
        return
    if one(db, """SELECT id FROM dishes WHERE restaurant_id=? AND deleted=0
            AND data::jsonb->>'img'=? LIMIT 1""", (restaurant_id, previous)):
        return
    db.execute("DELETE FROM catalogue_photos WHERE id=? AND restaurant_id=?", (ref, restaurant_id))


@router.get("/catalogue-images/{image_id}", response_class=Response)
def catalogue_image(image_id: str):
    if not re.fullmatch(r"[a-f0-9]{32}", image_id):
        raise HTTPException(404, "Photo not found")
    with transaction() as db:
        photo = one(db, "SELECT content FROM catalogue_photos WHERE id=?", (image_id,))
    if not photo:
        raise HTTPException(404, "Photo not found")
    return Response(content=bytes(photo["content"]), media_type="image/jpeg",
                    headers={"Cache-Control": "public, max-age=300", "X-Content-Type-Options": "nosniff"})
