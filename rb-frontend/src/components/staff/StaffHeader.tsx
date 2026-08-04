import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, LogOut, MapPin, Menu } from 'lucide-react';

import PanelNavSearch, { type SearchableNavPage } from '@/components/panel/PanelNavSearch';
import PosPinGate from '@/components/pos/PosPinGate';
import { Button } from '@/components/ui/button';
import {
  buildStaffLoginPath,
  clearStaffSession,
  getRestaurantInitials,
  getStaffBranchCode,
  getStaffBranchId,
  getStaffBranchName,
  getStaffName,
  getStaffPermissions,
  getStaffPosSessionId,
  getStaffRefreshToken,
  getStaffRestaurantLogo,
  getStaffRestaurantName,
  getStaffRestaurantSlug,
} from '@/lib/staffAuth';
import { resolveMediaUrl } from '@/lib/mediaUrl';
import { staffHttp } from '@/lib/staffHttp';
import { getStoredPosDeviceSession } from '@/lib/deviceSession';

type MeUser = {
  full_name?: string;
  username?: string;
};

type MeResponse = {
  user: MeUser;
};

type StaffHeaderProps = {
  onMenuClick?: () => void;
  searchablePages?: SearchableNavPage[];
};

const StaffHeader = ({ onMenuClick, searchablePages = [] }: StaffHeaderProps) => {
  const navigate = useNavigate();
  const [displayName, setDisplayName] = useState<string>(() => getStaffName() ?? 'Staff');
  const [logoutPinOpen, setLogoutPinOpen] = useState(false);

  const restaurantName = getStaffRestaurantName() ?? 'Restaurant';
  const branchName = getStaffBranchName();
  const restaurantLogo = getStaffRestaurantLogo();
  const branchLabel = branchName && branchName.trim().length > 0 ? branchName : 'All Branches';
  const initials = useMemo(() => getRestaurantInitials(restaurantName), [restaurantName]);

  useEffect(() => {
    let cancelled = false;

    const loadProfile = async () => {
      try {
        const { data } = await staffHttp.get<MeResponse>('/api/auth/me/');
        const name = data.user?.full_name || data.user?.username;
        if (!cancelled && name) {
          setDisplayName(name);
          localStorage.setItem('staff_name', name);
        }
      } catch {
        const cached = getStaffName();
        if (!cancelled && cached) {
          setDisplayName(cached);
        }
      }
    };

    void loadProfile();
    return () => {
      cancelled = true;
    };
  }, []);

  const finishLogout = async () => {
    const slug = getStaffRestaurantSlug();
    const code = getStaffBranchCode();
    const refresh = getStaffRefreshToken();
    try {
      if (refresh) {
        const branchId = getStaffBranchId();
        const sessionId = getStaffPosSessionId();
        await staffHttp.post('/api/auth/logout/', {
          refresh,
          ...(branchId && getStaffPermissions().pos && sessionId
            ? { release_pos_slot: true, branch_id: branchId, session_id: sessionId }
            : branchId && getStaffPermissions().pos
              ? { release_pos_slot: true, branch_id: branchId }
              : {}),
        });
      }
    } catch {
      // Always clear session even if blacklist fails
    } finally {
      clearStaffSession();
      navigate(buildStaffLoginPath(slug, code), { replace: true });
    }
  };

  const handleLogout = () => {
    if (getStaffPermissions().pos) {
      const stored = getStoredPosDeviceSession();
      const branchId = stored?.branchId || getStaffBranchId();
      const sessionId = stored?.sessionId || getStaffPosSessionId();
      if (branchId && sessionId) {
        setLogoutPinOpen(true);
        return;
      }
    }
    void finishLogout();
  };

  if (logoutPinOpen) {
    const stored = getStoredPosDeviceSession();
    const branchId = stored?.branchId || getStaffBranchId();
    const sessionId = stored?.sessionId || getStaffPosSessionId();
    if (branchId && sessionId) {
      return (
        <PosPinGate
          branchId={branchId}
          sessionId={sessionId}
          mode="logout"
          onUnlocked={() => {
            setLogoutPinOpen(false);
            void finishLogout();
          }}
          onCancel={() => setLogoutPinOpen(false)}
        />
      );
    }
  }

  return (
    <header className="sticky top-0 z-50 border-b border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900">
      <div className="flex h-16 items-center gap-3 px-4 lg:px-6">
        {onMenuClick ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="shrink-0 lg:hidden"
            onClick={onMenuClick}
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </Button>
        ) : null}

        <div className="flex min-w-0 items-center gap-3 sm:max-w-[40%] sm:shrink-0">
          {restaurantLogo ? (
            <img
              src={resolveMediaUrl(restaurantLogo)}
              alt={`${restaurantName} logo`}
              className="h-10 w-10 shrink-0 rounded-lg border border-gray-200 object-cover dark:border-gray-700"
            />
          ) : (
            <div
              aria-hidden
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-sm font-semibold text-white"
            >
              {initials}
            </div>
          )}

          <div className="min-w-0">
            <p className="truncate font-semibold text-gray-900 dark:text-white">{restaurantName}</p>
            <p className="mt-0.5 flex items-center gap-1 truncate text-sm text-gray-500 dark:text-gray-400">
              <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span className="truncate">{branchLabel}</span>
            </p>
          </div>
        </div>

        {searchablePages.length > 0 ? (
          <PanelNavSearch
            pages={searchablePages}
            className="hidden min-w-0 flex-1 sm:block"
            placeholder="Search pages…"
          />
        ) : (
          <div className="hidden flex-1 sm:block" />
        )}

        <div className="flex shrink-0 items-center gap-2">
          <p className="hidden max-w-[140px] truncate text-sm font-medium text-gray-700 dark:text-gray-300 md:block">
            {displayName}
          </p>

          <button
            type="button"
            className="rounded-lg border border-gray-200 p-2 text-gray-600 transition hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
            aria-label="Notifications"
          >
            <Bell className="h-5 w-5" />
          </button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1.5 rounded-lg"
            onClick={() => void handleLogout()}
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">Logout</span>
          </Button>
        </div>
      </div>
    </header>
  );
};

export default StaffHeader;
