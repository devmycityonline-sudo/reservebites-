from urllib.parse import urlparse

from django.conf import settings

API_PORT = 8000


def _media_path(storage_path: str) -> str:
    path = (storage_path or '').strip()
    if not path:
        return settings.MEDIA_URL
    if path.startswith(settings.MEDIA_URL):
        return path if path.startswith('/') else f'/{path}'
    clean = path.lstrip('/')
    return f'{settings.MEDIA_URL.rstrip("/")}/{clean}'


def build_media_absolute_url(request, storage_path: str) -> str:
    """Return a media URL reachable from the browser that issued the upload request."""
    media_path = _media_path(storage_path)
    if not media_path.startswith('/'):
        media_path = f'/{media_path}'

    for header in (request.META.get('HTTP_ORIGIN'), request.META.get('HTTP_REFERER')):
        origin = (header or '').strip()
        if not origin:
            continue
        parsed = urlparse(origin)
        host = parsed.hostname
        if host and host not in ('localhost', '127.0.0.1'):
            scheme = parsed.scheme or 'http'
            return f'{scheme}://{host}:{API_PORT}{media_path}'

    return request.build_absolute_uri(media_path)
