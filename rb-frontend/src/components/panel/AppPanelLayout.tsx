import { useMemo } from "react";
import { Link, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";

import { AudioLines, ClipboardList, LayoutDashboard, LockKeyhole, Monitor, Package, Receipt, SquareMenu, Store, TableProperties, CheckCircle2, Users } from "lucide-react";



import PanelLayout, { type PanelNavItem, type PanelRole } from "@/components/panel/PanelLayout";
import StaffBranchSwitcher from '@/components/staff/StaffBranchSwitcher';
import { useStaffPermission } from "@/contexts/StaffPermissionContext";
import { useStaffSaasAccess } from "@/hooks/useStaffSaasAccess";
import { featureEnabled } from "@/lib/saasBillingUtils";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type StaffPermissionMap = Record<string, string[]>;

export const defaultStaffPermissions: StaffPermissionMap = {
  live_orders: ["view", "update"],
  menu_management: ["view", "update"],
  table_management: ["view", "update"],
  walkin_queue: ["view", "update"],
  reservations: ["view", "update"],
  takeaway_drive: ["view", "update"],
  order_history: ["view", "update"],
  inventory: ["view", "update"],
};

export type AppPanelRole = PanelRole | "restaurant_staff";

type AppPanelLayoutProps = {
  role: AppPanelRole;
  permissions?: StaffPermissionMap;
  restaurantName?: string;
  branchName?: string;
  profileName: string;
  pageTitle?: string;
  children: React.ReactNode;
};

type StaffNavKey = keyof typeof defaultStaffPermissions;

type StaffModule = {
  key: StaffNavKey;
  label: string;
  path: string;
  icon: React.ComponentType<{ className?: string }>;
};

const staffModules: StaffModule[] = [
  { key: "live_orders", label: "Live Orders", path: "/restaurant-staff/live-orders", icon: AudioLines },
  { key: "menu_management", label: "Menu Management", path: "/restaurant-staff/menu", icon: SquareMenu },
  { key: "table_management", label: "Table Management", path: "/restaurant-staff/tables", icon: TableProperties },
  { key: "walkin_queue", label: "Walk-in Queue", path: "/restaurant-staff/walkin", icon: Users },
  { key: "reservations", label: "Reservations", path: "/restaurant-staff/reservations", icon: ClipboardList },
  { key: "takeaway_drive", label: "Takeaway & Drive", path: "/restaurant-staff/takeaway", icon: Store },
  { key: "order_history", label: "Order History", path: "/restaurant-staff/orders", icon: Receipt },
  { key: "inventory", label: "Inventory", path: "/restaurant-staff/inventory", icon: Package },
];

export function getStaffModuleIcon(panelKey: string): React.ComponentType<{ className?: string }> {
  if (panelKey === "pos") return Monitor;
  const module = staffModules.find((entry) => entry.key === panelKey);
  return module?.icon ?? Package;
}

const buildStaffNavItemsWithPos = (
  permissions: StaffPermissionMap,
  includePos: boolean,
): PanelNavItem[] => {
  const items = buildStaffNavItems(permissions);
  if (includePos) {
    items.push({ label: "POS", path: "/pos", icon: Monitor });
  }
  return items;
};

export const staffPermissionKeys = defaultStaffPermissions;

export const buildStaffNavItems = (permissions: StaffPermissionMap): PanelNavItem[] => {
  const items: PanelNavItem[] = [
    { label: "Dashboard", path: "/restaurant-staff", icon: LayoutDashboard, end: true },
  ];

  staffModules.forEach((module) => {
    if ((permissions[module.key] ?? []).includes("view")) {
      items.push({ label: module.label, path: module.path, icon: module.icon });
    }
  });

  return items;
};

export const firstPermittedStaffPath = (permissions: StaffPermissionMap) => {
  const navItems = buildStaffNavItems(permissions);
  return navItems[0]?.path ?? "/restaurant-staff";
};

export const canAccessStaffRoute = (pathname: string, permissions: StaffPermissionMap) => {
  const navItems = buildStaffNavItems(permissions);
  return navItems.some((item) => pathname === item.path);
};

export const AppPageTransition = ({ children }: { children: React.ReactNode }) => {
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.25, ease: "easeOut" }}>
      {children}
    </motion.div>
  );
};

export const AppCard = ({ children, className }: { children: React.ReactNode; className?: string }) => {
  return <div className={cn("rounded-2xl border border-slate-100 bg-white shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-orange-100 hover:shadow-lg hover:shadow-orange-100/60", className)}>{children}</div>;
};

export const AppSection = ({ children, className }: { children: React.ReactNode; className?: string }) => {
  return <section className={cn("space-y-4", className)}>{children}</section>;
};

export const AppTable = ({ children, className }: { children: React.ReactNode; className?: string }) => {
  return <div className={cn("overflow-x-auto rounded-2xl border border-slate-100 bg-white shadow-sm", className)}>{children}</div>;
};

export const AppSidebar = () => null;
export const AppTopbar = () => null;

