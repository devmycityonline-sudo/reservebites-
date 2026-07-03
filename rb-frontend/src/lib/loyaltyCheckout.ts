import type { LoyaltyRedemptionRules } from '@/services/loyaltyApi';

export const defaultRedemptionRules: LoyaltyRedemptionRules = {
  is_enabled: true,
  point_value_inr: '1',
  min_redeem_points: 100,
  redeem_increment: 50,
  max_redeem_percent_of_order: '0.5',
};

export function parseRedemptionRules(rules: LoyaltyRedemptionRules) {
  return {
    pointValue: parseFloat(rules.point_value_inr) || 1,
    minPoints: rules.min_redeem_points,
    increment: rules.redeem_increment,
    capRatio: parseFloat(rules.max_redeem_percent_of_order) || 0.5,
    isEnabled: rules.is_enabled,
  };
}

export function maxRedeemablePoints(
  payableAmount: number,
  availableBalance: number,
  rules: LoyaltyRedemptionRules = defaultRedemptionRules,
): number {
  const { pointValue, minPoints, increment, capRatio } = parseRedemptionRules(rules);
  const capPoints = Math.floor((payableAmount * capRatio) / pointValue);
  const capped = Math.min(availableBalance, capPoints);
  if (capped < minPoints) return 0;
  return Math.floor(capped / increment) * increment;
}

export function normalizeRedeemPoints(
  value: number,
  payableAmount: number,
  availableBalance: number,
  rules: LoyaltyRedemptionRules = defaultRedemptionRules,
): number {
  const max = maxRedeemablePoints(payableAmount, availableBalance, rules);
  const { increment } = parseRedemptionRules(rules);
  if (value <= 0 || max <= 0) return 0;
  const stepped = Math.floor(value / increment) * increment;
  return Math.min(stepped, max);
}
