import React, { useMemo, useState } from "react";

const itemsMock = Array.from({ length: 12 }).map((_, i) => ({ id: i + 1, name: `Dish ${i + 1}`, price: 120 + i * 10, veg: i % 2 === 0, img: null, stock: i % 7 === 0 ? 0 : 10 }));

type Props = {
  orderType: string;
  setActiveOrderId: (id: string | null) => void;
};

const CenterZone: React.FC<Props> = ({ orderType }) => {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    if (!query) return itemsMock;
    return itemsMock.filter((i) => i.name.toLowerCase().includes(query.toLowerCase()));
  }, [query]);

  return (
    <div className="flex flex-col h-full">
      <div className="mb-4">
        <input data-pos-search className="w-full p-3 rounded-xl border border-slate-200" placeholder="Search menu items..." value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      <div className="mb-3 flex gap-2 overflow-x-auto pb-2">
        <div className="px-3 py-1 rounded-full bg-orange-500 text-white">All</div>
        <div className="px-3 py-1 rounded-full border border-slate-200">Starters</div>
        <div className="px-3 py-1 rounded-full border border-slate-200">Mains</div>
        <div className="px-3 py-1 rounded-full border border-slate-200">Breads</div>
        <div className="px-3 py-1 rounded-full border border-slate-200">Beverages</div>
      </div>

      <div className="grid grid-cols-2 gap-4 overflow-auto">
        {filtered.map((it) => (
          <div key={it.id} className="bg-white rounded-2xl shadow-sm p-3">
            <div className="h-40 bg-slate-100 rounded-xl mb-3 flex items-center justify-center text-slate-400">Image</div>
            <div className="flex items-center justify-between">
              <div>
                <div className="font-semibold truncate">{it.name}</div>
                <div className="text-sm text-slate-400">{it.veg ? "Veg" : "Non-veg"}</div>
              </div>
              <div className="flex flex-col items-end">
                <div className="text-orange-500 font-bold">₹{it.price}</div>
                {it.stock === 0 ? (
                  <div className="text-xs bg-slate-100 px-2 py-1 rounded-md text-slate-400 mt-2">Unavailable</div>
                ) : (
                  <button className="mt-2 bg-orange-500 w-10 h-10 rounded-full text-white">+</button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default CenterZone;
