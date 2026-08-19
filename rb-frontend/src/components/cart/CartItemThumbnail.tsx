import { FoodTypeIcon } from '@/components/menu/FoodTypeIcon';
import { getMenuItemImage, MENU_ITEM_IMAGE_FALLBACK } from '@/lib/menuItemImage';
import { cn } from '@/lib/utils';
import type { APIMenuItem } from '@/types/customer';

type Props = {
  image?: string | null;
  name: string;
  foodType?: APIMenuItem['food_type'] | null;
  size?: 'sm' | 'md';
  className?: string;
  showFoodTypeOverlay?: boolean;
};

export function CartItemThumbnail({
  image,
  name,
  foodType,
  size = 'md',
  className,
  showFoodTypeOverlay = false,
}: Props) {
  const sizeClass = size === 'sm' ? 'h-12 w-12' : 'h-16 w-16';

  return (
    <div className={cn('relative shrink-0 overflow-hidden rounded-lg bg-muted', sizeClass, className)}>
      <img
        src={getMenuItemImage(image)}
        alt={name}
        className="h-full w-full object-cover"
        onError={(event) => {
          if (event.currentTarget.src !== MENU_ITEM_IMAGE_FALLBACK) {
            event.currentTarget.src = MENU_ITEM_IMAGE_FALLBACK;
          }
        }}
      />
      {showFoodTypeOverlay && foodType ? (
        <FoodTypeIcon type={foodType} size="xs" className="absolute bottom-1 left-1 bg-white/90" />
      ) : null}
    </div>
  );
}
