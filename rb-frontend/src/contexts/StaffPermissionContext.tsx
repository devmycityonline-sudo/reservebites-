import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import {
  DEFAULT_STAFF_PERMISSIONS,
  buildStaffLoginPath,
  getStaffAccessToken,
  getStaffBranchCode,
  getStaffBranchId,
  getStaffBranchName,
  getStaffName,
  getStaffPermissions,
  getStaffRestaurantId,
  getStaffRestaurantName,
  getStaffRestaurantSlug,
  isStaffAuthenticated,
  PANEL_MODULE_TO_PERMISSION,
  STAFF_BRANCH_CHANGED_EVENT,
  STAFF_KEYS,
  type StaffPermissions,
} from '@/lib/staffAuth';
import { staffLogout } from '@/lib/staffHttp';
import { useStaffSessionKeepAlive } from '@/hooks/useStaffSessionKeepAlive';
import { PanelPageSearchProvider } from '@/context/PanelPageSearchContext';

interface StaffPermissionContextType {
  permissions: StaffPermissions;
  staffId: number | null;
  restaurantId: number | null;
  branchId: number | null;
  restaurantName: string | null;
  branchName: string | null;
  staffName: string | null;
  isAuthenticated: boolean;
  canAccess: (module: keyof StaffPermissions) => boolean;
  canAccessPanelModule: (panelKey: string) => boolean;
  logout: () => Promise<void>;
  refreshFromStorage: () => void;
}

const StaffPermissionContext = createContext<StaffPermissionContextType | null>(null);

function readNumber(key: string): number | null {
  const raw = localStorage.getItem(key);
  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

export const StaffPermissionProvider = ({ children }: { children: React.ReactNode }) => {
  const navigate = useNavigate();
  const [version, setVersion] = useState(0);

  const refreshFromStorage = useCallback(() => {
    setVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    const onBranchChanged = () => refreshFromStorage();
    window.addEventListener(STAFF_BRANCH_CHANGED_EVENT, onBranchChanged);
    return () => window.removeEventListener(STAFF_BRANCH_CHANGED_EVENT, onBranchChanged);
  }, [refreshFromStorage]);

  useStaffSessionKeepAlive(true);

  const value = useMemo<StaffPermissionContextType>(() => {
    void version;
    const permissions = getStaffPermissions();
    const canAccess = (module: keyof StaffPermissions) => permissions[module] === true;
    const canAccessPanelModule = (panelKey: string) => {
      const permKey = PANEL_MODULE_TO_PERMISSION[panelKey];
      if (!permKey) return false;
      return canAccess(permKey);
    };

    return {
      permissions,
      staffId: readNumber(STAFF_KEYS.staffId),
      restaurantId: getStaffRestaurantId(),
      branchId: getStaffBranchId(),
      restaurantName: getStaffRestaurantName(),
      branchName: getStaffBranchName(),
      staffName: getStaffName(),
      isAuthenticated: isStaffAuthenticated(),
      canAccess,
      canAccessPanelModule,
      refreshFromStorage,
      logout: async () => {
        const loginPath = buildStaffLoginPath(getStaffRestaurantSlug(), getStaffBranchCode());
        await staffLogout();
        refreshFromStorage();
        navigate(loginPath, { replace: true });
      },
    };
  }, [navigate, refreshFromStorage, version]);

  return (
    <StaffPermissionContext.Provider value={value}>
      <PanelPageSearchProvider>{children}</PanelPageSearchProvider>
    </StaffPermissionContext.Provider>
  );
};

export const useStaffPermission = () => {
  const context = useContext(StaffPermissionContext);
  if (!context) {
    return {
      permissions: DEFAULT_STAFF_PERMISSIONS,
      staffId: null,
      restaurantId: null,
      branchId: null,
      restaurantName: null,
      branchName: null,
      staffName: null,
      isAuthenticated: Boolean(getStaffAccessToken()),
      canAccess: () => false,
      canAccessPanelModule: () => false,
      logout: async () => {},
      refreshFromStorage: () => {},
    };
  }
  return context;
};
