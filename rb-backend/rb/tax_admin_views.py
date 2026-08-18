"""Admin Platform GST tax category management APIs."""

from __future__ import annotations

from decimal import Decimal

from django.db.models import Count
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework.permissions import BasePermission, IsAuthenticated
from rest_framework.views import APIView

from menu.models import MenuItem, MenuItemVariant
from rb.admin_permissions import user_has_admin_permission
from rb.models import FoodCategory, FoodItem, User
from rb.tax_engine import get_active_tax_version
from rb.tax_models import (
    MENU_ASSIGNABLE_APPLIES_TO,
    PlatformTaxSetting,
    TaxCategory,
    TaxCategoryAuditLog,
    TaxCategoryVersion,
    is_menu_assignable_tax_category,
)
from rb.tax_services import write_tax_audit
from rb.utils import error_response, success_response, validation_error_response


class TaxAdminPermission(BasePermission):
    """super_admin, tax.manage, or settings.manage."""

    message = 'Permission required: tax.manage'

    def has_permission(self, request, view):
        user = request.user
        if not user or not user.is_authenticated:
            return False
        if user.role == User.Role.SUPER_ADMIN:
            return True
        return user_has_admin_permission(user, 'tax.manage') or user_has_admin_permission(
            user, 'settings.manage'
        )

def _serialize_category(cat: TaxCategory, as_of=None):
    version = get_active_tax_version(cat.id, as_of=as_of or timezone.now())
    return {
        'id': cat.id,
        'name': cat.name,
        'hsn_sac_code': cat.hsn_sac_code,
        'applies_to': cat.applies_to,
        'is_active': cat.is_active,
        'is_system': cat.is_system,
        'active_version': _serialize_version(version) if version else None,
        'menu_item_count': getattr(cat, 'menu_item_count', None),
    }


def _serialize_version(v: TaxCategoryVersion | None):
    if not v:
        return None
    return {
        'id': v.id,
        'tax_category_id': v.tax_category_id,
        'cgst_percent': str(v.cgst_percent),
        'sgst_percent': str(v.sgst_percent),
        'igst_percent': str(v.igst_percent),
        'cess_percent': str(v.cess_percent),
        'effective_from': v.effective_from.isoformat(),
        'effective_to': v.effective_to.isoformat() if v.effective_to else None,
        'first_used_at': v.first_used_at.isoformat() if v.first_used_at else None,
        'rates_locked': bool(v.first_used_at and v.effective_from <= timezone.now()),
    }


def _tax_category_delete_blockers(cat: TaxCategory) -> list[str]:
    """Return human-readable blockers for deleting a tax category."""
    blockers: list[str] = []
    if cat.is_system:
        blockers.append('System tax categories cannot be deleted.')

    food_category_count = FoodCategory.objects.filter(default_tax_category_id=cat.id).count()
    if food_category_count:
        blockers.append(f'{food_category_count} platform food categor(ies) use this as default tax.')

    food_item_count = FoodItem.objects.filter(tax_category_id=cat.id).count()
    if food_item_count:
        blockers.append(f'{food_item_count} catalog food item(s) use this as tax override.')

    menu_item_count = MenuItem.objects.filter(tax_category_id=cat.id).count()
    if menu_item_count:
        blockers.append(f'{menu_item_count} menu item(s) use this as tax category.')

    variant_count = MenuItemVariant.objects.filter(tax_category_id=cat.id).count()
    if variant_count:
        blockers.append(f'{variant_count} menu item variant(s) use this as tax override.')

    if PlatformTaxSetting.objects.filter(default_tax_category_id=cat.id).exists():
        blockers.append('Platform default GST setting references this category.')

    return blockers


