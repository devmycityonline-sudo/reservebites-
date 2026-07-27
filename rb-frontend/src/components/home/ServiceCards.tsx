import { ArrowRight, Bike, Car, ShoppingBag, UtensilsCrossed } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { useModeSwitchGuard } from "@/hooks/useModeSwitchGuard";
import { ORDER_MODE_HUB_PATHS } from "@/lib/orderMode";
import { cn } from "@/lib/utils";
import deliveryImg from "@/assets/delivery_scooter.png";
import dineOutImg from "@/assets/dine_out.png";
import driveThroughImg from "@/assets/drive_through.png";
import pickupImg from "@/assets/pickup_bag.png";

type ServiceCardItem = {
  title: string;
  description: string;
  Icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  image: string;
  route: string;
};

const cards: ServiceCardItem[] = [
  {
    title: "Delivery",
    description: "Food delivered fast to your doorstep",
    Icon: Bike,
    image: deliveryImg,
    route: ORDER_MODE_HUB_PATHS.delivery,
  },
  {
    title: "Dine In",
    description: "Reserve a table & enjoy dining in",
    Icon: UtensilsCrossed,
    image: dineOutImg,
    route: ORDER_MODE_HUB_PATHS.dine_in,
  },
  {
    title: "Drive Through",
    description: "Pick up your order without leaving your car",
    Icon: Car,
    image: driveThroughImg,
    route: ORDER_MODE_HUB_PATHS.drive_through,
  },
  {
    title: "Takeaway",
    description: "Place order & pick up at restaurant",
    Icon: ShoppingBag,
    image: pickupImg,
    route: ORDER_MODE_HUB_PATHS.takeaway,
  },
];

const ServiceCards = () => {
  const { requestNavigateToMode } = useModeSwitchGuard();

  return (
    <section className="w-full bg-[#f5f5f5] px-4 py-4 md:px-6 md:py-5 lg:px-8 xl:px-10">
      <div className="w-full">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
          {cards.map(({ title, description, Icon, image, route }) => (
            <Card
              key={title}
              role="button"
              tabIndex={0}
              onClick={() => requestNavigateToMode(route)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  requestNavigateToMode(route);
                }
              }}
              className={cn(
                "group relative flex h-[196px] cursor-pointer flex-col overflow-hidden rounded-2xl border-0 bg-white p-4",
                "shadow-md transition-[transform,box-shadow] duration-200 ease-out",
                "hover:-translate-y-1 hover:shadow-lg",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f05a28]/70 focus-visible:ring-offset-2",
                "focus-visible:-translate-y-1 focus-visible:shadow-lg",
              )}
            >
              <CardContent className="relative flex h-full flex-col p-0">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#fde8e0] transition-colors duration-200 group-hover:bg-[#fcd5c8] group-focus-visible:bg-[#fcd5c8]">
                    <Icon className="h-[18px] w-[18px] text-[#f05a28]" />
                  </div>
                  <h3 className="pr-12 text-base font-bold text-gray-900">{title}</h3>
                </div>

                <p
                  className="mt-1 max-w-[170px] overflow-hidden text-xs leading-relaxed text-gray-400"
                  style={{
                    display: "-webkit-box",
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: "vertical",
                  }}
                >
                  {description}
                </p>

                <div className="mt-auto flex justify-end">
                  <img
                    src={image}
                    alt={title}
                    className="h-20 w-auto max-w-[58%] object-contain object-bottom"
                    loading="lazy"
                    style={{ marginBottom: "-6px" }}
                  />
                </div>

                <button
                  type="button"
                  aria-label={`Explore ${title}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    requestNavigateToMode(route);
                  }}
                  className={cn(
                    "absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-[#f05a28] text-white",
                    "transition-[background-color,transform] duration-200 ease-out",
                    "group-hover:bg-[#e04f20] group-focus-visible:bg-[#e04f20]",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f05a28]/80 focus-visible:ring-offset-2",
                  )}
                >
                  <ArrowRight className="h-5 w-5 transition-transform duration-200 ease-out group-hover:translate-x-0.5 group-focus-visible:translate-x-0.5" />
                </button>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
};

export default ServiceCards;
