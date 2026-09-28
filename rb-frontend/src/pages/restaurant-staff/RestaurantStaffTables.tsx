import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link2, Loader2, QrCode, RefreshCw, Unlink } from "lucide-react";
import { toast } from "sonner";

import { AppPageTransition, RestaurantPanelLayout } from "@/components/panel/AppPanelLayout";
import StatusPill from "@/components/panel/StatusPill";
import { TableQRModal } from "@/components/tables/TableQRModal";
import FloorPlanTableNode from "@/components/tables/FloorPlanTableNode";
import FloorPlanLegend from "@/components/tables/FloorPlanLegend";
import { GuestQrCodesSection } from "@/components/tables/GuestQrCodesSection";
import { normalizePublicUrl } from "@/lib/publicUrl";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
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
  STATUS_LABELS,
  STATUS_TONE,
  TABLE_CARD_HEIGHT,
  TABLE_CARD_WIDTH,
  tablePartyCapacity,
} from "@/constants/tableManagement";
import { StaffBranchBlockingView } from "@/components/staff/StaffBranchGate";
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
  updateTable,
  updateTableGuestCount,
  updateTableStatus,
} from "@/services/tablesService";
import type { BranchStaffMember, Table, TableStatus } from "@/types/table";
import {
  getStaffBranchName,
  getStaffId,
  getStaffRestaurantSlug,
  isStaffFloorManager,
} from "@/lib/staffAuth";
import { canServiceAssignedTable } from "@/lib/tableServiceAccess";
import { cn } from "@/lib/utils";

const ALL_FLOORS = "all" as const;
type FloorFilter = typeof ALL_FLOORS | number;

/** Staff-facing status options (exact next states, not a hidden cycle). */
const STAFF_STATUS_OPTIONS: { value: TableStatus; label: string }[] = [
  { value: "available", label: "Available" },
  { value: "reserved", label: "Reserved" },
  { value: "occupied", label: "Occupied" },
  { value: "cleaning", label: "Needs cleaning" },
];

const ALLOWED_STATUS_FROM: Record<TableStatus, TableStatus[]> = {
  available: ["available", "reserved", "occupied"],
  reserved: ["reserved", "occupied", "available"],
  occupied: ["occupied", "cleaning", "available"],
  cleaning: ["cleaning", "available"],
  inactive: ["inactive"],
};

function tableMatchesFloor(table: Table, filter: FloorFilter) {
  if (filter === ALL_FLOORS) return true;
  return table.floor === filter;
}

function mergeGroupTitle(members: Table[], primary: Table) {
  const seats = members.reduce((sum, t) => sum + t.capacity, 0);
  return `${primary.table_number} · merged (${members.length} tables, ${seats} seats)`;
}

type ConfirmAction =
  | { type: "split"; table: Table }
  | { type: "clear"; table: Table; members: Table[] }
  | null;

