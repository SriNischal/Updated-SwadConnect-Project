"""Optional services are explicit; the existing PostgreSQL-only deployment still works."""
import os

def enabled(name):
    return os.getenv(name,"").lower().strip() in ("true","1","yes","on")

def postgis_enabled():
    return enabled("SWAD_POSTGIS_ENABLED")
