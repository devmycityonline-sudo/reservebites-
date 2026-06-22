import DashboardLayout from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ShoppingBag, DollarSign, Star, TrendingUp, Clock } from "lucide-react";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";

const revenueData = [
  { day: "Mon", revenue: 4200 }, { day: "Tue", revenue: 5800 }, { day: "Wed", revenue: 3900 },
  { day: "Thu", revenue: 6100 }, { day: "Fri", revenue: 7500 }, { day: "Sat", revenue: 9200 }, { day: "Sun", revenue: 8100 },
];

const recentOrders = [
  { id: "#2847", customer: "Rahul M.", items: "2x Butter Chicken, 1x Naan", total: 767, time: "2 min ago", status: "new" },
  { id: "#2846", customer: "Priya S.", items: "1x Biryani, 2x Lassi", total: 527, time: "8 min ago", status: "preparing" },
  { id: "#2845", customer: "Amit K.", items: "3x Paneer Tikka", total: 837, time: "15 min ago", status: "ready" },
  { id: "#2844", customer: "Sneha R.", items: "1x Thali", total: 299, time: "25 min ago", status: "delivered" },
];

const statusColors: Record<string, string> = {
  new: "bg-secondary/15 text-secondary border-0",
  preparing: "bg-blue-500/10 text-blue-600 border-0",
  ready: "bg-green-600/10 text-green-600 border-0",
  delivered: "bg-muted text-muted-foreground border-0",
};

const PartnerDashboard = () => {
  return (
    <DashboardLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-heading font-bold">Dashboard</h1>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { icon: ShoppingBag, label: "Today's Orders", value: "47", change: "+12%", color: "text-primary" },
            { icon: DollarSign, label: "Revenue", value: "₹24,850", change: "+8%", color: "text-green-600" },
            { icon: Star, label: "Rating", value: "4.5", change: "+0.1", color: "text-yellow-500" },
            { icon: Clock, label: "Avg Prep Time", value: "22 min", change: "-3 min", color: "text-blue-500" },
          ].map(({ icon: Icon, label, value, change, color }) => (
            <Card key={label}>
              <CardContent className="p-4">
                <div className="flex items-center justify-between mb-2">
                  <Icon className={`h-5 w-5 ${color}`} />
                  <span className="text-xs text-green-600 flex items-center gap-0.5"><TrendingUp className="h-3 w-3" />{change}</span>
                </div>
                <p className="text-2xl font-heading font-bold">{value}</p>
                <p className="text-xs text-muted-foreground">{label}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Revenue Chart */}
        <Card>
          <CardHeader><CardTitle className="text-base font-heading">This Week's Revenue</CardTitle></CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={250}>
              <AreaChart data={revenueData}>
                <defs>
                  <linearGradient id="revenueGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(1, 76%, 55%)" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="hsl(1, 76%, 55%)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="day" axisLine={false} tickLine={false} className="text-xs" />
                <YAxis axisLine={false} tickLine={false} className="text-xs" />
                <Tooltip />
                <Area type="monotone" dataKey="revenue" stroke="hsl(1, 76%, 55%)" fill="url(#revenueGrad)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Recent Orders */}
        <Card>
          <CardHeader><CardTitle className="text-base font-heading">Recent Orders</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-3">
              {recentOrders.map((order) => (
                <div key={order.id} className="flex items-center gap-3 p-3 rounded-lg bg-muted/50">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">{order.id}</span>
                      <span className="text-xs text-muted-foreground">• {order.customer}</span>
                    </div>
                    <p className="text-xs text-muted-foreground truncate">{order.items}</p>
                  </div>
                  <span className="text-sm font-bold shrink-0">₹{order.total}</span>
                  <Badge className={statusColors[order.status]}>{order.status}</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
};

export default PartnerDashboard;
