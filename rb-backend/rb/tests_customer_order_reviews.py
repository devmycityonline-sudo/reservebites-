from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from rb.models import Branch, Restaurant, User
from rb.order_models import Order, RestaurantReview
from rb.tests_takeaway import TakeawayOrderTestMixin

UserModel = get_user_model()


class CustomerOrderReviewTests(TakeawayOrderTestMixin, APITestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='review-order-owner',
            email='review-order-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Branch Owner',
        )
        self.customer = UserModel.objects.create_user(
            username='review-order-customer',
            email='review-order-customer@example.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
            full_name='Review Customer',
            phone='9999999991',
        )
        self.other_customer = UserModel.objects.create_user(
            username='review-order-other',
            email='review-order-other@example.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
            full_name='Other Customer',
        )
        self.restaurant = Restaurant.objects.create(
            name='Review Order Place',
            slug='review-order-place',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='review-order-main',
            address_line1='Road 1',
            city='Ahmedabad',
            state='Gujarat',
            pincode='380001',
            is_primary=True,
            is_active=True,
            accepts_takeaway=True,
        )
        self.menu_item = self._create_menu_item(self.branch)

        customer_token = RefreshToken.for_user(self.customer)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {customer_token.access_token}')

        other_token = RefreshToken.for_user(self.other_customer)
        self.other_client = APIClient()
        self.other_client.credentials(HTTP_AUTHORIZATION=f'Bearer {other_token.access_token}')

        self.create_url = '/api/orders/takeaway/'

    def _place_order(self, **overrides):
        payload = self._order_payload(self.branch, self.menu_item, **overrides)
        return self.client.post(self.create_url, payload, format='json')

    def _completed_order(self):
        response = self._place_order()
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        order = Order.objects.get(pk=response.data['data']['id'])
        order.status = Order.Status.COMPLETED
        order.save(update_fields=['status'])
        return order

    def _review_url(self, order_id):
        return f'/api/orders/my/{order_id}/review/'

    def test_submit_review_on_eligible_order(self):
        order = self._completed_order()
        response = self.client.post(
            self._review_url(order.id),
            {'rating': 5, 'comment': 'Great food!'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(response.data['success'])
        data = response.data['data']
        self.assertEqual(data['rating'], 5)
        self.assertEqual(data['comment'], 'Great food!')
        self.assertTrue(data['has_review'])

        review = RestaurantReview.objects.get(order_id=order.id)
        self.assertEqual(review.restaurant_id, order.restaurant_id)
        self.assertEqual(review.branch_id, order.branch_id)
        self.assertEqual(review.customer_id, self.customer.id)
        self.assertEqual(review.rating, 5)
        self.assertEqual(review.owner_reply, '')

    def test_submit_review_on_ineligible_status(self):
        response = self._place_order()
        order_id = response.data['data']['id']
        submit = self.client.post(self._review_url(order_id), {'rating': 4}, format='json')
        self.assertEqual(submit.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(RestaurantReview.objects.filter(order_id=order_id).exists())

    def test_submit_review_on_someone_elses_order(self):
        order = self._completed_order()
        response = self.other_client.post(self._review_url(order.id), {'rating': 3}, format='json')
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertFalse(RestaurantReview.objects.filter(order_id=order.id).exists())

    def test_submit_duplicate_review_returns_409(self):
        order = self._completed_order()
        first = self.client.post(self._review_url(order.id), {'rating': 5}, format='json')
        self.assertEqual(first.status_code, status.HTTP_201_CREATED)
        second = self.client.post(
            self._review_url(order.id),
            {'rating': 4, 'comment': 'Again'},
            format='json',
        )
        self.assertEqual(second.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(RestaurantReview.objects.filter(order_id=order.id).count(), 1)

    def test_submit_invalid_rating_returns_400(self):
        order = self._completed_order()
        for bad_rating in (0, 6, -1):
            response = self.client.post(
                self._review_url(order.id),
                {'rating': bad_rating},
                format='json',
            )
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST, bad_rating)
        self.assertFalse(RestaurantReview.objects.filter(order_id=order.id).exists())

    def test_has_review_on_list_and_detail(self):
        order = self._completed_order()

        list_before = self.client.get('/api/orders/my/')
        self.assertEqual(list_before.status_code, status.HTTP_200_OK)
        row = next(r for r in list_before.data['data']['results'] if r['id'] == order.id)
        self.assertFalse(row['has_review'])
        self.assertIsNone(row['review_rating'])

        detail_before = self.client.get(f'/api/orders/my/{order.id}/')
        self.assertFalse(detail_before.data['data']['has_review'])

        submit = self.client.post(
            self._review_url(order.id),
            {'rating': 4, 'comment': 'Nice'},
            format='json',
        )
        self.assertEqual(submit.status_code, status.HTTP_201_CREATED)

        list_after = self.client.get('/api/orders/my/')
        row_after = next(r for r in list_after.data['data']['results'] if r['id'] == order.id)
        self.assertTrue(row_after['has_review'])
        self.assertEqual(row_after['review_rating'], 4)

        detail_after = self.client.get(f'/api/orders/my/{order.id}/')
        self.assertTrue(detail_after.data['data']['has_review'])
        self.assertEqual(detail_after.data['data']['review_rating'], 4)

    def test_delivered_status_is_eligible(self):
        response = self._place_order()
        order = Order.objects.get(pk=response.data['data']['id'])
        order.status = Order.Status.DELIVERED
        order.save(update_fields=['status'])
        submit = self.client.post(
            self._review_url(order.id),
            {'rating': 3},
            format='json',
        )
        self.assertEqual(submit.status_code, status.HTTP_201_CREATED)
