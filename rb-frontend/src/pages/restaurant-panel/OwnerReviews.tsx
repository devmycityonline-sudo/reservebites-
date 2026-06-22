import { useMemo, useState } from "react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import { ownerReviews } from "@/data/panelMockData";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const OwnerReviews = () => {
  const [filter, setFilter] = useState<number | "all">("all");
  const [replyById, setReplyById] = useState<Record<string, string>>({});

  const filtered = useMemo(() => (filter === "all" ? ownerReviews : ownerReviews.filter((review) => review.rating === filter)), [filter]);

  const ratingBreakdown = [5, 4, 3, 2, 1].map((rating) => ({
    rating: `${rating}★`,
    count: ownerReviews.filter((review) => review.rating === rating).length,
  }));

  return (
    <OwnerPanelLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">Reviews</h1>
          <div className="flex gap-2">
            {(["all", 5, 4, 3, 2, 1] as const).map((item) => (
              <button key={String(item)} type="button" onClick={() => setFilter(item)} className={"rounded-xl px-3 py-1.5 text-xs font-semibold " + (filter === item ? "bg-orange-500 text-white" : "bg-white text-gray-600 shadow-sm")}>{item === "all" ? "All" : `${item}★`}</button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
          <div className="space-y-3">
            {filtered.map((review) => (
              <div key={review.id} className="rounded-2xl bg-white p-4 shadow-sm">
                <div className="mb-1 flex items-center justify-between">
                  <p className="font-semibold">{review.user}</p>
                  <p className="text-sm font-semibold text-amber-600">{review.rating}★</p>
                </div>
                <p className="text-xs text-gray-500">{review.date}</p>
                <p className="mt-2 text-sm text-gray-700">{review.comment}</p>
                <div className="mt-3 flex gap-2">
                  <Input placeholder="Reply to review..." value={replyById[review.id] ?? ""} onChange={(event) => setReplyById((prev) => ({ ...prev, [review.id]: event.target.value }))} />
                  <Button className="rounded-xl bg-orange-500 text-white hover:bg-orange-600">Reply</Button>
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-2xl bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-lg font-bold">Average Rating Breakdown</h2>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={ratingBreakdown} layout="vertical">
                <XAxis type="number" tickLine={false} axisLine={false} />
                <YAxis dataKey="rating" type="category" tickLine={false} axisLine={false} />
                <Tooltip />
                <Bar dataKey="count" fill="#f59e0b" radius={[0, 8, 8, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </OwnerPanelLayout>
  );
};

export default OwnerReviews;
