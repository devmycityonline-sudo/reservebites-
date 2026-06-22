import { useMemo, useState } from "react";
import { CalendarDays, Download, Plus } from "lucide-react";
import { format } from "date-fns";

import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import { ownerReservations } from "@/data/panelMockData";
import { Button } from "@/components/ui/button";
import StatusPill from "@/components/panel/StatusPill";

const OwnerReservations = () => {
  const [view, setView] = useState<"calendar" | "list">("calendar");
  const [data, setData] = useState(ownerReservations);

  const groupedByDate = useMemo(() => {
    return data.reduce<Record<string, typeof data>>((acc, row) => {
      acc[row.date] = acc[row.date] ? [...acc[row.date], row] : [row];
      return acc;
    }, {});
  }, [data]);

  const updateStatus = (id: string, status: string) => setData((prev) => prev.map((row) => (row.id === id ? { ...row, status } : row)));

  const exportCsv = () => {
    const header = "id,guest,phone,date,time,guests,offer,status\n";
    const rows = data.map((row) => `${row.id},${row.guest},${row.phone},${row.date},${row.time},${row.guests},${row.offer},${row.status}`).join("\n");
    const blob = new Blob([header + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "reservations.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <OwnerPanelLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">Reservations</h1>
          <div className="flex gap-2">
            <Button variant="outline" className="rounded-xl" onClick={exportCsv}><Download className="mr-1 h-4 w-4" /> Export CSV</Button>
            <Button className="rounded-xl bg-orange-500 text-white hover:bg-orange-600"><Plus className="mr-1 h-4 w-4" /> Add Walk-in</Button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setView("calendar")} className={"rounded-xl px-3 py-1.5 text-sm font-semibold " + (view === "calendar" ? "bg-orange-500 text-white" : "bg-white text-gray-600 shadow-sm")}>Calendar View</button>
          <button type="button" onClick={() => setView("list")} className={"rounded-xl px-3 py-1.5 text-sm font-semibold " + (view === "list" ? "bg-orange-500 text-white" : "bg-white text-gray-600 shadow-sm")}>List View</button>
        </div>

        {view === "calendar" ? (
          <div className="grid gap-4 md:grid-cols-2">
            {Object.entries(groupedByDate).map(([date, rows]) => (
              <div key={date} className="rounded-2xl bg-white p-4 shadow-sm">
                <p className="mb-3 inline-flex items-center gap-2 text-sm font-bold"><CalendarDays className="h-4 w-4 text-orange-500" /> {format(new Date(date), "PPP")}</p>
                <div className="space-y-2">
                  {rows.map((booking) => (
                    <div key={booking.id} className="rounded-xl border border-gray-100 bg-gray-50 p-3 text-sm">
                      <div className="flex items-center justify-between">
                        <p className="font-semibold">{booking.guest} • {booking.guests} guests</p>
                        <StatusPill label={booking.status} tone={booking.status === "confirmed" || booking.status === "seated" ? "green" : booking.status === "cancelled" ? "red" : "amber"} />
                      </div>
                      <p className="text-xs text-gray-600">{booking.time} • {booking.offer}</p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl bg-white p-4 shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-gray-500">
                    <th className="px-3 py-2">Guest</th><th className="px-3 py-2">Phone</th><th className="px-3 py-2">Date</th><th className="px-3 py-2">Time</th><th className="px-3 py-2">Guests</th><th className="px-3 py-2">Offer</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((row, idx) => (
                    <tr key={row.id} className={"border-b " + (idx % 2 === 0 ? "bg-gray-50" : "bg-white") + " hover:bg-orange-50/40"}>
                      <td className="px-3 py-2">{row.guest}</td>
                      <td className="px-3 py-2">{row.phone}</td>
                      <td className="px-3 py-2">{row.date}</td>
                      <td className="px-3 py-2">{row.time}</td>
                      <td className="px-3 py-2">{row.guests}</td>
                      <td className="px-3 py-2">{row.offer}</td>
                      <td className="px-3 py-2"><StatusPill label={row.status} tone={row.status === "confirmed" || row.status === "seated" ? "green" : row.status === "cancelled" ? "red" : "amber"} /></td>
                      <td className="px-3 py-2">
                        <div className="flex gap-1">
                          <Button size="sm" variant="outline" className="h-7 rounded-lg" onClick={() => updateStatus(row.id, "confirmed")}>Confirm</Button>
                          <Button size="sm" variant="outline" className="h-7 rounded-lg" onClick={() => updateStatus(row.id, "seated")}>Seat</Button>
                          <Button size="sm" variant="outline" className="h-7 rounded-lg" onClick={() => updateStatus(row.id, "no-show")}>No-show</Button>
                          <Button size="sm" variant="outline" className="h-7 rounded-lg" onClick={() => updateStatus(row.id, "cancelled")}>Cancel</Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </OwnerPanelLayout>
  );
};

export default OwnerReservations;
