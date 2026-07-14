# Razorpay API Audit

Read-only audit of the Razorpay-related endpoints in `rb-backend`, extracted from the live source code in `rb/urls.py`, views, serializers, and tests.

Legend:
- `UNCONFIRMED` means the field exists in code or is returned dynamically, but the exact type/value was not directly asserted in the source I reviewed.
- Customer checkout endpoints return plain DRF `Response(...)` bodies unless noted otherwise.
- Kiosk endpoints and the public webhook use `success_response(...)` / `error_response(...)` wrappers.

## 1) GET /api/checkout/payments/config/

**Source**: `rb/urls.py`, `rb/checkout_payment_views.py`

**Auth**: Yes. `permission_classes = [IsAuthenticated]`.

**Request body**: None.

**Success response**: plain JSON object.
- `razorpay_enabled`: `boolean`
- `razorpay_key_id`: `string`

**Example from tests**:
```json
{
  "razorpay_enabled": true,
  "razorpay_key_id": "rzp_test_key"
}
```

**Errors**:
- `401/403`: standard DRF auth/permission failure wrapped by the project exception handler as `{"success": false, "error": "...", "message": "..."}`.

**Status codes**:
- `200`
- `401/403`

## 2) POST /api/checkout/payments/initiate/

**Source**: `rb/urls.py`, `rb/checkout_payment_views.py`, `rb/checkout_payment_handlers.py`, `rb/customer_serializers.py`, `rb/takeaway_serializers.py`, `rb/drive_through_serializers.py`

**Auth**: Yes. `permission_classes = [IsAuthenticated]`.

**Request body**: manual `order_type` routing in the view, then serializer validation by order type.

### Common top-level field
- `order_type`: `string`, optional, manual parsing in `resolve_order_type(...)`, default `delivery_dine_in`
  - Allowed values: `delivery_dine_in`, `takeaway`, `drive_through`, `pos`

### A. `order_type = delivery_dine_in` or `dine_in` flow
Validated by `PlaceOrderSerializer` after the view selects this path.

Top-level fields accepted by the serializer:
- `idempotency_key`: `string`, required, max length 64
- `service_type`: `string`, required, choice `delivery | dine_in`
- `payment_method`: `string`, optional in the serializer, but the view only allows `upi` or `card`; default in the serializer is `cash`
- `special_instructions`: `string`, optional, default `''`
- `offer_code`: `string`, optional, default `''`
- `loyalty_points_to_redeem`: `integer`, optional, min 0, default 0
- `delivery_address_id`: `integer`, optional, allow null
- `delivery_instructions`: `string`, optional, default `''`
- `table_number`: `string`, optional, default `''`
- `number_of_guests`: `integer`, optional, allow null

Manual / serializer validation rules:
- The view rejects any `payment_method` other than `upi` or `card` with `{"payment_method": "Unsupported online payment method."}`.
- `service_type = delivery` requires `delivery_address_id` and validates the address belongs to the authenticated user.
- `service_type = dine_in` does not require `delivery_address_id`.
- `idempotency_key` may return an existing order instead of creating a new session.

### B. `order_type = takeaway`
Validated by `TakeawayOrderCreateSerializer`.

Top-level fields accepted by the serializer:
- `branch_id`: `integer`, required
- `items`: `array`, required, non-empty
- `special_instructions`: `string`, optional, default `''`
- `idempotency_key`: `string`, required, max length 64
- `scheduled_pickup_time`: `string` datetime, optional, allow null
- `payment_method`: `string`, optional, choice `cash | card | upi | online`, default `cash` in the serializer, but the view only allows `upi` or `card`
- `client_total`: `decimal`, optional, write-only
- `offer_code`: `string`, optional, default `''`

`items[]` element schema (`TakeawayOrderItemInputSerializer`):
- `menu_item_id`: `integer`, required
- `variant_id`: `integer`, optional, allow null
- `addon_ids`: `array[integer]`, optional, default `[]`
- `quantity`: `integer`, required, min 1
- `special_instructions`: `string`, optional, default `''`

