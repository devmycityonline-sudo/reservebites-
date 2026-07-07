import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { adminPlatformApi, type AdminTableItem } from "@/services/adminPlatformService";

const STATUS_STYLES: Record<string, string> = {
  available: "bg-green-100 text-green-700",
  occupied: "bg-red-100 text-red-700",
  reserved: "bg-amber-100 text-amber-700",
  cleaning: "bg-blue-100 text-blue-700",
  inactive: "bg-gray-100 text-gray-600",
};

export default function AdminTables() {
  const [rows, setRows] = useState<AdminTableItem[]>([]);
  const [summary, setSummary] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await adminPlatformApi.tables({
        search: search.trim() || undefined,
        status: status || undefined,
        page_size: 200,
      });
      setRows(data.results);
      setSummary(data.summary.by_status || {});
    } catch {
      toast.error("Failed to load tables");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [search, status]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <AdminPanelLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Tables Overview</h1>
          <p className="text-sm text-muted-foreground">Read-only platform view of branch tables.</p>
        </div>

        <div className="flex flex-wrap gap-2">
          {Object.entries(summary).map(([key, count]) => (
            <Badge key={key} variant="outline" className="capitalize">
              {key}: {count}
            </Badge>
          ))}
        </div>

        <div className="flex flex-wrap gap-3 rounded-2xl bg-white p-4 shadow-sm">
          <div className="min-w-[200px] flex-1">
            <Label htmlFor="tables-search">Search</Label>
            <Input
              id="tables-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Table, branch, restaurant, zone"
            />
          </div>
          <div>
            <Label htmlFor="tables-status">Status</Label>
            <select
              id="tables-status"
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="">All</option>
              <option value="available">Available</option>
              <option value="occupied">Occupied</option>
              <option value="reserved">Reserved</option>
              <option value="cleaning">Cleaning</option>
            </select>
          </div>
          <div className="flex items-end">
            <Button variant="outline" onClick={() => void load()}>
              Refresh
            </Button>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl bg-white p-10 text-muted-foreground shadow-sm">
            <Loader2 className="h-5 w-5 animate-spin" />
            Loading tables…
          </div>
        ) : rows.length === 0 ? (
          <p className="rounded-2xl bg-white p-8 text-center text-sm text-muted-foreground shadow-sm">
            No tables found.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {rows.map((table) => (
              <div key={table.id} className="rounded-2xl border bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-lg font-bold">{table.table_number}</p>
                    <p className="text-xs text-muted-foreground">
                      {table.restaurant_name} · {table.branch_name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {table.city}
                      {table.floor_name ? ` · ${table.floor_name}` : ""}
                      {table.zone ? ` · ${table.zone}` : ""}
                    </p>
                  </div>
                  <Badge className={STATUS_STYLES[table.status] || "bg-gray-100"}>
                    {table.status}
                  </Badge>
                </div>
                <p className="mt-3 text-sm text-muted-foreground">
                  Capacity {table.capacity}
                  {table.guest_count ? ` · ${table.guest_count} guests` : ""}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </AdminPanelLayout>
  );
}
