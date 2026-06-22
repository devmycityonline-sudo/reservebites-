import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { LockKeyhole, Search, Sparkles, ToggleLeft, ToggleRight } from "lucide-react";

import { AppPageTransition, defaultStaffPermissions, RestaurantPanelLayout } from "@/components/panel/AppPanelLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type MenuItem = {
  id: string;
  name: string;
  category: string;
  price: number;
  spice: "Mild" | "Medium" | "Hot";
  tags: string[];
  available: boolean;
};

const categories = ["All", "Starters", "Main Course", "Breads", "Beverages", "Desserts"];

const seedItems: MenuItem[] = [
  { id: "MI-11", name: "Paneer Tikka", category: "Starters", price: 240, spice: "Medium", tags: ["Popular", "Veg"], available: true },
  { id: "MI-12", name: "Veg Biryani", category: "Main Course", price: 260, spice: "Hot", tags: ["Chef Pick"], available: true },
  { id: "MI-13", name: "Butter Naan", category: "Breads", price: 55, spice: "Mild", tags: ["Fast Move"], available: true },
  { id: "MI-14", name: "Mango Lassi", category: "Beverages", price: 90, spice: "Mild", tags: ["Summer"], available: false },
  { id: "MI-15", name: "Gulab Jamun", category: "Desserts", price: 110, spice: "Mild", tags: ["Sweet"], available: true },
];

const spiceTone: Record<MenuItem["spice"], string> = {
  Mild: "bg-emerald-50 text-emerald-700 border-emerald-100",
  Medium: "bg-orange-50 text-orange-700 border-orange-100",
  Hot: "bg-red-50 text-red-700 border-red-100",
};

const RestaurantStaffMenuManagement = () => {
  const [menu, setMenu] = useState(seedItems);
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("All");
  const [activeChip, setActiveChip] = useState<"all" | "available" | "unavailable">("all");

  const filtered = useMemo(
    () =>
      menu.filter((item) => {
        const byCategory = activeCategory === "All" || item.category === activeCategory;
        const byQuery = item.name.toLowerCase().includes(query.toLowerCase());
        const byState = activeChip === "all" || (activeChip === "available" ? item.available : !item.available);
        return byCategory && byQuery && byState;
      }),
    [menu, query, activeCategory, activeChip],
  );

  const toggleAvailability = (id: string) => {
    setMenu((prev) => prev.map((item) => (item.id === id ? { ...item, available: !item.available } : item)));
  };

  return (
    <RestaurantPanelLayout role="restaurant_staff" permissions={defaultStaffPermissions} profileName="Staff" pageTitle="Menu Management">
      <AppPageTransition>
        <div className="space-y-6">
          <section className="rounded-3xl border border-orange-100/70 bg-white p-5 shadow-xl shadow-slate-200/45">
            <p className="inline-flex items-center gap-2 rounded-full border border-orange-100 bg-orange-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-orange-600">
              <Sparkles className="h-3.5 w-3.5" /> Menu Operations CMS
            </p>
            <h1 className="mt-3 text-2xl font-semibold text-slate-900">Menu Management</h1>
            <p className="mt-1 text-sm text-slate-500">Category rail, live search, filter chips, and quick availability operations in one workspace.</p>
          </section>

          <div className="grid gap-4 xl:grid-cols-[230px_1fr]">
            <aside className="rounded-3xl border border-slate-100 bg-white p-3 shadow-lg shadow-slate-200/45">
              <p className="px-2 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">Categories</p>
              <div className="mt-2 space-y-1.5">
                {categories.map((category) => (
                  <button
                    key={category}
                    type="button"
                    onClick={() => setActiveCategory(category)}
                    className={cn(
                      "w-full rounded-2xl px-3 py-2 text-left text-sm transition-all duration-[250ms]",
                      activeCategory === category ? "bg-orange-500 text-white shadow-md shadow-orange-100" : "text-slate-600 hover:bg-orange-50 hover:text-orange-700",
                    )}
                  >
                    {category}
                  </button>
                ))}
              </div>
            </aside>

            <div className="space-y-4">
              <div className="sticky top-4 z-10 rounded-3xl border border-slate-100 bg-white/95 p-3 shadow-lg shadow-slate-200/50 backdrop-blur">
                <div className="grid gap-3 lg:grid-cols-[1fr_auto_auto] lg:items-center">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search menu item" className="h-11 rounded-2xl border-slate-200 pl-10" />
                  </div>
                  <div className="flex gap-2">
                    {[
                      { key: "all", label: "All" },
                      { key: "available", label: "Available" },
                      { key: "unavailable", label: "Unavailable" },
                    ].map((chip) => (
                      <button
                        key={chip.key}
                        type="button"
                        onClick={() => setActiveChip(chip.key as "all" | "available" | "unavailable")}
                        className={cn(
                          "rounded-xl px-3 py-2 text-xs font-semibold transition-all duration-[250ms]",
                          activeChip === chip.key ? "bg-orange-500 text-white" : "bg-slate-50 text-slate-600 hover:bg-orange-50 hover:text-orange-600",
                        )}
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>
                  <div className="rounded-2xl border border-orange-100 bg-orange-50 px-3 py-2 text-xs text-orange-700">
                    {filtered.length} visible items
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-100 bg-slate-50 p-2 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-1">
                    <LockKeyhole className="h-3.5 w-3.5 text-orange-500" />
                    Create/Edit/Delete hidden for staff role
                  </span>
                  <Button variant="outline" size="sm" className="rounded-xl border-orange-100 text-xs" disabled>
                    Bulk price update
                  </Button>
                  <Button variant="outline" size="sm" className="rounded-xl border-orange-100 text-xs" disabled>
                    Reorder items
                  </Button>
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
                <AnimatePresence mode="popLayout">
                  {filtered.map((item, index) => (
                    <motion.article
                      key={item.id}
                      layout
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.25, delay: index * 0.03 }}
                      className="group overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-lg shadow-slate-200/50 transition-all duration-[250ms] hover:-translate-y-1 hover:border-orange-200 hover:shadow-2xl hover:shadow-orange-100/60"
                    >
                      <div className="h-28 bg-[linear-gradient(130deg,#fff7ed_0%,#ffffff_70%)]" />
                      <div className="space-y-3 p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold text-slate-900">{item.name}</p>
                            <p className="text-xs text-slate-500">Rs {item.price}</p>
                          </div>
                          <Badge className={cn("rounded-full border px-2 py-0.5 text-[11px]", spiceTone[item.spice])}>{item.spice}</Badge>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {item.tags.map((tag) => (
                            <span key={tag} className="rounded-full bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600">
                              {tag}
                            </span>
                          ))}
                        </div>

                        <div className="rounded-2xl border border-slate-100 bg-slate-50 px-3 py-2">
                          <div className="flex items-center justify-between text-sm">
                            <span className="text-slate-600">Availability</span>
                            <button
                              type="button"
                              onClick={() => toggleAvailability(item.id)}
                              className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-all duration-[250ms] hover:scale-[1.02]"
                            >
                              {item.available ? <ToggleRight className="h-4 w-4 text-emerald-600" /> : <ToggleLeft className="h-4 w-4 text-slate-400" />}
                              {item.available ? "Available" : "Unavailable"}
                            </button>
                          </div>
                        </div>
                      </div>
                    </motion.article>
                  ))}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>
      </AppPageTransition>
    </RestaurantPanelLayout>
  );
};

export default RestaurantStaffMenuManagement;