### C. `order_type = drive_through`
Validated by `DriveThroughOrderCreateSerializer`.

Top-level fields accepted by the serializer:
- `branch_id`: `integer`, required
- `items`: `array`, required, non-empty
- `idempotency_key`: `string`, required, max length 64
- `pickup_slot`: `string`, required, max length 50
- `pickup_minutes`: `integer`, required, min 1
- `vehicle_type`: `string`, optional, max length 30, default `''`
- `vehicle_number`: `string`, optional, max length 30, default `''`
- `vehicle_color`: `string`, optional, max length 30, default `''`
- `vehicle_nickname`: `string`, optional, max length 50, default `''`
- `customer_vehicle_id`: `integer`, optional, allow null
- `save_to_profile`: `boolean`, optional, default `false`
- `payment_method`: `string`, optional, choice `cash | card | upi | online`, default `cash` in the serializer, but the view only allows `upi` or `card`
- `special_instructions`: `string`, optional, default `''`
- `offer_code`: `string`, optional, default `''`

`items[]` element schema is the same as takeaway.

### D. `order_type = pos`
Validated manually in `build_initiate_context(...)`.

Top-level fields:
- `bill_id`: `integer`, required
- `payment_method`: `string`, optional, manual validation only allows `upi` or `card`; default `upi` if omitted in the view helper
- `amount`: `decimal`, optional

Manual validation rules:
- `bill_id` is required.
- Bill must exist and must not be `VOIDED` or `CANCELLED`.
- User must have POS access to the bill’s branch.
- `amount`, if supplied, must be `> 0` and `<= balance_due`.
- If omitted, the full balance is used.

**Success response**: plain JSON object from `_session_response(...)`.
- `session_id`: `string` UUID
- `reference`: `string`
- `order_type`: `string`
- `razorpay_order_id`: `string`
- `razorpay_key_id`: `string`
- `amount`: `string` decimal
- `amount_paise`: `integer`
- `currency`: `string` literal `INR`
- `payment_method`: `string`
- `status`: `string`
- `payment_link_url`: `string`, only present when the POS payment-link path returned a URL

**Example from tests, POS flow**:
```json
{
  "session_id": "7a1b8f5d-8f0f-4a0f-9e7f-1d2b8d0f1111",
  "reference": "POS-AB12CD34",
  "order_type": "pos",
  "razorpay_order_id": "order_pos_rzp_123",
  "razorpay_key_id": "rzp_test_key",
  "amount": "210.00",
  "amount_paise": 21000,
  "currency": "INR",
  "payment_method": "upi",
  "status": "pending",
  "payment_link_url": "https://rzp.io/i/pos-test"
}
```

**Errors**:
- `503`: `{"detail": "Online payments are not configured. Please use cash payment."}` when Razorpay keys are missing.
- `400`: `{"detail": "Unsupported order type for payment."}` when `order_type` is invalid.
- `400`: `{"detail": "Invalid order total."}` when computed total is `<= 0`.
- `400`: `{"detail": "Could not start payment. Please try again or use cash."}` when order-link creation fails.
- `400`: serializer validation errors returned as the raw serializer error body, e.g. field error dicts.

**Status codes**:
- `201`
- `400`
- `503`

## 3) POST /api/checkout/payments/verify/

**Source**: `rb/urls.py`, `rb/checkout_payment_views.py`, `rb/checkout_payment_handlers.py`

**Auth**: Yes. `permission_classes = [IsAuthenticated]`.

**Request body**:
- `session_id`: `string` UUID, required
- `razorpay_order_id`: `string`, required for non-POS sessions
- `razorpay_payment_id`: `string`, required for non-POS sessions
- `razorpay_signature`: `string`, required for non-POS sessions

Manual validation:
- `session_id` must be present.
- Session must belong to the authenticated user.
- For non-POS sessions, all Razorpay fields must be present.
- For POS sessions, the view ignores the posted Razorpay triple and instead polls Razorpay through `finalize_pos_session_if_paid(...)`.

