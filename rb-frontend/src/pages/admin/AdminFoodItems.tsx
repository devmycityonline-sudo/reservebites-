import { useEffect, useRef, useState } from "react";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import { Button } from "@/components/ui/button";
import { confirmAction } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  catalogRestaurantApi,
  categoryApi,
  foodItemApi,
  type CatalogRestaurant,
  type FoodCategory,
  type FoodItem,
} from "@/services/catalogService";
import api from "@/lib/axios";

const TAX_OVERRIDE_NONE = "__category_default__";

type TaxCategoryOption = {
  id: number;
  name: string;
  is_active: boolean;
};

const PLACEHOLDER_IMG =
  "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=400&q=80&auto=format&fit=crop";

export default function AdminFoodItems() {
  const [foodItems, setFoodItems] = useState<FoodItem[]>([]);
  const [restaurants, setRestaurants] = useState<CatalogRestaurant[]>([]);
  const [categories, setCategories] = useState<FoodCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<FoodItem | null>(null);
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [restaurantId, setRestaurantId] = useState("");
  const [category, setCategory] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [taxCategories, setTaxCategories] = useState<TaxCategoryOption[]>([]);
  const [taxOverrideId, setTaxOverrideId] = useState<string>(TAX_OVERRIDE_NONE);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadTaxCategories = async () => {
    try {
      const res = await api.get("/api/admin/tax-categories/", {
        params: { assignable: "menu" },
      });
      const rows = (res.data?.data ?? []) as TaxCategoryOption[];
      setTaxCategories(rows.filter((row) => row.is_active));
    } catch {
      /* optional */
    }
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [itemsRes, restaurantsRes, categoriesRes] = await Promise.all([
        foodItemApi.listAll(),
        catalogRestaurantApi.listAll(),
        categoryApi.list(),
      ]);
      setFoodItems(itemsRes.data);
      setRestaurants(restaurantsRes.data);
      setCategories(categoriesRes.data);
    } catch {
      toast.error("Failed to load food items");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    void loadTaxCategories();
  }, []);

  const resetForm = () => {
    setEditing(null);
    setName("");
    setPrice("");
    setRestaurantId("");
    setCategory("");
    setImageFile(null);
    setPreview(null);
    setTaxOverrideId(TAX_OVERRIDE_NONE);
    if (fileRef.current) fileRef.current.value = "";
  };

  const openCreate = () => {
    resetForm();
    setDialogOpen(true);
  };

  const openEdit = (item: FoodItem) => {
    setEditing(item);
    setName(item.name);
    setPrice(String(item.price));
    setRestaurantId(String(item.restaurantId));
    setCategory(item.category);
    setImageFile(null);
    setPreview(item.image);
    setTaxOverrideId(
      item.tax_category_id ? String(item.tax_category_id) : TAX_OVERRIDE_NONE,
    );
    setDialogOpen(true);
  };

  const onFileChange = (file: File | null) => {
    setImageFile(file);
    if (file) setPreview(URL.createObjectURL(file));
  };

  const handleSave = async () => {
    if (!name.trim() || !price.trim() || !restaurantId || !category) {
      toast.error("Name, price, restaurant, and category are required");
      return;
    }
    setSaving(true);
    try {
      const formData = new FormData();
      formData.append("name", name.trim());
      formData.append("price", price.trim());
      formData.append("restaurantId", restaurantId);
      formData.append("category", category);
      if (taxOverrideId === TAX_OVERRIDE_NONE) {
        formData.append("tax_category", "");
      } else {
        formData.append("tax_category", taxOverrideId);
      }
      if (imageFile) formData.append("image", imageFile);

      if (editing) {
        await foodItemApi.update(editing.id, formData);
        toast.success("Food item updated");
      } else {
        await foodItemApi.create(formData);
        toast.success("Food item created");
      }
      setDialogOpen(false);
      resetForm();
      await loadData();
    } catch {
      toast.error("Failed to save food item");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: FoodItem) => {
    const ok = await confirmAction({
      title: `Delete "${item.name}"?`,
      description: 'This food item will be permanently removed.',
      confirmLabel: 'Delete',
    });
    if (!ok) return;
    try {
      await foodItemApi.delete(item.id);
      toast.success("Food item deleted");
      await loadData();
    } catch {
      toast.error("Failed to delete food item");
    }
  };

  return (
    <AdminPanelLayout pageTitle="Food Items">
      <div className="flex items-center justify-between mb-6">
        <p className="text-sm text-muted-foreground">
          Manage dishes shown on category pages.
        </p>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4 mr-2" />
          Add Food Item
        </Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      ) : foodItems.length === 0 ? (
        <div className="rounded-xl border bg-card p-10 text-center text-muted-foreground">
          No food items yet. Add your first dish.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/50 text-left">
                <th className="p-3 font-medium">Image</th>
                <th className="p-3 font-medium">Name</th>
                <th className="p-3 font-medium">Price</th>
                <th className="p-3 font-medium">Restaurant</th>
                <th className="p-3 font-medium">Category</th>
                <th className="p-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {foodItems.map((item) => (
                <tr key={item.id} className="border-b last:border-0">
                  <td className="p-3">
                    <img
                      src={item.image ? resolveMediaUrl(item.image) : PLACEHOLDER_IMG}
                      alt={item.name}
                      className="h-12 w-12 rounded-lg object-cover"
                    />
                  </td>
                  <td className="p-3 font-medium">{item.name}</td>
                  <td className="p-3">₹{Number(item.price).toFixed(0)}</td>
                  <td className="p-3">{item.restaurantName}</td>
                  <td className="p-3">{item.category}</td>
                  <td className="p-3">
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" size="icon" onClick={() => openEdit(item)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button variant="outline" size="icon" onClick={() => handleDelete(item)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Food Item" : "Add Food Item"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="food-name">Name</Label>
              <Input
                id="food-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Margherita Pizza"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="food-price">Price</Label>
              <Input
                id="food-price"
                type="number"
                min="0"
                step="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="299"
              />
            </div>
            <div className="space-y-2">
              <Label>Restaurant</Label>
              <Select value={restaurantId} onValueChange={setRestaurantId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select restaurant" />
                </SelectTrigger>
                <SelectContent>
                  {restaurants.map((r) => (
                    <SelectItem key={r.id} value={String(r.id)}>
                      {r.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Category</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger>
                  <SelectValue placeholder="Select category" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.name}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Tax Override (optional)</Label>
              <Select value={taxOverrideId} onValueChange={setTaxOverrideId}>
                <SelectTrigger>
                  <SelectValue placeholder="Use category default" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={TAX_OVERRIDE_NONE}>Use category default</SelectItem>
                  {taxCategories.map((tax) => (
                    <SelectItem key={tax.id} value={String(tax.id)}>
                      {tax.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Leave blank to inherit tax from the food category or platform default.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="food-image">Image</Label>
              {preview ? (
                <img src={preview} alt="Preview" className="h-24 w-24 rounded-lg object-cover mb-2" />
              ) : null}
              <Input
                id="food-image"
                ref={fileRef}
                type="file"
                accept="image/*"
                onChange={(e) => onFileChange(e.target.files?.[0] ?? null)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminPanelLayout>
  );
}
