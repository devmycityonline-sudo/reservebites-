from rb.order_models import Order

DELIVERY_STATUS_FLOW = {
    Order.Status.PENDING: {
        Order.Status.CONFIRMED,
        Order.Status.REJECTED,
        Order.Status.CANCELLED,
    },
    Order.Status.CONFIRMED: {Order.Status.PREPARING, Order.Status.CANCELLED},
    Order.Status.PREPARING: {Order.Status.READY, Order.Status.CANCELLED},
    Order.Status.READY: set(),
    Order.Status.OUT_FOR_DELIVERY: set(),
    Order.Status.PICKED_UP: set(),
    Order.Status.DELIVERED: set(),
    Order.Status.COMPLETED: set(),
    Order.Status.CANCELLED: set(),
    Order.Status.REJECTED: set(),
}

ACTIVE_DELIVERY_STATUSES = {
    Order.Status.PENDING,
    Order.Status.CONFIRMED,
    Order.Status.PREPARING,
    Order.Status.READY,
    Order.Status.OUT_FOR_DELIVERY,
    Order.Status.PICKED_UP,
}


def validate_delivery_status_transition(current_status, new_status):
    allowed = DELIVERY_STATUS_FLOW.get(current_status, set())
    return new_status in allowed