class TaxCategoryListCreateView(APIView):
    permission_classes = [IsAuthenticated, TaxAdminPermission]

    def get(self, request):
        qs = TaxCategory.objects.annotate(menu_item_count=Count('menu_items')).order_by('name')
        assignable = (request.query_params.get('assignable') or '').strip().lower()
        if assignable in ('menu', 'food'):
            qs = qs.filter(applies_to__in=MENU_ASSIGNABLE_APPLIES_TO)
        return success_response([_serialize_category(c) for c in qs])

    def post(self, request):
        name = (request.data.get('name') or '').strip()
        if not name:
            return validation_error_response({'name': 'Required'})
        cat = TaxCategory.objects.create(
            name=name,
            hsn_sac_code=(request.data.get('hsn_sac_code') or '').strip(),
            applies_to=request.data.get('applies_to') or TaxCategory.AppliesTo.FOOD,
            is_active=bool(request.data.get('is_active', True)),
        )
        write_tax_audit(
            tax_category=cat,
            action='create',
            new_value=_serialize_category(cat),
            admin=request.user,
        )
        return success_response(_serialize_category(cat), status=201)


class TaxCategoryDetailView(APIView):
    permission_classes = [IsAuthenticated, TaxAdminPermission]

    def patch(self, request, pk):
        cat = TaxCategory.objects.filter(pk=pk).first()
        if not cat:
            return error_response('Not found', 404)
        old = _serialize_category(cat)
        if 'name' in request.data:
            cat.name = (request.data.get('name') or cat.name).strip()
        if 'hsn_sac_code' in request.data:
            cat.hsn_sac_code = (request.data.get('hsn_sac_code') or '').strip()
        if 'applies_to' in request.data:
            cat.applies_to = request.data['applies_to']
        if 'is_active' in request.data:
            cat.is_active = bool(request.data['is_active'])
            action = 'activate' if cat.is_active else 'deactivate'
        else:
            action = 'update'
        cat.save()
        new_payload = _serialize_category(cat)
        write_tax_audit(
            tax_category=cat,
            action=action,
            old_value=old,
            new_value=new_payload,
            admin=request.user,
        )
        # Deactivation fails closed at checkout — warn if menu items still point here.
        if action == 'deactivate':
            in_use = MenuItem.objects.filter(tax_category_id=cat.id).count()
            if in_use:
                new_payload['warning'] = (
                    f'{in_use} menu item(s) currently use this category. '
                    'Checkout will fail for those items until they are remapped '
                    'or this category is reactivated.'
                )
                new_payload['menu_items_in_use'] = in_use
        return success_response(new_payload)

    def delete(self, request, pk):
        cat = TaxCategory.objects.filter(pk=pk).first()
        if not cat:
            return error_response('Not found', 404)

        blockers = _tax_category_delete_blockers(cat)
        if blockers:
            message = ' '.join(blockers)
            return error_response(message, 409)

        old = _serialize_category(cat)
        cat.delete()
        write_tax_audit(
            tax_category=None,
            action=TaxCategoryAuditLog.Action.UPDATE,
            old_value=old,
            new_value=None,
            admin=request.user,
        )
        return success_response({'deleted': True, 'id': pk})


