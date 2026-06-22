import { useState } from "react";
import AdminLayout from "@/components/layout/AdminLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Plus, Edit2, Trash2 } from "lucide-react";
import { toast } from "sonner";

const categoriesData = [
  { id: 1, name: "North Indian", restaurants: 45, active: true },
  { id: 2, name: "South Indian", restaurants: 32, active: true },
  { id: 3, name: "Chinese", restaurants: 28, active: true },
  { id: 4, name: "Italian", restaurants: 18, active: true },
  { id: 5, name: "Japanese", restaurants: 12, active: true },
  { id: 6, name: "Mexican", restaurants: 8, active: false },
  { id: 7, name: "Thai", restaurants: 15, active: true },
  { id: 8, name: "American", restaurants: 22, active: true },
  { id: 9, name: "Street Food", restaurants: 38, active: true },
  { id: 10, name: "Desserts", restaurants: 25, active: true },
];

const AdminCategories = () => {
  const [categories, setCategories] = useState(categoriesData);
  const [newCat, setNewCat] = useState("");

  const addCategory = () => {
    if (!newCat.trim()) return;
    setCategories((prev) => [...prev, { id: prev.length + 1, name: newCat, restaurants: 0, active: true }]);
    setNewCat("");
    toast.success("Category added");
  };

  const toggleActive = (id: number) => {
    setCategories((prev) => prev.map((c) => c.id === id ? { ...c, active: !c.active } : c));
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-heading font-bold">Categories & Cuisines</h1>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-3">
              <Input placeholder="New category name..." value={newCat} onChange={(e) => setNewCat(e.target.value)} className="max-w-xs" />
              <Button className="gradient-primary text-primary-foreground gap-1" onClick={addCategory}><Plus className="h-4 w-4" /> Add</Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {categories.map((cat) => (
                <div key={cat.id} className="flex items-center gap-3 p-3 rounded-lg border bg-card">
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">{cat.name}</span>
                      <Badge variant={cat.active ? "default" : "secondary"} className={cat.active ? "bg-green-600/10 text-green-600 border-0 text-[10px]" : "text-[10px]"}>
                        {cat.active ? "Active" : "Inactive"}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">{cat.restaurants} restaurants</p>
                  </div>
                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => toggleActive(cat.id)}><Edit2 className="h-3 w-3" /></Button>
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive"><Trash2 className="h-3 w-3" /></Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
};

export default AdminCategories;