**Success response**:
- For non-POS sessions, returns the serializer output for the resulting order:
  - `OrderSerializer` for delivery/dine-in
  - `TakeawayOrderSerializer` for takeaway
  - `DriveThroughOrderSerializer` for drive-through
- For POS sessions, returns the final order object when payment is confirmed.

### Resulting order payload schemas

`OrderSerializer` fields:
- `id`, `order_number`, `restaurant`, `restaurant_name`, `restaurant_logo`, `branch`, `branch_name`, `branch_address`, `service_type`, `status`, `payment_status`, `payment_method`, `subtotal`, `discount_amount`, `loyalty_points_redeemed`, `loyalty_discount_amount`, `delivery_fee`, `tax_amount`, `total_amount`, `delivery_address`, `delivery_address_label`, `delivery_address_text`, `delivery_instructions`, `estimated_delivery_minutes`, `table_number`, `number_of_guests`, `special_instructions`, `estimated_ready_at`, `delivery_agent_assigned`, `delivery_agent_name`, `delivery_agent_phone`, `delivery_agent_vehicle`, `assigned_at`, `picked_up_at`, `delivered_at`, `cancelled_reason`, `rejection_reason`, `items`, `status_logs`, `estimated_loyalty_points`, `created_at`, `updated_at`

`TakeawayOrderSerializer` fields:
- `id`, `order_number`, `restaurant`, `restaurant_name`, `restaurant_logo`, `branch`, `branch_name`, `branch_address`, `service_type`, `status`, `subtotal`, `tax_amount`, `discount_amount`, `delivery_fee`, `total_amount`, `payment_status`, `payment_method`, `special_instructions`, `delivery_instructions`, `delivery_address_label`, `delivery_address_text`, `cancelled_reason`, `rejection_reason`, `scheduled_pickup_time`, `estimated_ready_at`, `estimated_ready_time`, `estimated_delivery_minutes`, `picked_up_at`, `delivered_at`, `assigned_at`, `cancelled_at`, `version`, `customer_name`, `customer_phone`, `order_source`, `token_number`, `table_number`, `number_of_guests`, `kiosk_name`, `delivery_agent_name`, `delivery_agent_phone`, `delivery_agent_vehicle`, `customer_vehicle_type`, `customer_vehicle_number`, `customer_vehicle_color`, `customer_vehicle_nickname`, `pickup_slot`, `pickup_minutes`, `platform_fee`, `queue_position`, `arrived`, `is_split`, `has_review`, `review_rating`, `is_held`, `held_at`, `items`, `status_logs`, `created_at`, `updated_at`

`DriveThroughOrderSerializer` fields:
- same as `TakeawayOrderSerializer` plus the drive-through-specific fields already present in the inherited list (`pickup_slot`, `pickup_minutes`, vehicle fields, `platform_fee`)

**Example from tests**:
- The tests assert successful verify returns `201` and an order object with fields such as `order_number`, `payment_status: "paid"`, and `payment_method: "upi"`.

**Errors**:
- `404`: `{"detail": "Payment session not found."}`
- `400`: `{"detail": "session_id is required."}`
- `400`: `{"detail": "Incomplete payment confirmation payload."}`
- `400`: `{"detail": "Payment session is no longer valid."}`
- `400`: `{"detail": "Payment session has expired."}`
- `400`: `{"detail": "Payment order mismatch."}`
- `400`: `{"detail": "Payment verification failed."}`
- `400`: `{"detail": "Payment could not be finalized."}`
- `409`: `{"detail": "...", "cart_total_changed": true}` when the cart total changed during fulfillment

**Status codes**:
- `201`
- `400`
- `404`
- `409`

## 4) POST /api/checkout/payments/reconcile/

**Source**: `rb/urls.py`, `rb/checkout_payment_views.py`, `rb/checkout_reconciliation.py`

