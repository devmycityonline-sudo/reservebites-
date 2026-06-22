import { useState } from "react";
import { motion } from "framer-motion";
import { Sparkles, Users } from "lucide-react";

import { AppPageTransition, defaultStaffPermissions, RestaurantPanelLayout } from "@/components/panel/AppPanelLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type TableState = "free" | "occupied" | "reserved" | "cleaning" | "vip";

type FloorTable = {
  id: string;
  seats: number;
  guests: number;
  waiter: string;
  state: TableState;
  x: number;
  y: number;
};

const statusCycle: TableState[] = ["free", "reserved", "occupied", "cleaning", "vip"];

const initialFloor: FloorTable[] = [
  { id: "T-01", seats: 4, guests: 0, waiter: "Riya", state: "free", x: 12, y: 16 },
  { id: "T-02", seats: 2, guests: 2, waiter: "Arjun", state: "occupied", x: 40, y: 20 },
  { id: "T-03", seats: 6, guests: 0, waiter: "Nidhi", state: "reserved", x: 70, y: 18 },
  { id: "T-04", seats: 4, guests: 0, waiter: "Riya", state: "cleaning", x: 18, y: 55 },
  { id: "T-05", seats: 8, guests: 7, waiter: "Vikram", state: "vip", x: 52, y: 54 },
  { id: "T-06", seats: 2, guests: 0, waiter: "Aman", state: "free", x: 80, y: 58 },
];

const stateTone: Record<TableState, string> = {
  free: "bg-emerald-50 border-emerald-200 text-emerald-700",
  occupied: "bg-red-50 border-red-200 text-red-700",
  reserved: "bg-orange-50 border-orange-200 text-orange-700",
  cleaning: "bg-amber-50 border-amber-200 text-amber-700",
  vip: "bg-violet-50 border-violet-200 text-violet-700",
};

const RestaurantStaffTables = () => {
  const [floor, setFloor] = useState(initialFloor);

  const rotateStatus = (id: string) => {
    setFloor((prev) =>
      prev.map((table) => {
        if (table.id !== id) return table;
        const nextIndex = (statusCycle.indexOf(table.state) + 1) % statusCycle.length;
        return { ...table, state: statusCycle[nextIndex] };
      }),
    );
  };

  return (
    <RestaurantPanelLayout role="restaurant_staff" permissions={defaultStaffPermissions} profileName="Staff" pageTitle="Table Management">
      <AppPageTransition>
        <div className="space-y-6">
          <section className="rounded-3xl border border-orange-100/70 bg-white p-5 shadow-xl shadow-slate-200/45">
            <p className="inline-flex items-center gap-2 rounded-full border border-orange-100 bg-orange-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-orange-600">
              <Sparkles className="h-3.5 w-3.5" /> Live Floor Control
            </p>
            <h1 className="mt-3 text-2xl font-semibold text-slate-900">Table Management</h1>
            <p className="mt-1 text-sm text-slate-500">Interactive floor map with occupancy transitions, waiter assignment, and live service states.</p>
          </section>

          <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
            <div className="relative h-[620px] overflow-hidden rounded-3xl border border-slate-100 bg-[radial-gradient(circle_at_top,rgba(249,115,22,0.14),transparent_45%),#ffffff] p-4 shadow-xl shadow-slate-200/45">
              <div className="pointer-events-none absolute inset-0 opacity-30 [background-image:linear-gradient(rgba(15,23,42,0.08)_1px,transparent_1px),linear-gradient(90deg,rgba(15,23,42,0.08)_1px,transparent_1px)] [background-size:32px_32px]" />

              {floor.map((table, idx) => (
                <motion.div
                  key={table.id}
                  drag
                  dragMomentum={false}
                  dragElastic={0.12}
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.25, delay: idx * 0.03 }}
                  whileHover={{ y: -4, scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className={cn(
                    "absolute w-40 cursor-grab rounded-3xl border bg-white p-3 shadow-lg shadow-slate-200/55 transition-all duration-[250ms] active:cursor-grabbing",
                    table.state === "occupied" && "shadow-red-100/70",
                    table.state === "vip" && "shadow-violet-100/70",
                  )}
                  style={{ left: `${table.x}%`, top: `${table.y}%`, transform: "translate(-50%, -50%)" }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-800">{table.id}</p>
                    <Badge className={cn("rounded-full border px-2 py-0.5 text-[11px] capitalize", stateTone[table.state])}>{table.state}</Badge>
                  </div>

                  <div className="mt-2 text-xs text-slate-500">
                    {table.seats} seats • {table.guests} guests
                  </div>

                  <div className="mt-3 flex items-center justify-between rounded-2xl bg-slate-50 px-2.5 py-2 text-xs text-slate-600">
                    <span>Waiter: {table.waiter}</span>
                    <Users className="h-3.5 w-3.5 text-orange-500" />
                  </div>

                  {table.state === "occupied" || table.state === "vip" ? (
                    <motion.span
                      animate={{ opacity: [0.35, 0.9, 0.35] }}
                      transition={{ repeat: Infinity, duration: 1.4 }}
                      className="absolute -right-1 -top-1 h-3 w-3 rounded-full bg-orange-500"
                    />
                  ) : null}
                </motion.div>
              ))}
            </div>

            <aside className="space-y-3 rounded-3xl border border-slate-100 bg-white p-4 shadow-lg shadow-slate-200/45">
              <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-slate-500">Service Controls</h2>
              {floor.map((table) => (
                <div key={`control-${table.id}`} className="rounded-2xl border border-slate-100 bg-slate-50 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-800">{table.id}</p>
                    <Badge className={cn("rounded-full border px-2 py-0.5 text-[11px] capitalize", stateTone[table.state])}>{table.state}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{table.guests}/{table.seats} seated • {table.waiter}</p>
                  <Button
                    variant="outline"
                    className="mt-2 h-8 w-full rounded-xl border-orange-100 text-xs hover:bg-orange-50"
                    onClick={() => rotateStatus(table.id)}
                  >
                    Cycle Status
                  </Button>
                </div>
              ))}
            </aside>
          </div>
        </div>
      </AppPageTransition>
    </RestaurantPanelLayout>
  );
};

export default RestaurantStaffTables;
