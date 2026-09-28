import { motion } from "framer-motion";
import {
  ArrowLeft,
  CalendarDays,
  Heart,
  Share2,
  AlertTriangle,
} from "lucide-react";

import { RestaurantDetailCategoryNav } from "@/components/restaurant-detail/RestaurantDetailCategoryNav";
import { RestaurantDetailHeader } from "@/components/restaurant-detail/RestaurantDetailHeader";
import {
  RestaurantDetailMenuItemRow,
  RestaurantDetailMenuSection,
} from "@/components/restaurant-detail/RestaurantDetailMenuItemRow";
import { RestaurantDetailOffersStrip } from "@/components/restaurant-detail/RestaurantDetailOffersStrip";
import { RestaurantDetailOrderPanel } from "@/components/restaurant-detail/RestaurantDetailOrderPanel";
import { RestaurantDetailDeliveryHelp } from "@/components/restaurant-detail/RestaurantDetailDeliveryHelp";
import { RestaurantMenuCategorySection } from "@/components/menu/RestaurantMenuBrowse";
import {
  RestaurantMenuEmptyState,
  RestaurantMenuListSkeleton,
} from "@/components/menu/RestaurantMenuEmptyState";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Offer } from "@/types/offer";
import type { PublicRestaurantDeal } from "@/types/deal";
import type {
  APIMenuItem,
  CartItemAPI,
  PublicBranch,
  RestaurantDetail as RestaurantDetailType,
} from "@/types/customer";
import type { DishFoodFilter } from "@/lib/searchDishFilters";
import type { LocationData } from "@/lib/locationTypes";
import type { LocationStatus } from "@/lib/headerLocationDisplay";
import type { MenuCategoryGroup } from "@/components/menu/RestaurantMenuBrowse";

type OrderTotals = {
  subtotal: number;
  deliveryFee: number;
  packagingFee: number;
  total: number;
  freeDelivery: boolean;
};

type CartEmptyState = {
  status: string;
  message: string;
};

const RD_SCROLL_MT = "scroll-mt-36";

function isTemporarilyClosedNotice(message: string): boolean {
  return message.toLowerCase().includes("temporarily closed");
}

export type RestaurantDetailLayoutProps = {
  restaurant: RestaurantDetailType;
  selectedBranch: PublicBranch;
  selectedBranchId: number;
  currentMode: "delivery" | "dine-in" | "takeaway" | "drive-through";
  backPath: string;
  liked: boolean;
  favoriteLoading: boolean;
  onShare: () => void;
  onFavoriteToggle: () => void;
  closureMessage: string | null;
  closedNoticeMessage: string | null;
  orderingDisabled: boolean;
  orderingDisabledMessage: string | null;
  offerProps: {
    offers: Offer[];
    deals: PublicRestaurantDeal[];
    selectedCode?: string;
    showApply: boolean;
    loading?: boolean;
    onApplyOffer: (offer: Offer) => void;
    onApplyDeal: (code: string) => void;
    dealApplyLoadingCode: string | null;
    dealApplyError: string | null;
    seeAllTo?: string;
  };
  menuLoading: boolean;
  groupedMenu: MenuCategoryGroup[];
  flatMenuCount: number;
  foodFilter: DishFoodFilter;
  onFoodFilterChange: (filter: DishFoodFilter) => void;
  activeCategory: string;
  onCategorySelect: (id: string) => void;
  menuTabs: Array<{ id: string; name: string }>;
  showRecommendedSection: boolean;
  recommendedItems: APIMenuItem[];
  recommendedSectionRef: (el: HTMLElement | null) => void;
  menuTopRef: (el: HTMLDivElement | null) => void;
  categorySectionRef: (id: string) => (el: HTMLElement | null) => void;
  menuItemRef: (id: number) => (el: HTMLElement | null) => void;
  quantityByItem: Record<number, number>;
  highlightedItemId: number | null;
  getDisplayPrice: (item: APIMenuItem) => string;
  onAddItem: (item: APIMenuItem) => void;
  onDecreaseItem: (id: number) => void;
  onOpenItemDetail: (item: APIMenuItem) => void;
  browseOnly: boolean;
  restaurantCartItems: CartItemAPI[];
  restaurantItemCount: number;
  cartEmptyState: CartEmptyState;
  orderPanelTotals: OrderTotals | null;
  showFeeBreakdown: boolean;
  deliveryTimeLabel: string | null;
  location: LocationData | null;
  locationStatus: LocationStatus;
  onOpenLocationPicker: () => void;
  onProceed: () => void;
  onBookTable: () => void;
  bookingDisabled: boolean;
  bookingDisabledLabel: string;
  onCustomizeLine: (item: CartItemAPI) => void;
  onUpdateQuantity: (itemId: number, quantity: number) => void;
  onUpdateInstructions: (itemId: number, instructions: string) => void;
  getMenuItemImageForLine: (menuItemId: number) => string | undefined;
  userLat?: number | null;
  userLng?: number | null;
  pageLoading: boolean;
  showReviews: boolean;
  ModeNavLink: React.ComponentType<{ to: string; children: React.ReactNode }>;
};

