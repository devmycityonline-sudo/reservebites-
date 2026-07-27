"""Customer profile photo upload validation and storage helpers."""

from __future__ import annotations

import io

from django.core.files.base import ContentFile
from django.core.files.uploadedfile import UploadedFile
from PIL import Image, UnidentifiedImageError
from rest_framework import serializers

CUSTOMER_PROFILE_PHOTO_MAX_BYTES = 5 * 1024 * 1024  # 5MB
ALLOWED_PROFILE_PHOTO_FORMATS = {
    'JPEG': '.jpg',
    'PNG': '.png',
    'WEBP': '.webp',
}


def validate_customer_profile_photo(upload: UploadedFile) -> ContentFile:
    """
    Validate size + real image content (Pillow), not client Content-Type/extension.
    Returns a ContentFile with a safe extension matching the detected format.
    """
    if upload is None:
        raise serializers.ValidationError('Profile photo is required.')

    size = getattr(upload, 'size', None)
    if size is not None and size > CUSTOMER_PROFILE_PHOTO_MAX_BYTES:
        raise serializers.ValidationError('Profile photo must be 5MB or smaller.')

    raw = upload.read()
    if hasattr(upload, 'seek'):
        upload.seek(0)

    if not raw:
        raise serializers.ValidationError('Profile photo file is empty.')
    if len(raw) > CUSTOMER_PROFILE_PHOTO_MAX_BYTES:
        raise serializers.ValidationError('Profile photo must be 5MB or smaller.')

    try:
        with Image.open(io.BytesIO(raw)) as image:
            image.verify()
        with Image.open(io.BytesIO(raw)) as image:
            fmt = (image.format or '').upper()
    except UnidentifiedImageError as exc:
        raise serializers.ValidationError(
            'File must be a valid image (JPEG, PNG, or WebP).'
        ) from exc
    except OSError as exc:
        raise serializers.ValidationError(
            'File must be a valid image (JPEG, PNG, or WebP).'
        ) from exc

    if fmt not in ALLOWED_PROFILE_PHOTO_FORMATS:
        raise serializers.ValidationError(
            'Only JPEG, PNG, and WebP images are allowed.'
        )

    ext = ALLOWED_PROFILE_PHOTO_FORMATS[fmt]
    return ContentFile(raw, name=f'profile{ext}')


def delete_profile_photo_file(profile) -> None:
    """Remove the stored file from disk if present."""
    photo = getattr(profile, 'profile_photo', None)
    if not photo:
        return
    try:
        photo.delete(save=False)
    except Exception:
        # Best-effort cleanup; DB field clearing still proceeds.
        pass
