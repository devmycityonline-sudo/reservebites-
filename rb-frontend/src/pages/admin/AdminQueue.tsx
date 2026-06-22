import { useMemo, useState } from "react";
import AdminLayout from "@/components/layout/AdminLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

type QueueEntry = { id: string; name: string; size: number; joined: string; wait: number };

const seed: QueueEntry[] = [
  { id: "Q101", name: "Meera Joshi", size: 3, joined: "7:10 PM", wait: 18 },
  { id: "Q102", name: "Aditya Khan", size: 2, joined: "7:14 PM", wait: 21 },
  { id: "Q103", name: "Pooja Singh", size: 5, joined: "7:20 PM", wait: 24 },
];

const AdminQueue = () => {
  const [queue, setQueue] = useState(seed);
  const avgWait = useMemo(() => Math.round(queue.reduce((sum, entry) => sum + entry.wait, 0) / Math.max(queue.length, 1)), [queue]);

  return (
    <AdminLayout>
      <div className="space-y-5">
        <h1 className="font-heading text-2xl font-bold">Live Queue</h1>
        <Card className="rounded-2xl">
          <CardContent className="p-4 flex flex-wrap gap-4">
            <div>
              <p className="text-sm text-muted-foreground">Total Waiting</p>
              <p className="font-heading text-2xl">{queue.length}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Average Wait Time</p>
              <p className="font-heading text-2xl">{avgWait} min</p>
            </div>
          </CardContent>
        </Card>

        <div className="sticky top-16 z-10 rounded-xl bg-card p-2">
          <Button className="gradient-primary rounded-xl text-primary-foreground" onClick={() => setQueue((prev) => prev.slice(1))}>
            Call Out Next
          </Button>
        </div>

        <div className="space-y-3">
          {queue.map((entry, index) => (
            <Card key={entry.id} className="rounded-2xl">
              <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Badge className="bg-primary/10 text-primary hover:bg-primary/10">#{index + 1}</Badge>
                  <div>
                    <p className="font-medium">{entry.name}</p>
                    <p className="text-xs text-muted-foreground">
                      Party {entry.size} • Joined {entry.joined} • ETA {entry.wait} min
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" className="gradient-primary text-primary-foreground" onClick={() => setQueue((prev) => prev.filter((item) => item.id !== entry.id))}>
                    Seat Now
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setQueue((prev) => prev.filter((item) => item.id !== entry.id))}>
                    Remove
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </AdminLayout>
  );
};

export default AdminQueue;
