import { useMemo, useState } from "react";
import { CalendarDays, ChevronRight, Clock3, Mail, MapPin, Plus, Search, ShieldCheck, Star, UserCircle2 } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";

import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import StatusPill from "@/components/panel/StatusPill";

const staffSeed = [
  { id: "ST-201", name: "Aditi Shah", role: "Manager", shift: "10:00 AM - 7:00 PM", branch: "MG Road", email: "aditi@reservebites.com", rating: 4.9, status: "active" },
  { id: "ST-202", name: "Rahul Mehta", role: "Chef", shift: "12:00 PM - 10:00 PM", branch: "Kitchen", email: "rahul@reservebites.com", rating: 4.8, status: "active" },
  { id: "ST-203", name: "Neha Patel", role: "Supervisor", shift: "8:00 AM - 5:00 PM", branch: "Patio", email: "neha@reservebites.com", rating: 4.7, status: "on leave" },
  { id: "ST-204", name: "Arjun Rao", role: "Waiter", shift: "4:00 PM - 1:00 AM", branch: "Floor", email: "arjun@reservebites.com", rating: 4.6, status: "active" },
  { id: "ST-205", name: "Isha Khan", role: "Cashier", shift: "11:00 AM - 8:00 PM", branch: "Front Desk", email: "isha@reservebites.com", rating: 4.5, status: "training" },
];

const OwnerStaffManagement = () => {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<(typeof staffSeed)[number] | null>(staffSeed[0]);
  const [isInviteOpen, setIsInviteOpen] = useState(false);

  const staff = useMemo(
    () =>
      staffSeed.filter((member) => {
        const search = query.trim().toLowerCase();
        if (!search) return true;
        return [member.name, member.role, member.branch, member.email].some((field) => field.toLowerCase().includes(search));
      }),
    [query],
  );

  return (
    <OwnerPanelLayout>
      <motion.div className="space-y-6" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-800">Staff Management</h1>
            <p className="mt-1 text-sm text-slate-500">Coordinate shifts, roles, and performance across your floor team.</p>
          </div>
          <Button className="rounded-xl bg-orange-500 text-white transition-all duration-300 hover:scale-[1.02] hover:bg-orange-600 active:scale-[0.98]" onClick={() => setIsInviteOpen(true)}>
            <Plus className="mr-1 h-4 w-4" /> Invite Staff
          </Button>
        </div>

        <div className="grid gap-4 xl:grid-cols-[1fr_330px]">
          <div className="space-y-4 rounded-2xl bg-white p-4 shadow-sm">
            <div className="relative max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search staff, role, branch, email..." className="h-11 rounded-xl border-slate-200 pl-10" />
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {staff.map((member) => (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => setSelected(member)}
                  className="rounded-2xl border border-slate-100 bg-gradient-to-br from-white to-orange-50/40 p-4 text-left transition-all duration-300 hover:-translate-y-1 hover:border-orange-200 hover:shadow-lg"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-slate-800">{member.name}</p>
                      <p className="text-xs text-slate-500">{member.role} • {member.branch}</p>
                    </div>
                    <UserCircle2 className="h-9 w-9 text-orange-500" />
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <StatusPill label={member.status} tone={member.status === "active" ? "green" : member.status === "training" ? "amber" : "slate"} />
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500"><Star className="h-3.5 w-3.5 text-amber-500" /> {member.rating}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4 rounded-2xl bg-white p-4 shadow-sm">
            <h2 className="text-lg font-bold text-slate-800">Team Snapshot</h2>
            {selected ? (
              <div className="space-y-4 text-sm text-slate-600">
                <div>
                  <p className="text-xs uppercase tracking-wide text-slate-400">Selected member</p>
                  <p className="mt-1 text-xl font-bold text-slate-800">{selected.name}</p>
                  <p className="text-sm text-slate-500">{selected.role}</p>
                </div>

                <div className="space-y-2 rounded-xl bg-slate-50 p-3">
                  <p className="inline-flex items-center gap-2"><Mail className="h-4 w-4 text-orange-500" /> {selected.email}</p>
                  <p className="inline-flex items-center gap-2"><MapPin className="h-4 w-4 text-orange-500" /> {selected.branch}</p>
                  <p className="inline-flex items-center gap-2"><Clock3 className="h-4 w-4 text-orange-500" /> {selected.shift}</p>
                  <p className="inline-flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-orange-500" /> {selected.id}</p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-slate-100 p-3">
                    <p className="text-xs text-slate-400">Weekly rating</p>
                    <p className="mt-1 text-lg font-bold text-slate-800">{selected.rating}/5</p>
                  </div>
                  <div className="rounded-xl border border-slate-100 p-3">
                    <p className="text-xs text-slate-400">Training status</p>
                    <p className="mt-1 text-lg font-bold text-slate-800">{selected.status}</p>
                  </div>
                </div>

                <div className="flex gap-2">
                  <Button variant="outline" className="rounded-xl transition-all duration-300 hover:bg-orange-50">Edit Shift</Button>
                  <Button className="rounded-xl bg-orange-500 text-white transition-all duration-300 hover:bg-orange-600">Message</Button>
                </div>
              </div>
            ) : (
              <p className="text-sm text-slate-500">Select a staff member to inspect profile details.</p>
            )}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {[
            { label: "Active Team", value: "18" },
            { label: "Shifts Today", value: "12" },
            { label: "Avg Rating", value: "4.8" },
          ].map((stat) => (
            <div key={stat.label} className="rounded-2xl bg-white p-4 shadow-sm">
              <p className="text-sm text-slate-500">{stat.label}</p>
              <p className="mt-2 text-2xl font-bold text-slate-800">{stat.value}</p>
            </div>
          ))}
        </div>
      </motion.div>

      <Dialog open={isInviteOpen} onOpenChange={setIsInviteOpen}>
        <DialogContent className="max-w-lg rounded-2xl">
          <DialogHeader>
            <DialogTitle>Invite Staff</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <Input placeholder="Full name" />
            <Input placeholder="Phone or email" />
            <Input placeholder="Role" />
            <Input placeholder="Shift window" />
            <Button className="w-full rounded-xl bg-orange-500 text-white transition-all duration-300 hover:bg-orange-600" onClick={() => setIsInviteOpen(false)}>
              Send Invite
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </OwnerPanelLayout>
  );
};

export default OwnerStaffManagement;
