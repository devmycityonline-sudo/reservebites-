import { useState } from "react";
import { toast } from "sonner";

import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

const OwnerAddStaff = () => {
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [phone, setPhone] = useState("");
  const [shift, setShift] = useState("");
  const [errors, setErrors] = useState<{ name?: string; role?: string; phone?: string; shift?: string }>({});

  const save = () => {
    const next: { name?: string; role?: string; phone?: string; shift?: string } = {};
    if (!name.trim()) next.name = "Name is required";
    if (!role) next.role = "Select role";
    if (!/^\d{10}$/.test(phone)) next.phone = "Phone must be 10 digits";
    if (!shift.trim()) next.shift = "Shift timing is required";
    setErrors(next);
    if (Object.keys(next).length) {
      toast.error("Fix the form errors");
      return;
    }
    toast.success("Staff member added");
  };

  return (
    <OwnerPanelLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Add Staff</h1>

        <div className="max-w-xl space-y-3 rounded-2xl bg-white p-4 shadow-sm">
          <div>
            <Input value={name} onChange={(event) => { setName(event.target.value); setErrors((prev) => ({ ...prev, name: undefined })); }} placeholder="Name" className={cn(errors.name ? "border-red-500 field-shake" : "")} />
            {errors.name ? <p className="mt-1 text-xs text-red-500">{errors.name}</p> : null}
          </div>

          <div>
            <Select value={role} onValueChange={(value) => { setRole(value); setErrors((prev) => ({ ...prev, role: undefined })); }}>
              <SelectTrigger className={cn(errors.role ? "border-red-500 field-shake" : "")}>
                <SelectValue placeholder="Role" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="manager">Manager</SelectItem>
                <SelectItem value="chef">Chef</SelectItem>
                <SelectItem value="waiter">Waiter</SelectItem>
              </SelectContent>
            </Select>
            {errors.role ? <p className="mt-1 text-xs text-red-500">{errors.role}</p> : null}
          </div>

          <div>
            <Input value={phone} onChange={(event) => { setPhone(event.target.value.replace(/[^\d]/g, "").slice(0, 10)); setErrors((prev) => ({ ...prev, phone: undefined })); }} placeholder="Phone" className={cn(errors.phone ? "border-red-500 field-shake" : "")} />
            {errors.phone ? <p className="mt-1 text-xs text-red-500">{errors.phone}</p> : null}
          </div>

          <div>
            <Input value={shift} onChange={(event) => { setShift(event.target.value); setErrors((prev) => ({ ...prev, shift: undefined })); }} placeholder="Shift timing (e.g. 10:00 AM - 7:00 PM)" className={cn(errors.shift ? "border-red-500 field-shake" : "")} />
            {errors.shift ? <p className="mt-1 text-xs text-red-500">{errors.shift}</p> : null}
          </div>

          <Button className="rounded-xl bg-orange-500 text-white hover:bg-orange-600" onClick={save}>Save Staff</Button>
        </div>
      </div>
    </OwnerPanelLayout>
  );
};

export default OwnerAddStaff;
