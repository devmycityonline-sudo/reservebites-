import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { motion } from "framer-motion";

import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import { tableGrid } from "@/data/panelMockData";
import { Button } from "@/components/ui/button";
import StatusPill from "@/components/panel/StatusPill";

type TableItem = (typeof tableGrid)[number];

const OwnerTables = () => {
  const [tables, setTables] = useState<TableItem[]>(tableGrid);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const onDragStart = (event: React.DragEvent<HTMLButtonElement>, tableId: string) => {
    event.dataTransfer.setData("text/plain", tableId);
  };

  const onDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const id = event.dataTransfer.getData("text/plain");
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.max(10, event.clientX - rect.left - 34);
    const y = Math.max(10, event.clientY - rect.top - 18);
    setTables((prev) => prev.map((table) => (table.id === id ? { ...table, x, y } : table)));
  };

  const selectedTable = tables.find((table) => table.id === selectedId) ?? null;

  const addTable = () => {
    const id = `T${String(tables.length + 1).padStart(2, "0")}`;
    setTables((prev) => [...prev, { id, capacity: 4, status: "free", area: "Indoor", x: 40, y: 40 }]);
  };

  return (
    <OwnerPanelLayout>
      <motion.div className="space-y-6" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold text-slate-800">Table Management</h1>
          <Button className="rounded-xl bg-orange-500 text-white transition-all duration-300 hover:scale-[1.02] hover:bg-orange-600 active:scale-[0.98]" onClick={addTable}><Plus className="mr-1 h-4 w-4" /> Add Table</Button>
        </div>

        <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
          <div className="rounded-2xl bg-white p-4 shadow-sm">
            <p className="mb-2 text-sm font-semibold text-slate-600">Drag tables to build floor layout</p>
            <div
              className="relative h-[500px] overflow-hidden rounded-2xl border border-dashed border-orange-100 bg-[radial-gradient(circle_at_top,#fff7ed_0%,#fff_35%,#fff_100%)]"
              onDragOver={(event) => event.preventDefault()}
              onDrop={onDrop}
            >
              <div className="pointer-events-none absolute inset-0 opacity-30 [background-image:linear-gradient(rgba(249,115,22,0.08)_1px,transparent_1px),linear-gradient(90deg,rgba(249,115,22,0.08)_1px,transparent_1px)] [background-size:48px_48px]" />
              {tables.map((table) => (
                <button
                  key={table.id}
                  type="button"
                  draggable
                  onDragStart={(event) => onDragStart(event, table.id)}
                  onClick={() => setSelectedId(table.id)}
                  className={"absolute rounded-2xl border px-3 py-2 text-left text-xs font-semibold shadow-sm transition-all duration-300 hover:scale-[1.03] hover:shadow-md " + (table.status === "free" ? "border-emerald-200 bg-emerald-50" : table.status === "occupied" ? "border-red-200 bg-red-50" : "border-amber-200 bg-amber-50")}
                  style={{ left: table.x, top: table.y }}
                >
                  {table.id}
                  <div className="text-[10px] text-slate-600">{table.capacity} seats</div>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-lg font-bold text-slate-800">Table Details</h2>
            {selectedTable ? (
              <div className="space-y-3 text-sm text-slate-600">
                <p><span className="font-semibold">Number:</span> {selectedTable.id}</p>
                <p><span className="font-semibold">Capacity:</span> {selectedTable.capacity}</p>
                <p><span className="font-semibold">Area:</span> {selectedTable.area}</p>
                <div className="flex items-center gap-2">
                  <span className="font-semibold">Status:</span>
                  <StatusPill
                    label={selectedTable.status}
                    tone={selectedTable.status === "free" ? "green" : selectedTable.status === "occupied" ? "red" : "amber"}
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" className="rounded-lg bg-emerald-600 transition-all duration-300 hover:scale-[1.02] hover:bg-emerald-700" onClick={() => setTables((prev) => prev.map((table) => table.id === selectedTable.id ? { ...table, status: "free" } : table))}>Mark Free</Button>
                  <Button size="sm" className="rounded-lg bg-red-600 transition-all duration-300 hover:scale-[1.02] hover:bg-red-700" onClick={() => setTables((prev) => prev.map((table) => table.id === selectedTable.id ? { ...table, status: "occupied" } : table))}>Mark Walk-in</Button>
                  <Button size="sm" className="rounded-lg bg-amber-500 transition-all duration-300 hover:scale-[1.02] hover:bg-amber-600" onClick={() => setTables((prev) => prev.map((table) => table.id === selectedTable.id ? { ...table, status: "reserved" } : table))}>Mark Reserved</Button>
                </div>
                <Button size="sm" variant="outline" className="rounded-lg transition-all duration-300 hover:bg-orange-50" onClick={() => setTables((prev) => prev.filter((table) => table.id !== selectedTable.id))}><Trash2 className="mr-1 h-3.5 w-3.5" /> Remove table</Button>
              </div>
            ) : (
              <p className="text-sm text-slate-500">Select a table from floor map.</p>
            )}
          </div>
        </div>
      </motion.div>
    </OwnerPanelLayout>
  );
};

export default OwnerTables;
