import { cn } from "@/lib/utils";

export type StatusTone = "green" | "red" | "amber" | "blue" | "slate";

const toneClass: Record<StatusTone, string> = {
  green: "bg-emerald-100 text-emerald-700",
  red: "bg-red-100 text-red-700",
  amber: "bg-amber-100 text-amber-700",
  blue: "bg-sky-100 text-sky-700",
  slate: "bg-slate-100 text-slate-700",
};

const StatusPill = ({ label, tone = "slate" }: { label: string; tone?: StatusTone }) => {
  return (
    <span className={cn("inline-flex rounded-full px-2.5 py-1 text-xs font-semibold", toneClass[tone])}>
      {label}
    </span>
  );
};

export default StatusPill;