class TaxCategoryVersionListCreateView(APIView):
    permission_classes = [IsAuthenticated, TaxAdminPermission]

    def get(self, request, category_id):
        qs = TaxCategoryVersion.objects.filter(tax_category_id=category_id).order_by('-effective_from')
        return success_response([_serialize_version(v) for v in qs])

    def post(self, request, category_id):
        cat = TaxCategory.objects.filter(pk=category_id).first()
        if not cat:
            return error_response('Category not found', 404)
        effective_from = parse_datetime(request.data.get('effective_from') or '')
        if effective_from is None:
            return validation_error_response({'effective_from': 'Valid ISO datetime required'})
        if timezone.is_naive(effective_from):
            effective_from = timezone.make_aware(effective_from)

        # Close previous open-ended version if needed
        previous = (
            TaxCategoryVersion.objects.filter(
                tax_category=cat,
                effective_to__isnull=True,
            )
            .order_by('-effective_from')
            .first()
        )
        if previous and previous.effective_from < effective_from:
            previous.effective_to = effective_from
            previous.save(update_fields=['effective_to'])

        try:
            version = TaxCategoryVersion(
                tax_category=cat,
                cgst_percent=Decimal(str(request.data.get('cgst_percent', 0))),
                sgst_percent=Decimal(str(request.data.get('sgst_percent', 0))),
                igst_percent=Decimal(str(request.data.get('igst_percent', 0))),
                cess_percent=Decimal(str(request.data.get('cess_percent', 0))),
                effective_from=effective_from,
                effective_to=None,
                created_by=request.user,
            )
            version.save()
        except Exception as exc:
            return validation_error_response({'detail': str(exc)})

        write_tax_audit(
            tax_category=cat,
            action='version_create',
            new_value=_serialize_version(version),
            admin=request.user,
        )

        # Preview impact
        affected_items = MenuItem.objects.filter(tax_category=cat, is_active=True).count()
        restaurants = (
            MenuItem.objects.filter(tax_category=cat, is_active=True)
            .values('branch__restaurant_id')
            .distinct()
            .count()
        )
        return success_response(
            {
                'version': _serialize_version(version),
                'preview': {
                    'message': (
                        f'This will affect {affected_items} active menu items across '
                        f'{restaurants} restaurants starting {effective_from.isoformat()}.'
                    ),
                    'menu_item_count': affected_items,
                    'restaurant_count': restaurants,
                    'effective_from': effective_from.isoformat(),
                },
            },
            status=201,
        )


class TaxCategoryVersionDetailView(APIView):
    permission_classes = [IsAuthenticated, TaxAdminPermission]

    def patch(self, request, pk):
        version = TaxCategoryVersion.objects.select_related('tax_category').filter(pk=pk).first()
        if not version:
            return error_response('Not found', 404)
        if version.first_used_at and version.effective_from <= timezone.now():
            return error_response(
                'This rate version is locked (already used on orders). Create a new version instead.',
                400,
            )
        old = _serialize_version(version)
        for field in ('cgst_percent', 'sgst_percent', 'igst_percent', 'cess_percent'):
            if field in request.data:
                setattr(version, field, Decimal(str(request.data[field])))
        if 'effective_from' in request.data:
            effective_from = parse_datetime(request.data.get('effective_from') or '')
            if effective_from and timezone.is_naive(effective_from):
                effective_from = timezone.make_aware(effective_from)
            if effective_from:
                version.effective_from = effective_from
        try:
            version.save()
        except Exception as exc:
            return validation_error_response({'detail': str(exc)})
        write_tax_audit(
            tax_category=version.tax_category,
            action='version_update',
            old_value=old,
            new_value=_serialize_version(version),
            admin=request.user,
        )
        return success_response(_serialize_version(version))


class FoodCategoryTaxMappingView(APIView):
    permission_classes = [IsAuthenticated, TaxAdminPermission]

    def get(self, request):
        rows = []
        for fc in FoodCategory.objects.select_related('default_tax_category').order_by('name'):
            rows.append(
                {
                    'id': fc.id,
                    'name': fc.name,
                    'default_tax_category_id': fc.default_tax_category_id,
                    'default_tax_category_name': (
                        fc.default_tax_category.name if fc.default_tax_category_id else None
                    ),
                }
            )
        return success_response(rows)

    def patch(self, request, pk):
        fc = FoodCategory.objects.filter(pk=pk).first()
        if not fc:
            return error_response('Not found', 404)
        tax_id = request.data.get('default_tax_category_id')
        old = {'default_tax_category_id': fc.default_tax_category_id}
        if tax_id is None:
            fc.default_tax_category = None
        else:
            cat = TaxCategory.objects.filter(pk=tax_id, is_active=True).first()
            if not cat:
                return validation_error_response({'default_tax_category_id': 'Invalid'})
            if not is_menu_assignable_tax_category(cat):
                return validation_error_response(
                    {
                        'default_tax_category_id': (
                            'Only food or beverage tax categories can be assigned here.'
                        )
                    }
                )
            fc.default_tax_category = cat
        fc.save(update_fields=['default_tax_category'])
        write_tax_audit(
            tax_category=fc.default_tax_category,
            action='mapping_update',
            old_value=old,
            new_value={
                'food_category_id': fc.id,
                'default_tax_category_id': fc.default_tax_category_id,
            },
            admin=request.user,
        )
        # Optionally re-lock active items under this platform category
        if request.data.get('propagate_to_menu_items'):
            MenuItem.objects.filter(
                category__food_category_id=fc.id,
                tax_category_locked=True,
            ).update(tax_category_id=fc.default_tax_category_id)
        return success_response(
            {
                'id': fc.id,
                'name': fc.name,
                'default_tax_category_id': fc.default_tax_category_id,
            }
        )


