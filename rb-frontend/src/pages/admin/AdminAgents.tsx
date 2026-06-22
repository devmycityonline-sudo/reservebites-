import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import { adminAgents } from "@/data/panelMockData";
import { Button } from "@/components/ui/button";
import StatusPill from "@/components/panel/StatusPill";
import { Input } from "@/components/ui/input";

const AdminAgents = () => {
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<"name" | "city" | "deliveriesToday" | "rating" | "earnings">("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const rows = useMemo(() => {
    const filtered = adminAgents.filter((row) => row.name.toLowerCase().includes(query.toLowerCase()) || row.city.toLowerCase().includes(query.toLowerCase()));
    return filtered.sort((a, b) => {
      const direction = sortDir === "asc" ? 1 : -1;
      const av = a[sortBy];
      const bv = b[sortBy];
      if (typeof av === "number" && typeof bv === "number") return (av - bv) * direction;
      return String(av).localeCompare(String(bv)) * direction;
    });
  }, [query, sortBy, sortDir]);

  const toggleSort = (column: typeof sortBy) => {
    if (sortBy === column) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
      return;
    }
    setSortBy(column);
    setSortDir("asc");
  };

  return (
    <AdminPanelLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">Delivery Agents</h1>
          <div className="flex items-center gap-2">
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search agent or city" className="w-56" />
            <Link to="/admin/agents/add"><Button className="rounded-xl bg-orange-500 text-white hover:bg-orange-600">Add Delivery Agent</Button></Link>
          </div>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b text-left text-gray-500"><th className="cursor-pointer px-3 py-2" onClick={() => toggleSort("name")}>Agent</th><th className="cursor-pointer px-3 py-2" onClick={() => toggleSort("city")}>City</th><th className="px-3 py-2">Status</th><th className="cursor-pointer px-3 py-2" onClick={() => toggleSort("deliveriesToday")}>Deliveries</th><th className="cursor-pointer px-3 py-2" onClick={() => toggleSort("rating")}>Rating</th><th className="cursor-pointer px-3 py-2" onClick={() => toggleSort("earnings")}>Earnings</th><th className="px-3 py-2">Actions</th></tr></thead>
              <tbody>
                {rows.map((row, idx) => (
                  <tr key={row.id} className={"panel-table-row border-b " + (idx % 2 === 0 ? "bg-gray-50" : "bg-white") + " hover:bg-orange-50/40"}>
                    <td className="px-3 py-2 font-medium">{row.name}</td>
                    <td className="px-3 py-2">{row.city}</td>
                    <td className="px-3 py-2"><StatusPill label={row.status} tone={row.status === "online" ? "green" : row.status === "on-delivery" ? "amber" : "red"} /></td>
                    <td className="px-3 py-2">{row.deliveriesToday}</td>
                    <td className="px-3 py-2">{row.rating}</td>
                    <td className="px-3 py-2">Rs {row.earnings}</td>
                    <td className="px-3 py-2"><div className="flex gap-1"><Button size="sm" variant="outline" className="h-7 rounded-lg" onClick={() => toast.success(`Assigned ${row.name}`)}>Assign</Button><Button size="sm" variant="outline" className="h-7 rounded-lg" onClick={() => toast.success(`Viewing ${row.name}`)}>View</Button></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AdminPanelLayout>
  );
};

export default AdminAgents;
