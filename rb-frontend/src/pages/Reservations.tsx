import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { QRCodeSVG } from "qrcode.react";
import { ArrowLeft, CalendarDays, Clock3, Users } from "lucide-react";
import AppLayout from "@/components/layout/AppLayout";
import { restaurants } from "@/data/mockData";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

const RESERVATIONS_KEY = "reservations";

type ReservationRecord = {
  bookingId: string;
  restaurantId: string;
  restaurantName: string;
  restaurantImage?: string;
  date: string;
  time: string;
  guests: number;
  seating: string;
  name: string;
  phone: string;
  requests: string;
  status: "confirmed" | "cancelled";
  createdAt: string;
};

const readReservations = (): ReservationRecord[] => {
  const raw = localStorage.getItem(RESERVATIONS_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as ReservationRecord[];
  } catch {
    return [];
  }
};

const saveReservations = (reservations: ReservationRecord[]) => {
  localStorage.setItem(RESERVATIONS_KEY, JSON.stringify(reservations));
};

const Reservations = () => {
  const [records, setRecords] = useState<ReservationRecord[]>(() => readReservations());
  const [qrTarget, setQrTarget] = useState<ReservationRecord | null>(null);
  const [cancelTarget, setCancelTarget] = useState<ReservationRecord | null>(null);
  const [modifyTarget, setModifyTarget] = useState<ReservationRecord | null>(null);

  const [modifyDate, setModifyDate] = useState("");
  const [modifyTime, setModifyTime] = useState("");
  const [modifyGuests, setModifyGuests] = useState(2);
  const [modifySeating, setModifySeating] = useState("Indoor 🏠");
  const [modifyRequests, setModifyRequests] = useState("");

  const recordsWithImage = useMemo(() => {
    return records.map((record) => {
      const match = restaurants.find((r) => r.id === record.restaurantId);
      return {
        ...record,
        image: record.restaurantImage || match?.image || restaurants[0].image,
      };
    });
  }, [records]);

  const openModifySheet = (record: ReservationRecord) => {
    setModifyTarget(record);
    setModifyDate(record.date);
    setModifyTime(record.time);
    setModifyGuests(record.guests);
    setModifySeating(record.seating);
    setModifyRequests(record.requests || "");
  };

  const updateRecord = (updated: ReservationRecord) => {
    const next = records.map((record) => (record.bookingId === updated.bookingId ? updated : record));
    setRecords(next);
    saveReservations(next);
  };

  const handleSaveModify = () => {
    if (!modifyTarget || !modifyDate || !modifyTime) {
      toast.error("Date and time are required");
      return;
    }

    const updated: ReservationRecord = {
      ...modifyTarget,
      date: modifyDate,
      time: modifyTime,
      guests: modifyGuests,
      seating: modifySeating,
      requests: modifyRequests,
    };

    updateRecord(updated);
    toast.success("Reservation updated");
    setModifyTarget(null);
  };

  const handleCancelBooking = () => {
    if (!cancelTarget) return;

    const updated: ReservationRecord = {
      ...cancelTarget,
      status: "cancelled",
    };

    updateRecord(updated);
    toast.success("Reservation cancelled");
    setCancelTarget(null);
  };

  return (
    <AppLayout>
      <div className="min-h-screen bg-[#f8f8f8] pb-10">
        <div className="container max-w-5xl px-4 py-4">
          <div className="mb-6 flex items-center gap-3">
            <Link to="/">
              <Button variant="ghost" size="icon"><ArrowLeft className="h-5 w-5" /></Button>
            </Link>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">ReserveBites Reservations</h1>
              <p className="text-sm text-gray-500">Manage, modify, or scan bookings instantly.</p>
            </div>
          </div>

          {recordsWithImage.length === 0 ? (
            <div className="rounded-2xl border bg-white p-10 text-center">
              <p className="text-xl font-semibold">No reservations yet</p>
              <p className="mt-2 text-sm text-gray-500">Your future table bookings will show here.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {recordsWithImage.map((record, idx) => (
                <motion.article
                  key={record.bookingId}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.04 }}
                  className="overflow-hidden rounded-2xl border bg-white shadow-sm"
                >
                  <img src={record.image} alt={record.restaurantName} className="h-40 w-full object-cover" />

                  <div className="p-4">
                    <div className="mb-2 flex items-center justify-between">
                      <h2 className="text-lg font-bold text-gray-900">{record.restaurantName}</h2>
                      <Badge className={record.status === "confirmed" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}>
                        {record.status}
                      </Badge>
                    </div>

                    <div className="space-y-1 text-sm text-gray-600">
                      <p className="inline-flex items-center gap-1"><CalendarDays className="h-4 w-4" /> {record.date}</p>
                      <p className="inline-flex items-center gap-1"><Clock3 className="h-4 w-4" /> {record.time}</p>
                      <p className="inline-flex items-center gap-1"><Users className="h-4 w-4" /> {record.guests} guests · {record.seating}</p>
                    </div>

                    <div className="mt-4 grid grid-cols-3 gap-2">
                      <Button variant="outline" onClick={() => setQrTarget(record)}>View QR</Button>
                      <Button variant="outline" onClick={() => openModifySheet(record)} disabled={record.status === "cancelled"}>Modify</Button>
                      <Button variant="outline" onClick={() => setCancelTarget(record)} disabled={record.status === "cancelled"}>Cancel</Button>
                    </div>
                  </div>
                </motion.article>
              ))}
            </div>
          )}
        </div>
      </div>

      <Dialog open={Boolean(qrTarget)} onOpenChange={(open) => !open && setQrTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Reservation QR</DialogTitle>
            <DialogDescription>Show this at the restaurant entrance.</DialogDescription>
          </DialogHeader>
          {qrTarget ? (
            <div className="text-center">
              <QRCodeSVG
                value={JSON.stringify({
                  bookingId: qrTarget.bookingId,
                  restaurant: qrTarget.restaurantName,
                  date: qrTarget.date,
                  time: qrTarget.time,
                  guests: qrTarget.guests,
                  seating: qrTarget.seating,
                })}
                size={200}
                className="mx-auto"
              />
              <p className="mt-3 text-sm font-medium">{qrTarget.bookingId}</p>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(cancelTarget)} onOpenChange={(open) => !open && setCancelTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Cancel Reservation?</DialogTitle>
            <DialogDescription>This action updates status to cancelled.</DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCancelTarget(null)}>Keep</Button>
            <Button onClick={handleCancelBooking} className="bg-red-600 text-white hover:bg-red-700">Confirm Cancel</Button>
          </div>
        </DialogContent>
      </Dialog>

      <Sheet open={Boolean(modifyTarget)} onOpenChange={(open) => !open && setModifyTarget(null)}>
        <SheetContent side="bottom" className="h-[85vh] overflow-y-auto rounded-t-2xl">
          <SheetHeader>
            <SheetTitle>Modify Reservation</SheetTitle>
            <SheetDescription>Edit booking details and save.</SheetDescription>
          </SheetHeader>

          <div className="mt-4 space-y-3">
            <Input value={modifyDate} onChange={(e) => setModifyDate(e.target.value)} placeholder="Date" />
            <Input value={modifyTime} onChange={(e) => setModifyTime(e.target.value)} placeholder="Time" />
            <Input
              type="number"
              min={1}
              max={10}
              value={modifyGuests}
              onChange={(e) => setModifyGuests(Number(e.target.value || 2))}
              placeholder="Guests"
            />
            <Input value={modifySeating} onChange={(e) => setModifySeating(e.target.value)} placeholder="Seating" />
            <Textarea
              value={modifyRequests}
              onChange={(e) => setModifyRequests(e.target.value)}
              placeholder="Special requests"
              rows={3}
            />

            <Button onClick={handleSaveModify} className="w-full bg-[#f05a28] text-white hover:bg-[#d94f21]">
              Save Changes
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </AppLayout>
  );
};

export default Reservations;
