import { useState } from "react";

import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import { ownerOffers } from "@/data/panelMockData";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import StatusPill from "@/components/panel/StatusPill";

const OwnerOffers = () => {
  const [tab, setTab] = useState<"active" | "scheduled" | "expired">("active");

  const rows = ownerOffers.filter((offer) => offer.status === tab);

  return (
    <OwnerPanelLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Offers & Discounts</h1>

        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-bold">Create Offer</h2>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <Input placeholder="Offer Name" />
            <Input placeholder="Type (% / flat / BOGO / happy-hour)" />
            <Input placeholder="Value" />
            <Input placeholder="Applicable order types" />
          </div>
          <Button className="mt-3 rounded-xl bg-orange-500 text-white hover:bg-orange-600">Save Offer</Button>
        </div>

        <div className="flex gap-2">
          {(["active", "scheduled", "expired"] as const).map((item) => (
            <button key={item} type="button" onClick={() => setTab(item)} className={"rounded-xl px-3 py-1.5 text-sm font-semibold " + (tab === item ? "bg-orange-500 text-white" : "bg-white text-gray-600 shadow-sm")}>{item}</button>
          ))}
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-gray-500">
                  <th className="px-3 py-2">Offer</th><th className="px-3 py-2">Type</th><th className="px-3 py-2">Value</th><th className="px-3 py-2">Order Types</th><th className="px-3 py-2">Usage</th><th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, idx) => (
                  <tr key={row.id} className={"border-b " + (idx % 2 === 0 ? "bg-gray-50" : "bg-white") + " hover:bg-orange-50/40"}>
                    <td className="px-3 py-2 font-medium">{row.name}</td>
                    <td className="px-3 py-2">{row.type}</td>
                    <td className="px-3 py-2">{row.value}</td>
                    <td className="px-3 py-2">{row.orderTypes.join(", ")}</td>
                    <td className="px-3 py-2">{row.usage}</td>
                    <td className="px-3 py-2"><StatusPill label={row.status} tone={row.status === "active" ? "green" : row.status === "scheduled" ? "amber" : "red"} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </OwnerPanelLayout>
  );
};

export default OwnerOffers;