**Auth**: Yes. `permission_classes = [IsAuthenticated]`.

**Request body**:
- `session_id`: `string` UUID, optional

Manual validation:
- The view does not use a serializer.
- `session_id` is parsed as `(request.data.get('session_id') or '').strip() or None`.
- If omitted, the backend reconciles up to 5 pending/unfinished sessions for the user.

**Success response**: plain JSON object.
- `reconciled`: `array`
- `count`: `integer`

Each `reconciled[]` item:
- `session_id`: `string`
- `reference`: `string`
- `order`: `object | null` (serializer output for the order, same serializer family as verify)

**Example shape**:
```json
{
  "reconciled": [
    {
      "session_id": "7a1b8f5d-8f0f-4a0f-9e7f-1d2b8d0f1111",
      "reference": "POS-AB12CD34",
      "order": null
    }
  ],
  "count": 1
}
```

**Errors**:
- No explicit view-level failure response beyond standard auth/permission failures and uncaught DRF errors.

**Status codes**:
- `200`
- `401/403`

## 5) GET /api/checkout/payments/<uuid:session_id>/status/

**Source**: `rb/urls.py`, `rb/checkout_payment_views.py`

**Auth**: Yes. `permission_classes = [IsAuthenticated]`.

**Request body**: None.

**Success response**: plain JSON object.
- `status`: `string`
- `paid`: `boolean`
- `payment_link_url`: `string`
- `razorpay_order_id`: `string`
- `amount`: `string` decimal
- `order`: `object | null` (serializer output for the order, same family as verify)

**Example shape from tests**:
```json
{
  "status": "pending",
  "paid": false,
  "payment_link_url": "https://rzp.io/i/pos-test",
  "razorpay_order_id": "order_pos_rzp_123",
  "amount": "210.00",
  "order": null
}
```

**Errors**:
- `404`: `{"detail": "Payment session not found."}`
- `402`: `{"detail": "Payment not completed yet."}` only when the session is POS and Razorpay polling returns no paid confirmation yet.

**Status codes**:
- `200`
- `402`
- `404`

## 6) GET /api/kiosk/payments/config/

**Source**: `rb/urls.py`, `rb/kiosk_payment_views.py`

**Auth**: Yes. `authentication_classes = [KioskJWTAuthentication]`, `permission_classes = [IsKioskDevice]`.

**Request body**: None.

**Success response**: wrapped with `success_response(...)`.
- `success`: `boolean` = `true`
- `data`: `object`
- `message`: `string`

`data` fields:
- `upi_vpa`: `string`
- `merchant_name`: `string`
- `branch_name`: `string`
- `digital_payments_enabled`: `boolean`
- `razorpay_enabled`: `boolean`
- `razorpay_key_id`: `string`
- `webhook_secret_configured`: `boolean`

**Example from tests**:
```json
{
  "success": true,
  "data": {
    "upi_vpa": "UNCONFIRMED",
    "merchant_name": "Kiosk Test Place",
    "branch_name": "Main",
    "digital_payments_enabled": true,
    "razorpay_enabled": true,
    "razorpay_key_id": "rzp_test_key",
    "webhook_secret_configured": true
  },
  "message": ""
}
```

**Errors**:
- `401/403`: wrapped as `{"success": false, "error": "...", "message": "..."}`.

**Status codes**:
- `200`
- `401/403`

## 7) POST /api/kiosk/payments/initiate/

**Source**: `rb/urls.py`, `rb/kiosk_payment_views.py`, `rb/kiosk_serializers.py`, `rb/kiosk_payments.py`, `rb/kiosk_razorpay.py`

**Auth**: Yes. `authentication_classes = [KioskJWTAuthentication]`, `permission_classes = [IsKioskDevice]`.

**Request body**: validated by `KioskPaymentInitiateSerializer`.
- `amount`: `decimal`, required, min `0.01`
- `payment_method`: `string`, required, choice `card | upi`

