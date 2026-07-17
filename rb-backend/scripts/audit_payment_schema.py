"""One-off audit script for payment schema / migration state."""
import os
import sys

import django

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'rb_backend.settings')
django.setup()

from django.db import connection
from django.db.models import Count

from rb.order_models import Cart, CartItem, CustomerCheckoutPaymentSession, Order


def main():
    tables = connection.introspection.table_names()
    print('=== TABLE EXISTS ===')
    for name in ('customer_checkout_payment_sessions', 'orders', 'carts', 'cart_items'):
        print(f'{name}: {name in tables}')

    print('\n=== CustomerCheckoutPaymentSession columns ===')
    with connection.cursor() as cursor:
        cursor.execute('DESCRIBE customer_checkout_payment_sessions')
        for row in cursor.fetchall():
            print(row[0], row[1])

    print('\n=== Order payment columns ===')
    with connection.cursor() as cursor:
        cursor.execute('DESCRIBE orders')
        for row in cursor.fetchall():
            if row[0] in ('payment_status', 'payment_method'):
                print(row[0], row[1])

    print('\n=== Sessions by status ===')
    for row in CustomerCheckoutPaymentSession.objects.values('status').annotate(n=Count('id')).order_by('status'):
        print(dict(row))

    print('\n=== Sessions by order_type ===')
    for row in CustomerCheckoutPaymentSession.objects.values('order_type').annotate(n=Count('id')).order_by('order_type'):
        print(dict(row))

    print('\n=== Orders by payment_status ===')
    for row in Order.objects.values('payment_status').annotate(n=Count('id')).order_by('payment_status'):
        print(dict(row))

    total_sessions = CustomerCheckoutPaymentSession.objects.count()
    pending = CustomerCheckoutPaymentSession.objects.filter(status='pending').count()
    expired = CustomerCheckoutPaymentSession.objects.filter(status='expired').count()
    failed = CustomerCheckoutPaymentSession.objects.filter(status='failed').count()
    paid = CustomerCheckoutPaymentSession.objects.filter(status='paid').count()
    pending_no_order = CustomerCheckoutPaymentSession.objects.filter(status='pending', order__isnull=True).count()
    paid_without_order = CustomerCheckoutPaymentSession.objects.filter(
        status='paid', order__isnull=True
    ).count()

    print('\n=== Session totals ===')
    print(f'total_sessions={total_sessions}')
    print(f'pending={pending}, expired={expired}, failed={failed}, paid={paid}')
    print(f'pending_without_order={pending_no_order}')
    print(f'paid_without_order={paid_without_order}')

    print('\n=== Cart FK sanity ===')
    print(f'cart_items_with_null_cart={CartItem.objects.filter(cart__isnull=True).count()}')
    print(f'carts_with_null_user={Cart.objects.filter(user__isnull=True).count()}')
    print(f'total_carts={Cart.objects.count()}, total_cart_items={CartItem.objects.count()}')


if __name__ == '__main__':
    main()
