import { useCallback, useEffect, useMemo, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  adminPlatformApi,
  type AdminWalkInQueueItem,
} from "@/services/adminPlatformService";

const STATUS_LABELS: Record<string, string> = {
  waiting: "Waiting",
  called: "Called",
  seated: "Seated",
};

export default function AdminQueue() {
  const [rows, setRows] = useState<AdminWalkInQueueItem[]>([]);
  const [summary, setSummary] = useState({ waiting: 0, active_entries: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await adminPlatformApi.walkInQueues({
        search: search.trim() || undefined,
        status: status || undefined,
        page_size: 100,
      });
      setRows(data.results);
      setSummary(data.summary);
    } catch {
      toast.error("Failed to load walk-in queues");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [search, status]);

  useEffect(() => {
    void load();
  }, [load]);

  const avgWait = useMemo(() => {
    const waits = rows.map((row) => row.estimated_wait).filter((v): v is number => v != null);
    if (!waits.length) return 0;
    return Math.round(waits.reduce((sum, value) => sum + value, 0) / waits.length);
  }, [rows]);

  return (
    <AdminPanelLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Walk-in Queues</h1>
          <p className="text-sm text-muted-foreground">Read-only view across all branches.</p>
        </div>

        <div className="grid gap-3 rounded-2xl bg-white p-4 shadow-sm md:grid-cols-4">
          <div>
            <p className="text-xs text-muted-foreground">Waiting now</p>
            <p className="text-2xl font-bold">{summary.waiting}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Listed entries</p>
            <p className="text-2xl font-bold">{summary.active_entries}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Avg ETA (visible)</p>
            <p className="text-2xl font-bold">{avgWait} min</p>
          </div>
          <div className="flex items-end">
            <Button variant="outline" onClick={() => void load()}>
              Refresh
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 rounded-2xl bg-white p-4 shadow-sm">
          <div className="min-w-[200px] flex-1">
            <Label htmlFor="queue-search">Search</Label>
            <Input
              id="queue-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Guest, branch, restaurant"
            />
          </div>
          <div>
            <Label htmlFor="queue-status">Status</Label>
            <select
              id="queue-status"
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="">Active (excl. cancelled)</option>
              <option value="waiting">Waiting</option>
              <option value="called">Called</option>
              <option value="seated">Seated</option>
            </select>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
          {loading ? (
            <div className="flex items-center justify-center gap-2 p-10 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
              Loading queues…
            </div>
          ) : rows.length === 0 ? (
            <p className="p-8 text-center text-sm text-muted-foreground">No queue entries found.</p>
          ) : (
            <div className="divide-y">
              {rows.map((entry) => (
                <div key={entry.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="flex items-start gap-3">
                    <Badge variant="outline">#{entry.queue_position}</Badge>
                    <div>
                      <p className="font-medium">{entry.guest_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {entry.restaurant_name} · {entry.branch_name} · {entry.city}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Party {entry.party_size}
                        {entry.guest_phone ? ` · ${entry.guest_phone}` : ""}
                        {entry.estimated_wait != null ? ` · ETA ${entry.estimated_wait} min` : ""}
                        {entry.joined_at
                          ? ` · joined ${formatDistanceToNow(new Date(entry.joined_at), { addSuffix: true })}`
                          : ""}
                      </p>
                    </div>
                  </div>
                  <Badge className="capitalize">{STATUS_LABELS[entry.status] || entry.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AdminPanelLayout>
  );
}
