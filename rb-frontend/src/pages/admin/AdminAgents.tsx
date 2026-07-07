import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";

import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import { adminDeliveryAgentApi } from "@/services/deliveryAgentPortalApi";
import type { UnifiedDeliveryAgentRecord } from "@/types/deliveryAgentPortal";
import { Button } from "@/components/ui/button";
import StatusPill from "@/components/panel/StatusPill";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const AdminAgents = () => {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("pending");
  const [agents, setAgents] = useState<UnifiedDeliveryAgentRecord[]>([]);
  const [rejectTarget, setRejectTarget] = useState<UnifiedDeliveryAgentRecord | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [sortBy, setSortBy] = useState<"name" | "city" | "vehicle">("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const loadAgents = () => {
    adminDeliveryAgentApi.listUnified(filter).then((res) => setAgents(res.data.results)).catch(() => toast.error("Failed to load agents"));
  };

  useEffect(() => {
    loadAgents();
  }, [filter]);

  useEffect(() => {
    const onFocus = () => loadAgents();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [filter]);

  const rows = useMemo(() => {
    const filtered = agents.filter(
      (row) =>
        row.name.toLowerCase().includes(query.toLowerCase()) ||
        row.city.toLowerCase().includes(query.toLowerCase()) ||
        row.email.toLowerCase().includes(query.toLowerCase()),
    );
    return filtered.sort((a, b) => {
      const direction = sortDir === "asc" ? 1 : -1;
      if (sortBy === "name") return a.name.localeCompare(b.name) * direction;
      if (sortBy === "city") return a.city.localeCompare(b.city) * direction;
      return a.vehicle_type.localeCompare(b.vehicle_type) * direction;
    });
  }, [agents, query, sortBy, sortDir]);

  const toggleSort = (column: typeof sortBy) => {
    if (sortBy === column) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
      return;
    }
    setSortBy(column);
    setSortDir("asc");
  };

  const handleApprove = async (agent: UnifiedDeliveryAgentRecord) => {
    await adminDeliveryAgentApi.approveUnified(agent.unified_id);
    loadAgents();
    toast.success("Agent approved — they can now login");
  };

  const handleReject = async () => {
    if (!rejectTarget || !rejectReason.trim()) {
      toast.error("Enter a rejection reason.");
      return;
    }
    try {
      await adminDeliveryAgentApi.rejectUnified(rejectTarget.unified_id, rejectReason.trim());
      setRejectTarget(null);
      setRejectReason("");
      loadAgents();
      toast.success("Agent rejected");
    } catch {
      toast.error("Failed to reject agent");
    }
  };

  return (
    <AdminPanelLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">Delivery Agents</h1>
          <div className="flex items-center gap-2">
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search agent or city" className="w-56" />
            <Link to="/delivery-agent/register">
              <Button variant="outline" className="rounded-xl">Partner Registration</Button>
            </Link>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {(["pending", "approved", "rejected"] as const).map((status) => (
            <Button
              key={status}
              size="sm"
              variant={filter === status ? "default" : "outline"}
              className={filter === status ? "rounded-xl bg-orange-500 text-white hover:bg-orange-600" : "rounded-xl"}
              onClick={() => setFilter(status)}
            >
              {status.charAt(0).toUpperCase() + status.slice(1)}
            </Button>
          ))}
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-gray-500">
                  <th className="cursor-pointer px-3 py-2" onClick={() => toggleSort("name")}>Agent</th>
                  <th className="px-3 py-2">Phone</th>
                  <th className="cursor-pointer px-3 py-2" onClick={() => toggleSort("city")}>City / Area</th>
                  <th className="cursor-pointer px-3 py-2" onClick={() => toggleSort("vehicle")}>Vehicle</th>
                  <th className="px-3 py-2">Source</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Last updated</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, idx) => (
                  <tr key={row.unified_id} className={"panel-table-row border-b " + (idx % 2 === 0 ? "bg-gray-50" : "bg-white") + " hover:bg-orange-50/40"}>
                    <td className="px-3 py-2 font-medium">{row.name}</td>
                    <td className="px-3 py-2">{row.phone}</td>
                    <td className="px-3 py-2">{row.city}{row.area ? `, ${row.area}` : ''}</td>
                    <td className="px-3 py-2">{row.vehicle_type}</td>
                    <td className="px-3 py-2">
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${row.source === "portal" ? "bg-blue-100 text-blue-700" : "bg-gray-100 text-gray-700"}`}>
                        {row.source === "portal" ? "Portal" : "Legacy"}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      <StatusPill
                        label={row.status}
                        tone={row.status === "approved" ? "green" : row.status === "pending" ? "amber" : "red"}
                      />
                    </td>
                    <td className="px-3 py-2 text-xs text-gray-500">
                      {new Date(row.updated_at || row.created_at).toLocaleString()}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex gap-1">
                        {row.source === "portal" ? (
                          <Button size="sm" variant="outline" className="h-7 rounded-lg" onClick={() => navigate(`/admin/agents/${row.id}`)}>View</Button>
                        ) : null}
                        {row.status === "pending" ? (
                          <>
                            <Button size="sm" variant="outline" className="h-7 rounded-lg" onClick={() => void handleApprove(row)}>Approve</Button>
                            <Button size="sm" variant="outline" className="h-7 rounded-lg" onClick={() => { setRejectTarget(row); setRejectReason(""); }}>Reject</Button>
                          </>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <Dialog open={Boolean(rejectTarget)} onOpenChange={(open) => !open && setRejectTarget(null)}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Reject delivery partner</DialogTitle>
            <DialogDescription>
              Provide a reason for rejecting {rejectTarget?.name}. The agent will see this on their dashboard.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="e.g. Invalid driving license document, incomplete bank details..."
            rows={4}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectTarget(null)}>Cancel</Button>
            <Button className="bg-red-600 hover:bg-red-700" onClick={() => void handleReject()}>Reject application</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminPanelLayout>
  );
};

export default AdminAgents;
