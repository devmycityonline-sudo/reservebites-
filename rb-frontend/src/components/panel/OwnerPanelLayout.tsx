import { ChevronDown, Loader2, Store } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";

import PanelLayout from "@/components/panel/PanelLayout";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthContext";
import { BRANCH_CONTEXT_CHANGED_EVENT } from "@/hooks/useBranchContext";
import { cn } from "@/lib/utils";
import {
  getActiveBranchId,
  getActiveRestaurantId,
  getBranches,
  getMyRestaurants,
  setActiveRestaurantAndBranch,
} from "@/services/restaurantService";
import type { Branch, RestaurantListItem } from "@/types/restaurant";

type RestaurantWithBranches = RestaurantListItem & { branches: Branch[] };

const OwnerPanelLayout = ({ children }: { children: React.ReactNode }) => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [restaurants, setRestaurants] = useState<RestaurantWithBranches[]>([]);
  const [activeRestaurant, setActiveRestaurant] = useState<RestaurantWithBranches | null>(null);
  const [activeBranch, setActiveBranch] = useState<Branch | null>(null);

  const loadPanelContext = useCallback(async () => {
    const list = await getMyRestaurants();
    if (!list.length) {
      navigate("/restaurant/application");
      return null;
    }

    const withBranches = await Promise.all(
      list.map(async (restaurant) => {
        const branches = await getBranches(restaurant.id);
        return { ...restaurant, branches };
      }),
    );

    const storedRestId = getActiveRestaurantId();
    const storedBranchId = getActiveBranchId();

    let selectedRest =
      withBranches.find((r) => r.id === storedRestId) ?? withBranches[0];
    let selectedBranch =
      selectedRest.branches.find((b) => b.id === storedBranchId) ??
      selectedRest.branches.find((b) => b.is_primary) ??
      selectedRest.branches[0] ??
      null;

    if (!selectedBranch) {
      for (const restaurant of withBranches) {
        if (restaurant.branches.length) {
          selectedRest = restaurant;
          selectedBranch = restaurant.branches[0];
          break;
        }
      }
    }

    if (!selectedBranch) {
      navigate("/restaurant-panel/restaurants");
      return withBranches;
    }

    setActiveRestaurantAndBranch(selectedRest.id, selectedBranch.id);
    setRestaurants(withBranches);
    setActiveRestaurant(selectedRest);
    setActiveBranch(selectedBranch);
    return withBranches;
  }, [navigate]);

  useEffect(() => {
    const run = async () => {
      try {
        await loadPanelContext();
      } catch (err) {
        console.error("Failed to load owner panel context:", err);
        navigate("/restaurant/application");
      } finally {
        setLoading(false);
      }
    };
    void run();
  }, [loadPanelContext, navigate]);

  const handleSwitch = (restaurant: RestaurantWithBranches, branch: Branch) => {
    setActiveRestaurant(restaurant);
    setActiveBranch(branch);
    setActiveRestaurantAndBranch(restaurant.id, branch.id);
    setOpen(false);
    void queryClient.invalidateQueries({ queryKey: ["owner-settlements"] });
    void queryClient.removeQueries({ queryKey: ["owner-settlement-detail"] });
    window.dispatchEvent(new Event(BRANCH_CONTEXT_CHANGED_EVENT));
  };

  const profileName = useMemo(
    () => user?.full_name || user?.username || user?.email?.split("@")[0] || "Owner",
    [user],
  );

  const handleLogout = async () => {
    await logout("/restaurant");
  };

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

  const currentBranchLabel =
    activeRestaurant && activeBranch
      ? `${activeRestaurant.name} › ${activeBranch.name}`
      : "Select branch";

  return (
    <PanelLayout
      role="restaurant_owner"
      brand="Restaurant Panel"
      profileName={profileName}
      onLogout={() => void handleLogout()}
      topbarLeft={
        <div className="relative">
          <Button
            variant="outline"
            className="flex items-center gap-2 rounded-xl border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition-all duration-300 hover:scale-[1.02] hover:bg-orange-50 active:scale-[0.98]"
            onClick={() => setOpen((prev) => !prev)}
          >
            <Store className="h-4 w-4 text-orange-500" />
            <span className="max-w-[260px] truncate">{currentBranchLabel}</span>
            <ChevronDown
              className={cn("h-4 w-4 transition-transform duration-200", open && "rotate-180")}
            />
          </Button>

          <AnimatePresence initial={false} mode="wait">
            {open ? (
              <motion.div
                initial={{ height: 0, opacity: 0, y: -8 }}
                animate={{ height: "auto", opacity: 1, y: 0 }}
                exit={{ height: 0, opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                className="absolute left-0 top-[calc(100%+8px)] z-50 w-[340px] overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-xl"
              >
                <div className="p-3">
                  {restaurants.map((restaurant) => (
                    <div
                      key={restaurant.id}
                      className="mb-2 rounded-xl border border-slate-100 bg-slate-50 p-3 last:mb-0"
                    >
                      <p className="text-sm font-semibold text-slate-800">{restaurant.name}</p>
                      <div className="mt-2 space-y-1">
                        {restaurant.branches.length === 0 ? (
                          <p className="px-3 py-2 text-xs text-slate-400">No branches yet</p>
                        ) : (
                          restaurant.branches.map((branch, index) => {
                            const isLast = index === restaurant.branches.length - 1;
                            const treeChar = isLast ? "└──" : "├──";
                            const isCurrent = activeBranch?.id === branch.id;
                            return (
                              <button
                                key={branch.id}
                                type="button"
                                className={cn(
                                  "flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-all duration-300",
                                  isCurrent
                                    ? "bg-orange-100 font-medium text-orange-600"
                                    : "text-slate-600 hover:bg-orange-50 hover:text-orange-600",
                                )}
                                onClick={() => handleSwitch(restaurant, branch)}
                              >
                                <span className="inline-flex items-center gap-2">
                                  <span className="font-mono text-slate-400">{treeChar}</span>
                                  <Store className="h-4 w-4 shrink-0" />
                                  <span className="max-w-[150px] truncate">{branch.name}</span>
                                </span>
                                <span className="text-xs text-slate-400">
                                  {isCurrent ? "Active" : "Switch"}
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      }
    >
      {children}
    </PanelLayout>
  );
};

export default OwnerPanelLayout;
