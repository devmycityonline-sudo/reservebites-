import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Outlet, useNavigate, useSearchParams } from 'react-router-dom';

import { Loader2 } from 'lucide-react';

import axios from 'axios';

import { pickOrderEligibleBranch } from '@/lib/branchUtils';
import { expireAuthSession, getOwnerAccessToken } from '@/lib/auth';
import { PanelPageSearchProvider } from '@/context/PanelPageSearchContext';
import {
  getActiveBranchId,
  getActiveRestaurantId,
  getBranches,
  getMyRestaurants,
  setActiveRestaurantAndBranch,
} from '@/services/restaurantService';
import type { Branch, RestaurantListItem } from '@/types/restaurant';

export type RestaurantWithBranches = RestaurantListItem & { branches: Branch[] };

type OwnerPanelContextValue = {
  restaurantId: number | null;
  branchId: number | null;
  restaurants: RestaurantWithBranches[];
  activeRestaurant: RestaurantWithBranches | null;
  activeBranch: Branch | null;
  loading: boolean;
  switchBranch: (restaurant: RestaurantWithBranches, branch: Branch) => void;
  refreshContext: () => Promise<void>;
};

const OwnerPanelContext = createContext<OwnerPanelContextValue | null>(null);

const pickBranch = (
  restaurant: RestaurantWithBranches,
  preferredBranchId?: number | null,
  requirePreferred = false,
) => {
  if (preferredBranchId) {
    const match = restaurant.branches.find((b) => b.id === preferredBranchId);
    if (match) return match;
    if (requirePreferred) return null;
  }
  return (
    pickOrderEligibleBranch(restaurant.branches) ??
    restaurant.branches[0] ??
    null
  );
};

const pickRestaurant = (
  list: RestaurantWithBranches[],
  preferredRestaurantId?: number | null,
  preferredBranchId?: number | null,
  options?: { requirePreferredRestaurant?: boolean; requirePreferredBranch?: boolean },
) => {
  if (!list.length) return { restaurant: null as RestaurantWithBranches | null, branch: null as Branch | null };

  const requirePreferredRestaurant = Boolean(options?.requirePreferredRestaurant);
  const requirePreferredBranch = Boolean(options?.requirePreferredBranch);

  if (requirePreferredRestaurant && preferredRestaurantId) {
    const restaurant = list.find((r) => r.id === preferredRestaurantId) ?? null;
    if (!restaurant) return { restaurant: null, branch: null };
    const branch = pickBranch(restaurant, preferredBranchId, requirePreferredBranch);
    return { restaurant, branch };
  }

  let restaurant =
    (preferredRestaurantId
      ? list.find((r) => r.id === preferredRestaurantId)
      : null) ??
    list.find((r) => r.id === getActiveRestaurantId()) ??
    list[0];

  let branch = restaurant
    ? pickBranch(restaurant, preferredBranchId ?? getActiveBranchId(), requirePreferredBranch)
    : null;

  if (!branch && !requirePreferredBranch) {
    for (const candidate of list) {
      const nextBranch = pickBranch(candidate, preferredBranchId);
      if (nextBranch) {
        restaurant = candidate;
        branch = nextBranch;
        break;
      }
    }
  }

  return { restaurant: restaurant ?? null, branch };
};

export const openOwnerDashboard = async (restaurantId: number) => {
  const branches = await getBranches(restaurantId);
  const branch = pickOrderEligibleBranch(branches) ?? branches[0] ?? null;
  if (branch) {
    setActiveRestaurantAndBranch(restaurantId, branch.id);
    return `/restaurant-panel?restaurant=${restaurantId}`;
  }
  return '/restaurant-panel/branches';
};

