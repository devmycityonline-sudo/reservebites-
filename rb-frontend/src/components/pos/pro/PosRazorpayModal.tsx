import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { checkoutPaymentApi, type CheckoutPaymentInitiateResponse } from "@/services/checkoutPaymentApi";
import type { PosBill } from "@/types/pos";

type PosRazorpayModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bill: PosBill;
  amount: number;
  onPaid: () => void;
};

const formatRupee = (n: number) =>
  `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function PosRazorpayModal({ open, onOpenChange, bill, amount, onPaid }: PosRazorpayModalProps) {
  const [session, setSession] = useState<CheckoutPaymentInitiateResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pollState, setPollState] = useState<"waiting" | "expired" | "offline">("waiting");
  const paidRef = useRef(false);
  const pollFailuresRef = useRef(0);

  useEffect(() => {
    if (!open) {
      setSession(null);
      setError(null);
      setPollState("waiting");
      paidRef.current = false;
      pollFailuresRef.current = 0;
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    checkoutPaymentApi
      .initiate({
        order_type: "pos",
        bill_id: bill.id,
        amount: amount.toFixed(2),
        payment_method: "upi",
      })
      .then((res) => {
        if (!cancelled) setSession(res.data);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not start Razorpay payment");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, bill.id, amount]);

  useEffect(() => {
    if (!open || !session?.session_id || pollState === "expired") return;

    let stopped = false;

    const poll = async () => {
      if (stopped || paidRef.current) return;
      try {
        const res = await checkoutPaymentApi.status(session.session_id);
        pollFailuresRef.current = 0;
        setPollState("waiting");

        if (res.data.status === "expired") {
          setPollState("expired");
          return;
        }

        if (res.data.paid && !paidRef.current) {
          paidRef.current = true;
          onPaid();
          onOpenChange(false);
          toast.success("Razorpay payment received");
        }
      } catch {
        pollFailuresRef.current += 1;
        if (pollFailuresRef.current >= 2) {
          setPollState("offline");
        }
      }
    };

    const intervalId = window.setInterval(() => void poll(), 3000);
    void poll();

    return () => {
      stopped = true;
      window.clearInterval(intervalId);
    };
  }, [open, session?.session_id, pollState, onPaid, onOpenChange]);

  const qrValue = session?.payment_link_url || session?.razorpay_order_id || "";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Scan to pay with Razorpay</DialogTitle>
          <DialogDescription>
            Ask the customer to scan this QR and pay {formatRupee(amount)}. Payment confirms automatically.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-8 w-8 animate-spin text-[#FF5722]" />
          </div>
        ) : error ? (
          <p className="text-sm text-red-600">{error}</p>
        ) : qrValue ? (
          <div className="flex flex-col items-center gap-3 py-2">
            <div className="rounded-xl border bg-white p-3">
              <QRCodeSVG value={qrValue} size={200} />
            </div>
            <p className="text-center text-xs text-muted-foreground">
              Reference: {session?.reference}
            </p>
            {pollState === "expired" ? (
              <p className="text-center text-sm font-semibold text-amber-700">
                QR session expired — close and open a new Razorpay payment.
              </p>
            ) : pollState === "offline" ? (
              <p className="text-center text-sm font-semibold text-amber-700">
                Connection issue — still checking for payment…
              </p>
            ) : (
              <p className="text-center text-sm font-semibold text-slate-800">
                Waiting for payment…
              </p>
            )}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Payment link unavailable. Try again or use cash.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}
