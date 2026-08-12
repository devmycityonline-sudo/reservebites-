import { useCallback, useEffect, useRef, useState } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import {
  CalendarCheck,
  Camera,
  Car,
  Crown,
  Gift,
  Headset,
  Heart,
  Loader2,
  LogOut,
  MapPin,
  Pencil,
  ReceiptText,
  Settings,
  Sparkles,
  Star,
  Trash2,
  User,
} from "lucide-react";
import { toast } from "sonner";

import AddressList from "@/components/address/AddressList";
import LoyaltyHistory from "@/components/profile/LoyaltyHistory";
import VehicleList from "@/components/vehicles/VehicleList";
import AppLayout from "@/components/layout/AppLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/context/AuthContext";
import { getAccessToken, getRefreshToken, saveAuth } from "@/lib/auth";
import { getApiErrorMessage } from "@/lib/apiErrors";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import { cn } from "@/lib/utils";
import { profileApi } from "@/lib/profileApi";
import {
  PROFILE_PHOTO_INPUT_ACCEPT,
  validateProfilePhotoFile,
} from "@/lib/profilePhotoValidation";
import {
  formatWalkInPhoneError,
  isValidWalkInIndianMobile,
  normalizeIndianMobileDigits,
} from "@/lib/validatePhone";
import type { ProfileResponse } from "@/types/profile";
import OrderHistory from "@/pages/OrderHistory";
import SupportTickets from "@/pages/SupportTickets";
import Reservations from "@/pages/Reservations";
import SavedRestaurants from "@/pages/SavedRestaurants";
import MyReviews from "@/pages/MyReviews";
import Onboarding from "@/pages/Onboarding";

const PROFILE_TABS = [
  { id: "overview", label: "Overview", hint: "Profile & rewards", icon: User, tone: "bg-orange-50 text-[#f05a28]" },
  { id: "orders", label: "My Orders", hint: "Track & reorder", icon: ReceiptText, tone: "bg-orange-50 text-[#f05a28]" },
  { id: "support", label: "Support", hint: "Tickets & help", icon: Headset, tone: "bg-sky-50 text-sky-600" },
  { id: "reservations", label: "Reservations", hint: "Upcoming bookings", icon: CalendarCheck, tone: "bg-violet-50 text-violet-600" },
  { id: "saved", label: "Saved", hint: "Favorite places", icon: Heart, tone: "bg-rose-50 text-rose-600" },
  { id: "reviews", label: "Reviews", hint: "Your ratings", icon: Star, tone: "bg-amber-50 text-amber-600" },
  { id: "preferences", label: "Preferences", hint: "Food & alerts", icon: Settings, tone: "bg-slate-100 text-slate-600" },
] as const;

type ProfileTabId = (typeof PROFILE_TABS)[number]["id"];

function isProfileTab(value: string | null): value is ProfileTabId {
  return PROFILE_TABS.some((tab) => tab.id === value);
}

type ProfileFormState = { full_name: string; phone: string; date_of_birth: string };
type ProfileFormErrors = Partial<Record<keyof ProfileFormState, string>>;

function maxDobInputDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function minDobInputDate(): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() - 120);
  return d.toISOString().slice(0, 10);
}

function validateFullName(value: string): string {
  const name = value.trim();
  if (name.length < 2) return "Full name must be at least 2 characters";
  if (name.length > 150) return "Full name is too long";
  if (!/[A-Za-z\u00C0-\u024F]/.test(name)) {
    return "Enter a valid name (letters required, not numbers/symbols only)";
  }
  return "";
}

function validatePhone(value: string): string {
  const digits = normalizeIndianMobileDigits(value);
  if (!digits) return "";
  if (!isValidWalkInIndianMobile(digits)) return formatWalkInPhoneError();
  return "";
}

function validateDateOfBirth(value: string): string {
  if (!value.trim()) return "";
  const dob = new Date(`${value}T00:00:00`);
  if (Number.isNaN(dob.getTime())) return "Enter a valid date of birth";
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (dob > today) return "Date of birth cannot be in the future";
  const earliest = new Date();
  earliest.setHours(0, 0, 0, 0);
  earliest.setFullYear(earliest.getFullYear() - 120);
  if (dob < earliest) return "Enter a realistic date of birth";
  return "";
}

