import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { KdsMenuItemAvailability } from "@/lib/branchKdsWebSocket";

type StaffKdsUnavailableStripProps = {
  items: KdsMenuItemAvailability[];
  busyMenuItemId: number | null;
  onRestock: (menuItemId: number) => void;
};

const StaffKdsUnavailableStrip = ({
  items,
  busyMenuItemId,
  onRestock,
}: StaffKdsUnavailableStripProps) => {
  if (items.length === 0) return null;

  return (
    <section className="shrink-0 overflow-hidden rounded-xl border border-red-200/80 bg-gradient-to-r from-red-50/90 via-white to-slate-50 shadow-sm">
      <header className="border-b border-red-100/70 px-3 py-1.5">
        <p className="text-xs font-bold uppercase tracking-wider text-red-700">
          86&apos;d items — out of stock
        </p>
      </header>
      <div className="flex gap-2 overflow-x-auto p-2">
        {items.map((item) => {
          const isBusy = busyMenuItemId === item.id;
          return (
            <article
              key={item.id}
              className={cn(
                "flex min-w-[180px] max-w-[240px] shrink-0 items-center justify-between gap-2 rounded-lg border border-red-200 bg-white px-2.5 py-2 shadow-sm",
              )}
            >
              <p className="min-w-0 truncate text-sm font-semibold text-slate-900">{item.name}</p>
              <Button
                size="sm"
                variant="outline"
                className="h-7 shrink-0 rounded-md border-green-300 bg-green-50 px-2 text-[10px] font-semibold text-green-700 hover:bg-green-100"
                disabled={isBusy}
                onClick={() => onRestock(item.id)}
              >
                {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Restock"}
              </Button>
            </article>
          );
        })}
      </div>
    </section>
  );
};

export default StaffKdsUnavailableStrip;
