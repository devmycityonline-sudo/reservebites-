from django.urls import path

from public_api.views import (
    PublicBranchMenuView,
    PublicRestaurantDetailView,
    PublicRestaurantListView,
    PublicRestaurantReviewsView,
    PublicSearchSuggestionsView,
)

urlpatterns = [
    path('search/suggestions/', PublicSearchSuggestionsView.as_view(), name='public-search-suggestions'),
    path('restaurants/', PublicRestaurantListView.as_view(), name='public-restaurant-list'),
    path('restaurants/<int:restaurant_id>/reviews/', PublicRestaurantReviewsView.as_view(), name='public-restaurant-reviews'),
    path('restaurants/<slug:slug>/', PublicRestaurantDetailView.as_view(), name='public-restaurant-detail'),
    path('branches/<int:branch_id>/menu/', PublicBranchMenuView.as_view(), name='public-branch-menu'),
]
