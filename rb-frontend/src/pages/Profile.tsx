import { useCallback, useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import {
  CalendarCheck,
  Car,
  ChevronRight,
  Crown,
  Gift,
  Headset,
  Heart,
  Loader2,
  LogOut,
  MapPin,
  ReceiptText,
  Settings,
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
import { profileApi } from "@/lib/profileApi";
import type { ProfileResponse } from "@/types/profile";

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
      await logout('/');
    toast.success("Logged out");
  };

  if (authLoading) {
    return (
      <AppLayout>
        <div className="flex min-h-[50vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </AppLayout>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  if (loading || !profile) {
    return (
      <AppLayout>
        <div className="flex min-h-[50vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </AppLayout>
    );
  }

  const { user: profileUser, loyalty } = profile;

  return (
    <AppLayout>
      <div className="container max-w-lg py-4">
        <div className="mb-4 rounded-2xl border bg-card p-6">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-full gradient-primary">
              <User className="h-8 w-8 text-primary-foreground" />
            </div>
            <div className="flex-1">
              <h1 className="text-xl font-heading font-bold">{profileUser.full_name}</h1>
              <p className="text-sm text-muted-foreground">{profileUser.email}</p>
              {profileUser.phone ? (
                <p className="text-xs text-muted-foreground">{profileUser.phone}</p>
              ) : null}
            </div>
            <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
              Edit
            </Button>
          </div>

          <div className="mt-4 flex items-center gap-3 rounded-xl gradient-warm p-4">
            <Crown className="h-8 w-8 text-secondary" />
            <div className="flex-1">
              <p className="text-sm font-heading font-bold">{loyalty.tier_label}</p>
              <p className="text-xs text-muted-foreground">
                {loyalty.points.toLocaleString()} points available
              </p>
              {loyalty.lifetime_points_earned != null ? (
                <p className="text-xs text-muted-foreground">
                  {loyalty.lifetime_points_earned.toLocaleString()} lifetime points earned
                </p>
              ) : null}
              {loyalty.tier_perks && loyalty.tier_perks.length > 0 ? (
                <ul className="mt-2 space-y-0.5 text-xs text-muted-foreground">
                  {loyalty.tier_perks.map((perk) => (
                    <li key={perk}>• {perk}</li>
                  ))}
                </ul>
              ) : null}
            </div>
            <Badge className="gradient-primary border-0 text-primary-foreground">
              <Gift className="mr-1 h-3 w-3" /> Rewards
            </Badge>
          </div>

          <LoyaltyHistory />
        </div>

        <div id="saved-addresses" className="mb-4 rounded-2xl border bg-card p-4">
          <h3 className="mb-3 flex items-center gap-2 font-heading text-sm font-semibold">
            <MapPin className="h-4 w-4 text-primary" /> Saved Addresses
          </h3>
          <AddressList />
        </div>

        <div id="saved-vehicles" className="mb-4 rounded-2xl border bg-card p-4">
          <h3 className="mb-3 flex items-center gap-2 font-heading text-sm font-semibold">
            <Car className="h-4 w-4 text-primary" /> My Vehicles
          </h3>
          <VehicleList />
        </div>

        <div className="divide-y rounded-2xl border bg-card">
          {[
            { icon: ReceiptText, label: "My Orders", to: "/orders" },
            { icon: Headset, label: "Support Tickets", to: "/support-tickets" },
            { icon: CalendarCheck, label: "My Reservations", to: "/reservations" },
            { icon: Heart, label: "Saved Restaurants", to: "/saved" },
            { icon: Star, label: "My Reviews", to: "/reviews" },
            { icon: Settings, label: "Preferences", to: "/onboarding" },
          ].map(({ icon: Icon, label, to }) => (
            <Link
              key={label}
              to={to}
              className="flex items-center gap-3 p-4 transition-colors hover:bg-muted/50"
            >
              <Icon className="h-5 w-5 text-muted-foreground" />
              <span className="flex-1 text-sm font-medium">{label}</span>
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </Link>
          ))}
          <button
            type="button"
            className="flex w-full items-center gap-3 p-4 text-destructive transition-colors hover:bg-destructive/5"
            onClick={() => void handleLogout()}
          >
            <LogOut className="h-5 w-5" />
            <span className="text-sm font-medium">Log Out</span>
          </button>
        </div>
      </div>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Edit Profile</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="full_name">Full Name</Label>
              <Input
                id="full_name"
                value={profileForm.full_name}
                onChange={(e) => setProfileForm((prev) => ({ ...prev, full_name: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="phone">Phone</Label>
              <Input
                id="phone"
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
                value={profileForm.date_of_birth}
                onChange={(e) => setProfileForm((prev) => ({ ...prev, date_of_birth: e.target.value }))}
              />
              <p className="text-xs text-muted-foreground">Used for birthday loyalty rewards.</p>
            </div>
            <p className="text-xs text-muted-foreground">Email: {profileUser.email}</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void handleSaveProfile()} disabled={saving}>
              {saving ? "Saving..." : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </AppLayout>
  );
};

export default Profile;
