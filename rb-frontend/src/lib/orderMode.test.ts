import { describe, expect, it } from 'vitest';

import {
  hubPathForOrderMode,
  isOrderModeHubPath,
  normalizeOrderMode,
  orderModeFromPath,
} from '@/lib/orderMode';

describe('normalizeOrderMode', () => {
  it('maps hyphen and underscore variants to the same canonical mode', () => {
    expect(normalizeOrderMode('drive-through')).toBe('drive_through');
    expect(normalizeOrderMode('drive_through')).toBe('drive_through');
    expect(normalizeOrderMode('dine-in')).toBe('dine_in');
    expect(normalizeOrderMode('dine_in')).toBe('dine_in');
    expect(normalizeOrderMode('delivery')).toBe('delivery');
    expect(normalizeOrderMode('takeaway')).toBe('takeaway');
  });

  it('returns null for unknown values', () => {
    expect(normalizeOrderMode(null)).toBeNull();
    expect(normalizeOrderMode('')).toBeNull();
    expect(normalizeOrderMode('pickup')).toBeNull();
  });
});

describe('orderModeFromPath', () => {
  it('recognizes hub paths and ignores query strings', () => {
    expect(orderModeFromPath('/drive-through')).toBe('drive_through');
    expect(orderModeFromPath('/dine-in?x=1')).toBe('dine_in');
    expect(orderModeFromPath('/delivery/')).toBe('delivery');
    expect(orderModeFromPath('/takeaway')).toBe('takeaway');
  });

  it('ignores non-hub and nested agent paths', () => {
    expect(orderModeFromPath('/')).toBeNull();
    expect(orderModeFromPath('/delivery-agent')).toBeNull();
    expect(orderModeFromPath('/restaurant/foo/drive-through')).toBeNull();
    expect(orderModeFromPath('/restaurants')).toBeNull();
  });
});

describe('hub helpers', () => {
  it('round-trips hub paths', () => {
    expect(hubPathForOrderMode('drive_through')).toBe('/drive-through');
    expect(isOrderModeHubPath('/dine-in')).toBe(true);
    expect(isOrderModeHubPath('/orders')).toBe(false);
  });
});
