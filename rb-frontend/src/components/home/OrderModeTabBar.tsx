import { useNavigate, useLocation } from "react-router-dom";
import { confirmAction } from "@/components/ui/ConfirmDialog";
import { cn } from "@/lib/utils";
import { Bike, UtensilsCrossed, ShoppingBag, CarFront } from "lucide-react";
import { useCartContext } from "@/components/cart/CartContext";

const tabs = [
  { label: "Dining Out", icon: UtensilsCrossed, route: "/dine-in", mode: "dine-in" as const },
  { label: "Delivery", icon: Bike, route: "/delivery", mode: "delivery" as const },
  { label: "Takeaway", icon: ShoppingBag, route: "/takeaway", mode: "takeaway" as const },
  { label: "Drive Through", icon: CarFront, route: "/drive-through", mode: "drive-through" as const },
];

const OrderModeTabBar = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { items, mode, clearCart } = useCartContext();

  const activeRoute = tabs.find((t) => t.route === pathname)?.route ?? "/delivery";

  const handleTabClick = async (tab: (typeof tabs)[number]) => {
    if (tab.route === activeRoute) return;
    if (items.length > 0 && mode !== tab.mode) {
      const ok = await confirmAction({
        title: "Switch order mode?",
        description: "Switching mode will clear your cart.",
        confirmLabel: "Continue",
        destructive: false,
      });
      if (!ok) return;
      clearCart();
      navigate(tab.route);
    } else {
      navigate(tab.route);
    }
  };

  return (
    <section className="px-4 mt-4">
      <div className="relative flex border-b border-border overflow-x-auto scrollbar-hide">
        {tabs.map((tab) => {
          const active = tab.route === activeRoute;
          return (
            <button
              key={tab.route}
              onClick={() => handleTabClick(tab)}
              className={cn(
                "flex items-center gap-2 px-4 py-3 text-sm font-semibold whitespace-nowrap transition-colors relative shrink-0",
                active ? "text-primary" : "text-muted-foreground hover:text-foreground"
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
