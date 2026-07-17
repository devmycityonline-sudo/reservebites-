from decimal import Decimal

from rb.device_provisioning_models import (
    BillingAdjustmentLog,
    BranchDeviceAllocation,
    SuperadminPricingConfig,
)

DEFAULT_DEVICE_TYPES = (
    BranchDeviceAllocation.DeviceType.KIOSK,
    BranchDeviceAllocation.DeviceType.POS,
    BranchDeviceAllocation.DeviceType.KDS,
)

DEFAULT_DEVICE_QUANTITIES = {
    BranchDeviceAllocation.DeviceType.KIOSK: 1,
    BranchDeviceAllocation.DeviceType.POS: 1,
    BranchDeviceAllocation.DeviceType.KDS: 1,
}


def provision_default_branch_devices(branch) -> None:
    """Create default 1/1/1 kiosk/POS/KDS allocations for a new branch (included in per-outlet fee)."""
    for device_type in DEFAULT_DEVICE_TYPES:
        BranchDeviceAllocation.objects.get_or_create(
            branch=branch,
            device_type=device_type,
            defaults={
                'quantity': DEFAULT_DEVICE_QUANTITIES[device_type],
                'is_default': True,
            },
        )


def log_branch_added(branch, pricing: SuperadminPricingConfig | None = None) -> None:
    pricing = pricing or SuperadminPricingConfig.get_solo()
    BillingAdjustmentLog.objects.create(
        branch=branch,
        delta_monthly_amount=pricing.per_outlet_price,
        reason=BillingAdjustmentLog.Reason.BRANCH_ADDED,
        notes='New branch provisioned',
    )


def provision_new_branch(
    branch,
    *,
    kiosk_qty: int = 1,
    pos_qty: int = 1,
    kds_qty: int = 1,
    log_adjustments: bool = True,
) -> None:
    """Provision default devices and log per-outlet billing when a branch is created."""
    provision_default_branch_devices(branch)
    if log_adjustments:
        log_branch_added(branch)
    if kiosk_qty != 1 or pos_qty != 1 or kds_qty != 1:
        sync_branch_device_allocations(
            branch,
            kiosk_qty=kiosk_qty,
            pos_qty=pos_qty,
            kds_qty=kds_qty,
            log_adjustments=log_adjustments,
        )
    from rb.saas_device_entitlements import provision_branch_device_addons

    # SaaS entitlements start at 0 — owner enables POS/KDS/kiosk via plan includes or add-ons.
    provision_branch_device_addons(branch, kiosk_qty=0, pos_qty=0, kds_qty=0)


def get_branch_device_quantities(branch) -> dict[str, int]:
    quantities = {dt: DEFAULT_DEVICE_QUANTITIES[dt] for dt in DEFAULT_DEVICE_TYPES}
    for row in branch.device_allocations.all():
        quantities[row.device_type] = row.quantity
    return quantities


def compute_branch_cost_breakdown(
    quantities: dict[str, int],
    pricing: SuperadminPricingConfig | None = None,
) -> dict[str, Decimal | int]:
    """
    PetPooja-style hybrid pricing per branch:
      outlet fee + extra devices beyond the first of each type.
    """
    pricing = pricing or SuperadminPricingConfig.get_solo()
    kiosk_qty = int(quantities.get('kiosk', 1))
    pos_qty = int(quantities.get('pos', 1))
    kds_qty = int(quantities.get('kds', 1))
    extra_kiosk = max(0, kiosk_qty - 1)
    extra_pos = max(0, pos_qty - 1)
    extra_kds = max(0, kds_qty - 1)
    outlet_fee = pricing.per_outlet_price
    extra_kiosk_cost = Decimal(extra_kiosk) * pricing.kiosk_addon_price
    extra_pos_cost = Decimal(extra_pos) * pricing.pos_addon_price
    extra_kds_cost = Decimal(extra_kds) * pricing.kds_addon_price
    monthly_cost = outlet_fee + extra_kiosk_cost + extra_pos_cost + extra_kds_cost
    return {
        'outlet_fee': outlet_fee,
        'extra_kiosk_qty': extra_kiosk,
        'extra_kiosk_cost': extra_kiosk_cost,
        'extra_pos_qty': extra_pos,
        'extra_pos_cost': extra_pos_cost,
        'extra_kds_qty': extra_kds,
        'extra_kds_cost': extra_kds_cost,
        'monthly_cost': monthly_cost,
    }


