import { ChevronDown, Store } from "lucide-react";
import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";

import TrialBanner from "@/components/restaurant-panel/TrialBanner";
import SubscriptionPlanBadge from "@/components/restaurant-panel/SubscriptionPlanBadge";
import ChatWidget from "@/components/chatbot/ChatWidget";
import PanelLayout from "@/components/panel/PanelLayout";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthContext";
import { useOwnerPanelContext } from "@/context/OwnerPanelContext";
import { BRANCH_CONTEXT_CHANGED_EVENT } from "@/hooks/useBranchContext";
import { shouldFilterOwnerNavByFeatures } from "@/lib/saasBillingUtils";
import { cn } from "@/lib/utils";
import { saasBillingApi } from "@/services/saasBillingApi";
import type { Branch } from "@/types/restaurant";

const OwnerPanelLayout = ({ children }: { children: React.ReactNode }) => {
  const { user, logout } = useAuth();
  const { activeBranch, activeRestaurant, restaurantId, switchBranch } = useOwnerPanelContext();
  const [open, setOpen] = useState(false);

  const subQuery = useQuery({
    queryKey: ["saas-subscription", restaurantId, activeBranch?.id],
    queryFn: () => saasBillingApi.getSubscription(restaurantId!, activeBranch?.id),
    enabled: !!restaurantId,
    staleTime: 60_000,
  });

  // Before purchase: show every page. After purchase: hide modules not bought.
  const enabledFeatures = useMemo(() => {
    if (!shouldFilterOwnerNavByFeatures(subQuery.data)) return null;
    return subQuery.data?.access?.features ?? null;
  }, [subQuery.data]);

  const profileName = useMemo(
    () => user?.full_name || user?.username || user?.email?.split("@")[0] || "Owner",
    [user],
  );

  const handleLogout = async () => {
    await logout("/restaurant");
  };

  const handleSwitch = (branch: Branch) => {
    if (!activeRestaurant) return;
    switchBranch(activeRestaurant, branch);
    window.dispatchEvent(new Event(BRANCH_CONTEXT_CHANGED_EVENT));
    setOpen(false);
  };

  const branchOptions = activeRestaurant?.branches ?? [];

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
      enabledFeatures={enabledFeatures}
      topbarLeft={
        <div className="relative min-w-0">
          <Button
            variant="outline"
            className="flex max-w-full items-center gap-2 rounded-xl border-slate-200 bg-white px-2.5 py-2 text-sm font-medium text-slate-700 transition-all duration-300 hover:scale-[1.02] hover:bg-orange-50 active:scale-[0.98] sm:px-3"
            onClick={() => setOpen((prev) => !prev)}
          >
            <Store className="h-4 w-4 shrink-0 text-orange-500" />
            <span className="min-w-0 truncate">{currentBranchLabel}</span>
            <ChevronDown
              className={cn("h-4 w-4 shrink-0 transition-transform duration-200", open && "rotate-180")}
            />
          </Button>

          <AnimatePresence initial={false} mode="wait">
            {open ? (
              <motion.div
                initial={{ height: 0, opacity: 0, y: -8 }}
                animate={{ height: "auto", opacity: 1, y: 0 }}
                exit={{ height: 0, opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                className="absolute left-0 top-[calc(100%+8px)] z-50 w-[min(340px,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-xl"
              >
                <div className="p-3">
                  {activeRestaurant ? (
                    <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                      <p className="text-sm font-semibold text-slate-800">{activeRestaurant.name}</p>
                      <div className="mt-2 space-y-1">
                        {branchOptions.length === 0 ? (
                          <p className="px-3 py-2 text-xs text-slate-400">No branches yet</p>
                        ) : (
                          branchOptions.map((branch, index) => {
                            const isLast = index === branchOptions.length - 1;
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
                                onClick={() => handleSwitch(branch)}
                              >
                                <span className="inline-flex min-w-0 items-center gap-2">
                                  <span className="font-mono text-slate-400">{treeChar}</span>
                                  <Store className="h-4 w-4 shrink-0" />
                                  <span className="truncate">{branch.name}</span>
                                </span>
                                <span className="shrink-0 text-xs text-slate-400">
                                  {isCurrent ? "Active" : "Switch"}
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  ) : (
                    <p className="px-3 py-2 text-sm text-slate-500">No restaurant selected</p>
                  )}
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      }
      topbarStatus={
        <>
          <SubscriptionPlanBadge />
          <TrialBanner variant="compact" />
        </>
      }
    >
      {children}
      <ChatWidget />
    </PanelLayout>
  );
};

export default OwnerPanelLayout;
