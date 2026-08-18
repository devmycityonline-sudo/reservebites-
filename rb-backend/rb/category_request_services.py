from __future__ import annotations

from django.db import transaction
from django.utils import timezone

from menu.banned_words import contains_banned_word
from menu.platform_category_utils import get_or_create_platform_menu_category
from rb.models import CategoryRequest, FoodCategory, Notification, User
from rb.tax_models import TaxCategory, is_menu_assignable_tax_category


def _clean_requested_name(name: str) -> str:
    cleaned = (name or '').strip()
    if not cleaned:
        raise ValueError('Category name is required.')
    if contains_banned_word(cleaned):
        raise ValueError('Category name contains inappropriate content.')
    return cleaned


def notify_super_admins_of_category_request(category_request: CategoryRequest) -> None:
    branch_label = category_request.branch.name
    restaurant_name = category_request.restaurant.name
    message = (
        f'{restaurant_name} ({branch_label}) requested platform category '
        f'"{category_request.requested_name}".'
    )
    for admin_user in User.objects.filter(role=User.Role.SUPER_ADMIN):
        Notification.objects.create(
            user=admin_user,
            type=Notification.NotificationType.NEW_CATEGORY_REQUEST,
            title='New category request',
            message=message,
            redirect_url='/admin/categories?tab=requests',
        )


def notify_requester_of_category_decision(
    category_request: CategoryRequest,
    *,
    approved: bool,
) -> None:
    if approved:
        notification_type = Notification.NotificationType.CATEGORY_REQUEST_APPROVED
        title = 'Category request approved'
        message = (
            f'Your request for "{category_request.requested_name}" was approved. '
            f'The category is now available on your menu.'
        )
    else:
        notification_type = Notification.NotificationType.CATEGORY_REQUEST_REJECTED
        title = 'Category request rejected'
        reason = (category_request.admin_note or '').strip()
        message = f'Your request for "{category_request.requested_name}" was rejected.'
        if reason:
            message = f'{message} Reason: {reason}'

    Notification.objects.create(
        user=category_request.requested_by,
        type=notification_type,
        title=title,
        message=message,
        redirect_url='/restaurant-panel/menu',
    )


def get_or_create_food_category_for_request(
    *,
    requested_name: str,
    tax_category: TaxCategory | None,
) -> tuple[FoodCategory, bool]:
    cleaned_name = _clean_requested_name(requested_name)
    existing = FoodCategory.objects.filter(name__iexact=cleaned_name).first()
    if existing is not None:
        if tax_category is not None and existing.default_tax_category_id != tax_category.id:
            existing.default_tax_category = tax_category
            existing.save(update_fields=['default_tax_category', 'updated_at'])
        return existing, False

    return FoodCategory.objects.create(
        name=cleaned_name,
        default_tax_category=tax_category,
    ), True


@transaction.atomic
def approve_category_request(
    category_request: CategoryRequest,
    *,
    reviewed_by: User,
    tax_category: TaxCategory | None = None,
) -> CategoryRequest:
    if category_request.status != CategoryRequest.Status.PENDING:
        raise ValueError('Only pending requests can be approved.')

    if tax_category is not None and not is_menu_assignable_tax_category(tax_category):
        raise ValueError('Only food or beverage tax categories can be assigned here.')

    food_category, _created = get_or_create_food_category_for_request(
        requested_name=category_request.requested_name,
        tax_category=tax_category,
    )
    get_or_create_platform_menu_category(
        branch=category_request.branch,
        food_category=food_category,
        is_active=True,
    )

    now = timezone.now()
    category_request.status = CategoryRequest.Status.APPROVED
    category_request.resulting_food_category = food_category
    category_request.reviewed_by = reviewed_by
    category_request.reviewed_at = now
    category_request.save(
        update_fields=[
            'status',
            'resulting_food_category',
            'reviewed_by',
            'reviewed_at',
            'updated_at',
        ]
    )
    notify_requester_of_category_decision(category_request, approved=True)
    return category_request


@transaction.atomic
def reject_category_request(
    category_request: CategoryRequest,
    *,
    reviewed_by: User,
    admin_note: str,
) -> CategoryRequest:
    if category_request.status != CategoryRequest.Status.PENDING:
        raise ValueError('Only pending requests can be rejected.')

    note = (admin_note or '').strip()
    if not note:
        raise ValueError('A rejection reason is required.')

    now = timezone.now()
    category_request.status = CategoryRequest.Status.REJECTED
    category_request.admin_note = note
    category_request.reviewed_by = reviewed_by
    category_request.reviewed_at = now
    category_request.save(
        update_fields=['status', 'admin_note', 'reviewed_by', 'reviewed_at', 'updated_at']
    )
    notify_requester_of_category_decision(category_request, approved=False)
    return category_request
