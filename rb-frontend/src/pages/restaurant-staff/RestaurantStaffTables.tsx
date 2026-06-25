import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Link2, Loader2, QrCode, RefreshCw, Sparkles, Unlink } from "lucide-react";
import { toast } from "sonner";

import { AppPageTransition, RestaurantPanelLayout } from "@/components/panel/AppPanelLayout";
import StatusPill from "@/components/panel/StatusPill";
import { TableQRModal } from "@/components/tables/TableQRModal";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  MERGE_GROUP_PADDING,
  SHAPE_CLASS,
  getNextStatus,
  STATUS_CARD_CLASS,
  STATUS_LABELS,
  STATUS_TONE,
  TABLE_CARD_HEIGHT,
  TABLE_CARD_WIDTH,
} from "@/constants/tableManagement";
import { TABLE_SHAPE_LABELS } from "@/constants/tableShapes";
import StaffBranchGate, { StaffBranchBlockingView } from "@/components/staff/StaffBranchGate";
import { useStaffBranchIds } from "@/hooks/useStaffBranchContext";
import { useStaffPanelProps } from "@/hooks/useStaffPanelProps";
import { listFloors } from "@/services/floorsService";
import {
  assignTableWaiter,
  listBranchStaffMembers,
  listTables,
  mergeTables,
  splitTable,
  TablesApiError,
  updateTableGuestCount,
  updateTableStatus,
} from "@/services/tablesService";
import type { BranchStaffMember } from "@/types/table";
import type { Table, TableStatus } from "@/types/table";
import { cn } from "@/lib/utils";

const ALL_FLOORS = "all" as const;
type FloorFilter = typeof ALL_FLOORS | number;

function tableMatchesFloor(table: Table, filter: FloorFilter) {
  if (filter === ALL_FLOORS) return true;
  return table.floor === filter;
}

function getMergeGroupLabel(table: Table) {
  const partners = table.merged_table_numbers?.length ? table.merged_table_numbers : [];
  return [table.table_number, ...partners].sort().join(" + ");
}

type SidebarTransition = TableStatus | "choice" | null;

function getSidebarNextStatus(current: TableStatus): SidebarTransition {
  if (current === "available") return "choice";
  if (current === "reserved") return "choice";
  if (current === "occupied") return "cleaning";
  if (current === "cleaning") return "available";
  if (current === "inactive") return null;
  return null;
}

type SidebarTableStatusActionsProps = {
  table: Table;
  disabled?: boolean;
  onSetStatus: (table: Table, status: TableStatus) => void;
  onOpenAvailableModal: (table: Table) => void;
  onOpenReservedModal: (table: Table) => void;
};

function SidebarTableStatusActions({
  table,
  disabled,
  onSetStatus,
  onOpenAvailableModal,
  onOpenReservedModal,
}: SidebarTableStatusActionsProps) {
  if (table.merge_group_id) {
    return <p className="mt-2 text-[11px] text-violet-700">Merged — split to change status</p>;
  }

  const next = getSidebarNextStatus(table.status);

  if (next === null) {
    return <p className="mt-2 text-[11px] text-slate-500">Inactive — owner must reactivate</p>;
  }

  if (next === "choice") {
    return (
      <Button
        variant="outline"
        className="mt-2 h-8 w-full rounded-xl border-orange-100 text-xs hover:bg-orange-50"
        disabled={disabled}
        onClick={() => {
          if (table.status === "available") onOpenAvailableModal(table);
          else onOpenReservedModal(table);
        }}
      >
        Cycle Status
      </Button>
    );
  }

  return (
    <Button
      variant="outline"
      className="mt-2 h-8 w-full rounded-xl border-orange-100 text-xs hover:bg-orange-50"
      disabled={disabled}
      onClick={() => onSetStatus(table, next)}
    >
      Cycle Status
    </Button>
  );
}

type StaffTableStatusActionsProps = {
  table: Table;
  disabled?: boolean;
  onSetStatus: (table: Table, status: TableStatus) => void;
  onOpenAvailableModal: (table: Table) => void;
};

