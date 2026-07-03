import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const useStaffPermission = vi.fn();

vi.mock('@/contexts/StaffPermissionContext', () => ({
  useStaffPermission: () => useStaffPermission(),
}));

import StaffModuleRouteGuard from '@/components/guards/StaffModuleRouteGuard';

describe('StaffModuleRouteGuard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  function renderAt(path: string) {
    return render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route element={<StaffModuleRouteGuard />}>
            <Route path="/restaurant-staff" element={<div>Staff home</div>} />
            <Route path="/restaurant-staff/menu" element={<div>Menu page</div>} />
            <Route path="/restaurant-staff/live-orders" element={<div>KDS page</div>} />
            <Route path="/restaurant-staff/walkin" element={<div>Walk-in page</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
  }

  it('redirects menu-only staff away from KDS', async () => {
    useStaffPermission.mockReturnValue({
      canAccess: (module: string) => module === 'menu',
    });

    renderAt('/restaurant-staff/live-orders');

    expect(await screen.findByText('Staff home')).toBeInTheDocument();
    expect(screen.queryByText('KDS page')).not.toBeInTheDocument();
  });

  it('allows menu staff to open menu route', () => {
    useStaffPermission.mockReturnValue({
      canAccess: (module: string) => module === 'menu',
    });

    renderAt('/restaurant-staff/menu');

    expect(screen.getByText('Menu page')).toBeInTheDocument();
  });

  it('blocks walk-in route without tables permission', async () => {
    useStaffPermission.mockReturnValue({
      canAccess: (module: string) => module === 'menu',
    });

    renderAt('/restaurant-staff/walkin');

    expect(await screen.findByText('Staff home')).toBeInTheDocument();
    expect(screen.queryByText('Walk-in page')).not.toBeInTheDocument();
  });

  it('allows full-permission staff into guarded routes', () => {
    useStaffPermission.mockReturnValue({
      canAccess: () => true,
    });

    renderAt('/restaurant-staff/live-orders');

    expect(screen.getByText('KDS page')).toBeInTheDocument();
  });
});
