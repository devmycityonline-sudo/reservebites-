#!/usr/bin/env python
"""Seed customer-visible categories, menus, variants, and offers (idempotent)."""

from __future__ import annotations

import os
import sys
from datetime import timedelta
from decimal import Decimal

import django

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'rb_backend.settings')
django.setup()

from django.db import transaction
from django.utils import timezone

from menu.models import AddOnGroup, AddOnOption, MenuCategory, MenuItem, MenuItemVariant
from rb.models import Branch, FoodCategory, Restaurant
from rb.offer_models import Offer
from rb.tax_models import TaxCategory

ALWAYS_OPEN = {
    day: {'open': '00:00', 'close': '23:59', 'is_open': True}
    for day in ('monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday')
}

IMG = {
    'tikka': 'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?w=600',
    'chicken_tikka': 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=600',
    'spring': 'https://images.unsplash.com/photo-1606525436472-27d7d8d5e8d5?w=600',
    'biryani': 'https://images.unsplash.com/photo-1589302168068-964664d93dc0?w=600',
    'chicken_biryani': 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=600',
    'noodles': 'https://images.unsplash.com/photo-1585032226651-759b368d7246?w=600',
    'chilli_paneer': 'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?w=600',
    'fried_rice': 'https://images.unsplash.com/photo-1603133872878-684f208fb84b?w=600',
    'lassi': 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?w=600',
    'lemonade': 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?w=600',
    'gulab': 'https://images.unsplash.com/photo-1666190028254-806cb270a016?w=600',
    'brownie': 'https://images.unsplash.com/photo-1606313564200-e75d5e30476c?w=600',
    'burger': 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=600',
    'chicken_burger': 'https://images.unsplash.com/photo-1550547660-d9450f859349?w=600',
    'pizza': 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=600',
    'fries': 'https://images.unsplash.com/photo-1573080494122-16fd5b8285ba?w=600',
    'coffee': 'https://images.unsplash.com/photo-1511920170033-f8396924c348?w=600',
    'coke': 'https://images.unsplash.com/photo-1629203851122-3726ecdf080e?w=600',
    'dosa': 'https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=600',
    'idli': 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=600',
    'vada': 'https://images.unsplash.com/photo-1630384060421-cb20d0e3b55b?w=600',
    'kebab': 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=600',
    'rasmalai': 'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?w=600',
}


def get_tax(name: str) -> TaxCategory:
    return TaxCategory.objects.get(name=name)


def ensure_food_category(name: str, tax: TaxCategory) -> FoodCategory:
    fc, created = FoodCategory.objects.get_or_create(
        name=name,
        defaults={'default_tax_category': tax, 'is_disabled': False},
    )
    updates = []
    if fc.is_disabled:
        fc.is_disabled = False
        updates.append('is_disabled')
    if fc.default_tax_category_id != tax.id:
        fc.default_tax_category = tax
        updates.append('default_tax_category')
    if updates:
        fc.save(update_fields=updates)
    return fc


def ensure_menu_category(branch: Branch, food_cat: FoodCategory, sort_order: int) -> MenuCategory:
    existing = MenuCategory.objects.filter(branch=branch, food_category=food_cat).first()
    if existing:
        changed = False
        if not existing.is_active:
            existing.is_active = True
            changed = True
        if existing.is_disabled_by_admin:
            existing.is_disabled_by_admin = False
            existing.disabled_reason = ''
            changed = True
        if existing.sort_order != sort_order:
            existing.sort_order = sort_order
            changed = True
        if changed:
            existing.save()
        return existing
    return MenuCategory.objects.create(
        branch=branch,
        food_category=food_cat,
        sort_order=sort_order,
        is_active=True,
    )


