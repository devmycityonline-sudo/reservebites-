import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronDown, Mail, Phone } from "lucide-react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { z } from "zod";

import { useAuth } from "@/context/AuthContext";
import api from "@/lib/axios";
import { shouldRouteToOnboarding } from "@/lib/authPostLoginRouting";
import { getApiErrorMessage, isAccountSuspendedMessage, isEmailAlreadyRegisteredMessage, isEmailNotRegisteredMessage, isSamePortalRegistrationConflict } from "@/lib/apiErrors";
import { redirectToGoogleSignIn } from "@/lib/googleAuth";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import type { LoginResponse } from "@/types/auth";

export type AuthModalTab = "login" | "signup";

type AuthModalProps = {
  activeTab: AuthModalTab;
  onTabChange: (tab: AuthModalTab) => void;
  onClose: () => void;
  onAuthSuccess?: () => void;
};

const phoneRegex = /^(?:[6-9]\d{9})$/;

const signupSchema = z.object({
  name: z.string().min(2, "Full name must be at least 2 characters"),
  email: z.string().email("Enter a valid email address"),
  countryCode: z.string().min(1),
  phone: z
    .string()
    .min(1, "Phone is required")
    .refine((value) => phoneRegex.test(value.replace(/\D/g, "")), "Enter a valid Indian mobile number"),
  acceptTerms: z.boolean().refine((value) => value, "You must accept terms to continue"),
});

const loginSchema = z.object({
  email: z.string().email("Enter a valid email address"),
});

type SignupValues = z.infer<typeof signupSchema>;
type LoginValues = z.infer<typeof loginSchema>;

const countryOptions = [
  { code: "+91", label: "India", flag: "🇮🇳" },
  { code: "+1", label: "United States", flag: "🇺🇸" },
  { code: "+44", label: "United Kingdom", flag: "🇬🇧" },
  { code: "+971", label: "UAE", flag: "🇦🇪" },
];

