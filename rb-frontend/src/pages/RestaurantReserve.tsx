import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, CalendarDays, Clock3, TicketPercent, Users } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  addDays,
  format,
  isBefore,
  isSameDay,
  isToday,
  parse,
  startOfDay,
} from "date-fns";
import { toast } from "sonner";

import AppLayout from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { restaurants } from "@/data/mockData";
import { useAuth } from "@/components/auth/AuthContext";
import ProceedToPayLoginSheet from "@/components/flows/ProceedToPayLoginSheet";

const offerOptions = [
  { id: "flat20", label: "Flat 20% off", percent: 20, coverCharge: 99 },
  { id: "flat15", label: "Flat 15% off", percent: 15, coverCharge: 79 },
  { id: "flat10", label: "Flat 10% off", percent: 10, coverCharge: 59 },
];

const slotGroups: Array<{ title: string; slots: Array<{ time: string; discount: number }> }> = [
  {
    title: "Breakfast",
    slots: [
      { time: "08:30 AM", discount: 10 },
      { time: "09:00 AM", discount: 12 },
      { time: "09:30 AM", discount: 15 },
    ],
  },
  {
    title: "Lunch",
    slots: [
      { time: "12:00 PM", discount: 15 },
      { time: "12:30 PM", discount: 18 },
      { time: "01:00 PM", discount: 20 },
      { time: "01:30 PM", discount: 20 },
    ],
  },
  {
    title: "Dinner",
    slots: [
      { time: "07:00 PM", discount: 12 },
      { time: "07:30 PM", discount: 15 },
      { time: "08:00 PM", discount: 18 },
      { time: "08:30 PM", discount: 20 },
    ],
  },
];