def ensure_item(
    *,
    category: MenuCategory,
    branch: Branch,
    name: str,
    price: str,
    food_type: str,
    tax: TaxCategory,
    description: str = '',
    image: str = '',
    featured: bool = False,
    sort_order: int = 0,
    prep: int = 20,
    tags: list[str] | None = None,
) -> MenuItem:
    item = MenuItem.objects.filter(branch=branch, name=name).first()
    defaults = {
        'category': category,
        'base_price': Decimal(price),
        'food_type': food_type,
        'tax_category': tax,
        'tax_category_locked': True,
        'description': description,
        'image': image,
        'is_featured': featured,
        'is_available': True,
        'is_active': True,
        'sort_order': sort_order,
        'prep_time_minutes': prep,
        'tags': tags or [],
    }
    if item is None:
        return MenuItem.objects.create(branch=branch, name=name, **defaults)
    existing_image = item.image or ''
    for key, value in defaults.items():
        if key == 'image' and existing_image.startswith('/media/'):
            continue
        setattr(item, key, value)
    item.save()
    return item


def ensure_variants(item: MenuItem, variants: list[tuple[str, str, bool]]) -> None:
    for sort_order, (name, price, is_default) in enumerate(variants):
        variant, created = MenuItemVariant.objects.get_or_create(
            item=item,
            name=name,
            defaults={
                'price': Decimal(price),
                'is_default': is_default,
                'is_active': True,
                'sort_order': sort_order,
            },
        )
        if not created:
            variant.price = Decimal(price)
            variant.is_default = is_default
            variant.is_active = True
            variant.sort_order = sort_order
            variant.save()


def ensure_addons(item: MenuItem, group_name: str, options: list[tuple[str, str]]) -> None:
    group, _ = AddOnGroup.objects.get_or_create(
        item=item,
        name=group_name,
        defaults={
            'is_required': False,
            'min_select': 0,
            'max_select': len(options),
            'is_active': True,
            'sort_order': 0,
        },
    )
    group.is_active = True
    group.max_select = len(options)
    group.save(update_fields=['is_active', 'max_select'])
    for sort_order, (name, price) in enumerate(options):
        option, created = AddOnOption.objects.get_or_create(
            group=group,
            name=name,
            defaults={'price': Decimal(price), 'is_active': True, 'sort_order': sort_order},
        )
        if not created:
            option.price = Decimal(price)
            option.is_active = True
            option.sort_order = sort_order
            option.save()


def ensure_offer(**kwargs) -> Offer:
    code = kwargs.pop('code')
    offer = Offer.objects.filter(code=code).first()
    if offer is None:
        return Offer.objects.create(code=code, **kwargs)
    for key, value in kwargs.items():
        setattr(offer, key, value)
    offer.save()
    return offer


def prepare_branch(restaurant: Restaurant, branch: Branch, *, lat, lng, cuisines, services) -> None:
    restaurant.cuisine_types = cuisines
    restaurant.service_types = services
    restaurant.is_active = True
    restaurant.approval_status = Restaurant.ApprovalStatus.APPROVED
    restaurant.operating_hours = ALWAYS_OPEN
    restaurant.is_temporarily_closed = False
    restaurant.save()
    branch.city = 'Ahmedabad'
    branch.is_active = True
    branch.latitude = Decimal(str(lat))
    branch.longitude = Decimal(str(lng))
    branch.operating_hours = ALWAYS_OPEN
    branch.delivery_radius_km = Decimal('12.00')
    branch.save()


