import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Star, Upload } from "lucide-react";
import { toast } from "sonner";

import PanelLayout from "@/components/panel/PanelLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { profileSeed } from "@/data/deliveryAgentMockData";

const EditableField = ({
  label,
  value,
  editing,
  onStart,
  onChange,
}: {
  label: string;
  value: string;
  editing: boolean;
  onStart: () => void;
  onChange: (next: string) => void;
}) => {
  return (
    <button type="button" onClick={onStart} className="w-full text-left">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <AnimatePresence mode="wait">
        {editing ? (
          <motion.div key="input" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}>
            <Input value={value} onChange={(event) => onChange(event.target.value)} className="mt-1 h-11 rounded-xl border-slate-200 bg-white focus:border-orange-200 focus:ring-orange-100" />
          </motion.div>
        ) : (
          <motion.p key="text" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="mt-1 rounded-xl border border-transparent px-3 py-2 text-sm font-medium text-slate-800 transition-all duration-300 hover:border-orange-100 hover:bg-orange-50/40">
            {value}
          </motion.p>
        )}
      </AnimatePresence>
    </button>
  );
};

const DeliveryAgentProfile = () => {
  const [name, setName] = useState(profileSeed.name);
  const [email, setEmail] = useState(profileSeed.email);
  const [phone, setPhone] = useState(profileSeed.phone);
  const [vehicleType, setVehicleType] = useState(profileSeed.vehicleType);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [rating, setRating] = useState(profileSeed.rating);
  const [avatarPulse, setAvatarPulse] = useState(false);

  const save = () => {
    setSaving(true);
    window.setTimeout(() => {
      setSaving(false);
      setEditingKey(null);
      toast.success("Profile saved");
    }, 900);
  };

  const stars = Array.from({ length: 5 }, (_, index) => index < Math.round(rating));

  return (
    <PanelLayout role="delivery_agent" brand="ReserveBites" profileName="Driver">
      <div className="space-y-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Profile</p>
          <h2 className="mt-1 text-2xl font-semibold text-slate-800">Your delivery profile</h2>
        </div>

        <div className="grid gap-4 xl:grid-cols-[1fr_0.8fr]">
          <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-orange-100 hover:shadow-md">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <button
                type="button"
                onClick={() => {
                  setAvatarPulse(true);
                  toast.success("Avatar updated");
                  window.setTimeout(() => setAvatarPulse(false), 500);
                }}
                className="group relative grid h-24 w-24 place-items-center overflow-hidden rounded-full border border-orange-100 bg-orange-50 ring-4 ring-orange-50 transition-all duration-300 hover:scale-[1.02]"
              >
                <motion.div animate={avatarPulse ? { scale: [1, 1.08, 1] } : { scale: 1 }} transition={{ duration: 0.4 }} className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(249,115,22,0.12),transparent_50%)]" />
                <Upload className="relative z-10 h-6 w-6 text-orange-500" />
                <span className="absolute inset-x-0 bottom-0 bg-black/40 px-2 py-1 text-[10px] font-semibold text-white opacity-0 transition-opacity duration-300 group-hover:opacity-100">
                  Tap to change
                </span>
              </button>

              <div className="flex-1">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Aarav Patel</p>
                <div className="mt-2 inline-flex items-center gap-1 rounded-full border border-orange-100 bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-500">
                  <Star className="h-3.5 w-3.5 fill-orange-400 text-orange-400" /> {rating.toFixed(1)} rating
                </div>
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  <EditableField label="Name" value={name} editing={editingKey === "name"} onStart={() => setEditingKey("name")} onChange={setName} />
                  <EditableField label="Email" value={email} editing={editingKey === "email"} onStart={() => setEditingKey("email")} onChange={setEmail} />
                  <EditableField label="Phone" value={phone} editing={editingKey === "phone"} onStart={() => setEditingKey("phone")} onChange={setPhone} />
                  <EditableField label="Vehicle Type" value={vehicleType} editing={editingKey === "vehicle"} onStart={() => setEditingKey("vehicle")} onChange={setVehicleType} />
                </div>
              </div>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              {[
                { label: "Total Deliveries", value: profileSeed.totalDeliveries.toLocaleString() },
                { label: "Active Since", value: profileSeed.activeSince },
                { label: "Success Rate", value: `${profileSeed.successRate}%` },
              ].map((item) => (
                <div key={item.label} className="rounded-2xl border border-slate-100 bg-slate-50 p-3 shadow-sm">
                  <p className="text-xs text-slate-400">{item.label}</p>
                  <p className="mt-1 text-lg font-bold text-slate-800">{item.value}</p>
                </div>
              ))}
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              <Button className="rounded-2xl bg-orange-500 text-white shadow-sm transition-all duration-300 hover:scale-[1.01] hover:bg-orange-600 hover:shadow-md active:scale-[0.98]" onClick={save} disabled={saving}>
                {saving ? <span className="inline-flex items-center gap-2"><span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" /> Saving...</span> : <span className="inline-flex items-center gap-2"><Check className="h-4 w-4" /> Save Profile</span>}
              </Button>
              <Button variant="outline" className="rounded-2xl border-slate-200 bg-white transition-all duration-300 hover:border-orange-200 hover:bg-orange-50" onClick={() => setRating((prev) => Math.min(5, prev + 0.1))}>
                Improve Rating
              </Button>
            </div>
          </div>

          <div className="space-y-4 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-orange-100 hover:shadow-md">
            <div>
              <p className="text-sm font-semibold text-slate-800">Performance</p>
              <div className="mt-3 space-y-3">
                {[
                  { label: "Last 7 days", value: "98% on-time" },
                  { label: "Cancellation rate", value: "0.4%" },
                  { label: "Avg customer rating", value: rating.toFixed(1) },
                ].map((item) => (
                  <div key={item.label} className="rounded-2xl border border-slate-100 bg-slate-50 p-3 shadow-sm">
                    <p className="text-xs text-slate-400">{item.label}</p>
                    <p className="mt-1 text-base font-bold text-slate-800">{item.value}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-dashed border-orange-100 bg-orange-50/60 p-4 text-sm text-slate-600">
              <p className="font-semibold text-slate-800">Tip</p>
              <p className="mt-1">Tap any field to edit inline. Mobile uses larger touch targets and keeps the experience lightweight.
              </p>
            </div>
          </div>
        </div>
      </div>
    </PanelLayout>
  );
};

export default DeliveryAgentProfile;
