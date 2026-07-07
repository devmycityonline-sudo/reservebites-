export const SUPPORT_TICKET_CATEGORIES = [
  { value: 'not_received', label: "Didn't receive order" },
  { value: 'wrong_missing_items', label: 'Wrong or missing items' },
  { value: 'item_quality', label: 'Item quality issue' },
  { value: 'payment_issue', label: 'Payment issue' },
  { value: 'refund_request', label: 'Refund request' },
  { value: 'other', label: 'Other' },
] as const;

export type SupportTicketCategory = (typeof SUPPORT_TICKET_CATEGORIES)[number]['value'];

export const supportCategoryLabel = (value: string) =>
  SUPPORT_TICKET_CATEGORIES.find((item) => item.value === value)?.label ?? value;