def seed_spice_garden(fc, food_tax, bev_tax, now, later):
    restaurant = Restaurant.objects.get(id=15)
    branch = Branch.objects.get(id=21)
    prepare_branch(
        restaurant,
        branch,
        lat=23.0330,
        lng=72.5660,
        cuisines=['North Indian', 'Biryani', 'Chinese'],
        services=['delivery', 'dine_in', 'takeaway'],
    )
    starters = ensure_menu_category(branch, fc['Starters'], 1)
    biryani = ensure_menu_category(branch, fc['Biryani'], 2)
    chinese = ensure_menu_category(branch, fc['Chinese'], 3)
    beverages = ensure_menu_category(branch, fc['Beverages'], 4)
    desserts = ensure_menu_category(branch, fc['desserts'], 5)

    paneer = ensure_item(
        category=starters, branch=branch, name='Paneer Tikka', price='220.00',
        food_type=MenuItem.FoodType.VEG, tax=food_tax, featured=True, sort_order=1,
        description='Tandoor-grilled cottage cheese with mint chutney.', image=IMG['tikka'],
        tags=['bestseller', 'spicy'],
    )
    ensure_variants(paneer, [('Half', '140.00', False), ('Full', '220.00', True)])
    chicken_tikka = ensure_item(
        category=starters, branch=branch, name='Chicken Tikka', price='260.00',
        food_type=MenuItem.FoodType.NON_VEG, tax=food_tax, sort_order=2,
        description='Charcoal-smoked chicken tikka.', image=IMG['chicken_tikka'],
    )
    ensure_variants(chicken_tikka, [('Half', '160.00', False), ('Full', '260.00', True)])
    ensure_item(
        category=starters, branch=branch, name='Veg Spring Roll', price='120.00',
        food_type=MenuItem.FoodType.VEG, tax=food_tax, sort_order=3,
        description='Crispy rolls with mixed veg filling.', image=IMG['spring'],
    )

    veg_biryani = ensure_item(
        category=biryani, branch=branch, name='Veg Dum Biryani', price='210.00',
        food_type=MenuItem.FoodType.VEG, tax=food_tax, featured=True, sort_order=1, prep=30,
        description='Slow-cooked basmati with garden vegetables.', image=IMG['biryani'],
        tags=['chef-special'],
    )
    ensure_variants(veg_biryani, [('Regular', '210.00', True), ('Family', '390.00', False)])
    chicken_biryani = ensure_item(
        category=biryani, branch=branch, name='Hyderabadi Chicken Biryani', price='280.00',
        food_type=MenuItem.FoodType.NON_VEG, tax=food_tax, featured=True, sort_order=2, prep=35,
        description='Layered chicken dum biryani with raita.', image=IMG['chicken_biryani'],
    )
    ensure_variants(chicken_biryani, [('Regular', '280.00', True), ('Family', '520.00', False)])
    ensure_item(
        category=biryani, branch=branch, name='Mutton Biryani', price='340.00',
        food_type=MenuItem.FoodType.NON_VEG, tax=food_tax, sort_order=3, prep=40,
        description='Bone-in mutton cooked in saffron rice.', image=IMG['chicken_biryani'],
    )

    ensure_item(
        category=chinese, branch=branch, name='Veg Hakka Noodles', price='170.00',
        food_type=MenuItem.FoodType.VEG, tax=food_tax, sort_order=1,
        description='Wok-tossed noodles with peppers.', image=IMG['noodles'],
    )
    chilli = ensure_item(
        category=chinese, branch=branch, name='Chilli Paneer Dry', price='190.00',
        food_type=MenuItem.FoodType.VEG, tax=food_tax, sort_order=2,
        description='Indo-Chinese paneer tossed in chilli sauce.', image=IMG['chilli_paneer'],
    )
    ensure_variants(chilli, [('Dry', '190.00', True), ('Gravy', '210.00', False)])
    ensure_item(
        category=chinese, branch=branch, name='Veg Fried Rice', price='160.00',
        food_type=MenuItem.FoodType.VEG, tax=food_tax, sort_order=3,
        description='Smoky wok fried rice.', image=IMG['fried_rice'],
    )

    lemonade = ensure_item(
        category=beverages, branch=branch, name='Masala Lemonade', price='80.00',
        food_type=MenuItem.FoodType.VEG, tax=bev_tax, sort_order=1,
        description='Chilled lemonade with chaat masala.', image=IMG['lemonade'],
    )
    lassi = ensure_item(
        category=beverages, branch=branch, name='Mango Lassi', price='110.00',
        food_type=MenuItem.FoodType.VEG, tax=bev_tax, sort_order=2,
        description='Sweet mango yogurt shake.', image=IMG['lassi'],
    )
    ensure_variants(lassi, [('Regular', '110.00', True), ('Large', '150.00', False)])

    ensure_item(
        category=desserts, branch=branch, name='Gulab Jamun', price='90.00',
        food_type=MenuItem.FoodType.VEG, tax=food_tax, sort_order=1,
        description='Warm jamuns in rose syrup.', image=IMG['gulab'],
    )
    ensure_item(
        category=desserts, branch=branch, name='Chocolate Brownie', price='140.00',
        food_type=MenuItem.FoodType.VEG, tax=food_tax, sort_order=2,
        description='Warm brownie with chocolate sauce.', image=IMG['brownie'],
    )

    ensure_offer(
        restaurant=restaurant, code='SPICE20', title='20% off Spice Garden',
        description='Flat 20% off on your order. Auto-applied on the customer menu.',
        type=Offer.OfferType.FLAT, discount_type=Offer.DiscountType.PERCENTAGE,
        discount_value=Decimal('20'), min_order_value=Decimal('199'),
        max_discount_cap=Decimal('120'), start_date=now, end_date=later,
        is_active=True, show_on_page=True, auto_apply=True, all_day=True,
        service_types=['delivery', 'takeaway', 'dine_in'],
    )
    ensure_offer(
        restaurant=restaurant, code='SPICEBIRYANI', title='15% off Biryani',
        description='Category deal on all biryani bowls.',
        type=Offer.OfferType.CATEGORY, discount_type=Offer.DiscountType.PERCENTAGE,
        discount_value=Decimal('15'), applicable_to=[biryani.id],
        start_date=now, end_date=later, is_active=True, show_on_page=True,
        service_types=['delivery', 'takeaway', 'dine_in'],
    )
    ensure_offer(
        restaurant=restaurant, code='SPICEBOGO', title='Buy 1 Get 1 Paneer Tikka',
        description='Add two Paneer Tikka and get one free.',
        type=Offer.OfferType.BOGO, discount_type=Offer.DiscountType.PERCENTAGE,
        discount_value=Decimal('100'), buy_quantity=1, get_quantity=1,
        applicable_to=[paneer.id],
        rules={'buy_item_ids': [paneer.id], 'get_item_ids': [paneer.id], 'buy_quantity': 1, 'get_quantity': 1},
        start_date=now, end_date=later, is_active=True, show_on_page=True,
        service_types=['delivery', 'dine_in'],
    )
    ensure_offer(
        restaurant=restaurant, code='SPICEFREE', title='Free delivery over 399',
        description='No delivery fee on orders above Rs 399.',
        type=Offer.OfferType.FREE_DELIVERY, discount_type=Offer.DiscountType.FLAT,
        discount_value=Decimal('0'), min_order_value=Decimal('399'),
        start_date=now, end_date=later, is_active=True, show_on_page=True,
        service_types=['delivery'],
    )
    return restaurant, branch


