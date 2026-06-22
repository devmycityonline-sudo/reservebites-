import AdminLayout from "@/components/layout/AdminLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

const bookingRows = [
  { name: "Arjun Nair", date: "22 Apr 2026", time: "8:00 PM", guests: 4, table: "T07", status: "Confirmed" },
  { name: "Nisha Kulkarni", date: "22 Apr 2026", time: "8:30 PM", guests: 2, table: "T03", status: "Pending" },
  { name: "Rahul Bansal", date: "23 Apr 2026", time: "7:45 PM", guests: 6, table: "T12", status: "Cancelled" },
];

const colorByStatus: Record<string, string> = {
  Confirmed: "bg-green-100 text-green-700 hover:bg-green-100",
  Pending: "bg-yellow-100 text-yellow-700 hover:bg-yellow-100",
  Cancelled: "bg-red-100 text-red-700 hover:bg-red-100",
};

const AdminBookings = () => {
  return (
    <AdminLayout>
      <div className="space-y-5">
        <h1 className="font-heading text-2xl font-bold">Bookings</h1>
        <Card className="rounded-2xl">
          <CardHeader>
            <CardTitle className="text-base">Filters</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Input className="max-w-[180px]" placeholder="Date range" />
            <Input className="max-w-[180px]" placeholder="Status" />
            <Input className="max-w-[240px]" placeholder="Search by name" />
            <Button variant="outline">Apply</Button>
          </CardContent>
        </Card>

        <Card className="rounded-2xl">
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-muted/40 border-b">
                  {["Name", "Date", "Time", "Guests", "Table", "Status", "Actions"].map((head) => (
                    <th key={head} className="p-3 text-left font-medium">{head}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {bookingRows.map((row) => (
                  <tr key={`${row.name}-${row.time}`} className="border-b">
                    <td className="p-3">{row.name}</td>
                    <td className="p-3">{row.date}</td>
                    <td className="p-3">{row.time}</td>
                    <td className="p-3">{row.guests}</td>
                    <td className="p-3">{row.table}</td>
                    <td className="p-3"><Badge className={colorByStatus[row.status]}>{row.status}</Badge></td>
                    <td className="p-3">
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline">View details</Button>
                        <Button size="sm" variant="outline">Cancel</Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
};

export default AdminBookings;
