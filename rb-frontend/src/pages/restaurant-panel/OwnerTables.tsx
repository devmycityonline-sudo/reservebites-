import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  GripVertical,
  Layers,
  Link2,
  Loader2,
  Lock,
  Plus,
  Printer,
  QrCode,
  Trash2,
  Unlink,
  X,
} from "lucide-react";
import { motion } from "framer-motion";
import QRCode from "qrcode";
import { toast } from "sonner";

import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import StatusPill from "@/components/panel/StatusPill";
import TableShapeSelect from "@/components/panel/TableShapeSelect";
import { TableQRModal } from "@/components/tables/TableQRModal";
import FloorPlanTableNode from "@/components/tables/FloorPlanTableNode";
import { GuestQrCodesSection } from "@/components/tables/GuestQrCodesSection";
import { normalizePublicUrl } from "@/lib/publicUrl";
import { Button } from "@/components/ui/button";
import { confirmAction } from "@/components/ui/ConfirmDialog";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  createFloor,
  FloorsApiError,
  listFloors,
  reorderFloors,
  updateFloor,
} from "@/services/floorsService";
import {
  bulkCreateTables,
  createTable,
  deleteTable,
  getTableFieldError,
  listTables,
  mergeTables,
  splitTable,
  TablesApiError,
  updateTable,
  updateTableStatus,
} from "@/services/tablesService";
import type { Floor } from "@/types/floor";
import type { Table, TableShape, TableStatus } from "@/types/table";
import { DEFAULT_TABLE_SHAPE, TABLE_SHAPE_LABELS } from "@/constants/tableShapes";
import {
  MERGE_GROUP_PADDING,
  STATUS_LABELS,
  STATUS_TONE,
  TABLE_CARD_HEIGHT,
  TABLE_CARD_WIDTH,
  tableMatchesPartySize,
} from "@/constants/tableManagement";
import { nextFloorPlanPosition } from "@/lib/tableChairLayout";
import {
  DEFAULT_MAX_SEATS_PER_TABLE,
  validateTableSeatCapacity,
} from "@/lib/tableCapacityValidation";
import { useBranchContext, useRole } from "@/hooks/useBranchContext";
import { cn } from "@/lib/utils";
import { getBranches } from "@/services/restaurantService";
import { getRestaurantSettings } from "@/services/restaurantSettings";

const POLL_INTERVAL_MS = 30_000;
const ALL_FLOORS = "all" as const;
type FloorFilter = typeof ALL_FLOORS | number;

const NEXT_STATUS_OPTIONS: Record<TableStatus, { value: TableStatus; label: string }[]> = {
  available: [
    { value: "reserved", label: "Mark Reserved" },
    { value: "inactive", label: "Mark Inactive" },
  ],
  reserved: [
    { value: "occupied", label: "Mark Occupied" },
    { value: "available", label: "Cancel / No-show" },
    { value: "inactive", label: "Mark Inactive" },
  ],
  occupied: [
    { value: "cleaning", label: "Mark Cleaning" },
    { value: "inactive", label: "Mark Inactive" },
  ],
  cleaning: [
    { value: "available", label: "Mark Available" },
    { value: "inactive", label: "Mark Inactive" },
  ],
  inactive: [{ value: "available", label: "Mark Available" }],
};

type AddFormState = {
  table_number: string;
  capacity: string;
  min_capacity: string;
  zone: string;
  shape: TableShape;
};

type BulkFormState = {
  count: string;
  starting_number: string;
  capacity: string;
  min_capacity: string;
  zone: string;
  shape: TableShape;
};

const emptyAddForm = (): AddFormState => ({
  table_number: "",
  capacity: "4",
  min_capacity: "1",
  zone: "",
  shape: DEFAULT_TABLE_SHAPE,
});

const emptyBulkForm = (): BulkFormState => ({
  count: "5",
  starting_number: "T",
  capacity: "4",
  min_capacity: "1",
  zone: "",
  shape: DEFAULT_TABLE_SHAPE,
});

function parseStartingNumber(value: string): number | string {
  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) return Number(trimmed);
  return trimmed;
}

function tableMatchesFloor(table: Table, filter: FloorFilter) {
  if (filter === ALL_FLOORS) return true;
  return table.floor === filter;
}

function getMergeGroupLabel(table: Table) {
  const partnerNumbers = table.merged_table_numbers?.length
    ? table.merged_table_numbers
    : [];
  const allNumbers = [table.table_number, ...partnerNumbers].sort();
  return allNumbers.join(" + ");
}

function escapeHtml(value: string | number | null | undefined) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

