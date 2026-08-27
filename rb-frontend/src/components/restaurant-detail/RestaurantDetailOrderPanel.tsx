import { CalendarDays, Clock, Headphones, MapPin } from "lucide-react";

import { CartItemThumbnail } from "@/components/cart/CartItemThumbnail";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { getHeaderLocationDisplay } from "@/lib/headerLocationDisplay";
import { formatMoneyAmount } from "@/lib/formatMoney";
import { cn } from "@/lib/utils";
import { MAX_ITEM_QUANTITY } from "@/lib/constants";
import type { CartItemAPI } from "@/types/customer";
import type { PublicBranch } from "@/types/customer";
import type { LocationData } from "@/lib/locationTypes";
import type { LocationStatus } from "@/lib/headerLocationDisplay";

import { RD_CARD } from "./restaurantDetailTheme";

type CartEmptyState = {
  status: string;
  message: string;
};

type OrderTotals = {
  subtotal: number;
  deliveryFee: number;
  packagingFee: number;
  total: number;
  freeDelivery: boolean;
};

type RestaurantDetailOrderPanelProps = {
  mode: "delivery" | "dine-in" | "takeaway" | "drive-through";
  orderingDisabled: boolean;
  orderingDisabledMessage: string | null;
  selectedBranch: PublicBranch | null;
  cartItems: CartItemAPI[];
  itemCount: number;
  cartEmptyState: CartEmptyState;
  orderTotals: OrderTotals | null;
  showFeeBreakdown: boolean;
  etaLabel: string | null;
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
  getMenuItemImageForLine?: (menuItemId: number) => string | undefined;
  className?: string;
};

