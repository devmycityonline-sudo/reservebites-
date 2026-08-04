import type { OfferSchedule } from '@/lib/offerSchedule';

export type OfferType =
  | 'FLAT'
  | 'CATEGORY'
  | 'ITEM'
  | 'BOGO'
  | 'MIN_ORDER'
  | 'FREE_DELIVERY'
  | 'COMBO';

export type DiscountType = 'PERCENTAGE' | 'FLAT';

export type OfferStatus = 'active' | 'inactive' | 'expired' | 'scheduled';

export type OfferServiceType = 'delivery' | 'dine_in' | 'takeaway' | 'drive_through';

export interface OfferNamedItem {
  id: number;
  name: string;
  price?: string | number;
}

export interface OfferBogoRules {
  buy_item_ids?: number[];
  get_item_ids?: number[];
  buy_quantity?: number;
  get_quantity?: number;
  get_discount_percent?: number;
}

export type DiscountFundedBy = 'restaurant' | 'platform';

export interface Offer {
  id: number;
  restaurantId: number;
  title: string;
  code: string;
  description: string;
  type: OfferType;
  discountType: DiscountType;
  discountValue: string | number;
  discountFundedBy?: DiscountFundedBy;
  minOrderValue?: string | number | null;
  maxDiscountCap?: string | number | null;
  applicableTo: number[];
  buyQuantity?: number | null;
  getQuantity?: number | null;
  startDate: string;
  endDate: string;
  allDay: boolean;
  maxTotalUses?: number | null;
  maxUsesPerUser?: number | null;
  totalUsedCount: number;
  isActive: boolean;
  showOnPage: boolean;
  serviceTypes?: OfferServiceType[];
  schedule?: OfferSchedule;
  rules?: OfferBogoRules;
  branchIds?: number[];
  disabledBranchIds?: number[];
  autoApply?: boolean;
  status?: OfferStatus;
  discountLabel?: string;
  isShowingNow?: boolean;
  scheduleRestrictionSummary?: string | null;
  isActiveForBranch?: boolean;
  applicableItemNames?: string[];
  applicableCategoryNames?: string[];
  bogoBuyItems?: OfferNamedItem[];
  bogoGetItems?: OfferNamedItem[];
}

export interface MarketplaceOffer extends Offer {
  restaurantName: string;
  restaurantSlug: string;
  branchId: number | null;
  imageUrl: string | null;
  endDate: string;
}

export interface OfferWritePayload {
  restaurantId: number;
  title: string;
  code: string;
  description?: string;
  type: OfferType;
  discountType: DiscountType;
  discountValue: number;
  discountFundedBy?: DiscountFundedBy;
  minOrderValue?: number | null;
  maxDiscountCap?: number | null;
  applicableTo?: number[];
  buyQuantity?: number | null;
  getQuantity?: number | null;
  startDate: string;
  endDate: string;
  allDay?: boolean;
  maxTotalUses?: number | null;
  maxUsesPerUser?: number | null;
  isActive?: boolean;
  showOnPage?: boolean;
  serviceTypes?: OfferServiceType[];
  schedule?: OfferSchedule;
  rules?: OfferBogoRules;
  branchIds?: number[];
  autoApply?: boolean;
}

export interface OfferMenuItem {
  id: number;
  name: string;
  price: string;
  itemType?: string;
  categoryId: number;
  categoryName: string;
  branchId: number;
  branchName: string;
}

export type OfferValidationReason =
  | 'invalid_code'
  | 'invalid_branch'
  | 'offer_stacking'
  | 'not_live'
  | 'expired'
  | 'date_restricted'
  | 'weekday_restricted'
  | 'time_window_restricted'
  | 'invalid_service_type'
  | 'usage_limit_reached'
  | 'customer_limit_reached'
  | 'phone_required'
  | 'min_order_not_met'
  | 'min_items_not_met'
  | 'cart_not_eligible';

export interface OfferValidateResult {
  valid: boolean;
  errors: string[];
  discount_amount: string | number;
  free_delivery: boolean;
  reason?: OfferValidationReason;
  message?: string;
  allowed_days?: string[];
  start_time?: string;
  end_time?: string;
  time_windows?: Array<{ start?: string; end?: string }>;
  items_needed?: number;
  item_name?: string;
  min_order_value?: string | number;
  offer?: Partial<Offer>;
}

