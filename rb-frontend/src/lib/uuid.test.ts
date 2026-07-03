import { describe, expect, it } from 'vitest';

import { randomUUID } from '@/lib/uuid';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe('randomUUID', () => {
  it('returns a v4-shaped UUID', () => {
    expect(randomUUID()).toMatch(UUID_RE);
  });

  it('returns unique values', () => {
    const ids = new Set(Array.from({ length: 20 }, () => randomUUID()));
    expect(ids.size).toBe(20);
  });
});
