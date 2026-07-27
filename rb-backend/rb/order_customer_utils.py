from rb.order_models import Order


def _parse_delivery_instruction_field(instructions: str, prefix: str) -> str:
    for line in (instructions or '').split('\n'):
        stripped = line.strip()
        if stripped.startswith(prefix):
            return stripped[len(prefix) :].strip()
    return ''


def resolve_order_customer_name(order: Order) -> str:
    """Display name for the guest — not the staff user who may have placed a POS order."""
    encoded = _parse_delivery_instruction_field(order.delivery_instructions, 'Customer:')
    if encoded:
        return encoded

    source = order.order_source or Order.OrderSource.APP

    if source == Order.OrderSource.KIOSK:
        kiosk = getattr(order, 'kiosk', None)
        if kiosk is not None and (kiosk.name or '').strip():
            return kiosk.name.strip()
        return 'Kiosk Guest'

    if source == Order.OrderSource.POS:
        if order.service_type == Order.ServiceType.DELIVERY:
            return 'Delivery Guest'
        if order.service_type == Order.ServiceType.DRIVE_THROUGH:
            return (order.customer_vehicle_number or '').strip() or 'Drive-through'
        if order.service_type == Order.ServiceType.DINE_IN:
            if (order.table_number or '').strip():
                return f'Table {order.table_number.strip()}'
            return 'Dine-in Guest'
        if order.token_number:
            return f'Token #{order.token_number}'
        return 'Walk-in'

    user = order.user
    if user is None:
        return 'Guest'
    return (user.full_name or user.username or '').strip() or 'Guest'


def resolve_order_customer_phone(order: Order) -> str:
    encoded = _parse_delivery_instruction_field(order.delivery_instructions, 'Phone:')
    if encoded:
        return encoded

    if (order.order_source or Order.OrderSource.APP) == Order.OrderSource.POS:
        return ''

    user = order.user
    if user is None:
        return ''
    return user.phone or ''