class TaxCollectedReportView(APIView):
    permission_classes = [IsAuthenticated, TaxAdminPermission]

    def get(self, request):
        """Group tax collected by category / restaurant / GSTIN / date for GSTR-style export."""
        import csv
        from io import StringIO

        from django.http import HttpResponse

        from rb.order_models import OrderItem
        from rb.order_models import Order as OrderModel
        from rb.tax_models import OrderFeeTaxLine

        date_from = request.query_params.get('from')
        date_to = request.query_params.get('to')
        gstin_filter = (request.query_params.get('gstin') or '').strip()
        liable_filter = (request.query_params.get('liable_entity') or '').strip().lower()

        item_qs = (
            OrderItem.objects.filter(
                tax_amount__gt=0,
                item_status=OrderItem.ItemStatus.ACTIVE,
            )
            .exclude(
                order__status__in={OrderModel.Status.CANCELLED, OrderModel.Status.REJECTED}
            )
            .select_related('tax_category', 'order', 'order__restaurant', 'order__branch')
        )
        fee_qs = (
            OrderFeeTaxLine.objects.filter(tax_amount__gt=0)
            .exclude(
                order__status__in={OrderModel.Status.CANCELLED, OrderModel.Status.REJECTED}
            )
            .select_related('tax_category', 'order', 'order__restaurant', 'order__branch')
        )
        if date_from:
            item_qs = item_qs.filter(order__created_at__date__gte=date_from)
            fee_qs = fee_qs.filter(order__created_at__date__gte=date_from)
        if date_to:
            item_qs = item_qs.filter(order__created_at__date__lte=date_to)
            fee_qs = fee_qs.filter(order__created_at__date__lte=date_to)
        if liable_filter in ('restaurant', 'platform'):
            item_qs = item_qs.filter(tax_liable_entity=liable_filter)
            fee_qs = fee_qs.filter(tax_liable_entity=liable_filter)

        def _gstin_for_item(item):
            order = item.order
            if getattr(item, 'tax_liable_entity', 'restaurant') == 'platform':
                return order.platform_gstin_snapshot or ''
            return order.restaurant_gstin_snapshot or ''

        def _gstin_for_fee(fee):
            return fee.gstin_snapshot or (
                fee.order.platform_gstin_snapshot
                if fee.tax_liable_entity == 'platform'
                else fee.order.restaurant_gstin_snapshot
            ) or ''

        rows = []
        for item in item_qs.iterator(chunk_size=500):
            gstin = _gstin_for_item(item)
            if gstin_filter and gstin != gstin_filter:
                continue
            order = item.order
            rows.append(
                {
                    'date': order.created_at.date().isoformat(),
                    'restaurant': order.restaurant.name,
                    'branch_id': order.branch_id,
                    'invoice_number': order.invoice_number,
                    'order_number': order.order_number,
                    'liable_entity': getattr(item, 'tax_liable_entity', 'restaurant') or 'restaurant',
                    'gstin': gstin,
                    'tax_category': item.tax_category.name if item.tax_category_id else '',
                    'tax_category_id': item.tax_category_id,
                    'hsn_sac': item.hsn_sac_code,
                    'taxable_value': item.taxable_value,
                    'cgst': item.cgst_amount,
                    'sgst': item.sgst_amount,
                    'igst': item.igst_amount,
                    'cess': item.cess_amount,
                    'tax_amount': item.tax_amount,
                    'line_type': 'item',
                }
            )
        for fee in fee_qs.iterator(chunk_size=500):
            gstin = _gstin_for_fee(fee)
            if gstin_filter and gstin != gstin_filter:
                continue
            order = fee.order
            rows.append(
                {
                    'date': order.created_at.date().isoformat(),
                    'restaurant': order.restaurant.name,
                    'branch_id': order.branch_id,
                    'invoice_number': order.invoice_number,
                    'order_number': order.order_number,
                    'liable_entity': fee.tax_liable_entity,
                    'gstin': gstin,
                    'tax_category': fee.tax_category.name if fee.tax_category_id else '',
                    'tax_category_id': fee.tax_category_id,
                    'hsn_sac': fee.hsn_sac_code,
                    'taxable_value': fee.taxable_value,
                    'cgst': fee.cgst_amount,
                    'sgst': fee.sgst_amount,
                    'igst': fee.igst_amount,
                    'cess': fee.cess_amount,
                    'tax_amount': fee.tax_amount,
                    'line_type': f'fee:{fee.fee_type}',
                }
            )

        if request.query_params.get('format') == 'csv':
            buf = StringIO()
            writer = csv.writer(buf)
            writer.writerow(
                [
                    'date',
                    'restaurant',
                    'branch_id',
                    'invoice_number',
                    'order_number',
                    'liable_entity',
                    'gstin',
                    'line_type',
                    'tax_category',
                    'hsn_sac',
                    'taxable_value',
                    'cgst',
                    'sgst',
                    'igst',
                    'cess',
                    'tax_amount',
                ]
            )
            for row in rows:
                writer.writerow(
                    [
                        row['date'],
                        row['restaurant'],
                        row['branch_id'],
                        row['invoice_number'],
                        row['order_number'],
                        row['liable_entity'],
                        row['gstin'],
                        row['line_type'],
                        row['tax_category'],
                        row['hsn_sac'],
                        row['taxable_value'],
                        row['cgst'],
                        row['sgst'],
                        row['igst'],
                        row['cess'],
                        row['tax_amount'],
                    ]
                )
            resp = HttpResponse(buf.getvalue(), content_type='text/csv')
            resp['Content-Disposition'] = 'attachment; filename="tax_collected_report.csv"'
            return resp

        by_gstin = {}
        by_category = {}
        for row in rows:
            gkey = row['gstin'] or '(blank)'
            g = by_gstin.setdefault(
                gkey,
                {
                    'gstin': row['gstin'],
                    'liable_entity': row['liable_entity'],
                    'taxable_value': Decimal('0'),
                    'cgst_amount': Decimal('0'),
                    'sgst_amount': Decimal('0'),
                    'igst_amount': Decimal('0'),
                    'cess_amount': Decimal('0'),
                    'tax_amount': Decimal('0'),
                    'line_count': 0,
                },
            )
            g['taxable_value'] += row['taxable_value']
            g['cgst_amount'] += row['cgst']
            g['sgst_amount'] += row['sgst']
            g['igst_amount'] += row['igst']
            g['cess_amount'] += row['cess']
            g['tax_amount'] += row['tax_amount']
            g['line_count'] += 1

            ckey = (row['tax_category_id'] or 0, row['liable_entity'], row['gstin'])
            c = by_category.setdefault(
                ckey,
                {
                    'tax_category_id': row['tax_category_id'],
                    'tax_category_name': row['tax_category'] or 'Unknown',
                    'liable_entity': row['liable_entity'],
                    'gstin': row['gstin'],
                    'taxable_value': Decimal('0'),
                    'cgst_amount': Decimal('0'),
                    'sgst_amount': Decimal('0'),
                    'igst_amount': Decimal('0'),
                    'cess_amount': Decimal('0'),
                    'tax_amount': Decimal('0'),
                    'line_count': 0,
                },
            )
            c['taxable_value'] += row['taxable_value']
            c['cgst_amount'] += row['cgst']
            c['sgst_amount'] += row['sgst']
            c['igst_amount'] += row['igst']
            c['cess_amount'] += row['cess']
            c['tax_amount'] += row['tax_amount']
            c['line_count'] += 1

        def _stringify(group):
            out = []
            for row in group:
                for k in (
                    'taxable_value',
                    'cgst_amount',
                    'sgst_amount',
                    'igst_amount',
                    'cess_amount',
                    'tax_amount',
                ):
                    row[k] = str(row[k])
                out.append(row)
            return out

        return success_response(
            {
                'by_gstin': _stringify(list(by_gstin.values())),
                'by_category': _stringify(list(by_category.values())),
            }
        )


