import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { render, screen } from '@testing-library/react';

vi.mock('@/context/AuthContext', () => ({
  useAuth: vi.fn(),
}));

vi.mock('@/hooks/useAdminPermissions', () => ({
  useAdminPermissions: vi.fn(),
}));

vi.mock('@/lib/auth', async () => {
  const actual = await vi.importActual<typeof import('@/lib/auth')>('@/lib/auth');
  return {
    ...actual,
    getAdminUser: vi.fn(),
  };
});

import AdminRequireSuperAdmin from '@/components/auth/AdminRequireSuperAdmin';
import { useAuth } from '@/context/AuthContext';
import { useAdminPermissions } from '@/hooks/useAdminPermissions';
import { getAdminUser } from '@/lib/auth';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AdminRequireSuperAdmin />}>
          <Route path="/admin/settlements" element={<div>Settlements secret</div>} />
        </Route>
        <Route path="/admin/restaurants/pending" element={<div>Pending restaurants</div>} />
        <Route path="/admin/login" element={<div>Admin login</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('AdminRequireSuperAdmin', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows loading and does not render protected content while permissions load', () => {
    vi.mocked(useAuth).mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      user: { id: 1, role: 'area_admin' },
      activeRole: 'admin',
      login: vi.fn(),
      logout: vi.fn(),
      logoutRoleStayOnPage: vi.fn(),
      logoutAll: vi.fn(),
      setUser: vi.fn(),
    } as ReturnType<typeof useAuth>);
    vi.mocked(useAdminPermissions).mockReturnValue({
      isSuperAdmin: false,
      isAreaAdmin: true,
      isLoading: true,
      hasPermission: () => false,
      permissions: [],
    } as ReturnType<typeof useAdminPermissions>);
    vi.mocked(getAdminUser).mockReturnValue({ id: 1, role: 'area_admin' } as ReturnType<
      typeof getAdminUser
    >);

    renderAt('/admin/settlements');

    expect(screen.getByText('Loading...')).toBeInTheDocument();
    expect(screen.queryByText('Settlements secret')).not.toBeInTheDocument();
  });

  it('redirects area admins away from super-only settlements without rendering data', () => {
    vi.mocked(useAuth).mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      user: { id: 2, role: 'area_admin' },
      activeRole: 'admin',
      login: vi.fn(),
      logout: vi.fn(),
      logoutRoleStayOnPage: vi.fn(),
      logoutAll: vi.fn(),
      setUser: vi.fn(),
    } as ReturnType<typeof useAuth>);
    vi.mocked(useAdminPermissions).mockReturnValue({
      isSuperAdmin: false,
      isAreaAdmin: true,
      isLoading: false,
      hasPermission: () => false,
      permissions: [],
    } as ReturnType<typeof useAdminPermissions>);
    vi.mocked(getAdminUser).mockReturnValue({ id: 2, role: 'area_admin' } as ReturnType<
      typeof getAdminUser
    >);

    renderAt('/admin/settlements');

    expect(screen.getByText('Pending restaurants')).toBeInTheDocument();
    expect(screen.queryByText('Settlements secret')).not.toBeInTheDocument();
  });

  it('allows super admins to access settlements', () => {
    vi.mocked(useAuth).mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      user: { id: 3, role: 'super_admin', is_super_admin: true },
      activeRole: 'admin',
      login: vi.fn(),
      logout: vi.fn(),
      logoutRoleStayOnPage: vi.fn(),
      logoutAll: vi.fn(),
      setUser: vi.fn(),
    } as ReturnType<typeof useAuth>);
    vi.mocked(useAdminPermissions).mockReturnValue({
      isSuperAdmin: true,
      isAreaAdmin: false,
      isLoading: false,
      hasPermission: () => true,
      permissions: [],
    } as ReturnType<typeof useAdminPermissions>);
    vi.mocked(getAdminUser).mockReturnValue({
      id: 3,
      role: 'super_admin',
      is_super_admin: true,
    } as ReturnType<typeof getAdminUser>);

    renderAt('/admin/settlements');

    expect(screen.getByText('Settlements secret')).toBeInTheDocument();
  });
});
