import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import {
  Armchair,
  BellRing,
  Clock3,
  History,
  Loader2,
  Phone,
  QrCode,
  RefreshCw,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useBranchContext } from "@/hooks/useBranchContext";
import { useOwnerPanelContext } from "@/context/OwnerPanelContext";
import { cn } from "@/lib/utils";
import { listTables } from "@/services/tablesService";
import { walkinApi } from "@/services/walkinApi";
import type { WalkInEntry, WalkInQueueTab } from "@/types/walkin";
import { normalizePublicUrl } from "@/lib/publicUrl";
import { playWalkInChime } from "@/lib/walkinAlerts";
import WalkInMergeTablesDialog from "@/components/walkin/WalkInMergeTablesDialog";

const STATUS_META: Record<WalkInEntry["status"], { label: string; className: string }> = {
  waiting: { label: "Waiting", className: "bg-slate-100 text-slate-700" },
  called: { label: "Called", className: "bg-blue-100 text-blue-700" },
  seated: { label: "Seated", className: "bg-emerald-100 text-emerald-700" },
  no_show: { label: "No Show", className: "bg-amber-100 text-amber-800" },
  cancelled: { label: "Cancelled", className: "bg-red-100 text-red-700" },
};

const TAB_CONFIG: { key: WalkInQueueTab; label: string; icon: typeof Users }[] = [
  { key: "waiting", label: "Waiting", icon: Clock3 },
  { key: "called", label: "Called", icon: BellRing },
  { key: "history", label: "History (7 days)", icon: History },
];

function StatChip({
  label,
  value,
  tone,
}: {
  label: string;
  value: string | number;
  tone: "orange" | "blue" | "amber" | "emerald";
}) {
  const tones = {
    orange: "border-orange-100 bg-orange-50 text-[#f05a28]",
    blue: "border-blue-100 bg-blue-50 text-blue-700",
    amber: "border-amber-100 bg-amber-50 text-amber-800",
    emerald: "border-emerald-100 bg-emerald-50 text-emerald-700",
  };

  return (
    <div className={cn("rounded-lg border px-2.5 py-1.5", tones[tone])}>
      <p className="text-[10px] font-semibold uppercase leading-none tracking-wide opacity-80">{label}</p>
      <p className="mt-0.5 text-lg font-bold leading-none tabular-nums">{value}</p>
    </div>
  );
}

