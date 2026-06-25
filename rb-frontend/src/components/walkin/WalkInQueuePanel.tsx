import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { Loader2, Phone, Users, Volume2, VolumeX } from "lucide-react";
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
import { cn } from "@/lib/utils";
import { walkinApi } from "@/services/walkinApi";
import type { WalkInEntry, WalkInQueueTab } from "@/types/walkin";

const playChime = () => {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 660;
    gain.gain.value = 0.03;
    osc.start();
    osc.stop(ctx.currentTime + 0.18);
  } catch {
    // ignore
  }
};

const statusBadge = (status: WalkInEntry["status"]) => {
  if (status === "waiting") return { label: "Waiting", className: "bg-slate-100 text-slate-700" };
  if (status === "called") return { label: "Called", className: "bg-blue-100 text-blue-700" };
  if (status === "seated") return { label: "Seated", className: "bg-green-100 text-green-700" };
  if (status === "no_show") return { label: "No Show", className: "bg-amber-100 text-amber-800" };
  return { label: "Cancelled", className: "bg-red-100 text-red-700" };
};

const WalkInQueuePanel = () => {
  const { restaurantId, branchId } = useBranchContext();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<WalkInQueueTab>("waiting");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [soundOn, setSoundOn] = useState(true);
  const [cancelTarget, setCancelTarget] = useState<WalkInEntry | null>(null);
  const [actingId, setActingId] = useState<number | null>(null);
  const [tablePickByEntry, setTablePickByEntry] = useState<Record<number, string>>({});

  const enabled = Boolean(restaurantId && branchId);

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
    }: {
      entry: WalkInEntry;
      action: "call" | "seat" | "cancel" | "no_show";
      tableId?: number;
    }) => {
      setActingId(entry.id);
      return walkinApi.action(restaurantId!, branchId!, entry.id, action, tableId);
    },
    onSuccess: (_, vars) => {
      if (vars.action === "call" && soundOn) playChime();
      toast.success("Queue updated");
      invalidateAll();
    },
    onError: (err: Error) => toast.error(err.message),
    onSettled: () => setActingId(null),
  });

  const handleAssignTable = (entry: WalkInEntry, tableId: number) => {
    void actionMutation.mutateAsync({ entry, action: "call", tableId });
  };

  const tabCounts = {
    waiting: waitingQuery.data?.length ?? 0,
    called: calledQuery.data?.length ?? 0,
  };

  const isLoading =
    tab === "history" ? historyQuery.isLoading : waitingQuery.isLoading || calledQuery.isLoading;

  if (!restaurantId || !branchId) {
    return (
      <div className="rounded-2xl border bg-white p-8 text-center text-slate-600">
        Select a restaurant and branch to manage the walk-in queue.
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100vh-4.5rem)] min-h-0 flex-col gap-3">
      <div className="flex shrink-0 flex-wrap items-center gap-2 rounded-xl border bg-white px-3 py-2">
        <h1 className="text-lg font-bold text-slate-900">Walk-in Queue</h1>
        <div className="ml-auto flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setSoundOn((v) => !v)}>
            {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </Button>
          {(waitingQuery.isFetching || calledQuery.isFetching) && (
            <Loader2 className="h-4 w-4 animate-spin text-orange-500" />
          )}
        </div>
      </div>

      <div className="flex shrink-0 gap-2">
        {(
          [
            { key: "waiting" as const, label: `Waiting (${tabCounts.waiting})` },
            { key: "called" as const, label: `Called (${tabCounts.called})` },
            { key: "history" as const, label: "History" },
          ] as const
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
              tab === item.key
                ? "border-[#f05a28] bg-orange-50 text-[#f05a28]"
                : "border-slate-200 bg-white text-slate-600",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="flex flex-1 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[3fr_2fr]">
          <section className="min-h-0 overflow-y-auto rounded-xl border border-slate-200 bg-[#F8F8F6] p-3">
            <div className="space-y-2">
              {entries.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-500">No guests in this list</p>
              ) : (
                entries.map((entry) => {
                  const badge = statusBadge(entry.status);
                  const isSelected = selectedEntry?.id === entry.id;
                  const isBusy = actingId === entry.id;

                  return (
                    <article
                      key={entry.id}
                      className={cn(
                        "rounded-xl border bg-white p-3 shadow-sm transition-shadow",
                        isSelected ? "border-[#f05a28] ring-1 ring-[#f05a28]/30" : "border-slate-200",
                      )}
                      onClick={() => setSelectedId(entry.id)}
                    >
                      <div className="flex items-start gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-sm font-black text-amber-800">
                          #{entry.position_in_line ?? entry.queue_position}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold text-slate-900">{entry.guest_name}</p>
                            <Badge className={cn("border-0 text-[10px]", badge.className)}>
                              {badge.label}
                            </Badge>
                          </div>
                          <p className="mt-0.5 flex items-center gap-1 text-sm text-slate-600">
                            <Users className="h-3.5 w-3.5" />
                            {entry.party_size} guests
                            {entry.guest_phone ? (
                              <>
                                <span className="text-slate-300">·</span>
                                <Phone className="h-3 w-3" />
                                {entry.guest_phone}
                              </>
                            ) : null}
                          </p>
                          {entry.wait_minutes != null && entry.status === "waiting" ? (
                            <p className="mt-1 text-xs text-slate-500">
                              Waiting {entry.wait_minutes} min
                            </p>
                          ) : (
                            <p className="mt-1 text-xs text-slate-500">
                              Joined{" "}
                              {formatDistanceToNow(new Date(entry.joined_at), { addSuffix: true })}
                            </p>
                          )}
                          {entry.notes ? (
                            <p className="mt-1 text-xs italic text-slate-500">{entry.notes}</p>
                          ) : null}
                          {entry.assigned_table ? (
                            <Badge variant="outline" className="mt-2 text-[10px]">
                              → Table {entry.assigned_table.table_number}
                            </Badge>
                          ) : null}
                        </div>
                      </div>

                      {tab !== "history" ? (
                        <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                          {entry.status === "waiting" ? (
                            <>
                              <Select
                                value={tablePickByEntry[entry.id] ?? ""}
                                onValueChange={(v) =>
                                  setTablePickByEntry((prev) => ({ ...prev, [entry.id]: v }))
                                }
                              >
                                <SelectTrigger className="h-8 w-[140px] text-xs">
                                  <SelectValue placeholder="Pick table" />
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
                                className="h-8 bg-[#f05a28] hover:bg-[#d94f21]"
                                disabled={
                                  isBusy || !tablePickByEntry[entry.id] || !entry.available_tables.length
                                }
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const tableId = Number(tablePickByEntry[entry.id]);
                                  if (tableId) handleAssignTable(entry, tableId);
                                }}
                              >
                                {isBusy ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  "Assign Table"
                                )}
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8"
                                disabled={isBusy}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setCancelTarget(entry);
                                }}
                              >
                                Cancel
                              </Button>
                            </>
                          ) : null}
                          {entry.status === "called" ? (
                            <>
                              <Button
                                size="sm"
                                className="h-8 bg-green-600 hover:bg-green-700"
                                disabled={isBusy}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void actionMutation.mutate({ entry, action: "seat" });
                                }}
                              >
                                Mark Seated
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8"
                                disabled={isBusy}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void actionMutation.mutate({ entry, action: "no_show" });
                                }}
                              >
                                No Show
                              </Button>
                            </>
                          ) : null}
                        </div>
                      ) : null}
                    </article>
                  );
                })
              )}
            </div>
          </section>

          <aside className="min-h-0 overflow-y-auto rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="text-sm font-bold text-slate-800">Available Tables</h2>
            {selectedEntry ? (
              <p className="mt-1 text-xs text-slate-500">
                Showing tables for {selectedEntry.party_size} guests
                {selectedEntry.guest_name ? ` · ${selectedEntry.guest_name}` : ""}
              </p>
            ) : (
              <p className="mt-1 text-xs text-slate-500">Select a guest to see matching tables</p>
            )}
            <div className="mt-3 space-y-2">
              {!selectedEntry?.available_tables?.length ? (
                <p className="py-8 text-center text-xs text-slate-400">No available tables</p>
              ) : (
                selectedEntry.available_tables.map((table) => (
                  <button
                    key={table.id}
                    type="button"
                    disabled={selectedEntry.status !== "waiting" || actingId === selectedEntry.id}
                    className="flex w-full items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-left transition-colors hover:border-[#f05a28] hover:bg-orange-50/50 disabled:opacity-50"
                    onClick={() => {
                      if (selectedEntry.status === "waiting") {
                        handleAssignTable(selectedEntry, table.id);
                      }
                    }}
                  >
                    <div>
                      <p className="font-semibold text-slate-900">Table {table.table_number}</p>
                      <p className="text-xs text-slate-500">
                        {table.floor_name || "No floor"} · {table.min_capacity}–{table.capacity} guests
                      </p>
                    </div>
                    <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700">Available</Badge>
                  </button>
                ))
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
              onClick={() => {
                if (cancelTarget) {
                  void actionMutation.mutate({ entry: cancelTarget, action: "cancel" });
                  setCancelTarget(null);
                }
              }}
            >
              Cancel spot
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default WalkInQueuePanel;