def compute_branch_monthly_device_cost(
    quantities: dict[str, int],
    pricing: SuperadminPricingConfig | None = None,
) -> Decimal:
    return compute_branch_cost_breakdown(quantities, pricing)['monthly_cost']


def compute_restaurant_monthly_device_cost(
    branches,
    pricing: SuperadminPricingConfig | None = None,
) -> Decimal:
    """Sum per-branch costs across all branches for one restaurant."""
    pricing = pricing or SuperadminPricingConfig.get_solo()
    total = Decimal('0.00')
    for branch in branches:
        quantities = get_branch_device_quantities(branch)
        total += compute_branch_monthly_device_cost(quantities, pricing)
    return total


def compute_device_type_delta_monthly(
    device_type: str,
    old_qty: int,
    new_qty: int,
    pricing: SuperadminPricingConfig | None = None,
) -> Decimal:
    pricing = pricing or SuperadminPricingConfig.get_solo()
    addon_map = {
        BranchDeviceAllocation.DeviceType.KIOSK: pricing.kiosk_addon_price,
        BranchDeviceAllocation.DeviceType.POS: pricing.pos_addon_price,
        BranchDeviceAllocation.DeviceType.KDS: pricing.kds_addon_price,
    }
    addon_price = addon_map.get(device_type, Decimal('0.00'))
    old_extra = max(0, old_qty - 1)
    new_extra = max(0, new_qty - 1)
    return Decimal(new_extra - old_extra) * addon_price


def sync_branch_device_allocations(
    branch,
    *,
    kiosk_qty: int,
    pos_qty: int,
    kds_qty: int,
    log_adjustments: bool = True,
) -> dict[str, int]:
    """
    Upsert allocation rows and optionally log billing deltas.
    # TODO(billing): This only logs adjustments. No Razorpay charge or invoice is triggered yet —
    # owner subscription/billing module doesn't exist. Wire this to actual billing once that module ships.
  """
    pricing = SuperadminPricingConfig.get_solo()
    incoming = {
        BranchDeviceAllocation.DeviceType.KIOSK: max(1, kiosk_qty),
        BranchDeviceAllocation.DeviceType.POS: max(1, pos_qty),
        BranchDeviceAllocation.DeviceType.KDS: max(1, kds_qty),
    }
    existing = {
        row.device_type: row
        for row in branch.device_allocations.all()
    }

    for device_type, new_qty in incoming.items():
        row = existing.get(device_type)
        old_qty = row.quantity if row else DEFAULT_DEVICE_QUANTITIES[device_type]

        if row is None:
            row = BranchDeviceAllocation.objects.create(
                branch=branch,
                device_type=device_type,
                quantity=new_qty,
                is_default=True,
            )
            continue

        if old_qty == new_qty:
            continue

        delta = compute_device_type_delta_monthly(device_type, old_qty, new_qty, pricing)
        row.quantity = new_qty
        row.save(update_fields=['quantity', 'updated_at'])

        if log_adjustments and delta != 0:
            reason = (
                BillingAdjustmentLog.Reason.DEVICE_INCREASE
                if delta > 0
                else BillingAdjustmentLog.Reason.DEVICE_DECREASE
            )
            BillingAdjustmentLog.objects.create(
                branch=branch,
                delta_monthly_amount=delta,
                reason=reason,
                notes=f'{device_type}: {old_qty} → {new_qty}',
            )

    return get_branch_device_quantities(branch)