def seed_burger_boulevard(fc, food_tax, bev_tax, now, later):
    restaurant = Restaurant.objects.get(id=16)
    branch = Branch.objects.get(id=22)
    prepare_branch(
        restaurant,
        branch,
        lat=23.0225,
        lng=72.5714,
        cuisines=['Burgers', 'Pizza', 'Fast Food'],
        services=['delivery', 'takeaway', 'dine_in'],
    )
    burgers = ensure_menu_category(branch, fc['Burgers'], 1)
    pizza = ensure_menu_category(branch, fc['pizza'], 2)
    starters = ensure_menu_category(branch, fc['Starters'], 3)
    beverages = ensure_menu_category(branch, fc['Beverages'], 4)

    veg_burger = ensure_item(
        category=burgers, branch=branch, name='Classic Veg Burger', price='129.00',
        food_type=MenuItem.FoodType.VEG, tax=food_tax, featured=True, sort_order=1,
        description='Crispy patty, lettuce, and house sauce.', image=IMG['burger'],
        tags=['bestseller'],
    )
    ensure_variants(veg_burger, [('Regular', '129.00', True), ('Large', '169.00', False)])
    ensure_addons(veg_burger, 'Add-ons', [('Extra Cheese', '30.00'), ('Jalapenos', '20.00'), ('Patty', '40.00')])
    chicken_burger = ensure_item(
        category=burgers, branch=branch, name='Crispy Chicken Burger', price='159.00',
        food_type=MenuItem.FoodType.NON_VEG, tax=food_tax, featured=True, sort_order=2,
        description='Fried chicken fillet with mayo.', image=IMG['chicken_burger'],
    )
    ensure_variants(chicken_burger, [('Regular', '159.00', True), ('Large', '199.00', False)])
    ensure_item(
        category=burgers, branch=branch, name='Cheese Burst Burger', price='179.00',
        food_type=MenuItem.FoodType.VEG, tax=food_tax, sort_order=3,
        description='Double cheese melt in a toasted bun.', image=IMG['burger'],
    )

    margherita = ensure_item(
        category=pizza, branch=branch, name='Margherita Pizza', price='199.00',
        food_type=MenuItem.FoodType.VEG, tax=food_tax, featured=True, sort_order=1,
        description='Fresh basil, mozzarella, tomato sauce.', image=IMG['pizza'],
    )
    ensure_variants(margherita, [('Regular', '199.00', True), ('Medium', '299.00', False), ('Large', '399.00', False)])
    ensure_addons(margherita, 'Toppings', [('Extra Cheese', '40.00'), ('Olives', '30.00'), ('Mushrooms', '30.00')])
    farmhouse = ensure_item(
        category=pizza, branch=branch, name='Farmhouse Pizza', price='279.00',
        food_type=MenuItem.FoodType.VEG, tax=food_tax, sort_order=2,
        description='Onion, capsicum, tomato, and corn.', image=IMG['pizza'],
    )
    ensure_variants(farmhouse, [('Regular', '279.00', True), ('Medium', '379.00', False), ('Large', '479.00', False)])

    fries = ensure_item(
        category=starters, branch=branch, name='French Fries', price='99.00',
        food_type=MenuItem.FoodType.VEG, tax=food_tax, sort_order=1,
        description='Salted crispy fries.', image=IMG['fries'],
    )
    ensure_variants(fries, [('Regular', '99.00', True), ('Large', '139.00', False)])
    ensure_item(
        category=starters, branch=branch, name='Peri Peri Fries', price='119.00',
        food_type=MenuItem.FoodType.VEG, tax=food_tax, sort_order=2,
        description='Tossed in peri peri seasoning.', image=IMG['fries'],
    )

    coffee = ensure_item(
        category=beverages, branch=branch, name='Cold Coffee', price='129.00',
        food_type=MenuItem.FoodType.VEG, tax=bev_tax, sort_order=1,
        description='Iced blended coffee.', image=IMG['coffee'],
    )
    ensure_variants(coffee, [('Regular', '129.00', True), ('Large', '159.00', False)])
    ensure_item(
        category=beverages, branch=branch, name='Cola', price='60.00',
        food_type=MenuItem.FoodType.VEG, tax=bev_tax, sort_order=2,
        description='Chilled cola can.', image=IMG['coke'],
    )

    ensure_offer(
        restaurant=restaurant, code='BB20', title='20% off burgers and pizza',
        description='Flat 20% off Burger Boulevard.',
        type=Offer.OfferType.FLAT, discount_type=Offer.DiscountType.PERCENTAGE,
        discount_value=Decimal('20'), min_order_value=Decimal('249'),
        max_discount_cap=Decimal('100'), start_date=now, end_date=later,
        is_active=True, show_on_page=True, auto_apply=True,
        service_types=['delivery', 'takeaway'],
    )
    ensure_offer(
        restaurant=restaurant, code='BBPIZZA', title='Margherita for 149',
        description='Item deal on Margherita Pizza.',
        type=Offer.OfferType.ITEM, discount_type=Offer.DiscountType.FLAT,
        discount_value=Decimal('50'), applicable_to=[margherita.id],
        start_date=now, end_date=later, is_active=True, show_on_page=True,
        service_types=['delivery', 'takeaway', 'dine_in'],
    )
    ensure_offer(
        restaurant=restaurant, code='BBFREE', title='Free delivery',
        description='Free delivery on every order today.',
        type=Offer.OfferType.FREE_DELIVERY, discount_type=Offer.DiscountType.FLAT,
        discount_value=Decimal('0'), min_order_value=Decimal('199'),
        start_date=now, end_date=later, is_active=True, show_on_page=True,
        service_types=['delivery'],
    )
    return restaurant, branch


