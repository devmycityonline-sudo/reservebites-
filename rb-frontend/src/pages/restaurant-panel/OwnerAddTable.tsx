import { useState } from "react";
import { toast } from "sonner";

import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

const OwnerAddTable = () => {
  const [tableNumber, setTableNumber] = useState("");
  const [capacity, setCapacity] = useState("");
  const [shape, setShape] = useState("");
  const [section, setSection] = useState("");
  const [errors, setErrors] = useState<{ tableNumber?: string; capacity?: string; shape?: string; section?: string }>({});

  const save = () => {
    const next: { tableNumber?: string; capacity?: string; shape?: string; section?: string } = {};
    if (!tableNumber.trim()) next.tableNumber = "Table number is required";
    if (!capacity || Number(capacity) <= 0) next.capacity = "Capacity must be greater than 0";
    if (!shape) next.shape = "Select shape";
    if (!section) next.section = "Select section";
    setErrors(next);
    if (Object.keys(next).length) {
      toast.error("Fix the form errors");
      return;
    }
    toast.success("Table added");
  };

  return (
    <OwnerPanelLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Add Table</h1>

        <div className="max-w-xl space-y-3 rounded-2xl bg-white p-4 shadow-sm">
          <div>
            <Input
              value={tableNumber}
              onChange={(event) => {
                setTableNumber(event.target.value);
                setErrors((prev) => ({ ...prev, tableNumber: undefined }));
              }}
              placeholder="Table number"
              className={cn(errors.tableNumber ? "border-red-500 field-shake" : "")}
            />
            {errors.tableNumber ? <p className="mt-1 text-xs text-red-500">{errors.tableNumber}</p> : null}
          </div>

          <div>
            <Input
              value={capacity}
              onChange={(event) => {
                setCapacity(event.target.value.replace(/[^\d]/g, ""));
                setErrors((prev) => ({ ...prev, capacity: undefined }));
              }}
              placeholder="Capacity"
              className={cn(errors.capacity ? "border-red-500 field-shake" : "")}
            />
            {errors.capacity ? <p className="mt-1 text-xs text-red-500">{errors.capacity}</p> : null}
          </div>

          <div>
            <Select value={shape} onValueChange={(value) => { setShape(value); setErrors((prev) => ({ ...prev, shape: undefined })); }}>
              <SelectTrigger className={cn(errors.shape ? "border-red-500 field-shake" : "")}>
                <SelectValue placeholder="Shape" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="round">Round</SelectItem>
                <SelectItem value="square">Square</SelectItem>
              </SelectContent>
            </Select>
            {errors.shape ? <p className="mt-1 text-xs text-red-500">{errors.shape}</p> : null}
          </div>

          <div>
            <Select value={section} onValueChange={(value) => { setSection(value); setErrors((prev) => ({ ...prev, section: undefined })); }}>
              <SelectTrigger className={cn(errors.section ? "border-red-500 field-shake" : "")}>
                <SelectValue placeholder="Section" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="indoor">Indoor</SelectItem>
                <SelectItem value="outdoor">Outdoor</SelectItem>
                <SelectItem value="rooftop">Rooftop</SelectItem>
              </SelectContent>
            </Select>
            {errors.section ? <p className="mt-1 text-xs text-red-500">{errors.section}</p> : null}
          </div>

          <Button className="rounded-xl bg-orange-500 text-white hover:bg-orange-600" onClick={save}>Save Table</Button>
        </div>
      </div>
    </OwnerPanelLayout>
  );
};

export default OwnerAddTable;
