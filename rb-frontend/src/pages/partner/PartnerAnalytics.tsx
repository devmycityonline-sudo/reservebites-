import DashboardLayout from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line } from "recharts";

const weeklyRevenue = [
  { day: "Mon", revenue: 4200 }, { day: "Tue", revenue: 5800 }, { day: "Wed", revenue: 3900 },
  { day: "Thu", revenue: 6100 }, { day: "Fri", revenue: 7500 }, { day: "Sat", revenue: 9200 }, { day: "Sun", revenue: 8100 },
];

const popularItems = [
  { name: "Butter Chicken", value: 120 }, { name: "Biryani", value: 95 },
  { name: "Paneer Tikka", value: 80 }, { name: "Naan", value: 150 }, { name: "Lassi", value: 60 },
];

const peakHours = [
  { hour: "10AM", orders: 5 }, { hour: "11AM", orders: 12 }, { hour: "12PM", orders: 28 },
  { hour: "1PM", orders: 35 }, { hour: "2PM", orders: 20 }, { hour: "3PM", orders: 8 },
  { hour: "6PM", orders: 15 }, { hour: "7PM", orders: 32 }, { hour: "8PM", orders: 40 },
  { hour: "9PM", orders: 38 }, { hour: "10PM", orders: 18 },
];

const COLORS = ["hsl(1, 76%, 55%)", "hsl(24, 100%, 50%)", "hsl(45, 100%, 50%)", "hsl(120, 40%, 50%)", "hsl(200, 60%, 50%)"];

const PartnerAnalytics = () => {
  return (
    <DashboardLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-heading font-bold">Analytics</h1>

        <div className="grid lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader><CardTitle className="text-base font-heading">Weekly Revenue</CardTitle></CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={weeklyRevenue}>
                  <XAxis dataKey="day" axisLine={false} tickLine={false} />
                  <YAxis axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Bar dataKey="revenue" fill="hsl(1, 76%, 55%)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base font-heading">Popular Items</CardTitle></CardHeader>
            <CardContent className="flex items-center justify-center">
              <ResponsiveContainer width="100%" height={250}>
                <PieChart>
                  <Pie data={popularItems} cx="50%" cy="50%" outerRadius={90} dataKey="value" label={({ name }) => name}>
                    {popularItems.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader><CardTitle className="text-base font-heading">Peak Hours</CardTitle></CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={250}>
                <LineChart data={peakHours}>
                  <XAxis dataKey="hour" axisLine={false} tickLine={false} />
                  <YAxis axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Line type="monotone" dataKey="orders" stroke="hsl(24, 100%, 50%)" strokeWidth={2} dot={{ fill: "hsl(24, 100%, 50%)" }} />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default PartnerAnalytics;