const RestaurantStaffTables = () => {
  const panel = useStaffPanelProps("Table Management");
  const queryClient = useQueryClient();
  const { ctx, restaurantId, branchId, isReady } = useStaffBranchIds();
  const isFloorManager = isStaffFloorManager();
  const myStaffId = getStaffId();
  const restaurantSlug = getStaffRestaurantSlug();
  const branchName = getStaffBranchName() || "Branch";
  const [activeFloor, setActiveFloor] = useState<FloorFilter>(ALL_FLOORS);
  const [myTablesOnly, setMyTablesOnly] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [guestDraft, setGuestDraft] = useState("");
  const [mergeMode, setMergeMode] = useState(false);
  const [mergeSelection, setMergeSelection] = useState<number[]>([]);
  const [showGuestQrs, setShowGuestQrs] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [qrTable, setQrTable] = useState<Table | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const positionSaveTimers = useRef<Record<number, number>>({});
  const serviceControlRowRefs = useRef(new Map<number, HTMLLIElement>());
  const prevExpandedServiceRowId = useRef<number | null>(null);
  const [serviceRowFlashId, setServiceRowFlashId] = useState<number | null>(null);

  const menuUrl = useMemo(() => {
    if (!restaurantId || !branchId) return null;
    return normalizePublicUrl(
      null,
      `/digital-menu/${restaurantSlug || restaurantId}?branch=${branchId}`,
    );
  }, [restaurantId, branchId, restaurantSlug]);

  const tablesQueryKey = useMemo(
    () => ["staff-tables", restaurantId, branchId, myTablesOnly] as const,
    [restaurantId, branchId, myTablesOnly],
  );

  const floorsQuery = useQuery({
    queryKey: ["staff-floors", restaurantId, branchId],
    queryFn: () => listFloors(restaurantId!, branchId!),
    enabled: isReady && Boolean(restaurantId && branchId),
    refetchInterval: 15_000,
  });

  const tablesQuery = useQuery({
    queryKey: tablesQueryKey,
    queryFn: () =>
      listTables(restaurantId!, branchId!, myTablesOnly ? { assigned_to_me: true } : undefined),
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

  /** Prefer primary when selecting any member of a merged group. */
  const resolveSelectionTarget = useCallback(
    (table: Table) => {
      if (!table.merge_group_id) return table;
      const members = tables.filter((t) => t.merge_group_id === table.merge_group_id);
      return members.find((t) => t.is_merge_primary) ?? members[0] ?? table;
    },
    [tables],
  );

  const selectedTable = useMemo(() => {
    const raw = tables.find((table) => table.id === selectedId) ?? null;
    return raw ? resolveSelectionTarget(raw) : null;
  }, [tables, selectedId, resolveSelectionTarget]);

  const selectedMergeMembers = useMemo(() => {
    if (!selectedTable?.merge_group_id) return [];
    return tables
      .filter((t) => t.merge_group_id === selectedTable.merge_group_id)
      .sort((a, b) => a.table_number.localeCompare(b.table_number, undefined, { numeric: true }));
  }, [tables, selectedTable]);

  const selectedCapacity = useMemo(() => {
    if (!selectedTable) return 0;
    return tablePartyCapacity(selectedTable).max;
  }, [selectedTable]);

  const refreshAll = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["staff-tables", restaurantId, branchId] }),
      queryClient.invalidateQueries({ queryKey: ["staff-floors", restaurantId, branchId] }),
    ]);
  }, [branchId, queryClient, restaurantId]);

  const canServiceTable = useCallback(
    (table: Table) => canServiceAssignedTable(table, myStaffId, tables, isFloorManager),
    [isFloorManager, myStaffId, tables],
  );

  const applyTableUpdate = (updated: Table) => {
    queryClient.setQueryData<Table[]>(tablesQueryKey, (prev) => {
      const rows = prev ?? [];
      if (myTablesOnly && updated.waiter_id == null) {
        return rows.filter((row) => row.id !== updated.id);
      }
      const exists = rows.some((row) => row.id === updated.id);
      if (!exists) {
        return myTablesOnly ? rows : [...rows, updated];
      }
      return rows.map((row) => (row.id === updated.id ? updated : row));
    });
  };

  const applyStatusChange = async (table: Table, next: TableStatus) => {
    if (!restaurantId || !branchId) return;
    if (table.status === next) return;
    if (!canServiceTable(table)) {
      toast.error("You can only update tables assigned to you.");
      return;
    }
    setActionLoading(true);
    try {
      const updated = await updateTableStatus(restaurantId, branchId, table.id, {
        status: next,
        version: table.version,
      });
      await refreshAll();
      applyTableUpdate(updated);
      toast.success(`Status set to ${STATUS_LABELS[next].toLowerCase()}`);
    } catch (err) {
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
      queryClient.setQueryData<Table[]>(tablesQueryKey, (prev) =>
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
      toast.success("Tables split — each is independent again (marked for cleaning)");
    } catch (err) {
      toast.error(err instanceof TablesApiError ? err.message : "Failed to split group");
    } finally {
      setActionLoading(false);
      setConfirmAction(null);
    }
  };

  const handleClearTable = async (table: Table) => {
    if (!restaurantId || !branchId) return;
    setActionLoading(true);
    try {
      await updateTableStatus(restaurantId, branchId, table.id, {
        status: "available",
        version: table.version,
      });
      const cleared = await assignTableWaiter(restaurantId, branchId, table.id, null);
      await updateTableGuestCount(restaurantId, branchId, table.id, 0);
      await refreshAll();
      applyTableUpdate({ ...cleared, guest_count: 0, status: "available" });
      toast.success("Table cleared — available again");
    } catch (err) {
      toast.error(err instanceof TablesApiError ? err.message : "Failed to clear table");
      await refreshAll();
    } finally {
      setActionLoading(false);
      setConfirmAction(null);
    }
  };

  const handleAssignWaiter = async (table: Table, waiterId: string) => {
    if (!restaurantId || !branchId) return;
    setActionLoading(true);
    try {
      const waiter_id = waiterId === "none" ? null : Number(waiterId);
      const updated = await assignTableWaiter(restaurantId, branchId, table.id, waiter_id);
      if (myTablesOnly) {
        // Server is source of truth for "mine" — refetch so reassignment drops from this view.
        await refreshAll();
      } else {
        applyTableUpdate(updated);
      }
    } catch (err) {
      toast.error(err instanceof TablesApiError ? err.message : "Failed to assign waiter");
    } finally {
      setActionLoading(false);
    }
  };

  const saveGuestCount = async (table: Table) => {
    if (!restaurantId || !branchId) return;
    if (!canServiceTable(table)) {
      toast.error("You can only update tables assigned to you.");
      return;
    }
    const guest_count = Number(guestDraft);
    if (!Number.isFinite(guest_count) || guest_count < 0) {
      toast.error("Enter a valid guest count");
      return;
    }
    if (guest_count > selectedCapacity) {
      toast.error(`Guest count cannot exceed ${selectedCapacity} seats`);
      return;
    }
    setActionLoading(true);
    try {
      const updated = await updateTableGuestCount(restaurantId, branchId, table.id, guest_count);
      applyTableUpdate(updated);
      toast.success("Guest count saved");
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
      toast.success("Tables merged — still available until a guest is assigned");
    } catch (err) {
      toast.error(err instanceof TablesApiError ? err.message : "Failed to merge tables");
    } finally {
      setActionLoading(false);
    }
  };

  const onDragStart = (event: DragEvent<HTMLButtonElement>, tableId: number) => {
    event.dataTransfer.setData("text/plain", String(tableId));
    event.dataTransfer.effectAllowed = "move";
  };

  const schedulePositionSave = (tableId: number, position_x: number, position_y: number) => {
    if (!restaurantId || !branchId) return;
    if (positionSaveTimers.current[tableId]) {
      window.clearTimeout(positionSaveTimers.current[tableId]);
    }
    positionSaveTimers.current[tableId] = window.setTimeout(() => {
      void updateTable(restaurantId, branchId, tableId, { position_x, position_y })
        .then((updated) => {
          applyTableUpdate(updated);
        })
        .catch((err) => {
          toast.error(err instanceof TablesApiError ? err.message : "Failed to save position");
          void refreshAll();
        });
    }, 600);
  };

  const onFloorDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!isFloorManager || mergeMode || !restaurantId || !branchId) return;
    const id = Number(event.dataTransfer.getData("text/plain"));
    if (!Number.isFinite(id)) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const position_x = Math.max(10, event.clientX - rect.left - TABLE_CARD_WIDTH / 2);
    const position_y = Math.max(10, event.clientY - rect.top - TABLE_CARD_HEIGHT / 2);
    queryClient.setQueryData<Table[]>(tablesQueryKey, (prev) =>
      (prev ?? []).map((table) => (table.id === id ? { ...table, position_x, position_y } : table)),
    );
    schedulePositionSave(id, position_x, position_y);
  };

  useEffect(() => {
    if (selectedTable) setGuestDraft(String(selectedTable.guest_count ?? 0));
  }, [selectedTable]);

  /** Bring the newly expanded Service controls row into view; skip on collapse. */
  useEffect(() => {
    const expandedRowId = selectedTable?.id ?? null;
    const previousId = prevExpandedServiceRowId.current;
    prevExpandedServiceRowId.current = expandedRowId;

    if (expandedRowId == null) {
      setServiceRowFlashId(null);
      return;
    }
    if (expandedRowId === previousId) return;

    let cancelled = false;
    let innerFrame = 0;
    setServiceRowFlashId(expandedRowId);

    // Wait for expanded panel height to lay out before scrolling.
    const outerFrame = window.requestAnimationFrame(() => {
      innerFrame = window.requestAnimationFrame(() => {
        if (cancelled) return;
        const row = serviceControlRowRefs.current.get(expandedRowId);
        row?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
      });
    });
    const clearFlash = window.setTimeout(() => {
      if (!cancelled) setServiceRowFlashId(null);
    }, 700);

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(outerFrame);
      window.cancelAnimationFrame(innerFrame);
      window.clearTimeout(clearFlash);
    };
  }, [selectedTable?.id]);

  useEffect(() => {
    const timers = positionSaveTimers.current;
    return () => {
      Object.values(timers).forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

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
        <div className="space-y-4">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl font-semibold text-slate-900">Table management</h1>
                <p className="mt-0.5 text-sm text-slate-500">
                  {isFloorManager
                    ? "Update status, assign waiters, and merge tables for large parties."
                    : "Update status and guest count on tables assigned to you."}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  className="rounded-xl"
                  onClick={() => void refreshAll()}
                  disabled={loading}
                >
                  <RefreshCw className={cn("mr-1 h-4 w-4", loading && "animate-spin")} />
                  Refresh
                </Button>
                <Button
                  variant={showGuestQrs ? "default" : "outline"}
                  className={cn(
                    "rounded-xl",
                    showGuestQrs && "bg-slate-900 text-white hover:bg-slate-800",
                  )}
                  onClick={() => setShowGuestQrs((prev) => !prev)}
                >
                  <QrCode className="mr-1 h-4 w-4" />
                  {showGuestQrs ? "Hide Guest QRs" : "Guest QRs"}
                </Button>
                {isFloorManager ? (
                  <>
                    <Button
                      variant={mergeMode ? "default" : "outline"}
                      className={cn("rounded-xl", mergeMode && "bg-violet-600 hover:bg-violet-700")}
                      disabled={activeFloor === ALL_FLOORS}
                      title={
                        activeFloor === ALL_FLOORS
                          ? "Select a specific floor to merge tables"
                          : undefined
                      }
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
                      <Button
                        className="rounded-xl bg-violet-600 hover:bg-violet-700"
                        disabled={actionLoading}
                        onClick={() => void confirmMerge()}
                      >
                        Confirm merge ({mergeSelection.length})
                      </Button>
                    ) : null}
                  </>
                ) : null}
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setMyTablesOnly(false);
                  setSelectedId(null);
                }}
                className={cn(
                  "rounded-full px-3.5 py-1.5 text-sm font-medium",
                  !myTablesOnly ? "bg-slate-800 text-white" : "bg-slate-100 text-slate-600",
                )}
              >
                All tables
              </button>
              <button
                type="button"
                onClick={() => {
                  setMyTablesOnly(true);
                  setSelectedId(null);
                  setMergeMode(false);
                  setMergeSelection([]);
                }}
                className={cn(
                  "rounded-full px-3.5 py-1.5 text-sm font-medium",
                  myTablesOnly ? "bg-orange-500 text-white" : "bg-slate-100 text-slate-600",
                )}
              >
                My tables
              </button>
              <span className="mx-1 hidden h-5 w-px bg-slate-200 sm:inline-block" aria-hidden />
              <button
                type="button"
                onClick={() => setActiveFloor(ALL_FLOORS)}
                className={cn(
                  "rounded-full px-3.5 py-1.5 text-sm font-medium",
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
                    "rounded-full px-3.5 py-1.5 text-sm font-medium",
                    activeFloor === floor.id ? "bg-orange-500 text-white" : "bg-slate-100 text-slate-600",
                  )}
                >
                  {floor.name} ({floor.table_count})
                </button>
              ))}
            </div>
            {mergeMode ? (
              <p className="mt-3 rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-xs text-violet-900">
                Tap free tables on this floor to select them, then confirm merge.
              </p>
            ) : null}
          </section>

          {showGuestQrs ? (
            <GuestQrCodesSection
              branchName={branchName}
              menuUrl={menuUrl}
            />
          ) : null}

          <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
            <div className="relative min-h-[620px] overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
              {loading ? (
                <div className="flex h-[580px] items-center justify-center">
                  <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
                </div>
              ) : (
                <div
                  className="relative min-h-[580px] overflow-auto rounded-xl border border-slate-100 bg-slate-50/80"
                  onDragOver={(event) => {
                    if (!mergeMode) event.preventDefault();
                  }}
                  onDrop={onFloorDrop}
                >
                  <div
                    className="pointer-events-none absolute inset-0 opacity-60"
                    style={{
                      backgroundImage: "radial-gradient(circle, #cbd5e1 1.2px, transparent 1.2px)",
                      backgroundSize: "24px 24px",
                    }}
                  />
                  <FloorPlanLegend absolute />
                  {!mergeMode ? (
                    <p className="pointer-events-none absolute right-3 top-3 z-20 rounded-lg bg-white/90 px-2.5 py-1 text-[11px] text-slate-500 shadow-sm">
                      Drag tables to rearrange
                    </p>
                  ) : null}

                  {Array.from(mergeGroupsOnCanvas.entries()).map(([groupId, members]) => {
                    const minX =
                      Math.min(...members.map((t) => t.position_x ?? 40)) - MERGE_GROUP_PADDING;
                    const minY =
                      Math.min(...members.map((t) => t.position_y ?? 40)) - MERGE_GROUP_PADDING;
                    const maxX =
                      Math.max(...members.map((t) => (t.position_x ?? 40) + TABLE_CARD_WIDTH)) +
                      MERGE_GROUP_PADDING;
                    const maxY =
                      Math.max(...members.map((t) => (t.position_y ?? 40) + TABLE_CARD_HEIGHT)) +
                      MERGE_GROUP_PADDING;
                    const primary = members.find((t) => t.is_merge_primary) ?? members[0];
                    const selectedGroup =
                      selectedTable?.merge_group_id != null &&
                      selectedTable.merge_group_id === groupId;
                    return (
                      <button
                        key={groupId}
                        type="button"
                        className={cn(
                          "absolute z-[5] rounded-2xl border-2 border-violet-500 bg-violet-500/10 text-left transition-shadow",
                          selectedGroup && "ring-2 ring-orange-400 ring-offset-2",
                        )}
                        style={{ left: minX, top: minY, width: maxX - minX, height: maxY - minY }}
                        onClick={() => setSelectedId(primary.id)}
                        title={mergeGroupTitle(members, primary)}
                      >
                        <span className="absolute -top-3 left-3 max-w-[calc(100%-1.5rem)] truncate rounded-full bg-violet-600 px-2.5 py-0.5 text-[10px] font-semibold text-white shadow">
                          {mergeGroupTitle(members, primary)}
                        </span>
                      </button>
                    );
                  })}

                  {visibleTables.map((table) => {
                    const target = resolveSelectionTarget(table);
                    const isSelected =
                      selectedTable?.id === target.id ||
                      (selectedTable?.merge_group_id != null &&
                        selectedTable.merge_group_id === table.merge_group_id);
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
                          merged={Boolean(table.merge_group_id)}
                          isPrimary={Boolean(table.is_merge_primary)}
                          mergeMember={Boolean(table.merge_group_id) && !table.is_merge_primary}
                          selected={isSelected && !table.merge_group_id}
                          mergeSelected={mergeMode && mergeSelection.includes(table.id)}
                          floorName={
                            table.floor_name && activeFloor === ALL_FLOORS ? table.floor_name : null
                          }
                          title={`${table.table_number} · ${STATUS_LABELS[table.status]} · ${table.capacity} seats${
                            table.waiter_name ? ` · ${table.waiter_name}` : ""
                          }`}
                          draggable={isFloorManager && !mergeMode}
                          onDragStart={(event) => onDragStart(event, table.id)}
                          onClick={() => {
                            if (mergeMode) toggleMergePick(table);
                            else setSelectedId(target.id);
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <aside className="flex max-h-[calc(100dvh-10rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="shrink-0 border-b border-slate-100 px-4 py-3">
                <h2 className="text-sm font-semibold text-slate-800">Service controls</h2>
                <p className="mt-0.5 text-[11px] text-slate-500">Tap a row to manage that table.</p>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto p-2">
                {visibleTables.filter((t) => !t.merge_group_id || t.is_merge_primary).length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-3 py-6 text-center text-sm text-slate-500">
                    {myTablesOnly
                      ? "No tables assigned to you. Switch to All tables, or ask a manager to assign you."
                      : "No tables on this floor."}
                  </p>
                ) : (
                  <ul className="space-y-1">
                    {visibleTables
                      .filter((t) => !t.merge_group_id || t.is_merge_primary)
                      .map((table) => {
                        const members = table.merge_group_id
                          ? tables.filter((t) => t.merge_group_id === table.merge_group_id)
                          : [table];
                        const seats = members.reduce((s, m) => s + m.capacity, 0);
                        const guests = table.guest_count ?? 0;
                        const isMerged = Boolean(table.merge_group_id);
                        const expanded =
                          selectedTable?.id === table.id ||
                          (selectedTable?.merge_group_id != null &&
                            selectedTable.merge_group_id === table.merge_group_id);
                        const displayTable = expanded && selectedTable ? selectedTable : table;
                        const capacity = expanded ? selectedCapacity : seats;
                        const mergeMembers = expanded ? selectedMergeMembers : members;
                        const canEditService = canServiceTable(displayTable);

                        return (
                          <li
                            key={table.id}
                            ref={(node) => {
                              if (node) serviceControlRowRefs.current.set(table.id, node);
                              else serviceControlRowRefs.current.delete(table.id);
                            }}
                            className={cn(
                              "rounded-xl border transition-[colors,box-shadow,background-color] duration-300",
                              expanded
                                ? "border-orange-300 bg-orange-50/40"
                                : "border-slate-200 bg-white hover:border-slate-300",
                              serviceRowFlashId === table.id &&
                                "border-orange-500 bg-orange-100 ring-2 ring-orange-400 ring-offset-1",
                            )}
                          >
                            <button
                              type="button"
                              className="flex w-full items-center gap-2 px-2.5 py-2 text-left"
                              onClick={() =>
                                setSelectedId((prev) => (prev === table.id && expanded ? null : table.id))
                              }
                              aria-expanded={expanded}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="truncate text-sm font-semibold text-slate-900">
                                    {isMerged
                                      ? `${table.table_number} · merged`
                                      : `Table ${table.table_number}`}
                                  </span>
                                  <StatusPill
                                    label={STATUS_LABELS[table.status]}
                                    tone={STATUS_TONE[table.status]}
                                  />
                                </div>
                                <p className="mt-0.5 truncate text-[11px] text-slate-500">
                                  {guests}/{seats} seated ·{" "}
                                  {table.waiter_name || "No waiter assigned"}
                                </p>
                              </div>
                              <span className="shrink-0 text-[10px] font-medium text-slate-400">
                                {expanded ? "Hide" : "Manage"}
                              </span>
                            </button>

                            {expanded ? (
                              <div
                                className="space-y-3 border-t border-orange-100 px-2.5 pb-3 pt-2.5"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {isMerged ? (
                                  <p className="rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-2 text-xs text-violet-900">
                                    {isFloorManager
                                      ? "This is a merged table. Manage it as one unit, or split it below."
                                      : "This is a merged table. Manage status and guests as one unit."}
                                  </p>
                                ) : null}

                                <p className="text-xs text-slate-500">
                                  {displayTable.floor_name || "No floor"} · {capacity} seats total
                                </p>

                                {!isFloorManager && !canEditService ? (
                                  <p className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs text-amber-900">
                                    Assigned to {displayTable.waiter_name || "another waiter"}. You
                                    can view this table but only update tables assigned to you.
                                  </p>
                                ) : null}

                                {displayTable.status === "inactive" ? (
                                  <p className="text-xs text-slate-500">
                                    Inactive — only the owner can reactivate.
                                  </p>
                                ) : canEditService ? (
                                  <div className="space-y-1.5">
                                    <Label className="text-xs text-slate-600">Status</Label>
                                    <Select
                                      value={displayTable.status}
                                      disabled={actionLoading}
                                      onValueChange={(value) =>
                                        void applyStatusChange(displayTable, value as TableStatus)
                                      }
                                    >
                                      <SelectTrigger className="h-9 rounded-lg bg-white text-sm">
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                        {STAFF_STATUS_OPTIONS.filter((opt) =>
                                          (ALLOWED_STATUS_FROM[displayTable.status] ?? []).includes(
                                            opt.value,
                                          ),
                                        ).map((opt) => (
                                          <SelectItem key={opt.value} value={opt.value}>
                                            {opt.label}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </div>
                                ) : (
                                  <p className="text-xs text-slate-500">
                                    Status: {STATUS_LABELS[displayTable.status]}
                                  </p>
                                )}

                                {isFloorManager ? (
                                  <div className="space-y-1.5">
                                    <Label className="text-xs text-slate-600">Waiter</Label>
                                    <Select
                                      value={
                                        displayTable.waiter_id
                                          ? String(displayTable.waiter_id)
                                          : "none"
                                      }
                                      disabled={actionLoading}
                                      onValueChange={(value) =>
                                        void handleAssignWaiter(displayTable, value)
                                      }
                                    >
                                      <SelectTrigger className="h-9 rounded-lg bg-white text-sm">
                                        <SelectValue placeholder="No waiter assigned" />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="none">No waiter assigned</SelectItem>
                                        {staffMembers.map((member) => (
                                          <SelectItem
                                            key={member.id}
                                            value={String(member.waiter_id)}
                                          >
                                            {member.name}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </div>
                                ) : (
                                  <p className="text-xs text-slate-500">
                                    Waiter: {displayTable.waiter_name || "Unassigned"}
                                  </p>
                                )}

                                {canEditService ? (
                                  <div className="space-y-1.5">
                                    <Label className="text-xs text-slate-600">
                                      Guest count (max {capacity})
                                    </Label>
                                    <div className="flex gap-2">
                                      <Input
                                        type="number"
                                        min={0}
                                        max={capacity}
                                        value={guestDraft}
                                        disabled={actionLoading}
                                        onChange={(e) =>
                                          setGuestDraft(e.target.value.replace(/[^\d]/g, ""))
                                        }
                                        onKeyDown={(e) => {
                                          if (e.key === "Enter") void saveGuestCount(displayTable);
                                        }}
                                        className="h-9 rounded-lg bg-white text-sm"
                                      />
                                      <Button
                                        size="sm"
                                        className="h-9 shrink-0 rounded-lg px-3"
                                        disabled={actionLoading}
                                        onClick={() => void saveGuestCount(displayTable)}
                                      >
                                        Save
                                      </Button>
                                    </div>
                                  </div>
                                ) : (
                                  <p className="text-xs text-slate-500">
                                    Guests: {displayTable.guest_count ?? 0}/{capacity}
                                  </p>
                                )}

                                {isMerged ? (
                                  <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-2">
                                    <p className="text-[11px] font-semibold text-slate-500">
                                      Tables in this group
                                    </p>
                                    <ul className="mt-1.5 space-y-1">
                                      {mergeMembers.map((member) => (
                                        <li
                                          key={member.id}
                                          className="flex items-center justify-between text-xs text-slate-700"
                                        >
                                          <span>
                                            {member.table_number}
                                            {member.is_merge_primary ? (
                                              <span className="ml-1 text-[10px] text-violet-600">
                                                (primary)
                                              </span>
                                            ) : null}
                                          </span>
                                          <span className="tabular-nums text-slate-500">
                                            {member.capacity} seats
                                          </span>
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
                                ) : null}

                                <div className="flex flex-col gap-2 border-t border-slate-200/80 pt-2.5">
                                  {displayTable.status !== "inactive" ? (
                                    <Button
                                      type="button"
                                      variant="outline"
                                      className="h-9 justify-start rounded-lg text-sm"
                                      disabled={actionLoading}
                                      onClick={() => setQrTable(displayTable)}
                                    >
                                      <QrCode className="mr-2 h-4 w-4" />
                                      Show QR code
                                    </Button>
                                  ) : null}

                                  {isFloorManager && isMerged ? (
                                    <Button
                                      type="button"
                                      variant="outline"
                                      className="h-9 justify-start rounded-lg border-violet-200 text-sm text-violet-800 hover:bg-violet-50"
                                      disabled={actionLoading}
                                      onClick={() =>
                                        setConfirmAction({ type: "split", table: displayTable })
                                      }
                                    >
                                      <Unlink className="mr-2 h-4 w-4" />
                                      Split merged tables
                                    </Button>
                                  ) : null}

                                  {isFloorManager ? (
                                    <Button
                                      type="button"
                                      variant="outline"
                                      className="h-9 justify-start rounded-lg text-sm"
                                      disabled={actionLoading || displayTable.status === "inactive"}
                                      onClick={() =>
                                        setConfirmAction({
                                          type: "clear",
                                          table: displayTable,
                                          members: mergeMembers,
                                        })
                                      }
                                    >
                                      Clear table
                                    </Button>
                                  ) : null}
                                </div>
                              </div>
                            ) : null}
                          </li>
                        );
                      })}
                  </ul>
                )}
              </div>
            </aside>
          </div>
        </div>
      </AppPageTransition>

      <AlertDialog open={Boolean(confirmAction)} onOpenChange={(open) => !open && setConfirmAction(null)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmAction?.type === "split" ? "Split merged tables?" : "Clear this table?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmAction?.type === "split" ? (
                <>
                  Each table in the group becomes independent again and will be marked for cleaning.
                  You can then update them separately.
                </>
              ) : (
                <>
                  Status becomes Available, waiter is removed, and guest count resets to 0
                  {confirmAction?.type === "clear" && confirmAction.members.length > 1
                    ? " for the whole merged group"
                    : ""}
                  .
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="rounded-xl bg-orange-500 hover:bg-orange-600"
              onClick={() => {
                if (!confirmAction) return;
                if (confirmAction.type === "split") void handleSplit(confirmAction.table);
                else void handleClearTable(confirmAction.table);
              }}
            >
              Confirm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {qrTable ? <TableQRModal table={qrTable} open onClose={() => setQrTable(null)} /> : null}
    </RestaurantPanelLayout>
  );
};

export default RestaurantStaffTables;
