export interface PickupTimeSlot {
  label: string;
  minutes: number;
}

export interface DriveThroughSettings {
  is_enabled: boolean;
  allow_asap: boolean;
  asap_prep_minutes: number;
  pickup_time_slots: PickupTimeSlot[];
  min_pickup_minutes: number;
  max_pickup_minutes: number;
  lane_fee: string;
  platform_fee: string;
  operating_hours: Record<string, unknown>;
  preparation_note: string;
  created_at?: string;
  updated_at?: string;
}

export interface PublicDriveThroughOptions {
  is_enabled: boolean;
  allow_asap: boolean;
  asap_label: string;
  asap_prep_minutes: number;
  pickup_slots: PickupTimeSlot[];
  lane_fee: string | number;
  platform_fee: string | number;
  preparation_note: string;
  min_pickup_minutes: number;
  max_pickup_minutes: number;
}

export interface PickupSlotSelection {
  slot: string;
  label: string;
  minutes: number;
}

export interface CreateDriveThroughOrderPayload {
  branch_id: number;
  items: Array<{
    menu_item_id: number;
    variant_id?: number | null;
    addon_ids?: number[];
    quantity: number;
  }>;
  idempotency_key: string;
  pickup_slot: string;
  pickup_minutes: number;
  vehicle_type?: string;
  vehicle_number?: string;
  vehicle_color?: string;
  vehicle_nickname?: string;
  customer_vehicle_id?: number | null;
  save_to_profile?: boolean;
  payment_method?: 'cash' | 'card' | 'upi' | 'online';
  special_instructions?: string;
  offer_code?: string;
}

export function buildPickupOptions(options: PublicDriveThroughOptions): PickupSlotSelection[] {
  const rows: PickupSlotSelection[] = [];
  if (options.allow_asap && options.is_enabled) {
    rows.push({
      slot: 'asap',
      label: options.asap_label || `ASAP (~${options.asap_prep_minutes} min)`,
      minutes: options.asap_prep_minutes,
    });
  }
  for (const slot of options.pickup_slots) {
    rows.push({
      slot: String(slot.minutes),
      label: slot.label,
      minutes: slot.minutes,
    });
  }
  return rows;
}

export function parseFee(value: string | number | undefined): number {
  const parsed = typeof value === 'number' ? value : parseFloat(value ?? '0');
  return Number.isFinite(parsed) ? parsed : 0;
}

export type DriveThroughBillSummary = {
  itemSubtotal: number;
  taxAmount: number;
  laneFee: number;
  platformFee: number;
  total: number;
  taxUnavailable?: boolean;
  taxPending?: boolean;
  taxError?: string | null;
};

/**
 * Build DT bill display. Pass engine tax from /api/tax/preview/
 * (with delivery_fee=laneFee, platform_fee=platformFee) — never invent flat 5%.
 */
export function computeDriveThroughBillSummary(
  itemSubtotal: number,
  laneFee: number,
  platformFee: number,
  taxAmount = 0,
  opts?: {
    taxUnavailable?: boolean;
    taxPending?: boolean;
    taxError?: string | null;
    /** When set, prefer engine total (includes fee tax) over local sum. */
    engineTotal?: number | null;
  },
): DriveThroughBillSummary {
  const total =
    opts?.engineTotal != null && Number.isFinite(opts.engineTotal)
      ? opts.engineTotal
      : itemSubtotal + taxAmount + laneFee + platformFee;
  return {
    itemSubtotal,
    taxAmount,
    laneFee,
    platformFee,
    total,
    taxUnavailable: opts?.taxUnavailable,
    taxPending: opts?.taxPending,
    taxError: opts?.taxError ?? null,
  };
}
