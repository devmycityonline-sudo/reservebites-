import type { LucideIcon } from 'lucide-react';
import { Building2, ChefHat, ImageIcon, Signpost, Store, Utensils, UtensilsCrossed } from 'lucide-react';

type HintItem = { Icon: LucideIcon; label: string };

export const RESTAURANT_UPLOAD_HINTS: HintItem[] = [
  { Icon: Store, label: 'Entrance' },
  { Icon: Building2, label: 'Interior' },
  { Icon: Utensils, label: 'Dining area' },
  { Icon: Signpost, label: 'Exterior/Signage' },
];

export const FOOD_UPLOAD_HINTS: HintItem[] = [
  { Icon: UtensilsCrossed, label: 'Main dish' },
  { Icon: ChefHat, label: 'Specialty' },
  { Icon: ImageIcon, label: 'Combo plate' },
];

export const MENU_UPLOAD_HINTS: HintItem[] = [
  { Icon: UtensilsCrossed, label: 'Menu page' },
  { Icon: ImageIcon, label: 'Price list' },
  { Icon: ChefHat, label: 'Specials' },
];

export const PROFILE_UPLOAD_HINT: HintItem = { Icon: ChefHat, label: 'Best food shot' };

type UploadHintIconsProps = {
  hints: HintItem[];
  label?: string;
};

const UploadHintIcons = ({ hints, label = 'Suggested shots' }: UploadHintIconsProps) => (
  <div className="mt-3">
    <p className="mb-2 text-xs text-muted-foreground">{label}</p>
    <div className="flex flex-wrap gap-2">
      {hints.map(({ Icon, label: hintLabel }) => (
        <div
          key={hintLabel}
          className="flex h-16 w-16 flex-col items-center justify-center rounded-lg border border-dashed border-orange-200 bg-orange-50/60 sm:h-20 sm:w-20"
        >
          <Icon className="h-6 w-6 text-primary/80" strokeWidth={1.75} />
          <span className="mt-1 text-center text-[9px] font-medium leading-tight text-muted-foreground">
            {hintLabel}
          </span>
        </div>
      ))}
    </div>
  </div>
);

export default UploadHintIcons;
