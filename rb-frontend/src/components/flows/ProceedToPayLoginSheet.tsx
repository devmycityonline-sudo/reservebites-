import { useEffect, useState } from "react";
import axios from "axios";
import { toast } from "sonner";

import { useAuth } from "@/context/AuthContext";
import api from "@/lib/axios";
import { getApiErrorMessage } from "@/lib/apiErrors";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { LoginResponse } from "@/types/auth";

const ProceedToPayLoginSheet = ({
  open,
  onOpenChange,
  onAuthenticated,
  title = "Log in to place your order",
  description = "Sign in with email OTP to continue. You can add items to cart without logging in.",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAuthenticated?: () => void;
  title?: string;
  description?: string;
}) => {
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) {
      setEmail("");
      setOtp("");
      setOtpSent(false);
    }
  }, [open]);

  const handleSendOtp = async () => {
    if (!email) return;
    setLoading(true);
    try {
      await api.post("/api/auth/customer/send-otp/", { email });
      setOtpSent(true);
      toast.success("OTP sent to your email");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to send OTP"));
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async () => {
    setLoading(true);
    try {
      const { data } = await api.post<LoginResponse>("/api/auth/customer/verify-otp/", { email, otp });
      login(data.access, data.refresh, data.user);
      toast.success("Logged in successfully");
      onOpenChange(false);
      onAuthenticated?.();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Invalid OTP"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="rounded-t-2xl">
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>

        <div className="mt-6 space-y-4">
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" disabled={otpSent} />
          {!otpSent ? (
            <Button className="w-full gradient-primary text-primary-foreground" disabled={loading || !email} onClick={handleSendOtp}>
              Send OTP
            </Button>
          ) : (
            <>
              <Input value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="6-digit OTP" />
              <Button className="w-full gradient-primary text-primary-foreground" disabled={loading || otp.length !== 6} onClick={handleVerify}>
                Verify OTP
              </Button>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default ProceedToPayLoginSheet;
