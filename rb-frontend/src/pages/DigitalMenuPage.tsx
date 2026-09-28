import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import {
  ChefHat,
  ChevronDown,
  Clock,
  ExternalLink,
  Flame,
  Info,
  MapPin,
  Maximize2,
  Phone,
  Search,
  Share2,
  Sparkles,
  Star,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { FoodTypeIcon } from "@/components/menu/FoodTypeIcon";
import { publicApi } from "@/services/customerApi";
import type { APIMenuItem, MenuCategory, PublicBranch, RestaurantDetail } from "@/types/customer";
import { formatInrPrice } from "@/lib/formatMoney";
import { isVegFoodType } from "@/lib/searchDishFilters";
import { cn } from "@/lib/utils";

type DietFilter = "all" | "veg" | "non_veg";

export default function DigitalMenuPage() {
  const { slug } = useParams<{ slug: string }>();
  const routerLocation = useLocation();

  const [restaurant, setRestaurant] = useState<RestaurantDetail | null>(null);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [selectedBranch, setSelectedBranch] = useState<PublicBranch | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [dietFilter, setDietFilter] = useState<DietFilter>("all");
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [previewItem, setPreviewItem] = useState<APIMenuItem | null>(null);

  const categoryRefs = useRef<Record<string, HTMLElement | null>>({});

  const branchParam = new URLSearchParams(routerLocation.search).get("branch");

  useEffect(() => {
    if (!slug) return;
    let isCancelled = false;
    setLoading(true);
    setError(null);

    async function loadDigitalMenu() {
      try {
        const restRes = await publicApi.getPublicRestaurantDetail(slug!);
        if (isCancelled) return;
        const restData = restRes.data;
        setRestaurant(restData);

        const branches = restData.branches || [];
        let targetBranch: PublicBranch | null = null;

        if (branchParam) {
          const matched = branches.find((b) => String(b.id) === branchParam);
          if (matched) targetBranch = matched;
        }

        if (!targetBranch) {
          targetBranch = branches.find((b) => b.is_primary) || branches[0] || null;
        }

        setSelectedBranch(targetBranch);

        if (targetBranch) {
          const menuRes = await publicApi.getPublicBranchMenu(targetBranch.id);
          if (!isCancelled) {
            setCategories(menuRes.data || []);
          }
        }
      } catch {
        if (!isCancelled) {
          setError("Failed to load restaurant menu. Please check the QR link.");
        }
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    }

    void loadDigitalMenu();

    return () => {
      isCancelled = true;
    };
  }, [slug, branchParam]);

  const handleShare = async () => {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${restaurant?.name || "Restaurant"} - Digital Menu`,
          text: `Check out the digital menu for ${restaurant?.name || "this restaurant"} on ReserveBites!`,
          url,
        });
      } catch {
        // User cancelled share
      }
    } else {
      try {
        await navigator.clipboard.writeText(url);
        toast.success("Menu link copied to clipboard");
      } catch {
        toast.error("Failed to copy link");
      }
    }
  };

  const filteredCategories = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return categories
      .map((cat) => {
        const matchingItems = (cat.items || []).filter((item) => {
          if (dietFilter === "veg" && !isVegFoodType(item.food_type)) return false;
          if (dietFilter === "non_veg" && isVegFoodType(item.food_type)) return false;

          if (query) {
            const matchesName = (item.name || "").toLowerCase().includes(query);
            const matchesDesc = (item.description || "").toLowerCase().includes(query);
            if (!matchesName && !matchesDesc) return false;
          }

          return true;
        });

        return {
          ...cat,
          items: matchingItems,
        };
      })
      .filter((cat) => cat.items.length > 0);
  }, [categories, searchQuery, dietFilter]);

  const totalFilteredItems = useMemo(
    () => filteredCategories.reduce((sum, cat) => sum + cat.items.length, 0),
    [filteredCategories],
  );

  const scrollToCategory = (catId: string) => {
    setActiveCategory(catId);
    if (catId === "all") {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const target = categoryRefs.current[catId];
    if (target) {
      const yOffset = -140;
      const y = target.getBoundingClientRect().top + window.pageYOffset + yOffset;
      window.scrollTo({ top: y, behavior: "smooth" });
    }
  };

  if (loading && !restaurant) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-4 text-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-orange-500 border-t-transparent" />
        <p className="mt-4 font-semibold text-slate-800">Loading digital menu…</p>
        <p className="text-xs text-slate-400">Preparing contactless food catalog</p>
      </div>
    );
  }

  if (error || !restaurant) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-6 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-red-100 text-red-600">
          <Info className="h-8 w-8" />
        </div>
        <h1 className="mt-4 text-xl font-bold text-slate-900">Menu Unavailable</h1>
        <p className="mt-1 max-w-sm text-sm text-slate-600">
          {error || "Could not find restaurant menu for this QR link."}
        </p>
        <Button
          className="mt-6 rounded-xl bg-orange-500 hover:bg-orange-600"
          onClick={() => window.location.reload()}
        >
          Try Again
        </Button>
      </div>
    );
  }

  const coverImage = restaurant.cover_image || restaurant.banner;
  const addressText =
    [selectedBranch?.address_line1 || selectedBranch?.address, selectedBranch?.city]
      .filter(Boolean)
      .join(", ") || restaurant.address_line1 || restaurant.city;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 selection:bg-orange-100 selection:text-orange-900">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 px-4 py-2.5 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-sm">
              <UtensilsCrossed className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-orange-600">ReserveBites</span>
                <span className="text-slate-300">·</span>
                <span className="text-[11px] font-semibold text-slate-600">Digital Menu</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Badge
              variant="outline"
              className="border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700"
            >
              View Only Menu
            </Badge>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 rounded-xl px-2.5 text-xs text-slate-700"
              onClick={() => void handleShare()}
            >
              <Share2 className="mr-1.5 h-3.5 w-3.5" />
              Share
            </Button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <div className="mx-auto max-w-4xl px-3 py-4 sm:px-4 sm:py-6">
        {/* Restaurant Card */}
        <div className="overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-sm transition-all">
          {coverImage ? (
            <div className="relative h-40 w-full sm:h-52">
              <img
                src={coverImage}
                alt={restaurant.name}
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
            </div>
          ) : (
            <div className="h-24 w-full bg-gradient-to-r from-orange-500 via-amber-500 to-rose-500" />
          )}

          <div className="relative px-4 pb-5 pt-3 sm:px-6">
            <div className="flex flex-col gap-3.5 sm:flex-row sm:items-end">
              {restaurant.logo ? (
                <div className="-mt-14 flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-4 border-white bg-white shadow-md sm:-mt-16 sm:h-24 sm:w-24">
                  <img src={restaurant.logo} alt={restaurant.name} className="h-full w-full object-cover" />
                </div>
              ) : null}

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">
                    {restaurant.name}
                  </h1>
                  {restaurant.avg_rating ? (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-0.5 text-xs font-bold text-white shadow-sm">
                      <Star className="h-3 w-3 fill-white" />
                      {Number(restaurant.avg_rating).toFixed(1)}
                    </span>
                  ) : null}
                  {restaurant.is_open_now ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      Open Now
                    </span>
                  ) : (
                    <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                      Closed
                    </span>
                  )}
                </div>

                {selectedBranch?.name ? (
                  <p className="mt-0.5 text-sm font-semibold text-orange-600">
                    {selectedBranch.name}
                  </p>
                ) : null}

                {restaurant.description ? (
                  <p className="mt-1 text-xs text-slate-600 sm:text-sm line-clamp-2">
                    {restaurant.description}
                  </p>
                ) : null}
              </div>
            </div>

            {/* Info Badges & Details Row */}
            <div className="mt-4 flex flex-wrap items-center gap-y-2 gap-x-4 border-t border-slate-100 pt-3 text-xs text-slate-600">
              {addressText ? (
                <div className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span className="truncate">{addressText}</span>
                  {selectedBranch?.google_maps_link ? (
                    <a
                      href={selectedBranch.google_maps_link}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center font-medium text-orange-600 hover:underline"
                    >
                      Maps <ExternalLink className="ml-0.5 h-3 w-3" />
                    </a>
                  ) : null}
                </div>
              ) : null}

              {selectedBranch?.phone || restaurant.phone ? (
                <div className="flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <a
                    href={`tel:${selectedBranch?.phone || restaurant.phone}`}
                    className="font-medium text-slate-700 hover:text-orange-600"
                  >
                    {selectedBranch?.phone || restaurant.phone}
                  </a>
                </div>
              ) : null}

              {restaurant.avg_cost_for_two ? (
                <div className="flex items-center gap-1">
                  <span className="font-semibold text-slate-800">₹{restaurant.avg_cost_for_two}</span>
                  <span>for two approx</span>
                </div>
              ) : null}

              {restaurant.cuisine_types?.length ? (
                <div className="flex flex-wrap gap-1">
                  {restaurant.cuisine_types.map((c) => (
                    <span
                      key={c}
                      className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600"
                    >
                      {c}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {/* Sticky Search & Filter Bar */}
        <div className="sticky top-[53px] z-30 mt-4 space-y-2 rounded-2xl border border-slate-200/90 bg-white/95 p-2.5 shadow-sm backdrop-blur-md sm:p-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search dishes, drinks, ingredients…"
                className="h-9 rounded-xl border-slate-200 pl-9 pr-8 text-xs sm:text-sm focus-visible:ring-orange-500"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : null}
            </div>

            {/* Diet Filter Pills */}
            <div className="flex items-center gap-1 self-start sm:self-auto rounded-xl border border-slate-200 bg-slate-50 p-1">
              <button
                type="button"
                onClick={() => setDietFilter("all")}
                className={cn(
                  "rounded-lg px-3 py-1 text-xs font-semibold transition-all",
                  dietFilter === "all"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900",
                )}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setDietFilter("veg")}
                className={cn(
                  "flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition-all",
                  dietFilter === "veg"
                    ? "bg-emerald-50 text-emerald-700 shadow-sm ring-1 ring-emerald-200"
                    : "text-slate-600 hover:text-slate-900",
                )}
              >
                <span className="h-2 w-2 rounded-full bg-emerald-600" />
                Veg
              </button>
              <button
                type="button"
                onClick={() => setDietFilter("non_veg")}
                className={cn(
                  "flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition-all",
                  dietFilter === "non_veg"
                    ? "bg-red-50 text-red-700 shadow-sm ring-1 ring-red-200"
                    : "text-slate-600 hover:text-slate-900",
                )}
              >
                <span className="h-2 w-2 rounded-full bg-red-600" />
                Non-Veg
              </button>
            </div>
          </div>

          {/* Category Tabs Scroller */}
          {categories.length > 0 ? (
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pt-1">
              <button
                type="button"
                onClick={() => scrollToCategory("all")}
                className={cn(
                  "shrink-0 rounded-full px-3.5 py-1 text-xs transition-all",
                  activeCategory === "all"
                    ? "bg-orange-500 font-bold text-white shadow-sm"
                    : "bg-slate-100 font-medium text-slate-600 hover:bg-slate-200",
                )}
              >
                All Items ({totalFilteredItems})
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => scrollToCategory(String(cat.id))}
                  className={cn(
                    "shrink-0 rounded-full px-3.5 py-1 text-xs transition-all",
                    activeCategory === String(cat.id)
                      ? "bg-orange-500 font-bold text-white shadow-sm"
                      : "bg-slate-100 font-medium text-slate-600 hover:bg-slate-200",
                  )}
                >
                  {cat.name} ({cat.items.length})
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {/* Menu Items Catalog */}
        <main className="mt-6">
          {filteredCategories.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-12 text-center shadow-sm">
              <UtensilsCrossed className="mx-auto h-12 w-12 text-slate-300" />
              <h3 className="mt-3 text-base font-bold text-slate-800">No dishes found</h3>
              <p className="mt-1 text-xs text-slate-500">
                {searchQuery
                  ? `No dishes match "${searchQuery}". Try searching with a different keyword.`
                  : "No dishes found under the selected diet filter."}
              </p>
              {searchQuery || dietFilter !== "all" ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-4 rounded-xl text-xs"
                  onClick={() => {
                    setSearchQuery("");
                    setDietFilter("all");
                  }}
                >
                  Clear Filters
                </Button>
              ) : null}
            </div>
          ) : (
            <div className="space-y-8">
              {filteredCategories.map((cat) => (
                <section
                  key={cat.id}
                  ref={(el) => {
                    categoryRefs.current[String(cat.id)] = el;
                  }}
                  className="space-y-3"
                >
                  <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
                    <div className="flex items-center gap-2">
                      <h2 className="text-lg font-black tracking-tight text-slate-900">
                        {cat.name}
                      </h2>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                        {cat.items.length}
                      </span>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    {cat.items.map((item) => (
                      <DigitalMenuItemCard
                        key={item.id}
                        item={item}
                        onPreview={() => setPreviewItem(item)}
                      />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </main>

        {/* Footer */}
        <footer className="mt-12 rounded-3xl border border-slate-200/80 bg-white p-6 text-center text-xs text-slate-500 shadow-sm">
          <div className="mx-auto max-w-md space-y-2">
            <h4 className="font-bold text-slate-800">{restaurant.name}</h4>
            {addressText ? <p className="text-slate-600">{addressText}</p> : null}
            <div className="pt-2 text-[11px] text-slate-400">
              Digital Menu Card · Powered by <strong className="font-bold text-orange-600">ReserveBites</strong>
            </div>
          </div>
        </footer>
      </div>

      {/* Dish Photo Lightbox Dialog */}
      <Dialog open={Boolean(previewItem)} onOpenChange={(open) => !open && setPreviewItem(null)}>
        <DialogContent className="max-w-md rounded-3xl p-0 overflow-hidden border-0 shadow-2xl">
          {previewItem ? (
            <div>
              {previewItem.image ? (
                <div className="relative h-64 w-full bg-slate-100">
                  <img
                    src={previewItem.image}
                    alt={previewItem.name}
                    className="h-full w-full object-cover"
                  />
                </div>
              ) : null}

              <div className="p-5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FoodTypeIcon type={previewItem.food_type} size="sm" />
                    <DialogTitle className="text-lg font-bold text-slate-900">
                      {previewItem.name}
                    </DialogTitle>
                  </div>
                  <span className="text-base font-extrabold text-slate-900">
                    {formatInrPrice(previewItem.discounted_price || previewItem.base_price)}
                  </span>
                </div>

                {previewItem.description ? (
                  <p className="text-xs leading-relaxed text-slate-600">
                    {previewItem.description}
                  </p>
                ) : null}

                {previewItem.prep_time_minutes ? (
                  <p className="flex items-center gap-1.5 text-xs text-slate-500 pt-1">
                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                    <span>Average preparation time: ~{previewItem.prep_time_minutes} mins</span>
                  </p>
                ) : null}

                <div className="pt-3">
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full rounded-xl"
                    onClick={() => setPreviewItem(null)}
                  >
                    Close
                  </Button>
                </div>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function DigitalMenuItemCard({
  item,
  onPreview,
}: {
  item: APIMenuItem;
  onPreview: () => void;
}) {
  const priceDisplay = formatInrPrice(item.discounted_price || item.base_price);
  const hasDiscount = Boolean(
    item.discount_percent &&
      Number(item.discount_percent) > 0 &&
      item.discounted_price !== item.base_price,
  );

  return (
    <div
      className={cn(
        "group relative flex justify-between gap-3.5 rounded-2xl border bg-white p-4 shadow-sm transition-all hover:border-slate-300 hover:shadow-md",
        item.is_available ? "border-slate-200/90" : "border-slate-200/60 bg-slate-50/60 opacity-60",
      )}
    >
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <FoodTypeIcon type={item.food_type} size="xs" />

          {item.is_featured ? (
            <Badge
              variant="secondary"
              className="border-amber-200 bg-amber-50 px-1.5 py-0 text-[10px] font-bold text-amber-700"
            >
              <Sparkles className="mr-0.5 h-2.5 w-2.5" /> Chef Special
            </Badge>
          ) : null}

          {!item.is_available ? (
            <Badge variant="outline" className="border-red-200 bg-red-50 text-[10px] font-semibold text-red-600">
              Sold Out
            </Badge>
          ) : null}
        </div>

        <h3 className="font-bold text-slate-900 leading-snug group-hover:text-orange-600 transition-colors">
          {item.name}
        </h3>

        <div className="flex items-baseline gap-2">
          <span className="text-sm font-extrabold text-slate-900">{priceDisplay}</span>
          {hasDiscount ? (
            <>
              <span className="text-xs text-slate-400 line-through">
                {formatInrPrice(item.base_price)}
              </span>
              <span className="text-[10px] font-bold text-emerald-600">
                {item.discount_percent}% OFF
              </span>
            </>
          ) : null}
        </div>

        {item.description ? (
          <p className="line-clamp-2 text-xs leading-relaxed text-slate-500">
            {item.description}
          </p>
        ) : null}

        {item.prep_time_minutes ? (
          <p className="flex items-center gap-1 text-[10px] text-slate-400">
            <Clock className="h-3 w-3" />
            <span>Prep ~{item.prep_time_minutes} mins</span>
          </p>
        ) : null}
      </div>

      {item.image ? (
        <button
          type="button"
          onClick={onPreview}
          className="group/img relative h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-slate-100 bg-slate-100 shadow-inner"
          title="Click to preview image"
        >
          <img
            src={item.image}
            alt={item.name}
            className="h-full w-full object-cover transition-transform duration-300 group-hover/img:scale-105"
            loading="lazy"
          />
          <div className="absolute inset-0 flex items-center justify-center bg-black/20 opacity-0 transition-opacity group-hover/img:opacity-100">
            <Maximize2 className="h-4 w-4 text-white drop-shadow" />
          </div>
        </button>
      ) : null}
    </div>
  );
}