function validateProfileForm(form: ProfileFormState): ProfileFormErrors {
  const next: ProfileFormErrors = {};
  const nameErr = validateFullName(form.full_name);
  if (nameErr) next.full_name = nameErr;
  const phoneErr = validatePhone(form.phone);
  if (phoneErr) next.phone = phoneErr;
  const dobErr = validateDateOfBirth(form.date_of_birth);
  if (dobErr) next.date_of_birth = dobErr;
  return next;
}

const Profile = () => {
  const { isAuthenticated, isLoading: authLoading, logout, setUser } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [profile, setProfile] = useState<ProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [profileForm, setProfileForm] = useState<ProfileFormState>({
    full_name: "",
    phone: "",
    date_of_birth: "",
  });
  const [formErrors, setFormErrors] = useState<ProfileFormErrors>({});
  const [touched, setTouched] = useState<Partial<Record<keyof ProfileFormState, boolean>>>({});
  const [photoBusy, setPhotoBusy] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const activeTab: ProfileTabId = isProfileTab(searchParams.get("tab"))
    ? (searchParams.get("tab") as ProfileTabId)
    : "overview";

  const setTab = (tab: ProfileTabId) => {
    setSearchParams(tab === "overview" ? {} : { tab }, { replace: true });
  };

  const loadProfile = useCallback(async () => {
    setLoading(true);
    try {
      const data = await profileApi.get();
      setProfile(data);
      setProfileForm({
        full_name: data.user.full_name,
        phone: normalizeIndianMobileDigits(data.user.phone || ""),
        date_of_birth: data.date_of_birth || "",
      });
    } catch {
      toast.error("Failed to load profile");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      void loadProfile();
    }
  }, [isAuthenticated, loadProfile]);

  useEffect(() => {
    if (window.location.hash === "#saved-addresses") {
      setTab("overview");
      window.setTimeout(() => {
        document.getElementById("saved-addresses")?.scrollIntoView({ behavior: "smooth" });
      }, 80);
    }
  }, [loading]);

  const openEdit = () => {
    if (!profile) return;
    setProfileForm({
      full_name: profile.user.full_name,
      phone: normalizeIndianMobileDigits(profile.user.phone || ""),
      date_of_birth: profile.date_of_birth || "",
    });
    setFormErrors({});
    setTouched({});
    setEditOpen(true);
  };

  const handlePhotoSelected = async (file: File | undefined) => {
    if (!file) return;
    const clientError = validateProfilePhotoFile(file);
    if (clientError) {
      toast.error(clientError);
      return;
    }
    setPhotoBusy(true);
    try {
      const data = await profileApi.uploadPhoto(file);
      setProfile(data);
      toast.success("Profile photo updated");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to upload photo"));
    } finally {
      setPhotoBusy(false);
      if (photoInputRef.current) photoInputRef.current.value = "";
    }
  };

  const handleRemovePhoto = async () => {
    if (!profile?.profile_photo_url || photoBusy) return;
    setPhotoBusy(true);
    try {
      const data = await profileApi.deletePhoto();
      setProfile(data);
      toast.success("Profile photo removed");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to remove photo"));
    } finally {
      setPhotoBusy(false);
    }
  };

  const setField = <K extends keyof ProfileFormState>(key: K, value: ProfileFormState[K]) => {
    setProfileForm((prev) => ({ ...prev, [key]: value }));
    if (!touched[key]) return;
    const msg =
      key === "full_name"
        ? validateFullName(String(value))
        : key === "phone"
          ? validatePhone(String(value))
          : validateDateOfBirth(String(value));
    setFormErrors((prev) => ({ ...prev, [key]: msg || undefined }));
  };

  const handleBlur = (key: keyof ProfileFormState) => {
    setTouched((prev) => ({ ...prev, [key]: true }));
    const msg =
      key === "full_name"
        ? validateFullName(profileForm.full_name)
        : key === "phone"
          ? validatePhone(profileForm.phone)
          : validateDateOfBirth(profileForm.date_of_birth);
    setFormErrors((prev) => ({ ...prev, [key]: msg || undefined }));
  };

  const handleSaveProfile = async () => {
    const nextErrors = validateProfileForm(profileForm);
    setFormErrors(nextErrors);
    setTouched({ full_name: true, phone: true, date_of_birth: true });
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    try {
      const data = await profileApi.update({
        full_name: profileForm.full_name.trim(),
        phone: normalizeIndianMobileDigits(profileForm.phone),
        date_of_birth: profileForm.date_of_birth || null,
      });
      setProfile(data);
      const access = getAccessToken();
      const refresh = getRefreshToken();
      if (access && refresh) {
        saveAuth(access, refresh, data.user);
        setUser(data.user);
      }
      toast.success("Profile updated");
      setEditOpen(false);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to update profile"));
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    await logout("/");
    toast.success("Logged out");
  };

  if (authLoading || (isAuthenticated && (loading || !profile))) {
    return (
      <AppLayout>
        <div className="flex min-h-[50vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-[#f05a28]" />
        </div>
      </AppLayout>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  const { user: profileUser, loyalty } = profile!;
  const initial = (profileUser.full_name || profileUser.email || "U").charAt(0).toUpperCase();
  const photoUrl = resolveMediaUrl(profile?.profile_photo_url);
  const showError = (key: keyof ProfileFormState) =>
    touched[key] && formErrors[key] ? formErrors[key] : "";

  const overviewPanel = (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="h-16 bg-gradient-to-r from-[#ff7a18] via-[#f05a28] to-[#e8471a] sm:h-20" />
        <div className="px-4 pb-5 sm:px-6 sm:pb-6">
          <div className="-mt-8 flex items-start justify-between gap-3 sm:-mt-10">
            <div className="relative shrink-0">
              <div className="relative h-16 w-16 overflow-hidden rounded-2xl border-[3px] border-white shadow-md sm:h-20 sm:w-20">
                {photoUrl ? (
                  <img src={photoUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#ff8a3d] to-[#e8471a] text-2xl font-bold text-white sm:text-3xl">
                    {initial}
                  </div>
                )}
                {photoBusy ? (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                    <Loader2 className="h-5 w-5 animate-spin text-white" />
                  </div>
                ) : null}
              </div>
              <input
                ref={photoInputRef}
                type="file"
                accept={PROFILE_PHOTO_INPUT_ACCEPT}
                className="sr-only"
                onChange={(e) => void handlePhotoSelected(e.target.files?.[0])}
              />
              <div className="absolute -bottom-1 -right-1 flex gap-1">
                <button
                  type="button"
                  title="Change photo"
                  disabled={photoBusy}
                  onClick={() => photoInputRef.current?.click()}
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-white bg-[#f05a28] text-white shadow-md transition hover:bg-[#d94f21] disabled:opacity-60"
                >
                  <Camera className="h-3.5 w-3.5" />
                </button>
                {photoUrl ? (
                  <button
                    type="button"
                    title="Remove photo"
                    disabled={photoBusy}
                    onClick={() => void handleRemovePhoto()}
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-white bg-white text-slate-600 shadow-md transition hover:bg-red-50 hover:text-red-600 disabled:opacity-60"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="mt-10 h-9 rounded-lg border-slate-200 text-sm font-medium text-slate-700 hover:border-orange-200 hover:bg-orange-50 hover:text-[#f05a28] sm:mt-12"
              onClick={openEdit}
            >
              <Pencil className="mr-1.5 h-3.5 w-3.5" />
              Edit
            </Button>
          </div>

          <div className="mt-3 space-y-1">
            <h1 className="font-heading text-xl font-bold leading-tight text-slate-900 sm:text-2xl">
              {profileUser.full_name || "Your profile"}
            </h1>
            <p className="break-all text-sm leading-snug text-slate-600">{profileUser.email}</p>
            {profileUser.phone ? (
              <p className="text-sm text-slate-500">{profileUser.phone}</p>
            ) : (
              <button
                type="button"
                onClick={openEdit}
                className="cursor-pointer text-left text-sm font-medium text-[#f05a28] hover:underline"
              >
                Add a phone number for faster checkout
              </button>
            )}
          </div>

          <div className="mt-5 rounded-xl border border-orange-100 bg-orange-50/60 p-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white shadow-sm ring-1 ring-orange-100">
                <Crown className="h-5 w-5 text-amber-500" />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-base font-bold text-slate-900">{loyalty.tier_label}</p>
                  <Badge className="rounded-full border-0 bg-[#f05a28] px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-[#f05a28]">
                    <Gift className="mr-1 h-3 w-3" />
                    Rewards
                  </Badge>
                </div>
                <p className="text-sm text-slate-700">
                  <span className="font-semibold text-[#f05a28]">{loyalty.points.toLocaleString()}</span>
                  {" "}points available
                  {loyalty.lifetime_points_earned != null ? (
                    <span className="text-slate-500">
                      {" "}· {loyalty.lifetime_points_earned.toLocaleString()} lifetime
                    </span>
                  ) : null}
                </p>
                <p className="flex items-center gap-1 text-xs text-amber-700">
                  <Sparkles className="h-3.5 w-3.5 shrink-0" />
                  Keep ordering to level up
                </p>
              </div>
            </div>
            {loyalty.tier_perks && loyalty.tier_perks.length > 0 ? (
              <ul className="mt-3 flex flex-wrap gap-2">
                {loyalty.tier_perks.map((perk) => (
                  <li
                    key={perk}
                    className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-slate-600 ring-1 ring-orange-100"
                  >
                    {perk}
                  </li>
                ))}
              </ul>
            ) : null}
            <div className="mt-4 border-t border-orange-100 pt-3">
              <LoyaltyHistory embedded />
            </div>
          </div>
        </div>
      </section>

      <section
        id="saved-addresses"
        className="scroll-mt-24 rounded-3xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6"
      >
        <div className="mb-4 flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-50 text-[#f05a28]">
            <MapPin className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-heading text-base font-bold text-slate-900">Saved addresses</h2>
            <p className="text-xs text-slate-400">Used for delivery checkout</p>
          </div>
        </div>
        <AddressList />
      </section>

      <section
        id="saved-vehicles"
        className="scroll-mt-24 rounded-3xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6"
      >
        <div className="mb-4 flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
            <Car className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-heading text-base font-bold text-slate-900">My vehicles</h2>
            <p className="text-xs text-slate-400">For drive-through pickup</p>
          </div>
        </div>
        <VehicleList />
      </section>
    </div>
  );

  const panel =
    activeTab === "overview" ? (
      overviewPanel
    ) : activeTab === "orders" ? (
      <OrderHistory embedded />
    ) : activeTab === "support" ? (
      <SupportTickets embedded />
    ) : activeTab === "reservations" ? (
      <Reservations embedded />
    ) : activeTab === "saved" ? (
      <SavedRestaurants embedded />
    ) : activeTab === "reviews" ? (
      <MyReviews embedded />
    ) : (
      <Onboarding embedded />
    );

  return (
    <AppLayout>
      <div className="min-h-[calc(100vh-4rem)] bg-[radial-gradient(ellipse_at_top,_#fff7ed_0%,_#fff_45%,_#f8fafc_100%)]">
        <div className="mx-auto w-full max-w-[1480px] px-3 py-4 pb-24 sm:px-5 sm:py-6 lg:px-6 lg:py-7">
          <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(340px,380px)_minmax(0,1fr)] lg:items-start lg:gap-5 xl:gap-6">
            {/* Sidebar */}
            <aside className="lg:sticky lg:top-20 lg:self-start">
              <div className="overflow-hidden rounded-2xl border border-orange-100/80 bg-white shadow-[0_10px_40px_-12px_rgba(240,90,40,0.18)] ring-1 ring-black/[0.03]">
                <div className="relative overflow-hidden border-b border-orange-100/70 bg-gradient-to-br from-[#ff8a3d] via-[#f05a28] to-[#e8471a] px-4 py-5 text-white">
                  <div
                    className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full bg-white/15 blur-2xl"
                    aria-hidden
                  />
                  <div className="relative flex items-center gap-3.5">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white/20 text-lg font-bold ring-2 ring-white/40 shadow-lg backdrop-blur-sm">
                      {photoUrl ? (
                        <img src={photoUrl} alt="" className="h-full w-full object-cover" />
                      ) : (
                        initial
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-base font-bold leading-tight">
                        {profileUser.full_name || "Your profile"}
                      </p>
                      <p className="mt-1 inline-flex items-center gap-1 truncate rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-semibold text-white/95">
                        <Crown className="h-3 w-3 shrink-0 text-amber-200" />
                        {loyalty.tier_label}
                      </p>
                    </div>
                  </div>
                </div>

                <nav
                  className="flex gap-1.5 overflow-x-auto p-2.5 lg:flex-col lg:overflow-visible [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                  aria-label="Profile sections"
                >
                  {PROFILE_TABS.map(({ id, label, hint, icon: Icon, tone }) => {
                    const selected = activeTab === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setTab(id)}
                        className={cn(
                          "group relative flex min-w-[10.5rem] shrink-0 items-center gap-3 rounded-xl px-3 py-3 text-left transition-all duration-200 ease-out lg:min-w-0 lg:w-full",
                          selected
                            ? "bg-[#f05a28] text-white shadow-md shadow-orange-500/25"
                            : "text-slate-700 hover:-translate-y-0.5 hover:bg-orange-50 hover:text-[#f05a28] hover:shadow-sm",
                        )}
                      >
                        {selected ? (
                          <span
                            className="absolute left-0 top-1/2 hidden h-8 w-1 -translate-y-1/2 rounded-r-full bg-white/90 lg:block"
                            aria-hidden
                          />
                        ) : null}
                        <span
                          className={cn(
                            "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105",
                            selected ? "bg-white/20 text-white" : tone,
                          )}
                        >
                          <Icon className="h-4.5 w-4.5 h-[1.125rem] w-[1.125rem]" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold leading-tight">{label}</span>
                          <span
                            className={cn(
                              "mt-0.5 block text-[11px] leading-snug",
                              selected ? "text-white/85" : "text-slate-500 group-hover:text-[#f05a28]/80",
                            )}
                          >
                            {hint}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </nav>

                <div className="border-t border-slate-100 p-2.5">
                  <button
                    type="button"
                    className="flex w-full items-center justify-center gap-2 rounded-xl px-3 py-3 text-sm font-semibold text-red-600 transition hover:bg-red-50 active:scale-[0.98]"
                    onClick={() => void handleLogout()}
                  >
                    <LogOut className="h-4 w-4" />
                    Log out
                  </button>
                </div>
              </div>
            </aside>

            {/* Right content */}
            <main className="min-w-0 overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-4 shadow-[0_12px_40px_-16px_rgba(15,23,42,0.18)] sm:p-6 lg:min-h-[calc(100vh-7.5rem)] lg:p-7">
              {panel}
            </main>
          </div>
        </div>
      </div>

      <Dialog
        open={editOpen}
        onOpenChange={(open) => {
          setEditOpen(open);
          if (!open) {
            setFormErrors({});
            setTouched({});
          }
        }}
      >
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <User className="h-5 w-5 text-[#f05a28]" />
              Edit profile
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="full_name">
                Full name <span className="text-red-500">*</span>
              </Label>
              <Input
                id="full_name"
                className={cn("rounded-xl", showError("full_name") && "border-red-400 focus-visible:ring-red-200")}
                value={profileForm.full_name}
                aria-invalid={Boolean(showError("full_name"))}
                onChange={(e) => setField("full_name", e.target.value)}
                onBlur={() => handleBlur("full_name")}
              />
              {showError("full_name") ? (
                <p className="text-xs text-red-600">{showError("full_name")}</p>
              ) : null}
            </div>
            <div className="space-y-2">
              <Label htmlFor="phone">Phone</Label>
              <Input
                id="phone"
                className={cn("rounded-xl", showError("phone") && "border-red-400 focus-visible:ring-red-200")}
                value={profileForm.phone}
                inputMode="numeric"
                maxLength={10}
                placeholder="10-digit mobile"
                aria-invalid={Boolean(showError("phone"))}
                onChange={(e) =>
                  setField("phone", normalizeIndianMobileDigits(e.target.value).slice(0, 10))
                }
                onBlur={() => handleBlur("phone")}
              />
              {showError("phone") ? (
                <p className="text-xs text-red-600">{showError("phone")}</p>
              ) : (
                <p className="text-xs text-muted-foreground">Optional. Indian mobile starting with 6–9.</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="date_of_birth">Date of birth</Label>
              <Input
                id="date_of_birth"
                type="date"
                className={cn(
                  "rounded-xl",
                  showError("date_of_birth") && "border-red-400 focus-visible:ring-red-200",
                )}
                value={profileForm.date_of_birth}
                min={minDobInputDate()}
                max={maxDobInputDate()}
                aria-invalid={Boolean(showError("date_of_birth"))}
                onChange={(e) => setField("date_of_birth", e.target.value)}
                onBlur={() => handleBlur("date_of_birth")}
              />
              {showError("date_of_birth") ? (
                <p className="text-xs text-red-600">{showError("date_of_birth")}</p>
              ) : (
                <p className="text-xs text-muted-foreground">Optional. Used for birthday loyalty rewards.</p>
              )}
            </div>
            <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-500">
              Email: <span className="font-medium text-slate-700">{profileUser.email}</span>
            </p>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" className="rounded-xl" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button
              className="rounded-xl bg-[#f05a28] hover:bg-[#d94f21]"
              onClick={() => void handleSaveProfile()}
              disabled={saving}
            >
              {saving ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving…
                </>
              ) : (
                "Save changes"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
};

export default Profile;
