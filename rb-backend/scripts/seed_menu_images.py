#!/usr/bin/env python
"""Download dish photos into MEDIA_ROOT and attach them to seeded menu items/categories."""

from __future__ import annotations

import os
import sys
import urllib.request

import django

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'rb_backend.settings')
django.setup()

from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.utils.text import slugify

from menu.models import MenuCategory, MenuItem
from rb.media_url_utils import save_media_storage_path
from rb.models import FoodCategory

SOURCE = 'https://images.unsplash.com/{photo}?auto=format&fit=crop&w=800&q=80'
FALLBACK_PHOTO = 'photo-1546069901-ba9599a7e63c'

ITEM_PHOTOS = {
    'Paneer Tikka': 'photo-1567188040759-fb8a883dc6d8',
    'Chicken Tikka': 'photo-1599487488170-d11ec9c172f0',
    'Veg Spring Roll': 'photo-1544025162-d76694265947',
    'Veg Dum Biryani': 'photo-1589302168068-964664d93dc0',
    'Hyderabadi Chicken Biryani': 'photo-1563379091339-03b21ab4a4f8',
    'Mutton Biryani': 'photo-1631452180519-c014fe946bc7',
    'Veg Hakka Noodles': 'photo-1585032226651-759b368d7246',
    'Chilli Paneer Dry': 'photo-1626777552726-4a6b54c97e46',
    'Veg Fried Rice': 'photo-1603133872878-684f208fb84b',
    'Masala Lemonade': 'photo-1513558161293-cdaf765ed2fd',
    'Mango Lassi': 'photo-1572490122747-3968b75cc699',
    'Gulab Jamun': 'photo-1666190028254-806cb270a016',
    'Chocolate Brownie': 'photo-1606313564200-e75d5e30476c',
    'Classic Veg Burger': 'photo-1568901346375-23c9450c58cd',
    'Crispy Chicken Burger': 'photo-1550547660-d9450f859349',
    'Cheese Burst Burger': 'photo-1572802419224-296b0aeee0d9',
    'Margherita Pizza': 'photo-1513104890138-7c749659a591',
    'Farmhouse Pizza': 'photo-1574071318508-1cdbab80d002',
    'French Fries': 'photo-1573080494122-16fd5b8285ba',
    'Peri Peri Fries': 'photo-1630384060421-cb20d0e3b55b',
    'Cold Coffee': 'photo-1511920170033-f8396924c348',
    'Cola': 'photo-1629203851122-3726ecdf080e',
    'Masala Dosa': 'photo-1668236543090-82eba5ee5976',
    'Idli Sambar': 'photo-1589301760014-d929f3979dbc',
    'Medu Vada': 'photo-1630383248296-b481cdb15be2',
    'Hara Bhara Kebab': 'photo-1606491956689-2ea866880c84',
    'Corn Tikki': 'photo-1601050690597-df0568f70950',
    'Hyderabadi Veg Biryani': 'photo-1599043513900-ed6fe01d3833',
    'Egg Biryani': 'photo-1642821373181-696a54913e93',
    'Rasmalai': 'photo-1551024506-0bccd828d307',
    'Filter Coffee': 'photo-1495474472287-4d61bc56df71',
    'Chaas': 'photo-1553787434-45e1d51589fd',
}

CATEGORY_PHOTOS = {
    'Starters': 'photo-1567188040759-fb8a883dc6d8',
    'Biryani': 'photo-1563379091339-03b21ab4a4f8',
    'Chinese': 'photo-1585032226651-759b368d7246',
    'Beverages': 'photo-1513558161293-cdaf765ed2fd',
    'desserts': 'photo-1606313564200-e75d5e30476c',
    'Burgers': 'photo-1568901346375-23c9450c58cd',
    'pizza': 'photo-1513104890138-7c749659a591',
    'South Indian': 'photo-1668236543090-82eba5ee5976',
}

SEEDED_BRANCH_IDS = (21, 22, 30)

_CACHE: dict[str, bytes] = {}


def fetch_photo(photo_id: str) -> bytes:
    if photo_id in _CACHE:
        return _CACHE[photo_id]
    url = SOURCE.format(photo=photo_id)
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 ReserveBitesSeed'})
    try:
        with urllib.request.urlopen(req, timeout=25) as response:
            data = response.read()
            content_type = (response.headers.get('Content-Type') or '').lower()
    except Exception:
        data = b''
        content_type = ''
    if len(data) < 2000 or ('jpeg' not in content_type and 'jpg' not in content_type):
        if photo_id != FALLBACK_PHOTO:
            return fetch_photo(FALLBACK_PHOTO)
        raise RuntimeError('Could not download a usable menu photo.')
    _CACHE[photo_id] = data
    return data


def save_media_jpeg(relative_path: str, data: bytes) -> str:
    if default_storage.exists(relative_path):
        default_storage.delete(relative_path)
    saved = default_storage.save(relative_path, ContentFile(data))
    return save_media_storage_path(saved)


def main() -> None:
    items = MenuItem.objects.filter(branch_id__in=SEEDED_BRANCH_IDS, is_active=True)
    updated_items = 0
    for item in items:
        photo_id = ITEM_PHOTOS.get(item.name, FALLBACK_PHOTO)
        data = fetch_photo(photo_id)
        slug = slugify(item.name) or f'item-{item.id}'
        media_url = save_media_jpeg(f'menu/branches/{item.branch_id}/items/{slug}.jpg', data)
        if item.image != media_url:
            item.image = media_url
            item.save(update_fields=['image', 'updated_at'])
        updated_items += 1
        print(f'item {item.id} {item.name} -> {media_url}')

    categories = MenuCategory.objects.filter(branch_id__in=SEEDED_BRANCH_IDS, is_active=True)
    updated_cats = 0
    for category in categories:
        photo_id = CATEGORY_PHOTOS.get(category.name, FALLBACK_PHOTO)
        data = fetch_photo(photo_id)
        slug = slugify(category.name) or f'category-{category.id}'
        media_url = save_media_jpeg(
            f'menu/branches/{category.branch_id}/categories/{slug}.jpg',
            data,
        )
        if category.image != media_url:
            category.image = media_url
            category.save(update_fields=['image', 'updated_at'])
        updated_cats += 1
        print(f'category {category.id} {category.name} -> {media_url}')

    for food_category in FoodCategory.objects.filter(name__in=CATEGORY_PHOTOS):
        photo_id = CATEGORY_PHOTOS[food_category.name]
        data = fetch_photo(photo_id)
        filename = f'{slugify(food_category.name) or food_category.id}.jpg'
        food_category.image.save(filename, ContentFile(data), save=True)
        print(f'food_category {food_category.name} -> {food_category.image.name}')

    print(f'Done. {updated_items} dishes, {updated_cats} menu categories.')


if __name__ == '__main__':
    main()
