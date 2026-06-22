import { useEffect, useState } from "react";

import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import { pickupPipeline } from "@/data/panelMockData";
import { Button } from "@/components/ui/button";
import StatusPill from "@/components/panel/StatusPill";

const stages = ["Received", "Preparing", "Ready", "Picked Up"] as const;

const OwnerPickup = () => {
  const [orders, setOrders] = useState(pickupPipeline);

  useEffect(() => {
    const id = window.setInterval(() => {
      setOrders((prev) => prev.map((order) => ({ ...order, countdownMin: Math.max(0, order.countdownMin - 1) })));
    }, 60000);
    return () => window.clearInterval(id);
  }, []);

  const shift = (id: string) => {
    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== id) return order;
        const index = stages.indexOf(order.status as (typeof stages)[number]);
        return { ...order, status: stages[Math.min(stages.length - 1, index + 1)] };
      }),
    );
  };

  return (
    <OwnerPanelLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Takeaway & Drive-Through</h1>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {stages.map((stage) => (
            <div key={stage} className="rounded-2xl bg-white p-3 shadow-sm">
              <p className="mb-2 text-sm font-bold text-gray-800">{stage}</p>
              <div className="space-y-2">
                {orders.filter((order) => order.status === stage).map((order) => (
                  <div key={order.id} className="rounded-xl border border-gray-100 bg-gray-50 p-3">
                    <div className="mb-1 flex items-center justify-between">
                      <p className="text-sm font-semibold">{order.id}</p>
                      <StatusPill label={order.mode} tone={order.mode === "drive-through" ? "amber" : "blue"} />
                    </div>
                    <p className="text-xs text-gray-600">Token #{order.token}</p>
                    <p className="text-xs text-gray-600">ETA: {order.countdownMin} min</p>
                    {order.mode === "drive-through" ? <p className="text-xs text-gray-600">Vehicle: {order.vehicle}</p> : null}
                    {stage !== "Picked Up" ? (
                      <Button size="sm" className="mt-2 h-7 rounded-lg bg-orange-500 text-white hover:bg-orange-600" onClick={() => shift(order.id)}>
                        Move to next
                      </Button>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </OwnerPanelLayout>
  );
};

export default OwnerPickup;