def seed_dhamaka(fc, food_tax, bev_tax, now, later):
    restaurant = Restaurant.objects.get(id=22)
    branch = Branch.objects.get(id=30)
    prepare_branch(
        restaurant,
        branch,
        lat=23.0110,
        lng=72.5620,
        cuisines=['South Indian', 'North Indian', 'Biryani'],
        services=['delivery', 'dine_in', 'takeaway'],
    )
    south = ensure_menu_category(branch, fc['South Indian'], 1)
    starters = ensure_menu_category(branch, fc['Starters'], 2)
    biryani = ensure_menu_category(branch, fc['Biryani'], 3)
    desserts = ensure_menu_category(branch, fc['desserts'], 4)
    beverages = ensure_menu_category(branch, fc['Beverages'], 5)

    dosa = ensure_item(
        category=south, branch=branch, name='Masala Dosa', price='120.00',
        food_type=MenuItem.FoodType.VEG, tax=food_tax, featured=True, sort_order=1,
        description='Crisp dosa with potato masala and chutneys.', image=IMG['dosa'],
        tags=['bestseller'],
    )
    ensure_variants(dosa, [('Regular', '120.00', True), ('Cheese', '150.00', False)])
    ensure_item(
        category=south, branch=branch, name='Idli Sambar', price='80.00',
        food_type=MenuItem.FoodType.VEG, tax=food_tax, sort_order=2,
        description='Steamed idlis with hot sambar.', image=IMG['idli'],
    )
    ensure_item(
        category=south, branch=branch, name='Medu Vada', price='90.00',
        food_type=MenuItem.FoodType.VEG, tax=food_tax, sort_order=3,
        description='Crispy lentil vadas.', image=IMG['vada'],
    )
    ensure_item(
        category=starters, branch=branch, name='Hara Bhara Kebab', price='160.00',
        food_type=MenuItem.FoodType.VEG, tax=food_tax, featured=True, sort_order=1,
        description='Spinach and peas kebab.', image=IMG['kebab'],
    )
    ensure_item(
        category=starters, branch=branch, name='Corn Tikki', price='140.00',
        food_type=MenuItem.FoodType.VEG, tax=food_tax, sort_order=2,
        description='Golden corn patties.', image=IMG['kebab'],
    )
    veg_bir = ensure_item(
        category=biryani, branch=branch, name='Hyderabadi Veg Biryani', price='220.00',
        food_type=MenuItem.FoodType.VEG, tax=food_tax, featured=True, sort_order=1, prep=30,
        description='Fragrant veg biryani with raita.', image=IMG['biryani'],
    )
    ensure_variants(veg_bir, [('Regular', '220.00', True), ('Family', '400.00', False)])
    ensure_item(
        category=biryani, branch=branch, name='Egg Biryani', price='240.00',
        food_type=MenuItem.FoodType.EGG, tax=food_tax, sort_order=2, prep=30,
        description='Boiled-egg dum biryani.', image=IMG['chicken_biryani'],
    )
    ensure_item(
        category=desserts, branch=branch, name='Rasmalai', price='110.00',
        food_type=MenuItem.FoodType.VEG, tax=food_tax, sort_order=1,
        description='Saffron milk dumplings.', image=IMG['rasmalai'],
    )
    coffee = ensure_item(
        category=beverages, branch=branch, name='Filter Coffee', price='60.00',
        food_type=MenuItem.FoodType.VEG, tax=bev_tax, sort_order=1,
        description='South Indian filter coffee.', image=IMG['coffee'],
    )
    ensure_variants(coffee, [('Regular', '60.00', True), ('Large', '80.00', False)])
    ensure_item(
        category=beverages, branch=branch, name='Chaas', price='50.00',
        food_type=MenuItem.FoodType.VEG, tax=bev_tax, sort_order=2,
        description='Spiced buttermilk.', image=IMG['lemonade'],
    )

    ensure_offer(
        restaurant=restaurant, code='DHAMAKA15', title='15% off above 249',
        description='Min-order discount on ReserveBite Dhamaka.',
        type=Offer.OfferType.MIN_ORDER, discount_type=Offer.DiscountType.PERCENTAGE,
        discount_value=Decimal('15'), min_order_value=Decimal('249'),
        max_discount_cap=Decimal('80'), start_date=now, end_date=later,
        is_active=True, show_on_page=True, auto_apply=True,
        service_types=['delivery', 'takeaway', 'dine_in'],
    )
    ensure_offer(
        restaurant=restaurant, code='DOSA2FOR1', title='Buy 1 Get 1 Masala Dosa',
        description='BOGO on Masala Dosa.',
        type=Offer.OfferType.BOGO, discount_type=Offer.DiscountType.PERCENTAGE,
        discount_value=Decimal('100'), buy_quantity=1, get_quantity=1,
        applicable_to=[dosa.id],
        rules={'buy_item_ids': [dosa.id], 'get_item_ids': [dosa.id], 'buy_quantity': 1, 'get_quantity': 1},
        start_date=now, end_date=later, is_active=True, show_on_page=True,
        service_types=['dine_in', 'takeaway'],
    )
    return restaurant, branch


