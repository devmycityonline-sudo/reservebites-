import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import FloorPlanLegend from "@/components/tables/FloorPlanLegend";
import FloorPlanTableNode from "@/components/tables/FloorPlanTableNode";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { STATUS_LABELS, TABLE_CARD_HEIGHT, TABLE_CARD_WIDTH } from "@/constants/tableManagement";
import { cn } from "@/lib/utils";
import { listFloors } from "@/services/floorsService";
import { listTables, TablesApiError, updateTable } from "@/services/tablesService";
import type { Table } from "@/types/table";
import type { WalkInEntry } from "@/types/walkin";

type WalkInMergeTablesDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  restaurantId: number;
  branchId: number;
  entry: WalkInEntry | null;
  submitting?: boolean;
  onConfirm: (payload: { tableIds: number[]; primaryTableId: number }) => void | Promise<void>;
};

const ALL_FLOORS = "all" as const;
type FloorFilter = typeof ALL_FLOORS | number;

function isMergeableFree(table: Table) {
  return table.is_active && !table.merge_group_id && table.status === "available";
}

/** Use stored floor-plan coordinates (same as Table Management). */
function layoutPositions(tables: Table[]) {
  return tables.map((t) => ({
    id: t.id,
    x: Math.max(8, t.position_x ?? 40),
    y: Math.max(8, t.position_y ?? 40),
  }));
}

type FitCombo = {
  ids: number[];
  seats: number;
  labels: string[];
};

/** All ≥2-table subsets on one floor that cover the party (subset-sum via bitmasks). */
function enumerateFeasibleCombos(tables: Table[], partySize: number): FitCombo[] {
  const n = tables.length;
  if (n < 2 || partySize <= 0) return [];
  // Guard runaway enumeration; floors are typically well under this.
  if (n > 18) return [];

  const results: FitCombo[] = [];
  const total = 1 << n;
  for (let mask = 0; mask < total; mask++) {
    let bitCount = 0;
    let seats = 0;
    const ids: number[] = [];
    const labels: string[] = [];
    for (let i = 0; i < n; i++) {
      if ((mask & (1 << i)) === 0) continue;
      bitCount += 1;
      const table = tables[i];
      seats += table.capacity;
      ids.push(table.id);
      labels.push(table.table_number);
    }
    if (bitCount < 2 || seats < partySize) continue;
    results.push({ ids, seats, labels });
  }
  return results;
}

function pickSuggestedCombo(bestCombos: FitCombo[], selectedIds: number[]): FitCombo {
  const selected = new Set(selectedIds);
  return [...bestCombos].sort((a, b) => {
    const overlapA = a.ids.filter((id) => selected.has(id)).length;
    const overlapB = b.ids.filter((id) => selected.has(id)).length;
    if (overlapB !== overlapA) return overlapB - overlapA;
    if (a.ids.length !== b.ids.length) return a.ids.length - b.ids.length;
    if (a.seats !== b.seats) return a.seats - b.seats;
    return a.labels.join("+").localeCompare(b.labels.join("+"), undefined, { numeric: true });
  })[0];
}

/**
 * If the current partial selection can no longer reach a minimal-overshoot combo,
 * return a better suggested combo and the best seats still reachable from here.
 */
function findBetterFitTip(
  pool: Table[],
  partySize: number,
  selectedIds: number[],
): { suggested: FitCombo; forcedSeats: number } | null {
  if (selectedIds.length === 0 || partySize <= 0) return null;

  const feasible = enumerateFeasibleCombos(pool, partySize);
  if (feasible.length === 0) return null;

  const bestSeats = Math.min(...feasible.map((c) => c.seats));
  const bestCombos = feasible.filter((c) => c.seats === bestSeats);

  const currentSeats = selectedIds.reduce((sum, id) => {
    const table = pool.find((t) => t.id === id);
    return sum + (table?.capacity ?? 0);
  }, 0);

  // Already on (or better than) a best-fit complete selection — no tip.
  if (selectedIds.length >= 2 && currentSeats >= partySize && currentSeats <= bestSeats) {
    return null;
  }

  const supersets = feasible.filter((combo) => selectedIds.every((id) => combo.ids.includes(id)));
  if (supersets.length === 0) {
    // Current mix can't complete; still offer the global best fit.
    return { suggested: pickSuggestedCombo(bestCombos, selectedIds), forcedSeats: currentSeats };
  }

  const forcedSeats = Math.min(...supersets.map((c) => c.seats));
  if (forcedSeats <= bestSeats) return null;

  return {
    suggested: pickSuggestedCombo(bestCombos, selectedIds),
    forcedSeats,
  };
}

