import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

import { useStaffPermission } from '@/contexts/StaffPermissionContext';

function createStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
}

function PermissionProbe() {
  const { canAccess, canAccessPanelModule } = useStaffPermission();
  return (
    <div>
      <span data-testid="kds">{String(canAccess('kds'))}</span>
      <span data-testid="menu">{String(canAccess('menu'))}</span>
      <span data-testid="live-orders-panel">
        {String(canAccessPanelModule('live_orders'))}
      </span>
    </div>
  );
}

describe('useStaffPermission without provider', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createStorage());
  });

  it('denies module access by default when StaffPermissionProvider is missing', () => {
    render(<PermissionProbe />);

    expect(screen.getByTestId('kds')).toHaveTextContent('false');
    expect(screen.getByTestId('menu')).toHaveTextContent('false');
    expect(screen.getByTestId('live-orders-panel')).toHaveTextContent('false');
  });
});