export function OwnerPanelProvider({ children }: { children?: ReactNode }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();

  const [loading, setLoading] = useState(true);
  const [restaurants, setRestaurants] = useState<RestaurantWithBranches[]>([]);
  const [activeRestaurant, setActiveRestaurant] = useState<RestaurantWithBranches | null>(null);
  const [activeBranch, setActiveBranch] = useState<Branch | null>(null);

  const restaurantParam = searchParams.get('restaurant');
  const branchParam = searchParams.get('branch');
  const preferredRestaurantId = restaurantParam ? Number(restaurantParam) : null;
  const preferredBranchId = branchParam ? Number(branchParam) : null;
  const hasExplicitRestaurant =
    restaurantParam != null &&
    restaurantParam.trim() !== '' &&
    Number.isFinite(preferredRestaurantId) &&
    (preferredRestaurantId as number) > 0;
  const hasExplicitBranch =
    branchParam != null &&
    branchParam.trim() !== '' &&
    Number.isFinite(preferredBranchId) &&
    (preferredBranchId as number) > 0;

  const applySelection = useCallback(
    (
      list: RestaurantWithBranches[],
      restId?: number | null,
      branchId?: number | null,
      options?: { requirePreferredRestaurant?: boolean; requirePreferredBranch?: boolean },
    ) => {
      const { restaurant, branch } = pickRestaurant(list, restId, branchId, options);
      if (restaurant && branch) {
        setActiveRestaurantAndBranch(restaurant.id, branch.id);
        setActiveRestaurant(restaurant);
        setActiveBranch(branch);
        return true;
      }
      setActiveRestaurant(null);
      setActiveBranch(null);
      return false;
    },
    [],
  );

  const loadContext = useCallback(
    async (preferUrlRestaurant = false) => {
      if (!getOwnerAccessToken()) {
        navigate('/restaurant/login', { replace: true });
        return;
      }

      const list = await getMyRestaurants();
      if (!list.length) {
        navigate('/restaurant/application');
        return;
      }

      const withBranches = await Promise.all(
        list.map(async (restaurant) => {
          const branches = await getBranches(restaurant.id);
          return { ...restaurant, branches };
        }),
      );

      setRestaurants(withBranches);

      const restId =
        preferUrlRestaurant && hasExplicitRestaurant
          ? preferredRestaurantId
          : getActiveRestaurantId();
      const branchId =
        preferUrlRestaurant && hasExplicitBranch
          ? preferredBranchId
          : getActiveBranchId();

      const hasBranch = applySelection(withBranches, restId, branchId, {
        requirePreferredRestaurant: preferUrlRestaurant && hasExplicitRestaurant,
        requirePreferredBranch: preferUrlRestaurant && hasExplicitBranch,
      });

      if (!hasBranch) {
        navigate('/restaurant-panel/branches');
      }
    },
    [
      applySelection,
      navigate,
      preferredRestaurantId,
      preferredBranchId,
      hasExplicitRestaurant,
      hasExplicitBranch,
    ],
  );

  const syncFromStorage = useCallback(() => {
    setRestaurants((current) => {
      if (!current.length) return current;
      applySelection(current, getActiveRestaurantId(), getActiveBranchId());
      return current;
    });
  }, [applySelection]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      try {
        await loadContext(true);
      } catch (err) {
        if (cancelled) return;
        const status = axios.isAxiosError(err) ? err.response?.status : undefined;
        if (status === 401 || status === 403) {
          expireAuthSession('restaurant_owner', { redirect: true });
          return;
        }
        console.error('Failed to load owner panel context:', err);
        navigate('/restaurant/application');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [loadContext, navigate]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (
        event.key === 'rb_owner_active_restaurant_id' ||
        event.key === 'rb_owner_active_branch_id'
      ) {
        syncFromStorage();
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [syncFromStorage]);

  const switchBranch = useCallback(
    (restaurant: RestaurantWithBranches, branch: Branch) => {
      const isRestaurantSwitch = restaurant.id !== activeRestaurant?.id;
      setActiveRestaurantAndBranch(restaurant.id, branch.id);
      setActiveRestaurant(restaurant);
      setActiveBranch(branch);
      if (isRestaurantSwitch) {
        // Clear ALL cached data when switching restaurants
        queryClient.removeQueries();
      } else {
        // Just invalidate when switching branch within same restaurant
        void queryClient.invalidateQueries();
      }
    },
    [queryClient, activeRestaurant?.id],
  );

  const value = useMemo<OwnerPanelContextValue>(
    () => ({
      restaurantId: activeRestaurant?.id ?? null,
      branchId: activeBranch?.id ?? null,
      restaurants,
      activeRestaurant,
      activeBranch,
      loading,
      switchBranch,
      refreshContext: () => loadContext(false),
    }),
    [
      activeRestaurant,
      activeBranch,
      restaurants,
      loading,
      switchBranch,
      loadContext,
    ],
  );

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-10 w-10 animate-spin text-orange-500" />
          <p className="text-sm font-medium text-slate-500">Loading panel...</p>
        </div>
      </div>
    );
  }

  if (children) {
    return (
      <OwnerPanelContext.Provider value={value}>
        <PanelPageSearchProvider>{children}</PanelPageSearchProvider>
      </OwnerPanelContext.Provider>
    );
  }

  return (
    <OwnerPanelContext.Provider value={value}>
      <PanelPageSearchProvider>
        <Outlet />
      </PanelPageSearchProvider>
    </OwnerPanelContext.Provider>
  );
}

export function useOwnerPanelContext(optional = false): OwnerPanelContextValue | null {
  const ctx = useContext(OwnerPanelContext);
  if (!ctx && !optional) {
    throw new Error('useOwnerPanelContext must be used within OwnerPanelProvider');
  }
  return ctx;
}