export const OFFER_TYPE_OPTIONS: Array<{ value: OfferType; label: string; hint: string }> = [
  { value: 'FLAT', label: 'Simple discount on order', hint: 'Example: 20% off or ₹100 off the whole bill' },
  { value: 'MIN_ORDER', label: 'Discount above minimum spend', hint: 'Example: ₹150 off when order is ₹500+' },
  { value: 'FREE_DELIVERY', label: 'Free delivery', hint: 'Waive delivery fee when order crosses a minimum' },
  { value: 'CATEGORY', label: 'Discount on selected categories', hint: 'Apply only when items from chosen menu sections are in cart' },
  { value: 'ITEM', label: 'Discount on selected dishes', hint: 'Apply only when specific menu items are in cart' },
  { value: 'BOGO', label: 'Buy X Get Y free', hint: 'Example: Buy 2 pizzas, get 1 free' },
  { value: 'COMBO', label: 'Combo item discount', hint: 'Discount when a combo meal is in the cart' },
];

export const OFFER_SERVICE_OPTIONS: Array<{ value: OfferServiceType; label: string }> = [
  { value: 'delivery', label: 'Delivery' },
  { value: 'dine_in', label: 'Dine-in' },
  { value: 'takeaway', label: 'Takeaway' },
  { value: 'drive_through', label: 'Drive-through' },
];

export const OFFER_SERVICE_LABEL: Record<OfferServiceType, string> = {
  delivery: 'Delivery',
  dine_in: 'Dine-in',
  takeaway: 'Takeaway',
  drive_through: 'Drive-through',
};

export const OFFER_TYPE_BADGE: Record<OfferType, string> = {
  FLAT: 'bg-emerald-100 text-emerald-700',
  CATEGORY: 'bg-blue-100 text-blue-700',
  ITEM: 'bg-purple-100 text-purple-700',
  BOGO: 'bg-orange-100 text-orange-700',
  COMBO: 'bg-fuchsia-100 text-fuchsia-700',
  MIN_ORDER: 'bg-amber-100 text-amber-700',
  FREE_DELIVERY: 'bg-teal-100 text-teal-700',
};

export const OFFER_TYPE_LABEL: Record<OfferType, string> = {
  FLAT: 'Flat',
  CATEGORY: 'Category',
  ITEM: 'Item',
  BOGO: 'BOGO',
  COMBO: 'Combo',
  MIN_ORDER: 'Min Order',
  FREE_DELIVERY: 'Free Delivery',
};

export function formatOfferServices(serviceTypes?: OfferServiceType[]): string {
  if (!serviceTypes?.length) return 'All order types';
  return serviceTypes.map((s) => OFFER_SERVICE_LABEL[s] ?? s).join(' · ');
}

export function formatOfferMinOrder(min?: string | number | null): string | null {
  if (min == null || min === '') return null;
  const value = Number(min);
  if (!Number.isFinite(value) || value <= 0) return null;
  return `Min order ₹${value.toFixed(0)}`;
}

export function formatOfferEndDate(endDate: string): string | null {
  const end = new Date(endDate);
  if (Number.isNaN(end.getTime())) return null;
  const diffDays = Math.ceil((end.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return 'Expired';
  if (diffDays === 0) return 'Ends today';
  if (diffDays <= 7) return `${diffDays} day${diffDays === 1 ? '' : 's'} left`;
  return `Valid till ${end.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`;
}

export function offerServiceTypeLabel(mode: string | null | undefined): string {
  if (!mode || mode === 'delivery') return 'Delivery';
  if (mode === 'dine-in' || mode === 'dine_in') return 'Dine-in';
  if (mode === 'takeaway') return 'Takeaway';
  if (mode === 'drive-through' || mode === 'drive_through') return 'Drive-through';
  return 'your order';
}

export function toApiServiceType(mode: string | null | undefined): string | undefined {
  if (!mode) return undefined;
  if (mode === 'dine-in') return 'dine_in';
  if (mode === 'drive-through') return 'drive_through';
  return mode;
}

export function offerAppliesToServiceType(
  serviceTypes: OfferServiceType[] | undefined,
  serviceType: string | undefined,
): boolean {
  if (!serviceTypes?.length) return true;
  if (!serviceType) return true;
  const normalized = toApiServiceType(serviceType) ?? serviceType;
  return serviceTypes.includes(normalized as OfferServiceType);
}
