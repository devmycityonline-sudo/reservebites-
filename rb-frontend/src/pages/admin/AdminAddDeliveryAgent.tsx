import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import UploadDropzone from "@/components/panel/UploadDropzone";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

const AdminAddDeliveryAgent = () => {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [vehicleType, setVehicleType] = useState("");
  const [area, setArea] = useState("");
  const [idProof, setIdProof] = useState<File | null>(null);
  const [license, setLicense] = useState<File | null>(null);

  const [errors, setErrors] = useState<{ name?: string; phone?: string; vehicleType?: string; area?: string }>({});

  const save = () => {
    const next: { name?: string; phone?: string; vehicleType?: string; area?: string } = {};
    if (!name.trim()) next.name = "Name is required";
    if (!/^\d{10}$/.test(phone)) next.phone = "Phone must be 10 digits";
    if (!vehicleType) next.vehicleType = "Select vehicle type";
    if (!area.trim()) next.area = "Area coverage is required";
    setErrors(next);
    if (Object.keys(next).length) {
      toast.error("Fix the highlighted fields");
      return;
    }
    toast.info("Complete full registration on the delivery partner form");
    navigate("/delivery/register");
  };

  return (
    <AdminPanelLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Add Delivery Agent</h1>

        <div className="grid gap-3 rounded-2xl bg-white p-4 shadow-sm md:grid-cols-2">
          <div>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" className={cn(errors.name ? "border-red-500 field-shake" : "")} />
            {errors.name ? <p className="mt-1 text-xs text-red-500">{errors.name}</p> : null}
          </div>
          <div>
            <Input value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^\d]/g, "").slice(0, 10))} placeholder="Phone" className={cn(errors.phone ? "border-red-500 field-shake" : "")} />
            {errors.phone ? <p className="mt-1 text-xs text-red-500">{errors.phone}</p> : null}
          </div>
          <div>
            <Select value={vehicleType} onValueChange={setVehicleType}>
              <SelectTrigger className={cn(errors.vehicleType ? "border-red-500 field-shake" : "")}>
                <SelectValue placeholder="Vehicle type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="bike">Bike</SelectItem>
                <SelectItem value="scooter">Scooter</SelectItem>
                <SelectItem value="cycle">Cycle</SelectItem>
              </SelectContent>
            </Select>
            {errors.vehicleType ? <p className="mt-1 text-xs text-red-500">{errors.vehicleType}</p> : null}
          </div>
          <div>
            <Input value={area} onChange={(e) => setArea(e.target.value)} placeholder="Area coverage" className={cn(errors.area ? "border-red-500 field-shake" : "")} />
            {errors.area ? <p className="mt-1 text-xs text-red-500">{errors.area}</p> : null}
          </div>
          <UploadDropzone label="ID proof" value={idProof} onChange={setIdProof} className="md:col-span-1" />
          <UploadDropzone label="License" value={license} onChange={setLicense} className="md:col-span-1" />
        </div>

        <Button className="rounded-xl bg-orange-500 text-white hover:bg-orange-600" onClick={save}>Save Agent</Button>
      </div>
    </AdminPanelLayout>
  );
};

export default AdminAddDeliveryAgent;
