from decimal import Decimal

from rb.models import Branch

# Default when branch has no delivery_fee configured
DEFAULT_DELIVERY_FEE = Decimal('40.00')
DEFAULT_DELIVERY_FEE_TYPE = 'flat'


def get_branch_delivery_fee(branch: Branch | None) -> Decimal:
    """delivery fee from branch_settings.delivery_fee (branches.delivery_fee column)."""
    if branch is None:
        return DEFAULT_DELIVERY_FEE
    fee = getattr(branch, 'delivery_fee', None)
    if fee is None:
        return DEFAULT_DELIVERY_FEE
    return Decimal(fee).quantize(Decimal('0.01'))


def get_branch_delivery_fee_type(branch: Branch | None) -> str:
    if branch is None:
        return DEFAULT_DELIVERY_FEE_TYPE
    return (getattr(branch, 'delivery_fee_type', None) or DEFAULT_DELIVERY_FEE_TYPE).strip() or DEFAULT_DELIVERY_FEE_TYPE
