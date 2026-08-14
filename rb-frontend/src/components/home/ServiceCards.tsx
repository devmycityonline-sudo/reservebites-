import { ArrowRight, Bike, CarFront, ShoppingBag, UtensilsCrossed, type LucideIcon } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";

import deliveryScene from "@/assets/service-scene-delivery.png";
import dineInScene from "@/assets/service-scene-dinein.png";
import driveThroughScene from "@/assets/service-scene-drivethrough.png";
import pickupScene from "@/assets/service-scene-pickup.png";
import { useModeSwitchGuard } from "@/hooks/useModeSwitchGuard";
import { ORDER_MODE_HUB_PATHS, type CanonicalOrderMode } from "@/lib/orderMode";
import { cn } from "@/lib/utils";

type ServiceCard = {
  mode: CanonicalOrderMode;
  title: string;
  desc: string;
  image: string;
  Icon: LucideIcon;
  route: string;
  accent: string;
  wash: string;
};

const services: ServiceCard[] = [
  {
    mode: "delivery",
    title: "Delivery",
    desc: "We bring it to you",
    image: deliveryScene,
    Icon: Bike,
    route: ORDER_MODE_HUB_PATHS.delivery,
    accent: "bg-[#FF8A00]",
    wash: "bg-[#FDE7D4]",
  },
  {
    mode: "dine_in",
    title: "Dine-in",
    desc: "Enjoy at our restaurant",
    image: dineInScene,
    Icon: UtensilsCrossed,
    route: ORDER_MODE_HUB_PATHS.dine_in,
    accent: "bg-[#4B7233]",
    wash: "bg-[#E8F0E4]",
  },
  {
    mode: "drive_through",
    title: "Drive Through",
    desc: "Order from your car",
    image: driveThroughScene,
    Icon: CarFront,
    route: ORDER_MODE_HUB_PATHS.drive_through,
    accent: "bg-[#2B7DE9]",
    wash: "bg-[#DCEAF8]",
  },
  {
    mode: "takeaway",
    title: "Pick Up",
    desc: "Grab your order and go",
    image: pickupScene,
    Icon: ShoppingBag,
    route: ORDER_MODE_HUB_PATHS.takeaway,
    accent: "bg-[#7B3AED]",
    wash: "bg-[#EDE4F8]",
  },
];

const ServiceCards = () => {
  const { requestNavigateToMode } = useModeSwitchGuard();
  const reduceMotion = useReducedMotion();

  return (
    <section className="mt-5 px-4 md:mt-6 md:px-6 lg:px-8 xl:px-10" aria-labelledby="service-modes-heading">
      <h2
        id="service-modes-heading"
        className="mb-3 font-heading text-xl font-bold tracking-tight text-gray-900 md:text-2xl"
      >
        How would you like it?
      </h2>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-3 md:gap-4">
        {services.map((service, index) => {
          const Icon = service.Icon;
          return (
            <motion.button
              key={service.mode}
              type="button"
              onClick={() => requestNavigateToMode(service.route)}
              initial={reduceMotion ? false : { opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.35 }}
              transition={{ duration: 0.4, delay: index * 0.06, ease: [0.22, 1, 0.36, 1] }}
              whileHover={reduceMotion ? undefined : { y: -5 }}
              whileTap={reduceMotion ? undefined : { scale: 0.985 }}
              className={cn(
                "home-shine group flex flex-col overflow-hidden rounded-[1.15rem] bg-white text-center sm:rounded-[1.4rem]",
                "shadow-[0_12px_32px_rgba(15,23,42,0.08)] ring-1 ring-black/[0.04]",
                "transition-shadow duration-300 hover:shadow-[0_18px_40px_rgba(15,23,42,0.12)]",
                "rb-focus-ring",
              )}
            >
              <div className={cn("relative aspect-[4/3] w-full overflow-hidden sm:aspect-[16/11]", service.wash)}>
                <img
                  src={service.image}
                  alt=""
                  className="h-full w-full scale-105 object-cover object-center"
                />
              </div>

              <div className="relative bg-white px-2.5 pb-3.5 pt-7 sm:px-3 sm:pb-3 sm:pt-6">
                <span
                  className={cn(
                    "absolute left-1/2 top-0 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-white shadow-md ring-[3px] ring-white sm:h-8 sm:w-8",
                    service.accent,
                  )}
                >
                  <Icon className="h-3.5 w-3.5 sm:h-3.5 sm:w-3.5" aria-hidden />
                </span>
                <p className="flex items-center justify-center gap-1.5 font-heading text-[0.9375rem] font-bold leading-none tracking-tight text-gray-900 sm:text-base md:text-lg">
                  {service.title}
                  <span
                    className={cn(
                      "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white sm:h-6 sm:w-6",
                      service.accent,
                      "transition-transform duration-200 motion-safe:group-hover:translate-x-0.5",
                    )}
                  >
                    <ArrowRight className="h-3 w-3 sm:h-3.5 sm:w-3.5" aria-hidden />
                  </span>
                </p>
                <p className="mt-1.5 line-clamp-2 text-[11px] leading-snug text-gray-500 sm:line-clamp-1 sm:text-xs md:text-sm">{service.desc}</p>
              </div>
            </motion.button>
          );
        })}
      </div>
    </section>
  );
};

export default ServiceCards;
