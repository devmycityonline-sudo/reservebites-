import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';

import {
  ModulePermissionsGrid,
  ROLE_PRESETS,
  ROLES,
  detectRoleFromPermissions,
  enabledPermissionLabels,
  permissionFields,
  type StaffRole,
} from '@/pages/restaurant-panel/staffFormShared';

describe('fixed Access Level roles', () => {
  it('defaults to POS register modules when pos_manager is selected', () => {
    const preset = ROLE_PRESETS.pos_manager;
    expect(preset.pos).toBe(true);
    expect(preset.orders).toBe(true);
    expect(preset.menu).toBe(true);
    expect(preset.tables).toBe(true);
    expect(preset.reservations).toBe(false);
    expect(preset.takeaway).toBe(false);
    expect(preset.kds).toBe(false);
    expect(preset.inventory).toBe(false);
  });

  it('includes all four Access Level role cards', () => {
    expect(ROLES.map((r) => r.id)).toEqual(['waiter', 'manager', 'kitchen', 'pos_manager']);
  });

  it('detects each preset exactly and returns null for custom combos', () => {
    const roles: StaffRole[] = ['waiter', 'manager', 'kitchen', 'pos_manager'];
    for (const id of roles) {
      expect(detectRoleFromPermissions(ROLE_PRESETS[id])).toBe(id);
    }
    expect(
      detectRoleFromPermissions({
        ...ROLE_PRESETS.waiter,
        kds: true,
      }),
    ).toBeNull();
  });

  it('enabledPermissionLabels match Waiter and POS Manager presets', () => {
    expect(enabledPermissionLabels('waiter')).toEqual(['Tables', 'Orders']);
    expect(enabledPermissionLabels('pos_manager')).toEqual(['Menu', 'Tables', 'POS', 'Orders']);
  });

  it('updates the main-column grid from ROLE_PRESETS for every role', () => {
    const roles: StaffRole[] = ['waiter', 'manager', 'kitchen', 'pos_manager'];

    for (const role of roles) {
      const permissions = ROLE_PRESETS[role];
      const { unmount } = render(<ModulePermissionsGrid permissions={permissions} />);

      for (const { key, label } of permissionFields) {
        const card = screen.getByTestId(`module-perm-card-${key}`);
        expect(card).toHaveAttribute('data-enabled', permissions[key] ? 'true' : 'false');
        expect(card).toHaveTextContent(label);
      }

      unmount();
    }
  });

  it('renders a non-interactive module grid (no switches, buttons, or roles)', () => {
    const { container } = render(<ModulePermissionsGrid permissions={ROLE_PRESETS.pos_manager} />);
    const grid = screen.getByTestId('module-permissions-grid');

    expect(grid.querySelectorAll('[role="switch"]')).toHaveLength(0);
    expect(grid.querySelectorAll('button')).toHaveLength(0);
    expect(grid.querySelectorAll('input')).toHaveLength(0);
    expect(container.querySelectorAll('[role="button"]')).toHaveLength(0);

    expect(screen.getAllByTestId(/module-perm-card-/)).toHaveLength(8);
    expect(screen.getByTestId('module-perm-card-pos')).toHaveTextContent('Point of sale access');
    expect(screen.getByTestId('module-perm-card-kds')).toHaveTextContent('Kitchen display system');
  });
});
