from django.utils.text import slugify


def restaurant_folder(instance):
    restaurant_id = instance.pk or 'new'
    slug = getattr(instance, 'slug', None) or slugify(getattr(instance, 'name', '')) or 'restaurant'
    return f'restaurants/{restaurant_id}_{slug}'


def restaurant_fssai_upload_to(instance, filename):
    return f'{restaurant_folder(instance)}/documents/fssai/{filename}'


def restaurant_pan_upload_to(instance, filename):
    return f'{restaurant_folder(instance)}/documents/pan/{filename}'


def restaurant_gst_upload_to(instance, filename):
    return f'{restaurant_folder(instance)}/documents/gst/{filename}'


def restaurant_cheque_upload_to(instance, filename):
    return f'{restaurant_folder(instance)}/documents/cheque/{filename}'


def restaurant_aadhar_upload_to(instance, filename):
    return f'{restaurant_folder(instance)}/documents/aadhar/{filename}'


def customer_profile_photo_upload_to(instance, filename):
    """Store under customers/profile/<user_id>/<safe_filename>."""
    import os
    import uuid

    user_id = getattr(instance, 'user_id', None) or 'unknown'
    base = os.path.basename(filename or 'photo')
    name, ext = os.path.splitext(base)
    safe = slugify(name) or 'photo'
    ext = (ext or '').lower()
    if ext not in {'.jpg', '.jpeg', '.png', '.webp'}:
        ext = '.jpg'
    unique = uuid.uuid4().hex[:8]
    return f'customers/profile/{user_id}/{safe}_{unique}{ext}'
