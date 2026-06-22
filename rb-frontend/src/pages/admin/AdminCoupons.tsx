import { useState } from "react";
import AdminLayout from "@/components/layout/AdminLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Plus, Edit2, Trash2 } from "lucide-react";
import { toast } from "sonner";

const couponsData = [
  { id: 1, code: "SAVE15", discount: "15% off (max ₹150)", usage: 1240, maxUses: 5000, status: "active", expires: "Apr 30, 2026" },
  { id: 2, code: "FIRST50", discount: "50% off (max ₹100)", usage: 890, maxUses: 2000, status: "active", expires: "May 15, 2026" },
  { id: 3, code: "FREEDEL", discount: "Free delivery", usage: 3200, maxUses: 5000, status: "active", expires: "Dec 31, 2026" },
  { id: 4, code: "BOGO", discount: "Buy 1 Get 1 Free", usage: 500, maxUses: 500, status: "expired", expires: "Apr 01, 2026" },
  { id: 5, code: "FLAT200", discount: "₹200 off on ₹500+", usage: 145, maxUses: 1000, status: "active", expires: "Jun 30, 2026" },
];

const AdminCoupons = () => {
  const [coupons, setCoupons] = useState(couponsData);

  const deleteCoupon = (id: number) => {
    setCoupons((prev) => prev.filter((c) => c.id !== id));
    toast.success("Coupon deleted");
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-heading font-bold">Promo & Coupons</h1>
          <Button className="gradient-primary text-primary-foreground gap-2"><Plus className="h-4 w-4" /> Create Coupon</Button>
        </div>

        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b bg-muted/50">
                <th className="text-left p-3 font-medium">Code</th>
                <th className="text-left p-3 font-medium">Discount</th>
                <th className="text-left p-3 font-medium">Usage</th>
                <th className="text-left p-3 font-medium">Expires</th>
                <th className="text-left p-3 font-medium">Status</th>
                <th className="text-left p-3 font-medium">Actions</th>
              </tr></thead>
              <tbody>
                {coupons.map((c) => (
                  <tr key={c.id} className="border-b hover:bg-muted/30">
                    <td className="p-3"><code className="bg-muted px-2 py-0.5 rounded text-xs font-bold">{c.code}</code></td>
                    <td className="p-3">{c.discount}</td>
                    <td className="p-3">{c.usage}/{c.maxUses}</td>
                    <td className="p-3 text-muted-foreground">{c.expires}</td>
                    <td className="p-3">
                      <Badge className={c.status === "active" ? "bg-green-600/10 text-green-600 border-0" : "bg-muted text-muted-foreground border-0"}>{c.status}</Badge>
                    </td>
                    <td className="p-3">
                      <div className="flex gap-1">
                        <Button variant="ghost" size="icon" className="h-8 w-8"><Edit2 className="h-4 w-4" /></Button>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => deleteCoupon(c.id)}><Trash2 className="h-4 w-4" /></Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
};

export default AdminCoupons;
