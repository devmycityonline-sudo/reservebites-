import { describe, expect, it } from 'vitest';

import { formatComboSubLines } from '@/lib/kotComboLines';

describe('formatComboSubLines', () => {
  it('renders indented component sub-lines without a prefix for initial KOT', () => {
    const html = formatComboSubLines([
      { name: 'Burger', quantity: 1, variant_name: 'Regular' },
      { name: 'Fries', quantity: 2 },
    ]);
    expect(html).toContain('padding-left:12px');
    expect(html).toContain('Burger (Regular)');
    expect(html).toContain('2× Fries');
    expect(html).not.toContain('+ Burger');
  });

  it('renders amend prefix when provided', () => {
    const html = formatComboSubLines([{ name: 'Burger', quantity: 1 }], '+');
    expect(html).toContain('+ Burger');
  });
});
