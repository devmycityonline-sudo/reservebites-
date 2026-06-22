import React, { useEffect, useState } from "react";

type Props = {
  orderType: string;
  setOrderType: (t: "dine" | "takeaway" | "drive") => void;
};

const nowFormatted = (d = new Date()) => {
  return d.toLocaleString(undefined, { weekday: "short", day: "2-digit", month: "short", year: "numeric" }) +
    " • " + d.toLocaleTimeString();
};

const TopBar: React.FC<Props> = ({ orderType, setOrderType }) => {
  const [now, setNow] = useState(nowFormatted());

  useEffect(() => {
    const id = setInterval(() => setNow(nowFormatted()), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="h-18 flex items-center px-6 py-3 border-b border-slate-100 bg-white shadow-sm">
      <div className="flex items-center space-x-4">
        <div className="text-2xl font-bold text-[#F97316]">ReserveBites</div>
        <div className="h-6 w-px bg-slate-200" />
        <div className="text-sm">
          <div className="font-semibold">Spice Garden <span className="text-slate-400">›</span> MG Road</div>
          <div className="text-xs text-orange-500">{now}</div>
        </div>
      </div>

      <div className="flex-1 text-center">
        <div className="text-sm text-slate-600">{now}</div>
      </div>

      <div className="flex items-center space-x-3">
        <div className="flex items-center gap-2">
          <div className="text-sm">Rahul</div>
          <div className="h-8 w-8 bg-orange-100 rounded-full flex items-center justify-center text-orange-600">R</div>
        </div>
        <button className="px-4 py-2 rounded-xl border border-red-400 text-red-600 hover:bg-red-600 hover:text-white transition">Exit POS</button>
      </div>
    </div>
  );
};

export default TopBar;
