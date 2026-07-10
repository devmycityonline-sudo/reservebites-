export type DealDiscountType = 'PERCENTAGE' | 'FLAT';

export type DealApplicableService =
  | 'all'
  | 'delivery'
  | 'takeaway'
  | 'dine_in'
  | 'drive_through';

export interface RestaurantDeal {
  id: number;
  restaurantId: number;
  title: string;
  badgeText: string;
  description: string;
  discountType: DealDiscountType;
  discountValue: string | number;
  maxDiscountCap?: string | number | null;
  minOrderValue: string | number;
  applicableService: DealApplicableService;
  validFrom: string;
  validTill: string;
  isActive: boolean;
  isFeatured: boolean;
  linkedOfferId?: number | null;
  linkedOfferCode?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface RestaurantDealWritePayload {
  title: string;
  badgeText: string;
  description?: string;
  discountType: DealDiscountType;
  discountValue: number;
  maxDiscountCap?: number | null;
  minOrderValue?: number;
  applicableService: DealApplicableService;
  validFrom: string;
  validTill: string;
  isActive?: boolean;
  isFeatured?: boolean;
  linkedOfferId?: number | null;
}

export const DEAL_SERVICE_OPTIONS: Array<{ value: DealApplicableService; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'delivery', label: 'Delivery' },
  { value: 'takeaway', label: 'Takeaway' },
  { value: 'dine_in', label: 'Dine-in' },
  { value: 'drive_through', label: 'Drive-through' },
];

export const DEAL_SERVICE_LABEL: Record<DealApplicableService, string> = {
  all: 'All services',
  delivery: 'Delivery',
  takeaway: 'Takeaway',
  dine_in: 'Dine-in',
  drive_through: 'Drive-through',
};

/** Public listing API shape (snake_case from backend). */
export interface PublicRestaurantDeal {
  id: number;
  title: string;
  badge_text: string;
  description: string;
  discount_type: DealDiscountType;
  discount_value: string | number;
  min_order_value: string | number;
  applicable_service: DealApplicableService;
  valid_till: string;
  is_featured: boolean;
  linked_offer_code?: string | null;
}

export function formatDealDiscount(deal: Pick<RestaurantDeal, 'discountType' | 'discountValue'>): string {
  const value = Number(deal.discountValue);
  if (deal.discountType === 'PERCENTAGE') return `${value}% off`;
  return `₹${value} off`;
}
