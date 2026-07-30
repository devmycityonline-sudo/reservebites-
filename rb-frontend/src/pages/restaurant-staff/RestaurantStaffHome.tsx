import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  Activity,
  ArrowRight,
  LayoutDashboard,
  LockKeyhole,
  Sparkles,
} from "lucide-react";

import { AppPageTransition, RestaurantPanelLayout } from "@/components/panel/AppPanelLayout";
import { Button } from "@/components/ui/button";
import { useStaffPermission } from "@/contexts/StaffPermissionContext";
import { useStaffPanelProps } from "@/hooks/useStaffPanelProps";
import { useStaffSaasAccess } from "@/hooks/useStaffSaasAccess";
import { getStaffBranchId } from "@/lib/staffAuth";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import { cn } from "@/lib/utils";
import { getStaffDashboard, syncStaffDashboardToStorage } from "@/services/staffDashboardApi";

const MODULE_ACCENTS = {
  kds: "from-orange-100 to-orange-50",
  menu: "from-sky-100 to-sky-50",
  tables: "from-violet-100 to-violet-50",
  reservations: "from-emerald-100 to-emerald-50",
  takeaway: "from-amber-100 to-amber-50",
  orders: "from-indigo-100 to-indigo-50",
  inventory: "from-teal-100 to-teal-50",
  pos: "from-rose-100 to-rose-50",
} as const;

const RestaurantStaffHome = () => {
  const queryClient = useQueryClient();
  const panel = useStaffPanelProps("Staff Dashboard");
  const { restaurantName, branchName, staffName, logout, refreshFromStorage } = useStaffPermission();
  const branchId = getStaffBranchId();
  const { liveOpsAllowed, isLoading: saasLoading } = useStaffSaasAccess();

  const { data: dashboard, isLoading, isError, refetch } = useQuery({
    queryKey: ["staff-dashboard", branchId],
    queryFn: async () => {
      const payload = await getStaffDashboard(branchId);
      syncStaffDashboardToStorage(payload);
      queryClient.setQueryData(["staff-saas-access"], {
        live_ops_allowed: payload.live_ops_allowed,
        access: payload.saas_access,
      });
      refreshFromStorage();
      return payload;
    },
    staleTime: 60_000,
  });

  const displayName = dashboard?.staff.name ?? staffName;
  const displayRestaurant = dashboard?.restaurant.name ?? restaurantName;
  const displayBranch = dashboard?.branch?.name ?? branchName;
  const allowedModules = dashboard?.modules.filter((module) => module.enabled) ?? [];
  const blockedLiveOpsModules = dashboard?.modules.filter((module) => module.blocked_by_plan) ?? [];
  const allowedCount = dashboard?.allowed_modules_count ?? allowedModules.length;
  const showPlanBanner = !saasLoading && !liveOpsAllowed;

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
                  Welcome{displayName ? `, ${displayName}` : ""}
                </h1>
                <p className="mt-1 text-sm text-slate-500">
                  {displayRestaurant}
                  {displayBranch ? ` · ${displayBranch}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" className="rounded-2xl" onClick={() => void logout()}>
                  Sign out
                </Button>
              </div>
            </div>
          </section>

          {showPlanBanner ? (
            <section className="rounded-3xl border border-orange-200 bg-orange-50 p-4 text-sm text-orange-950">
              <div className="flex items-start gap-3">
                <LockKeyhole className="mt-0.5 h-5 w-5 shrink-0 text-orange-600" />
                <div>
                  <p className="font-semibold">Pick a plan to unlock POS and KDS</p>
                  <p className="mt-1 text-orange-900/80">
                    Your restaurant needs an active subscription before live order tools can be used.
                    {blockedLiveOpsModules.length > 0
                      ? ` ${blockedLiveOpsModules.map((m) => m.label).join(" and ")} will appear here once the owner activates a plan.`
                      : " Ask the owner to choose a plan under Plans & Billing."}
                  </p>
                </div>
              </div>
            </section>
          ) : null}

          {isError ? (
            <section className="rounded-3xl border border-rose-100 bg-rose-50 p-4 text-sm text-rose-700">
              <p>Could not load your dashboard. Please try again.</p>
              <Button variant="outline" className="mt-3 rounded-2xl" onClick={() => void refetch()}>
                Retry
              </Button>
            </section>
          ) : null}

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {[
              { label: "Allowed modules", value: isLoading ? "…" : allowedCount, icon: LayoutDashboard },
              { label: "Restaurant", value: isLoading ? "…" : (displayRestaurant ?? "—"), icon: Activity },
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
            {isLoading ? (
              <p className="mt-3 text-sm text-slate-500">Loading modules…</p>
            ) : allowedModules.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">No modules assigned. Contact your restaurant owner.</p>
            ) : (
              <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {allowedModules.map((item) => {
                  const iconUrl = resolveMediaUrl(item.icon);
                  const accent = MODULE_ACCENTS[item.key as keyof typeof MODULE_ACCENTS] ?? "from-slate-100 to-slate-50";
                  return (
                    <Link
                      key={item.path}
                      to={item.path}
                      className={cn(
                        "group rounded-2xl border border-slate-100 p-4 shadow-sm transition-all hover:-translate-y-1 hover:border-orange-200",
                        `bg-gradient-to-br ${accent}`,
                      )}
                    >
                      <div className="flex items-center justify-between">
                        {iconUrl ? (
                          <img src={iconUrl} alt="" className="h-5 w-5" loading="lazy" />
                        ) : (
                          <span className="h-5 w-5" />
                        )}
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