function StaffTableStatusActions({
  table,
  disabled,
  onSetStatus,
  onOpenAvailableModal,
}: StaffTableStatusActionsProps) {
  if (table.merge_group_id) {
    return <p className="mt-2 text-[11px] text-violet-700">Merged — split to change status</p>;
  }

  if (table.status === "inactive") {
    return <p className="mt-2 text-[11px] text-slate-500">Inactive — owner must reactivate</p>;
  }

  if (table.status === "available") {
    return (
      <Button
        variant="outline"
        className="mt-2 h-8 w-full rounded-xl border-orange-100 text-xs hover:bg-orange-50"
        disabled={disabled}
        onClick={() => onOpenAvailableModal(table)}
      >
        Cycle Status
      </Button>
    );
  }

  if (table.status === "reserved") {
    return (
      <div className="mt-2 flex flex-col gap-1.5">
        <Button
          variant="outline"
          className="h-8 w-full rounded-xl border-orange-100 text-xs hover:bg-orange-50"
          disabled={disabled}
          onClick={() => onSetStatus(table, "occupied")}
        >
          Guests arrived
        </Button>
        <Button
          variant="outline"
          className="h-8 w-full rounded-xl border-slate-200 text-xs hover:bg-slate-100"
          disabled={disabled}
          onClick={() => onSetStatus(table, "available")}
        >
          No-show
        </Button>
      </div>
    );
  }

  const next = getNextStatus(table.status);
  if (!next) return null;

  return (
    <Button
      variant="outline"
      className="mt-2 h-8 w-full rounded-xl border-orange-100 text-xs hover:bg-orange-50"
      disabled={disabled}
      onClick={() => onSetStatus(table, next)}
    >
      Cycle Status
    </Button>
  );
}

