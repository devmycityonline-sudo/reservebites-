from django.urls import path

from public_api.views import (
    PublicBranchMenuItemLabelsView,
    PublicBranchMenuView,
    PublicMarqueeCategoryListView,
    PublicMenuItemDiscoverView,
    PublicMenuItemSearchView,
    PublicNearbyRestaurantsView,
    PublicRestaurantDetailView,
    PublicRestaurantListView,
    PublicRestaurantReviewsView,
    PublicSearchSuggestionsView,
)

urlpatterns = [
    path('home/nearby-restaurants/', PublicNearbyRestaurantsView.as_view(), name='public-home-nearby-restaurants'),
    path('home/marquee-categories/', PublicMarqueeCategoryListView.as_view(), name='public-home-marquee-categories'),
    path('search/suggestions/', PublicSearchSuggestionsView.as_view(), name='public-search-suggestions'),
    path('menu-items/discover/', PublicMenuItemDiscoverView.as_view(), name='public-menu-item-discover'),
    path('menu-items/search/', PublicMenuItemSearchView.as_view(), name='public-menu-item-search'),
    path('restaurants/', PublicRestaurantListView.as_view(), name='public-restaurant-list'),
    path('restaurants/<int:restaurant_id>/reviews/', PublicRestaurantReviewsView.as_view(), name='public-restaurant-reviews'),
    path('restaurants/<slug:slug>/', PublicRestaurantDetailView.as_view(), name='public-restaurant-detail'),
    path('branches/<int:branch_id>/menu/', PublicBranchMenuView.as_view(), name='public-branch-menu'),
    path(
        'branches/<int:branch_id>/menu-item-labels/',
        PublicBranchMenuItemLabelsView.as_view(),
        name='public-branch-menu-item-labels',
    ),
]