Manual validation / view rules:
- If Razorpay is not configured, returns `503`.
- The serializer does not define any other fields.

**Success response**: wrapped with `success_response(...)` and backed by `KioskPaymentSessionSerializer`.

`data` fields:
- `id`: `string` UUID
- `reference`: `string`
- `amount`: `string` decimal
- `payment_method`: `string`
- `status`: `string`
- `upi_uri`: `string`
- `upi_vpa`: `string`
- `merchant_name`: `string`
- `razorpay_order_id`: `string`
- `razorpay_payment_id`: `string`
- `razorpay_enabled`: `boolean`
- `razorpay_key_id`: `string`
- `amount_paise`: `integer`
- `currency`: `string` literal `INR`
- `expires_at`: `string` datetime
- `acknowledged_at`: `string | null`
- `paid_at`: `string | null`
- `created_at`: `string` datetime

**Example from tests**:
```json
{
  "success": true,
  "data": {
    "id": "7a1b8f5d-8f0f-4a0f-9e7f-1d2b8d0f1111",
    "reference": "KIOSK-REF",
    "amount": "210.00",
    "payment_method": "upi",
    "status": "pending",
    "upi_uri": "",
    "upi_vpa": "UNCONFIRMED",
    "merchant_name": "Kiosk Test Place",
    "razorpay_order_id": "order_kiosk_upi",
    "razorpay_payment_id": "",
    "razorpay_enabled": true,
    "razorpay_key_id": "rzp_test_key",
    "amount_paise": 21000,
    "currency": "INR",
    "expires_at": "UNCONFIRMED",
    "acknowledged_at": null,
    "paid_at": null,
    "created_at": "UNCONFIRMED"
  },
  "message": ""
}
```

**Errors**:
- `400`: wrapped validation error body `{"success": false, "error": "Validation failed", "message": "Validation failed", "errors": {...}}`
- `503`: `{"success": false, "error": "Online payments are not configured for this kiosk.", "message": "Online payments are not configured for this kiosk."}`
- `400`: `{"success": false, "error": "Could not start Razorpay payment. Please try cash or ask staff for help.", "message": "Could not start Razorpay payment. Please try cash or ask staff for help."}`

**Status codes**:
- `201`
- `400`
- `401/403`
- `503`

## 8) GET /api/kiosk/payments/<uuid:session_id>/

**Source**: `rb/urls.py`, `rb/kiosk_payment_views.py`

**Auth**: Yes. `authentication_classes = [KioskJWTAuthentication]`, `permission_classes = [IsKioskDevice]`.

**Request body**: None.

**Success response**: wrapped `success_response(...)` with `KioskPaymentSessionSerializer` data.

`data` fields:
- same as endpoint 7

**Example from tests**:
- The poll test asserts `data.status == "paid"` and `data.razorpay_payment_id == "pay_poll_kiosk"`.

**Errors**:
- `404`: `{"success": false, "error": "Payment session not found.", "message": "Payment session not found."}`

**Status codes**:
- `200`
- `404`
- `401/403`

## 9) POST /api/kiosk/payments/<uuid:session_id>/acknowledge/

**Source**: `rb/urls.py`, `rb/kiosk_payment_views.py`, `rb/kiosk_serializers.py`

**Auth**: Yes. `authentication_classes = [KioskJWTAuthentication]`, `permission_classes = [IsKioskDevice]`.

**Request body**:
- No declared fields. `KioskPaymentAcknowledgeSerializer` is empty (`pass`).
- In practice, the tests send `{}`.

**Success response**:
- Wrapped `success_response(...)` with `KioskPaymentSessionSerializer` data.
- `message`: `"Payment confirmed"`

**Errors**:
- `404`: `{"success": false, "error": "Payment session not found.", "message": "Payment session not found."}`
- `400`: validation wrapper if the serializer rejects the payload shape.

**Status codes**:
- `200`
- `400`
- `404`
- `401/403`

## 10) POST /api/kiosk/payments/<uuid:session_id>/verify/