const RestaurantReserve = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const { isAuthenticated } = useAuth();
  const [selectedGuests, setSelectedGuests] = useState(2);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [selectedTime, setSelectedTime] = useState("12:30 PM");
  const [selectedOfferId, setSelectedOfferId] = useState(offerOptions[0].id);
  const [loginSheetOpen, setLoginSheetOpen] = useState(false);
  const restaurant = restaurants.find((entry) => entry.id === id) ?? restaurants[0];

  const dateChipOptions = useMemo(
    () => Array.from({ length: 31 }, (_, index) => addDays(new Date(), index)),
    [],
  );

  const visibleSlotGroups = useMemo(() => {
    return slotGroups
      .map((group) => ({
        ...group,
        slots: group.slots.filter((slot) => {
          if (!isToday(selectedDate)) return true;
          const slotDateTime = parse(slot.time, "hh:mm a", selectedDate);
          return slotDateTime.getTime() > Date.now();
        }),
      }))
      .filter((group) => group.slots.length > 0);
  }, [selectedDate]);

  useEffect(() => {
    const isStillAvailable = visibleSlotGroups.some((group) =>
      group.slots.some((slot) => slot.time === selectedTime),
    );
    if (!isStillAvailable) {
      const fallback = visibleSlotGroups[0]?.slots[0]?.time;
      if (fallback) setSelectedTime(fallback);
    }
  }, [selectedDate, selectedTime, visibleSlotGroups]);

  const selectedOffer = offerOptions.find((offer) => offer.id === selectedOfferId) ?? offerOptions[0];

  const coverCharges = selectedGuests * selectedOffer.coverCharge;
  const platformFee = 19;
  const total = coverCharges + platformFee;

  const finalizePayment = () => {
    toast.success("Reservation payment successful");
    navigate("/reservations");
  };

  const handleProceedToPay = () => {
    if (!isAuthenticated) {
      setLoginSheetOpen(true);
      return;
    }
    finalizePayment();
  };

  return (
    <AppLayout>
      <div className="min-h-screen bg-[#f7f7f6] pb-36">
        <div className="sticky top-16 z-30 border-b bg-white/95 backdrop-blur">
          <div className="container max-w-4xl py-3">
            <div className="flex items-center gap-3">
              <Link to={`/restaurant/${restaurant.id}?mode=dine-in`}>
                <Button variant="ghost" size="icon">
                  <ArrowLeft className="h-5 w-5" />
                </Button>
              </Link>
              <div>
                <h1 className="text-lg font-bold text-gray-900">Book a table at {restaurant.name}</h1>
                <p className="text-xs text-gray-500">Dine-in booking details</p>
              </div>
            </div>
          </div>
        </div>

        <div className="container mt-5 max-w-4xl space-y-5">
        <section className="rounded-2xl border bg-white p-4 shadow-sm">
  <p className="mb-3 flex items-center gap-2 text-sm font-bold text-gray-900">
    <Users className="h-4 w-4 text-[#f05a28]" /> Guests
  </p>
  <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
    {Array.from({ length: 30 }).map((_, i) => {
      const count = i + 1;
      return (
        <button
          key={count}
          type="button"
          onClick={() => setSelectedGuests(count)}
          className={cn(
            "flex h-10 min-w-[40px] items-center justify-center rounded-xl border text-sm font-semibold transition-all",
            selectedGuests === count
              ? "border-[#f05a28] bg-[#f05a28] text-white"
              : "border-gray-200 bg-white text-gray-700 hover:border-[#f05a28]"
          )}
        >
          {count}
        </button>
      );
    })}
  </div>
</section>
          <section className="rounded-2xl border bg-white p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <p className="flex items-center gap-2 text-sm font-bold text-gray-900">
                <CalendarDays className="h-4 w-4 text-[#f05a28]" /> Select date
              </p>
              <p className="text-xs font-semibold text-[#f05a28]">Today to +30 days</p>
            </div>

            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
              {dateChipOptions.map((day, index) => {
                const isPast = isBefore(day, startOfDay(new Date()));
                const isSelected = isSameDay(day, selectedDate);
                return (
                  <button
                    key={day.toISOString()}
                    type="button"
                    disabled={isPast}
                    onClick={() => setSelectedDate(day)}
                    className={cn(
                      "flex min-w-[68px] flex-col items-center rounded-xl border px-2 py-2 transition",
                      isPast && "cursor-not-allowed text-gray-300",
                      isSelected ? "border-[#f05a28] bg-[#f05a28] text-white" : "border-gray-200 bg-white text-gray-700 hover:border-[#f05a28]",
                    )}
                  >
                    <p className={cn("text-[10px] font-semibold", isSelected ? "text-white/85" : "text-gray-400")}>
                      {index === 0 ? "Today" : format(day, "EEE")}
                    </p>
                    <p className="text-base font-bold leading-5">{format(day, "d")}</p>
                    <p className={cn("text-[10px]", isSelected ? "text-white/85" : "text-gray-500")}>{format(day, "MMM")}</p>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-2xl border bg-white p-4 shadow-sm">
            <p className="mb-3 flex items-center gap-2 text-sm font-bold text-gray-900">
              <Clock3 className="h-4 w-4 text-[#f05a28]" /> Select time
            </p>
            <div className="space-y-3">
              {visibleSlotGroups.map((group, index) => (
                <details key={group.title} open={index === 1} className="rounded-xl border border-gray-200 bg-[#fcfcfc]">
                  <summary className="cursor-pointer list-none px-4 py-3 text-sm font-semibold text-gray-900">{group.title}</summary>
                  <div className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-3">
                    {group.slots.map((slot) => (
                      <button
                        key={slot.time}
                        type="button"
                        onClick={() => setSelectedTime(slot.time)}
                        className={cn(
                          "rounded-lg border px-2 py-2 text-left",
                          selectedTime === slot.time
                            ? "border-[#f05a28] bg-[#fff2ec]"
                            : "border-gray-200 bg-white",
                        )}
                      >
                        <p className="text-xs font-semibold text-gray-800">{slot.time}</p>
                        <p className="mt-1 text-[11px] font-bold text-[#f05a28]">{slot.discount}% off</p>
                      </button>
                    ))}
                  </div>
                </details>
              ))}
              {visibleSlotGroups.length === 0 && (
                <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50 p-4 text-sm text-gray-600">
                  No slots left for today. Please pick another date.
                </div>
              )}
            </div>
          </section>

          <section className="rounded-2xl border bg-white p-4 shadow-sm">
            <p className="mb-3 flex items-center gap-2 text-sm font-bold text-gray-900">
              <TicketPercent className="h-4 w-4 text-[#f05a28]" /> Select offer
            </p>
            <div className="space-y-2">
              {offerOptions.map((offer) => (
                <label key={offer.id} className="flex cursor-pointer items-center justify-between rounded-xl border px-3 py-3">
                  <div>
                    <p className="text-sm font-semibold text-gray-900">{offer.label}</p>
                    <p className="text-xs text-gray-500">Cover charge: INR {offer.coverCharge}/guest</p>
                  </div>
                  <input
                    type="radio"
                    checked={selectedOfferId === offer.id}
                    onChange={() => setSelectedOfferId(offer.id)}
                    name="dine-offer"
                    className="h-4 w-4 accent-[#f05a28]"
                  />
                </label>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border bg-white p-4 shadow-sm">
            <p className="mb-3 text-sm font-bold text-gray-900">Bill summary</p>
            <div className="space-y-2 text-sm">
              <div className="flex items-center justify-between text-gray-600">
                <span>Reservation cover ({selectedGuests} guests)</span>
                <span>INR {coverCharges}</span>
              </div>
              <div className="flex items-center justify-between text-gray-600">
                <span>Offer selected</span>
                <span>{selectedOffer.label}</span>
              </div>
              <div className="flex items-center justify-between text-gray-600">
                <span>Platform fee</span>
                <span>INR {platformFee}</span>
              </div>
              <p className="text-xs text-green-600">Food bill discount applies at restaurant checkout</p>
              <div className="mt-2 flex items-center justify-between border-t pt-2 text-base font-bold text-gray-900">
                <span>Total</span>
                <span>INR {total}</span>
              </div>
            </div>
          </section>
        </div>

        <div className="fixed bottom-0 left-0 right-0 z-40 border-t bg-white/95 px-4 py-3 backdrop-blur">
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-4">
            <div>
              <p className="text-xs text-gray-500">{selectedTime} | {format(selectedDate, "EEE, d MMM")}</p>
              <p className="text-lg font-bold text-gray-900">INR {total}</p>
            </div>
            <Button className="h-11 min-w-[180px] bg-[#f05a28] text-white hover:bg-[#d94f21]" onClick={handleProceedToPay}>
              Proceed to Pay
            </Button>
          </div>
        </div>
        <ProceedToPayLoginSheet open={loginSheetOpen} onOpenChange={setLoginSheetOpen} onAuthenticated={finalizePayment} />
      </div>
    </AppLayout>
  );
};

export default RestaurantReserve;
