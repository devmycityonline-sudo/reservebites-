import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import axios from 'axios';

const acquirePosSession = vi.fn();
const clearStaffSession = vi.fn();
const isStaffAuthenticated = vi.fn();
const getStaffPermissions = vi.fn();
const getStaffBranchId = vi.fn();
const getStaffPosSessionId = vi.fn();
const getStaffRefreshToken = vi.fn();
const getStaffRestaurantSlug = vi.fn();
const getStaffBranchCode = vi.fn();
const getStoredPosDeviceSession = vi.fn();
const savePosDeviceSession = vi.fn();
const useAuth = vi.fn();
const useBranchContext = vi.fn();

vi.mock('@/services/saasBillingApi', () => ({
  saasBillingApi: {
    acquirePosSession: (...args: unknown[]) => acquirePosSession(...args),
  },
}));

vi.mock('@/services/posPinApi', () => ({
  posPinApi: {
    status: vi.fn().mockResolvedValue({
      has_pin: true,
      unlocked: false,
      requires_pin: true,
      length: 4,
      min_length: 4,
      max_length: 4,
      max_failed_attempts: 5,
      lockout_minutes: 15,
    }),
    lock: vi.fn(),
  },
}));

vi.mock('@/lib/staffAuth', async () => {
  const actual = await vi.importActual<typeof import('@/lib/staffAuth')>('@/lib/staffAuth');
  return {
    ...actual,
    clearStaffSession: () => clearStaffSession(),
    isStaffAuthenticated: () => isStaffAuthenticated(),
    getStaffPermissions: () => getStaffPermissions(),
    getStaffBranchId: () => getStaffBranchId(),
    getStaffPosSessionId: () => getStaffPosSessionId(),
    getStaffRefreshToken: () => getStaffRefreshToken(),
    getStaffRestaurantSlug: () => getStaffRestaurantSlug(),
    getStaffBranchCode: () => getStaffBranchCode(),
  };
});

vi.mock('@/lib/deviceSession', () => ({
  getStoredPosDeviceSession: () => getStoredPosDeviceSession(),
  savePosDeviceSession: (...args: unknown[]) => savePosDeviceSession(...args),
}));

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => useAuth(),
}));

vi.mock('@/hooks/useBranchContext', () => ({
  useBranchContext: () => useBranchContext(),
}));

vi.mock('@/hooks/useStaffSessionKeepAlive', () => ({
  useStaffSessionKeepAlive: () => undefined,
}));

vi.mock('@/components/auth/SaasLiveOpsGuard', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/components/pos/PosPinGate', () => ({
  default: () => <div data-testid="pos-pin-gate">PIN gate</div>,
}));

import PosAccessGuard from '@/components/auth/PosAccessGuard';

function renderPos() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/pos']}>
        <Routes>
          <Route
            path="/pos"
            element={
              <PosAccessGuard>
                <div>POS app</div>
              </PosAccessGuard>
            }
          />
          <Route path="/restaurant-staff/:slug/:code/login" element={<div>Staff login page</div>} />
          <Route path="/restaurant-staff/invalid" element={<div>Invalid staff login</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('PosAccessGuard staff prepare', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('localStorage', {
      getItem: vi.fn(() => null),
      setItem: vi.fn(),
      removeItem: vi.fn(),
      clear: vi.fn(),
      key: vi.fn(),
      length: 0,
    });
    useAuth.mockReturnValue({
      isAuthenticated: false,
      isLoading: false,
      user: null,
    });
    useBranchContext.mockReturnValue({ branchId: null });
    isStaffAuthenticated.mockReturnValue(true);
    getStaffPermissions.mockReturnValue({ pos: true });
    getStaffBranchId.mockReturnValue(14);
    getStaffPosSessionId.mockReturnValue(null);
    getStoredPosDeviceSession.mockReturnValue(null);
    getStaffRefreshToken.mockReturnValue('refresh-token');
    getStaffRestaurantSlug.mockReturnValue('demo-rest');
    getStaffBranchCode.mockReturnValue('BR01');
  });

  it('acquires a POS session and shows the PIN gate on success', async () => {
    acquirePosSession.mockResolvedValue({
      session_id: 'sess-1',
      branch_id: 14,
      capacity: 2,
      in_use: 1,
    });

    renderPos();

    expect(screen.getByTestId('pos-preparing')).toBeInTheDocument();

    await waitFor(() => {
      expect(acquirePosSession).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(screen.getByTestId('pos-pin-gate')).toBeInTheDocument();
    });
    expect(savePosDeviceSession).toHaveBeenCalledWith({ sessionId: 'sess-1', branchId: 14 });
  });

  it('redirects to staff login on 401 during session acquire', async () => {
    const err = new axios.AxiosError('Unauthorized');
    err.response = { status: 401, data: {}, statusText: 'Unauthorized', headers: {}, config: {} as never };
    acquirePosSession.mockRejectedValue(err);

    renderPos();

    await waitFor(() => {
      expect(clearStaffSession).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(screen.getByText('Staff login page')).toBeInTheDocument();
    });
  });

  it('shows a bounded error with retry when acquire fails non-auth', async () => {
    acquirePosSession.mockRejectedValue(new Error('POS is at capacity for this branch.'));

    renderPos();

    await waitFor(
      () => {
        expect(screen.getByTestId('pos-prepare-error')).toBeInTheDocument();
      },
      { timeout: 5000 },
    );
    expect(screen.getByText(/POS is at capacity/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Retry/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Back to login/i })).toBeInTheDocument();
  });

  it('shows error when acquire hangs past the timeout', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    acquirePosSession.mockImplementation(
      () => new Promise(() => undefined), // never resolves
    );

    renderPos();
    expect(screen.getByTestId('pos-preparing')).toBeInTheDocument();

    await vi.advanceTimersByTimeAsync(12_500);

    await waitFor(() => {
      expect(screen.getByTestId('pos-prepare-error')).toBeInTheDocument();
    });
    expect(screen.getByText(/timed out/i)).toBeInTheDocument();
    vi.useRealTimers();
  });
});
