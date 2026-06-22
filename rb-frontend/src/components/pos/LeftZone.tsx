import React from "react";

const tablesMock = Array.from({ length: 16 }).map((_, i) => ({ id: i + 1, cap: (i % 4) + 2, status: ["free", "occupied", "reserved", "inactive"][i % 4] }));

type Props = {
  orderType: string;
  selectedTable: number | null;
  setSelectedTable: (id: number | null) => void;
  setActiveOrderId: (id: string | null) => void;
};

const LeftZone: React.FC<Props> = ({ orderType, selectedTable, setSelectedTable }) => {
  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-2 mb-4">
        <div className={`px-3 py-1 rounded-full cursor-pointer ${orderType === "dine" ? "text-orange-600 font-semibold" : "text-slate-500"}`}>Dine-In</div>
        <div className={`px-3 py-1 rounded-full cursor-pointer ${orderType === "takeaway" ? "text-orange-600 font-semibold" : "text-slate-500"}`}>Takeaway</div>
        <div className={`px-3 py-1 rounded-full cursor-pointer ${orderType === "drive" ? "text-orange-600 font-semibold" : "text-slate-500"}`}>Drive-Through</div>
      </div>

      <div className="flex-1 overflow-auto">
        <div className="grid grid-cols-4 gap-3">
          {tablesMock.map((t) => {
            const isSelected = selectedTable === t.id;
            const base = "rounded-xl p-3 flex flex-col items-center justify-center cursor-pointer transition-transform duration-150";
            const statusClasses = t.status === "free" ? "bg-white border border-slate-100 hover:shadow-md hover:scale-105" : t.status === "occupied" ? "bg-orange-50 border border-orange-200" : t.status === "reserved" ? "bg-blue-50 border border-blue-200" : "bg-slate-50 text-slate-400";
            return (
              <div key={t.id} className={`${base} ${statusClasses} ${isSelected ? "ring-2 ring-orange-300 scale-105" : ""}`} onClick={() => t.status !== "inactive" && setSelectedTable(t.id)}>
                <div className="text-sm font-semibold">T{t.id} • {t.cap}</div>
                <div className="text-xs text-slate-500 mt-1">{t.status}</div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-4">
        <button className="w-full bg-orange-500 text-white py-3 rounded-xl hover:scale-102 active:scale-95 transition">Start New Order</button>
      </div>
    </div>
  );
};

export default LeftZone;