class PlatformGstinConfigView(APIView):
    """Platform-level ReserveBites GSTIN (not per-order / not per-restaurant)."""

    permission_classes = [IsAuthenticated, TaxAdminPermission]

    def get(self, request):
        from rb.platform_gst_config import platform_gst_config_status
        from rb.platform_models import PlatformSettings

        settings_obj = PlatformSettings.get_solo()
        status = platform_gst_config_status(settings_obj)
        return success_response(
            {
                'platform_gstin': settings_obj.platform_gstin,
                'platform_state': settings_obj.platform_state,
                'configured': status['configured'],
                'warning': status['warning'],
            }
        )

    def patch(self, request):
        from rb.platform_models import PlatformSettings

        settings_obj = PlatformSettings.get_solo()
        old = {
            'platform_gstin': settings_obj.platform_gstin,
            'platform_state': settings_obj.platform_state,
        }
        if 'platform_gstin' in request.data:
            settings_obj.platform_gstin = (request.data.get('platform_gstin') or '').strip()[:20]
        if 'platform_state' in request.data:
            settings_obj.platform_state = (request.data.get('platform_state') or '').strip()[:100]
        new = {
            'platform_gstin': settings_obj.platform_gstin,
            'platform_state': settings_obj.platform_state,
        }
        if new != old:
            settings_obj.save()
            write_tax_audit(
                action=TaxCategoryAuditLog.Action.PLATFORM_SETTINGS_UPDATE,
                old_value=old,
                new_value=new,
                admin=request.user,
            )
        return success_response(new)


