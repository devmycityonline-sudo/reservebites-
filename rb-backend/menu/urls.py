from django.urls import path, re_path

from menu.views import (
    AddOnGroupDetailView,
    AddOnGroupListCreateView,
    AddOnOptionDetailView,
    AddOnOptionListCreateView,
    MenuCategoryAllListView,
    MenuCategoryDetailView,
    MenuCategoryDisableView,
    MenuCategoryEnableView,
    MenuCategoryListCreateView,
    MenuCategoryReorderView,
    MenuBranchImportView,
    MenuCategoryToggleView,
    MenuItemDetailView,
    MenuItemImageUploadView,
    MenuItemListCreateView,
    MenuItemToggleAvailabilityView,
    MenuItemVariantDetailView,
    MenuItemVariantListCreateView,
)

urlpatterns = [
    path('categories/all/', MenuCategoryAllListView.as_view()),
    path('branches/<int:branch_id>/categories/', MenuCategoryListCreateView.as_view()),
    re_path(
        r'^branches/(?P<branch_id>\d+)/categories/toggle/?$',
        MenuCategoryToggleView.as_view(),
    ),
    path('branches/<int:branch_id>/categories/reorder/', MenuCategoryReorderView.as_view()),
    path('branches/<int:branch_id>/import-menu/', MenuBranchImportView.as_view()),
    path('branches/<int:branch_id>/categories/<int:pk>/disable/', MenuCategoryDisableView.as_view()),
    path('branches/<int:branch_id>/categories/<int:pk>/enable/', MenuCategoryEnableView.as_view()),
    path('branches/<int:branch_id>/categories/<int:pk>/', MenuCategoryDetailView.as_view()),
    path('branches/<int:branch_id>/items/upload-image/', MenuItemImageUploadView.as_view()),
    path('branches/<int:branch_id>/items/', MenuItemListCreateView.as_view()),
    path('branches/<int:branch_id>/items/<int:pk>/', MenuItemDetailView.as_view()),
    path(
        'branches/<int:branch_id>/items/<int:pk>/toggle_availability/',
        MenuItemToggleAvailabilityView.as_view(),
    ),
    path('items/<int:item_id>/variants/', MenuItemVariantListCreateView.as_view()),
    path('items/<int:item_id>/variants/<int:pk>/', MenuItemVariantDetailView.as_view()),
    path('items/<int:item_id>/addon-groups/', AddOnGroupListCreateView.as_view()),
    path('items/<int:item_id>/addon-groups/<int:pk>/', AddOnGroupDetailView.as_view()),
    path('addon-groups/<int:group_id>/options/', AddOnOptionListCreateView.as_view()),
    path('addon-groups/<int:group_id>/options/<int:pk>/', AddOnOptionDetailView.as_view()),
]
