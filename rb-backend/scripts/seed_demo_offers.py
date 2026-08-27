#!/usr/bin/env python
"""Seed customer-visible offers, restaurant deals, and cover photos."""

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

from menu.models import MenuItem
from rb.models import Restaurant
from rb.offer_models import Offer, RestaurantDeal

ALL_SERVICES = ['delivery', 'takeaway', 'dine_in']


def ensure_offer(**kwargs) -> Offer:
    code = kwargs.pop('code')
    offer = Offer.objects.filter(code=code).first()
    if offer is None:
        return Offer.objects.create(code=code, **kwargs)
    for key, value in kwargs.items():
        setattr(offer, key, value)
    offer.save()
    return offer


def ensure_deal(restaurant: Restaurant, *, title: str, badge: str, offer: Offer | None, **kwargs) -> RestaurantDeal:
    existing = RestaurantDeal.objects.filter(restaurant=restaurant, badge_text=badge).first()
    defaults = {
        'title': title,
        'description': kwargs.get('description', ''),
        'discount_type': kwargs.get('discount_type', RestaurantDeal.DiscountType.PERCENTAGE),
        'discount_value': kwargs['discount_value'],
        'max_discount_cap': kwargs.get('max_discount_cap'),
        'min_order_value': kwargs.get('min_order_value', Decimal('0')),
        'applicable_service': kwargs.get('applicable_service', RestaurantDeal.ApplicableService.ALL),
        'valid_from': kwargs['valid_from'],
        'valid_till': kwargs['valid_till'],
        'is_active': True,
        'is_featured': kwargs.get('is_featured', True),
        'linked_offer': offer,
    }
    if existing is None:
        return RestaurantDeal.objects.create(restaurant=restaurant, badge_text=badge, **defaults)
    for key, value in defaults.items():
        setattr(existing, key, value)
    existing.save()
    return existing


def set_cover(restaurant: Restaurant, image_path: str, extra: list[str]) -> None:
    restaurant.banner = image_path
    restaurant.food_gallery = [image_path, *[p for p in extra if p and p != image_path]][:4]
    restaurant.save(update_fields=['banner', 'food_gallery'])


def mark_item_sale(item: MenuItem, percent: str) -> None:
    item.discount_percent = Decimal(percent)
    item.is_featured = True
    item.save(update_fields=['discount_percent', 'is_featured', 'updated_at'])


