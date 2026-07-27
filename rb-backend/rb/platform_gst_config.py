"""Platform GSTIN / state configuration helpers and checks."""

from __future__ import annotations

import logging

from django.apps import apps
from django.conf import settings
from django.core.checks import Warning, register

logger = logging.getLogger(__name__)


def is_platform_gst_configured(settings_obj=None) -> bool:
    if settings_obj is None:
        from rb.platform_models import PlatformSettings

        settings_obj = PlatformSettings.get_solo()
    gstin = (settings_obj.platform_gstin or '').strip()
    state = (settings_obj.platform_state or '').strip()
    return bool(gstin and state)


def platform_gst_config_status(settings_obj=None) -> dict:
    if settings_obj is None:
        from rb.platform_models import PlatformSettings

        settings_obj = PlatformSettings.get_solo()
    gstin = (settings_obj.platform_gstin or '').strip()
    state = (settings_obj.platform_state or '').strip()
    return {
        'configured': bool(gstin and state),
        'platform_gstin_set': bool(gstin),
        'platform_state_set': bool(state),
        'platform_gstin': gstin,
        'platform_state': state,
        'warning': (
            None
            if gstin and state
            else (
                'Platform GSTIN and/or platform state are blank. '
                'Platform-fee tax will silently use CGST+SGST (intra-state). '
                'Set both under Admin -> GST Tax.'
            )
        ),
    }


def sync_platform_gst_from_env(*, force: bool = False) -> bool:
    """
    Fill blank PlatformSettings from PLATFORM_GSTIN / PLATFORM_STATE env.

    Returns True if the row was updated.
    """
    from rb.platform_models import PlatformSettings
    from rb.tax_models import TaxCategoryAuditLog
    from rb.tax_services import write_tax_audit

    gstin = (getattr(settings, 'PLATFORM_GSTIN', '') or '').strip()[:20]
    state = (getattr(settings, 'PLATFORM_STATE', '') or '').strip()[:100]
    if not gstin and not state:
        return False

    obj = PlatformSettings.get_solo()
    old = {'platform_gstin': obj.platform_gstin, 'platform_state': obj.platform_state}
    changed = False
    if gstin and (force or not (obj.platform_gstin or '').strip()):
        obj.platform_gstin = gstin
        changed = True
    if state and (force or not (obj.platform_state or '').strip()):
        obj.platform_state = state
        changed = True
    if not changed:
        return False
    obj.save()
    write_tax_audit(
        action=TaxCategoryAuditLog.Action.PLATFORM_SETTINGS_UPDATE,
        old_value=old,
        new_value={
            'platform_gstin': obj.platform_gstin,
            'platform_state': obj.platform_state,
        },
        admin=None,
    )
    logger.warning(
        'Platform GSTIN/state synced from environment (gstin=%s, state=%s).',
        bool(obj.platform_gstin),
        obj.platform_state or '(empty)',
    )
    return True


@register()
def check_platform_gst_configured(app_configs, **kwargs):
    """Warn at startup / manage.py check if platform GSTIN or state is blank."""
    if not apps.ready:
        return []
    try:
        from rb.platform_models import PlatformSettings

        status = platform_gst_config_status(PlatformSettings.get_solo())
    except Exception:
        return []
    if status['configured']:
        return []
    return [
        Warning(
            status['warning'],
            id='rb.W001',
            hint='Set PLATFORM_GSTIN and PLATFORM_STATE in the environment, or Admin -> GST Tax.',
        )
    ]