async function buildQrPrintHtml(tables: Table[], branchName?: string | null) {
  const cards = await Promise.all(
    tables.map(async (table) => {
      const url = normalizePublicUrl(table.qr_url, `/table/${table.qr_token}`);
      const qr = await QRCode.toDataURL(url, { width: 360, margin: 2, errorCorrectionLevel: "H" });
      const location = [table.floor_name, table.zone].filter(Boolean).join(" · ");
      return `
        <article class="qr-card">
          <div class="qr-title">Table ${escapeHtml(table.table_number)}</div>
          ${location ? `<div class="qr-meta">${escapeHtml(location)}</div>` : ""}
          <img class="qr-image" src="${qr}" alt="QR for table ${escapeHtml(table.table_number)}" />
          <div class="qr-capacity">Capacity ${escapeHtml(table.min_capacity)}-${escapeHtml(table.capacity)}</div>
          <div class="qr-url">${escapeHtml(url)}</div>
        </article>
      `;
    }),
  );

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(branchName || "ReserveBites")} Table QR Codes</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 24px; font-family: Arial, sans-serif; color: #0f172a; background: #fff; }
    h1 { margin: 0 0 4px; font-size: 22px; }
    .subtitle { margin: 0 0 20px; color: #64748b; font-size: 13px; }
    .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
    .qr-card { break-inside: avoid; page-break-inside: avoid; border: 1px solid #e2e8f0; border-radius: 16px; padding: 16px; text-align: center; }
    .qr-title { font-size: 20px; font-weight: 700; }
    .qr-meta, .qr-capacity { margin-top: 4px; color: #475569; font-size: 12px; }
    .qr-image { display: block; width: 220px; height: 220px; margin: 14px auto; }
    .qr-url { overflow-wrap: anywhere; color: #64748b; font-size: 9px; line-height: 1.35; }
    @page { size: A4; margin: 12mm; }
    @media print {
      body { padding: 0; }
      .grid { gap: 10mm; }
      .qr-card { border-color: #cbd5e1; }
    }
  </style>
</head>
<body>
  <h1>${escapeHtml(branchName || "ReserveBites")} Table QR Codes</h1>
  <p class="subtitle">${tables.length} table QR code${tables.length === 1 ? "" : "s"}</p>
  <main class="grid">${cards.join("")}</main>
</body>
</html>`;
}

const OwnerTables = () => {
  const navigate = useNavigate();
  const { isStaff } = useRole();
  const { restaurantId, branchId } = useBranchContext();

  const branchQuery = useQuery({
    queryKey: ["owner-branches", restaurantId],
    queryFn: () => getBranches(restaurantId!),
    enabled: Boolean(restaurantId),
  });

  const settingsQuery = useQuery({
    queryKey: ["restaurant-settings", restaurantId],
    queryFn: () => getRestaurantSettings(restaurantId!),
    enabled: Boolean(restaurantId),
  });
  const maxSeatsPerTable =
    settingsQuery.data?.data?.data?.max_seats_per_table ?? DEFAULT_MAX_SEATS_PER_TABLE;

  const activeBranch = useMemo(
    () => branchQuery.data?.find((branch) => branch.id === branchId) ?? null,
    [branchQuery.data, branchId],
  );

  const menuUrl = useMemo(() => {
    if (!activeBranch || !restaurantId) return null;
    return normalizePublicUrl(
      activeBranch.menu_url,
      `/digital-menu/${restaurantId}?branch=${activeBranch.id}`,
    );
  }, [activeBranch, restaurantId]);

  const [floors, setFloors] = useState<Floor[]>([]);
  const [tables, setTables] = useState<Table[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeFloor, setActiveFloor] = useState<FloorFilter>(ALL_FLOORS);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [mergeMode, setMergeMode] = useState(false);
  const [mergeSelection, setMergeSelection] = useState<number[]>([]);
  const [mergeDialogOpen, setMergeDialogOpen] = useState(false);
  const [primaryMergeId, setPrimaryMergeId] = useState<number | null>(null);
  const [partySizeFilter, setPartySizeFilter] = useState("");
  const [qrTable, setQrTable] = useState<Table | null>(null);
  const [downloadingAllQrs, setDownloadingAllQrs] = useState(false);

  const [addOpen, setAddOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [floorDialogOpen, setFloorDialogOpen] = useState(false);
  const [newFloorName, setNewFloorName] = useState("");
  const [editingFloorId, setEditingFloorId] = useState<number | null>(null);
  const [editingFloorName, setEditingFloorName] = useState("");

  const [addForm, setAddForm] = useState<AddFormState>(emptyAddForm);
  const [bulkForm, setBulkForm] = useState<BulkFormState>(emptyBulkForm);
  const [addErrors, setAddErrors] = useState<Record<string, string>>({});
  const [bulkErrors, setBulkErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [statusUpdating, setStatusUpdating] = useState(false);

  const positionSaveTimers = useRef<Record<number, ReturnType<typeof setTimeout>>>({});
  const draggedFloorId = useRef<number | null>(null);
  const didPickDefaultFloor = useRef(false);

  const fetchFloors = useCallback(async () => {
    if (!restaurantId || !branchId) {
      setFloors([]);
      return;
    }
    try {
      const data = await listFloors(restaurantId, branchId);
      setFloors(data);
    } catch (err) {
      toast.error(err instanceof FloorsApiError ? err.message : "Failed to load floors");
    }
  }, [restaurantId, branchId]);

  useEffect(() => {
    if (isStaff) {
      navigate("/restaurant-staff/tables", { replace: true });
    }
  }, [isStaff, navigate]);

  const fetchTables = useCallback(
    async (silent = false) => {
      if (!restaurantId || !branchId) {
        setTables([]);
        setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      try {
        const data = await listTables(restaurantId, branchId);
        setTables((prev) => {
          const pending = positionSaveTimers.current;
          if (Object.keys(pending).length === 0) return data;
          return data.map((table) => {
            if (pending[table.id]) {
              const local = prev.find((row) => row.id === table.id);
              if (local) {
                return {
                  ...table,
                  position_x: local.position_x,
                  position_y: local.position_y,
                };
              }
            }
            return table;
          });
        });
      } catch (err) {
        if (!silent) {
          toast.error(err instanceof TablesApiError ? err.message : "Failed to load tables");
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [restaurantId, branchId],
  );

  useEffect(() => {
    void fetchFloors();
    void fetchTables();
  }, [fetchFloors, fetchTables]);

  useEffect(() => {
    if (floors.length > 0 && !didPickDefaultFloor.current) {
      didPickDefaultFloor.current = true;
      setActiveFloor(floors[0].id);
    }
  }, [floors]);

  useEffect(() => {
    if (!restaurantId || !branchId) return undefined;
    const timer = window.setInterval(() => {
      void fetchTables(true);
    }, POLL_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [restaurantId, branchId, fetchTables]);

  useEffect(() => {
    return () => {
      Object.values(positionSaveTimers.current).forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  const visibleTables = useMemo(() => {
    const partySize = partySizeFilter.trim() !== "" ? Number(partySizeFilter) : null;
    return tables.filter((table) => {
      if (!tableMatchesFloor(table, activeFloor)) return false;
      if (partySize != null && Number.isFinite(partySize) && partySize > 0) {
        return tableMatchesPartySize(table, partySize);
      }
      return true;
    });
  }, [tables, activeFloor, partySizeFilter]);

  const mergeGroupsOnCanvas = useMemo(() => {
    const groups = new Map<string, Table[]>();
    for (const table of visibleTables) {
      if (!table.merge_group_id) continue;
      const members = groups.get(table.merge_group_id) ?? [];
      members.push(table);
      groups.set(table.merge_group_id, members);
    }
    return groups;
  }, [visibleTables]);

  const selectedTable = useMemo(
    () => tables.find((table) => table.id === selectedId) ?? null,
    [tables, selectedId],
  );

  const currentFloorId = activeFloor === ALL_FLOORS ? null : activeFloor;
  const canManageCurrentFloor = activeFloor !== ALL_FLOORS;
  const activeFloorName =
    activeFloor === ALL_FLOORS
      ? "All floors"
      : floors.find((floor) => floor.id === activeFloor)?.name ?? "Floor";

  const exitMergeMode = useCallback(() => {
    setMergeMode(false);
    setMergeSelection([]);
    setMergeDialogOpen(false);
    setPrimaryMergeId(null);
  }, []);

  useEffect(() => {
    if (activeFloor === ALL_FLOORS && mergeMode) {
      exitMergeMode();
    }
  }, [activeFloor, mergeMode, exitMergeMode]);

  const selectedMergeTables = useMemo(
    () => tables.filter((table) => mergeSelection.includes(table.id)),
    [tables, mergeSelection],
  );

  const combinedMergeCapacity = useMemo(
    () => selectedMergeTables.reduce((sum, table) => sum + table.capacity, 0),
    [selectedMergeTables],
  );

  const onDragStart = (event: React.DragEvent<HTMLButtonElement>, tableId: number) => {
    event.dataTransfer.setData("text/plain", String(tableId));
  };

  const schedulePositionSave = (tableId: number, position_x: number, position_y: number) => {
    if (!restaurantId || !branchId) return;
    if (positionSaveTimers.current[tableId]) {
      window.clearTimeout(positionSaveTimers.current[tableId]);
    }
    positionSaveTimers.current[tableId] = window.setTimeout(() => {
      void updateTable(restaurantId, branchId, tableId, { position_x, position_y })
        .then((updated) => {
          setTables((prev) => prev.map((table) => (table.id === updated.id ? updated : table)));
        })
        .catch((err) => {
          toast.error(err instanceof TablesApiError ? err.message : "Failed to save position");
          void fetchTables(true);
        });
    }, 600);
  };

  const onDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!restaurantId || !branchId) return;
    const id = Number(event.dataTransfer.getData("text/plain"));
    if (!Number.isFinite(id)) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const position_x = Math.max(10, event.clientX - rect.left - TABLE_CARD_WIDTH / 2);
    const position_y = Math.max(10, event.clientY - rect.top - TABLE_CARD_HEIGHT / 2);
    setTables((prev) =>
      prev.map((table) => (table.id === id ? { ...table, position_x, position_y } : table)),
    );
    schedulePositionSave(id, position_x, position_y);
  };

  const requestAddTable = () => {
    if (!canManageCurrentFloor) {
      toast.error("Select a floor tab first. Tables are added to one floor at a time.");
      return;
    }
    if (floors.length === 0) {
      toast.error("Create a floor before adding tables.");
      return;
    }
    setAddOpen(true);
  };

  const requestBulkAdd = () => {
    if (!canManageCurrentFloor) {
      toast.error("Select a floor tab first. Tables are added to one floor at a time.");
      return;
    }
    if (floors.length === 0) {
      toast.error("Create a floor before adding tables.");
      return;
    }
    setBulkOpen(true);
  };

  const handleAddTable = async () => {
    if (!restaurantId || !branchId || !canManageCurrentFloor) return;
    const seatErrors = validateTableSeatCapacity(
      Number(addForm.capacity),
      Number(addForm.min_capacity),
      maxSeatsPerTable,
    );
    if (seatErrors.capacity || seatErrors.minCapacity) {
      setAddErrors({
        ...(seatErrors.capacity ? { capacity: seatErrors.capacity } : {}),
        ...(seatErrors.minCapacity ? { min_capacity: seatErrors.minCapacity } : {}),
      });
      toast.error("Fix the capacity fields");
      return;
    }
    setSaving(true);
    setAddErrors({});
    try {
      const tablesOnFloor = tables.filter((table) => table.floor === currentFloorId).length;
      const { position_x, position_y } = nextFloorPlanPosition(tablesOnFloor);
      const created = await createTable(restaurantId, branchId, {
        table_number: addForm.table_number.trim(),
        capacity: Number(addForm.capacity),
        min_capacity: Number(addForm.min_capacity),
        zone: addForm.zone.trim(),
        shape: addForm.shape,
        floor: currentFloorId,
        position_x,
        position_y,
      });
      setTables((prev) => [...prev, created]);
      setAddOpen(false);
      setAddForm(emptyAddForm());
      setSelectedId(created.id);
      void fetchFloors();
      toast.success("Table added");
    } catch (err) {
      if (err instanceof TablesApiError) {
        const fieldErrors: Record<string, string> = {};
        ["table_number", "capacity", "min_capacity", "zone", "shape", "floor"].forEach((field) => {
          const message = getTableFieldError(err, field);
          if (message) fieldErrors[field] = message;
        });
        if (Object.keys(fieldErrors).length > 0) setAddErrors(fieldErrors);
        else toast.error(err.message);
      } else toast.error("Failed to add table");
    } finally {
      setSaving(false);
    }
  };

  const handleBulkCreate = async () => {
    if (!restaurantId || !branchId || !canManageCurrentFloor) return;
    const seatErrors = validateTableSeatCapacity(
      Number(bulkForm.capacity),
      Number(bulkForm.min_capacity),
      maxSeatsPerTable,
    );
    if (seatErrors.capacity || seatErrors.minCapacity) {
      setBulkErrors({
        ...(seatErrors.capacity ? { capacity: seatErrors.capacity } : {}),
        ...(seatErrors.minCapacity ? { min_capacity: seatErrors.minCapacity } : {}),
      });
      toast.error("Fix the capacity fields");
      return;
    }
    setSaving(true);
    setBulkErrors({});
    try {
      const tablesOnFloor = tables.filter((table) => table.floor === currentFloorId).length;
      const created = await bulkCreateTables(restaurantId, branchId, {
        count: Number(bulkForm.count),
        starting_number: parseStartingNumber(bulkForm.starting_number),
        capacity: Number(bulkForm.capacity),
        min_capacity: Number(bulkForm.min_capacity),
        zone: bulkForm.zone.trim() || undefined,
        shape: bulkForm.shape,
        floor: currentFloorId,
      });
      const positioned = await Promise.all(
        created.map((table, index) => {
          const { position_x, position_y } = nextFloorPlanPosition(tablesOnFloor, index);
          return updateTable(restaurantId, branchId, table.id, { position_x, position_y });
        }),
      );
      setTables((prev) =>
        [...prev, ...positioned].sort((a, b) => a.table_number.localeCompare(b.table_number)),
      );
      setBulkOpen(false);
      setBulkForm(emptyBulkForm());
      void fetchFloors();
      toast.success(`${created.length} tables created`);
    } catch (err) {
      if (err instanceof TablesApiError) {
        const numberError = getTableFieldError(err, "table_number");
        const capacityError = getTableFieldError(err, "capacity");
        if (numberError || capacityError) {
          setBulkErrors({
            ...(numberError ? { table_number: numberError } : {}),
            ...(capacityError ? { capacity: capacityError } : {}),
          });
        } else toast.error(err.message);
      } else toast.error("Failed to create tables");
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (table: Table, newStatus: TableStatus) => {
    if (!restaurantId || !branchId) return;
    setStatusUpdating(true);
    try {
      const updated = await updateTableStatus(restaurantId, branchId, table.id, {
        status: newStatus,
        version: table.version,
      });
      setTables((prev) => prev.map((row) => (row.id === updated.id ? updated : row)));
      toast.success(`Table ${updated.table_number} marked ${STATUS_LABELS[newStatus].toLowerCase()}`);
    } catch (err) {
      if (err instanceof TablesApiError && err.status === 409) {
        toast.error("Table was updated by someone else. Showing latest data.");
        await fetchTables(true);
      } else {
        toast.error(err instanceof TablesApiError ? err.message : "Failed to update status");
      }
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleDeleteTable = async (table: Table) => {
    if (!restaurantId || !branchId) return;
    const ok = await confirmAction({
      title: `Delete table ${table.table_number}?`,
      description: "This table will be removed from the floor plan.",
      confirmLabel: "Delete",
    });
    if (!ok) return;
    setSaving(true);
    try {
      await deleteTable(restaurantId, branchId, table.id);
      setTables((prev) => prev.filter((row) => row.id !== table.id));
      if (selectedId === table.id) setSelectedId(null);
      void fetchFloors();
      toast.success("Table removed");
    } catch (err) {
      if (err instanceof TablesApiError && err.status === 409) {
        toast.error("This table has an active order or reservation and cannot be removed.");
      } else {
        toast.error(err instanceof TablesApiError ? err.message : "Failed to remove table");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCreateFloor = async () => {
    if (!restaurantId || !branchId || !newFloorName.trim()) return;
    setSaving(true);
    try {
      const floor = await createFloor(restaurantId, branchId, { name: newFloorName.trim() });
      setFloors((prev) => [...prev, floor].sort((a, b) => a.display_order - b.display_order));
      setNewFloorName("");
      setFloorDialogOpen(false);
      setActiveFloor(floor.id);
      toast.success("Floor created");
    } catch (err) {
      toast.error(err instanceof FloorsApiError ? err.message : "Failed to create floor");
    } finally {
      setSaving(false);
    }
  };

  const saveFloorRename = async (floorId: number) => {
    if (!restaurantId || !branchId || !editingFloorName.trim()) return;
    try {
      const updated = await updateFloor(restaurantId, branchId, floorId, {
        name: editingFloorName.trim(),
      });
      setFloors((prev) => prev.map((f) => (f.id === floorId ? updated : f)));
      setEditingFloorId(null);
    } catch (err) {
      toast.error(err instanceof FloorsApiError ? err.message : "Failed to rename floor");
    }
  };

  const handleFloorTabDrop = async (targetFloorId: number) => {
    const sourceId = draggedFloorId.current;
    draggedFloorId.current = null;
    if (!restaurantId || !branchId || sourceId === null || sourceId === targetFloorId) return;

    const reordered = [...floors];
    const fromIndex = reordered.findIndex((f) => f.id === sourceId);
    const toIndex = reordered.findIndex((f) => f.id === targetFloorId);
    if (fromIndex < 0 || toIndex < 0) return;

    const [moved] = reordered.splice(fromIndex, 1);
    reordered.splice(toIndex, 0, moved);
    const payload = reordered.map((floor, index) => ({ id: floor.id, display_order: index }));
    setFloors(reordered.map((floor, index) => ({ ...floor, display_order: index })));

    try {
      const updated = await reorderFloors(restaurantId, branchId, payload);
      setFloors(updated);
    } catch (err) {
      toast.error(err instanceof FloorsApiError ? err.message : "Failed to reorder floors");
      void fetchFloors();
    }
  };

  const toggleMergeSelection = (table: Table) => {
    if (table.merge_group_id) {
      toast.error(`${table.table_number} is already part of a merged group. Split it first.`);
      return;
    }
    if (table.status === "inactive") {
      toast.error(
        `Table ${table.table_number} is inactive and cannot be merged. Mark it available first.`,
      );
      return;
    }
    if (table.status === "cleaning") {
      toast.error(`Table ${table.table_number} is cleaning and cannot be merged.`);
      return;
    }
    if (table.status !== "available" && table.status !== "reserved") {
      toast.error(`Only available or reserved tables can be merged.`);
      return;
    }
    setMergeSelection((prev) => {
      const next = prev.includes(table.id)
        ? prev.filter((id) => id !== table.id)
        : [...prev, table.id];
      setPrimaryMergeId((currentPrimary) => {
        if (next.length === 0) return null;
        if (next.length === 1) return next[0];
        if (currentPrimary && next.includes(currentPrimary)) return currentPrimary;
        return next[0];
      });
      return next;
    });
  };

  const openMergeDialog = () => {
    if (mergeSelection.length < 2) {
      toast.error("Select at least 2 tables on this floor.");
      return;
    }
    setPrimaryMergeId((current) => current ?? mergeSelection[0]);
    setMergeDialogOpen(true);
  };

  const handleMerge = async () => {
    if (!restaurantId || !branchId || mergeSelection.length < 2 || !primaryMergeId) return;
    setSaving(true);
    try {
      await mergeTables(restaurantId, branchId, {
        table_ids: mergeSelection,
        primary_table_id: primaryMergeId,
      });
      exitMergeMode();
      await fetchTables(true);
      toast.success(
        "Tables merged successfully — still available for booking until a guest is assigned",
      );
    } catch (err) {
      toast.error(err instanceof TablesApiError ? err.message : "Failed to merge tables");
    } finally {
      setSaving(false);
    }
  };

  const handleSplit = async (table: Table) => {
    if (!restaurantId || !branchId) return;
    setSaving(true);
    try {
      const result = await splitTable(restaurantId, branchId, table.id);
      setTables((prev) =>
        prev.map((row) => {
          const updated = result.split_tables.find((splitRow) => splitRow.id === row.id);
          if (!updated) return row;
          return {
            ...row,
            status: updated.status,
            version: updated.version,
            merge_group_id: null,
            is_merge_primary: false,
            merged_table_ids: [],
            merged_table_numbers: [],
            merged_group_capacity: null,
            merged_group_min_capacity: null,
            merge_group: null,
          };
        }),
      );
      toast.success("Group split — all tables marked for cleaning");
    } catch (err) {
      toast.error(err instanceof TablesApiError ? err.message : "Failed to split tables");
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadAll = async () => {
    if (tables.length === 0) return;
    setDownloadingAllQrs(true);
    try {
      const html = await buildQrPrintHtml(tables, activeBranch?.name);
      const blob = new Blob([html], { type: "text/html;charset=utf-8" });
      const href = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.download = `table-qr-codes-${activeBranch?.name?.replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "branch"}.html`;
      a.href = href;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(href);
      toast.success(`Downloaded printable QR sheet for ${tables.length} tables`);
    } catch {
      toast.error("Failed to download QR codes");
    } finally {
      setDownloadingAllQrs(false);
    }
  };

  const handlePrintAll = async () => {
    if (tables.length === 0) return;
    const printWindow = window.open("", "_blank", "width=900,height=700");
    if (!printWindow) {
      toast.error("Allow pop-ups to print QR codes");
      return;
    }
    printWindow.document.write("<p style=\"font-family: Arial, sans-serif; padding: 24px;\">Preparing QR codes...</p>");
    try {
      const html = await buildQrPrintHtml(tables, activeBranch?.name);
      printWindow.document.open();
      printWindow.document.write(html);
      printWindow.document.close();
      printWindow.addEventListener("load", () => {
        printWindow.focus();
        printWindow.print();
      });
    } catch {
      printWindow.close();
      toast.error("Failed to print QR codes");
    }
  };

  if (!restaurantId || !branchId) {
    return (
      <OwnerPanelLayout>
        <div className="rounded-2xl bg-white p-8 text-center shadow-sm">
          <p className="text-slate-600">Select a restaurant and branch from the panel menu to manage tables.</p>
        </div>
      </OwnerPanelLayout>
    );
  }

  return (
    <OwnerPanelLayout>
      <motion.div className="space-y-6" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        {activeBranch ? (
          <GuestQrCodesSection
            branchName={activeBranch.name}
            walkinUrl={activeBranch.walkin_url}
            menuUrl={menuUrl}
          />
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold text-slate-800">Table Management</h1>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              type="number"
              min={1}
              placeholder="Party size"
              value={partySizeFilter}
              onChange={(e) => setPartySizeFilter(e.target.value)}
              className="h-10 w-28 rounded-xl"
            />
            {mergeMode && mergeSelection.length >= 2 ? (
              <Button
                className="rounded-xl bg-violet-600 hover:bg-violet-700"
                disabled={saving}
                onClick={openMergeDialog}
              >
                <Link2 className="mr-1 h-4 w-4" />
                Review merge ({mergeSelection.length})
              </Button>
            ) : null}
            <Button
              variant={mergeMode ? "default" : "outline"}
              className={cn(
                "rounded-xl",
                mergeMode && "bg-violet-600 text-white hover:bg-violet-700",
              )}
              disabled={activeFloor === ALL_FLOORS}
              title={
                activeFloor === ALL_FLOORS
                  ? "Select a floor tab to merge tables on that floor"
                  : undefined
              }
              onClick={() => {
                if (mergeMode) exitMergeMode();
                else setMergeMode(true);
              }}
            >
              <Link2 className="mr-1 h-4 w-4" />
              {mergeMode ? "Cancel merge mode" : "Merge tables"}
            </Button>
            <Button
              variant="outline"
              className="rounded-xl"
              disabled={tables.length === 0 || downloadingAllQrs}
              onClick={() => void handleDownloadAll()}
            >
              <QrCode className="mr-1 h-4 w-4" />
              {downloadingAllQrs ? "Downloading…" : "Download all QRs"}
            </Button>
            <Button
              variant="outline"
              className="rounded-xl"
              disabled={tables.length === 0}
              onClick={() => void handlePrintAll()}
            >
              <Printer className="mr-1 h-4 w-4" />
              Print all QRs
            </Button>
            <Button variant="outline" className="rounded-xl" onClick={() => setFloorDialogOpen(true)}>
              <Plus className="mr-1 h-4 w-4" />
              Add Floor
            </Button>
            <Button
              variant="outline"
              className="rounded-xl"
              disabled={!canManageCurrentFloor}
              title={!canManageCurrentFloor ? "Select a floor tab to add tables" : undefined}
              onClick={requestBulkAdd}
            >
              <Layers className="mr-1 h-4 w-4" />
              Add N tables
            </Button>
            <Button
              className="rounded-xl bg-orange-500 hover:bg-orange-600"
              disabled={!canManageCurrentFloor}
              title={!canManageCurrentFloor ? "Select a floor tab to add a table" : undefined}
              onClick={requestAddTable}
            >
              <Plus className="mr-1 h-4 w-4" />
              Add Table
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              exitMergeMode();
              setActiveFloor(ALL_FLOORS);
            }}
            className={cn(
              "rounded-full px-4 py-2 text-sm font-semibold transition-colors",
              activeFloor === ALL_FLOORS
                ? "bg-orange-500 text-white"
                : "bg-white text-slate-600 shadow-sm hover:bg-orange-50",
            )}
          >
            All floors
          </button>
          {floors.map((floor) => (
            <div
              key={floor.id}
              draggable
              onDragStart={() => {
                draggedFloorId.current = floor.id;
              }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => void handleFloorTabDrop(floor.id)}
              className="flex items-center"
            >
              {editingFloorId === floor.id ? (
                <Input
                  autoFocus
                  value={editingFloorName}
                  onChange={(e) => setEditingFloorName(e.target.value)}
                  onBlur={() => void saveFloorRename(floor.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void saveFloorRename(floor.id);
                    if (e.key === "Escape") setEditingFloorId(null);
                  }}
                  className="h-9 w-32 rounded-full text-sm"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    exitMergeMode();
                    setActiveFloor(floor.id);
                  }}
                  onDoubleClick={() => {
                    setEditingFloorId(floor.id);
                    setEditingFloorName(floor.name);
                  }}
                  className={cn(
                    "flex items-center gap-1 rounded-full px-4 py-2 text-sm font-semibold transition-colors",
                    activeFloor === floor.id
                      ? "bg-orange-500 text-white"
                      : "bg-white text-slate-600 shadow-sm hover:bg-orange-50",
                  )}
                >
                  <GripVertical className="h-3.5 w-3.5 opacity-50" />
                  {floor.name}
                  <span className="text-xs opacity-70">({floor.table_count})</span>
                </button>
              )}
            </div>
          ))}
        </div>

        {mergeMode && activeFloor !== ALL_FLOORS ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm text-violet-900">
            <div>
              <p className="font-semibold">Merge mode — {activeFloorName}</p>
              <p className="text-violet-700">
                Click tables on this floor to select them. Only available or reserved tables on the
                same floor can be merged.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-violet-700">
                {mergeSelection.length} selected
              </span>
              <Button size="sm" variant="ghost" className="text-violet-800" onClick={exitMergeMode}>
                <X className="mr-1 h-4 w-4" />
                Exit
              </Button>
            </div>
          </div>
        ) : null}

        {activeFloor === ALL_FLOORS ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            <p className="font-semibold">All floors overview</p>
            <p className="mt-0.5 text-amber-900">
              This view is read-only for layout. Open a specific floor tab to add tables, drag positions,
              or merge tables on that floor.
            </p>
          </div>
        ) : (
          <p className="text-xs text-slate-500">
            Adding tables to <span className="font-semibold text-slate-700">{activeFloorName}</span>.
            Drag tables to arrange chairs and layout on this floor only.
          </p>
        )}

        {activeFloor === ALL_FLOORS ? null : (
          <p className="text-xs text-slate-500">
            To merge tables for a large party, stay on this floor tab — tables on different floors
            cannot be merged.
          </p>
        )}

        {loading ? (
          <div className="flex min-h-[320px] items-center justify-center rounded-2xl bg-white shadow-sm">
            <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
          </div>
        ) : visibleTables.length === 0 ? (
          <div className="rounded-2xl bg-white p-10 text-center shadow-sm">
            <p className="text-lg font-semibold text-slate-800">
              {floors.length === 0 ? "No floors yet" : "No tables on this floor"}
            </p>
            <p className="mt-2 text-sm text-slate-500">
              {floors.length === 0
                ? "Create a floor first, then add tables to that floor."
                : "Add tables on this floor tab or switch to another floor."}
            </p>
            {floors.length === 0 ? (
              <Button className="mt-4 rounded-xl bg-orange-500 hover:bg-orange-600" onClick={() => setFloorDialogOpen(true)}>
                <Plus className="mr-1 h-4 w-4" />
                Add Floor
              </Button>
            ) : null}
          </div>
        ) : (
          <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
            <div className="rounded-2xl bg-white p-4 shadow-sm">
              <p className="mb-2 text-sm font-semibold text-slate-600">
                {activeFloor === ALL_FLOORS
                  ? "All floors — combined floor plan"
                  : `${activeFloorName} — drag tables to arrange layout`}
              </p>
              <div
                className={cn(
                  "relative min-h-[580px] overflow-auto rounded-3xl border bg-white shadow-inner",
                  canManageCurrentFloor ? "border-violet-200" : "border-slate-200",
                )}
                onDragOver={(event) => event.preventDefault()}
                onDrop={onDrop}
              >
                <div
                  className="pointer-events-none absolute inset-0 opacity-70"
                  style={{
                    backgroundImage: 'radial-gradient(circle, #cbd5e1 1.2px, transparent 1.2px)',
                    backgroundSize: '24px 24px',
                  }}
                />
                {Array.from(mergeGroupsOnCanvas.entries()).map(([groupId, members]) => {
                  const minX =
                    Math.min(...members.map((table) => table.position_x ?? 40)) - MERGE_GROUP_PADDING;
                  const minY =
                    Math.min(...members.map((table) => table.position_y ?? 40)) - MERGE_GROUP_PADDING;
                  const maxX =
                    Math.max(
                      ...members.map((table) => (table.position_x ?? 40) + TABLE_CARD_WIDTH),
                    ) + MERGE_GROUP_PADDING;
                  const maxY =
                    Math.max(
                      ...members.map((table) => (table.position_y ?? 40) + TABLE_CARD_HEIGHT),
                    ) + MERGE_GROUP_PADDING;
                  const primary = members.find((table) => table.is_merge_primary) ?? members[0];
                  const groupMin =
                    primary.merged_group_min_capacity ??
                    members.reduce((sum, table) => sum + table.min_capacity, 0);
                  const groupMax =
                    primary.merged_group_capacity ??
                    members.reduce((sum, table) => sum + table.capacity, 0);
                  const groupLabel = getMergeGroupLabel(primary);
                  return (
                    <div
                      key={groupId}
                      className="pointer-events-none absolute rounded-2xl border-2 border-dashed border-violet-500 bg-violet-100/35 shadow-[0_0_0_1px_rgba(139,92,246,0.15)]"
                      style={{
                        left: minX,
                        top: minY,
                        width: maxX - minX,
                        height: maxY - minY,
                      }}
                    >
                      <div className="absolute -top-3 left-3 flex max-w-[calc(100%-1rem)] items-center gap-1 rounded-full bg-violet-600 px-2.5 py-0.5 text-[10px] font-bold text-white shadow-md">
                        <Link2 className="h-3 w-3 shrink-0" />
                        <span className="truncate">Merged · {groupLabel} · {groupMin}–{groupMax} seats</span>
                      </div>
                    </div>
                  );
                })}
                {visibleTables.map((table) => {
                  const merged = Boolean(table.merge_group_id);
                  const isPrimary = Boolean(table.is_merge_primary);
                  const selected = selectedId === table.id || mergeSelection.includes(table.id);
                  const groupLabel = merged ? getMergeGroupLabel(table) : null;
                  const groupMin = table.merged_group_min_capacity;
                  const groupMax = table.merged_group_capacity;
                  return (
                    <div
                      key={table.id}
                      className="absolute z-10"
                      style={{ left: table.position_x ?? 40, top: table.position_y ?? 40 }}
                    >
                      <FloorPlanTableNode
                        tableNumber={table.table_number}
                        shape={table.shape}
                        capacity={table.capacity}
                        status={table.status}
                        merged={merged}
                        isPrimary={isPrimary}
                        mergeMember={merged && !isPrimary}
                        selected={selected}
                        mergeSelected={mergeMode && mergeSelection.includes(table.id)}
                        floorName={table.floor_name && activeFloor === ALL_FLOORS ? table.floor_name : null}
                        groupLabel={groupLabel}
                        groupCapacity={
                          merged && isPrimary && groupMin != null && groupMax != null
                            ? { min: groupMin, max: groupMax }
                            : null
                        }
                        guestCount={table.guest_count}
                        updatedAt={table.updated_at}
                        draggable={!mergeMode}
                        onDragStart={(event) => onDragStart(event, table.id)}
                        onClick={() => {
                          if (mergeMode) {
                            toggleMergeSelection(table);
                            return;
                          }
                          setSelectedId(table.id);
                        }}
                      />
                      {!mergeMode ? (
                        <button
                          type="button"
                          onClick={() => setQrTable(table)}
                          title="Show QR code"
                          className="absolute -right-1 -top-1 z-20 rounded-full border border-slate-200 bg-white p-1 text-slate-600 shadow-sm hover:bg-orange-50 hover:text-orange-600"
                        >
                          <QrCode className="h-3 w-3" />
                        </button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-slate-500">
                {mergeMode
                  ? "Click tables to add or remove them from the merge selection."
                  : canManageCurrentFloor
                    ? "Select a table to view details. Drag to reposition on this floor."
                    : "Select a table to view details. Drag to reposition in this combined view."}
              </p>
          </div>

          <div className="rounded-2xl bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-lg font-bold text-slate-800">Table Details</h2>
            {selectedTable ? (
              <div className="space-y-3 text-sm text-slate-600">
                  <p><span className="font-semibold">Number:</span> {selectedTable.table_number}</p>
                  {selectedTable.merge_group_id &&
                  selectedTable.merged_group_min_capacity != null &&
                  selectedTable.merged_group_capacity != null ? (
                    <p>
                      <span className="font-semibold">Group capacity:</span>{" "}
                      {selectedTable.merged_group_min_capacity}–{selectedTable.merged_group_capacity} seats
                    </p>
                  ) : (
                    <p>
                      <span className="font-semibold">Capacity:</span> {selectedTable.min_capacity}–
                      {selectedTable.capacity}
                    </p>
                  )}
                  <p><span className="font-semibold">Shape:</span> {TABLE_SHAPE_LABELS[selectedTable.shape]}</p>
                  <p><span className="font-semibold">Floor:</span> {selectedTable.floor_name || "Unassigned"}</p>
                  <p><span className="font-semibold">Zone:</span> {selectedTable.zone || "—"}</p>
                <div className="flex items-center gap-2">
                  <span className="font-semibold">Status:</span>
                    {selectedTable.merge_group_id ? (
                      <Lock className="h-4 w-4 text-violet-600" aria-label="Status locked while merged" />
                    ) : null}
                    <StatusPill label={STATUS_LABELS[selectedTable.status]} tone={STATUS_TONE[selectedTable.status]} />
                  </div>
                  {selectedTable.merge_group_id ? (
                    <div className="rounded-xl border border-violet-200 bg-violet-50 p-3 text-violet-900">
                      <p className="flex items-center gap-1.5 font-semibold">
                        <Link2 className="h-4 w-4" />
                        Merged group · {getMergeGroupLabel(selectedTable)}
                      </p>
                      <p className="mt-1 text-xs">
                        Combined capacity:{" "}
                        {selectedTable.merged_group_min_capacity ?? "—"}–
                        {selectedTable.merged_group_capacity ?? "—"} seats
                      </p>
                      <p className="mt-1 text-xs">
                        Tables:{" "}
                        {[selectedTable.table_number, ...selectedTable.merged_table_numbers]
                          .sort()
                          .join(", ") || "—"}
                      </p>
                      {selectedTable.is_merge_primary ? (
                        <p className="mt-1 text-xs font-medium">This is the primary table for orders &amp; QR.</p>
                      ) : (
                        <p className="mt-1 text-xs">Primary table handles orders &amp; QR for this group.</p>
                      )}
                      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-violet-200 pt-3">
                        <span className="text-xs font-medium text-violet-800">Part of merged group</span>
                        <Button
                          size="sm"
                          variant="outline"
                          className="rounded-lg border-violet-300 bg-white text-violet-800 hover:bg-violet-100"
                          disabled={saving}
                          onClick={() => void handleSplit(selectedTable)}
                        >
                          <Unlink className="mr-1 h-3.5 w-3.5" />
                          Split group
                        </Button>
                      </div>
                    </div>
                  ) : null}
                  {!selectedTable.merge_group_id ? (
                    <div className="flex flex-wrap gap-2">
                      {NEXT_STATUS_OPTIONS[selectedTable.status].map((option) => (
                        <Button
                          key={option.value}
                          size="sm"
                          className="rounded-lg"
                          disabled={statusUpdating}
                          onClick={() => void handleStatusChange(selectedTable, option.value)}
                        >
                          {option.label}
                        </Button>
                      ))}
                </div>
                  ) : null}
                <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-lg"
                      onClick={() => setQrTable(selectedTable)}
                    >
                      <QrCode className="mr-1 h-3.5 w-3.5" />
                      QR code
                    </Button>
                    {!selectedTable.merge_group_id ? (
                      <Button size="sm" variant="outline" className="rounded-lg text-red-600" disabled={saving} onClick={() => void handleDeleteTable(selectedTable)}>
                        <Trash2 className="mr-1 h-3.5 w-3.5" />
                        Remove
                      </Button>
                    ) : null}
                </div>
              </div>
            ) : (
                <p className="text-sm text-slate-500">Select a table from the floor map.</p>
            )}
          </div>
        </div>
        )}
      </motion.div>

      <Dialog open={mergeDialogOpen} onOpenChange={setMergeDialogOpen}>
        <DialogContent className="rounded-2xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Confirm table merge</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-slate-600">
            Merging tables on <span className="font-semibold">{activeFloorName}</span> for a large
            party. Combined capacity:{" "}
            <span className="font-semibold">{combinedMergeCapacity} seats</span>.
            The group stays available until a guest is assigned or seated.
          </p>
          <div className="space-y-3">
            <Label>Primary table (used for orders &amp; QR)</Label>
            <RadioGroup
              value={primaryMergeId ? String(primaryMergeId) : undefined}
              onValueChange={(value) => setPrimaryMergeId(Number(value))}
            >
              {selectedMergeTables.map((table) => (
                <label
                  key={table.id}
                  className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 px-3 py-2 hover:bg-slate-50"
                >
                  <RadioGroupItem value={String(table.id)} />
                  <div>
                    <p className="text-sm font-semibold text-slate-800">{table.table_number}</p>
                    <p className="text-xs text-slate-500">
                      {table.min_capacity}–{table.capacity} seats
                    </p>
                  </div>
                </label>
              ))}
            </RadioGroup>
          </div>
          <DialogFooter>
            <Button variant="outline" className="rounded-xl" onClick={() => setMergeDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              className="rounded-xl bg-violet-600 hover:bg-violet-700"
              disabled={saving || !primaryMergeId}
              onClick={() => void handleMerge()}
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Merge tables"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={floorDialogOpen} onOpenChange={setFloorDialogOpen}>
        <DialogContent className="rounded-2xl sm:max-w-sm">
          <DialogHeader><DialogTitle>Add Floor</DialogTitle></DialogHeader>
          <Input value={newFloorName} onChange={(e) => setNewFloorName(e.target.value)} placeholder="Ground, Terrace…" className="rounded-xl" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setFloorDialogOpen(false)}>Cancel</Button>
            <Button className="bg-orange-500 hover:bg-orange-600" disabled={saving} onClick={() => void handleCreateFloor()}>Create</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="rounded-2xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add table to {activeFloorName}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Table number</Label>
              <Input value={addForm.table_number} onChange={(e) => setAddForm((p) => ({ ...p, table_number: e.target.value }))} className="mt-1 rounded-xl" />
              {addErrors.table_number ? <p className="mt-1 text-xs text-red-600">{addErrors.table_number}</p> : null}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Min capacity</Label>
                <Input
                  type="number"
                  min={1}
                  max={maxSeatsPerTable}
                  value={addForm.min_capacity}
                  onChange={(e) => setAddForm((p) => ({ ...p, min_capacity: e.target.value }))}
                  className="mt-1 rounded-xl"
                />
                {addErrors.min_capacity ? (
                  <p className="mt-1 text-xs text-red-600">{addErrors.min_capacity}</p>
                ) : null}
              </div>
              <div>
                <Label>Max capacity</Label>
                <Input
                  type="number"
                  min={1}
                  max={maxSeatsPerTable}
                  value={addForm.capacity}
                  onChange={(e) => setAddForm((p) => ({ ...p, capacity: e.target.value }))}
                  className="mt-1 rounded-xl"
                />
                <p className="mt-1 text-xs text-muted-foreground">Max {maxSeatsPerTable} seats</p>
                {addErrors.capacity ? (
                  <p className="mt-1 text-xs text-red-600">{addErrors.capacity}</p>
                ) : null}
              </div>
            </div>
            <TableShapeSelect
              value={addForm.shape}
              onChange={(shape) => setAddForm((prev) => ({ ...prev, shape }))}
            />
            <div>
              <Label>Zone (optional)</Label>
              <Input value={addForm.zone} onChange={(e) => setAddForm((p) => ({ ...p, zone: e.target.value }))} className="mt-1 rounded-xl" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button className="bg-orange-500 hover:bg-orange-600" disabled={saving} onClick={() => void handleAddTable()}>Add Table</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={bulkOpen} onOpenChange={setBulkOpen}>
        <DialogContent className="rounded-2xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add multiple tables to {activeFloorName}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Count</Label>
              <Input type="number" min={1} max={100} value={bulkForm.count} onChange={(e) => setBulkForm((p) => ({ ...p, count: e.target.value }))} className="mt-1 rounded-xl" />
            </div>
            <div>
              <Label>Starting number / prefix</Label>
              <Input value={bulkForm.starting_number} onChange={(e) => setBulkForm((p) => ({ ...p, starting_number: e.target.value }))} className="mt-1 rounded-xl" />
              {bulkErrors.table_number ? <p className="mt-1 text-xs text-red-600">{bulkErrors.table_number}</p> : null}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Min capacity</Label>
                <Input
                  type="number"
                  min={1}
                  max={maxSeatsPerTable}
                  value={bulkForm.min_capacity}
                  onChange={(e) => setBulkForm((p) => ({ ...p, min_capacity: e.target.value }))}
                  className="mt-1 rounded-xl"
                />
                {bulkErrors.min_capacity ? (
                  <p className="mt-1 text-xs text-red-600">{bulkErrors.min_capacity}</p>
                ) : null}
              </div>
              <div>
                <Label>Max capacity</Label>
                <Input
                  type="number"
                  min={1}
                  max={maxSeatsPerTable}
                  value={bulkForm.capacity}
                  onChange={(e) => setBulkForm((p) => ({ ...p, capacity: e.target.value }))}
                  className="mt-1 rounded-xl"
                />
                <p className="mt-1 text-xs text-muted-foreground">Max {maxSeatsPerTable} seats</p>
                {bulkErrors.capacity ? (
                  <p className="mt-1 text-xs text-red-600">{bulkErrors.capacity}</p>
                ) : null}
              </div>
            </div>
            <TableShapeSelect
              value={bulkForm.shape}
              onChange={(shape) => setBulkForm((prev) => ({ ...prev, shape }))}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBulkOpen(false)}>Cancel</Button>
            <Button className="bg-orange-500 hover:bg-orange-600" disabled={saving} onClick={() => void handleBulkCreate()}>Create</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {qrTable ? (
        <TableQRModal table={qrTable} open onClose={() => setQrTable(null)} />
      ) : null}
    </OwnerPanelLayout>
  );
};

export default OwnerTables;
