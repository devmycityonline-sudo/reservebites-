import { useEffect, useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Mail, MapPin, Phone, ShieldCheck, UserCircle2 } from "lucide-react";
import { toast } from "sonner";

import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/context/AuthContext";
import { patchStoredAdminUser } from "@/lib/auth";
import { adminPlatformApi } from "@/services/adminPlatformService";

const InfoRow = ({ label, value }: { label: string; value?: string | null }) => (
  <div className="rounded-xl border border-slate-100 bg-slate-50/80 px-4 py-3">
    <p className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</p>
    <p className="mt-1 text-sm font-semibold text-slate-800">{value || "—"}</p>
  </div>
);

const SectionCard = ({
  title,
  description,
  icon: Icon,
  children,
}: {
  title: string;
  description?: string;
  icon?: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) => (
  <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
    <div className="mb-4 flex items-start gap-3">
      {Icon ? (
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-50">
          <Icon className="h-4 w-4 text-orange-600" />
        </div>
      ) : null}
      <div>
        <h3 className="text-sm font-bold text-slate-900">{title}</h3>
        {description ? <p className="mt-0.5 text-xs text-slate-500">{description}</p> : null}
      </div>
    </div>
    {children}
  </section>
);

const AdminProfile = () => {
  const queryClient = useQueryClient();
  const { setUser } = useAuth();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");

  const { data: profile, isLoading } = useQuery({
    queryKey: ["admin-profile"],
    queryFn: async () => {
      const { data } = await adminPlatformApi.profileMe();
      return data;
    },
  });

  useEffect(() => {
    if (!profile) return;
    setFullName(profile.full_name);
    setPhone(profile.phone || "");
  }, [profile]);

  const isDirty = useMemo(() => {
    if (!profile) return false;
    return fullName.trim() !== profile.full_name || (phone.trim() || "") !== (profile.phone || "");
  }, [fullName, phone, profile]);

  const saveMutation = useMutation({
    mutationFn: () =>
      adminPlatformApi.updateProfileMe({
        full_name: fullName.trim(),
        phone: phone.trim(),
      }),
    onSuccess: (res) => {
      queryClient.setQueryData(["admin-profile"], res.data);
      const updated = patchStoredAdminUser({
        full_name: res.data.full_name,
        phone: res.data.phone,
      });
      if (updated) setUser(updated);
      toast.success("Profile updated");
    },
    onError: () => toast.error("Failed to update profile"),
  });

  const joinedLabel = profile?.created_at
    ? format(parseISO(profile.created_at), "dd MMM yyyy")
    : "—";

  const coverageSummary = useMemo(() => {
    if (!profile?.area_coverage) return null;
    const { states, cities, areas } = profile.area_coverage;
    const parts = [
      states.length ? `${states.length} state${states.length === 1 ? "" : "s"}` : null,
      cities.length ? `${cities.length} cit${cities.length === 1 ? "y" : "ies"}` : null,
      areas.length ? `${areas.length} area${areas.length === 1 ? "" : "s"}` : null,
    ].filter(Boolean);
    return parts.length ? parts.join(" · ") : "No regions assigned";
  }, [profile?.area_coverage]);

  if (isLoading) {
    return (
      <AdminPanelLayout>
        <div className="flex min-h-[40vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
        </div>
      </AdminPanelLayout>
    );
  }

  if (!profile) {
    return (
      <AdminPanelLayout>
        <div className="rounded-2xl border border-red-100 bg-red-50 p-6 text-sm text-red-700">
          Unable to load your admin profile.
        </div>
      </AdminPanelLayout>
    );
  }

  return (
    <AdminPanelLayout>
      <div className="space-y-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Account</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Admin profile</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage your display name and contact details for the ReserveBites admin panel.
          </p>
        </div>

        <div className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
          <div className="space-y-4">
            <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-start gap-4">
                <div className="grid h-20 w-20 place-items-center rounded-2xl bg-orange-50 text-2xl font-bold text-orange-600">
                  {(profile.full_name || "A").charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xl font-bold text-slate-900">{profile.full_name}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <span className="rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-700">
                      {profile.role_label}
                    </span>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        profile.is_active ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"
                      }`}
                    >
                      {profile.is_active ? "Active" : "Inactive"}
                    </span>
                  </div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <InfoRow label="Email" value={profile.email} />
                    <InfoRow label="Username" value={profile.username} />
                    <InfoRow label="Sign-in method" value={profile.auth_provider_label} />
                    <InfoRow label="Member since" value={joinedLabel} />
                  </div>
                </div>
              </div>
            </section>

            <SectionCard
              title="Edit profile"
              description="Your email is used for OTP sign-in and cannot be changed here."
              icon={UserCircle2}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="admin-full-name">Full name</Label>
                  <Input
                    id="admin-full-name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Your display name"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="admin-phone">Phone</Label>
                  <Input
                    id="admin-phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                  />
                </div>
              </div>
              <div className="mt-4 flex justify-end">
                <Button
                  className="rounded-xl bg-orange-500 text-white hover:bg-orange-600"
                  disabled={!isDirty || saveMutation.isPending || !fullName.trim()}
                  onClick={() => saveMutation.mutate()}
                >
                  {saveMutation.isPending ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Saving…
                    </>
                  ) : (
                    "Save changes"
                  )}
                </Button>
              </div>
            </SectionCard>
          </div>

          <div className="space-y-4">
            {profile.area_coverage ? (
              <SectionCard
                title="Assigned coverage"
                description="Restaurants in these regions are routed to you for review."
                icon={MapPin}
              >
                <p className="mb-3 text-sm font-medium text-slate-700">{coverageSummary}</p>
                {profile.area_coverage.states.length > 0 ? (
                  <div className="mb-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">States</p>
                    <p className="mt-1 text-sm text-slate-700">{profile.area_coverage.states.join(", ")}</p>
                  </div>
                ) : null}
                {profile.area_coverage.cities.length > 0 ? (
                  <div className="mb-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Cities</p>
                    <p className="mt-1 text-sm text-slate-700">{profile.area_coverage.cities.join(", ")}</p>
                  </div>
                ) : null}
                {profile.area_coverage.areas.length > 0 ? (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Areas</p>
                    <p className="mt-1 text-sm text-slate-700">{profile.area_coverage.areas.join(", ")}</p>
                  </div>
                ) : null}
              </SectionCard>
            ) : null}

            <SectionCard
              title="Access & permissions"
              description={
                profile.is_super_admin
                  ? "Super admins have full platform access."
                  : "Permissions granted to your area admin account."
              }
              icon={ShieldCheck}
            >
              {profile.is_super_admin ? (
                <p className="text-sm text-slate-600">All platform permissions are enabled for your account.</p>
              ) : profile.permissions.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {profile.permissions.map((permission) => (
                    <span
                      key={permission}
                      className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600"
                    >
                      {permission.replace(/\./g, " · ")}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-500">No extra permissions assigned.</p>
              )}
            </SectionCard>

            <SectionCard title="Contact" icon={Mail}>
              <div className="space-y-3 text-sm text-slate-600">
                <p className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-orange-500" />
                  {profile.email || "—"}
                </p>
                <p className="flex items-center gap-2">
                  <Phone className="h-4 w-4 text-orange-500" />
                  {profile.phone || "No phone added"}
                </p>
              </div>
            </SectionCard>
          </div>
        </div>
      </div>
    </AdminPanelLayout>
  );
};

export default AdminProfile;
