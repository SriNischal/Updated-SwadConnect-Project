"""Optional Redis cache for public discovery only, never authenticated/private state.

Short TTL and bounded values; errors bypass the cache. SQL remains authoritative at checkout.
No exact customer coordinates or raw search strings in key names.
"""
import hashlib
import json
import os
import time
import uuid
from functools import lru_cache
from threading import Lock
import redis
from redis.backoff import NoBackoff
from redis.retry import Retry
from .db import database_url

MAX_BYTES=512*1024
TTL=10
_failed_until=0.0
_failed_url=None
_lock=Lock()

@lru_cache(maxsize=4)
def client(url):
    return redis.Redis.from_url(url,socket_connect_timeout=.25,socket_timeout=.25,
                                retry=Retry(NoBackoff(),0),health_check_interval=30)

def configured():
    return bool(os.getenv("SWAD_REDIS_URL","").strip())

def _connection():
    if not configured():return None
    url=os.environ["SWAD_REDIS_URL"]
    if url==_failed_url and time.monotonic()<_failed_until:return None
    return client(url)

def _failure():
    global _failed_until,_failed_url
    with _lock:
        _failed_url=os.getenv("SWAD_REDIS_URL")
        _failed_until=time.monotonic()+10

def _namespace():
    namespace=os.getenv("SWAD_CACHE_NAMESPACE","swadconnect")
    return hashlib.sha256(json.dumps([namespace,database_url()]).encode()).hexdigest()

def epoch_key():
    return "swad:v2:catalogue-epoch:"+_namespace()

def generation():
    """Old generation keys expire naturally; never SCAN or FLUSH a shared Redis."""
    try:
        r=_connection()
        if r is not None:
            value=r.get(epoch_key())
            return value.decode("ascii") if value else "0"
    except (redis.RedisError,ValueError,TypeError,OSError):_failure()
    return "0"

def invalidate_catalogue():
    try:
        r=_connection()
        if r is not None:
            r.set(epoch_key(),uuid.uuid4().hex)
    except (redis.RedisError,ValueError,TypeError,OSError):_failure()

def key(category,params,epoch=None):
    # Versioned public keys. Rate limiting passes a fixed epoch.
    if epoch is None:epoch=generation()
    digest=hashlib.sha256(json.dumps([_namespace(),category,params,epoch],sort_keys=True).encode()).hexdigest()
    return "swad:v2:"+category+":"+digest

def get(category,params,epoch=None):
    try:
        r=_connection()
        if r is not None:
            value=r.get(key(category,params,epoch))
            if value and len(value)<=MAX_BYTES:return json.loads(value)
    except (redis.RedisError,ValueError,TypeError,OSError):_failure()
    return None

def put(category,params,value,epoch=None):
    try:
        r=_connection()
        if r is not None:
            data=json.dumps(value,separators=(",",":"),ensure_ascii=False,allow_nan=False).encode()
            if len(data)<=MAX_BYTES:r.set(key(category,params,epoch),data,ex=TTL)
    except (redis.RedisError,ValueError,TypeError,OSError):_failure()

def status():
    if not configured():return "disabled"
    try:
        r=_connection()
        return "ok" if r is not None and r.ping() else "unavailable"
    except (redis.RedisError,ValueError,OSError):
        _failure();return "unavailable"