type FloorPlanSectionProps = {
  tables: Table[];
  selectedIds: number[];
  selectedFloorId: number | null | "unset";
  submitting: boolean;
  /** Unselected tables that cannot be added because the seat cap is reached. */
  cappedOut: boolean;
  onToggle: (table: Table) => void;
  onDragStart: (event: DragEvent<HTMLButtonElement>, tableId: number) => void;
  onFloorDrop: (event: DragEvent<HTMLDivElement>) => void;
};

function MiniFloorPlan({
  tables,
  selectedIds,
  selectedFloorId,
  submitting,
  cappedOut,
  onToggle,
  onDragStart,
  onFloorDrop,
}: FloorPlanSectionProps) {
  const skipClickRef = useRef(false);
  const positions = useMemo(() => layoutPositions(tables), [tables]);
  const posById = useMemo(() => new Map(positions.map((p) => [p.id, p])), [positions]);

  const width = Math.max(
    280,
    ...positions.map((p) => p.x + TABLE_CARD_WIDTH + 24),
    0,
  );
  const height = Math.max(
    200,
    ...positions.map((p) => p.y + TABLE_CARD_HEIGHT + 24),
    0,
  );

  if (tables.length === 0) {
    return (
      <p className="py-8 text-center text-xs text-slate-500">No free tables on this floor.</p>
    );
  }

  return (
    <div
      className="relative max-h-[280px] overflow-auto rounded-xl border border-slate-200 bg-slate-50/80"
      onDragOver={(event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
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
      <div className="relative" style={{ width, height, minHeight: 200 }}>
        {tables.map((table) => {
          const pos = posById.get(table.id) ?? { x: 8, y: 8 };
          const selected = selectedIds.includes(table.id);
          const disabledByFloor =
            selectedFloorId != null &&
            selectedFloorId !== "unset" &&
            table.floor !== selectedFloorId &&
            !selected;
          const disabledByCap = cappedOut && !selected;
          const selectDisabled = disabledByFloor || disabledByCap || submitting;

          return (
            <div
              key={table.id}
              className={cn(
                "absolute z-10",
                (disabledByFloor || disabledByCap) && "opacity-35",
                disabledByCap && "cursor-not-allowed",
              )}
              style={{ left: pos.x, top: pos.y }}
            >
              <FloorPlanTableNode
                tableNumber={table.table_number}
                shape={table.shape}
                capacity={table.capacity}
                status={table.status}
                mergeSelected={selected}
                draggable={!submitting}
                className={cn(disabledByCap && "cursor-not-allowed")}
                onDragStart={(event) => {
                  skipClickRef.current = true;
                  onDragStart(event, table.id);
                }}
                onDragEnd={() => {
                  // If no click follows the drag, clear the suppress flag shortly.
                  window.setTimeout(() => {
                    skipClickRef.current = false;
                  }, 120);
                }}
                title={
                  disabledByCap
                    ? `${table.table_number} · enough seats already selected`
                    : `${table.table_number} · ${STATUS_LABELS[table.status]} · ${table.capacity} seats${
                        table.floor_name ? ` · ${table.floor_name}` : ""
                      } — drag to move, tap to select`
                }
                onClick={() => {
                  if (skipClickRef.current) {
                    skipClickRef.current = false;
                    return;
                  }
                  if (selectDisabled) return;
                  onToggle(table);
                }}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

const WalkInMergeTablesDialog = ({
  open,
  onOpenChange,
  restaurantId,
  branchId,
  entry,
  submitting = false,
  onConfirm,
}: WalkInMergeTablesDialogProps) => {
  const queryClient = useQueryClient();
  const positionSaveTimers = useRef<Record<number, number>>({});
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [primaryId, setPrimaryId] = useState<number | null>(null);
  const [activeFloor, setActiveFloor] = useState<FloorFilter>(ALL_FLOORS);

  const mergeTablesKey = ["tables", restaurantId, branchId, "walkin-merge"] as const;

  const tablesQuery = useQuery({
    queryKey: mergeTablesKey,
    queryFn: () => listTables(restaurantId, branchId),
    enabled: open && Boolean(restaurantId && branchId),
  });

  const floorsQuery = useQuery({
    queryKey: ["floors", restaurantId, branchId, "walkin-merge"],
    queryFn: () => listFloors(restaurantId, branchId),
    enabled: open && Boolean(restaurantId && branchId),
  });

  useEffect(() => {
    if (!open) return;
    setSelectedIds([]);
    setPrimaryId(null);
    setActiveFloor(ALL_FLOORS);
  }, [open, entry?.id]);

  useEffect(() => {
    const timers = positionSaveTimers.current;
    return () => {
      Object.values(timers).forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  const applyPositionLocally = (tableId: number, position_x: number, position_y: number) => {
    const patch = (prev: Table[] | undefined) =>
      (prev ?? []).map((table) => (table.id === tableId ? { ...table, position_x, position_y } : table));

    queryClient.setQueryData<Table[]>(mergeTablesKey, patch);
    queryClient.setQueryData<Table[]>(["staff-tables", restaurantId, branchId], patch);
    queryClient.setQueryData<Table[]>(["tables", restaurantId, branchId, "walkin-panel"], patch);
  };

  const schedulePositionSave = (tableId: number, position_x: number, position_y: number) => {
    if (positionSaveTimers.current[tableId]) {
      window.clearTimeout(positionSaveTimers.current[tableId]);
    }
    positionSaveTimers.current[tableId] = window.setTimeout(() => {
      void updateTable(restaurantId, branchId, tableId, { position_x, position_y })
        .then((updated) => {
          applyPositionLocally(updated.id, updated.position_x ?? position_x, updated.position_y ?? position_y);
          void queryClient.invalidateQueries({ queryKey: ["staff-tables", restaurantId, branchId] });
          void queryClient.invalidateQueries({ queryKey: ["tables", restaurantId, branchId] });
        })
        .catch((err) => {
          toast.error(err instanceof TablesApiError ? err.message : "Failed to save position");
          void tablesQuery.refetch();
        });
    }, 600);
  };

  const onDragStart = (event: DragEvent<HTMLButtonElement>, tableId: number) => {
    event.dataTransfer.setData("text/plain", String(tableId));
    event.dataTransfer.effectAllowed = "move";
  };

  const onFloorDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (submitting) return;
    const id = Number(event.dataTransfer.getData("text/plain"));
    if (!Number.isFinite(id)) return;
    const target = event.currentTarget;
    const rect = target.getBoundingClientRect();
    const position_x = Math.max(
      10,
      event.clientX - rect.left + target.scrollLeft - TABLE_CARD_WIDTH / 2,
    );
    const position_y = Math.max(
      10,
      event.clientY - rect.top + target.scrollTop - TABLE_CARD_HEIGHT / 2,
    );
    applyPositionLocally(id, position_x, position_y);
    schedulePositionSave(id, position_x, position_y);
  };

  const partySize = entry?.party_size ?? 0;
  const floors = floorsQuery.data ?? [];

  const freeTables = useMemo(() => {
    return [...(tablesQuery.data ?? [])]
      .filter(isMergeableFree)
      .sort((a, b) => a.table_number.localeCompare(b.table_number, undefined, { numeric: true }));
  }, [tablesQuery.data]);

  const floorsWithFree = useMemo(() => {
    const ids = new Set(freeTables.map((t) => t.floor).filter((id): id is number => id != null));
    const named = floors.filter((f) => ids.has(f.id));
    const hasUnassigned = freeTables.some((t) => t.floor == null);
    return { named, hasUnassigned };
  }, [floors, freeTables]);

  const selectedFloorId = useMemo(() => {
    if (!selectedIds.length) return null;
    const first = freeTables.find((t) => t.id === selectedIds[0]);
    return first?.floor ?? "unset";
  }, [selectedIds, freeTables]);

  const tablesForView = useMemo(() => {
    if (activeFloor === ALL_FLOORS) return freeTables;
    if (activeFloor === -1) return freeTables.filter((t) => t.floor == null);
    return freeTables.filter((t) => t.floor === activeFloor);
  }, [freeTables, activeFloor]);

  const sections = useMemo(() => {
    if (activeFloor !== ALL_FLOORS) {
      const name =
        activeFloor === -1
          ? "Unassigned"
          : floors.find((f) => f.id === activeFloor)?.name ?? "Floor";
      return [{ key: String(activeFloor), name, tables: tablesForView }];
    }
    const result: { key: string; name: string; tables: Table[] }[] = [];
    for (const floor of floorsWithFree.named) {
      result.push({
        key: String(floor.id),
        name: floor.name,
        tables: freeTables.filter((t) => t.floor === floor.id),
      });
    }
    if (floorsWithFree.hasUnassigned) {
      result.push({
        key: "none",
        name: "Unassigned",
        tables: freeTables.filter((t) => t.floor == null),
      });
    }
    return result;
  }, [activeFloor, tablesForView, floors, floorsWithFree, freeTables]);

  const selectedTables = useMemo(
    () => freeTables.filter((t) => selectedIds.includes(t.id)),
    [freeTables, selectedIds],
  );

  const selectedSeats = selectedTables.reduce((sum, t) => sum + t.capacity, 0);
  const hasEnoughSeats = selectedSeats >= partySize && selectedIds.length >= 2;

  /** Pool of free tables that could still be chosen (same-floor once a floor is locked). */
  const selectionPool = useMemo(() => {
    if (selectedFloorId == null) return freeTables;
    if (selectedFloorId === "unset") return freeTables.filter((t) => t.floor == null);
    return freeTables.filter((t) => t.floor === selectedFloorId);
  }, [freeTables, selectedFloorId]);

  /** Overshoot band for color/messaging only — does not control the selection lock. */
  const seatOverageBuffer = useMemo(() => {
    const smallest = selectionPool.reduce(
      (min, table) => Math.min(min, table.capacity),
      Number.POSITIVE_INFINITY,
    );
    return Math.max(3, Number.isFinite(smallest) ? smallest : 3);
  }, [selectionPool]);

  const seatCap = partySize + seatOverageBuffer;

  const capacityById = useMemo(
    () => new Map(freeTables.map((table) => [table.id, table.capacity] as const)),
    [freeTables],
  );

  const seatsForIds = (ids: number[]) =>
    ids.reduce((sum, id) => sum + (capacityById.get(id) ?? 0), 0);

  /** Lock adds once party size is met with ≥2 tables. Buffer is not part of this check. */
  const isSelectionLocked = (ids: number[]) =>
    ids.length >= 2 && seatsForIds(ids) >= partySize;

  const selectionCapped = isSelectionLocked(selectedIds);

  const seatFeedback: "under" | "ok" | "over" =
    selectedSeats < partySize
      ? "under"
      : selectedSeats > seatCap
        ? "over"
        : "ok";

  const betterFitTip = useMemo(
    () => findBetterFitTip(selectionPool, partySize, selectedIds),
    [selectionPool, partySize, selectedIds],
  );

  const applySuggestedCombo = (combo: FitCombo) => {
    setSelectedIds(combo.ids);
    const primary =
      [...combo.ids]
        .map((id) => freeTables.find((t) => t.id === id))
        .filter((t): t is Table => Boolean(t))
        .sort((a, b) => b.capacity - a.capacity || a.table_number.localeCompare(b.table_number))[0]
        ?.id ?? combo.ids[0];
    setPrimaryId(primary);
  };

  const maxSeatsOnOneFloor = useMemo(() => {
    const byFloor = new Map<string, number>();
    for (const table of freeTables) {
      const key = table.floor != null ? String(table.floor) : "none";
      byFloor.set(key, (byFloor.get(key) ?? 0) + table.capacity);
    }
    let best = 0;
    for (const seats of byFloor.values()) best = Math.max(best, seats);
    return best;
  }, [freeTables]);

  const canEverMerge =
    freeTables.length >= 2 &&
    maxSeatsOnOneFloor >= partySize &&
    [...groupCounts(freeTables).values()].some((c) => c.count >= 2 && c.seats >= partySize);

  const toggleTable = (table: Table) => {
    const alreadySelected = selectedIds.includes(table.id);

    if (
      selectedFloorId != null &&
      selectedFloorId !== "unset" &&
      table.floor !== selectedFloorId &&
      !alreadySelected
    ) {
      toast.error("Pick tables on the same floor.");
      return;
    }
    if (selectedFloorId === "unset" && table.floor != null && !alreadySelected) {
      toast.error("Pick tables on the same floor.");
      return;
    }

    setSelectedIds((prev) => {
      // Deselect always allowed — lock re-evaluates from the resulting ids.
      if (prev.includes(table.id)) {
        const next = prev.filter((id) => id !== table.id);
        setPrimaryId((current) => {
          if (next.length === 0) return null;
          if (current && next.includes(current)) return current;
          return next[0];
        });
        return next;
      }

      // Re-check lock against latest `prev` so rapid taps can't both commit.
      if (isSelectionLocked(prev)) return prev;

      const next = [...prev, table.id];
      setPrimaryId((current) => {
        if (current && next.includes(current)) return current;
        return next[0];
      });
      return next;
    });
  };

  const handleConfirm = async () => {
    if (!hasEnoughSeats || !primaryId) return;
    await onConfirm({ tableIds: selectedIds, primaryTableId: primaryId });
  };

  const loading = tablesQuery.isLoading || floorsQuery.isLoading;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-3 overflow-hidden rounded-2xl sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Merge tables</DialogTitle>
          <DialogDescription>
            {entry
              ? `Drag tables to reposition (same as Table Management), or tap to select for ${entry.guest_name} (${partySize} seats). Same floor only.`
              : "Drag tables to reposition, or tap to select. Same floor only."}
          </DialogDescription>
        </DialogHeader>

        <FloorPlanLegend className="shrink-0 !static border-0 bg-transparent p-0 shadow-none backdrop-blur-none" />

        <div
          className={cn(
            "rounded-xl border px-3 py-2 text-sm",
            seatFeedback === "under" && "border-slate-200 bg-slate-50",
            seatFeedback === "ok" && "border-emerald-200 bg-emerald-50/70",
            seatFeedback === "over" && "border-amber-200 bg-amber-50/70",
          )}
        >
          <div className="flex items-center justify-between gap-3">
            <span
              className={cn(
                seatFeedback === "under" && "text-slate-600",
                seatFeedback === "ok" && "text-emerald-800",
                seatFeedback === "over" && "text-amber-900",
              )}
            >
              Selected seats
            </span>
            <span
              className={cn(
                "font-bold tabular-nums",
                seatFeedback === "under" && "text-[#f05a28]",
                seatFeedback === "ok" && "text-emerald-700",
                seatFeedback === "over" && "text-amber-700",
              )}
            >
              {selectedSeats} / {partySize}
            </span>
          </div>
          {seatFeedback === "ok" && hasEnoughSeats ? (
            <p className="mt-1.5 text-xs leading-snug text-emerald-800/90">
              Enough seats selected for this party.
            </p>
          ) : null}
          {seatFeedback === "over" ? (
            <p className="mt-1.5 text-xs leading-snug text-amber-800/90">
              You&apos;ve selected more seats than needed — consider freeing up a table for other
              guests.
            </p>
          ) : null}
          {betterFitTip ? (
            <div className="mt-2 space-y-2 rounded-lg border border-sky-200 bg-sky-50/80 px-2.5 py-2">
              <p className="text-xs leading-snug text-sky-950">
                Tip:{" "}
                <span className="font-semibold">
                  {betterFitTip.suggested.labels.join(" + ")} ({betterFitTip.suggested.seats} seats)
                </span>{" "}
                would be a better fit than your current selection path ({betterFitTip.forcedSeats}{" "}
                seats). Want to reset and use that instead?
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 rounded-lg border-sky-300 bg-white text-xs text-sky-900 hover:bg-sky-100"
                disabled={submitting}
                onClick={() => applySuggestedCombo(betterFitTip.suggested)}
              >
                Use suggested combo
              </Button>
            </div>
          ) : null}
        </div>

        {!canEverMerge && !loading ? (
          <div className="rounded-xl border border-dashed border-amber-200 bg-amber-50/70 px-3 py-4 text-center">
            <p className="text-sm font-semibold text-amber-900">Not enough free seats</p>
            <p className="mt-1 text-xs text-amber-800/90">
              Max free seats on one floor: {maxSeatsOnOneFloor} — need {partySize}.
            </p>
          </div>
        ) : (
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-0.5">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setActiveFloor(ALL_FLOORS)}
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-medium",
                  activeFloor === ALL_FLOORS
                    ? "bg-orange-500 text-white"
                    : "bg-slate-100 text-slate-600",
                )}
              >
                All floors
              </button>
              {floorsWithFree.named.map((floor) => (
                <button
                  key={floor.id}
                  type="button"
                  onClick={() => setActiveFloor(floor.id)}
                  className={cn(
                    "rounded-full px-3 py-1 text-xs font-medium",
                    activeFloor === floor.id
                      ? "bg-orange-500 text-white"
                      : "bg-slate-100 text-slate-600",
                  )}
                >
                  {floor.name}
                </button>
              ))}
              {floorsWithFree.hasUnassigned ? (
                <button
                  type="button"
                  onClick={() => setActiveFloor(-1)}
                  className={cn(
                    "rounded-full px-3 py-1 text-xs font-medium",
                    activeFloor === -1 ? "bg-orange-500 text-white" : "bg-slate-100 text-slate-600",
                  )}
                >
                  Unassigned
                </button>
              ) : null}
            </div>

            {loading ? (
              <div className="flex justify-center py-12">
                <Loader2 className="h-6 w-6 animate-spin text-[#f05a28]" />
              </div>
            ) : (
              <div className="space-y-4">
                {sections.map((section) => (
                  <section key={section.key} className="space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                        {section.name}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {section.tables.length} free ·{" "}
                        {section.tables.reduce((s, t) => s + t.capacity, 0)} seats
                      </span>
                    </div>
                    <MiniFloorPlan
                      tables={section.tables}
                      selectedIds={selectedIds}
                      selectedFloorId={selectedFloorId}
                      submitting={submitting}
                      cappedOut={selectionCapped}
                      onToggle={toggleTable}
                      onDragStart={onDragStart}
                      onFloorDrop={onFloorDrop}
                    />
                  </section>
                ))}
              </div>
            )}

            {selectedIds.length >= 2 ? (
              <div className="space-y-2 rounded-xl border border-violet-200 bg-violet-50/50 p-3">
                <Label className="text-xs text-violet-900">Primary table (orders & QR)</Label>
                <RadioGroup
                  value={primaryId ? String(primaryId) : undefined}
                  onValueChange={(value) => setPrimaryId(Number(value))}
                  className="gap-1.5"
                >
                  {selectedTables.map((table) => (
                    <label
                      key={table.id}
                      className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-violet-200 bg-white px-2.5 py-2 hover:bg-violet-50/80"
                    >
                      <RadioGroupItem value={String(table.id)} />
                      <span className="text-sm font-medium text-slate-800">{table.table_number}</span>
                      <span className="text-xs text-slate-500">{table.capacity} seats</span>
                    </label>
                  ))}
                </RadioGroup>
              </div>
            ) : (
              <p className="text-center text-[11px] text-slate-500">
                Select at least 2 free tables on the same floor.
              </p>
            )}
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            type="button"
            variant="outline"
            className="rounded-xl"
            disabled={submitting}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            className="rounded-xl bg-violet-600 hover:bg-violet-700"
            disabled={!hasEnoughSeats || !primaryId || submitting || !canEverMerge}
            onClick={() => void handleConfirm()}
          >
            {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Merge & call
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

function groupCounts(tables: Table[]) {
  const map = new Map<string, { count: number; seats: number }>();
  for (const table of tables) {
    const key = table.floor != null ? String(table.floor) : "none";
    const row = map.get(key) ?? { count: 0, seats: 0 };
    row.count += 1;
    row.seats += table.capacity;
    map.set(key, row);
  }
  return map;
}

export default WalkInMergeTablesDialog;
