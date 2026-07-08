import { useCallback, useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import {
  CalendarCheck,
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
import { cn } from "@/lib/utils";
import { profileApi } from "@/lib/profileApi";
import type { ProfileResponse } from "@/types/profile";

const QUICK_LINKS = [
  { icon: ReceiptText, label: "My Orders", hint: "Track & reorder", to: "/orders", tone: "bg-orange-50 text-[#f05a28]" },
  { icon: Headset, label: "Support", hint: "Tickets & help", to: "/support-tickets", tone: "bg-sky-50 text-sky-600" },
  { icon: CalendarCheck, label: "Reservations", hint: "Upcoming bookings", to: "/reservations", tone: "bg-violet-50 text-violet-600" },
  { icon: Heart, label: "Saved", hint: "Favorite places", to: "/saved", tone: "bg-rose-50 text-rose-600" },
  { icon: Star, label: "Reviews", hint: "Your ratings", to: "/reviews", tone: "bg-amber-50 text-amber-600" },
  { icon: Settings, label: "Preferences", hint: "Food & alerts", to: "/onboarding", tone: "bg-slate-100 text-slate-600" },
] as const;

const Profile = () => {
  const { isAuthenticated, isLoading: authLoading, logout, setUser } = useAuth();
  const [profile, setProfile] = useState<ProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [profileForm, setProfileForm] = useState({ full_name: "", phone: "", date_of_birth: "" });

  const loadProfile = useCallback(async () => {
    setLoading(true);
    try {
      const data = await profileApi.get();
      setProfile(data);
      setProfileForm({
        full_name: data.user.full_name,
        phone: data.user.phone || "",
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
      document.getElementById("saved-addresses")?.scrollIntoView({ behavior: "smooth" });
    }
  }, [loading]);

  const handleSaveProfile = async () => {
    setSaving(true);
    try {
      const data = await profileApi.update({
        ...profileForm,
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
    } catch {
      toast.error("Failed to update profile");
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

  return (
    <AppLayout>
      <div className="min-h-[calc(100vh-4rem)] bg-gradient-to-b from-orange-50/70 via-white to-slate-50">
        <div className="container max-w-3xl px-4 py-6 pb-24 sm:py-8">
          {/* Hero — identity on white so fonts stay readable */}
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="h-16 bg-gradient-to-r from-[#ff7a18] via-[#f05a28] to-[#e8471a] sm:h-20" />
            <div className="px-4 pb-5 sm:px-6 sm:pb-6">
              <div className="-mt-8 flex items-start justify-between gap-3 sm:-mt-10">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-[3px] border-white bg-gradient-to-br from-[#ff8a3d] to-[#e8471a] text-2xl font-bold text-white shadow-md sm:h-20 sm:w-20 sm:text-3xl">
                  {initial}
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-10 h-9 rounded-lg border-slate-200 text-sm font-medium text-slate-700 hover:border-orange-200 hover:bg-orange-50 hover:text-[#f05a28] sm:mt-12"
                  onClick={() => setEditOpen(true)}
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
                  <p className="text-sm font-medium text-[#f05a28]">Add a phone number for faster checkout</p>
                )}
              </div>

              {/* Loyalty */}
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

          {/* Quick links */}
          <section className="mt-6">
            <h2 className="mb-3 px-0.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Quick access
            </h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {QUICK_LINKS.map(({ icon: Icon, label, hint, to, tone }) => (
                <Link
                  key={to}
                  to={to}
                  className="group rounded-xl border border-slate-200 bg-white p-3.5 transition hover:border-orange-200 hover:shadow-sm"
                >
                  <div className={cn("mb-2.5 flex h-9 w-9 items-center justify-center rounded-lg", tone)}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <p className="text-sm font-semibold leading-tight text-slate-900 group-hover:text-[#f05a28]">{label}</p>
                  <p className="mt-1 text-xs leading-snug text-slate-500">{hint}</p>
                </Link>
              ))}
            </div>
          </section>

          {/* Addresses */}
          <section
            id="saved-addresses"
            className="mt-6 scroll-mt-24 rounded-3xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6"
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

          {/* Vehicles */}
          <section
            id="saved-vehicles"
            className="mt-6 scroll-mt-24 rounded-3xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6"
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

          <button
            type="button"
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl border border-red-100 bg-white px-4 py-3.5 text-sm font-semibold text-red-600 shadow-sm transition hover:bg-red-50"
            onClick={() => void handleLogout()}
          >
            <LogOut className="h-4 w-4" />
            Log out
          </button>
        </div>
      </div>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <User className="h-5 w-5 text-[#f05a28]" />
              Edit profile
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="full_name">Full name</Label>
              <Input
                id="full_name"
                className="rounded-xl"
                value={profileForm.full_name}
                onChange={(e) => setProfileForm((prev) => ({ ...prev, full_name: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="phone">Phone</Label>
              <Input
                id="phone"
                className="rounded-xl"
                value={profileForm.phone}
                onChange={(e) => setProfileForm((prev) => ({ ...prev, phone: e.target.value }))}
                placeholder="+91 9876543210"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="date_of_birth">Date of birth</Label>
              <Input
                id="date_of_birth"
                type="date"
                className="rounded-xl"
                value={profileForm.date_of_birth}
                onChange={(e) => setProfileForm((prev) => ({ ...prev, date_of_birth: e.target.value }))}
              />
              <p className="text-xs text-muted-foreground">Used for birthday loyalty rewards.</p>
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