const AuthModal = ({ activeTab, onTabChange, onClose, onAuthSuccess }: AuthModalProps) => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState<"form" | "otp">("form");
  const [otpEmail, setOtpEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [otpTimer, setOtpTimer] = useState(0);
  const [loading, setLoading] = useState(false);

  const signupForm = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      name: "",
      email: "",
      countryCode: "+91",
      phone: "",
      acceptTerms: false,
    },
    mode: "onTouched",
  });

  const loginForm = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "" },
    mode: "onTouched",
  });

  useEffect(() => {
    if (step !== "otp" || otpTimer <= 0) return;
    const id = window.setTimeout(() => setOtpTimer((prev) => Math.max(0, prev - 1)), 1000);
    return () => window.clearTimeout(id);
  }, [step, otpTimer]);

  useEffect(() => {
    setStep("form");
    setOtp("");
    setOtpEmail("");
    setOtpTimer(0);
    setLoading(false);
    loginForm.reset();
    signupForm.reset();
  }, [activeTab]);

  useEffect(() => () => setLoading(false), []);

  const handleAuthSuccess = (data: LoginResponse) => {
    login(data.access, data.refresh, data.user);
    toast.success("Welcome to ReserveBites!");
    // New users: close without running the resume callback, then go to onboarding.
    if (shouldRouteToOnboarding(data.is_new_user)) {
      onClose();
      navigate("/onboarding");
      return;
    }
    // Existing users: fire resume callback first (it closes the modal via context),
    // never call onClose() first — that nulls onSuccessRef before the callback runs.
    onAuthSuccess?.();
  };

  const sendOtp = async (email: string) => {
    await api.post("/api/auth/customer/send-otp/", { email });
    setOtpEmail(email);
    setStep("otp");
    setOtp("");
    setOtpTimer(30);
    toast.success("OTP sent to your email");
  };

  const handleSignup = async (values: SignupValues) => {
    setLoading(true);
    try {
      await api.post("/api/auth/customer/register/", {
        full_name: values.name,
        email: values.email,
        phone: `${values.countryCode}${values.phone.replace(/\D/g, "")}`,
      });
      await sendOtp(values.email);
    } catch (err) {
      const message = getApiErrorMessage(err, "Signup failed. Please try again.");
      if (isEmailAlreadyRegisteredMessage(message)) {
        signupForm.setError("email", { message });
        if (isSamePortalRegistrationConflict(message)) {
          loginForm.setValue("email", values.email);
          onTabChange("login");
        }
        toast.error(message);
      } else {
        toast.error(message);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (values: LoginValues) => {
    setLoading(true);
    try {
      await sendOtp(values.email);
    } catch (err) {
      const message = getApiErrorMessage(err, "Failed to send OTP. Please try again.");
      if (isAccountSuspendedMessage(message)) {
        loginForm.setError("email", { message });
        toast.error(message);
      } else if (isEmailNotRegisteredMessage(message)) {
        loginForm.setError("email", { message });
        signupForm.setValue("email", values.email);
        onTabChange("signup");
        toast.error(message);
      } else {
        toast.error(message);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (otp.length !== 6) return;
    setLoading(true);
    try {
      const { data } = await api.post<LoginResponse>("/api/auth/customer/verify-otp/", {
        email: otpEmail,
        otp,
      });
      handleAuthSuccess(data);
    } catch (err) {
      const message = getApiErrorMessage(err, "Invalid or expired OTP");
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (otpTimer > 0) return;
    try {
      await sendOtp(otpEmail);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to resend OTP"));
    }
  };

  const authSwitch = (
    <div className="relative grid grid-cols-2 rounded-xl border border-primary/15 bg-muted/70 p-1">
      <span
        className={cn(
          "pointer-events-none absolute bottom-1 top-1 w-[calc(50%-0.25rem)] rounded-lg gradient-primary transition-transform duration-300",
          activeTab === "signup" ? "translate-x-full" : "translate-x-0",
        )}
      />
      <button
        type="button"
        className={cn(
          "relative z-10 rounded-lg py-2 text-sm font-semibold",
          activeTab !== "signup" ? "text-primary-foreground" : "text-muted-foreground",
        )}
        onClick={() => onTabChange("login")}
      >
        Log in
      </button>
      <button
        type="button"
        className={cn(
          "relative z-10 rounded-lg py-2 text-sm font-semibold",
          activeTab === "signup" ? "text-primary-foreground" : "text-muted-foreground",
        )}
        onClick={() => onTabChange("signup")}
      >
        Sign up
      </button>
    </div>
  );

  if (step === "otp") {
    return (
      <div className="space-y-5">
        <div>
          <h3 className="font-heading text-xl font-semibold">Enter OTP</h3>
          <p className="mt-1 text-sm text-muted-foreground">Sent to {otpEmail}</p>
        </div>

        <div className="flex justify-center overflow-x-auto">
          <InputOTP maxLength={6} value={otp} onChange={setOtp}>
            <InputOTPGroup className="gap-1.5 sm:gap-2">
              {Array.from({ length: 6 }).map((_, index) => (
                <InputOTPSlot
                  key={index}
                  index={index}
                  className="h-11 w-9 rounded-xl border border-border text-base font-bold sm:h-12 sm:w-11"
                />
              ))}
            </InputOTPGroup>
          </InputOTP>
        </div>

        <Button
          className="h-11 w-full rounded-xl gradient-primary text-primary-foreground"
          disabled={loading || otp.length !== 6}
          onClick={handleVerifyOtp}
        >
          {loading ? "Verifying..." : "Verify and Continue"}
        </Button>

        <p className="text-center text-sm text-muted-foreground">
          Did not get it?{" "}
          <button
            type="button"
            className="font-semibold text-primary disabled:text-muted-foreground"
            disabled={otpTimer > 0}
            onClick={handleResendOtp}
          >
            {otpTimer > 0 ? `Resend in ${otpTimer}s` : "Resend OTP"}
          </button>
        </p>

        <button type="button" className="mx-auto block text-sm text-primary" onClick={() => setStep("form")}>
          Back
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {authSwitch}

      <Button
        variant="outline"
        className="h-11 w-full gap-2 border-[#FF4500]/30 text-[#FF4500] hover:bg-orange-50"
        onClick={() => {
          void redirectToGoogleSignIn().catch(() => {
            toast.error("Google sign-in is not configured");
          });
        }}
        disabled={loading}
      >
        <svg className="h-5 w-5" viewBox="0 0 24 24">
          <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4" />
          <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
          <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
          <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
        </svg>
        Continue with Google
      </Button>
      <div className="relative">
        <Separator />
        <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-card px-2 text-xs text-muted-foreground">
          or
        </span>
      </div>

      {activeTab === "login" ? (
        <Form {...loginForm}>
          <form className="space-y-4" onSubmit={loginForm.handleSubmit(handleLogin)}>
            <FormField
              control={loginForm.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email</FormLabel>
                  <FormControl>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        {...field}
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        placeholder="you@example.com"
                        className="h-11 rounded-xl pl-9"
                      />
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button type="submit" disabled={loading} className="h-11 w-full rounded-xl gradient-primary text-primary-foreground">
              {loading ? "Sending..." : "Send OTP"}
            </Button>
          </form>
        </Form>
      ) : (
        <Form {...signupForm}>
          <form className="space-y-4" onSubmit={signupForm.handleSubmit(handleSignup)}>
            <FormField
              control={signupForm.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Full Name</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="Ananya Sharma" className="h-11 rounded-xl" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={signupForm.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      placeholder="you@example.com"
                      className="h-11 rounded-xl"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="space-y-2">
              <FormLabel>Phone</FormLabel>
              <div className="flex gap-2">
                <FormField
                  control={signupForm.control}
                  name="countryCode"
                  render={({ field: countryField }) => (
                    <FormItem className="w-[7.5rem] shrink-0 sm:w-[132px]">
                      <FormControl>
                        <div className="relative">
                          <select
                            className="h-11 w-full appearance-none rounded-xl border border-input bg-background pl-3 pr-8 text-sm"
                            value={countryField.value}
                            onChange={countryField.onChange}
                          >
                            {countryOptions.map((option) => (
                              <option key={option.code} value={option.code}>
                                {option.flag} {option.code}
                              </option>
                            ))}
                          </select>
                          <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        </div>
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={signupForm.control}
                  name="phone"
                  render={({ field }) => (
                    <FormItem className="min-w-0 flex-1">
                      <FormControl>
                        <div className="relative">
                          <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                          <Input
                            {...field}
                            value={field.value ?? ""}
                            onChange={(event) => field.onChange(event.target.value.replace(/\D/g, "").slice(0, 10))}
                            type="tel"
                            inputMode="numeric"
                            autoComplete="tel"
                            placeholder="9876543210"
                            className="h-11 rounded-xl pl-9"
                          />
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>
            <FormField
              control={signupForm.control}
              name="acceptTerms"
              render={({ field }) => (
                <FormItem>
                  <label className="flex items-start gap-2 text-sm text-muted-foreground">
                    <Checkbox checked={field.value} onCheckedChange={(checked) => field.onChange(Boolean(checked))} className="mt-0.5" />
                    <span>
                      I agree to ReserveBites{" "}
                      <a
                        href="/terms"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-primary underline"
                      >
                        Terms of Service
                      </a>{" "}
                      and{" "}
                      <a
                        href="/privacy"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-primary underline"
                      >
                        Privacy Policy
                      </a>
                      .
                    </span>
                  </label>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button type="submit" disabled={loading} className="h-11 w-full rounded-xl gradient-primary text-primary-foreground">
              {loading ? "Creating..." : "Create Account"}
            </Button>
          </form>
        </Form>
      )}

      <p className="text-center text-sm text-muted-foreground">
        {activeTab === "login" ? (
          <>
            New to ReserveBites?{" "}
            <button type="button" className="font-semibold text-primary" onClick={() => onTabChange("signup")}>
              Sign up
            </button>
          </>
        ) : (
          <>
            Already have an account?{" "}
            <button type="button" className="font-semibold text-primary" onClick={() => onTabChange("login")}>
              Log in
            </button>
          </>
        )}
      </p>
    </div>
  );
};

export default AuthModal;
