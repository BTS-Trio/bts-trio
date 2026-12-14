"""Explicit separation of public reading and team review operations."""
import os
from pathlib import PurePosixPath
from urllib.parse import urlsplit
from fastapi import HTTPException

PUBLIC_APIS = {
    '/api/health', '/api/news', '/api/videos', '/api/music', '/api/team-data',
    '/api/search/catalog', '/api/search/status', '/api/collected-search/config',
    '/api/articles', '/api/research-published', '/api/search/catalog/status',
    '/api/evidence', '/api/members', '/api/radar', '/api/activities',
}


def public_request(request):
    if os.environ.get('BTS_TRIO_PUBLIC_READ') != '1':
        return False
    path = request.url.path
    if request.method == 'POST':
        # Paid generation still has its own authenticated access check.
        return path in {'/api/search', '/api/collected-search'}
    if request.method not in {'GET', 'HEAD'}:
        return False
    if path.startswith('/api/'):
        return path in PUBLIC_APIS or path.startswith(('/api/search/evidence/', '/api/evidence/'))
    if path in {'/', '/index.html', '/approved-research'}:
        return True
    return PurePosixPath(path).suffix.lower() in {
        '.js', '.css', '.png', '.jpg', '.jpeg', '.svg', '.webp', '.ico',
        '.woff', '.woff2', '.mp4', '.webm', '.json', '.txt',
    }


def review_request(request, local_check):
    if os.environ.get('BTS_TRIO_ENABLE_HOSTED_RESEARCH') != '1':
        return local_check(request)
    if not getattr(request.state, 'preview_authenticated', False):
        raise HTTPException(401, detail='team_login_required',
                            headers={'WWW-Authenticate': 'Basic realm="BTS TRIO Preview"'})
    if os.environ.get('BTS_TRIO_RESEARCH_BACKEND') != 'postgres':
        raise HTTPException(503, detail='shared_review_database_required')
    if request.method not in {'GET', 'HEAD'}:
        try:
            origin = urlsplit(request.headers.get('origin', ''))
        except ValueError:
            raise HTTPException(403, detail='same_origin_required') from None
        if origin.scheme != 'https' or origin.netloc != request.url.netloc:
            raise HTTPException(403, detail='same_origin_required')
    if request.headers.get('sec-fetch-site') in {'cross-site', 'same-site'}:
        raise HTTPException(403, detail='same_origin_required')