**Source**: `rb/urls.py`, `rb/kiosk_payment_views.py`, `rb/kiosk_serializers.py`, `rb/kiosk_razorpay.py`

**Auth**: Yes. `authentication_classes = [KioskJWTAuthentication]`, `permission_classes = [IsKioskDevice]`.

**Request body**: validated by `KioskPaymentVerifySerializer`.
- `razorpay_order_id`: `string`, required, max length 64
- `razorpay_payment_id`: `string`, required, max length 64
- `razorpay_signature`: `string`, required, max length 128

Manual validation / view rules:
- Session must exist for the kiosk.
- Session must be `pending` unless already `paid`.
- `razorpay_order_id` must match `session.razorpay_order_id`.
- Signature is validated by `verify_razorpay_payment_signature(...)`.

**Success response**:
- Wrapped `success_response(...)` with `KioskPaymentSessionSerializer` data.
- `message`: `"Payment verified"`

**Example from tests**:
- After success, `data.status == "paid"`.
- The session eventually stores `razorpay_payment_id == "pay_kiosk_verify"`.

**Errors**:
- `404`: `{"success": false, "error": "Payment session not found.", "message": "Payment session not found."}`
- `400`: wrapped validation errors from `validation_error_response(...)`
- `400`: `{"success": false, "error": "Payment session is no longer valid.", "message": "Payment session is no longer valid."}`
- `400`: `{"success": false, "error": "Payment order mismatch.", "message": "Payment order mismatch."}`
- `400`: `{"success": false, "error": "Payment verification failed.", "message": "Payment verification failed."}`

**Status codes**:
- `200`
- `400`
- `404`
- `401/403`

## 11) POST /api/kiosk/payments/razorpay/webhook/

**Source**: `rb/urls.py`, `rb/kiosk_payment_views.py`, `rb/kiosk_razorpay.py`

**Auth**: No user auth. `permission_classes = [AllowAny]`, `authentication_classes = []`.

**Request body**: raw Razorpay webhook JSON, not a DRF serializer.

Fields actually consumed by the code:
- `event`: `string`, required for processing; only `payment.captured` is handled as a success path
- `payload.payment.entity.order_id`: `string`, required for processing
- `payload.payment.entity.id`: `string`, optional but used as the payment id when present

Header required:
- `X-Razorpay-Signature`: `string`, validated against `RAZORPAY_WEBHOOK_SECRET`

**Success response**: wrapped `success_response(...)`.
- `data.handled`: `boolean`

**Example from tests**:
```json
{
  "success": true,
  "data": {
    "handled": true
  },
  "message": ""
}
```

**Behavior notes**:
- If the webhook is for a kiosk payment session, the session is marked paid idempotently.
- If the webhook matches a checkout payment session, the backend attempts to fulfill the order idempotently.
- If the event is not `payment.captured`, or no matching session is found, the endpoint still returns `200` with `handled: false`.

**Errors**:
- `400`: `{"success": false, "error": "Invalid webhook signature.", "message": "Invalid webhook signature."}`
- `400`: `{"success": false, "error": "Invalid webhook payload.", "message": "Invalid webhook payload."}`

**Status codes**:
- `200`
- `400`

## Cross-check summary

- Checkout config, initiate, verify, reconcile, and status are in `rb/checkout_payment_views.py` and routed in `rb/urls.py`.
- Checkout initiate request validation is split between manual parsing in `build_initiate_context(...)` and serializer validation in `PlaceOrderSerializer`, `TakeawayOrderCreateSerializer`, and `DriveThroughOrderCreateSerializer`.
- Kiosk config, initiate, detail, acknowledge, verify, and webhook are in `rb/kiosk_payment_views.py` and routed in `rb/urls.py`.
- Kiosk request validation is serializer-driven for initiate/verify and manual for config/detail/webhook.
- Response wrappers for kiosk and webhook come from `rb/utils.py` (`success_response`, `error_response`, `validation_error_response`).
