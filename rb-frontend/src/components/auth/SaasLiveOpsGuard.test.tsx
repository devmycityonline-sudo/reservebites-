import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { render, screen, waitFor } from '@testing-library/react';

vi.mock('@/hooks/useBranchContext', () => ({
  useBranchContext: vi.fn(),
}));

vi.mock('@/hooks/useStaffSaasAccess', () => ({
  useStaffSaasAccess: vi.fn(),
}));

vi.mock('@/lib/staffAuth', async () => {
  const actual = await vi.importActual<typeof import('@/lib/staffAuth')>('@/lib/staffAuth');
  return {
    ...actual,
    isStaffAuthenticated: vi.fn(),
    getStaffRestaurantSlug: vi.fn(() => null),
    getStaffBranchCode: vi.fn(() => null),
  };
});

vi.mock('@/services/saasBillingApi', () => ({
  saasBillingApi: {
    getSubscription: vi.fn(),
  },
}));

vi.mock('@/lib/saasBillingUtils', async () => {
  const actual = await vi.importActual<typeof import('@/lib/saasBillingUtils')>(
    '@/lib/saasBillingUtils',
  );
  return {
    ...actual,
    liveOpsAllowed: vi.fn(),
  };
});

import SaasLiveOpsGuard from '@/components/auth/SaasLiveOpsGuard';
import { useBranchContext } from '@/hooks/useBranchContext';
import { useStaffSaasAccess } from '@/hooks/useStaffSaasAccess';
import { liveOpsAllowed } from '@/lib/saasBillingUtils';
import { isStaffAuthenticated } from '@/lib/staffAuth';
import { saasBillingApi } from '@/services/saasBillingApi';

function renderGuard(children = <div>Guarded live ops</div>) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/live-ops']}>
        <Routes>
          <Route path="/live-ops" element={<SaasLiveOpsGuard>{children}</SaasLiveOpsGuard>} />
          <Route path="/restaurant-staff/invalid" element={<div>Staff login redirect</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('SaasLiveOpsGuard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(isStaffAuthenticated).mockReturnValue(false);
    vi.mocked(useStaffSaasAccess).mockReturnValue({
      snapshot: null,
      access: null,
      features: undefined,
      liveOpsAllowed: false,
      isLoading: false,
      isError: false,
      refresh: vi.fn(),
    });
  });

  it('renders children when owner has restaurantId and live ops allowed', async () => {
    vi.mocked(useBranchContext).mockReturnValue({
      restaurantId: 42,
      branchId: 7,
      isOwner: true,
      isStaff: false,
      user: null,
    });
    vi.mocked(saasBillingApi.getSubscription).mockResolvedValue({
      status: 'active',
    } as never);
    vi.mocked(liveOpsAllowed).mockReturnValue(true);

    renderGuard();

    expect(await screen.findByText('Guarded live ops')).toBeInTheDocument();
  });

  it('blocks owner when restaurantId is missing (does not pass through)', () => {
    vi.mocked(useBranchContext).mockReturnValue({
      restaurantId: null,
      branchId: null,
      isOwner: true,
      isStaff: false,
      user: null,
    });

    renderGuard();

    expect(screen.queryByText('Guarded live ops')).not.toBeInTheDocument();
    expect(screen.getByText('Select a restaurant')).toBeInTheDocument();
    expect(saasBillingApi.getSubscription).not.toHaveBeenCalled();
  });

  it('redirects staff to login when restaurantId is missing (does not pass through)', () => {
    vi.mocked(isStaffAuthenticated).mockReturnValue(true);
    vi.mocked(useBranchContext).mockReturnValue({
      restaurantId: null,
      branchId: null,
      isOwner: false,
      isStaff: true,
      user: null,
    });
    vi.mocked(useStaffSaasAccess).mockReturnValue({
      snapshot: null,
      access: null,
      features: undefined,
      liveOpsAllowed: true,
      isLoading: false,
      isError: false,
      refresh: vi.fn(),
    });

    renderGuard();

    expect(screen.queryByText('Guarded live ops')).not.toBeInTheDocument();
    expect(screen.getByText('Staff login redirect')).toBeInTheDocument();
  });

  it('shows loading for staff while SaaS access is unresolved (no content flash)', () => {
    vi.mocked(isStaffAuthenticated).mockReturnValue(true);
    vi.mocked(useBranchContext).mockReturnValue({
      restaurantId: 10,
      branchId: 2,
      isOwner: false,
      isStaff: true,
      user: null,
    });
    vi.mocked(useStaffSaasAccess).mockReturnValue({
      snapshot: null,
      access: null,
      features: undefined,
      liveOpsAllowed: false,
      isLoading: true,
      isError: false,
      refresh: vi.fn(),
    });

    renderGuard();

    expect(screen.getByText('Loading...')).toBeInTheDocument();
    expect(screen.queryByText('Guarded live ops')).not.toBeInTheDocument();
  });

  it('denies staff when live ops not allowed', () => {
    vi.mocked(isStaffAuthenticated).mockReturnValue(true);
    vi.mocked(useBranchContext).mockReturnValue({
      restaurantId: 10,
      branchId: 2,
      isOwner: false,
      isStaff: true,
      user: null,
    });
    vi.mocked(useStaffSaasAccess).mockReturnValue({
      snapshot: null,
      access: null,
      features: undefined,
      liveOpsAllowed: false,
      isLoading: false,
      isError: false,
      refresh: vi.fn(),
    });

    renderGuard();

    expect(screen.queryByText('Guarded live ops')).not.toBeInTheDocument();
    expect(screen.getByText(/active subscription plan/i)).toBeInTheDocument();
  });

  it('renders children when staff has restaurantId and live ops allowed', () => {
    vi.mocked(isStaffAuthenticated).mockReturnValue(true);
    vi.mocked(useBranchContext).mockReturnValue({
      restaurantId: 10,
      branchId: 2,
      isOwner: false,
      isStaff: true,
      user: null,
    });
    vi.mocked(useStaffSaasAccess).mockReturnValue({
      snapshot: null,
      access: null,
      features: undefined,
      liveOpsAllowed: true,
      isLoading: false,
      isError: false,
      refresh: vi.fn(),
    });

    renderGuard();

    expect(screen.getByText('Guarded live ops')).toBeInTheDocument();
  });

  it('shows loading while owner subscription is fetching', async () => {
    vi.mocked(useBranchContext).mockReturnValue({
      restaurantId: 42,
      branchId: 7,
      isOwner: true,
      isStaff: false,
      user: null,
    });
    vi.mocked(saasBillingApi.getSubscription).mockImplementation(
      () => new Promise(() => undefined) as never,
    );

    renderGuard();

    expect(screen.getByText('Loading...')).toBeInTheDocument();
    expect(screen.queryByText('Guarded live ops')).not.toBeInTheDocument();
    await waitFor(() => {
      expect(saasBillingApi.getSubscription).toHaveBeenCalledWith(42);
    });
  });
});
