import { useMemo, useState, useEffect } from "react";
import { ArrowLeft, Clock, Flame, Leaf, Star, Tag, Zap, MapPin, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import scooterImage from "@/assets/delivery_scooter.png";
import AppLayout from "@/components/layout/AppLayout";
import RestaurantCard from "@/components/home/RestaurantCard";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { restaurants } from "@/data/mockData";
import { useLocation2 } from "@/components/location/LocationContext";

type FilterId = "all" | "rating" | "veg" | "fast" | "budget" | "open" | "offers";
type SortId = "relevance" | "rating" | "fastest" | "costLow";

const filterChips: Array<{ id: FilterId; label: string; icon?: React.ComponentType<{ className?: string }> }> = [
  { id: "all", label: "All" },
  { id: "rating", label: "Rating 4+", icon: Star },
  { id: "veg", label: "Pure Veg", icon: Leaf },
  { id: "fast", label: "Fast Delivery", icon: Zap },
  { id: "budget", label: "Under ₹200", icon: Tag },
  { id: "open", label: "Open Now", icon: Clock },
  { id: "offers", label: "Offers", icon: Flame },
];

const flashDeals = [
  { id: 1, name: "Burger Bliss", discount: "40% OFF", image: "https://picsum.photos/300/200?random=1" },
  { id: 2, name: "Pizza Paradise", discount: "50% OFF", image: "https://picsum.photos/300/200?random=2" },
  { id: 3, name: "Biryani Bash", discount: "35% OFF", image: "https://picsum.photos/300/200?random=3" },
];

const Delivery = () => {
  const navigate = useNavigate();
  const { location } = useLocation2();
  const [activeFilter, setActiveFilter] = useState<FilterId>("all");
  const [sortBy, setSortBy] = useState<SortId>("relevance");
  const [timeLeft, setTimeLeft] = useState({ hours: 2, minutes: 34, seconds: 15 });
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string | null>(null);

  // Countdown timer for flash deals
  useEffect(() => {
    const interval = setInterval(() => {
      setTimeLeft((prev) => {
        let { hours, minutes, seconds } = prev;
        seconds--;
        if (seconds < 0) {
          seconds = 59;
          minutes--;
          if (minutes < 0) {
            minutes = 59;
            hours--;
            if (hours < 0) {
              hours = 2;
              minutes = 34;
              seconds = 15;
            }
          }
        }
        return { hours, minutes, seconds };
      });
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const handleCardClick = (restaurantId: string) => {
    setSelectedRestaurantId(restaurantId);
    setAddressModalOpen(true);
  };

  const handleConfirmDelivery = () => {
    if (selectedRestaurantId) {
      navigate(`/restaurant/${selectedRestaurantId}`);
      setAddressModalOpen(false);
      setSelectedRestaurantId(null);
    }
  };

  const deliveryRestaurants = useMemo(() => restaurants.filter((restaurant) => restaurant.hasDelivery), []);

  const filteredRestaurants = useMemo(() => {
    const filtered = deliveryRestaurants.filter((restaurant) => {
      switch (activeFilter) {
        case "rating":
          return restaurant.rating >= 4;
        case "veg":
          return Boolean(restaurant.isVeg);
        case "fast":
          return parseInt(restaurant.deliveryTime, 10) <= 30;
        case "budget":
          return restaurant.avgCostForTwo <= 200;
        case "open":
          return restaurant.isOpen;
        case "offers":
          return Boolean(restaurant.offer);
        default:
          return true;
      }
    });

    const sorted = [...filtered];

    switch (sortBy) {
      case "rating":
        sorted.sort((a, b) => b.rating - a.rating);
        break;
      case "fastest":
        sorted.sort((a, b) => parseInt(a.deliveryTime, 10) - parseInt(b.deliveryTime, 10));
        break;
      case "costLow":
        sorted.sort((a, b) => a.avgCostForTwo - b.avgCostForTwo);
        break;
      default:
        break;
    }

    return sorted;
  }, [activeFilter, sortBy, deliveryRestaurants]);

  return (
    <AppLayout>
      <div className="min-h-screen bg-[#f8f8f8]">
        {/* Sticky Top Bar */}
        <div className="sticky top-16 z-40 bg-white border-b shadow-sm">
          <div className="container max-w-7xl px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Button type="button" variant="ghost" size="icon" onClick={() => navigate(-1)}>
                <ArrowLeft className="h-5 w-5" />
              </Button>
              <h1 className="font-heading text-xl font-bold">Delivery</h1>
            </div>
            {/* Pulsing green location pill */}
            <motion.div
              animate={{ scale: [1, 1.05, 1] }}
              transition={{ repeat: Infinity, duration: 2 }}
              className="flex items-center gap-2 bg-green-50 border border-green-300 rounded-full px-3 py-1.5"
            >
              <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
              <span className="text-xs font-medium text-green-700">
                {location ? `${location.area}, ${location.city}` : "Locating..."}
              </span>
            </motion.div>
          </div>
        </div>

        

        <div className="container max-w-7xl px-4 pb-10">
          {/* Flash Deals Strip */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="mt-6 mb-6"
          >
            <div className="flex items-center gap-3 mb-3">
              <span className="text-sm font-semibold text-gray-900">⚡ Flash Deals</span>
              <span className="text-xs font-medium text-[#f05a28] bg-[#fff4ee] px-2.5 py-1 rounded-full">
                Ends in {String(timeLeft.hours).padStart(2, "0")}:{String(timeLeft.minutes).padStart(2, "0")}:{String(timeLeft.seconds).padStart(2, "0")}
              </span>
            </div>
            <motion.div className="overflow-x-auto scrollbar-hide">
              <div className="flex gap-3 w-max">
                {flashDeals.map((deal, index) => (
                  <motion.div
                    key={deal.id}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.1 * index }}
                    className="flex-shrink-0 w-36 bg-white rounded-lg border border-gray-200 overflow-hidden hover:shadow-md transition-shadow cursor-pointer"
                  >
                    <img src={deal.image} alt={deal.name} className="w-full h-24 object-cover" />
                    <div className="p-2">
                      <p className="text-xs font-semibold text-gray-900 truncate">{deal.name}</p>
                      <p className="text-sm font-bold text-[#f05a28]">{deal.discount}</p>
                    </div>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          </motion.div>

          {/* Sticky Filter Bar */}
          <div className="sticky top-[calc(64px+65px)] z-30 bg-white/95 backdrop-blur border-b py-3 -mx-4 px-4">
            <div className="flex items-center justify-between gap-3">
              <div className="overflow-x-auto scrollbar-hide flex-1">
                <div className="flex items-center gap-2 w-max">
                  {filterChips.map((chip) => {
                    const Icon = chip.icon;
                    const active = activeFilter === chip.id;
                    return (
                      <motion.button
                        key={chip.id}
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        type="button"
                        onClick={() => setActiveFilter(chip.id)}
                        className={[
                          "flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium border transition-all whitespace-nowrap",
                          active
                            ? "text-white border-transparent shadow-md"
                            : "bg-white border-gray-200 text-gray-600 hover:border-[#f05a28]/40 hover:text-[#f05a28]",
                        ].join(" ")}
                        style={active ? { backgroundColor: "#f05a28" } : undefined}
                      >
                        {Icon ? <Icon className="h-3.5 w-3.5" /> : null}
                        {chip.label}
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              <Select value={sortBy} onValueChange={(value) => setSortBy(value as SortId)}>
                <SelectTrigger className="w-[140px] h-9 text-xs">
                  <SelectValue placeholder="Sort" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="relevance">Relevance</SelectItem>
                  <SelectItem value="rating">Top Rated</SelectItem>
                  <SelectItem value="fastest">Fastest</SelectItem>
                  <SelectItem value="costLow">Cost: Low</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Restaurant Count */}
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              key={filteredRestaurants.length}
              className="text-xs text-gray-500 mt-2"
            >
              {filteredRestaurants.length} restaurants found
            </motion.p>
          </div>

          {/* Restaurant Grid with Animations */}
          <motion.div
            layout
            className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
          >
            <AnimatePresence mode="popLayout">
              {filteredRestaurants.map((restaurant, index) => (
                <motion.div
                  key={restaurant.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  transition={{ duration: 0.3, delay: index * 0.05 }}
                  layout
                  onClick={() => handleCardClick(restaurant.id)}
                  className="cursor-pointer"
                >
                  <RestaurantCard restaurant={restaurant} />
                </motion.div>
              ))}
            </AnimatePresence>
          </motion.div>

          {/* Empty State */}
          {filteredRestaurants.length === 0 && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="mt-12 text-center py-8"
            >
              <p className="text-4xl mb-3">😔</p>
              <p className="text-gray-600 font-medium">No restaurants match your filters</p>
              <Button
                variant="outline"
                className="mt-4"
                onClick={() => setActiveFilter("all")}
              >
                Clear Filters
              </Button>
            </motion.div>
          )}
        </div>

        {/* Address Confirmation Modal */}
        <AnimatePresence>
          {addressModalOpen && (
            <Dialog open={addressModalOpen} onOpenChange={setAddressModalOpen}>
              <DialogContent className="max-w-sm">
                <DialogHeader>
                  <div className="flex items-start justify-between">
                    <div>
                      <DialogTitle className="text-xl">Confirm Delivery Address 📍</DialogTitle>
                      <DialogDescription>
                        We'll deliver to this address
                      </DialogDescription>
                    </div>
                    <button
                      onClick={() => setAddressModalOpen(false)}
                      className="p-1 hover:bg-gray-100 rounded-md"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                </DialogHeader>

                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mt-4"
                >
                  {/* Current Address */}
                  {location && (
                    <div className="bg-green-50 border-2 border-green-300 rounded-lg p-4 mb-4">
                      <div className="flex items-start gap-3">
                        <div className="mt-1">
                          <MapPin className="h-5 w-5 text-green-600" />
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <p className="font-semibold text-gray-900">
                              {location.area}, {location.city}
                            </p>
                            <span className="inline-flex items-center gap-1 bg-green-100 text-green-700 text-xs font-semibold px-2 py-1 rounded-full">
                              ✓ Deliver Here
                            </span>
                          </div>
                          <p className="text-xs text-gray-600">
                            {location.lat.toFixed(4)}, {location.lng.toFixed(4)}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {!location && (
                    <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 mb-4 text-center">
                      <p className="text-sm text-gray-600">
                        Enable location to proceed
                      </p>
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="flex gap-3 mt-6">
                    <Button
                      variant="outline"
                      className="flex-1"
                      onClick={() => setAddressModalOpen(false)}
                    >
                      Change Address
                    </Button>
                    <Button
                      className="flex-1"
                      style={{ backgroundColor: "#f05a28" }}
                      onClick={handleConfirmDelivery}
                      disabled={!location}
                    >
                      Confirm & Continue →
                    </Button>
                  </div>
                </motion.div>
              </DialogContent>
            </Dialog>
          )}
        </AnimatePresence>
      </div>
    </AppLayout>
  );
};

export default Delivery;