def main() -> None:
    food_tax = get_tax('Standard Food (5%)')
    bev_tax = get_tax('Packaged Beverage (18%)')
    fc = {
        'Starters': ensure_food_category('Starters', food_tax),
        'Burgers': ensure_food_category('Burgers', food_tax),
        'Biryani': ensure_food_category('Biryani', food_tax),
        'Chinese': ensure_food_category('Chinese', food_tax),
        'South Indian': ensure_food_category('South Indian', food_tax),
        'Beverages': ensure_food_category('Beverages', bev_tax),
        'pizza': FoodCategory.objects.get(name='pizza'),
        'desserts': FoodCategory.objects.get(name='desserts'),
    }
    now = timezone.now() - timedelta(minutes=5)
    later = now + timedelta(days=90)

    with transaction.atomic():
        spice, spice_branch = seed_spice_garden(fc, food_tax, bev_tax, now, later)
        burger, burger_branch = seed_burger_boulevard(fc, food_tax, bev_tax, now, later)
        dhamaka, dhamaka_branch = seed_dhamaka(fc, food_tax, bev_tax, now, later)

    print('Seeded customer catalog:')
    for restaurant, branch in ((spice, spice_branch), (burger, burger_branch), (dhamaka, dhamaka_branch)):
        cats = MenuCategory.objects.filter(branch=branch, is_active=True).count()
        items = MenuItem.objects.filter(branch=branch, is_active=True, is_available=True).count()
        variants = MenuItemVariant.objects.filter(item__branch=branch, is_active=True).count()
        offers = Offer.objects.filter(restaurant=restaurant, is_active=True, show_on_page=True).count()
        print(
            f'  {restaurant.name} / {branch.name}: '
            f'{cats} categories, {items} items, {variants} variants, {offers} offers'
        )


if __name__ == '__main__':
    main()
