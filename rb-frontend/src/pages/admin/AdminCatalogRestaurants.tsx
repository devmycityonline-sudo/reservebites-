import { useEffect, useRef, useState } from "react";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import { Button } from "@/components/ui/button";
import { confirmAction } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  catalogRestaurantApi,
  categoryApi,
  type CatalogRestaurant,
  type FoodCategory,
} from "@/services/catalogService";

const PLACEHOLDER_IMG =
  "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=400&q=80&auto=format&fit=crop";

export default function AdminCatalogRestaurants() {
  const [restaurants, setRestaurants] = useState<CatalogRestaurant[]>([]);
  const [categories, setCategories] = useState<FoodCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<CatalogRestaurant | null>(null);
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [rating, setRating] = useState("4.0");
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [restaurantsRes, categoriesRes] = await Promise.all([
        catalogRestaurantApi.listAll(),
        categoryApi.list(),
      ]);
      setRestaurants(restaurantsRes.data);
      setCategories(categoriesRes.data);
    } catch {
      toast.error("Failed to load restaurants");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const resetForm = () => {
    setEditing(null);
    setName("");
    setLocation("");
    setRating("4.0");
    setSelectedCategories([]);
    setImageFile(null);
    setPreview(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  const openCreate = () => {
    resetForm();
    setDialogOpen(true);
  };

  const openEdit = (restaurant: CatalogRestaurant) => {
    setEditing(restaurant);
    setName(restaurant.name);
    setLocation(restaurant.location);
    setRating(String(restaurant.rating));
    setSelectedCategories(restaurant.categories ?? []);
    setImageFile(null);
    setPreview(restaurant.image);
    setDialogOpen(true);
  };

  const toggleCategory = (categoryName: string, checked: boolean) => {
    setSelectedCategories((prev) =>
      checked ? [...prev, categoryName] : prev.filter((c) => c !== categoryName),
    );
  };

  const onFileChange = (file: File | null) => {
    setImageFile(file);
    if (file) setPreview(URL.createObjectURL(file));
  };

  const handleSave = async () => {
    if (!name.trim() || !location.trim()) {
      toast.error("Name and location are required");
      return;
    }
    setSaving(true);
    try {
      const formData = new FormData();
      formData.append("name", name.trim());
      formData.append("location", location.trim());
      formData.append("rating", rating);
      formData.append("categories", JSON.stringify(selectedCategories));
      if (imageFile) formData.append("image", imageFile);

      if (editing) {
        await catalogRestaurantApi.update(editing.id, formData);
        toast.success("Restaurant updated");
      } else {
        await catalogRestaurantApi.create(formData);
        toast.success("Restaurant created");
      }
      setDialogOpen(false);
      resetForm();
      await loadData();
    } catch {
      toast.error(editing ? "Failed to update restaurant" : "Failed to create restaurant");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (restaurant: CatalogRestaurant) => {
    const ok = await confirmAction({
      title: `Delete "${restaurant.name}"?`,
      description: 'This restaurant will be permanently removed from the catalog.',
      confirmLabel: 'Delete',
    });
    if (!ok) return;
    try {
      await catalogRestaurantApi.delete(restaurant.id);
      toast.success("Restaurant deleted");
      await loadData();
    } catch {
      toast.error("Failed to delete restaurant");
    }
  };

  return (
    <AdminPanelLayout pageTitle="Homepage Restaurants">
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Restaurant Management</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Manage restaurants shown in the homepage Nearby Restaurants section.
            </p>
          </div>
          <Button onClick={openCreate} className="bg-[#E8471A] hover:bg-[#d03d16] text-white">
            <Plus className="h-4 w-4 mr-2" />
            Add Restaurant
          </Button>
        </div>

        <div className="rounded-2xl border bg-white shadow-sm overflow-hidden">
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : restaurants.length === 0 ? (
            <p className="py-16 text-center text-muted-foreground">No restaurants yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold text-gray-600">Image</th>
                  <th className="px-4 py-3 text-left font-semibold text-gray-600">Name</th>
                  <th className="px-4 py-3 text-left font-semibold text-gray-600">Location</th>
                  <th className="px-4 py-3 text-left font-semibold text-gray-600">Rating</th>
                  <th className="px-4 py-3 text-left font-semibold text-gray-600">Categories</th>
                  <th className="px-4 py-3 text-right font-semibold text-gray-600">Actions</th>
                </tr>
              </thead>
              <tbody>
                {restaurants.map((restaurant) => (
                  <tr key={restaurant.id} className="border-b last:border-0">
                    <td className="px-4 py-3">
                      <img
                        src={restaurant.image ? resolveMediaUrl(restaurant.image) : PLACEHOLDER_IMG}
                        alt={restaurant.name}
                        className="h-12 w-16 rounded-lg object-cover border"
                      />
                    </td>
                    <td className="px-4 py-3 font-medium">{restaurant.name}</td>
                    <td className="px-4 py-3 text-muted-foreground">{restaurant.location}</td>
                    <td className="px-4 py-3">{restaurant.rating}</td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {restaurant.categories?.length ? restaurant.categories.join(", ") : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <Button variant="outline" size="sm" onClick={() => openEdit(restaurant)}>
                          <Pencil className="h-3.5 w-3.5 mr-1" />
                          Edit
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-red-600"
                          onClick={() => void handleDelete(restaurant)}
                        >
                          <Trash2 className="h-3.5 w-3.5 mr-1" />
                          Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <Dialog open={dialogOpen} onOpenChange={(open) => { setDialogOpen(open); if (!open) resetForm(); }}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Restaurant" : "Add Restaurant"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <Label>Restaurant Name</Label>
              <Input className="mt-1" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <Label>Location</Label>
              <Input className="mt-1" value={location} onChange={(e) => setLocation(e.target.value)} />
            </div>
            <div>
              <Label>Rating</Label>
              <Input
                className="mt-1"
                type="number"
                min={0}
                max={5}
                step={0.1}
                value={rating}
                onChange={(e) => setRating(e.target.value)}
              />
            </div>
            <div>
              <Label>Image</Label>
              <div className="mt-2 flex items-center gap-4">
                <img src={preview || PLACEHOLDER_IMG} alt="" className="h-16 w-24 rounded-lg object-cover border" />
                <Input ref={fileRef} type="file" accept="image/*" onChange={(e) => onFileChange(e.target.files?.[0] ?? null)} />
              </div>
            </div>
            <div>
              <Label>Categories</Label>
              {categories.length === 0 ? (
                <p className="text-xs text-muted-foreground mt-2">Add categories first from Category Management.</p>
              ) : (
                <div className="mt-2 max-h-40 overflow-y-auto rounded-xl border p-3 space-y-2">
                  {categories.map((category) => (
                    <label key={category.id} className="flex items-center gap-2 text-sm cursor-pointer">
                      <Checkbox
                        checked={selectedCategories.includes(category.name)}
                        onCheckedChange={(v) => toggleCategory(category.name, Boolean(v))}
                      />
                      {category.name}
                    </label>
                  ))}
                </div>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button
              onClick={() => void handleSave()}
              disabled={saving}
              className="bg-[#E8471A] hover:bg-[#d03d16] text-white"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminPanelLayout>
  );
}
