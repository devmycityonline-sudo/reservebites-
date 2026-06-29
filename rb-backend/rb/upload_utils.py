import os

from django.utils.text import slugify

ALLOWED_DOC_EXTENSIONS = {'.pdf', '.jpg', '.jpeg', '.png', '.webp'}


def extension_from_content_type(content_type: str) -> str:
    ct = (content_type or '').lower()
    if 'pdf' in ct:
        return '.pdf'
    if 'png' in ct:
        return '.png'
    if 'jpeg' in ct or 'jpg' in ct:
        return '.jpg'
    if 'webp' in ct:
        return '.webp'
    return '.jpg'


def normalize_document_upload(upload, default_stem: str):
    if not upload:
        return upload

    # Step 1: try to detect from magic bytes (most reliable)
    ext_from_bytes = None
    try:
        upload.seek(0)
        header = upload.read(16)
        upload.seek(0)
        if header.startswith(b'\x89PNG'):
            ext_from_bytes = '.png'
        elif header[:3] == b'\xff\xd8\xff':
            ext_from_bytes = '.jpg'
        elif header[:4] == b'RIFF' and header[8:12] == b'WEBP':
            ext_from_bytes = '.webp'
        elif header[:4] == b'%PDF':
            ext_from_bytes = '.pdf'
        elif header[:6] in (b'GIF87a', b'GIF89a'):
            ext_from_bytes = '.gif'
    except Exception:
        pass

    # Step 2: fall back to file extension if magic bytes inconclusive
    original_ext = os.path.splitext(upload.name)[1].lower()

    # Step 3: fall back to content-type
    ct_ext = extension_from_content_type(getattr(upload, 'content_type', ''))

    # Pick best extension: magic bytes > original ext (if valid) > content-type
    if ext_from_bytes:
        ext = ext_from_bytes
    elif original_ext in ALLOWED_DOC_EXTENSIONS:
        ext = original_ext
    else:
        ext = ct_ext

    stem = slugify(os.path.splitext(upload.name)[0]) or default_stem
    upload.name = f'{stem}{ext}'
    return upload


def _header_is_image(header: bytes) -> bool:
    if header.startswith(b'\x89PNG'):
        return True
    if header[:3] == b'\xff\xd8\xff':
        return True
    if header[:4] == b'RIFF' and len(header) >= 12 and header[8:12] == b'WEBP':
        return True
    if header[:6] in (b'GIF87a', b'GIF89a'):
        return True
    return False


def document_file_is_image(file_field) -> bool:
    name = (getattr(file_field, 'name', None) or '').lower()
    if name.endswith(('.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp')):
        return True
    try:
        file_field.open('rb')
        header = file_field.read(16)
        file_field.seek(0)
        return _header_is_image(header)
    except Exception:
        return False
