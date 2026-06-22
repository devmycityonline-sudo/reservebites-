import { useMemo, useState } from "react";
import { PenLine, Plus, Trash2, Upload } from "lucide-react";
import { motion } from "framer-motion";

import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import { ownerMenuCategories } from "@/data/panelMockData";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const OwnerMenuManagement = () => {
  const [categories, setCategories] = useState(ownerMenuCategories);
  const [activeCategoryId, setActiveCategoryId] = useState(ownerMenuCategories[0].id);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  const activeCategory = useMemo(
    () => categories.find((category) => category.id === activeCategoryId) ?? categories[0],
    [categories, activeCategoryId],
  );

  const moveItem = (fromIndex: number, toIndex: number) => {
    setCategories((prev) =>
      prev.map((category) => {
        if (category.id !== activeCategoryId) return category;
        const list = [...category.items];
        const [moved] = list.splice(fromIndex, 1);
        list.splice(toIndex, 0, moved);
        return { ...category, items: list };
      }),
    );
  };

  const toggleCategory = (id: string, enabled: boolean) => {
    setCategories((prev) => prev.map((category) => (category.id === id ? { ...category, enabled } : category)));
  };

  const toggleStock = (itemId: string) => {
    setCategories((prev) =>
      prev.map((category) =>
        category.id === activeCategoryId
          ? {
              ...category,
              items: category.items.map((item) => (item.id === itemId ? { ...item, inStock: !item.inStock } : item)),
            }
          : category,
      ),
    );
  };

  return (
    <OwnerPanelLayout>
      <motion.div className="space-y-6" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold text-slate-800">Menu Management</h1>
          <div className="flex gap-2">
            <Button variant="outline" className="rounded-xl transition-all duration-300 hover:scale-[1.02] hover:bg-orange-50" onClick={() => toggleCategory(activeCategory.id, true)}>Bulk Enable Category</Button>
            <Button variant="outline" className="rounded-xl transition-all duration-300 hover:scale-[1.02] hover:bg-orange-50" onClick={() => toggleCategory(activeCategory.id, false)}>Bulk Disable Category</Button>
            <Button className="rounded-xl bg-orange-500 text-white transition-all duration-300 hover:scale-[1.02] hover:bg-orange-600 active:scale-[0.98]" onClick={() => setIsAddModalOpen(true)}>
              <Plus className="mr-1 h-4 w-4" /> Add Item
            </Button>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
          <div className="rounded-2xl bg-white p-3 shadow-sm">
            <p className="mb-2 text-sm font-bold text-slate-800">Categories</p>
            <div className="space-y-1">
              {categories.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => setActiveCategoryId(category.id)}
                  className={"flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm transition-all duration-300 " + (activeCategoryId === category.id ? "bg-orange-50 text-orange-600 shadow-sm" : "text-slate-600 hover:bg-slate-100")}
                >
                  <span>{category.name}</span>
                  <span className={"text-xs " + (category.enabled ? "text-emerald-600" : "text-red-500")}>{category.enabled ? "On" : "Off"}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {activeCategory.items.map((item, index) => (
              <motion.div key={item.id} whileHover={{ y: -4 }} className="rounded-2xl bg-white p-3 shadow-sm transition-shadow duration-300 hover:shadow-lg hover:shadow-orange-100/60">
                <img src={item.image} alt={item.name} className="h-36 w-full rounded-xl object-cover" />
                <div className="mt-3 flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-800">{item.name}</p>
                    <p className="text-xs text-slate-500">Rs {item.price}</p>
                  </div>
                  <span className={"mt-1 inline-flex h-3 w-3 rounded-full " + (item.veg ? "bg-emerald-600" : "bg-red-600")} />
                </div>
                <p className="mt-1 text-xs text-slate-500">{item.description}</p>

                <div className="mt-2 flex items-center justify-between text-xs">
                  <label className="inline-flex items-center gap-2 font-medium text-slate-700">
                    <input type="checkbox" checked={item.inStock} onChange={() => toggleStock(item.id)} /> In stock
                  </label>
                  <span className="text-slate-500">{item.variants.length} variants</span>
                </div>

                <div className="mt-3 flex flex-wrap gap-1">
                  <Button size="sm" variant="outline" className="h-8 rounded-lg transition-all duration-300 hover:bg-orange-50"><PenLine className="mr-1 h-3.5 w-3.5" /> Edit</Button>
                  <Button size="sm" variant="outline" className="h-8 rounded-lg transition-all duration-300 hover:bg-orange-50"><Trash2 className="mr-1 h-3.5 w-3.5" /> Delete</Button>
                  {index > 0 ? (
                    <Button size="sm" variant="outline" className="h-8 rounded-lg transition-all duration-300 hover:bg-orange-50" onClick={() => moveItem(index, index - 1)}>Move Up</Button>
                  ) : null}
                  {index < activeCategory.items.length - 1 ? (
                    <Button size="sm" variant="outline" className="h-8 rounded-lg transition-all duration-300 hover:bg-orange-50" onClick={() => moveItem(index, index + 1)}>Move Down</Button>
                  ) : null}
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </motion.div>

      <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
        <DialogContent className="max-w-2xl rounded-2xl border-slate-200">
          <DialogHeader>
            <DialogTitle>Add Menu Item</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2 rounded-xl border border-dashed border-orange-200 bg-orange-50/60 p-4 text-center text-sm text-orange-700">
              <Upload className="mx-auto mb-2 h-5 w-5" /> Upload image
            </div>
            <Input placeholder="Item name" />
            <Input placeholder="Price" type="number" />
            <Input placeholder="Category" />
            <Input placeholder="Veg / Non-Veg" />
            <Textarea className="sm:col-span-2" placeholder="Description" />
            <Input placeholder="Variant 1 (size)" />
            <Input placeholder="Variant 1 (price)" />
            <Input placeholder="Variant 2 (size)" />
            <Input placeholder="Variant 2 (price)" />
            <label className="sm:col-span-2 inline-flex items-center gap-2 text-sm font-medium text-slate-700">
              <input type="checkbox" defaultChecked /> Availability enabled
            </label>
          </div>
          <div className="mt-2 flex justify-end gap-2">
            <Button variant="outline" className="rounded-xl" onClick={() => setIsAddModalOpen(false)}>Cancel</Button>
            <Button className="rounded-xl bg-orange-500 text-white hover:bg-orange-600" onClick={() => setIsAddModalOpen(false)}>Save Item</Button>
          </div>
        </DialogContent>
      </Dialog>
    </OwnerPanelLayout>
  );
};

export default OwnerMenuManagement;
