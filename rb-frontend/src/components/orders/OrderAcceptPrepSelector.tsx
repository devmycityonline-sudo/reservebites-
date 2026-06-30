import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export const ORDER_PREP_PRESETS = [15, 20, 30, 45] as const;

export type OrderAcceptPrepState = {
  prepByOrder: Record<number, number>;
  customPrepByOrder: Record<number, string>;
  showCustomPrepByOrder: Record<number, boolean>;
};

export function resolveAcceptPrepMinutes(
  orderId: number,
  state: OrderAcceptPrepState,
): number | null {
  if (state.showCustomPrepByOrder[orderId]) {
    const custom = parseInt(state.customPrepByOrder[orderId] ?? "", 10);
    return !Number.isNaN(custom) && custom >= 1 ? custom : null;
  }
  const preset = state.prepByOrder[orderId];
  return preset && preset >= 1 ? preset : null;
}

type OrderAcceptPrepSelectorProps = {
  orderId: number;
  state: OrderAcceptPrepState;
  onSelectPreset: (orderId: number, minutes: number) => void;
  onSelectCustom: (orderId: number) => void;
  onCustomChange: (orderId: number, value: string) => void;
  className?: string;
};

const OrderAcceptPrepSelector = ({
  orderId,
  state,
  onSelectPreset,
  onSelectCustom,
  onCustomChange,
  className,
}: OrderAcceptPrepSelectorProps) => {
  const isCustom = Boolean(state.showCustomPrepByOrder[orderId]);
  const selectedPreset = state.prepByOrder[orderId];

  return (
    <div className={cn("space-y-2", className)}>
      <p className="text-[10px] font-medium text-slate-500">Prep time (required)</p>
      <div className="flex flex-wrap items-center gap-1.5">
        {ORDER_PREP_PRESETS.map((mins) => (
          <button
            key={mins}
            type="button"
            onClick={() => onSelectPreset(orderId, mins)}
            className={cn(
              "rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors",
              !isCustom && selectedPreset === mins
                ? "border-[#f05a28] bg-[#fff2ec] text-[#f05a28]"
                : "border-slate-200 bg-white text-slate-700 hover:border-slate-300",
            )}
          >
            {mins} min
          </button>
        ))}
        <button
          type="button"
          onClick={() => onSelectCustom(orderId)}
          className={cn(
            "rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors",
            isCustom
              ? "border-[#f05a28] bg-[#fff2ec] text-[#f05a28]"
              : "border-slate-200 bg-white text-slate-700 hover:border-slate-300",
          )}
        >
          Custom
        </button>
        {isCustom ? (
          <Input
            type="number"
            min={1}
            max={999}
            inputMode="numeric"
            className="h-7 w-[4.5rem] px-2 text-xs tabular-nums"
            placeholder="min"
            aria-label="Custom prep time in minutes"
            value={state.customPrepByOrder[orderId] ?? ""}
            onChange={(e) => onCustomChange(orderId, e.target.value)}
          />
        ) : null}
      </div>
    </div>
  );
};

export default OrderAcceptPrepSelector;