function QueueEmptyState({
  tab,
  walkinUrl,
  tablesPath,
}: {
  tab: WalkInQueueTab;
  walkinUrl?: string | null;
  tablesPath: string;
}) {
  const normalizedWalkinUrl = walkinUrl ? normalizePublicUrl(walkinUrl, '/walkin') : null;
  const copy =
    tab === "waiting"
      ? { title: "No guests waiting", body: "Guests appear here after scanning your entrance QR." }
      : tab === "called"
        ? { title: "No one called", body: "Assign a table to move guests from Waiting to Called." }
        : { title: "No history", body: "Seated, cancelled, and no-show from the last 7 days show here." };

  return (
    <div className="flex h-full min-h-[180px] flex-col">
      {tab === "waiting" && normalizedWalkinUrl ? (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-orange-100 bg-orange-50/70 px-3 py-2">
          <QrCode className="h-4 w-4 shrink-0 text-[#f05a28]" />
          <p className="min-w-0 flex-1 truncate text-xs text-slate-600">{normalizedWalkinUrl}</p>
          <Button asChild variant="outline" size="sm" className="h-7 shrink-0 rounded-md px-2 text-xs">
            <Link to={tablesPath}>Entrance QR</Link>
          </Button>
        </div>
      ) : null}
      <div className="flex flex-1 flex-col items-center justify-center gap-2 py-6 text-center">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-50 text-[#f05a28]">
          <Users className="h-5 w-5" />
        </div>
        <p className="text-sm font-semibold text-slate-800">{copy.title}</p>
        <p className="max-w-xs text-xs text-slate-500">{copy.body}</p>
      </div>
    </div>
  );
}

const WalkInQueuePanel = () => {
  const { restaurantId, branchId, isOwner } = useBranchContext();
  const ownerPanel = useOwnerPanelContext(true);
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<WalkInQueueTab>("waiting");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [soundOn, setSoundOn] = useState(true);
  const [cancelTarget, setCancelTarget] = useState<WalkInEntry | null>(null);
  const [actingId, setActingId] = useState<number | null>(null);
  const [tablePickByEntry, setTablePickByEntry] = useState<Record<number, string>>({});
  const [mergeEntry, setMergeEntry] = useState<WalkInEntry | null>(null);

  const walkinUrl = ownerPanel?.activeBranch?.walkin_url;
  const branchName = ownerPanel?.activeBranch?.name;
  const tablesPath = isOwner ? "/restaurant-panel/tables" : "/restaurant-staff/tables";

  const enabled = Boolean(restaurantId && branchId);

  const tablesQuery = useQuery({
    queryKey: ["tables", restaurantId, branchId, "walkin-panel"],
    queryFn: () => listTables(restaurantId!, branchId!),
    enabled,
    refetchInterval: 15_000,
  });

  const mergeableByFloor = useMemo(() => {
    const free = (tablesQuery.data ?? []).filter(
      (t) => t.is_active && !t.merge_group_id && t.status === "available",
    );
    const byFloor = new Map<number | "none", { count: number; seats: number }>();
    for (const table of free) {
      const key = table.floor ?? "none";
      const row = byFloor.get(key) ?? { count: 0, seats: 0 };
      row.count += 1;
      row.seats += table.capacity;
      byFloor.set(key, row);
    }
    return byFloor;
  }, [tablesQuery.data]);

  const maxMergeSeatsForParty = (partySize: number) => {
    let best = 0;
    for (const row of mergeableByFloor.values()) {
      if (row.count >= 2 && row.seats > best) best = row.seats;
    }
    return best;
  };

  const canMergeForParty = (partySize: number) => maxMergeSeatsForParty(partySize) >= partySize;

  const waitingQuery = useQuery({
    queryKey: ["walkin-queue", restaurantId, branchId, "waiting"],
    queryFn: () => walkinApi.getQueue(restaurantId!, branchId!, "waiting"),
    enabled,
    refetchInterval: 10_000,
  });

  const calledQuery = useQuery({
    queryKey: ["walkin-queue", restaurantId, branchId, "called"],
    queryFn: () => walkinApi.getQueue(restaurantId!, branchId!, "called"),
    enabled,
    refetchInterval: 10_000,
  });

  const historyQuery = useQuery({
    queryKey: ["walkin-queue", restaurantId, branchId, "history"],
    queryFn: () => walkinApi.getQueue(restaurantId!, branchId!, "history"),
    enabled: enabled && tab === "history",
    refetchInterval: tab === "history" ? 30_000 : false,
  });

  const entries = useMemo(() => {
    if (tab === "waiting") return waitingQuery.data ?? [];
    if (tab === "called") return calledQuery.data ?? [];
    return historyQuery.data ?? [];
  }, [tab, waitingQuery.data, calledQuery.data, historyQuery.data]);

  const selectedEntry = useMemo(
    () => entries.find((e) => e.id === selectedId) ?? entries[0] ?? null,
    [entries, selectedId],
  );

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ["walkin-queue", restaurantId, branchId] });
    void queryClient.invalidateQueries({ queryKey: ["tables", restaurantId, branchId] });
  };

  const actionMutation = useMutation({
    mutationFn: async ({
      entry,
      action,
      tableId,
      tableIds,
      primaryTableId,
    }: {
      entry: WalkInEntry;
      action: "call" | "seat" | "cancel" | "no_show" | "merge_and_call";
      tableId?: number;
      tableIds?: number[];
      primaryTableId?: number;
    }) => {
      setActingId(entry.id);
      return walkinApi.action(restaurantId!, branchId!, entry.id, action, {
        tableId,
        tableIds,
        primaryTableId,
      });
    },
    onSuccess: (_, vars) => {
      if ((vars.action === "call" || vars.action === "merge_and_call") && soundOn) {
        playWalkInChime({ double: false });
      }
      toast.success(vars.action === "merge_and_call" ? "Tables merged — guest called" : "Queue updated");
      invalidateAll();
    },
    onError: (err: Error) => toast.error(err.message),
    onSettled: () => setActingId(null),
  });

  const handleAssignTable = (entry: WalkInEntry, tableId: number) => {
    void actionMutation.mutateAsync({ entry, action: "call", tableId });
  };

  const handleMergeAndCall = async (payload: { tableIds: number[]; primaryTableId: number }) => {
    if (!mergeEntry) return;
    await actionMutation.mutateAsync({
      entry: mergeEntry,
      action: "merge_and_call",
      tableIds: payload.tableIds,
      primaryTableId: payload.primaryTableId,
    });
    setMergeEntry(null);
  };

  const waitingCount = waitingQuery.data?.length ?? 0;
  const calledCount = calledQuery.data?.length ?? 0;

  const avgWaitMinutes = useMemo(() => {
    const waiting = waitingQuery.data ?? [];
    if (!waiting.length) return null;
    const sum = waiting.reduce((acc, entry) => acc + (entry.wait_minutes ?? 0), 0);
    return Math.round(sum / waiting.length);
  }, [waitingQuery.data]);

  // Free tables that fit the selected guest's party — not total branch table count.
  const fitForSelectedDisplay =
    selectedEntry != null ? (selectedEntry.available_tables?.length ?? 0) : "—";

  const isLoading =
    tab === "history" ? historyQuery.isLoading : waitingQuery.isLoading || calledQuery.isLoading;

  const isRefreshing = waitingQuery.isFetching || calledQuery.isFetching;

  if (!restaurantId || !branchId) {
    return (
      <div className="rounded-xl border border-amber-100 bg-amber-50 px-4 py-6 text-center text-sm text-amber-900">
        Select a restaurant and branch to manage the walk-in queue.
      </div>
    );
  }

  const listTitle =
    tab === "waiting" ? "Waiting" : tab === "called" ? "Called" : "History";
  const listSubtitle =
    tab === "history"
      ? "Last 7 days — seated, cancelled, and no-show (not the live queue)"
      : tab === "waiting"
        ? "Today’s live line"
        : "Today’s guests with a table ready";

  return (
    <div className="flex h-[calc(100dvh-5.5rem)] min-h-[420px] flex-col gap-2.5">
      {/* Toolbar: title + stats + actions */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm">
        <div className="mr-1 min-w-[120px]">
          <h1 className="text-base font-bold leading-tight text-slate-900">Walk-in Queue</h1>
          {branchName ? <p className="truncate text-[11px] text-slate-500">{branchName}</p> : null}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <StatChip label="Waiting" value={waitingCount} tone="orange" />
          <StatChip label="Called" value={calledCount} tone="blue" />
          <StatChip label="Avg" value={avgWaitMinutes != null ? `${avgWaitMinutes}m` : "—"} tone="amber" />
          <StatChip label="Fits guest" value={fitForSelectedDisplay} tone="emerald" />
        </div>

        <div className="ml-auto flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => invalidateAll()}
            disabled={isRefreshing}
            title="Refresh"
          >
            {isRefreshing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className={cn("h-8 w-8", soundOn && "bg-orange-50 text-[#f05a28]")}
            onClick={() => setSoundOn((v) => !v)}
            title={soundOn ? "Sound on" : "Sound off"}
          >
            {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5">
        {TAB_CONFIG.map(({ key, label, icon: Icon }) => {
          const count = key === "waiting" ? waitingCount : key === "called" ? calledCount : null;
          const active = tab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={cn(
                "flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-semibold transition-colors",
                active
                  ? "bg-white text-[#f05a28] shadow-sm"
                  : "text-slate-600 hover:text-slate-900",
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
              {count != null ? (
                <span
                  className={cn(
                    "rounded-full px-1.5 py-px text-[10px] font-bold tabular-nums",
                    active ? "bg-orange-100" : "bg-slate-200/80",
                  )}
                >
                  {count}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Main panels — fill remaining height */}
      {isLoading ? (
        <div className="flex flex-1 items-center justify-center rounded-xl border border-slate-200 bg-white">
          <Loader2 className="h-7 w-7 animate-spin text-[#f05a28]" />
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 gap-2.5 lg:grid-cols-[minmax(0,1fr)_248px]">
          {/* Queue list */}
          <section className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 px-3 py-2">
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-800">
                  {listTitle}
                  <span className="ml-1.5 font-normal text-slate-500">({entries.length})</span>
                </p>
                <p className="truncate text-[10px] text-slate-500">{listSubtitle}</p>
              </div>
              {tab !== "history" ? (
                <p className="hidden shrink-0 text-[10px] text-slate-400 sm:block">Tap guest → see tables</p>
              ) : (
                <p className="hidden shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 sm:block">
                  Past 7 days
                </p>
              )}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-2">
              {entries.length === 0 ? (
                <QueueEmptyState tab={tab} walkinUrl={walkinUrl} tablesPath={tablesPath} />
              ) : (
                <div className="space-y-2">
                  {entries.map((entry) => {
                    const badge = STATUS_META[entry.status];
                    const isSelected = selectedEntry?.id === entry.id;
                    const isBusy = actingId === entry.id;
                    const position = entry.position_in_line ?? entry.queue_position;
                    const longWait = (entry.wait_minutes ?? 0) >= 15;
                    const hasTables = (entry.available_tables?.length ?? 0) > 0;
                    const needsMergeUi = entry.status === "waiting" && !hasTables;
                    const mergePossible = needsMergeUi && canMergeForParty(entry.party_size);
                    const mergeMaxSeats = needsMergeUi ? maxMergeSeatsForParty(entry.party_size) : 0;

                    return (
                      <article
                        key={entry.id}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") setSelectedId(entry.id);
                        }}
                        className={cn(
                          "cursor-pointer rounded-lg border px-3 py-2.5 transition-colors",
                          isSelected
                            ? "border-[#f05a28] bg-orange-50/40"
                            : "border-slate-200 bg-white hover:border-orange-200",
                          needsMergeUi && "border-amber-200 bg-amber-50/30",
                        )}
                        onClick={() => setSelectedId(entry.id)}
                      >
                        <div className="flex items-start gap-2.5">
                          <span
                            className={cn(
                              "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm font-black",
                              entry.status === "called"
                                ? "bg-blue-100 text-blue-800"
                                : "bg-orange-100 text-[#f05a28]",
                            )}
                          >
                            {position}
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="text-sm font-semibold text-slate-900">{entry.guest_name}</p>
                              <Badge className={cn("h-5 border-0 px-1.5 text-[10px]", badge.className)}>
                                {badge.label}
                              </Badge>
                              {entry.assigned_table ? (
                                <Badge variant="outline" className="h-5 border-orange-200 px-1.5 text-[10px] text-[#f05a28]">
                                  T{entry.assigned_table.table_number}
                                </Badge>
                              ) : null}
                            </div>

                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                              <span className="inline-flex items-center gap-0.5">
                                <Users className="h-3 w-3" />
                                {entry.party_size}
                              </span>
                              {entry.guest_phone ? (
                                <a
                                  href={`tel:${entry.guest_phone}`}
                                  onClick={(e) => e.stopPropagation()}
                                  className="inline-flex items-center gap-0.5 text-[#f05a28] hover:underline"
                                >
                                  <Phone className="h-3 w-3" />
                                  {entry.guest_phone}
                                </a>
                              ) : null}
                              {entry.wait_minutes != null && entry.status === "waiting" ? (
                                <span
                                  className={cn(
                                    "inline-flex items-center gap-0.5 font-medium",
                                    longWait ? "text-amber-700" : "text-slate-500",
                                  )}
                                >
                                  <Clock3 className="h-3 w-3" />
                                  {entry.wait_minutes}m
                                </span>
                              ) : (
                                <span>
                                  {formatDistanceToNow(new Date(entry.joined_at), { addSuffix: true })}
                                </span>
                              )}
                            </div>

                            {entry.notes ? (
                              <p className="mt-1 truncate text-[11px] italic text-slate-500">{entry.notes}</p>
                            ) : null}
                          </div>
                        </div>

                        {tab !== "history" ? (
                          <div
                            className="mt-2 flex flex-wrap gap-1.5 border-t border-slate-100 pt-2"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {entry.status === "waiting" ? (
                              hasTables ? (
                                <>
                                  <Select
                                    value={tablePickByEntry[entry.id] ?? ""}
                                    onValueChange={(v) =>
                                      setTablePickByEntry((prev) => ({ ...prev, [entry.id]: v }))
                                    }
                                  >
                                    <SelectTrigger className="h-7 w-[120px] rounded-md text-xs">
                                      <SelectValue placeholder="Table" />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {entry.available_tables.map((table) => (
                                        <SelectItem key={table.id} value={String(table.id)}>
                                          {table.table_number} ({table.capacity}p)
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                  <Button
                                    size="sm"
                                    className="h-7 rounded-md bg-[#f05a28] px-2.5 text-xs hover:bg-[#d94f21]"
                                    disabled={isBusy || !tablePickByEntry[entry.id]}
                                    onClick={() => {
                                      const tableId = Number(tablePickByEntry[entry.id]);
                                      if (tableId) handleAssignTable(entry, tableId);
                                    }}
                                  >
                                    {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Call"}
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 rounded-md px-2.5 text-xs"
                                    disabled={isBusy}
                                    onClick={() => setCancelTarget(entry)}
                                  >
                                    Cancel
                                  </Button>
                                </>
                              ) : (
                                <>
                                  <p className="mr-auto text-xs text-amber-800">
                                    {mergePossible
                                      ? `No single table seats ${entry.party_size}.`
                                      : mergeMaxSeats > 0
                                        ? `No free table for ${entry.party_size}. Max merge on one floor: ${mergeMaxSeats} seats.`
                                        : `No free table for ${entry.party_size}.`}
                                  </p>
                                  <Button
                                    size="sm"
                                    className="h-7 rounded-md bg-violet-600 px-2.5 text-xs hover:bg-violet-700 disabled:opacity-50"
                                    disabled={isBusy || !mergePossible}
                                    title={
                                      mergePossible
                                        ? "Combine free tables for this party"
                                        : "Not enough free seats on one floor to merge"
                                    }
                                    onClick={() => setMergeEntry(entry)}
                                  >
                                    Merge tables
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 rounded-md px-2.5 text-xs"
                                    disabled={isBusy}
                                    onClick={() => setCancelTarget(entry)}
                                  >
                                    Cancel
                                  </Button>
                                </>
                              )
                            ) : null}
                            {entry.status === "called" ? (
                              <>
                                <Button
                                  size="sm"
                                  className="h-7 rounded-md bg-emerald-600 px-2.5 text-xs hover:bg-emerald-700"
                                  disabled={isBusy}
                                  onClick={() => void actionMutation.mutate({ entry, action: "seat" })}
                                >
                                  Seated
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 rounded-md px-2.5 text-xs"
                                  disabled={isBusy}
                                  onClick={() => void actionMutation.mutate({ entry, action: "no_show" })}
                                >
                                  No show
                                </Button>
                              </>
                            ) : null}
                          </div>
                        ) : null}
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Tables */}
          <aside className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex shrink-0 items-center gap-2 border-b border-slate-100 px-3 py-2">
              <Armchair className="h-4 w-4 text-emerald-600" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-slate-900">Tables</p>
                <p className="truncate text-[10px] text-slate-500">
                  {selectedEntry
                    ? `${selectedEntry.guest_name} · ${selectedEntry.party_size}p`
                    : "Select a guest"}
                </p>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-2">
              {!selectedEntry ? (
                <div className="flex h-full min-h-[120px] flex-col items-center justify-center gap-1.5 py-4 text-center">
                  <Armchair className="h-5 w-5 text-slate-300" />
                  <p className="text-xs font-medium text-slate-600">Pick a guest</p>
                </div>
              ) : selectedEntry.available_tables?.length ? (
                <div className="space-y-1.5">
                  {selectedEntry.available_tables.map((table) => (
                    <button
                      key={table.id}
                      type="button"
                      disabled={selectedEntry.status !== "waiting" || actingId === selectedEntry.id}
                      className="flex w-full items-center justify-between rounded-lg border border-slate-200 px-2.5 py-2 text-left text-xs transition-colors hover:border-[#f05a28] hover:bg-orange-50/50 disabled:opacity-50"
                      onClick={() => {
                        if (selectedEntry.status === "waiting") {
                          handleAssignTable(selectedEntry, table.id);
                        }
                      }}
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">Table {table.table_number}</p>
                        <p className="truncate text-[10px] text-slate-500">
                          {table.min_capacity}–{table.capacity} seats
                        </p>
                      </div>
                      <span className="shrink-0 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                        Free
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex h-full min-h-[120px] flex-col items-center justify-center gap-2 px-2 py-4 text-center">
                  <Armchair className="h-5 w-5 text-slate-300" />
                  <p className="text-xs font-medium text-slate-700">
                    No free table for {selectedEntry.party_size}
                  </p>
                  {selectedEntry.status === "waiting" ? (
                    <>
                      <p className="text-[11px] text-slate-500">
                        {canMergeForParty(selectedEntry.party_size)
                          ? "Combine free tables on the same floor to seat this party."
                          : `Max merge on one floor is ${maxMergeSeatsForParty(selectedEntry.party_size)} seats — need ${selectedEntry.party_size}.`}
                      </p>
                      <Button
                        size="sm"
                        className="h-7 rounded-md bg-violet-600 px-2.5 text-xs hover:bg-violet-700 disabled:opacity-50"
                        disabled={
                          actingId === selectedEntry.id || !canMergeForParty(selectedEntry.party_size)
                        }
                        onClick={() => setMergeEntry(selectedEntry)}
                      >
                        Merge tables
                      </Button>
                    </>
                  ) : null}
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      <AlertDialog open={Boolean(cancelTarget)} onOpenChange={(open) => !open && setCancelTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel queue spot?</AlertDialogTitle>
            <AlertDialogDescription>
              Remove {cancelTarget?.guest_name} from the waiting list?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              onClick={() => {
                if (cancelTarget) {
                  void actionMutation.mutate({ entry: cancelTarget, action: "cancel" });
                  setCancelTarget(null);
                }
              }}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {restaurantId && branchId ? (
        <WalkInMergeTablesDialog
          open={Boolean(mergeEntry)}
          onOpenChange={(open) => {
            if (!open) setMergeEntry(null);
          }}
          restaurantId={restaurantId}
          branchId={branchId}
          entry={mergeEntry}
          submitting={actingId === mergeEntry?.id && actionMutation.isPending}
          onConfirm={handleMergeAndCall}
        />
      ) : null}
    </div>
  );
};

export default WalkInQueuePanel;
