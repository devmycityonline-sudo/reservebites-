import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, MapPin, Minus, Plus, Users } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatWalkInPhoneError, isValidWalkInIndianMobile, normalizePhoneDigits } from "@/lib/validatePhone";
import { requestWalkInNotificationPermission } from "@/lib/walkinAlerts";
import { ensureWalkInProximity } from "@/lib/walkinProximity";
import { saveGuestDiningProfile } from "@/lib/guestDiningSession";
import { walkinApi } from "@/services/walkinApi";
import type { PublicWalkInBranch } from "@/types/walkin";

/** Walk-in queue only — not tied to reservation stepper max (20). */
const MAX_PARTY_SIZE = 50;
const MAX_NOTES_LENGTH = 300;

const schema = z.object({
  guest_name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(100, "Name cannot exceed 100 characters")
    .refine((value) => /[A-Za-z\u00C0-\u024F]/.test(value), {
      message: "Enter a valid name (letters required, not numbers/symbols only)",
    }),
  guest_phone: z
    .string()
    .trim()
    .refine((value) => isValidWalkInIndianMobile(value), {
      message: formatWalkInPhoneError(),
    }),
  party_size: z
    .number({ invalid_type_error: "Party size is required" })
    .int("Party size must be a whole number")
    .min(1, "Party size must be at least 1")
    .max(MAX_PARTY_SIZE, `Party size cannot exceed ${MAX_PARTY_SIZE}`),
  notes: z
    .string()
    .max(MAX_NOTES_LENGTH, `Notes cannot exceed ${MAX_NOTES_LENGTH} characters`)
    .optional(),
});

type FormValues = z.infer<typeof schema>;

type ProximityState =
  | { status: "checking" }
  | {
      status: "ok";
      lat: number;
      lng: number;
      distanceM: number;
      radiusM: number;
      accuracyM: number;
    }
  | { status: "blocked"; reason: string; distanceM?: number; radiusM?: number; accuracyM?: number };

