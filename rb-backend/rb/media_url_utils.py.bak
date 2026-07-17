from urllib.parse import urlparse

from django.conf import settings

API_PORT = 8000


def normalize_media_storage_path(storage_path: str) -> str:
    """Return a /media/... path suitable for DB storage."""
    path = (storage_path or '').strip()
    if not path:
        return ''
    if path.startswith(('http://', 'https://')):
        parsed = urlparse(path)
        path = parsed.path or ''
        if not path:
            return ''
    if path.startswith(settings.MEDIA_URL):
        return path if path.startswith('/') else f'/{path}'
    clean = path.lstrip('/')
    if clean.startswith('media/'):
        return f'/{clean}'
    return f'{settings.MEDIA_URL.rstrip("/")}/{clean}'


def build_media_absolute_url(request, storage_path: str) -> str:
    """Return a media URL reachable from the browser that issued the request."""
    media_path = normalize_media_storage_path(storage_path)
    if not media_path:
        return ''
    if not media_path.startswith('/'):
        media_path = f'/{media_path}'

    if request is None:
        return media_path

    for header in (request.META.get('HTTP_ORIGIN'), request.META.get('HTTP_REFERER')):
        origin = (header or '').strip()
        if not origin:
            continue
        parsed = urlparse(origin)
        host = parsed.hostname
        if host and host not in ('localhost', '127.0.0.1'):
            scheme = parsed.scheme or 'http'
            return f'{scheme}://{host}:{API_PORT}{media_path}'

    # For local/dev hosts, keep response URLs as relative /media/... paths.
    # This avoids leaking 127.0.0.1:8000 in API payloads.
    try:
        parsed_current = urlparse(request.build_absolute_uri('/'))
        if parsed_current.hostname in ('localhost', '127.0.0.1'):
            return media_path
    except Exception:
        pass

    return request.build_absolute_uri(media_path)


def build_media_absolute_url_from_field(request, file_field):
    if not file_field:
        return None
    try:
        return build_media_absolute_url(request, file_field.url) or None
    except (ValueError, AttributeError):
        return None


def save_media_storage_path(storage_path: str) -> str:
    """Normalize a freshly saved storage path before persisting to the database."""
    return normalize_media_storage_path(storage_path)
