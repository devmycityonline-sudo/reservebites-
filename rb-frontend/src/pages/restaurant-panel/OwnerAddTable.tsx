import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import TableShapeSelect from "@/components/panel/TableShapeSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DEFAULT_TABLE_SHAPE } from "@/constants/tableShapes";
import { useBranchContext } from "@/hooks/useBranchContext";
import { listFloors } from "@/services/floorsService";
import { createTable, getTableFieldError, TablesApiError } from "@/services/tablesService";
import type { Floor } from "@/types/floor";
import type { TableShape } from "@/types/table";
import { cn } from "@/lib/utils";

type FormErrors = {
  tableNumber?: string;
  capacity?: string;
  minCapacity?: string;
  floor?: string;
};

const OwnerAddTable = () => {
  const navigate = useNavigate();
  const { restaurantId, branchId } = useBranchContext();
  const [tableNumber, setTableNumber] = useState("");
  const [capacity, setCapacity] = useState("4");
  const [minCapacity, setMinCapacity] = useState("1");
  const [zone, setZone] = useState("");
  const [shape, setShape] = useState<TableShape>(DEFAULT_TABLE_SHAPE);
  const [floorId, setFloorId] = useState("");
  const [floors, setFloors] = useState<Floor[]>([]);
  const [loadingFloors, setLoadingFloors] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});

  const loadFloors = useCallback(async () => {
    if (!restaurantId || !branchId) return;
    setLoadingFloors(true);
    try {
      const data = await listFloors(restaurantId, branchId);
      setFloors(data);
      if (data.length === 1) setFloorId(String(data[0].id));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load floors");
    } finally {
      setLoadingFloors(false);
    }
  }, [restaurantId, branchId]);

  useEffect(() => {
    void loadFloors();
  }, [loadFloors]);

  const validate = () => {
    const next: FormErrors = {};
    if (!tableNumber.trim()) next.tableNumber = "Table number is required";
    if (!capacity || Number(capacity) <= 0) next.capacity = "Capacity must be greater than 0";
    if (!minCapacity || Number(minCapacity) <= 0) next.minCapacity = "Minimum capacity must be greater than 0";
    if (Number(minCapacity) > Number(capacity)) next.minCapacity = "Minimum cannot exceed capacity";
    if (!floorId) next.floor = "Select a floor";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const save = async () => {
    if (!restaurantId || !branchId) {
      toast.error("Select a branch before adding tables");
      return;
    }
    if (!validate()) {
      toast.error("Fix the form errors");
      return;
    }

    setSaving(true);
    try {
      await createTable(restaurantId, branchId, {
        table_number: tableNumber.trim(),
        capacity: Number(capacity),
        min_capacity: Number(minCapacity),
        zone: zone.trim(),
        shape,
        floor: Number(floorId),
      });
      toast.success("Table added");
      navigate("/restaurant-panel/tables");
    } catch (err) {
      if (err instanceof TablesApiError) {
        const fieldError = getTableFieldError(err, "table_number");
        if (fieldError) {
          setErrors((prev) => ({ ...prev, tableNumber: fieldError }));
        }
        toast.error(err.message);
      } else {
        toast.error(err instanceof Error ? err.message : "Failed to add table");
      }
    } finally {
      setSaving(false);
    }
  };

  if (!restaurantId || !branchId) {
    return (
      <OwnerPanelLayout>
        <div className="rounded-2xl border border-amber-100 bg-amber-50 p-6 text-sm text-amber-800">
          Select a branch to add tables.
        </div>
      </OwnerPanelLayout>
    );
  }

  return (
    <OwnerPanelLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Add Table</h1>

        <div className="max-w-xl space-y-4 rounded-2xl bg-white p-4 shadow-sm">
          <div>
            <Label>Table number</Label>
            <Input
              value={tableNumber}
              onChange={(event) => {
                setTableNumber(event.target.value);
                setErrors((prev) => ({ ...prev, tableNumber: undefined }));
              }}
              placeholder="e.g. T-12"
              className={cn(errors.tableNumber ? "border-red-500 field-shake" : "")}
            />
            {errors.tableNumber ? <p className="mt-1 text-xs text-red-500">{errors.tableNumber}</p> : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Capacity</Label>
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
              <Label>Min capacity</Label>
              <Input
                value={minCapacity}
                onChange={(event) => {
                  setMinCapacity(event.target.value.replace(/[^\d]/g, ""));
                  setErrors((prev) => ({ ...prev, minCapacity: undefined }));
                }}
                placeholder="Min capacity"
                className={cn(errors.minCapacity ? "border-red-500 field-shake" : "")}
              />
              {errors.minCapacity ? <p className="mt-1 text-xs text-red-500">{errors.minCapacity}</p> : null}
            </div>
          </div>

          <div>
            <Label>Zone (optional)</Label>
            <Input value={zone} onChange={(event) => setZone(event.target.value)} placeholder="e.g. Window, Patio" />
          </div>

          <div>
            <Label>Shape</Label>
            <TableShapeSelect value={shape} onChange={setShape} />
          </div>

          <div>
            <Label>Floor</Label>
            <Select
              value={floorId}
              onValueChange={(value) => {
                setFloorId(value);
                setErrors((prev) => ({ ...prev, floor: undefined }));
              }}
              disabled={loadingFloors}
            >
              <SelectTrigger className={cn(errors.floor ? "border-red-500 field-shake" : "")}>
                <SelectValue placeholder={loadingFloors ? "Loading floors…" : "Select floor"} />
              </SelectTrigger>
              <SelectContent>
                {floors.map((floor) => (
                  <SelectItem key={floor.id} value={String(floor.id)}>
                    {floor.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.floor ? <p className="mt-1 text-xs text-red-500">{errors.floor}</p> : null}
            {!loadingFloors && floors.length === 0 ? (
              <p className="mt-1 text-xs text-amber-600">Add a floor from Tables before creating tables.</p>
            ) : null}
          </div>

          <Button
            className="rounded-xl bg-orange-500 text-white hover:bg-orange-600"
            disabled={saving}
            onClick={() => void save()}
          >
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Save Table
          </Button>
        </div>
      </div>
    </OwnerPanelLayout>
  );
};

export default OwnerAddTable;
