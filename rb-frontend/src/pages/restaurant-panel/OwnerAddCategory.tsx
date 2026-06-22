import { useState } from "react";
import { CircleDot, Coffee, Soup, UtensilsCrossed } from "lucide-react";
import { toast } from "sonner";

import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const icons = [
  { key: "utensils", icon: UtensilsCrossed, label: "Utensils" },
  { key: "soup", icon: Soup, label: "Soup" },
  { key: "coffee", icon: Coffee, label: "Coffee" },
  { key: "dot", icon: CircleDot, label: "Generic" },
];

const OwnerAddCategory = () => {
  const [name, setName] = useState("");
  const [order, setOrder] = useState("1");
  const [icon, setIcon] = useState("utensils");
  const [errors, setErrors] = useState<{ name?: string; order?: string }>({});

  const validate = () => {
    const next: { name?: string; order?: string } = {};
    if (!name.trim()) next.name = "Category name is required";
    if (!order || Number(order) < 1) next.order = "Display order must be 1 or above";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  return (
    <OwnerPanelLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Add Category</h1>

        <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
          <div className="space-y-4 rounded-2xl bg-white p-4 shadow-sm">
            <div>
              <Input
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  setErrors((prev) => ({ ...prev, name: undefined }));
                }}
                placeholder="Category name"
                className={cn(errors.name ? "border-red-500 field-shake" : "")}
              />
              {errors.name ? <p className="mt-1 text-xs text-red-500">{errors.name}</p> : null}
            </div>

            <div>
              <Input
                value={order}
                onChange={(event) => {
                  setOrder(event.target.value.replace(/[^\d]/g, ""));
                  setErrors((prev) => ({ ...prev, order: undefined }));
                }}
                placeholder="Display order"
                className={cn(errors.order ? "border-red-500 field-shake" : "")}
              />
              {errors.order ? <p className="mt-1 text-xs text-red-500">{errors.order}</p> : null}
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {icons.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setIcon(item.key)}
                  className={cn(
                    "rounded-xl border p-3 text-center text-xs font-medium transition-all duration-200",
                    icon === item.key ? "border-orange-400 bg-orange-50 text-orange-700" : "border-gray-200 bg-white text-gray-600",
                  )}
                >
                  <item.icon className="mx-auto mb-1 h-4 w-4" />
                  {item.label}
                </button>
              ))}
            </div>

            <Button
              className="rounded-xl bg-orange-500 text-white hover:bg-orange-600"
              onClick={() => {
                if (!validate()) {
                  toast.error("Fix highlighted fields");
                  return;
                }
                toast.success("Category created");
              }}
            >
              Save Category
            </Button>
          </div>

          <aside className="rounded-2xl bg-white p-4 shadow-sm">
            <p className="mb-2 text-sm font-semibold text-gray-600">Preview</p>
            <div className="rounded-xl border bg-gray-50 p-3">
              <p className="text-xs text-gray-500">Order #{order || "-"}</p>
              <p className="mt-1 text-base font-bold text-gray-900">{name || "Category Name"}</p>
              <p className="mt-1 text-xs text-gray-600">Icon: {icons.find((entry) => entry.key === icon)?.label}</p>
            </div>
          </aside>
        </div>
      </div>
    </OwnerPanelLayout>
  );
};

export default OwnerAddCategory;
