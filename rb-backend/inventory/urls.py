from django.urls import path

from inventory.views import (
    InventoryCategoryDetailView,
    InventoryCategoryListCreateView,
    InventoryDashboardView,
    InventoryItemDetailView,
    InventoryItemListCreateView,
    LowStockAlertListView,
    LowStockAlertResolveView,
    MenuItemIngredientView,
    PurchaseRequestDetailView,
    PurchaseRequestListCreateView,
    StockTransactionListCreateView,
)

urlpatterns = [
    path('dashboard/', InventoryDashboardView.as_view()),
    path('categories/', InventoryCategoryListCreateView.as_view()),
    path('categories/<int:pk>/', InventoryCategoryDetailView.as_view()),
    path('items/', InventoryItemListCreateView.as_view()),
    path('items/<int:pk>/', InventoryItemDetailView.as_view()),
    path('ingredients/', MenuItemIngredientView.as_view()),
    path('transactions/', StockTransactionListCreateView.as_view()),
    path('purchase-requests/', PurchaseRequestListCreateView.as_view()),
    path('purchase-requests/<int:pk>/', PurchaseRequestDetailView.as_view()),
    path('alerts/', LowStockAlertListView.as_view()),
    path('alerts/<int:pk>/resolve/', LowStockAlertResolveView.as_view()),
]
