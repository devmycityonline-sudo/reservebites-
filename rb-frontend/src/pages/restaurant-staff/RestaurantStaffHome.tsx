import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Activity,
  ArrowRight,
  AudioLines,
  ClipboardList,
  LayoutDashboard,
  Package,
  Receipt,
  Sparkles,
  SquareMenu,
  Store,
  TableProperties,
} from "lucide-react";

import { AppPageTransition, RestaurantPanelLayout } from "@/components/panel/AppPanelLayout";
import { Button } from "@/components/ui/button";
import { useStaffPermission } from "@/contexts/StaffPermissionContext";
import { useStaffPanelProps } from "@/hooks/useStaffPanelProps";
import { cn } from "@/lib/utils";

const modules = [
  { key: "kds", panelKey: "live_orders", label: "Kitchen KDS", path: "/restaurant-staff/live-orders", icon: AudioLines, accent: "from-orange-100 to-orange-50" },
  { key: "menu", panelKey: "menu_management", label: "Menu", path: "/restaurant-staff/menu", icon: SquareMenu, accent: "from-sky-100 to-sky-50" },
  { key: "tables", panelKey: "table_management", label: "Tables", path: "/restaurant-staff/tables", icon: TableProperties, accent: "from-violet-100 to-violet-50" },
  { key: "reservations", panelKey: "reservations", label: "Reservations", path: "/restaurant-staff/reservations", icon: ClipboardList, accent: "from-emerald-100 to-emerald-50" },
  { key: "takeaway", panelKey: "takeaway_drive", label: "Takeaway & Drive", path: "/restaurant-staff/takeaway", icon: Store, accent: "from-amber-100 to-amber-50" },
  { key: "orders", panelKey: "order_history", label: "Order History", path: "/restaurant-staff/orders", icon: Receipt, accent: "from-indigo-100 to-indigo-50" },
  { key: "inventory", panelKey: "inventory", label: "Inventory", path: "/restaurant-staff/inventory", icon: Package, accent: "from-teal-100 to-teal-50" },
  { key: "pos", panelKey: "pos", label: "POS", path: "/pos", icon: Package, accent: "from-rose-100 to-rose-50" },
] as const;

const RestaurantStaffHome = () => {
  const panel = useStaffPanelProps("Staff Dashboard");
  const { canAccess, restaurantName, branchName, staffName, logout } = useStaffPermission();
  const allowedModules = modules.filter((module) => canAccess(module.key));

  return (
    <RestaurantPanelLayout {...panel}>
      <AppPageTransition>
        <div className="space-y-6">
          <section className="relative overflow-hidden rounded-3xl border border-orange-100/70 bg-white p-5 shadow-xl shadow-slate-200/45">
            <div className="relative flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="inline-flex items-center gap-2 rounded-full border border-orange-100 bg-orange-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-orange-600">
                  <Sparkles className="h-3.5 w-3.5" /> Staff Operations Hub
                </p>
                <h1 className="mt-3 text-2xl font-semibold text-slate-900">
                  Welcome{staffName ? `, ${staffName}` : ""}
                </h1>
                <p className="mt-1 text-sm text-slate-500">
                  {restaurantName}
                  {branchName ? ` · ${branchName}` : ""}
                </p>
              </div>
              <Button variant="outline" className="rounded-2xl" onClick={() => void logout()}>
                Sign out
              </Button>
            </div>
          </section>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {[
              { label: "Allowed modules", value: allowedModules.length, icon: LayoutDashboard },
              { label: "Restaurant", value: restaurantName ?? "—", icon: Activity },
            ].map((stat, index) => {
              const Icon = stat.icon;
              return (
                <motion.article
                  key={stat.label}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: index * 0.04 }}
                  className="rounded-3xl border border-slate-100 bg-white p-4 shadow-lg"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-sm text-slate-500">{stat.label}</p>
                    <Icon className="h-4 w-4 text-orange-500" />
                  </div>
                  <p className="mt-2 text-2xl font-semibold text-slate-900">{stat.value}</p>
                </motion.article>
              );
            })}
          </div>

          <section className="rounded-3xl border border-slate-100 bg-white p-4 shadow-lg">
            <h2 className="text-lg font-semibold text-slate-900">Your modules</h2>
            {allowedModules.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">No modules assigned. Contact your restaurant owner.</p>
            ) : (
              <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {allowedModules.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.path}
                      to={item.path}
                      className={cn(
                        "group rounded-2xl border border-slate-100 p-4 shadow-sm transition-all hover:-translate-y-1 hover:border-orange-200",
                        `bg-gradient-to-br ${item.accent}`,
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <Icon className="h-4 w-4 text-orange-600" />
                        <ArrowRight className="h-4 w-4 text-slate-400 group-hover:translate-x-1 group-hover:text-orange-600" />
                      </div>
                      <p className="mt-3 text-sm font-semibold text-slate-900">{item.label}</p>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </AppPageTransition>
    </RestaurantPanelLayout>
  );
};

export default RestaurantStaffHome;
