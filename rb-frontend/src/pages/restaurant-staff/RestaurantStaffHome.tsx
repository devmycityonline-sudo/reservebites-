import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Activity, ArrowRight, BellRing, ChartColumn, Clock3, LayoutDashboard, Sparkles, TimerReset } from "lucide-react";

import { AppPageTransition, defaultStaffPermissions, RestaurantPanelLayout } from "@/components/panel/AppPanelLayout";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const quickLinks = [
  { label: "Live Orders", path: "/restaurant-staff/live-orders", accent: "from-orange-100 to-orange-50" },
  { label: "Menu", path: "/restaurant-staff/menu", accent: "from-sky-100 to-sky-50" },
  { label: "Tables", path: "/restaurant-staff/tables", accent: "from-violet-100 to-violet-50" },
  { label: "Reservations", path: "/restaurant-staff/reservations", accent: "from-emerald-100 to-emerald-50" },
  { label: "Takeaway & Drive", path: "/restaurant-staff/takeaway", accent: "from-amber-100 to-amber-50" },
];

const activityFeed = [
  "KDS ticket #901 moved to Preparing",
  "Table T-05 marked VIP occupied",
  "Reservation R-11 confirmed",
  "Courier assigned for Delivery #44",
];

const RestaurantStaffHome = () => {
  const allowedCount = Object.entries(defaultStaffPermissions).filter(([, actions]) => actions.includes("view")).length;

  return (
    <RestaurantPanelLayout role="restaurant_staff" permissions={defaultStaffPermissions} profileName="Staff" pageTitle="Staff Dashboard">
      <AppPageTransition>
        <div className="space-y-6">
          <section className="relative overflow-hidden rounded-3xl border border-orange-100/70 bg-white p-5 shadow-xl shadow-slate-200/45">
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(249,115,22,0.16),transparent_36%)]" />
            <div className="relative flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="inline-flex items-center gap-2 rounded-full border border-orange-100 bg-orange-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-orange-600">
                  <Sparkles className="h-3.5 w-3.5" /> Staff Operations Hub
                </p>
                <h1 className="mt-3 text-2xl font-semibold text-slate-900">Restaurant Staff Dashboard</h1>
                <p className="mt-1 max-w-2xl text-sm text-slate-500">Immersive live operations console for KDS, floor management, reservations, and takeaway flow.</p>
              </div>
              <Button className="rounded-2xl bg-orange-500 text-white hover:bg-orange-600">
                <BellRing className="mr-2 h-4 w-4" /> Open notification center
              </Button>
            </div>
          </section>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {[
              { label: "Allowed modules", value: allowedCount, icon: LayoutDashboard },
              { label: "Open tasks", value: 19, icon: TimerReset },
              { label: "Avg prep time", value: "11m", icon: Clock3 },
              { label: "Kitchen efficiency", value: "92%", icon: ChartColumn },
            ].map((stat, index) => {
              const Icon = stat.icon;
              return (
                <motion.article
                  key={stat.label}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: index * 0.04 }}
                  className="rounded-3xl border border-slate-100 bg-white p-4 shadow-lg shadow-slate-200/45 transition-all duration-[250ms] hover:-translate-y-1 hover:border-orange-200 hover:shadow-2xl hover:shadow-orange-100/60"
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

          <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
            <section className="rounded-3xl border border-slate-100 bg-white p-4 shadow-lg shadow-slate-200/45">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-slate-900">Quick Access</h2>
                <span className="text-xs uppercase tracking-[0.2em] text-slate-400">Permission based</span>
              </div>
              <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {quickLinks.map((item) => (
                  <Link
                    key={item.path}
                    to={item.path}
                    className={cn(
                      "group rounded-2xl border border-slate-100 p-4 shadow-sm transition-all duration-[250ms] hover:-translate-y-1 hover:border-orange-200 hover:shadow-lg hover:shadow-orange-100/60",
                      `bg-gradient-to-br ${item.accent}`,
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <Activity className="h-4 w-4 text-orange-600" />
                      <ArrowRight className="h-4 w-4 text-slate-400 transition-transform duration-[250ms] group-hover:translate-x-1 group-hover:text-orange-600" />
                    </div>
                    <p className="mt-3 text-sm font-semibold text-slate-900">{item.label}</p>
                  </Link>
                ))}
              </div>
            </section>

            <aside className="rounded-3xl border border-slate-100 bg-white p-4 shadow-lg shadow-slate-200/45">
              <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-slate-500">Live Kitchen Feed</h2>
              <div className="mt-3 space-y-2">
                {activityFeed.map((entry, index) => (
                  <motion.div
                    key={entry}
                    initial={{ opacity: 0, x: 6 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.25, delay: index * 0.05 }}
                    className="rounded-2xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-600"
                  >
                    {entry}
                  </motion.div>
                ))}
              </div>
            </aside>
          </div>
        </div>
      </AppPageTransition>
    </RestaurantPanelLayout>
  );
};

export default RestaurantStaffHome;