function DietFilterPills({
  value,
  onChange,
  orderingDisabled,
}: {
  value: DishFoodFilter;
  onChange: (v: DishFoodFilter) => void;
  orderingDisabled: boolean;
}) {
  const options = [
    { id: "all" as const, label: "All", tone: null },
    { id: "veg" as const, label: "Veg", tone: "bg-green-600" },
    { id: "non_veg" as const, label: "Non-veg", tone: "bg-red-600" },
  ];

  return (
    <div
      className={cn(
        "inline-flex w-full max-w-md rounded-full p-1",
        orderingDisabled ? "bg-gray-100" : "bg-orange-50",
      )}
      role="group"
      aria-label="Diet filter"
    >
      {options.map((option) => {
        const active = value === option.id;
        return (
          <button
            key={option.id}
            type="button"
            onClick={() => onChange(option.id)}
            className={cn(
              "inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-all sm:text-sm",
              active
                ? orderingDisabled
                  ? "bg-gray-700 text-white"
                  : "bg-[#FF5722] text-white shadow-sm"
                : "text-gray-500 hover:text-gray-900",
            )}
          >
            {option.tone ? (
              <span
                className={cn(
                  "inline-flex h-3.5 w-3.5 items-center justify-center rounded-[3px] border bg-white",
                  option.id === "veg" ? "border-green-600" : "border-red-600",
                )}
                aria-hidden
              >
                <span className={cn("h-1.5 w-1.5 rounded-full", option.tone)} />
              </span>
            ) : null}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function RestaurantDetailLayout({
  restaurant,
  selectedBranch,
  selectedBranchId,
  currentMode,
  backPath,
  liked,
  favoriteLoading,
  onShare,
  onFavoriteToggle,
  closureMessage,
  closedNoticeMessage,
  orderingDisabled,
  orderingDisabledMessage,
  offerProps,
  menuLoading,
  groupedMenu,
  flatMenuCount,
  foodFilter,
  onFoodFilterChange,
  activeCategory,
  onCategorySelect,
  menuTabs,
  showRecommendedSection,
  recommendedItems,
  recommendedSectionRef,
  menuTopRef,
  categorySectionRef,
  menuItemRef,
  quantityByItem,
  highlightedItemId,
  getDisplayPrice,
  onAddItem,
  onDecreaseItem,
  onOpenItemDetail,
  browseOnly,
  restaurantCartItems,
  restaurantItemCount,
  cartEmptyState,
  orderPanelTotals,
  showFeeBreakdown,
  deliveryTimeLabel,
  location,
  locationStatus,
  onOpenLocationPicker,
  onProceed,
  onBookTable,
  bookingDisabled,
  bookingDisabledLabel,
  onCustomizeLine,
  onUpdateQuantity,
  onUpdateInstructions,
  getMenuItemImageForLine,
  userLat,
  userLng,
  pageLoading: _pageLoading,
  showReviews: _showReviews,
  ModeNavLink,
}: RestaurantDetailLayoutProps) {
  const orderPanel = (
    <RestaurantDetailOrderPanel
      mode={currentMode}
      orderingDisabled={orderingDisabled}
      orderingDisabledMessage={orderingDisabledMessage}
      selectedBranch={selectedBranch}
      cartItems={restaurantCartItems}
      itemCount={restaurantItemCount}
      cartEmptyState={cartEmptyState}
      orderTotals={orderPanelTotals}
      showFeeBreakdown={showFeeBreakdown}
      etaLabel={deliveryTimeLabel}
      location={location}
      locationStatus={locationStatus}
      onOpenLocationPicker={onOpenLocationPicker}
      onProceed={onProceed}
      onBookTable={onBookTable}
      bookingDisabled={bookingDisabled}
      bookingDisabledLabel={bookingDisabledLabel}
      onCustomizeLine={onCustomizeLine}
      onUpdateQuantity={onUpdateQuantity}
      onUpdateInstructions={onUpdateInstructions}
      getMenuItemImageForLine={getMenuItemImageForLine}
    />
  );

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}>
      <RestaurantDetailHeader
        restaurant={restaurant}
        selectedBranch={selectedBranch}
        selectedBranchId={selectedBranchId}
        currentMode={currentMode}
        toolbar={
          <>
            <ModeNavLink to={backPath}>
              <Button
                variant="outline"
                size="icon"
                className="h-10 w-10 rounded-full border border-white/20 bg-black/50 text-white shadow-xl backdrop-blur-md transition-all duration-200 hover:scale-105 hover:bg-black/75 hover:text-white active:scale-95 sm:h-11 sm:w-11"
                aria-label="Go back"
              >
                <ArrowLeft className="h-5 w-5" />
              </Button>
            </ModeNavLink>
            <div className="flex items-center gap-2 sm:gap-3">
              <Button
                variant="outline"
                size="icon"
                className="h-10 w-10 rounded-full border border-white/20 bg-black/50 text-white shadow-xl backdrop-blur-md transition-all duration-200 hover:scale-105 hover:bg-black/75 hover:text-white active:scale-95 sm:h-11 sm:w-11"
                onClick={onShare}
                aria-label="Share restaurant"
              >
                <Share2 className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className={cn(
                  "h-10 w-10 rounded-full border border-white/20 bg-black/50 text-white shadow-xl backdrop-blur-md transition-all duration-200 hover:scale-105 hover:bg-black/75 hover:text-white active:scale-95 sm:h-11 sm:w-11",
                  liked && "border-[#FF6D00]/60 bg-black/70 text-[#FF6D00] shadow-[0_0_16px_rgba(255,109,0,0.35)]",
                )}
                onClick={onFavoriteToggle}
                disabled={favoriteLoading}
                aria-label="Save restaurant"
              >
                <Heart className={cn("h-4 w-4", liked && "fill-current")} />
              </Button>
            </div>
          </>
        }
      />

      <div className="mt-4 space-y-4">
        {closedNoticeMessage ? (
          <div
            className={cn(
              "flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm shadow-sm",
              isTemporarilyClosedNotice(closedNoticeMessage)
                ? "border-amber-200/80 bg-amber-50/80 text-amber-950"
                : "border-gray-200 bg-gray-50 text-gray-900",
            )}
            role="status"
          >
            <AlertTriangle
              className={cn(
                "mt-0.5 h-5 w-5 shrink-0",
                isTemporarilyClosedNotice(closedNoticeMessage) ? "text-amber-600" : "text-gray-600",
              )}
            />
            <div>
              <p className="font-semibold">
                {isTemporarilyClosedNotice(closedNoticeMessage)
                  ? "Temporarily closed for orders"
                  : "Currently closed for orders"}
              </p>
              <p className="mt-0.5">{closedNoticeMessage}</p>
            </div>
          </div>
        ) : null}

        <RestaurantDetailOffersStrip
          {...offerProps}
          className={cn(orderingDisabled && "opacity-60 grayscale")}
        />

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(200px,240px)_minmax(0,1fr)_minmax(300px,340px)] xl:grid-cols-[minmax(220px,260px)_minmax(0,1fr)_minmax(300px,360px)] xl:gap-6">
          <div className="hidden min-h-0 lg:col-start-1 lg:block">
            <RestaurantDetailCategoryNav
              variant="sidebar"
              tabs={menuTabs}
              activeTabId={activeCategory}
              onSelect={onCategorySelect}
              showRecommended={showRecommendedSection}
              orderingDisabled={orderingDisabled}
            />
          </div>

          <div className="min-w-0 lg:col-start-2">
            {currentMode === "dine-in" ? (
              <section className="mb-5 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
                <h2 className="text-base font-bold text-gray-900">Quick actions</h2>
                <p className="mt-1 text-sm text-gray-500">Reserve your table for dine-in.</p>
                <Button
                  className="mt-4 h-11 w-full max-w-sm gap-2 rounded-full bg-[#FF5722] font-semibold text-white hover:bg-[#E64A19] disabled:opacity-60"
                  disabled={bookingDisabled}
                  onClick={onBookTable}
                >
                  <CalendarDays className="h-4 w-4 shrink-0" />
                  {bookingDisabled ? bookingDisabledLabel : "Book Table"}
                </Button>
              </section>
            ) : null}

            <div
              ref={menuTopRef}
              className={cn("mb-4 scroll-mt-36", orderingDisabled && "opacity-90")}
            >
              <h2 className="text-xl font-bold tracking-tight text-[#1F1A17] sm:text-2xl">Menu</h2>
              <p className="mt-1 text-sm text-[#8A817A]">
                {currentMode === "dine-in"
                  ? "Browse only — book a table or order with staff for dine-in"
                  : "Pick a diet filter, then browse by category"}
              </p>
            </div>

            <RestaurantDetailCategoryNav
              variant="bar"
              tabs={menuTabs}
              activeTabId={activeCategory}
              onSelect={onCategorySelect}
              showRecommended={showRecommendedSection}
              orderingDisabled={orderingDisabled}
            />

            {!menuLoading && flatMenuCount > 0 ? (
              <div className="mb-5">
                <DietFilterPills
                  value={foodFilter}
                  onChange={onFoodFilterChange}
                  orderingDisabled={orderingDisabled}
                />
              </div>
            ) : null}

            {menuLoading ? (
              <RestaurantMenuListSkeleton />
            ) : groupedMenu.length === 0 ? (
              <RestaurantMenuEmptyState
                flatMenuCount={flatMenuCount}
                foodFilter={foodFilter}
                onResetFilter={() => onFoodFilterChange("all")}
              />
            ) : (
              <div className={cn("space-y-8", orderingDisabled && "opacity-95")}>
                {showRecommendedSection ? (
                  <RestaurantDetailMenuSection
                    title="Chef's Picks"
                    subtitle="Recommended for you"
                    sectionRef={recommendedSectionRef}
                    className={RD_SCROLL_MT}
                  >
                    {recommendedItems.map((item) => (
                      <div key={`rec-${item.id}`} ref={menuItemRef(item.id)}>
                        <RestaurantDetailMenuItemRow
                          item={item}
                          quantity={browseOnly ? 0 : quantityByItem[item.id] || 0}
                          displayPrice={getDisplayPrice(item)}
                          orderingDisabled={orderingDisabled}
                          browseOnly={browseOnly}
                          highlighted={highlightedItemId === item.id}
                          onAdd={() => (browseOnly ? onOpenItemDetail(item) : onAddItem(item))}
                          onDecrease={() => onDecreaseItem(item.id)}
                          onOpen={() => onOpenItemDetail(item)}
                        />
                      </div>
                    ))}
                  </RestaurantDetailMenuSection>
                ) : null}

                {groupedMenu.map((group) =>
                  browseOnly ? (
                    <RestaurantMenuCategorySection
                      key={group.id}
                      group={group}
                      sectionRef={categorySectionRef(group.id)}
                      quantityByItem={{}}
                      browseOnly
                      getDisplayPrice={getDisplayPrice}
                      onAddItem={() => undefined}
                      onDecreaseItem={() => undefined}
                      onOpenDetail={onOpenItemDetail}
                    />
                  ) : (
                    <RestaurantDetailMenuSection
                      key={group.id}
                      title={group.name}
                      subtitle={`${group.items.length} item${group.items.length === 1 ? "" : "s"}`}
                      sectionRef={categorySectionRef(group.id)}
                      className={RD_SCROLL_MT}
                    >
                      {group.items.map((item) => (
                        <div key={item.id} ref={menuItemRef(item.id)}>
                          <RestaurantDetailMenuItemRow
                            item={item}
                            quantity={quantityByItem[item.id] || 0}
                            displayPrice={getDisplayPrice(item)}
                            orderingDisabled={orderingDisabled}
                            highlighted={highlightedItemId === item.id}
                            onAdd={() => onAddItem(item)}
                            onDecrease={() => onDecreaseItem(item.id)}
                            onOpen={() => onOpenItemDetail(item)}
                          />
                        </div>
                      ))}
                    </RestaurantDetailMenuSection>
                  ),
                )}
              </div>
            )}

            <div className="mt-8 space-y-4 pb-28 lg:pb-8">
              <RestaurantDetailDeliveryHelp
                mode={currentMode}
                selectedBranch={selectedBranch}
                deliveryTimeLabel={deliveryTimeLabel}
                location={location}
                locationStatus={locationStatus}
                onOpenLocationPicker={onOpenLocationPicker}
                className="lg:hidden"
              />
            </div>
          </div>

          <div className="hidden lg:col-start-3 lg:sticky lg:top-24 lg:block lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:overflow-y-auto">
            {orderPanel}
          </div>
        </div>
      </div>
    </motion.div>
  );
}