const RestaurantStaffTables = () => {
  const panel = useStaffPanelProps("Table Management");
  const queryClient = useQueryClient();
  const { ctx, restaurantId, branchId, isReady } = useStaffBranchIds();
  const [activeFloor, setActiveFloor] = useState<FloorFilter>(ALL_FLOORS);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [guestDraft, setGuestDraft] = useState("");
  const [mergeMode, setMergeMode] = useState(false);
  const [mergeSelection, setMergeSelection] = useState<number[]>([]);
  const [actionLoading, setActionLoading] = useState(false);
  const [availableModalTable, setAvailableModalTable] = useState<Table | null>(null);
  const [reservedModalTable, setReservedModalTable] = useState<Table | null>(null);
  const [qrTable, setQrTable] = useState<Table | null>(null);

  const floorsQuery = useQuery({
    queryKey: ["staff-floors", restaurantId, branchId],
    queryFn: () => listFloors(restaurantId!, branchId!),
    enabled: isReady && Boolean(restaurantId && branchId),
    refetchInterval: 15_000,
  });

  const tablesQuery = useQuery({
    queryKey: ["staff-tables", restaurantId, branchId],
    queryFn: () => listTables(restaurantId!, branchId!),
    enabled: isReady && Boolean(restaurantId && branchId),
    refetchInterval: 15_000,
  });

  const staffQuery = useQuery({
    queryKey: ["branch-staff", restaurantId, branchId],
    queryFn: () => listBranchStaffMembers(restaurantId!, branchId!),
    enabled: isReady && Boolean(restaurantId && branchId),
  });

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void queryClient.invalidateQueries({ queryKey: ["staff-tables", restaurantId, branchId] });
        void queryClient.invalidateQueries({ queryKey: ["staff-floors", restaurantId, branchId] });
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [branchId, queryClient, restaurantId]);

  const floors = floorsQuery.data ?? [];
  const tables = tablesQuery.data ?? [];
  const staffMembers: BranchStaffMember[] = staffQuery.data ?? [];

  const visibleTables = useMemo(
    () => tables.filter((table) => tableMatchesFloor(table, activeFloor)),
    [tables, activeFloor],
  );

  const selectedTable = useMemo(
    () => tables.find((table) => table.id === selectedId) ?? null,
    [tables, selectedId],
  );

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

  const refreshAll = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["staff-tables", restaurantId, branchId] }),
      queryClient.invalidateQueries({ queryKey: ["staff-floors", restaurantId, branchId] }),
    ]);
  }, [branchId, queryClient, restaurantId]);

  const applyTableUpdate = (updated: Table) => {
    queryClient.setQueryData<Table[]>(["staff-tables", restaurantId, branchId], (prev) =>
      (prev ?? []).map((row) => (row.id === updated.id ? updated : row)),
    );
  };

  const applyStatusChange = async (table: Table, next: TableStatus) => {
    if (!restaurantId || !branchId) return;
    if (table.merge_group_id) {
      toast.error(`Table ${table.table_number} is part of a merged group. Split the group first.`);
      return;
    }
    setActionLoading(true);
    const previous = table.status;
    const previousVersion = table.version;
    applyTableUpdate({ ...table, status: next });
    try {
      const updated = await updateTableStatus(restaurantId, branchId, table.id, {
        status: next,
        version: table.version,
      });
      applyTableUpdate(updated);
      setAvailableModalTable(null);
      setReservedModalTable(null);
    } catch (err) {
      applyTableUpdate({ ...table, status: previous, version: previousVersion });
      if (err instanceof TablesApiError) {
        if (err.status === 409) {
          await refreshAll();
          toast.error("Table was just updated by someone else. Showing latest.");
        } else {
          toast.error(err.message);
        }
      } else {
        toast.error("Failed to update status");
      }
    } finally {
      setActionLoading(false);
    }
  };

  const handleSplit = async (table: Table) => {
    if (!restaurantId || !branchId) return;
    setActionLoading(true);
    try {
      const result = await splitTable(restaurantId, branchId, table.id);
      queryClient.setQueryData<Table[]>(["staff-tables", restaurantId, branchId], (prev) =>
        (prev ?? []).map((row) => {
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
      toast.error(err instanceof TablesApiError ? err.message : "Failed to split group");
    } finally {
      setActionLoading(false);
    }
  };

  const handleAssignWaiter = async (table: Table, waiterId: string) => {
    if (!restaurantId || !branchId) return;
    setActionLoading(true);
    try {
      const waiter_id = waiterId === "none" ? null : Number(waiterId);
      const updated = await assignTableWaiter(restaurantId, branchId, table.id, waiter_id);
      applyTableUpdate(updated);
    } catch (err) {
      toast.error(err instanceof TablesApiError ? err.message : "Failed to assign waiter");
    } finally {
      setActionLoading(false);
    }
  };

  const saveGuestCount = async (table: Table) => {
    if (!restaurantId || !branchId) return;
    const guest_count = Number(guestDraft);
    if (!Number.isFinite(guest_count) || guest_count < 0) return;
    setActionLoading(true);
    try {
      const updated = await updateTableGuestCount(restaurantId, branchId, table.id, guest_count);
      applyTableUpdate(updated);
    } catch (err) {
      toast.error(err instanceof TablesApiError ? err.message : "Failed to update guest count");
    } finally {
      setActionLoading(false);
    }
  };

  const toggleMergePick = (table: Table) => {
    if (!mergeMode) return;
    if (table.merge_group_id) {
      toast.error(`Table ${table.table_number} is already part of a merged group.`);
      return;
    }
    if (table.status !== "available" && table.status !== "reserved") {
      toast.error(`Table ${table.table_number} cannot be merged (status: ${table.status}).`);
      return;
    }
    setMergeSelection((prev) =>
      prev.includes(table.id) ? prev.filter((id) => id !== table.id) : [...prev, table.id],
    );
  };

  const confirmMerge = async () => {
    if (!restaurantId || !branchId || mergeSelection.length < 2) return;
    setActionLoading(true);
    try {
      await mergeTables(restaurantId, branchId, {
        table_ids: mergeSelection,
        primary_table_id: mergeSelection[0],
      });
      setMergeSelection([]);
      setMergeMode(false);
      await refreshAll();
      toast.success("Tables merged — group marked occupied");
    } catch (err) {
      toast.error(err instanceof TablesApiError ? err.message : "Failed to merge tables");
    } finally {
      setActionLoading(false);
    }
  };

  useEffect(() => {
    if (selectedTable) setGuestDraft(String(selectedTable.guest_count ?? 0));
  }, [selectedTable]);

  if (!isReady) {
    return (
      <RestaurantPanelLayout {...panel} pageTitle="Table Management">
        <AppPageTransition>
          <StaffBranchBlockingView context={ctx} />
        </AppPageTransition>
      </RestaurantPanelLayout>
    );
  }

  const loading = floorsQuery.isLoading || tablesQuery.isLoading;

  return (
    <RestaurantPanelLayout {...panel} pageTitle="Table Management">
      <AppPageTransition>
        <div className="space-y-6">
          <section className="rounded-3xl border border-orange-100/70 bg-white p-5 shadow-xl shadow-slate-200/45">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="inline-flex items-center gap-2 rounded-full border border-orange-100 bg-orange-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-orange-600">
                  <Sparkles className="h-3.5 w-3.5" /> Live Floor Control
                </p>
                <h1 className="mt-3 text-2xl font-semibold text-slate-900">Table Management</h1>
                <p className="mt-1 text-sm text-slate-500">Live operations — status, waiter, guest count, merge/split.</p>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" className="rounded-xl" onClick={() => void refreshAll()} disabled={loading}>
                  <RefreshCw className={cn("mr-1 h-4 w-4", loading && "animate-spin")} />
                  Refresh
                </Button>
                <Button
                  variant={mergeMode ? "default" : "outline"}
                  className={cn("rounded-xl", mergeMode && "bg-violet-600 hover:bg-violet-700")}
                  disabled={activeFloor === ALL_FLOORS}
                  title={activeFloor === ALL_FLOORS ? "Select a specific floor to merge tables" : undefined}
                  onClick={() => {
                    if (mergeMode) {
                      setMergeMode(false);
                      setMergeSelection([]);
                    } else setMergeMode(true);
                  }}
                >
                  <Link2 className="mr-1 h-4 w-4" />
                  {mergeMode ? "Cancel merge" : "Merge tables"}
                </Button>
                {mergeMode && mergeSelection.length >= 2 ? (
                  <Button className="rounded-xl bg-violet-600 hover:bg-violet-700" disabled={actionLoading} onClick={() => void confirmMerge()}>
                    Merge ({mergeSelection.length})
                  </Button>
                ) : null}
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActiveFloor(ALL_FLOORS)}
                className={cn(
                  "rounded-full px-4 py-2 text-sm font-semibold",
                  activeFloor === ALL_FLOORS ? "bg-orange-500 text-white" : "bg-slate-100 text-slate-600",
                )}
              >
                All floors
              </button>
              {floors.map((floor) => (
                <button
                  key={floor.id}
                  type="button"
                  onClick={() => {
                    setActiveFloor(floor.id);
                    setMergeMode(false);
                    setMergeSelection([]);
                  }}
                  className={cn(
                    "rounded-full px-4 py-2 text-sm font-semibold",
                    activeFloor === floor.id ? "bg-orange-500 text-white" : "bg-slate-100 text-slate-600",
                  )}
                >
                  {floor.name} ({floor.table_count})
                </button>
              ))}
            </div>
          </section>

          <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
            <div className="relative min-h-[620px] overflow-hidden rounded-3xl border border-slate-100 bg-white p-4 shadow-xl shadow-slate-200/45">
              {loading ? (
                <div className="flex h-[580px] items-center justify-center">
                  <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
                </div>
              ) : (
                <div className="relative h-[580px]">
                  <div className="pointer-events-none absolute inset-0 opacity-30 [background-image:linear-gradient(rgba(15,23,42,0.08)_1px,transparent_1px),linear-gradient(90deg,rgba(15,23,42,0.08)_1px,transparent_1px)] [background-size:32px_32px]" />
                  {Array.from(mergeGroupsOnCanvas.entries()).map(([groupId, members]) => {
                    const minX = Math.min(...members.map((t) => t.position_x ?? 40)) - MERGE_GROUP_PADDING;
                    const minY = Math.min(...members.map((t) => t.position_y ?? 40)) - MERGE_GROUP_PADDING;
                    const maxX = Math.max(...members.map((t) => (t.position_x ?? 40) + TABLE_CARD_WIDTH)) + MERGE_GROUP_PADDING;
                    const maxY = Math.max(...members.map((t) => (t.position_y ?? 40) + TABLE_CARD_HEIGHT)) + MERGE_GROUP_PADDING;
                    const primary = members.find((t) => t.is_merge_primary) ?? members[0];
                    return (
                      <div
                        key={groupId}
                        className="pointer-events-none absolute rounded-2xl border-2 border-dashed border-violet-500 bg-violet-100/35"
                        style={{ left: minX, top: minY, width: maxX - minX, height: maxY - minY }}
                      >
                        <div className="absolute -top-3 left-3 rounded-full bg-violet-600 px-2.5 py-0.5 text-[10px] font-bold text-white">
                          Merged · {getMergeGroupLabel(primary)}
                        </div>
                      </div>
                    );
                  })}
                  {visibleTables.map((table, idx) => (
                    <div
                      key={table.id}
                      className="absolute z-10"
                      style={{ left: table.position_x ?? 40, top: table.position_y ?? 40 }}
                    >
                      <motion.button
                        type="button"
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ duration: 0.25, delay: idx * 0.02 }}
                        onClick={() => {
                          if (mergeMode) toggleMergePick(table);
                          else setSelectedId(table.id);
                        }}
                        className={cn(
                          "border px-3 py-2 text-left text-xs font-semibold shadow-md transition-all",
                          SHAPE_CLASS[table.shape],
                          table.merge_group_id ? "border-violet-400 bg-violet-50" : STATUS_CARD_CLASS[table.status],
                          selectedId === table.id && "ring-2 ring-orange-400",
                          mergeMode && mergeSelection.includes(table.id) && "ring-2 ring-violet-600",
                        )}
                      >
                      <div className="flex items-center justify-between gap-1">
                        <span>{table.table_number}</span>
                        {table.status === "occupied" ? (
                          <motion.span
                            animate={{ opacity: [0.35, 0.9, 0.35] }}
                            transition={{ repeat: Infinity, duration: 1.4 }}
                            className="h-2.5 w-2.5 rounded-full bg-orange-500"
                          />
                        ) : null}
                      </div>
                      <div className="text-[10px] text-slate-600">
                        {table.guest_count}/{table.capacity} guests
                      </div>
                      {table.floor_name && activeFloor === ALL_FLOORS ? (
                        <div className="text-[10px] text-slate-500">{table.floor_name}</div>
                      ) : null}
                      </motion.button>
                      {!mergeMode && table.status !== "inactive" ? (
                        <button
                          type="button"
                          onClick={() => setQrTable(table)}
                          title="Show QR code"
                          className="absolute -right-1 -top-1 z-20 rounded-full border border-slate-200 bg-white p-0.5 text-slate-600 shadow-sm hover:bg-orange-50 hover:text-orange-600"
                        >
                          <QrCode className="h-2.5 w-2.5" />
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <aside className="space-y-3 rounded-3xl border border-slate-100 bg-white p-4 shadow-lg shadow-slate-200/45">
              <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-slate-500">Service Controls</h2>
              {selectedTable ? (
                <div className="rounded-2xl border border-orange-100 bg-orange-50/40 p-3 text-sm">
                  <p className="font-semibold text-slate-800">{selectedTable.table_number}</p>
                  <p className="text-xs text-slate-500">{selectedTable.floor_name || "Unassigned"} · {TABLE_SHAPE_LABELS[selectedTable.shape]}</p>
                  <div className="mt-2 flex items-center gap-2">
                    <StatusPill label={STATUS_LABELS[selectedTable.status]} tone={STATUS_TONE[selectedTable.status]} />
                  </div>
                  {selectedTable.merge_group_id ? (
                    <div className="mt-3 rounded-xl border border-violet-200 bg-violet-50 p-2 text-xs text-violet-900">
                      <p className="font-semibold">Merged group · {getMergeGroupLabel(selectedTable)}</p>
                      <p className="mt-1">Part of merged group — split first to change status.</p>
                      <Button size="sm" variant="outline" className="mt-2 w-full rounded-lg" disabled={actionLoading} onClick={() => void handleSplit(selectedTable)}>
                        <Unlink className="mr-1 h-3.5 w-3.5" />
                        Split group
                      </Button>
                    </div>
                  ) : (
                    <StaffTableStatusActions
                      table={selectedTable}
                      disabled={actionLoading}
                      onSetStatus={(table, status) => void applyStatusChange(table, status)}
                      onOpenAvailableModal={setAvailableModalTable}
                    />
                  )}
                  <div className="mt-3 space-y-2">
                    <Label className="text-xs">Waiter</Label>
                    <Select
                      value={selectedTable.waiter_id ? String(selectedTable.waiter_id) : "none"}
                      onValueChange={(value) => void handleAssignWaiter(selectedTable, value)}
                    >
                      <SelectTrigger className="h-8 rounded-lg text-xs">
                        <SelectValue placeholder="Assign waiter" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Unassign</SelectItem>
                        {staffMembers.map((member) => (
                          <SelectItem key={member.id} value={String(member.waiter_id)}>
                            {member.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="mt-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <Label className="text-xs">Guest count</Label>
                      {selectedTable.status !== "inactive" ? (
                        <button
                          type="button"
                          onClick={() => setQrTable(selectedTable)}
                          title="Show QR code"
                          className="rounded-md p-1 text-slate-500 hover:bg-orange-50 hover:text-orange-600"
                        >
                          <QrCode className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                    <div className="flex gap-2">
                      <Input
                        type="number"
                        min={0}
                        max={selectedTable.capacity}
                        value={guestDraft}
                        onChange={(e) => setGuestDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") void saveGuestCount(selectedTable);
                        }}
                        className="h-8 rounded-lg text-xs"
                      />
                      <Button size="sm" className="h-8 rounded-lg" disabled={actionLoading} onClick={() => void saveGuestCount(selectedTable)}>
                        Save
                      </Button>
                    </div>
                  </div>
                </div>
              ) : null}
              {visibleTables.map((table) => (
                <div key={`control-${table.id}`} className="rounded-2xl border border-slate-100 bg-slate-50 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-800">{table.table_number}</p>
                    <div className="flex items-center gap-1">
                      {table.status !== "inactive" ? (
                        <button
                          type="button"
                          onClick={() => setQrTable(table)}
                          title="Show QR code"
                          className="rounded-md p-1 text-slate-500 hover:bg-orange-50 hover:text-orange-600"
                        >
                          <QrCode className="h-3 w-3" />
                        </button>
                      ) : null}
                      <Badge className={cn("rounded-full border px-2 py-0.5 text-[11px] capitalize", STATUS_CARD_CLASS[table.status])}>
                        {STATUS_LABELS[table.status]}
                      </Badge>
                    </div>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {table.guest_count}/{table.capacity} seated · {table.waiter_name || "No waiter"}
                  </p>
                  {!table.merge_group_id ? (
                    <SidebarTableStatusActions
                      table={table}
                      disabled={actionLoading}
                      onSetStatus={(row, status) => void applyStatusChange(row, status)}
                      onOpenAvailableModal={setAvailableModalTable}
                      onOpenReservedModal={setReservedModalTable}
                    />
                  ) : (
                    <p className="mt-2 text-[11px] text-violet-700">Merged — split to change status</p>
                  )}
                </div>
              ))}
            </aside>
          </div>
        </div>
      </AppPageTransition>

      <Dialog open={availableModalTable != null} onOpenChange={(open) => !open && setAvailableModalTable(null)}>
        <DialogContent className="rounded-2xl sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {availableModalTable ? `Table ${availableModalTable.table_number}` : "Table"}
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-slate-600">This table is available. What would you like to do?</p>
          <DialogFooter className="flex flex-col gap-2 sm:flex-col sm:space-x-0">
            <Button
              className="w-full rounded-xl bg-orange-500 hover:bg-orange-600"
              disabled={actionLoading || !availableModalTable}
              onClick={() => {
                if (availableModalTable) void applyStatusChange(availableModalTable, "occupied");
              }}
            >
              Seat walk-in
            </Button>
            <Button
              variant="outline"
              className="w-full rounded-xl"
              disabled={actionLoading || !availableModalTable}
              onClick={() => {
                if (availableModalTable) void applyStatusChange(availableModalTable, "reserved");
              }}
            >
              Mark reserved
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={reservedModalTable != null} onOpenChange={(open) => !open && setReservedModalTable(null)}>
        <DialogContent className="rounded-2xl sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {reservedModalTable ? `Table ${reservedModalTable.table_number}` : "Table"}
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-slate-600">This table is reserved. What happened?</p>
          <DialogFooter className="flex flex-col gap-2 sm:flex-col sm:space-x-0">
            <Button
              className="w-full rounded-xl bg-orange-500 hover:bg-orange-600"
              disabled={actionLoading || !reservedModalTable}
              onClick={() => {
                if (reservedModalTable) void applyStatusChange(reservedModalTable, "occupied");
              }}
            >
              Guests arrived
            </Button>
            <Button
              variant="outline"
              className="w-full rounded-xl"
              disabled={actionLoading || !reservedModalTable}
              onClick={() => {
                if (reservedModalTable) void applyStatusChange(reservedModalTable, "available");
              }}
            >
              No-show / Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {qrTable ? (
        <TableQRModal table={qrTable} open onClose={() => setQrTable(null)} />
      ) : null}
    </RestaurantPanelLayout>
  );
};

export default RestaurantStaffTables;
