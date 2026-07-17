import { useLocation } from "react-router-dom";
import { Bike, UtensilsCrossed, ShoppingBag, CarFront } from "lucide-react";

import { useModeSwitchGuard } from "@/hooks/useModeSwitchGuard";
import { ORDER_MODE_HUB_PATHS } from "@/lib/orderMode";
import { cn } from "@/lib/utils";

const tabs = [
  { label: "Dining Out", icon: UtensilsCrossed, route: ORDER_MODE_HUB_PATHS.dine_in },
  { label: "Delivery", icon: Bike, route: ORDER_MODE_HUB_PATHS.delivery },
  { label: "Takeaway", icon: ShoppingBag, route: ORDER_MODE_HUB_PATHS.takeaway },
  { label: "Drive Through", icon: CarFront, route: ORDER_MODE_HUB_PATHS.drive_through },
];

/**
 * Optional hub tab bar. Uses the shared mode-switch cart guard
 * (AlertDialog + normalized drive_through / drive-through comparison).
 */
const OrderModeTabBar = () => {
  const { pathname } = useLocation();
  const { requestNavigateToMode } = useModeSwitchGuard();

  const activeRoute = tabs.find((t) => t.route === pathname)?.route ?? ORDER_MODE_HUB_PATHS.delivery;

  return (
    <section className="px-4 mt-4">
      <div className="relative flex border-b border-border overflow-x-auto scrollbar-hide">
        {tabs.map((tab) => {
          const active = tab.route === activeRoute;
          return (
            <button
              key={tab.route}
              type="button"
              onClick={() => requestNavigateToMode(tab.route)}
              className={cn(
                "flex items-center gap-2 px-4 py-3 text-sm font-semibold whitespace-nowrap transition-colors relative shrink-0",
                active ? "text-primary" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <tab.icon className="h-4 w-4" />
              {tab.label}
              {active && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 gradient-primary rounded-full" />
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
};

export default OrderModeTabBar;
