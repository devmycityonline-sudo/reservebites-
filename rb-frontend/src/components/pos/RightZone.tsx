import React, { useState } from "react";

type Props = {
  activeOrderId: string | null;
  selectedTable: number | null;
  orderType: string;
};

const RightZone: React.FC<Props> = ({ selectedTable, orderType }) => {
  const [items, setItems] = useState<Array<{ id: number; name: string; qty: number; price: number }>>([]);

  const subtotal = items.reduce((s, i) => s + i.qty * i.price, 0);
  const gst = +(subtotal * 0.05).toFixed(0);
  const grand = subtotal + gst;

  return (
    <div className="flex flex-col h-full">
      <div className="mb-4">
        <div className="text-sm">Order — <span className="font-semibold text-orange-500">{orderType === "dine" ? `Table ${selectedTable ?? "—"}` : orderType === "takeaway" ? "Takeaway" : "Drive-Through"}</span></div>
      </div>

      <div className="flex-1 overflow-auto">
        {items.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center text-slate-400">
            <div className="text-4xl text-orange-200">👜</div>
            <div className="mt-3 font-semibold text-orange-500">No items yet</div>
            <div className="text-sm mt-2">Select a table and add items to begin</div>
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((it) => (
              <div key={it.id} className="bg-white rounded-xl p-3 shadow-sm flex items-center justify-between">
                <div>
                  <div className="font-semibold">{it.name}</div>
                  <div className="text-sm text-slate-400">₹{it.price}</div>
                </div>
                <div className="flex items-center gap-2">
                  <button className="px-2 py-1 bg-orange-100 text-orange-600 rounded">−</button>
                  <div>{it.qty}</div>
                  <button className="px-2 py-1 bg-orange-500 text-white rounded">+</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="mt-4 bg-white rounded-2xl p-4 shadow-sm">
        <div className="flex justify-between"><div>Subtotal</div><div>₹{subtotal}</div></div>
        <div className="flex justify-between text-sm text-slate-500"><div>GST</div><div>₹{gst}</div></div>
        <div className="border-t my-3" />
        <div className="flex justify-between text-lg font-bold text-orange-500"><div>Grand Total</div><div>₹{grand}</div></div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <button className="py-2 rounded-xl border border-orange-500 text-orange-500">💵 Cash</button>
          <button className="py-2 rounded-xl border border-orange-500 text-orange-500">💳 Card / UPI</button>
          <button className="py-2 rounded-xl border border-orange-500 text-orange-500">✂️ Split Bill</button>
        </div>
        <div className="mt-3">
          <button className="w-full bg-orange-500 text-white py-3 rounded-xl">Confirm & Print Bill</button>
        </div>
      </div>
    </div>
  );
};

export default RightZone;
