#!/usr/bin/env python
"""Seed master food items for Superadmin catalog and automatic inline suggestions."""

from __future__ import annotations

import os
import sys

import django

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'rb_backend.settings')
django.setup()

from menu.models import MasterFoodItem, MenuItem
from rb.models import FoodCategory

SEED_ITEMS = [
    # Starters & Snacks
    {
        'name': 'Paneer Tikka',
        'food_type': MenuItem.FoodType.VEG,
        'image_url': 'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?auto=format&fit=crop&w=800&q=80',
        'photos': [
            'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?auto=format&fit=crop&w=800&q=80',
            'https://images.unsplash.com/photo-1626777552726-4a6b54c97e46?auto=format&fit=crop&w=800&q=80',
        ],
        'category_name': 'Starters',
        'tags': ['paneer', 'tikka', 'tandoori', 'starter', 'starter veg', 'snack'],
        'description': 'Tandoor roasted cottage cheese cubes marinated in yogurt and Indian spices.',
    },
    {
        'name': 'Chicken Tikka',
        'food_type': MenuItem.FoodType.NON_VEG,
        'image_url': 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?auto=format&fit=crop&w=800&q=80',
        'category_name': 'Starters',
        'tags': ['chicken', 'tikka', 'tandoori', 'starter', 'non veg'],
        'description': 'Boneless chicken cubes marinated with spiced curd and char-grilled.',
    },
    {
        'name': 'Veg Spring Roll',
        'food_type': MenuItem.FoodType.VEG,
        'image_url': 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=800&q=80',
        'category_name': 'Chinese',
        'tags': ['spring roll', 'chinese', 'snack', 'crispy'],
        'description': 'Golden crispy rolls stuffed with julienned vegetables and mild seasonings.',
    },
    {
        'name': 'Hara Bhara Kebab',
        'food_type': MenuItem.FoodType.VEG,
        'image_url': 'https://images.unsplash.com/photo-1606491956689-2ea866880c84?auto=format&fit=crop&w=800&q=80',
        'category_name': 'Starters',
        'tags': ['kebab', 'spinach', 'starter', 'healthy'],
        'description': 'Pan-fried patties made with spinach, green peas, potatoes, and spices.',
    },
    {
        'name': 'French Fries',
        'food_type': MenuItem.FoodType.VEG,
        'image_url': 'https://images.unsplash.com/photo-1573080494122-16fd5b8285ba?auto=format&fit=crop&w=800&q=80',
        'category_name': 'Fast Food',
        'tags': ['fries', 'potato', 'finger food', 'crispy'],
        'description': 'Crispy salted potato fries served piping hot.',
    },
    {
        'name': 'Peri Peri Fries',
        'food_type': MenuItem.FoodType.VEG,
        'image_url': 'https://images.unsplash.com/photo-1630384060421-cb20d0e3b55b?auto=format&fit=crop&w=800&q=80',
        'category_name': 'Fast Food',
        'tags': ['fries', 'peri peri', 'spicy', 'potato'],
        'description': 'Crispy fries tossed in zesty peri-peri seasoning.',
    },

    # Pizzas
    {
        'name': 'Margherita Pizza',
        'food_type': MenuItem.FoodType.VEG,
        'image_url': 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=800&q=80',
        'photos': [
            'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=800&q=80',
            'https://images.unsplash.com/photo-1604382355076-af4b0eb60143?auto=format&fit=crop&w=800&q=80',
            'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?auto=format&fit=crop&w=800&q=80',
        ],
        'category_name': 'pizza',
        'tags': ['pizza', 'margherita', 'cheese', 'italian', 'mozzarella', 'crust'],
        'description': 'Classic pizza topped with herb tomato sauce and melted mozzarella cheese.',
    },
    {
        'name': 'Farmhouse Pizza',
        'food_type': MenuItem.FoodType.VEG,
        'image_url': 'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?auto=format&fit=crop&w=800&q=80',
        'category_name': 'pizza',
        'tags': ['pizza', 'farmhouse', 'veggie', 'capsicum', 'mushroom', 'corn'],
        'description': 'Loaded pizza with bell peppers, sweet corn, mushrooms, onions, and cheese.',
    },
    {
        'name': 'Pepperoni Pizza',
        'food_type': MenuItem.FoodType.NON_VEG,
        'image_url': 'https://images.unsplash.com/photo-1628840042765-356cda07504e?auto=format&fit=crop&w=800&q=80',
        'category_name': 'pizza',
        'tags': ['pizza', 'pepperoni', 'non veg', 'italian'],
        'description': 'Crispy crust pizza loaded with spicy pepperoni slices and mozzarella.',
    },

    # Burgers
    {
        'name': 'Classic Veg Burger',
        'food_type': MenuItem.FoodType.VEG,
        'image_url': 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=800&q=80',
        'photos': [
            'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=800&q=80',
            'https://images.unsplash.com/photo-1550547660-d9450f859349?auto=format&fit=crop&w=800&q=80',
        ],
        'category_name': 'Burgers',
        'tags': ['burger', 'veg burger', 'patty', 'bun', 'fast food'],
        'description': 'Crisp spiced vegetable patty layered with lettuce, tomatoes, and mayo.',
    },
    {
        'name': 'Crispy Chicken Burger',
        'food_type': MenuItem.FoodType.NON_VEG,
        'image_url': 'https://images.unsplash.com/photo-1550547660-d9450f859349?auto=format&fit=crop&w=800&q=80',
        'category_name': 'Burgers',
        'tags': ['burger', 'chicken burger', 'crispy chicken', 'non veg'],
        'description': 'Golden fried chicken breast fillet with creamy slaw and signature sauce.',
    },
    {
        'name': 'Cheese Burst Burger',
        'food_type': MenuItem.FoodType.VEG,
        'image_url': 'https://images.unsplash.com/photo-1572802419224-296b0aeee0d9?auto=format&fit=crop&w=800&q=80',
        'category_name': 'Burgers',
        'tags': ['burger', 'cheese burger', 'cheese burst'],
        'description': 'Juicy patty oozing with molten cheddar and mozzarella cheese.',
    },

    # Biryanis & Rice
    {
        'name': 'Veg Dum Biryani',
        'food_type': MenuItem.FoodType.VEG,
        'image_url': 'https://images.unsplash.com/photo-1589302168068-964664d93dc0?auto=format&fit=crop&w=800&q=80',
        'category_name': 'Biryani',
        'tags': ['biryani', 'veg biryani', 'dum biryani', 'rice', 'basmati'],
        'description': 'Fragrant basmati rice layered with fresh vegetables and slow-cooked in traditional dum.',
    },
    {
        'name': 'Hyderabadi Chicken Biryani',
        'food_type': MenuItem.FoodType.NON_VEG,
        'image_url': 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=800&q=80',
        'category_name': 'Biryani',
        'tags': ['biryani', 'chicken biryani', 'hyderabadi', 'rice', 'non veg'],
        'description': 'Authentic Hyderabadi dum biryani cooked with marinated chicken and aromatic spices.',
    },
    {
        'name': 'Mutton Biryani',
        'food_type': MenuItem.FoodType.NON_VEG,
        'image_url': 'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=800&q=80',
        'category_name': 'Biryani',
        'tags': ['biryani', 'mutton biryani', 'gosht', 'rice'],
        'description': 'Tender bone-in mutton pieces cooked in rich masala and layered with saffron rice.',
    },
    {
        'name': 'Veg Fried Rice',
        'food_type': MenuItem.FoodType.VEG,
        'image_url': 'https://images.unsplash.com/photo-1603133872878-684f208fb84b?auto=format&fit=crop&w=800&q=80',
        'category_name': 'Chinese',
        'tags': ['fried rice', 'rice', 'chinese', 'veggies'],
        'description': 'Wok-tossed rice with finely diced carrots, beans, and spring onions.',
    },
    {
        'name': 'Veg Hakka Noodles',
        'food_type': MenuItem.FoodType.VEG,
        'image_url': 'https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=800&q=80',
        'category_name': 'Chinese',
        'tags': ['noodles', 'hakka noodles', 'chowmein', 'chinese'],
        'description': 'Stir-fried noodles with crunchy vegetables, soy sauce, and mild seasonings.',
    },

    # South Indian
    {
        'name': 'Masala Dosa',
        'food_type': MenuItem.FoodType.VEG,
        'image_url': 'https://images.unsplash.com/photo-1668236543090-82eba5ee5976?auto=format&fit=crop&w=800&q=80',
        'category_name': 'South Indian',
        'tags': ['dosa', 'masala dosa', 'south indian', 'breakfast', 'crepe'],
        'description': 'Crispy fermented crepe stuffed with spiced potato masala, served with coconut chutney.',
    },
    {
        'name': 'Idli Sambar',
        'food_type': MenuItem.FoodType.VEG,
        'image_url': 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=800&q=80',
        'category_name': 'South Indian',
        'tags': ['idli', 'sambar', 'south indian', 'steamed'],
        'description': 'Fluffy steamed rice cakes served with hot vegetable lentil sambar.',
    },
    {
        'name': 'Medu Vada',
        'food_type': MenuItem.FoodType.VEG,
        'image_url': 'https://images.unsplash.com/photo-1630383248296-b481cdb15be2?auto=format&fit=crop&w=800&q=80',
        'category_name': 'South Indian',
        'tags': ['vada', 'medu vada', 'crispy', 'south indian'],
        'description': 'Crispy golden fried lentil donuts with fluffy centers.',
    },

    # Beverages & Drinks
    {
        'name': 'Cold Coffee',
        'food_type': MenuItem.FoodType.VEG,
        'image_url': 'https://images.unsplash.com/photo-1511920170033-f8396924c348?auto=format&fit=crop&w=800&q=80',
        'category_name': 'Beverages',
        'tags': ['cold coffee', 'coffee', 'frappe', 'beverage', 'iced coffee'],
        'description': 'Creamy blended iced coffee topped with chocolate drizzle.',
    },
    {
        'name': 'Mango Lassi',
        'food_type': MenuItem.FoodType.VEG,
        'image_url': 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?auto=format&fit=crop&w=800&q=80',
        'category_name': 'Beverages',
        'tags': ['lassi', 'mango lassi', 'curd', 'yogurt', 'smoothie'],
        'description': 'Thick and refreshing yogurt shake sweetened with ripe Alphonso mango pulp.',
    },
    {
        'name': 'Masala Lemonade',
        'food_type': MenuItem.FoodType.VEG,
        'image_url': 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=800&q=80',
        'category_name': 'Beverages',
        'tags': ['lemonade', 'shikanji', 'nimbu pani', 'cooler', 'mocktail'],
        'description': 'Fresh lime cooler seasoned with roasted cumin, mint, and black salt.',
    },

    # Desserts
    {
        'name': 'Chocolate Brownie',
        'food_type': MenuItem.FoodType.VEG,
        'image_url': 'https://images.unsplash.com/photo-1606313564200-e75d5e30476c?auto=format&fit=crop&w=800&q=80',
        'category_name': 'desserts',
        'tags': ['brownie', 'chocolate', 'dessert', 'cake', 'fudge'],
        'description': 'Warm fudgy chocolate brownie topped with chocolate sauce.',
    },
    {
        'name': 'Gulab Jamun',
        'food_type': MenuItem.FoodType.VEG,
        'image_url': 'https://images.unsplash.com/photo-1666190028254-806cb270a016?auto=format&fit=crop&w=800&q=80',
        'category_name': 'desserts',
        'tags': ['gulab jamun', 'sweet', 'mithai', 'dessert', 'indian'],
        'description': 'Soft milk-solid dumplings soaked in cardamom and saffron infused sugar syrup.',
    },
    {
        'name': 'Rasmalai',
        'food_type': MenuItem.FoodType.VEG,
        'image_url': 'https://images.unsplash.com/photo-1551024506-0bccd828d307?auto=format&fit=crop&w=800&q=80',
        'category_name': 'desserts',
        'tags': ['rasmalai', 'sweet', 'dessert', 'chenna', 'saffron'],
        'description': 'Soft cottage cheese patties immersed in chilled saffron pistachio milk.',
    },
]


def seed():
    created_count = 0
    updated_count = 0
    for item_data in SEED_ITEMS:
        category = None
        cat_name = item_data.get('category_name')
        if cat_name:
            category = FoodCategory.objects.filter(name__iexact=cat_name).first()

        photos = item_data.get('photos') or ([item_data['image_url']] if item_data.get('image_url') else [])

        item, created = MasterFoodItem.objects.update_or_create(
            name=item_data['name'],
            defaults={
                'food_type': item_data['food_type'],
                'image_url': item_data['image_url'],
                'photos': photos,
                'category': category,
                'tags': item_data['tags'],
                'description': item_data['description'],
                'is_active': True,
            },
        )
        if created:
            created_count += 1
            print(f"Created: {item.name}")
        else:
            updated_count += 1
            print(f"Updated: {item.name}")

    print(f"\nFinished seeding MasterFoodItems! Created: {created_count}, Updated: {updated_count}, Total: {MasterFoodItem.objects.count()}")


if __name__ == '__main__':
    seed()
