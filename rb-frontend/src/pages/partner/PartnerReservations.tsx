import DashboardLayout from "@/components/layout/DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Check, X, CalendarDays } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { useState } from "react";

const initialBookings = [
  { id: "B101", customer: "Rahul M.", guests: 4, date: "Apr 16, 2026", time: "7:30 PM", status: "pending" },
  { id: "B102", customer: "Priya S.", guests: 2, date: "Apr 16, 2026", time: "8:00 PM", status: "confirmed" },
  { id: "B103", customer: "Amit K.", guests: 6, date: "Apr 17, 2026", time: "1:00 PM", status: "pending" },
  { id: "B104", customer: "Sneha R.", guests: 3, date: "Apr 17, 2026", time: "8:30 PM", status: "confirmed" },
  { id: "B105", customer: "Vikas P.", guests: 8, date: "Apr 18, 2026", time: "7:00 PM", status: "cancelled" },
];

const statusColors: Record<string, string> = {
  pending: "bg-secondary/15 text-secondary border-0",
  confirmed: "bg-green-600/10 text-green-600 border-0",
  cancelled: "bg-destructive/10 text-destructive border-0",
};

const PartnerReservations = () => {
  const [bookings, setBookings] = useState(initialBookings);

  const updateStatus = (id: string, status: string) => {
    setBookings((prev) => prev.map((b) => b.id === id ? { ...b, status } : b));
    toast.success(`Booking ${id} ${status}`);
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-heading font-bold flex items-center gap-2"><CalendarDays className="h-6 w-6 text-primary" /> Reservations</h1>
        <div className="space-y-3">
          {bookings.map((b) => (
            <Card key={b.id}>
              <CardContent className="p-4 flex items-center gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-heading font-semibold text-sm">{b.customer}</span>
                    <Badge className={cn("text-xs", statusColors[b.status])}>{b.status}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">{b.date} at {b.time} • {b.guests} guests</p>
                </div>
                {b.status === "pending" && (
                  <div className="flex gap-2 shrink-0">
                    <Button size="sm" className="gradient-primary text-primary-foreground" onClick={() => updateStatus(b.id, "confirmed")}><Check className="h-3 w-3" /></Button>
                    <Button size="sm" variant="outline" className="text-destructive" onClick={() => updateStatus(b.id, "cancelled")}><X className="h-3 w-3" /></Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
};

export default PartnerReservations;
