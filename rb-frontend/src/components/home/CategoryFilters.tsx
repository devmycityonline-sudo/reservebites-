import { Bike, UtensilsCrossed, ShoppingBag, Car } from "lucide-react";
import { cn } from "@/lib/utils";
import { useState } from "react";

const categories = [
  { id: "delivery", label: "Delivery", icon: Bike },
  { id: "dineout", label: "Dine-Out", icon: UtensilsCrossed },
  { id: "takeaway", label: "Takeaway", icon: ShoppingBag },
  { id: "drivethrough", label: "Drive-Through", icon: Car },
];

const CategoryFilters = () => {
  const [active, setActive] = useState("delivery");

  return (
    <section className="px-4 mt-6">
      <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide">
        {categories.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setActive(id)}
            className={cn(
              "flex items-center gap-2 px-5 py-3 rounded-xl font-medium text-sm whitespace-nowrap transition-all shrink-0",
              active === id
                ? "gradient-primary text-primary-foreground shadow-lg shadow-primary/25"
                : "bg-card border text-muted-foreground hover:border-primary/30 hover:text-foreground"
            )}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>
    </section>
  );
};

export default CategoryFilters;
