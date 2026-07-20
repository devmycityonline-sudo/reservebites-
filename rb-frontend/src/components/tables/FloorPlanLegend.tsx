import { cn } from "@/lib/utils";

const LEGEND_ITEMS = [
  { label: "Available", className: "bg-emerald-400" },
  { label: "Occupied", className: "bg-red-400" },
  { label: "Reserved", className: "bg-amber-400" },
  { label: "Merged group", className: "border-2 border-violet-500 bg-white" },
] as const;

type FloorPlanLegendProps = {
  className?: string;
  /** Use absolute positioning (floor plan overlay) or inline. */
  absolute?: boolean;
};

const FloorPlanLegend = ({ className, absolute = false }: FloorPlanLegendProps) => (
  <div
    className={cn(
      "rounded-xl border border-slate-200 bg-white/95 px-3 py-2 shadow-sm backdrop-blur",
      absolute && "pointer-events-none absolute bottom-3 left-3 z-20",
      className,
    )}
  >
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className="text-[10px] font-semibold text-slate-500">Legend</span>
      {LEGEND_ITEMS.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1.5 text-[11px] text-slate-700">
          <span className={cn("h-2.5 w-2.5 shrink-0 rounded-sm", item.className)} />
          {item.label}
        </span>
      ))}
    </div>
  </div>
);

export default FloorPlanLegend;
