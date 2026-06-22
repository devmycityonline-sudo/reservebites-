import { useState } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Plus, Search, Edit2, Trash2 } from "lucide-react";
import { menuItems } from "@/data/mockData";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const PartnerMenu = () => {
  const [search, setSearch] = useState("");
  const [items, setItems] = useState(menuItems.map((i) => ({ ...i, available: true })));
  const categories = ["All", ...new Set(items.map((i) => i.category))];
  const [activeCategory, setActiveCategory] = useState("All");

  const filtered = items.filter((i) => {
    if (activeCategory !== "All" && i.category !== activeCategory) return false;
    if (search && !i.name.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const toggleAvailability = (id: string) => {
    setItems((prev) => prev.map((i) => i.id === id ? { ...i, available: !i.available } : i));
    toast.success("Availability updated");
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-heading font-bold">Menu Management</h1>
          <Button className="gradient-primary text-primary-foreground gap-2"><Plus className="h-4 w-4" /> Add Item</Button>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search menu items..." className="pl-10" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className="flex gap-2 overflow-x-auto">
            {categories.map((c) => (
              <button key={c} onClick={() => setActiveCategory(c)}
                className={cn("px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors",
                  activeCategory === c ? "gradient-primary text-primary-foreground" : "bg-card border text-muted-foreground"
                )}>{c}</button>
            ))}
          </div>
        </div>

        <Card>
          <CardContent className="p-0">
            <div className="divide-y">
              {filtered.map((item) => (
                <div key={item.id} className="flex items-center gap-4 p-4">
                  <span className={cn("h-4 w-4 rounded-sm border-2 flex items-center justify-center text-[8px] shrink-0",
                    item.isVeg ? "border-green-600 text-green-600" : "border-red-600 text-red-600")}>●</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">{item.name}</span>
                      {item.isBestseller && <Badge variant="secondary" className="text-[10px]">★ Bestseller</Badge>}
                    </div>
                    <p className="text-xs text-muted-foreground">{item.category} • ₹{item.price}</p>
                  </div>
                  <Switch checked={item.available} onCheckedChange={() => toggleAvailability(item.id)} />
                  <Button variant="ghost" size="icon"><Edit2 className="h-4 w-4" /></Button>
                  <Button variant="ghost" size="icon" className="text-destructive"><Trash2 className="h-4 w-4" /></Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
};

export default PartnerMenu;
