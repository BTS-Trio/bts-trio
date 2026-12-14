"""Explicitly enabled, authenticated hosted summaries with process-local limits."""
import hashlib
import json
import os
import time
from collections import deque
from threading import Lock
from urllib.parse import urlsplit

from fastapi import HTTPException
from .research_api import local_request

_lock = Lock()
_requests = deque()
_cache = {}


def access_reason(request):
    if os.environ.get('BTS_TRIO_PUBLIC_READ') == '1' and not getattr(request.state, 'preview_authenticated', False):
        return 'authentication_required' 
    if request.client and request.client.host in {'127.0.0.1', '::1', 'testclient'}:
        try:
            local_request(request)
            return None
        except HTTPException:
            return 'same_origin_required'
    if os.environ.get('BTS_TRIO_ENABLE_HOSTED_AI') != '1':
        return 'local_only'
    if not getattr(request.state, 'preview_authenticated', False):
        return 'authentication_required'
    # Browser JSON POSTs send Origin. Never trust a spoofable client-IP header.
    if request.method == 'POST':
        try:
            origin = urlsplit(request.headers.get('origin', ''))
        except ValueError:
            return 'same_origin_required'
        if origin.scheme != 'https' or origin.netloc != request.url.netloc:
            return 'same_origin_required'
    return None


def require_access(request):
    reason = access_reason(request)
    if reason:
        raise HTTPException(403, detail=reason)


def cache_key(question, fingerprint, evidence):
    value = [question, fingerprint, os.environ.get('OPENAI_MODEL', ''), evidence]
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


def cached(key):
    with _lock:
        value = _cache.get(key)
        if value and time.monotonic() - value[0] < 600:
            return dict(value[1])
    return None


def remember(key, value):
    with _lock:
        if len(_cache) >= 50:
            _cache.pop(next(iter(_cache)))
        _cache[key] = (time.monotonic(), dict(value))


def reserve_hosted_request(request):
    if request.client and request.client.host in {'127.0.0.1', '::1', 'testclient'}:
        return
    now = time.monotonic()
    with _lock:
        while _requests and now - _requests[0] >= 3600:
            _requests.popleft()
        if len(_requests) >= 30 or sum(now - stamp < 60 for stamp in _requests) >= 6:
            raise HTTPException(429, detail='ai_request_limit', headers={'Retry-After': '60'})
        _requests.append(now)