class PlatformTaxSettingView(APIView):
    """Singleton platform default GST tax category."""

    permission_classes = [IsAuthenticated, TaxAdminPermission]

    def get(self, request):
        setting = PlatformTaxSetting.objects.select_related('default_tax_category').filter(pk=1).first()
        if not setting:
            setting = PlatformTaxSetting.get_solo()
            setting = PlatformTaxSetting.objects.select_related('default_tax_category').get(pk=setting.pk)
        cat = setting.default_tax_category
        version = get_active_tax_version(cat.id) if cat else None
        return success_response(
            {
                'default_tax_category_id': cat.id if cat else None,
                'default_tax_category_name': cat.name if cat else None,
                'active_version': _serialize_version(version) if version else None,
            }
        )

    def patch(self, request):
        tax_id = request.data.get('default_tax_category_id')
        if tax_id in ('', None):
            return validation_error_response(
                {'default_tax_category_id': 'Platform default tax category is required.'}
            )
        cat = TaxCategory.objects.filter(pk=tax_id, is_active=True).first()
        if not cat:
            return error_response('Tax category not found or inactive.', 404)
        if not is_menu_assignable_tax_category(cat):
            return validation_error_response(
                {
                    'default_tax_category_id': (
                        'Platform default must be a food or beverage tax category.'
                    )
                }
            )

        setting = PlatformTaxSetting.get_solo()
        old_id = setting.default_tax_category_id
        if old_id != cat.id:
            setting.default_tax_category = cat
            setting.save(update_fields=['default_tax_category', 'updated_at'])
            write_tax_audit(
                tax_category=cat,
                action=TaxCategoryAuditLog.Action.UPDATE,
                old_value={'default_tax_category_id': old_id},
                new_value={'default_tax_category_id': cat.id},
                admin=request.user,
            )
        version = get_active_tax_version(cat.id)
        return success_response(
            {
                'default_tax_category_id': cat.id,
                'default_tax_category_name': cat.name,
                'active_version': _serialize_version(version) if version else None,
            }
        )