const StaffAccessDenied = ({ fallbackPath }: { fallbackPath: string }) => {
  return (
    <div className="relative grid min-h-[66vh] place-items-center overflow-hidden rounded-[32px] border border-orange-100/70 bg-[radial-gradient(circle_at_20%_10%,rgba(249,115,22,0.18),transparent_45%),radial-gradient(circle_at_85%_75%,rgba(249,115,22,0.12),transparent_40%),#f8fafc] p-6">
      <motion.div
        aria-hidden
        animate={{ rotate: 360 }}
        transition={{ repeat: Infinity, duration: 18, ease: "linear" }}
        className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full border border-orange-200/70"
      />
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="w-full max-w-xl rounded-3xl border border-white/60 bg-white/80 p-8 text-center shadow-2xl shadow-orange-100/60 backdrop-blur-xl">
        <motion.div animate={{ y: [0, -6, 0] }} transition={{ repeat: Infinity, duration: 2.8, ease: "easeInOut" }} className="mx-auto grid h-24 w-24 place-items-center rounded-[28px] border border-orange-100 bg-gradient-to-br from-orange-50 to-white text-orange-500 shadow-lg shadow-orange-100/60">
          <LockKeyhole className="h-9 w-9" />
        </motion.div>
        <h2 className="mt-5 text-2xl font-semibold text-slate-800">Access denied</h2>
        <p className="mt-2 text-sm text-slate-500">This route is not available for your staff role. Ask your restaurant owner to grant access.</p>
        <Link
          to={fallbackPath}
          className="mt-6 inline-flex items-center justify-center rounded-2xl bg-gradient-to-r from-orange-500 to-orange-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-all duration-300 hover:scale-[1.02] hover:shadow-lg hover:shadow-orange-100/60 active:scale-[0.98]"
        >
          Go to allowed page
        </Link>
      </motion.div>
    </div>
  );
};

const StaffEmptyState = ({ fallbackPath }: { fallbackPath: string }) => {
  return (
    <div className="grid min-h-[60vh] place-items-center rounded-[32px] border border-orange-100/60 bg-[radial-gradient(circle_at_10%_15%,rgba(249,115,22,0.15),transparent_35%),#f8fafc] p-6">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="w-full max-w-xl rounded-3xl border border-white/60 bg-white/85 p-8 text-center shadow-xl shadow-orange-100/60 backdrop-blur-xl">
        <motion.div animate={{ y: [0, -6, 0] }} transition={{ repeat: Infinity, duration: 2.8, ease: "easeInOut" }} className="mx-auto grid h-20 w-20 place-items-center rounded-full border border-orange-100 bg-orange-50 text-orange-500 shadow-sm">
          <CheckCircle2 className="h-9 w-9" />
        </motion.div>
        <h2 className="mt-5 text-2xl font-semibold text-slate-800">Your access is being set up</h2>
        <p className="mt-2 text-sm text-slate-500">Contact your restaurant owner for access.</p>
        <Link
          to={fallbackPath}
          className="mt-6 inline-flex items-center justify-center rounded-2xl bg-gradient-to-r from-orange-500 to-orange-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-all duration-300 hover:scale-[1.02] hover:shadow-lg hover:shadow-orange-100/60 active:scale-[0.98]"
        >
          Go to allowed page
        </Link>
      </motion.div>
    </div>
  );
};

export const AppPanelLayout = ({ role, permissions = defaultStaffPermissions, restaurantName = "Spice Garden", branchName = "MG Road Branch", profileName, pageTitle, children }: AppPanelLayoutProps) => {
  const { pathname } = useLocation();
  const { canAccess, logout } = useStaffPermission();
  const { features, access } = useStaffSaasAccess();
  const posEntitled = featureEnabled(
    { status: access?.status ?? undefined, access: { features: features ?? access?.features } },
    "pos",
  );
  // Permission alone is not enough — hide POS when the branch has no POS plan/add-on.
  const includePos = role === "restaurant_staff" && canAccess("pos") && posEntitled;
  const navItems = useMemo(
    () => (role === "restaurant_staff" ? buildStaffNavItemsWithPos(permissions, includePos) : []),
    [permissions, role, includePos],
  );
  const fallbackPath = firstPermittedStaffPath(permissions);
  const isAllowed =
    canAccessStaffRoute(pathname, permissions) ||
    pathname === "/restaurant-staff" ||
    (includePos && pathname === "/pos");
  const topbarLeft = (
    <div className="flex min-w-0 items-center gap-2">
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-slate-800">{restaurantName}</p>
        <p className="truncate text-xs text-slate-500">{branchName}</p>
      </div>
      {role === "restaurant_staff" ? <StaffBranchSwitcher /> : null}
    </div>
  );

  if (role !== "restaurant_staff") {
    return <PanelLayout role={role as PanelRole} navItems={navItems} brand="ReserveBites" profileName={profileName} pageTitle={pageTitle} topbarLeft={topbarLeft}>{children}</PanelLayout>;
  }

  return (
    <PanelLayout
      role="restaurant_staff"
      navItems={navItems}
      brand="ReserveBites Staff"
      profileName={profileName}
      pageTitle={pageTitle}
      topbarLeft={topbarLeft}
      onLogout={() => void logout()}
    >
      {navItems.length ? (isAllowed ? children : <StaffAccessDenied fallbackPath={fallbackPath} />) : <StaffEmptyState fallbackPath={fallbackPath} />}
    </PanelLayout>
  );
};

export const RestaurantPanelLayout = AppPanelLayout;

export default AppPanelLayout;
