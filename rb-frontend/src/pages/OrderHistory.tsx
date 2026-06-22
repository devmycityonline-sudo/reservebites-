import AppLayout from "@/components/layout/AppLayout";
import PageContainer from "@/components/layout/PageContainer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
import { RotateCcw, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

const orders = [
  { id: "RB2847", restaurant: "Spice Garden", items: "2x Butter Chicken, 3x Naan, 1x Biryani", total: 1234, date: "Today, 12:30 PM", status: "on_the_way" },
  { id: "RB2831", restaurant: "Pizza Paradise", items: "1x Margherita, 1x Pepperoni", total: 698, date: "Yesterday, 8:15 PM", status: "delivered" },
  { id: "RB2814", restaurant: "Dragon Wok", items: "2x Manchurian, 1x Fried Rice", total: 499, date: "Apr 13, 1:00 PM", status: "delivered" },
  { id: "RB2798", restaurant: "Green Bowl", items: "1x Caesar Salad, 1x Smoothie", total: 379, date: "Apr 12, 12:45 PM", status: "delivered" },
  { id: "RB2765", restaurant: "Burger Barn", items: "2x Classic Burger, 1x Fries", total: 449, date: "Apr 10, 7:30 PM", status: "cancelled" },
];

const statusMap: Record<string, { label: string; className: string }> = {
  on_the_way: { label: "On the Way", className: "bg-secondary/15 text-secondary border-0" },
  delivered: { label: "Delivered", className: "bg-green-600/10 text-green-600 border-0" },
  cancelled: { label: "Cancelled", className: "bg-destructive/10 text-destructive border-0" },
};

const OrderHistory = () => {
  return (
    <AppLayout>
      <PageContainer className="py-4">
        <h1 className="text-2xl font-heading font-bold mb-6">Order History</h1>

        <div className="space-y-3">
          {orders.map((order) => {
            const status = statusMap[order.status];
            return (
              <Link key={order.id} to={order.status === "on_the_way" ? `/order-tracking/${order.id}` : "#"}>
                <div className="bg-card rounded-xl border p-4 hover:shadow-md transition-shadow">
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <h3 className="font-heading font-semibold text-sm">{order.restaurant}</h3>
                      <p className="text-xs text-muted-foreground">#{order.id} • {order.date}</p>
                    </div>
                    <Badge className={cn("text-xs", status.className)}>{status.label}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mb-3 line-clamp-1">{order.items}</p>
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm">₹{order.total}</span>
                    <div className="flex gap-2">
                      {order.status === "delivered" && (
                        <Button variant="outline" size="sm" className="text-xs gap-1"><RotateCcw className="h-3 w-3" /> Reorder</Button>
                      )}
                      {order.status === "on_the_way" && (
                        <Button size="sm" className="text-xs gradient-primary text-primary-foreground gap-1">Track <ChevronRight className="h-3 w-3" /></Button>
                      )}
                    </div>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </PageContainer>
    </AppLayout>
  );
};

export default OrderHistory;
