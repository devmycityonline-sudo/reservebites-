import { useState } from "react";

import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import StatusPill from "@/components/panel/StatusPill";
import { adminSupportTickets } from "@/data/panelMockData";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const AdminSupport = () => {
  const [tickets, setTickets] = useState(adminSupportTickets);

  return (
    <AdminPanelLayout>
      <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <h1 className="mb-3 text-2xl font-bold">Support Tickets</h1>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b text-left text-gray-500"><th className="px-3 py-2">Ticket</th><th className="px-3 py-2">User</th><th className="px-3 py-2">Issue</th><th className="px-3 py-2">Assignee</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Actions</th></tr></thead>
              <tbody>
                {tickets.map((ticket, idx) => (
                  <tr key={ticket.id} className={"border-b " + (idx % 2 === 0 ? "bg-gray-50" : "bg-white") + " hover:bg-orange-50/40"}>
                    <td className="px-3 py-2 font-medium">{ticket.id}</td>
                    <td className="px-3 py-2">{ticket.user}</td>
                    <td className="px-3 py-2">{ticket.issue}</td>
                    <td className="px-3 py-2">{ticket.assignee}</td>
                    <td className="px-3 py-2"><StatusPill label={ticket.status} tone={ticket.status === "Resolved" ? "green" : ticket.status === "Open" ? "red" : "amber"} /></td>
                    <td className="px-3 py-2"><div className="flex gap-1"><Button size="sm" variant="outline" className="h-7 rounded-lg" onClick={() => setTickets((prev) => prev.map((row) => row.id === ticket.id ? { ...row, status: "In Progress" } : row))}>Assign</Button><Button size="sm" variant="outline" className="h-7 rounded-lg" onClick={() => setTickets((prev) => prev.map((row) => row.id === ticket.id ? { ...row, status: "Resolved" } : row))}>Resolve</Button></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-bold">Inline Chat</h2>
          <div className="space-y-2 text-sm">
            <div className="rounded-xl bg-gray-100 p-2">User: My refund has not arrived yet.</div>
            <div className="rounded-xl bg-orange-50 p-2 text-orange-700">Support: We are checking with the payments team.</div>
            <div className="rounded-xl bg-gray-100 p-2">User: Please update ETA.</div>
          </div>
          <div className="mt-3 flex gap-2">
            <Input placeholder="Type your reply" />
            <Button className="rounded-xl bg-orange-500 text-white hover:bg-orange-600">Send</Button>
          </div>
        </div>
      </div>
    </AdminPanelLayout>
  );
};

export default AdminSupport;
