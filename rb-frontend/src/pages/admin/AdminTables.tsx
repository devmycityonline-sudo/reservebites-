import { useState } from "react";
import AdminLayout from "@/components/layout/AdminLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

type Table = { id: string; capacity: number; status: "Available" | "Occupied"; floor: string; section: string };

const initialTables: Table[] = Array.from({ length: 16 }, (_, i) => ({
  id: `T${String(i + 1).padStart(2, "0")}`,
  capacity: i % 2 === 0 ? 4 : 6,
  status: i % 3 === 0 ? "Occupied" : "Available",
  floor: i < 8 ? "Ground" : "First",
  section: i % 2 === 0 ? "Window" : "Center",
}));

const AdminTables = () => {
  const [tables, setTables] = useState(initialTables);
  const [selected, setSelected] = useState<Table | null>(null);

  return (
    <AdminLayout>
      <div className="space-y-5">
        <h1 className="font-heading text-2xl font-bold">Tables Management</h1>
        <div className="grid gap-3 md:grid-cols-4">
          {tables.map((table) => (
            <Card key={table.id} className="rounded-2xl shadow-[0_8px_24px_rgba(229,57,53,0.08)]">
              <CardContent className="p-4 space-y-2">
                <button className={`w-full rounded-xl border p-3 text-left ${table.status === "Available" ? "border-green-300 bg-green-50" : "border-red-300 bg-red-50"}`} onClick={() => setSelected(table)}>
                  <p className="font-semibold">{table.id}</p>
                  <p className="text-xs text-muted-foreground">Capacity {table.capacity}</p>
                  <Badge className={table.status === "Available" ? "mt-2 bg-green-100 text-green-700 hover:bg-green-100" : "mt-2 bg-red-100 text-red-700 hover:bg-red-100"}>{table.status}</Badge>
                </button>
                <Button
                  className="w-full rounded-xl"
                  variant="outline"
                  onClick={() =>
                    setTables((prev) =>
                      prev.map((entry) =>
                        entry.id === table.id ? { ...entry, status: entry.status === "Available" ? "Occupied" : "Available" } : entry,
                      ),
                    )
                  }
                >
                  Toggle Status
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>

        {selected && (
          <Card className="rounded-2xl">
            <CardContent className="p-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-semibold">{selected.id} details</p>
                <p className="text-sm text-muted-foreground">
                  {selected.floor} floor • {selected.section} section • Capacity {selected.capacity}
                </p>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="outline">Mark Cleaning</Button>
                <Button size="sm" className="gradient-primary rounded-xl text-primary-foreground">Reserve</Button>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </AdminLayout>
  );
};

export default AdminTables;
