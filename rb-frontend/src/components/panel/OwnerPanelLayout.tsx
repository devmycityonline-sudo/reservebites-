import { ChevronDown, Store, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import PanelLayout from "@/components/panel/PanelLayout";
import { getOwnerRestaurants } from "@/services/ownerRegisterService";

const OwnerPanelLayout = ({ children }: { children: React.ReactNode }) => {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [restaurants, setRestaurants] = useState<any[]>([]);
  const [activeRestaurant, setActiveRestaurant] = useState<any>(null);
  const [activeBranch, setActiveBranch] = useState<any>(null);

  useEffect(() => {
    const fetchRestaurants = async () => {
      try {
        const { data } = await getOwnerRestaurants();
        if (!data || data.length === 0) {
          navigate('/restaurant/application');
          return;
        }
        setRestaurants(data);

        // Try to restore from localStorage
        const storedRestId = localStorage.getItem('rb_owner_active_restaurant_id');
        const storedBranchId = localStorage.getItem('rb_owner_active_branch_id');

        let selectedRest = data.find((r: any) => String(r.id) === storedRestId);
        let selectedBranch = null;

        if (selectedRest) {
          selectedBranch = selectedRest.branches.find((b: any) => String(b.id) === storedBranchId);
        }

        if (!selectedRest || !selectedBranch) {
          // Default to first restaurant and its first branch
          selectedRest = data[0];
          selectedBranch = selectedRest.branches[0] || null;
        }

        setActiveRestaurant(selectedRest);
        setActiveBranch(selectedBranch);

        if (selectedRest) {
          localStorage.setItem('rb_owner_active_restaurant_id', String(selectedRest.id));
        }
        if (selectedBranch) {
          localStorage.setItem('rb_owner_active_branch_id', String(selectedBranch.id));
        }
      } catch (err) {
        console.error('Failed to fetch owner restaurants:', err);
        navigate('/restaurant/application');
      } finally {
        setLoading(false);
      }
    };
    void fetchRestaurants();
  }, [navigate]);

  const handleSwitch = (restaurant: any, branch: any) => {
    setActiveRestaurant(restaurant);
    setActiveBranch(branch);
    localStorage.setItem('rb_owner_active_restaurant_id', String(restaurant.id));
    localStorage.setItem('rb_owner_active_branch_id', String(branch.id));
    setOpen(false);
    // Reload dashboard data
    window.location.reload();
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-10 w-10 animate-spin text-orange-500" />
          <p className="text-sm text-slate-500 font-medium">Verifying panel access...</p>
        </div>
      </div>
    );
  }

  const currentBranchLabel = activeRestaurant && activeBranch
    ? `${activeRestaurant.name} › ${activeBranch.name}`
    : "Loading...";

  return (
    <PanelLayout
      role="restaurant_owner"
      brand="Restaurant Panel"
      profileName="Owner"
      topbarLeft={
        <div className="relative">
          <Button
            variant="outline"
            className="flex items-center gap-2 rounded-xl border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition-all duration-300 hover:scale-[1.02] hover:bg-orange-50 active:scale-[0.98]"
            onClick={() => setOpen((prev) => !prev)}
          >
            <Store className="h-4 w-4 text-orange-500" />
            <span className="max-w-[260px] truncate">{currentBranchLabel}</span>
            <ChevronDown className={cn("h-4 w-4 transition-transform duration-200", open && "rotate-180")} />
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
                    <div key={restaurant.id} className="mb-2 rounded-xl border border-slate-100 bg-slate-50 p-3 last:mb-0">
                      <p className="text-sm font-semibold text-slate-800">{restaurant.name}</p>
                      <div className="mt-2 space-y-1">
                        {restaurant.branches.map((branch: any, index: number) => {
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
                                  ? "bg-orange-100 text-orange-600 font-medium"
                                  : "text-slate-600 hover:bg-orange-50 hover:text-orange-600"
                              )}
                              onClick={() => handleSwitch(restaurant, branch)}
                            >
                              <span className="inline-flex items-center gap-2">
                                <span className="text-slate-400 font-mono">{treeChar}</span>
                                <Store className="h-4 w-4 shrink-0" />
                                <span className="truncate max-w-[150px]">{branch.name}</span>
                              </span>
                              <span className="text-xs text-slate-400">
                                {isCurrent ? "Active" : "Switch"}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                  <div className="mt-2 rounded-xl bg-orange-50 p-3 text-xs text-orange-700">
                    Switching branch will reload dashboard data with a smooth loading state.
                  </div>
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
