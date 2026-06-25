import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type PrepTimeInputProps = {
  minutes: number;
  onChange: (minutes: number) => void;
  className?: string;
};

const PrepTimeInput = ({ minutes, onChange, className }: PrepTimeInputProps) => (
  <div className={cn("flex items-center gap-2", className)}>
    <label className="whitespace-nowrap text-[10px] font-medium text-slate-500">
      Prep time:
    </label>
    <Input
      type="number"
      min={1}
      max={999}
      inputMode="numeric"
      placeholder="20"
      aria-label="Prep time in minutes"
      value={minutes > 0 ? minutes : ""}
      onChange={(e) => {
        const raw = e.target.value;
        if (raw === "") {
          onChange(0);
          return;
        }
        const parsed = parseInt(raw, 10);
        if (!Number.isNaN(parsed)) onChange(parsed);
      }}
      className="h-7 w-[4.5rem] px-2 text-xs tabular-nums"
    />
    <span className="text-[10px] text-slate-500">min</span>
  </div>
);

export default PrepTimeInput;
