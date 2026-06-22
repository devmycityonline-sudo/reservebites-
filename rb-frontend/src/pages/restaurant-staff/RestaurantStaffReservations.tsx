import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarDays, CheckCheck, CircleX, Clock3, MapPin, Sparkles } from "lucide-react";

import { AppPageTransition, defaultStaffPermissions, RestaurantPanelLayout } from "@/components/panel/AppPanelLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type ReservationStatus = "pending" | "confirmed" | "checked-in" | "cancelled";

type Reservation = {
  id: string;
  guest: string;
  party: number;
  time: string;
  area: string;
  status: ReservationStatus;
  tags: string[];
  specialRequest: string;
};

const reservationSeed: Reservation[] = [
  {
    id: "R-11",
    guest: "Anaya Kapoor",
    party: 4,
    time: "7:30 PM",
    area: "Patio",
    status: "pending",
    tags: ["Birthday", "VIP"],
    specialRequest: "Window table with cake staging",
  },
  {
    id: "R-12",
    guest: "Dev Sharma",
    party: 2,
    time: "8:00 PM",
    area: "Main Hall",
    status: "confirmed",
    tags: ["Returning Guest"],
    specialRequest: "Quiet corner seating",
  },
  {
    id: "R-13",
    guest: "Sara Khan",
    party: 6,
    time: "8:30 PM",
    area: "Private Room",
    status: "pending",
    tags: ["Corporate"],
    specialRequest: "Projector setup requested",
  },
];

const statusTone: Record<ReservationStatus, string> = {
  pending: "bg-orange-50 text-orange-700 border-orange-100",
  confirmed: "bg-emerald-50 text-emerald-700 border-emerald-100",
  "checked-in": "bg-violet-50 text-violet-700 border-violet-100",
  cancelled: "bg-red-50 text-red-700 border-red-100",
};

const timeline = ["6:30 PM", "7:00 PM", "7:30 PM", "8:00 PM", "8:30 PM", "9:00 PM"];

const RestaurantStaffReservations = () => {
  const [items, setItems] = useState(reservationSeed);

  const updateStatus = (id: string, status: ReservationStatus) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, status } : item)));
  };

  const upcoming = useMemo(() => items.filter((item) => item.status !== "cancelled"), [items]);

  return (
    <RestaurantPanelLayout role="restaurant_staff" permissions={defaultStaffPermissions} profileName="Staff" pageTitle="Reservations">
      <AppPageTransition>
        <div className="space-y-6">
          <section className="rounded-3xl border border-orange-100/70 bg-white p-5 shadow-xl shadow-slate-200/45">
            <p className="inline-flex items-center gap-2 rounded-full border border-orange-100 bg-orange-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-orange-600">
              <Sparkles className="h-3.5 w-3.5" /> Reservation Ops
            </p>
            <h1 className="mt-3 text-2xl font-semibold text-slate-900">Reservations</h1>
            <p className="mt-1 text-sm text-slate-500">Timeline visibility, occupancy preview, special request highlights, and check-in workflow.</p>
          </section>

          <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
            <section className="space-y-4">
              <div className="rounded-3xl border border-slate-100 bg-white p-4 shadow-lg shadow-slate-200/45">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">Timeline View</p>
                <div className="mt-3 grid grid-cols-6 gap-2">
                  {timeline.map((slot) => (
                    <div key={slot} className="rounded-2xl border border-slate-100 bg-slate-50 px-2 py-2 text-center text-xs text-slate-600">
                      {slot}
                    </div>
                  ))}
                </div>
              </div>

              <AnimatePresence mode="popLayout">
                {items.map((reservation, index) => (
                  <motion.article
                    key={reservation.id}
                    layout
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.25, delay: index * 0.03 }}
                    className="rounded-3xl border border-slate-100 bg-white p-4 shadow-lg shadow-slate-200/45"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{reservation.guest}</p>
                        <p className="mt-1 text-xs text-slate-500">{reservation.party} guests • {reservation.time}</p>
                      </div>
                      <Badge className={cn("rounded-full border px-2 py-0.5 text-[11px] capitalize", statusTone[reservation.status])}>{reservation.status}</Badge>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-50 px-3 py-1 text-xs text-slate-600">
                        <MapPin className="h-3.5 w-3.5 text-orange-500" /> {reservation.area}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-50 px-3 py-1 text-xs text-slate-600">
                        <CalendarDays className="h-3.5 w-3.5 text-orange-500" /> {reservation.id}
                      </span>
                      {reservation.tags.map((tag) => (
                        <span key={tag} className="rounded-full bg-orange-50 px-3 py-1 text-xs text-orange-700">
                          {tag}
                        </span>
                      ))}
                    </div>

                    <div className="mt-3 rounded-2xl border border-orange-100 bg-orange-50/60 p-3 text-xs text-orange-800">
                      <p className="font-semibold">Special request</p>
                      <p className="mt-1">{reservation.specialRequest}</p>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button className="rounded-xl bg-orange-500 text-white hover:bg-orange-600" onClick={() => updateStatus(reservation.id, "confirmed")}>
                        <CheckCheck className="mr-1.5 h-4 w-4" /> Confirm
                      </Button>
                      <Button variant="outline" className="rounded-xl border-slate-200 hover:bg-orange-50" onClick={() => updateStatus(reservation.id, "checked-in")}>
                        <Clock3 className="mr-1.5 h-4 w-4" /> Check-in
                      </Button>
                      <Button variant="outline" className="rounded-xl border-red-200 text-red-600 hover:bg-red-50" onClick={() => updateStatus(reservation.id, "cancelled")}>
                        <CircleX className="mr-1.5 h-4 w-4" /> Cancel
                      </Button>
                    </div>
                  </motion.article>
                ))}
              </AnimatePresence>
            </section>

            <aside className="space-y-3 rounded-3xl border border-slate-100 bg-white p-4 shadow-lg shadow-slate-200/45">
              <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-slate-500">Upcoming Rail</h2>
              {upcoming.map((reservation) => (
                <div key={`rail-${reservation.id}`} className="rounded-2xl border border-slate-100 bg-slate-50 p-3">
                  <p className="text-sm font-semibold text-slate-800">{reservation.time}</p>
                  <p className="text-xs text-slate-500">{reservation.guest} • {reservation.party} guests</p>
                  <Badge className={cn("mt-2 rounded-full border px-2 py-0.5 text-[11px] capitalize", statusTone[reservation.status])}>{reservation.status}</Badge>
                </div>
              ))}
            </aside>
          </div>
        </div>
      </AppPageTransition>
    </RestaurantPanelLayout>
  );
};

export default RestaurantStaffReservations;
