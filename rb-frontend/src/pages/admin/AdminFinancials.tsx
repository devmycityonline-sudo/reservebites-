import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import StatusPill from "@/components/panel/StatusPill";
import { adminFinancialRows } from "@/data/panelMockData";
import { Button } from "@/components/ui/button";

const AdminFinancials = () => {
  const gross = adminFinancialRows.reduce((sum, row) => sum + row.revenue, 0);
  const commission = adminFinancialRows.reduce((sum, row) => sum + row.commission, 0);
  const payouts = gross - commission;

  return (
    <AdminPanelLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Financials</h1>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl bg-white p-4 shadow-sm"><p className="text-sm text-gray-500">Gross Revenue</p><p className="text-2xl font-bold">Rs {gross.toLocaleString()}</p></div>
          <div className="rounded-2xl bg-white p-4 shadow-sm"><p className="text-sm text-gray-500">Commission</p><p className="text-2xl font-bold">Rs {commission.toLocaleString()}</p></div>
          <div className="rounded-2xl bg-white p-4 shadow-sm"><p className="text-sm text-gray-500">Payouts</p><p className="text-2xl font-bold">Rs {payouts.toLocaleString()}</p></div>
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold">Restaurant Payout Management</h2>
            <Button className="rounded-xl bg-orange-500 text-white hover:bg-orange-600">Export Report</Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b text-left text-gray-500"><th className="px-3 py-2">Restaurant</th><th className="px-3 py-2">Orders</th><th className="px-3 py-2">Revenue</th><th className="px-3 py-2">Commission</th><th className="px-3 py-2">Payout Status</th><th className="px-3 py-2">Actions</th></tr></thead>
              <tbody>
                {adminFinancialRows.map((row, idx) => (
                  <tr key={row.restaurant} className={"border-b " + (idx % 2 === 0 ? "bg-gray-50" : "bg-white") + " hover:bg-orange-50/40"}>
                    <td className="px-3 py-2 font-medium">{row.restaurant}</td><td className="px-3 py-2">{row.orders}</td><td className="px-3 py-2">Rs {row.revenue.toLocaleString()}</td><td className="px-3 py-2">Rs {row.commission.toLocaleString()}</td>
                    <td className="px-3 py-2"><StatusPill label={row.payout} tone={row.payout === "paid" ? "green" : row.payout === "pending" ? "amber" : "red"} /></td>
                    <td className="px-3 py-2"><div className="flex gap-1"><Button size="sm" variant="outline" className="h-7 rounded-lg">Mark Paid</Button><Button size="sm" variant="outline" className="h-7 rounded-lg">Hold</Button></div></td>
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

export default AdminFinancials;
