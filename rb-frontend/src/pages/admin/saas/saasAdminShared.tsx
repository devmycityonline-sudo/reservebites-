import { format, parseISO, isValid } from 'date-fns';

import StatusPill, { type StatusTone } from '@/components/panel/StatusPill';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { AddonModule, PricingOffer, SubscriptionPlan } from '@/services/saasBillingApi';

export const money = (v: string | number) =>
  `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;

export const moneyExact = (v: string | number) =>
  `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function formatReadableDate(value?: string | null) {
  if (!value) return '—';
  try {
    const d = parseISO(value);
    if (!isValid(d)) return value;
    return format(d, 'dd MMM yyyy');
  } catch {
    return value;
  }
}

export function toLocalInput(value?: string | null) {
  if (!value) return '';
  try {
    const d = parseISO(value);
    if (!isValid(d)) return value.slice(0, 16);
    return format(d, "yyyy-MM-dd'T'HH:mm");
  } catch {
    return value.slice(0, 16);
  }
}

export function fromLocalInput(value: string) {
  if (!value) return '';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toISOString();
}

export function offerLifecycle(offer: PricingOffer): { label: string; tone: StatusTone } {
  if (!offer.is_active) return { label: 'Inactive', tone: 'slate' };
  const now = Date.now();
  const from = new Date(offer.valid_from).getTime();
  const to = new Date(offer.valid_to).getTime();
  if (Number.isFinite(from) && now < from) return { label: 'Scheduled', tone: 'amber' };
  if (Number.isFinite(to) && now > to) return { label: 'Expired', tone: 'slate' };
  if (offer.is_valid === false) return { label: 'Expired', tone: 'slate' };
  return { label: 'Live', tone: 'green' };
}

export function billingUnitLabel(unit: AddonModule['billing_unit']) {
  return unit === 'per_device' ? 'per device' : 'per branch';
}

export function PriceField({
  label,
  hint,
  suffix,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  suffix: string;
  value: string | number;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <Label className="text-sm font-semibold text-slate-800">{label}</Label>
      {hint ? <p className="mt-0.5 text-xs text-slate-500">{hint}</p> : null}
      <div className="relative mt-1.5">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">
          ₹
        </span>
        <Input
          type="number"
          min={0}
          step="1"
          className="rounded-xl border-slate-200 pl-7 pr-28"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-500">
          {suffix}
        </span>
      </div>
    </div>
  );
}

export function LiveBadge({ live }: { live: boolean }) {
  return live ? (
    <StatusPill label="Live" tone="green" />
  ) : (
    <StatusPill label="Draft" tone="amber" />
  );
}

export const emptyPlan = (): Partial<SubscriptionPlan> => ({
  name: '',
  tier: 'starter',
  description: '',
  price_monthly_per_branch: '1999',
  price_annual_per_branch: '19990',
  included_kiosk: 1,
  included_pos: 1,
  included_kds: 1,
  included_branches: 1,
  included_captain_app: 1,
  max_orders_per_month: null,
  is_active: true,
  sort_order: 0,
});

export const emptyAddon = (): Partial<AddonModule> => ({
  code: 'kiosk',
  name: '',
  description: '',
  billing_unit: 'per_device',
  price_monthly: '499',
  price_annual: '4990',
  is_active: true,
});

export const emptyOffer = (): Partial<PricingOffer> => {
  const from = new Date();
  const to = new Date();
  to.setMonth(to.getMonth() + 1);
  return {
    name: '',
    applies_to: 'all',
    plan: null,
    addon: null,
    discount_type: 'percentage',
    discount_value: '10',
    valid_from: from.toISOString(),
    valid_to: to.toISOString(),
    free_duration_months: 0,
    free_duration_days: 0,
    coupon_code: '',
    max_redemptions: null,
    is_active: true,
  };
};

export const LIST_PATH = '/admin/saas-billing';