def main() -> None:
    now = timezone.now() - timedelta(minutes=5)
    later = now + timedelta(days=90)
    today = timezone.localdate()
    till = today + timedelta(days=90)

    spice = Restaurant.objects.get(id=15)
    burger = Restaurant.objects.get(id=16)
    dhamaka = Restaurant.objects.get(id=22)

    paneer = MenuItem.objects.get(branch_id=21, name='Paneer Tikka')
    chicken_biryani = MenuItem.objects.get(branch_id=21, name='Hyderabadi Chicken Biryani')
    veg_biryani = MenuItem.objects.get(branch_id=21, name='Veg Dum Biryani')
    gulab = MenuItem.objects.get(branch_id=21, name='Gulab Jamun')
    veg_burger = MenuItem.objects.get(branch_id=22, name='Classic Veg Burger')
    margherita = MenuItem.objects.get(branch_id=22, name='Margherita Pizza')
    fries = MenuItem.objects.get(branch_id=22, name='French Fries')
    dosa = MenuItem.objects.get(branch_id=30, name='Masala Dosa')
    kebab = MenuItem.objects.get(branch_id=30, name='Hara Bhara Kebab')
    dhamaka_biryani = MenuItem.objects.get(branch_id=30, name='Hyderabadi Veg Biryani')

    biryani_cat_id = paneer.category_id  # not biryani
    spice_biryani_cat = MenuItem.objects.get(branch_id=21, name='Veg Dum Biryani').category_id
    burger_cat_id = veg_burger.category_id
    south_cat_id = dosa.category_id

    with transaction.atomic():
        set_cover(spice, chicken_biryani.image, [paneer.image, veg_biryani.image, gulab.image])
        set_cover(burger, veg_burger.image, [margherita.image, fries.image])
        set_cover(dhamaka, dosa.image, [kebab.image, dhamaka_biryani.image])

        mark_item_sale(paneer, '15.00')
        mark_item_sale(veg_burger, '10.00')
        mark_item_sale(dosa, '12.00')
        mark_item_sale(margherita, '20.00')

        spice20 = ensure_offer(
            restaurant=spice, code='SPICE20', title='20% off Spice Garden',
            description='Flat 20% off the bill. Shown on home and the restaurant menu.',
            type=Offer.OfferType.FLAT, discount_type=Offer.DiscountType.PERCENTAGE,
            discount_value=Decimal('20'), min_order_value=Decimal('199'),
            max_discount_cap=Decimal('120'), start_date=now, end_date=later,
            is_active=True, show_on_page=True, auto_apply=True, all_day=True,
            service_types=ALL_SERVICES, schedule={},
        )
        spice_biryani = ensure_offer(
            restaurant=spice, code='SPICEBIRYANI', title='15% off all biryani',
            description='Category deal on biryani bowls.',
            type=Offer.OfferType.CATEGORY, discount_type=Offer.DiscountType.PERCENTAGE,
            discount_value=Decimal('15'), applicable_to=[spice_biryani_cat],
            start_date=now, end_date=later, is_active=True, show_on_page=True,
            service_types=ALL_SERVICES, schedule={},
        )
        spice_bogo = ensure_offer(
            restaurant=spice, code='SPICEBOGO', title='Buy 1 Get 1 Paneer Tikka',
            description='Add two Paneer Tikka and get one free.',
            type=Offer.OfferType.BOGO, discount_type=Offer.DiscountType.PERCENTAGE,
            discount_value=Decimal('100'), buy_quantity=1, get_quantity=1,
            applicable_to=[paneer.id],
            rules={'buy_item_ids': [paneer.id], 'get_item_ids': [paneer.id], 'buy_quantity': 1, 'get_quantity': 1},
            start_date=now, end_date=later, is_active=True, show_on_page=True,
            service_types=ALL_SERVICES, schedule={},
        )
        spice_free = ensure_offer(
            restaurant=spice, code='SPICEFREE', title='Free delivery over 399',
            description='No delivery fee on orders above Rs 399.',
            type=Offer.OfferType.FREE_DELIVERY, discount_type=Offer.DiscountType.FLAT,
            discount_value=Decimal('0'), min_order_value=Decimal('399'),
            start_date=now, end_date=later, is_active=True, show_on_page=True,
            service_types=['delivery'], schedule={},
        )
        spice_item = ensure_offer(
            restaurant=spice, code='SPICECHKN', title='Chicken Biryani 50 off',
            description='Item deal on Hyderabadi Chicken Biryani.',
            type=Offer.OfferType.ITEM, discount_type=Offer.DiscountType.FLAT,
            discount_value=Decimal('50'), applicable_to=[chicken_biryani.id],
            start_date=now, end_date=later, is_active=True, show_on_page=True,
            service_types=ALL_SERVICES, schedule={},
        )

        bb20 = ensure_offer(
            restaurant=burger, code='BB20', title='20% off Burger Boulevard',
            description='Flat 20% off burgers and pizza.',
            type=Offer.OfferType.FLAT, discount_type=Offer.DiscountType.PERCENTAGE,
            discount_value=Decimal('20'), min_order_value=Decimal('249'),
            max_discount_cap=Decimal('100'), start_date=now, end_date=later,
            is_active=True, show_on_page=True, auto_apply=True, all_day=True,
            service_types=ALL_SERVICES, schedule={},
        )
        bb_pizza = ensure_offer(
            restaurant=burger, code='BBPIZZA', title='50 off Margherita',
            description='Item deal on Margherita Pizza.',
            type=Offer.OfferType.ITEM, discount_type=Offer.DiscountType.FLAT,
            discount_value=Decimal('50'), applicable_to=[margherita.id],
            start_date=now, end_date=later, is_active=True, show_on_page=True,
            service_types=ALL_SERVICES, schedule={},
        )
        bb_free = ensure_offer(
            restaurant=burger, code='BBFREE', title='Free delivery',
            description='Free delivery on orders above Rs 199.',
            type=Offer.OfferType.FREE_DELIVERY, discount_type=Offer.DiscountType.FLAT,
            discount_value=Decimal('0'), min_order_value=Decimal('199'),
            start_date=now, end_date=later, is_active=True, show_on_page=True,
            service_types=['delivery'], schedule={},
        )
        bb_burger = ensure_offer(
            restaurant=burger, code='BBBURGER', title='10% off burgers',
            description='Category deal on all burgers.',
            type=Offer.OfferType.CATEGORY, discount_type=Offer.DiscountType.PERCENTAGE,
            discount_value=Decimal('10'), applicable_to=[burger_cat_id],
            start_date=now, end_date=later, is_active=True, show_on_page=True,
            service_types=ALL_SERVICES, schedule={},
        )

        dhamaka15 = ensure_offer(
            restaurant=dhamaka, code='DHAMAKA15', title='15% off above 249',
            description='Min-order discount on ReserveBite Dhamaka.',
            type=Offer.OfferType.MIN_ORDER, discount_type=Offer.DiscountType.PERCENTAGE,
            discount_value=Decimal('15'), min_order_value=Decimal('249'),
            max_discount_cap=Decimal('80'), start_date=now, end_date=later,
            is_active=True, show_on_page=True, auto_apply=True, all_day=True,
            service_types=ALL_SERVICES, schedule={},
        )
        dosa_bogo = ensure_offer(
            restaurant=dhamaka, code='DOSA2FOR1', title='Buy 1 Get 1 Masala Dosa',
            description='BOGO on Masala Dosa.',
            type=Offer.OfferType.BOGO, discount_type=Offer.DiscountType.PERCENTAGE,
            discount_value=Decimal('100'), buy_quantity=1, get_quantity=1,
            applicable_to=[dosa.id],
            rules={'buy_item_ids': [dosa.id], 'get_item_ids': [dosa.id], 'buy_quantity': 1, 'get_quantity': 1},
            start_date=now, end_date=later, is_active=True, show_on_page=True,
            service_types=ALL_SERVICES, schedule={},
        )
        dhamaka_south = ensure_offer(
            restaurant=dhamaka, code='DHAMAKASOUTH', title='20% off South Indian',
            description='Category deal on dosa, idli, and vada.',
            type=Offer.OfferType.CATEGORY, discount_type=Offer.DiscountType.PERCENTAGE,
            discount_value=Decimal('20'), applicable_to=[south_cat_id],
            start_date=now, end_date=later, is_active=True, show_on_page=True,
            service_types=ALL_SERVICES, schedule={},
        )

        ensure_deal(
            spice, title='20% off your order', badge='20% OFF', offer=spice20,
            discount_value=Decimal('20'), min_order_value=Decimal('199'),
            max_discount_cap=Decimal('120'), valid_from=today, valid_till=till,
            description='Use SPICE20 at checkout.',
        )
        ensure_deal(
            spice, title='Free delivery', badge='FREE DEL', offer=spice_free,
            discount_type=RestaurantDeal.DiscountType.FLAT, discount_value=Decimal('0'),
            min_order_value=Decimal('399'), valid_from=today, valid_till=till,
            applicable_service=RestaurantDeal.ApplicableService.DELIVERY,
            description='Use SPICEFREE on delivery.', is_featured=False,
        )
        ensure_deal(
            burger, title='20% off burgers and pizza', badge='20% OFF', offer=bb20,
            discount_value=Decimal('20'), min_order_value=Decimal('249'),
            valid_from=today, valid_till=till, description='Use BB20 at checkout.',
        )
        ensure_deal(
            burger, title='Margherita deal', badge='PIZZA 50', offer=bb_pizza,
            discount_type=RestaurantDeal.DiscountType.FLAT, discount_value=Decimal('50'),
            valid_from=today, valid_till=till, description='Use BBPIZZA.', is_featured=False,
        )
        ensure_deal(
            dhamaka, title='15% off above 249', badge='15% OFF', offer=dhamaka15,
            discount_value=Decimal('15'), min_order_value=Decimal('249'),
            valid_from=today, valid_till=till, description='Use DHAMAKA15.',
        )
        ensure_deal(
            dhamaka, title='BOGO Masala Dosa', badge='B1G1 DOSA', offer=dosa_bogo,
            discount_value=Decimal('100'), valid_from=today, valid_till=till,
            description='Use DOSA2FOR1.', is_featured=False,
        )

    print('Offers ready:')
    for restaurant in (spice, burger, dhamaka):
        offers = list(
            Offer.objects.filter(restaurant=restaurant, is_active=True, show_on_page=True)
            .values_list('code', 'type')
        )
        deals = RestaurantDeal.objects.filter(restaurant=restaurant, is_active=True).count()
        print(f'  {restaurant.name}: {offers} + {deals} deals')


if __name__ == '__main__':
    main()
