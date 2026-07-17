import { useEffect, useMemo, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";
import { AnimatePresence, motion } from "framer-motion";
import { getNotifications, markNotificationRead, markAllNotificationsRead } from "@/services/ownerRegisterService";
import {
  AudioLines,
  BarChart3,
  Bell,
  Building2,
  ChefHat,
  ChevronDown,
  ClipboardList,
  HandCoins,
  Headset,
  History,
  IndianRupee,
  LayoutDashboard,
  LockKeyhole,
  MapPin,
  Monitor,
  Menu,
  Megaphone,
  Package,
  Search,
  Settings,
  ShoppingCart,
  SquareMenu,
  Star,
  Store,
  TableProperties,
  Truck,
  UserCircle2,
  Users,
  Percent,
  Gift,
  BadgeCheck,
  ShieldCheck,
  Ticket,
} from "lucide-react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import PanelPageSkeleton from "@/components/panel/PanelPageSkeleton";
import StaffHeader from "@/components/staff/StaffHeader";
import { cn } from "@/lib/utils";

export type PanelRole = "admin" | "restaurant_owner" | "delivery_agent" | "restaurant_staff";

export type PanelNavItem = {
  label: string;
  path: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
  children?: Array<{ label: string; path: string }>;
  superadminOnly?: boolean;
  /** Hide from area-admin sidebar (API denies or default seed lacks access). */
  hideForAreaAdmin?: boolean;
  isNavActive?: (pathname: string) => boolean;
  /** Use a plain anchor instead of NavLink (e.g. external app routes like /pos). */
  plainLink?: boolean;
};

export type PanelNotification = {
  id: string;
  title: string;
  description: string;
  href: string;
  createdAt?: string | null;
};

const menuByRole: Record<PanelRole, PanelNavItem[]> = {
  admin: [
    { label: "Dashboard", path: "/admin", icon: LayoutDashboard, end: true, isNavActive: (pathname) => pathname === "/admin" || pathname === "/admin/area" },
    {
      label: "Restaurants",
      path: "/admin/restaurants",
      icon: Building2,
      isNavActive: (pathname) =>
        pathname.startsWith("/admin/restaurants") &&
        !pathname.startsWith("/admin/restaurants/branches") &&
        pathname !== "/admin/restaurants/add",
    },
    {
      label: "Add Restaurant",
      path: "/admin/restaurants/add",
      icon: Store,
      superadminOnly: true,
    },
    {
      label: "Branches",
      path: "/admin/restaurants/branches",
      icon: MapPin,
      end: true,
    },
    { label: "Categories", path: "/admin/categories", icon: SquareMenu, superadminOnly: true },
    {
      label: "Branch Menus",
      path: "/admin/branch-menus",
      icon: ChefHat,
      superadminOnly: true,
    },
    {
      label: "Catalog Restaurants",
      path: "/admin/catalog/restaurants",
      icon: Store,
      superadminOnly: true,
    },
    {
      label: "Food Items",
      path: "/admin/catalog/food-items",
      icon: ChefHat,
      superadminOnly: true,
    },
    { label: "Users", path: "/admin/users", icon: Users },
    { label: "Orders", path: "/admin/orders", icon: ShoppingCart },
    { label: "Bookings", path: "/admin/bookings", icon: ClipboardList },
    { label: "Walk-in Queues", path: "/admin/walkin-queues", icon: Users },
    { label: "Tables", path: "/admin/tables", icon: TableProperties },
    { label: "Financials", path: "/admin/financials", icon: HandCoins, hideForAreaAdmin: true },
    { label: "Settlements", path: "/admin/settlements", icon: BadgeCheck, hideForAreaAdmin: true },
    { label: "Partner Pay", path: "/admin/delivery-earnings", icon: IndianRupee, hideForAreaAdmin: true },
    { label: "Area Admins", path: "/admin/area-admins", icon: ShieldCheck, superadminOnly: true },
    { label: "Delivery Agents", path: "/admin/agents", icon: Truck },
    {
      label: "Access Control",
      path: "/admin/roles",
      icon: LockKeyhole,
      hideForAreaAdmin: true,
      children: [
        { label: "Roles", path: "/admin/roles" },
        { label: "Permissions", path: "/admin/permissions" },
      ],
    },
    { label: "Offers & Banners", path: "/admin/marketing", icon: Megaphone },
    { label: "Coupons", path: "/admin/coupons", icon: Ticket },
    { label: "Analytics", path: "/admin/analytics", icon: BarChart3 },
    { label: "Support", path: "/admin/support", icon: Headset },
    { label: "Loyalty", path: "/admin/loyalty", icon: Gift, hideForAreaAdmin: true },
    { label: "Settings", path: "/admin/settings", icon: Settings, hideForAreaAdmin: true },
    { label: "Device allocations", path: "/admin/device-allocations", icon: Monitor, hideForAreaAdmin: true },
  ],
  restaurant_owner: [
    { label: "Dashboard", path: "/restaurant-panel", icon: LayoutDashboard },
    { label: "Branches", path: "/restaurant-panel/branches", icon: Building2 },
    { label: "Live Orders", path: "/restaurant-panel/orders", icon: AudioLines },
    { label: "Point of Sale", path: "/pos", icon: Monitor, plainLink: true },
    { label: "Menu Management", path: "/restaurant-panel/menu", icon: SquareMenu },
    { label: "Inventory", path: "/restaurant-panel/inventory", icon: Package,
      children: [
        { label: "Dashboard", path: "/restaurant-panel/inventory" },
        { label: "Items", path: "/restaurant-panel/inventory/items" },
        { label: "Transactions", path: "/restaurant-panel/inventory/transactions" },
        { label: "Purchase requests", path: "/restaurant-panel/inventory/purchase-requests" },
        { label: "Vendors", path: "/restaurant-panel/inventory/vendors" },
        { label: "Purchase orders", path: "/restaurant-panel/inventory/purchase-orders" },
        { label: "PO vs GRN report", path: "/restaurant-panel/inventory/po-variance" },
        { label: "Stock transfers", path: "/restaurant-panel/inventory/transfers" },
        { label: "Stock audit", path: "/restaurant-panel/inventory/audits" },
        { label: "Ingredients (BOM)", path: "/restaurant-panel/inventory/ingredients" },
      ],
    },
    { label: "Table Management", path: "/restaurant-panel/tables", icon: TableProperties },
    { label: "Walk-in Queue", path: "/restaurant-panel/walkin", icon: Users },
    { label: "Reservations", path: "/restaurant-panel/reservations", icon: ClipboardList },
    { label: "Takeaway & Drive", path: "/restaurant-panel/pickup", icon: Store,
      children: [
        { label: "Orders", path: "/restaurant-panel/pickup" },
        { label: "Drive-Through Queue", path: "/restaurant-panel/drive-through/queue" },
        { label: "Drive-through Settings", path: "/restaurant-panel/drive-through/settings" },
      ],
    },
    { label: "Analytics", path: "/restaurant-panel/analytics", icon: BarChart3 },
    { label: "Settlements", path: "/restaurant-panel/settlements", icon: IndianRupee },
    { label: "Reviews", path: "/restaurant-panel/reviews", icon: Star },
    { label: "Offers", path: "/restaurant-panel/offers", icon: Percent },
    { label: "Deals", path: "/restaurant-panel/deals", icon: Gift },
    { label: "Staff Management", path: "/restaurant-panel/staff", icon: ChefHat },
    { label: "Settings", path: "/restaurant-panel/settings", icon: Settings },
  ],
  delivery_agent: [
    { label: "Home", path: "/delivery-agent/home", icon: LayoutDashboard },
    { label: "History", path: "/delivery-agent/history", icon: History },
    { label: "My Earnings", path: "/delivery-agent/earnings", icon: IndianRupee },
    { label: "Profile", path: "/delivery-agent/profile", icon: UserCircle2 },
  ],
  restaurant_staff: [],
};

type PanelLayoutProps = {
  role: PanelRole;
  brand: string;
  profileName: string;
  profileRole?: string;
  navItems?: PanelNavItem[];
  pageTitle?: string;
  topbarLeft?: React.ReactNode;
  notificationItems?: PanelNotification[];
  onLogout?: () => void;
  isSuperAdmin?: boolean;
  isAreaAdmin?: boolean;
  children: React.ReactNode;
};

const getActiveLabel = (items: PanelNavItem[], pathname: string) => {
  for (const item of items) {
    if (item.isNavActive?.(pathname)) return item.label;
    if (pathname === item.path) return item.label;
    if (item.children?.some((child) => pathname === child.path)) return item.label;
  }

  return items[0]?.label ?? "Dashboard";
};

const PanelLayout = ({
  role,
  brand,
  profileName,
  profileRole,
  navItems: navItemsOverride,
  pageTitle,
  topbarLeft,
  notificationItems,
  onLogout,
  isSuperAdmin,
  isAreaAdmin,
  children,
}: PanelLayoutProps) => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const navItems = useMemo(() => {
    const base = navItemsOverride ?? menuByRole[role];
    return base
      .filter((item) => {
        if (item.superadminOnly && !isSuperAdmin) return false;
        if (item.hideForAreaAdmin && isAreaAdmin) return false;
        return true;
      })
      .map((item) =>
        isAreaAdmin && item.label === "Dashboard"
          ? { ...item, path: "/admin/area", end: true }
          : item,
      );
  }, [navItemsOverride, role, isSuperAdmin, isAreaAdmin]);
  const [open, setOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [isPageLoading, setIsPageLoading] = useState(true);

  // Owner notifications
  const [ownerNotifications, setOwnerNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const fetchOwnerNotifications = async () => {
    try {
      const { data } = await getNotifications();
      setOwnerNotifications(data.notifications || []);
      setUnreadCount(data.unread_count || 0);
    } catch (err) {
      console.error('Failed to load owner notifications:', err);
    }
  };

  useEffect(() => {
    if (role !== "restaurant_owner") return;
    void fetchOwnerNotifications();
    const interval = setInterval(fetchOwnerNotifications, 30000);
    return () => clearInterval(interval);
  }, [role]);

  const handleNotificationClick = async (notification: any) => {
    try {
      if (!notification.is_read) {
        await markNotificationRead(notification.id);
        void fetchOwnerNotifications();
      }
    } catch (err) {
      console.error(err);
    }
    if (notification.redirect_url) {
      navigate(notification.redirect_url);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsRead();
      void fetchOwnerNotifications();
    } catch (err) {
      console.error(err);
    }
  };

  const toggleMenu = (menu: string) => {
    setOpenMenu((prev) => (prev === menu ? null : menu));
  };

  useEffect(() => {
    for (const item of navItems) {
      if (item.children?.some((child) => pathname === child.path)) {
        setOpenMenu(item.label.toLowerCase());
        break;
      }
    }
  }, [pathname, navItems]);

  useEffect(() => {
    const id = window.setTimeout(() => setIsPageLoading(false), 520);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 1400) {
        setCollapsed(true);
      } else {
        setCollapsed(false);
      }
    };

    handleResize();
    window.addEventListener("resize", handleResize);

    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const sidebarWidthClass = collapsed ? "lg:pl-20" : "lg:pl-72";
  const activeLabel = useMemo(() => pageTitle ?? getActiveLabel(navItems, pathname), [navItems, pageTitle, pathname]);
  const notificationCount = role === "restaurant_owner" ? unreadCount : (notificationItems?.length ?? 0);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-gray-900">
      <aside
        onMouseEnter={() => {
          if (window.innerWidth < 1400) {
            setCollapsed(false);
          }
        }}
        onMouseLeave={() => {
          if (window.innerWidth < 1400) {
            setCollapsed(true);
          }
        }}
        className={cn(
          "fixed left-0 top-0 z-40 h-screen overflow-y-auto border-r bg-white shadow-[0_10px_40px_rgba(15,23,42,0.04)] transition-all duration-300 ease-in-out lg:translate-x-0 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden",
          collapsed ? "w-20" : "w-72",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex h-16 items-center border-b px-5">
          <p className="truncate text-lg font-bold text-gray-900">{brand}</p>
        </div>
        <nav className="space-y-1 p-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isSubmenu = Array.isArray(item.children) && item.children.length > 0;
            const isOpen = openMenu === item.label.toLowerCase();

            return (
              <div key={item.path} className="space-y-1">
                {isSubmenu ? (
                  <button
                    type="button"
                    onClick={() => toggleMenu(item.label.toLowerCase())}
                    className={cn(
                      "group flex w-full items-center rounded-xl border-l-2 px-4 py-3 text-left text-sm font-medium transition-all duration-300 ease-in-out",
                      "border-transparent text-gray-600 hover:translate-x-1 hover:bg-orange-50 hover:text-orange-500 hover:shadow-sm",
                      collapsed ? "justify-center gap-0" : "justify-between",
                    )}
                  >
                    <span className={cn("inline-flex items-center", collapsed ? "justify-center gap-0" : "gap-3")}>
                      <Icon className="h-5 w-5 transition-all duration-300 group-hover:scale-110 group-hover:text-orange-500" />
                      {!collapsed ? item.label : null}
                    </span>
                    {!collapsed ? <ChevronDown className={cn("h-4 w-4 transition-transform duration-300", isOpen && "rotate-180")} /> : null}
                  </button>
                ) : item.plainLink ? (
                  <a
                    href={item.path}
                    onClick={() => {
                      setOpen(false);
                      setOpenMenu(null);
                    }}
                    className={cn(
                      "group flex items-center rounded-xl border-l-2 border-transparent px-4 py-3 text-sm font-medium text-gray-600 transition-all duration-300 ease-in-out hover:translate-x-1 hover:bg-orange-50 hover:text-orange-500 hover:shadow-sm",
                      collapsed ? "justify-center gap-0" : "gap-3",
                    )}
                  >
                    <Icon className="h-5 w-5 transition-all duration-300 group-hover:scale-110 group-hover:text-orange-500" />
                    {!collapsed ? <span className="truncate">{item.label}</span> : null}
                  </a>
                ) : (
                  <NavLink
                    to={item.path}
                    end={item.end}
                    onClick={() => {
                      setOpen(false);
                      setOpenMenu(null);
                    }}
                    className={({ isActive }) => {
                      const active = item.isNavActive ? item.isNavActive(pathname) : isActive;
                      return cn(
                        "group flex items-center rounded-xl border-l-2 px-4 py-3 text-sm font-medium transition-all duration-300 ease-in-out",
                        active
                          ? "border-orange-500 bg-orange-50 text-orange-500 shadow-sm"
                          : "border-transparent text-gray-600 hover:translate-x-1 hover:bg-orange-50 hover:text-orange-500 hover:shadow-sm",
                        collapsed ? "justify-center gap-0" : "gap-3",
                      );
                    }}
                  >
                    <Icon className="h-5 w-5 transition-all duration-300 group-hover:scale-110 group-hover:text-orange-500" />
                    {!collapsed ? <span className="truncate">{item.label}</span> : null}
                  </NavLink>
                )}

                <AnimatePresence initial={false} mode="wait">
                  {isSubmenu && isOpen ? (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.18 }}
                      className="overflow-hidden"
                    >
                      <div className="space-y-1 pl-6 pt-1">
                        {item.children!.map((child) => {
                          const isChildActive = pathname === child.path;
                          return (
                          <NavLink
                            key={child.path}
                            to={child.path}
                            onClick={() => {
                              setOpen(false);
                            }}
                            className={cn(
                              "group flex items-center rounded-lg border-l-2 px-3 py-2 text-sm transition-all duration-300 ease-in-out",
                              isChildActive
                                ? "border-orange-500 bg-orange-50 text-orange-500 shadow-sm"
                                : "border-transparent text-gray-500 hover:translate-x-1 hover:bg-orange-50 hover:text-orange-500 hover:shadow-sm",
                            )}
                          >
                            <span className="transition-all duration-300 group-hover:scale-[1.01]">{child.label}</span>
                          </NavLink>
                          );
                        })}
                      </div>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </div>
            );
          })}
        </nav>
      </aside>

      {open ? <button type="button" className="fixed inset-0 z-30 bg-black/20 lg:hidden" onClick={() => setOpen(false)} /> : null}

      <div className={sidebarWidthClass}>
        {role === "restaurant_staff" ? (
          <StaffHeader onMenuClick={() => setOpen(true)} />
        ) : (
        <header className="sticky top-0 z-20 border-b bg-white/95 backdrop-blur-md">
          <div className="flex h-16 items-center gap-3 px-4 lg:px-6">
            <Button variant="ghost" size="icon" className="shrink-0 lg:hidden transition-all duration-300 hover:scale-[1.02] active:scale-[0.98]" onClick={() => setOpen(true)}>
              <Menu className="h-5 w-5" />
            </Button>

            {topbarLeft ? <div className="min-w-0 shrink-0">{topbarLeft}</div> : null}

            <div className="relative max-w-md flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <Input className="rounded-xl border-gray-200 bg-gray-50 pl-9 transition-all duration-300 focus:bg-white focus:ring-2 focus:ring-orange-200" placeholder="Search orders, restaurants, users..." />
            </div>

            <div className="ml-auto flex shrink-0 items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="relative rounded-xl border border-gray-200 bg-white p-2 transition-all duration-300 hover:scale-[1.02] hover:shadow-sm active:scale-[0.98]"
                  aria-label="Notifications"
                >
                  <Bell className="h-5 w-5 text-gray-600" />
                  {notificationCount > 0 ? (
                    <span className="absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-orange-500 px-1 text-[10px] font-semibold text-white">
                      {notificationCount > 9 ? "9+" : notificationCount}
                    </span>
                  ) : null}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-80 rounded-xl p-0">
                <div className="border-b px-4 py-3 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-gray-900">Notifications</p>
                    {role === "admin" ? (
                      <p className="text-xs text-gray-500">Applications and updates needing review</p>
                    ) : null}
                  </div>
                  {role === "restaurant_owner" && unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="text-xs font-semibold text-orange-600 hover:text-orange-700"
                    >
                      Mark all as read
                    </button>
                  )}
                </div>
                {role === "restaurant_owner" ? (
                  ownerNotifications.length > 0 ? (
                    <div className="max-h-72 overflow-y-auto">
                      {ownerNotifications.slice(0, 10).map((item) => (
                        <DropdownMenuItem
                          key={item.id}
                          className="cursor-pointer rounded-none px-4 py-3 focus:bg-orange-50 flex items-start gap-2 border-b last:border-b-0"
                          onClick={() => handleNotificationClick(item)}
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className={cn("text-sm text-gray-900 truncate", !item.is_read ? "font-semibold" : "font-normal")}>
                                {item.title}
                              </p>
                              {!item.is_read && (
                                <span className="h-2 w-2 rounded-full bg-orange-500 shrink-0" />
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-gray-600 line-clamp-2">{item.message}</p>
                            {item.created_at ? (
                              <p className="mt-1 text-[10px] text-gray-400">
                                {formatDistanceToNow(new Date(item.created_at), { addSuffix: true })}
                              </p>
                            ) : null}
                          </div>
                        </DropdownMenuItem>
                      ))}
                    </div>
                  ) : (
                    <p className="px-4 py-6 text-center text-sm text-gray-500">No new notifications</p>
                  )
                ) : (
                  <>
                    {notificationItems && notificationItems.length > 0 ? (
                      <div className="max-h-72 overflow-y-auto">
                        {notificationItems.map((item) => (
                          <DropdownMenuItem
                            key={item.id}
                            asChild
                            className="cursor-pointer flex-col items-start gap-1 rounded-none border-b px-4 py-3 focus:bg-orange-50 last:border-b-0"
                          >
                            <Link to={item.href} className="w-full">
                              <p className="text-sm font-semibold leading-5 text-gray-900">{item.title}</p>
                              <p className="text-xs leading-4 text-gray-600 whitespace-normal break-words">
                                {item.description}
                              </p>
                              {item.createdAt ? (
                                <p className="pt-0.5 text-[10px] text-gray-400">
                                  {formatDistanceToNow(new Date(item.createdAt), { addSuffix: true })}
                                </p>
                              ) : null}
                            </Link>
                          </DropdownMenuItem>
                        ))}
                      </div>
                    ) : (
                      <p className="px-4 py-6 text-center text-sm text-gray-500">No new notifications</p>
                    )}
                  </>
                )}
                {role === "admin" && notificationCount > 0 ? (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild className="justify-center text-sm font-semibold text-orange-600 focus:text-orange-600">
                      <Link to="/admin/restaurants/pending">View all pending</Link>
                    </DropdownMenuItem>
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="flex items-center gap-2 rounded-xl border border-gray-200 px-2 py-1.5 transition-all duration-300 hover:scale-[1.02] hover:shadow-sm active:scale-[0.98]" type="button">
                  <Avatar className="h-8 w-8">
                    <AvatarFallback className="bg-orange-100 text-sm font-bold text-orange-700">{profileName.slice(0, 1)}</AvatarFallback>
                  </Avatar>
                  <div className="hidden text-left sm:block">
                    <p className="text-sm font-medium text-gray-700">{profileName}</p>
                    {profileRole ? (
                      <p className="text-[10px] font-medium uppercase tracking-wide text-gray-400">{profileRole}</p>
                    ) : null}
                  </div>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                {role === "admin" ? (
                  <DropdownMenuItem asChild className="cursor-pointer">
                    <Link to="/admin/profile">Profile</Link>
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem disabled>Profile</DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-red-600 focus:text-red-600"
                  onClick={() => onLogout?.()}
                >
                  Logout
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            </div>
          </div>
        </header>
        )}

        <main className="panel-page p-4 lg:p-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={pathname}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.25, ease: "easeOut" }}
            >
              {isPageLoading ? <PanelPageSkeleton /> : children}
            </motion.div>
          </AnimatePresence>
          <div className="sr-only">{activeLabel}</div>
        </main>
      </div>
    </div>
  );
};

export default PanelLayout;