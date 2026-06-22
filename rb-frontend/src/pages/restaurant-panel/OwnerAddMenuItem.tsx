import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import UploadDropzone from "@/components/panel/UploadDropzone";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

type VariantRow = { id: number; size: string; price: string };
type Errors = { name?: string; description?: string; price?: string; category?: string };

const OwnerAddMenuItem = () => {
  const [image, setImage] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [category, setCategory] = useState("");
  const [isVeg, setIsVeg] = useState(true);
  const [isAvailable, setIsAvailable] = useState(true);
  const [variants, setVariants] = useState<VariantRow[]>([{ id: 1, size: "Regular", price: "" }]);
  const [errors, setErrors] = useState<Errors>({});

  const previewPrice = useMemo(() => Number(price || 0), [price]);

  const validate = () => {
    const next: Errors = {};
    if (!name.trim()) next.name = "Item name is required";
    if (!description.trim()) next.description = "Description is required";
    if (!price || Number(price) <= 0) next.price = "Enter a valid price";
    if (!category) next.category = "Select a category";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const save = () => {
    if (!validate()) {
      toast.error("Fix highlighted fields before saving");
      return;
    }
    toast.success("Menu item saved");
  };

  return (
    <OwnerPanelLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Add Menu Item</h1>

        <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
          <div className="space-y-4 rounded-2xl bg-white p-4 shadow-sm">
            <UploadDropzone label="Item Image" value={image} onChange={setImage} />

            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <Input
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                    setErrors((prev) => ({ ...prev, name: undefined }));
                  }}
                  placeholder="Item name"
                  className={cn(errors.name ? "border-red-500 field-shake" : "")}
                />
                {errors.name ? <p className="mt-1 text-xs text-red-500">{errors.name}</p> : null}
              </div>

              <div>
                <Input
                  value={price}
                  onChange={(event) => {
                    setPrice(event.target.value.replace(/[^\d.]/g, ""));
                    setErrors((prev) => ({ ...prev, price: undefined }));
                  }}
                  placeholder="Base price"
                  className={cn(errors.price ? "border-red-500 field-shake" : "")}
                />
                {errors.price ? <p className="mt-1 text-xs text-red-500">{errors.price}</p> : null}
              </div>

              <div className="md:col-span-2">
                <Textarea
                  value={description}
                  onChange={(event) => {
                    setDescription(event.target.value);
                    setErrors((prev) => ({ ...prev, description: undefined }));
                  }}
                  placeholder="Description"
                  className={cn(errors.description ? "border-red-500 field-shake" : "")}
                />
                {errors.description ? <p className="mt-1 text-xs text-red-500">{errors.description}</p> : null}
              </div>

              <div>
                <Select
                  value={category}
                  onValueChange={(value) => {
                    setCategory(value);
                    setErrors((prev) => ({ ...prev, category: undefined }));
                  }}
                >
                  <SelectTrigger className={cn(errors.category ? "border-red-500 field-shake" : "")}>
                    <SelectValue placeholder="Category" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Starters">Starters</SelectItem>
                    <SelectItem value="Mains">Mains</SelectItem>
                    <SelectItem value="Desserts">Desserts</SelectItem>
                    <SelectItem value="Drinks">Drinks</SelectItem>
                  </SelectContent>
                </Select>
                {errors.category ? <p className="mt-1 text-xs text-red-500">{errors.category}</p> : null}
              </div>

              <div className="flex items-center justify-between rounded-xl border px-3 py-2">
                <span className="text-sm font-medium">Veg Item</span>
                <Switch checked={isVeg} onCheckedChange={setIsVeg} />
              </div>

              <div className="flex items-center justify-between rounded-xl border px-3 py-2 md:col-span-2">
                <span className="text-sm font-medium">Availability</span>
                <Switch checked={isAvailable} onCheckedChange={setIsAvailable} />
              </div>
            </div>

            <div className="rounded-xl border p-3">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-semibold">Variants</p>
                <Button
                  variant="outline"
                  className="h-8 rounded-lg"
                  onClick={() => setVariants((prev) => [...prev, { id: Date.now(), size: "", price: "" }])}
                >
                  <Plus className="mr-1 h-3.5 w-3.5" /> Add Row
                </Button>
              </div>
              <div className="space-y-2">
                {variants.map((variant) => (
                  <div key={variant.id} className="grid gap-2 sm:grid-cols-[1fr_140px_44px]">
                    <Input
                      value={variant.size}
                      onChange={(event) =>
                        setVariants((prev) => prev.map((row) => (row.id === variant.id ? { ...row, size: event.target.value } : row)))
                      }
                      placeholder="Size"
                    />
                    <Input
                      value={variant.price}
                      onChange={(event) =>
                        setVariants((prev) =>
                          prev.map((row) => (row.id === variant.id ? { ...row, price: event.target.value.replace(/[^\d.]/g, "") } : row)),
                        )
                      }
                      placeholder="Price"
                    />
                    <Button
                      variant="outline"
                      className="h-10 rounded-lg"
                      onClick={() => {
                        setVariants((prev) => prev.filter((row) => row.id !== variant.id));
                        toast.success("Variant removed");
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>

            <Button className="rounded-xl bg-orange-500 text-white hover:bg-orange-600" onClick={save}>
              Save Menu Item
            </Button>
          </div>

          <aside className="rounded-2xl bg-white p-4 shadow-sm">
            <p className="mb-3 text-sm font-semibold text-gray-600">Live Preview</p>
            <div className="rounded-2xl border bg-gray-50 p-3">
              <div className="h-36 w-full overflow-hidden rounded-xl bg-gray-200">
                {image ? <img src={URL.createObjectURL(image)} alt="Preview" className="h-full w-full object-cover" /> : null}
              </div>
              <div className="mt-3 flex items-start justify-between">
                <div>
                  <p className="font-semibold text-gray-900">{name || "Item Name"}</p>
                  <p className="text-xs text-gray-500">{category || "Category"}</p>
                </div>
                <span className={cn("inline-flex h-3 w-3 rounded-full", isVeg ? "bg-emerald-500" : "bg-red-500")} />
              </div>
              <p className="mt-2 text-sm text-gray-600">{description || "Item description appears here."}</p>
              <p className="mt-2 text-base font-bold text-gray-900">Rs {previewPrice || 0}</p>
              <p className="mt-1 text-xs text-gray-500">{isAvailable ? "Available" : "Not available"}</p>
            </div>
          </aside>
        </div>
      </div>
    </OwnerPanelLayout>
  );
};

export default OwnerAddMenuItem;
