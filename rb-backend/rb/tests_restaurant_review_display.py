from django.contrib.auth import get_user_model
from rest_framework.test import APIClient, APITestCase

from rb.models import Branch, Restaurant
from rb.order_models import RestaurantReview

User = get_user_model()


class RestaurantReviewDisplayTests(APITestCase):
    def setUp(self):
        self.client = APIClient()
        self.owner = User.objects.create_user(
            username='review-display-owner',
            email='review-display-owner@example.com',
            password='pass12345',
            role='restaurant_owner',
        )
        self.customer_a = User.objects.create_user(
            username='review-display-a',
            email='review-display-a@example.com',
            password='pass12345',
            role='customer',
            full_name='Alice Reviewer',
        )
        self.customer_b = User.objects.create_user(
            username='review-display-b',
            email='review-display-b@example.com',
            password='pass12345',
            role='customer',
            full_name='Bob Reviewer',
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Rated Kitchen',
            slug='rated-kitchen',
            is_active=True,
            approval_status='approved',
            city='Mumbai',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='rated-main',
            city='Mumbai',
            is_active=True,
            is_primary=True,
        )
        self.other_branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Second',
            branch_code='rated-second',
            city='Mumbai',
            is_active=True,
        )

    def _create_review(self, *, customer, rating, comment='', branch=None):
        return RestaurantReview.objects.create(
            restaurant=self.restaurant,
            branch=branch or self.branch,
            customer=customer,
            customer_name=customer.full_name,
            rating=rating,
            comment=comment,
        )

    def test_public_list_returns_null_avg_when_no_reviews(self):
        response = self.client.get('/api/public/restaurants/')
        self.assertEqual(response.status_code, 200)
        row = next(item for item in response.data['results'] if item['slug'] == 'rated-kitchen')
        self.assertIsNone(row['avg_rating'])
        self.assertEqual(row['review_count'], 0)

    def test_public_list_returns_real_average_and_count(self):
        self._create_review(customer=self.customer_a, rating=4)
        self._create_review(customer=self.customer_b, rating=5, comment='Loved it')

        response = self.client.get('/api/public/restaurants/')
        self.assertEqual(response.status_code, 200)
        row = next(item for item in response.data['results'] if item['branch_id'] == self.branch.id)
        self.assertEqual(row['avg_rating'], 4.5)
        self.assertEqual(row['review_count'], 2)

    def test_public_detail_returns_real_average_and_count(self):
        self._create_review(customer=self.customer_a, rating=3)
        self._create_review(customer=self.customer_b, rating=5)

        response = self.client.get('/api/public/restaurants/rated-kitchen/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['avg_rating'], 4.0)
        self.assertEqual(response.data['review_count'], 2)

    def test_public_reviews_list_endpoint(self):
        self._create_review(customer=self.customer_a, rating=5, comment='Excellent')
        self._create_review(
            customer=self.customer_b,
            rating=4,
            comment='Good',
            branch=self.other_branch,
        )

        response = self.client.get(f'/api/public/restaurants/{self.restaurant.id}/reviews/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['review_count'], 2)
        self.assertEqual(response.data['avg_rating'], 4.5)
        self.assertEqual(len(response.data['results']), 2)
        self.assertEqual(response.data['results'][0]['customer_name'], 'Bob Reviewer')

        branch_response = self.client.get(
            f'/api/public/restaurants/{self.restaurant.id}/reviews/',
            {'branch_id': self.branch.id},
        )
        self.assertEqual(branch_response.status_code, 200)
        self.assertEqual(branch_response.data['review_count'], 1)
        self.assertEqual(branch_response.data['avg_rating'], 5.0)

    def test_public_reviews_include_owner_reply_when_present(self):
        from django.utils import timezone

        review = self._create_review(
            customer=self.customer_a,
            rating=5,
            comment='Great food',
        )
        review.owner_reply = 'Thanks for sharing your thoughts'
        review.owner_replied_at = timezone.now()
        review.save(update_fields=['owner_reply', 'owner_replied_at'])

        response = self.client.get(f'/api/public/restaurants/{self.restaurant.id}/reviews/')
        self.assertEqual(response.status_code, 200)
        row = next(item for item in response.data['results'] if item['id'] == review.id)
        self.assertEqual(row['owner_reply'], 'Thanks for sharing your thoughts')
        self.assertIsNotNone(row.get('owner_replied_at'))

    def test_public_reviews_omit_owner_reply_when_empty(self):
        review = self._create_review(customer=self.customer_a, rating=4, comment='Nice')
        response = self.client.get(f'/api/public/restaurants/{self.restaurant.id}/reviews/')
        self.assertEqual(response.status_code, 200)
        row = next(item for item in response.data['results'] if item['id'] == review.id)
        self.assertNotIn('owner_reply', row)
        self.assertNotIn('owner_replied_at', row)

    def test_public_reviews_list_empty(self):
        response = self.client.get(f'/api/public/restaurants/{self.restaurant.id}/reviews/')
        self.assertEqual(response.status_code, 200)
        self.assertIsNone(response.data['avg_rating'])
        self.assertEqual(response.data['review_count'], 0)
        self.assertEqual(response.data['results'], [])
