import { useState } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Check, X, Clock } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const initialOrders = [
  { id: "#2847", customer: "Rahul M.", items: "2x Butter Chicken, 1x Naan", total: 767, time: "2 min ago", status: "new", type: "delivery" },
  { id: "#2846", customer: "Priya S.", items: "1x Biryani, 2x Lassi", total: 527, time: "8 min ago", status: "new", type: "takeaway" },
  { id: "#2845", customer: "Amit K.", items: "3x Paneer Tikka", total: 837, time: "15 min ago", status: "preparing", type: "delivery" },
  { id: "#2844", customer: "Sneha R.", items: "1x Thali", total: 299, time: "25 min ago", status: "preparing", type: "dineout" },
  { id: "#2843", customer: "Vikas P.", items: "2x Pizza, 1x Garlic Bread", total: 649, time: "35 min ago", status: "ready", type: "delivery" },
  { id: "#2842", customer: "Neha G.", items: "1x Dosa, 1x Idli", total: 199, time: "1 hr ago", status: "delivered", type: "takeaway" },
];

const statusTabs = ["all", "new", "preparing", "ready", "delivered"];
const statusColors: Record<string, string> = {
  new: "bg-secondary/15 text-secondary border-0",
  preparing: "bg-blue-500/10 text-blue-600 border-0",
  ready: "bg-green-600/10 text-green-600 border-0",
  delivered: "bg-muted text-muted-foreground border-0",
};

const PartnerOrders = () => {
  const [orders, setOrders] = useState(initialOrders);
  const [activeTab, setActiveTab] = useState("all");

  const filtered = activeTab === "all" ? orders : orders.filter((o) => o.status === activeTab);

  const updateStatus = (id: string, newStatus: string) => {
    setOrders((prev) => prev.map((o) => o.id === id ? { ...o, status: newStatus } : o));
    toast.success(`Order ${id} updated to ${newStatus}`);
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-heading font-bold">Order Management</h1>

        <div className="flex gap-2 overflow-x-auto">
          {statusTabs.map((tab) => (
            <button key={tab} onClick={() => setActiveTab(tab)}
              className={cn("px-4 py-2 rounded-lg text-sm font-medium capitalize whitespace-nowrap transition-colors",
                activeTab === tab ? "gradient-primary text-primary-foreground" : "bg-card border text-muted-foreground"
              )}>{tab} {tab !== "all" && `(${orders.filter((o) => o.status === tab).length})`}</button>
          ))}
        </div>

        <div className="space-y-3">
          {filtered.map((order) => (
            <Card key={order.id}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-heading font-semibold text-sm">{order.id}</span>
                      <Badge variant="outline" className="text-[10px] capitalize">{order.type}</Badge>
                      <Badge className={cn("text-xs", statusColors[order.status])}>{order.status}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">{order.customer} • {order.time}</p>
                  </div>
                  <span className="font-bold text-sm">₹{order.total}</span>
                </div>
                <p className="text-xs text-muted-foreground mb-3">{order.items}</p>
                <div className="flex gap-2">
                  {order.status === "new" && (
                    <>
                      <Button size="sm" className="gradient-primary text-primary-foreground gap-1" onClick={() => updateStatus(order.id, "preparing")}>
                        <Check className="h-3 w-3" /> Accept
                      </Button>
                      <Button size="sm" variant="outline" className="text-destructive gap-1" onClick={() => updateStatus(order.id, "rejected")}>
                        <X className="h-3 w-3" /> Reject
                      </Button>
                    </>
                  )}
                  {order.status === "preparing" && (
                    <Button size="sm" className="gradient-primary text-primary-foreground gap-1" onClick={() => updateStatus(order.id, "ready")}>
                      <Clock className="h-3 w-3" /> Mark Ready
                    </Button>
                  )}
                  {order.status === "ready" && (
                    <Button size="sm" className="gradient-primary text-primary-foreground gap-1" onClick={() => updateStatus(order.id, "delivered")}>
                      <Check className="h-3 w-3" /> Mark Delivered
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
};

export default PartnerOrders;