const WalkInJoinPage = () => {
  const { branchToken } = useParams<{ branchToken: string }>();
  const navigate = useNavigate();
  const [branch, setBranch] = useState<PublicWalkInBranch | null>(null);
  const [loadingBranch, setLoadingBranch] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [proximity, setProximity] = useState<ProximityState>({ status: "checking" });

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    mode: "onTouched",
    defaultValues: {
      guest_name: "",
      guest_phone: "",
      party_size: 2,
      notes: "",
    },
  });

  const partySize = form.watch("party_size");
  const notesValue = form.watch("notes") ?? "";

  const runProximityCheck = async (target: PublicWalkInBranch) => {
    setProximity({ status: "checking" });
    const result = await ensureWalkInProximity(target);
    if (result.ok) {
      setProximity({
        status: "ok",
        lat: result.lat,
        lng: result.lng,
        distanceM: result.distanceM,
        radiusM: result.radiusM,
        accuracyM: result.accuracyM,
      });
    } else {
      setProximity({
        status: "blocked",
        reason: result.reason,
        distanceM: result.distanceM,
        radiusM: result.radiusM,
        accuracyM: result.accuracyM,
      });
    }
  };

  useEffect(() => {
    if (!branchToken) return;
    setLoadingBranch(true);
    walkinApi
      .getPublicBranch(branchToken)
      .then(async (data) => {
        setBranch(data);
        await runProximityCheck(data);
      })
      .catch((err) => {
        toast.error(err instanceof Error ? err.message : "Branch not found");
        setBranch(null);
      })
      .finally(() => setLoadingBranch(false));
  }, [branchToken]);

  const onSubmit = async (values: FormValues) => {
    if (!branch) return;
    if (proximity.status !== "ok") {
      toast.error(
        proximity.status === "blocked"
          ? proximity.reason
          : "Checking your location… please wait.",
      );
      return;
    }

    setSubmitting(true);
    try {
      // Re-check right before join so a stale OK cannot bypass radius.
      const fresh = await ensureWalkInProximity(branch);
      if (!fresh.ok) {
        setProximity({
          status: "blocked",
          reason: fresh.reason,
          distanceM: fresh.distanceM,
          radiusM: fresh.radiusM,
        });
        toast.error(fresh.reason);
        return;
      }

      const result = await walkinApi.join(branch.id, {
        guest_name: values.guest_name.trim(),
        guest_phone: normalizePhoneDigits(values.guest_phone),
        party_size: values.party_size,
        notes: values.notes?.trim() || undefined,
        guest_latitude: fresh.lat,
        guest_longitude: fresh.lng,
        guest_accuracy_m: fresh.accuracyM,
      });
      saveGuestDiningProfile({
        guestName: result.guest_name || values.guest_name,
        guestPhone: result.guest_phone || values.guest_phone,
        partySize: result.party_size || values.party_size,
        source: 'walkin',
      });
      // User-gesture friendly: ask once at join so background alerts work on the status page.
      void requestWalkInNotificationPermission();
      localStorage.setItem(`rb_walkin_token_${branch.id}`, result.token);
      localStorage.setItem(`rb_walkin_token_${branch.id}_joined_at`, Date.now().toString());
      navigate(`/walkin/status/${result.token}`, {
        state: {
          guestName: result.guest_name,
          guestPhone: result.guest_phone || values.guest_phone,
          partySize: result.party_size || values.party_size,
        },
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not join queue");
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingBranch || (branch && proximity.status === "checking")) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-gradient-to-b from-orange-50 to-white px-6 text-center">
        <Loader2 className="h-8 w-8 animate-spin text-[#f05a28]" />
        <p className="text-sm text-slate-600">Checking you are near the restaurant…</p>
      </div>
    );
  }

  if (!branch) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-orange-50/40 p-6">
        <div className="max-w-md rounded-2xl border bg-white p-8 text-center shadow-sm">
          <p className="text-lg font-semibold text-slate-900">Invalid walk-in link</p>
          <p className="mt-2 text-sm text-slate-500">Ask staff for the entrance QR code.</p>
        </div>
      </div>
    );
  }

  if (proximity.status === "blocked") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-orange-50 to-white p-6">
        <div className="max-w-md rounded-2xl border border-amber-200 bg-white p-8 text-center shadow-sm">
          <MapPin className="mx-auto h-10 w-10 text-amber-600" />
          <h1 className="mt-4 text-xl font-bold text-slate-900">{branch.restaurant_name}</h1>
          <p className="mt-1 text-sm text-slate-600">{branch.name}</p>
          <p className="mt-4 text-sm font-semibold text-amber-800">Outside restaurant radius</p>
          <p className="mt-2 text-sm text-slate-600">{proximity.reason}</p>
          {proximity.radiusM != null ? (
            <p className="mt-3 text-xs text-slate-500">
              Restaurant radius: {Math.round(proximity.radiusM)} m
              {proximity.distanceM != null
                ? ` · You are ~${Math.round(proximity.distanceM)} m away`
                : ""}
              {proximity.accuracyM != null
                ? ` · GPS ±${Math.round(proximity.accuracyM)} m`
                : ""}
            </p>
          ) : null}
          <p className="mt-4 text-xs text-slate-500">
            Please come closer to the restaurant (within restaurant radius) to join the walk-in queue.
          </p>
          <Button
            className="mt-6 w-full bg-[#f05a28] hover:bg-[#d94f21]"
            onClick={() => void runProximityCheck(branch)}
          >
            Try again with GPS
          </Button>
        </div>
      </div>
    );
  }

  const branchId = branch.id;
  const savedToken = localStorage.getItem(`rb_walkin_token_${branchId}`);
  const joinedAt = localStorage.getItem(`rb_walkin_token_${branchId}_joined_at`);
  const isRecent = Boolean(
    joinedAt && Date.now() - parseInt(joinedAt, 10) < 1000 * 60 * 60 * 4,
  );

  return (
    <div className="min-h-screen bg-gradient-to-b from-orange-50 via-white to-white px-4 py-8">
      <div className="mx-auto max-w-md">
        <div className="mb-6 text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-[#f05a28]">ReserveBites</p>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">{branch.restaurant_name}</h1>
          <p className="text-sm text-slate-600">{branch.name}</p>
          <p className="mt-3 text-lg font-semibold text-slate-800">Join Waiting List</p>
          {proximity.status === "ok" ? (
            <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
              <MapPin className="h-3 w-3" />
              Within {Math.round(proximity.radiusM)} m · ~{Math.round(proximity.distanceM)} m away
            </p>
          ) : null}
        </div>

        {savedToken && isRecent ? (
          <div className="mb-4 flex items-center justify-between rounded-lg border border-orange-200 bg-orange-50 p-4">
            <div>
              <p className="font-medium text-orange-800">You are already in this queue</p>
              <p className="text-sm text-orange-600">Tap to check your position</p>
            </div>
            <Button
              type="button"
              onClick={() => navigate(`/walkin/status/${savedToken}`)}
              className="bg-orange-500 text-white hover:bg-orange-600"
            >
              Resume
            </Button>
          </div>
        ) : null}

        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="space-y-4 rounded-2xl border border-orange-100 bg-white p-6 shadow-sm"
          noValidate
        >
          <div className="space-y-2">
            <Label htmlFor="guest_name">Your name *</Label>
            <Input
              id="guest_name"
              placeholder="Full name"
              autoComplete="name"
              maxLength={100}
              aria-invalid={Boolean(form.formState.errors.guest_name)}
              {...form.register("guest_name")}
            />
            {form.formState.errors.guest_name ? (
              <p className="text-xs text-red-600">{form.formState.errors.guest_name.message}</p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="guest_phone">Phone number *</Label>
            <Input
              id="guest_phone"
              placeholder="10-digit mobile"
              inputMode="numeric"
              autoComplete="tel"
              maxLength={15}
              aria-invalid={Boolean(form.formState.errors.guest_phone)}
              {...form.register("guest_phone")}
            />
            {form.formState.errors.guest_phone ? (
              <p className="text-xs text-red-600">{form.formState.errors.guest_phone.message}</p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label>Party size *</Label>
            <div className="flex items-center justify-center gap-4 rounded-xl border border-slate-200 bg-slate-50 py-3">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-9 w-9 rounded-full"
                disabled={partySize <= 1}
                aria-label="Decrease party size"
                onClick={() =>
                  form.setValue("party_size", Math.max(1, partySize - 1), {
                    shouldValidate: true,
                    shouldTouch: true,
                  })
                }
              >
                <Minus className="h-4 w-4" />
              </Button>
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-slate-500" />
                <span className="w-8 text-center text-xl font-bold">{partySize}</span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-9 w-9 rounded-full"
                disabled={partySize >= MAX_PARTY_SIZE}
                aria-label="Increase party size"
                onClick={() =>
                  form.setValue("party_size", Math.min(MAX_PARTY_SIZE, partySize + 1), {
                    shouldValidate: true,
                    shouldTouch: true,
                  })
                }
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>
            {form.formState.errors.party_size ? (
              <p className="text-xs text-red-600">{form.formState.errors.party_size.message}</p>
            ) : (
              <p className="text-center text-[11px] text-slate-500">1–{MAX_PARTY_SIZE} guests</p>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="notes">Special notes (optional)</Label>
              <span className="text-[11px] tabular-nums text-slate-400">
                {notesValue.length}/{MAX_NOTES_LENGTH}
              </span>
            </div>
            <Textarea
              id="notes"
              placeholder="Any seating preference?"
              rows={3}
              maxLength={MAX_NOTES_LENGTH}
              aria-invalid={Boolean(form.formState.errors.notes)}
              {...form.register("notes")}
            />
            {form.formState.errors.notes ? (
              <p className="text-xs text-red-600">{form.formState.errors.notes.message}</p>
            ) : null}
          </div>

          <Button
            type="submit"
            className="w-full bg-[#f05a28] text-white hover:bg-[#d94f21]"
            disabled={submitting || proximity.status !== "ok"}
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Join Queue"}
          </Button>
        </form>
      </div>
    </div>
  );
};

export default WalkInJoinPage;
