import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { Loader2, LockKeyhole, Search, Sparkles, ToggleLeft, ToggleRight } from "lucide-react";
import { toast } from "sonner";

import { AppPageTransition, RestaurantPanelLayout } from "@/components/panel/AppPanelLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StaffBranchBlockingView } from "@/components/staff/StaffBranchGate";
import { useStaffPermission } from "@/contexts/StaffPermissionContext";
import { useStaffBranchIds } from "@/hooks/useStaffBranchContext";
import { useBranchKdsLiveUpdates } from "@/hooks/useBranchKdsLiveUpdates";
import { useStaffPanelProps } from "@/hooks/useStaffPanelProps";
import { useRegisterPanelPageSearch } from "@/context/PanelPageSearchContext";
import { OWNER_POLL } from "@/lib/ownerPanelPolling";
import { getMenuItemImage } from "@/lib/menuItemImage";
import { getMenuItemPriceDisplay } from "@/lib/menuItemDisplayPrice";
import { invalidateBranchMenuQueries, MENU_AVAILABILITY_WS_EVENTS } from "@/lib/menuAvailabilitySync";
import { cn } from "@/lib/utils";
import OwnerMenuManagement from "@/pages/restaurant-panel/OwnerMenuManagement";
import { detectRoleFromPermissions } from "@/pages/restaurant-panel/staffFormShared";
import { getMenuCategories, getMenuItems, toggleMenuItemAvailability } from "@/services/menuService";
import type { FoodType, MenuItem } from "@/types/menu";

const foodTypeLabel: Record<FoodType, string> = {
  veg: "Veg",
  non_veg: "Non-Veg",
  egg: "Egg",
  jain: "Jain",
  vegan: "Vegan",
};

const foodTypeTone: Record<FoodType, string> = {
  veg: "bg-emerald-50 text-emerald-700 border-emerald-100",
  non_veg: "bg-red-50 text-red-700 border-red-100",
  egg: "bg-amber-50 text-amber-700 border-amber-100",
  jain: "bg-sky-50 text-sky-700 border-sky-100",
  vegan: "bg-lime-50 text-lime-700 border-lime-100",
};

