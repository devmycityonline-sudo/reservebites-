import { format } from "date-fns";
import { Loader2, MapPin, Star, Bike, Phone, Mail, CreditCard } from "lucide-react";

import DeliveryAgentPanelLayout from "@/components/panel/DeliveryAgentPanelLayout";
import { useDeliveryAgentPanelData } from "@/hooks/useDeliveryAgentPanelData";
import { cn } from "@/lib/utils";
import { formatVehicleType } from "@/utils/deliveryAgentOrders";

const InfoRow = ({ label, value }: { label: string; value?: string | null }) => (
  <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3 shadow-sm">
    <p className="text-xs text-slate-400">{label}</p>
    <p className="mt-1 text-sm font-semibold text-slate-800">{value || '—'}</p>
  </div>
);

const DeliveryAgentProfile = () => {
  const { profile, orders, loading } = useDeliveryAgentPanelData();

  const rating = profile ? parseFloat(profile.rating || '0') : 0;
  const completedOrders = orders.filter((o) => ['delivered', 'completed'].includes(o.status)).length;
  const successRate = orders.length
    ? Math.round((completedOrders / orders.length) * 100)
    : profile?.total_deliveries
      ? 100
      : 0;

  return (
    <DeliveryAgentPanelLayout>
      <div className="space-y-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Profile</p>
          <h2 className="mt-1 text-2xl font-semibold text-slate-800">Your delivery profile</h2>
        </div>

        {loading ? (
          <div className="flex min-h-[40vh] items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
          </div>
        ) : profile ? (
          <div className="grid gap-4 xl:grid-cols-[1fr_0.8fr]">
            <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-start gap-4">
                <div className="grid h-24 w-24 place-items-center overflow-hidden rounded-full border border-orange-100 bg-orange-50 text-2xl font-bold text-orange-500">
                  {(profile.full_name || 'P').charAt(0).toUpperCase()}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-xl font-bold text-slate-800">{profile.full_name}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full border border-orange-100 bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-500">
                      <Star className="h-3.5 w-3.5 fill-orange-400 text-orange-400" />
                      {rating.toFixed(1)} rating
                    </span>
                    <span
                      className={cn(
                        'rounded-full px-3 py-1 text-xs font-semibold',
                        profile.is_online ? 'bg-green-50 text-green-700' : 'bg-slate-100 text-slate-600',
                      )}
                    >
                      {profile.is_online ? '● Online' : 'Offline'}
                    </span>
                    <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold capitalize text-emerald-700">
                      {profile.approval_status}
                    </span>
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <InfoRow label="Email" value={profile.email} />
                    <InfoRow label="Phone" value={profile.phone} />
                    <InfoRow label="Vehicle" value={`${formatVehicleType(profile.vehicle_type)} — ${profile.vehicle_number || '—'}`} />
                    <InfoRow label="City" value={profile.city} />
                  </div>
                </div>
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3 shadow-sm">
                  <p className="text-xs text-slate-400">Total Deliveries</p>
                  <p className="mt-1 text-lg font-bold text-slate-800">
                    {Math.max(profile.total_deliveries, completedOrders).toLocaleString()}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3 shadow-sm">
                  <p className="text-xs text-slate-400">Active Since</p>
                  <p className="mt-1 text-lg font-bold text-slate-800">
                    {profile.approved_at
                      ? format(new Date(profile.approved_at), 'dd MMM yyyy')
                      : format(new Date(profile.created_at), 'dd MMM yyyy')}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3 shadow-sm">
                  <p className="text-xs text-slate-400">Completion Rate</p>
                  <p className="mt-1 text-lg font-bold text-slate-800">{successRate}%</p>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
                <p className="mb-3 text-sm font-semibold text-slate-800">Work zones</p>
                <div className="flex items-start gap-2 text-sm text-slate-600">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-orange-500" />
                  <p>{profile.areas?.length ? profile.areas.join(', ') : profile.city || '—'}</p>
                </div>
                <p className="mt-2 text-xs capitalize text-slate-500">
                  Availability: {profile.availability?.replace(/_/g, ' ') || '—'}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
                <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-800">
                  <CreditCard className="h-4 w-4 text-orange-500" />
                  Bank details
                </p>
                <div className="space-y-2 text-sm text-slate-600">
                  <p><span className="font-medium text-slate-800">Holder:</span> {profile.account_holder_name || '—'}</p>
                  <p><span className="font-medium text-slate-800">Account:</span> {profile.account_number ? `••••${profile.account_number.slice(-4)}` : '—'}</p>
                  <p><span className="font-medium text-slate-800">IFSC:</span> {profile.ifsc_code || '—'}</p>
                  <p><span className="font-medium text-slate-800">Bank:</span> {profile.bank_name || '—'}</p>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
                <p className="mb-3 text-sm font-semibold text-slate-800">Documents on file</p>
                <div className="grid gap-2 text-sm text-slate-600">
                  <p className="inline-flex items-center gap-2"><Bike className="h-4 w-4 text-orange-500" /> License: {profile.driving_license_number || '—'}</p>
                  <p className="inline-flex items-center gap-2"><Mail className="h-4 w-4 text-orange-500" /> PAN: {profile.pan_number || '—'}</p>
                  <p className="inline-flex items-center gap-2"><Phone className="h-4 w-4 text-orange-500" /> Aadhar: {profile.aadhar_number ? `••••${profile.aadhar_number.slice(-4)}` : '—'}</p>
                </div>
              </div>

              <div className="rounded-2xl border border-dashed border-orange-100 bg-orange-50/60 p-4 text-sm text-slate-600">
                <p className="font-semibold text-slate-800">Need to update details?</p>
                <p className="mt-1">
                  Contact support if your documents or bank details change. Rejected applications can be edited from the partner dashboard.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            Could not load your profile.
          </div>
        )}
      </div>
    </DeliveryAgentPanelLayout>
  );
};

export default DeliveryAgentProfile;
