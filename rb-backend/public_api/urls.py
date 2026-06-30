from django.urls import path

from public_api.views import (
    PublicBranchMenuView,
    PublicRestaurantDetailView,
    PublicRestaurantListView,
)

urlpatterns = [
    path('restaurants/', PublicRestaurantListView.as_view(), name='public-restaurant-list'),
    path('restaurants/<slug:slug>/', PublicRestaurantDetailView.as_view(), name='public-restaurant-detail'),
    path('branches/<int:branch_id>/menu/', PublicBranchMenuView.as_view(), name='public-branch-menu'),
]
