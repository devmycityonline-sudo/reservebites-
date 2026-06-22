import { useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Link, useNavigate } from "react-router-dom";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";

type OTPVerificationProps = {
  pendingEmail?: string;
  onVerify: (otpCode: string) => void;
};

const OTPVerification = ({ pendingEmail, onVerify }: OTPVerificationProps) => {
  const [otp, setOtp] = useState("");
  const navigate = useNavigate();

  const handleVerify = () => {
    if (otp.length === 6) {
      onVerify(otp);
      toast.success("Verified successfully!");
      navigate("/onboarding");
    } else {
      toast.error("Please enter a valid 6-digit OTP");
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-background via-muted/25 to-background flex items-center justify-center p-6">
      <div className="w-full max-w-sm text-center space-y-6 animate-fade-in">
        <div className="w-16 h-16 rounded-2xl gradient-primary mx-auto flex items-center justify-center shadow-lg shadow-primary/20">
          <span className="text-3xl">🔐</span>
        </div>
        <div>
          <h2 className="text-2xl font-heading font-bold">Verify your email</h2>
          <p className="text-muted-foreground text-sm mt-2">
            We've sent a 6-digit code to {pendingEmail || "your email address"}
          </p>
        </div>

        <div className="flex justify-center">
          <InputOTP
            maxLength={6}
            value={otp}
            onChange={(value) => setOtp(value.replace(/\D/g, ""))}
            containerClassName="justify-center"
            autoFocus
          >
            <InputOTPGroup className="gap-2">
              {Array.from({ length: 6 }).map((_, idx) => (
                <InputOTPSlot
                  key={idx}
                  index={idx}
                  className="h-14 w-12 rounded-xl border border-border bg-card text-lg font-bold transition-all duration-200 data-[active=true]:scale-105 data-[active=true]:border-primary"
                />
              ))}
            </InputOTPGroup>
          </InputOTP>
        </div>

        <Button onClick={handleVerify} className="w-full h-11 gradient-primary text-primary-foreground font-bold" disabled={otp.length !== 6}>
          Verify OTP
        </Button>

        <p className="text-sm text-muted-foreground">
          Didn't receive the code? <button className="text-primary font-medium hover:underline">Resend</button>
        </p>
        <p className="text-xs text-muted-foreground">
          Wrong email? <Link to="/signup" className="text-primary font-medium hover:underline">Go back to signup</Link>
        </p>
      </div>
    </div>
  );
};

export default OTPVerification;
