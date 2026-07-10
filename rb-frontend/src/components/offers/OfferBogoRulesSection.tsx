import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { OfferBogoRules, OfferMenuItem } from '@/types/offer';

type Props = {
  menuItems: OfferMenuItem[];
  rules: OfferBogoRules;
  onChange: (rules: OfferBogoRules) => void;
};

function toggleId(list: number[], id: number, checked: boolean) {
  return checked ? [...list, id] : list.filter((x) => x !== id);
}

export default function OfferBogoRulesSection({ menuItems, rules, onChange }: Props) {
  const buyIds = rules.buy_item_ids ?? [];
  const getIds = rules.get_item_ids ?? [];

  return (
    <div className="space-y-4 rounded-xl border border-slate-100 bg-slate-50/50 p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <Label>Buy quantity</Label>
          <Input
            type="number"
            min={1}
            value={rules.buy_quantity ?? 1}
            onChange={(e) => onChange({ ...rules, buy_quantity: Number(e.target.value) || 1 })}
          />
        </div>
        <div className="space-y-2">
          <Label>Get quantity</Label>
          <Input
            type="number"
            min={1}
            value={rules.get_quantity ?? 1}
            onChange={(e) => onChange({ ...rules, get_quantity: Number(e.target.value) || 1 })}
          />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label>Discount on free/discounted units (%)</Label>
          <Input
            type="number"
            min={0}
            max={100}
            value={rules.get_discount_percent ?? 100}
            onChange={(e) =>
              onChange({ ...rules, get_discount_percent: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })
            }
          />
          <p className="text-xs text-slate-500">100 = fully free (priced off item base price at checkout).</p>
        </div>
      </div>

      <div className="space-y-2">
        <Label>Buy items</Label>
        <div className="max-h-32 overflow-y-auto rounded-lg border bg-white p-2 space-y-1">
          {menuItems.map((item) => (
            <label key={`buy-${item.id}`} className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={buyIds.includes(item.id)}
                onCheckedChange={(c) =>
                  onChange({ ...rules, buy_item_ids: toggleId(buyIds, item.id, Boolean(c)) })
                }
              />
              {item.name}
            </label>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <Label>Get items (leave empty = same as buy items)</Label>
        <div className="max-h-32 overflow-y-auto rounded-lg border bg-white p-2 space-y-1">
          {menuItems.map((item) => (
            <label key={`get-${item.id}`} className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={getIds.includes(item.id)}
                onCheckedChange={(c) =>
                  onChange({ ...rules, get_item_ids: toggleId(getIds, item.id, Boolean(c)) })
                }
              />
              {item.name}
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}