const StaffMenuAvailabilityPanel = () => {
  const panel = useStaffPanelProps("Menu Management");
  const { ctx, branchId, restaurantId, isReady } = useStaffBranchIds();
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<number | "all">("all");
  const [activeChip, setActiveChip] = useState<"all" | "available" | "unavailable">("all");

  useRegisterPanelPageSearch({
    placeholder: "Search menu item…",
    value: query,
    onChange: setQuery,
  });

  useBranchKdsLiveUpdates({
    restaurantId,
    branchId,
    enabled: isReady && Boolean(restaurantId && branchId),
    pollIntervalMs: OWNER_POLL.LIVE_ORDERS_MS,
    onUpdate: (payload) => {
      if (MENU_AVAILABILITY_WS_EVENTS.has(payload.event)) {
        invalidateBranchMenuQueries(queryClient, branchId);
      }
    },
  });

  const { data: categories = [], isLoading: categoriesLoading } = useQuery({
    queryKey: ["staff-menu-categories", branchId],
    queryFn: () => getMenuCategories(branchId!),
    enabled: isReady && Boolean(branchId),
  });

  const { data: items = [], isLoading: itemsLoading } = useQuery({
    queryKey: ["staff-menu-items", branchId],
    queryFn: () => getMenuItems(branchId!),
    enabled: isReady && Boolean(branchId),
  });

  const toggleMutation = useMutation({
    mutationFn: (itemId: number) => toggleMenuItemAvailability(branchId!, itemId),
    onSuccess: (updated) => {
      queryClient.setQueryData<MenuItem[]>(["staff-menu-items", branchId], (prev) =>
        (prev ?? []).map((item) => (item.id === updated.id ? updated : item)),
      );
      toast.success(`Availability set to ${updated.is_available ? "on" : "off"}`);
    },
    onError: () => toast.error("Could not update availability"),
  });

  const categoryOptions = useMemo(
    () => [{ id: "all" as const, name: "All" }, ...categories.map((c) => ({ id: c.id, name: c.name }))],
    [categories],
  );

  const filtered = useMemo(
    () =>
      items.filter((item) => {
        const byCategory = activeCategory === "all" || item.category === activeCategory;
        const byQuery = item.name.toLowerCase().includes(query.toLowerCase());
        const byState =
          activeChip === "all" ||
          (activeChip === "available" ? item.is_available : !item.is_available);
        return byCategory && byQuery && byState;
      }),
    [items, query, activeCategory, activeChip],
  );

  const isLoading = categoriesLoading || itemsLoading;

  return (
    <RestaurantPanelLayout {...panel}>
      <AppPageTransition>
        <div className="space-y-6">
          <section className="rounded-3xl border border-orange-100/70 bg-white p-5 shadow-xl shadow-slate-200/45">
            <p className="inline-flex items-center gap-2 rounded-full border border-orange-100 bg-orange-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-orange-600">
              <Sparkles className="h-3.5 w-3.5" /> Menu Operations
            </p>
            <h1 className="mt-3 text-2xl font-semibold text-slate-900">Menu Management</h1>
            <p className="mt-1 text-sm text-slate-500">View menu items and toggle availability for your branch.</p>
          </section>

          {!isReady ? (
            <StaffBranchBlockingView context={ctx} />
          ) : isLoading ? (
            <div className="grid min-h-[40vh] place-items-center">
              <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
            </div>
          ) : (
            <div className="grid gap-4 xl:grid-cols-[230px_1fr]">
              <aside className="rounded-3xl border border-slate-100 bg-white p-3 shadow-lg shadow-slate-200/45">
                <p className="px-2 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">Categories</p>
                <div className="mt-2 space-y-1.5">
                  {categoryOptions.map((category) => (
                    <button
                      key={String(category.id)}
                      type="button"
                      onClick={() => setActiveCategory(category.id)}
                      className={cn(
                        "w-full rounded-2xl px-3 py-2 text-left text-sm transition-all duration-[250ms]",
                        activeCategory === category.id
                          ? "bg-orange-500 text-white shadow-md shadow-orange-100"
                          : "text-slate-600 hover:bg-orange-50 hover:text-orange-700",
                      )}
                    >
                      {category.name}
                    </button>
                  ))}
                </div>
              </aside>

              <div className="space-y-4">
                <div className="sticky top-4 z-10 rounded-3xl border border-slate-100 bg-white/95 p-3 shadow-lg shadow-slate-200/50 backdrop-blur">
                  <div className="grid gap-3 lg:grid-cols-[1fr_auto_auto] lg:items-center">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <Input
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder="Search menu item"
                        className="h-11 rounded-2xl border-slate-200 pl-10"
                      />
                    </div>
                    <div className="flex gap-2">
                      {[
                        { key: "all", label: "All" },
                        { key: "available", label: "Available" },
                        { key: "unavailable", label: "Unavailable" },
                      ].map((chip) => (
                        <button
                          key={chip.key}
                          type="button"
                          onClick={() => setActiveChip(chip.key as "all" | "available" | "unavailable")}
                          className={cn(
                            "rounded-xl px-3 py-2 text-xs font-semibold transition-all duration-[250ms]",
                            activeChip === chip.key
                              ? "bg-orange-500 text-white"
                              : "bg-slate-50 text-slate-600 hover:bg-orange-50 hover:text-orange-600",
                          )}
                        >
                          {chip.label}
                        </button>
                      ))}
                    </div>
                    <div className="rounded-2xl border border-orange-100 bg-orange-50 px-3 py-2 text-xs text-orange-700">
                      {filtered.length} visible items
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-100 bg-slate-50 p-2 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-1">
                      <LockKeyhole className="h-3.5 w-3.5 text-orange-500" />
                      Create/Edit/Delete hidden for staff role
                    </span>
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
                  <AnimatePresence mode="popLayout">
                    {filtered.map((item, index) => (
                      <motion.article
                        key={item.id}
                        layout
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.25, delay: index * 0.03 }}
                        className="group overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-lg shadow-slate-200/50 transition-all duration-[250ms] hover:-translate-y-1 hover:border-orange-200 hover:shadow-2xl hover:shadow-orange-100/60"
                      >
                        <div
                          className="h-28 bg-cover bg-center bg-slate-100"
                          style={{ backgroundImage: `url(${getMenuItemImage(item.image)})` }}
                        />
                        <div className="space-y-3 p-4">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="text-sm font-semibold text-slate-900">{item.name}</p>
                              <p className="text-xs text-slate-500">
                                {getMenuItemPriceDisplay({
                                  item_type: item.item_type,
                                  base_price: item.base_price,
                                  discounted_price: item.discounted_price,
                                  discount_percent: item.discount_percent,
                                  variants: item.variants,
                                }).primary}
                              </p>
                            </div>
                            <Badge
                              className={cn(
                                "rounded-full border px-2 py-0.5 text-[11px]",
                                foodTypeTone[item.food_type],
                              )}
                            >
                              {foodTypeLabel[item.food_type]}
                            </Badge>
                          </div>

                          {item.tags?.length ? (
                            <div className="flex flex-wrap gap-1.5">
                              {item.tags.map((tag) => (
                                <span
                                  key={tag}
                                  className="rounded-full bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600"
                                >
                                  {tag}
                                </span>
                              ))}
                            </div>
                          ) : null}

                          <div className="rounded-2xl border border-slate-100 bg-slate-50 px-3 py-2">
                            <div className="flex items-center justify-between text-sm">
                              <span className="text-slate-600">Availability</span>
                              <button
                                type="button"
                                disabled={toggleMutation.isPending}
                                onClick={() => toggleMutation.mutate(item.id)}
                                className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-all duration-[250ms] hover:scale-[1.02] disabled:opacity-60"
                              >
                                {item.is_available ? (
                                  <ToggleRight className="h-4 w-4 text-emerald-600" />
                                ) : (
                                  <ToggleLeft className="h-4 w-4 text-slate-400" />
                                )}
                                {item.is_available ? "Available" : "Unavailable"}
                              </button>
                            </div>
                          </div>
                        </div>
                      </motion.article>
                    ))}
                  </AnimatePresence>
                </div>

                {filtered.length === 0 ? (
                  <p className="text-center text-sm text-slate-500">No menu items match your filters.</p>
                ) : null}
              </div>
            </div>
          )}
        </div>
      </AppPageTransition>
    </RestaurantPanelLayout>
  );
};

const RestaurantStaffMenuManagement = () => {
  const { permissions } = useStaffPermission();
  const isManager = detectRoleFromPermissions(permissions) === "manager";

  if (isManager) {
    return <OwnerMenuManagement embeddedInStaffPanel />;
  }

  return <StaffMenuAvailabilityPanel />;
};

export default RestaurantStaffMenuManagement;