export function RestaurantDetailOrderPanel({
  mode,
  orderingDisabled,
  orderingDisabledMessage,
  selectedBranch,
  cartItems,
  itemCount,
  cartEmptyState,
  orderTotals,
  showFeeBreakdown,
  etaLabel,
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
  className,
}: RestaurantDetailOrderPanelProps) {
  const locationDisplay = getHeaderLocationDisplay(location, locationStatus);
  const deliveryAddress =
    location != null
      ? [location.area, location.city].filter(Boolean).join(", ")
      : null;

  const helpPhone = selectedBranch?.phone?.trim();

  return (
    <aside className={cn("space-y-3", className)}>
      {mode === "dine-in" ? (
        <div className={cn(RD_CARD, "p-4")}>
          <h4 className="font-heading text-base font-bold text-gray-900">Dine-in</h4>
          <p className="mt-1 text-sm text-gray-500">Book a table in advance.</p>
          <Button
            className="mt-4 h-11 w-full gap-2 rounded-full bg-[#FF5722] font-semibold text-white hover:bg-[#E64A19] disabled:opacity-60"
            disabled={bookingDisabled}
            onClick={onBookTable}
          >
            <CalendarDays className="h-4 w-4 shrink-0" />
            {bookingDisabled ? bookingDisabledLabel : "Book Table"}
          </Button>
        </div>
      ) : (
        <div className={cn(RD_CARD, "overflow-hidden")}>
          <div className="border-b border-gray-100 px-4 py-3">
            <h4 className="text-base font-bold text-gray-900">Your Order</h4>
            <p className="text-xs text-gray-500">
              {itemCount > 0
                ? `${itemCount} item${itemCount === 1 ? "" : "s"}`
                : "Your cart is empty"}
              {selectedBranch ? ` · ${selectedBranch.name}` : ""}
            </p>
          </div>

          <div className="p-4">
            {orderingDisabled ? (
              <p className="text-sm text-gray-500">{orderingDisabledMessage}</p>
            ) : null}

            {cartItems.length === 0 ? (
              cartEmptyState.status === "loading" ? (
                <p className="text-sm text-gray-400" aria-live="polite">
                  Loading menu…
                </p>
              ) : (
                <p className="text-sm text-gray-500">{cartEmptyState.message}</p>
              )
            ) : (
              <>
                <ul className="max-h-64 space-y-3 overflow-y-auto">
                  {cartItems.map((ci) => (
                    <li key={ci.id} className="space-y-2 text-sm">
                      <div className="flex items-start gap-2.5">
                        <button
                          type="button"
                          disabled={orderingDisabled}
                          onClick={() => onCustomizeLine(ci)}
                          className="flex min-w-0 flex-1 items-start gap-2.5 text-left disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          <CartItemThumbnail
                            image={ci.menu_item_image || getMenuItemImageForLine?.(ci.menu_item)}
                            name={ci.menu_item_name}
                            size="sm"
                            className="rounded-lg"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-semibold text-gray-900">{ci.menu_item_name}</p>
                            {ci.variant_name ? (
                              <p className="truncate text-[11px] text-gray-500">{ci.variant_name}</p>
                            ) : null}
                            {ci.addon_labels?.length ? (
                              <p className="truncate text-[11px] text-gray-500">
                                {ci.addon_labels.join(", ")}
                              </p>
                            ) : null}
                            <p className="mt-0.5 font-bold text-gray-900">
                              ₹{formatMoneyAmount(ci.item_total)}
                            </p>
                          </div>
                        </button>

                        <div
                          className={cn(
                            "flex shrink-0 items-center gap-0.5 rounded-full border px-1",
                            orderingDisabled
                              ? "border-gray-300 bg-gray-100"
                              : "border-[#FF5722] bg-white",
                          )}
                        >
                          <button
                            type="button"
                            disabled={orderingDisabled}
                            className="inline-flex h-8 w-7 items-center justify-center disabled:opacity-50"
                            aria-label="Decrease quantity"
                            onClick={() => void onUpdateQuantity(ci.id, ci.quantity - 1)}
                          >
                            <span className="font-bold text-[#FF5722]">−</span>
                          </button>
                          <span className="min-w-[1rem] text-center text-sm font-bold text-[#FF5722]">
                            {ci.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={orderingDisabled || ci.quantity >= MAX_ITEM_QUANTITY}
                            className="inline-flex h-8 w-7 items-center justify-center disabled:opacity-50"
                            aria-label="Increase quantity"
                            onClick={() => void onUpdateQuantity(ci.id, ci.quantity + 1)}
                          >
                            <span className="font-bold text-[#FF5722]">+</span>
                          </button>
                        </div>
                      </div>
                      <Textarea
                        rows={2}
                        className="min-h-[2.25rem] resize-none text-xs"
                        placeholder="Special instructions (e.g. less spicy)"
                        defaultValue={ci.special_instructions || ""}
                        key={`${ci.id}-${ci.special_instructions || ""}`}
                        onBlur={(event) => {
                          const next = event.target.value.trim();
                          const prev = (ci.special_instructions || "").trim();
                          if (next === prev) return;
                          void onUpdateInstructions(ci.id, next);
                        }}
                      />
                    </li>
                  ))}
                </ul>

                {showFeeBreakdown && orderTotals ? (
                  <div className="mt-4 space-y-2 border-t border-gray-100 pt-4 text-sm">
                    <div className="flex justify-between text-gray-600">
                      <span>Item Total</span>
                      <span className="font-medium text-gray-900">
                        ₹{formatMoneyAmount(orderTotals.subtotal)}
                      </span>
                    </div>
                    {mode === "delivery" ? (
                      <div className="flex justify-between text-gray-600">
                        <span>Delivery Fee</span>
                        <span className="font-medium text-gray-900">
                          {orderTotals.freeDelivery || orderTotals.deliveryFee === 0
                            ? "FREE"
                            : `₹${formatMoneyAmount(orderTotals.deliveryFee)}`}
                        </span>
                      </div>
                    ) : null}
                    {orderTotals.packagingFee > 0 ? (
                      <div className="flex justify-between text-gray-600">
                        <span>Packaging</span>
                        <span className="font-medium text-gray-900">
                          ₹{formatMoneyAmount(orderTotals.packagingFee)}
                        </span>
                      </div>
                    ) : null}
                    <div className="flex justify-between border-t border-gray-100 pt-2.5 text-base font-bold">
                      <span className="text-gray-900">To Pay</span>
                      <span className="text-[#FF5722]">₹{formatMoneyAmount(orderTotals.total)}</span>
                    </div>
                  </div>
                ) : cartItems.length > 0 ? (
                  <div className="mt-4 flex justify-between border-t border-gray-100 pt-3 text-sm font-semibold">
                    <span>{itemCount} items</span>
                    <span className="text-base font-bold text-[#FF5722]">
                      ₹{formatMoneyAmount(orderTotals?.subtotal ?? 0)}
                    </span>
                  </div>
                ) : null}

                <Button
                  className={cn(
                    "mt-4 h-12 w-full rounded-full text-base font-bold text-white shadow-[0_8px_22px_rgba(255,87,34,0.32)]",
                    orderingDisabled
                      ? "bg-gray-500"
                      : "bg-[#FF5722] hover:bg-[#E64A19]",
                  )}
                  onClick={onProceed}
                  disabled={orderingDisabled}
                >
                  {mode === "drive-through" ? "Continue" : "Proceed to Checkout"}
                </Button>
              </>
            )}
          </div>
        </div>
      )}

      {mode === "delivery" ? (
        <div className={cn(RD_CARD, "p-4")}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                Delivering to
              </p>
              {deliveryAddress ? (
                <p className="mt-1 text-sm font-medium leading-snug text-gray-900">{deliveryAddress}</p>
              ) : (
                <p className="mt-1 text-sm text-gray-500">{locationDisplay.primaryLabel}</p>
              )}
            </div>
            <button
              type="button"
              onClick={onOpenLocationPicker}
              className="shrink-0 text-xs font-bold text-[#22C55E] hover:text-[#16A34A]"
            >
              Change
            </button>
          </div>
          {etaLabel ? (
            <div className="mt-3 flex items-center gap-2 border-t border-gray-100 pt-3 text-sm text-gray-600">
              <Clock className="h-4 w-4 shrink-0 text-[#FF5722]" />
              <span>
                ETA <span className="font-semibold text-gray-900">{etaLabel}</span>
              </span>
            </div>
          ) : null}
        </div>
      ) : selectedBranch ? (
        <div className={cn(RD_CARD, "p-4")}>
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Pickup from</p>
          <p className="mt-1 flex items-start gap-2 text-sm font-medium text-gray-900">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#FF5722]" />
            <span>
              {selectedBranch.address_line1 || selectedBranch.address}
              {selectedBranch.city ? `, ${selectedBranch.city}` : ""}
            </span>
          </p>
        </div>
      ) : null}

      {helpPhone ? (
        <div className={cn(RD_CARD, "flex items-center gap-3 p-4")}>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E8F8EF] text-[#22C55E]">
            <Headphones className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-gray-900">Need help?</p>
            <a href={`tel:${helpPhone.replace(/\s/g, "")}`} className="text-sm text-[#22C55E] hover:underline">
              Call us at {helpPhone}
            </a>
          </div>
        </div>
      ) : null}
    </aside>
  );
}
