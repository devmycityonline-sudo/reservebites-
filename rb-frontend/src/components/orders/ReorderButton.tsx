import { Loader2, RotateCcw } from 'lucide-react';

import CartSwitchRestaurantDialog from '@/components/cart/CartSwitchRestaurantDialog';
import { Button } from '@/components/ui/button';
import { useReorder } from '@/hooks/useReorder';
import type { TakeawayOrder } from '@/types/order';
import { cn } from '@/lib/utils';

type ReorderButtonProps = {
  order: TakeawayOrder;
  size?: 'sm' | 'default';
  className?: string;
  variant?: 'outline' | 'secondary' | 'default';
};

const ReorderButton = ({
  order,
  size = 'sm',
  className,
  variant = 'outline',
}: ReorderButtonProps) => {
  const {
    reorder,
    reorderingOrderId,
    switchDialogOpen,
    switchDialogCurrentName,
    switchDialogTargetName,
    confirmSwitchRestaurant,
    cancelSwitchRestaurant,
  } = useReorder();

  const isBusy = reorderingOrderId === order.id;

  return (
    <>
      <Button
        type="button"
        variant={variant}
        size={size}
        className={cn('rounded-xl', className)}
        disabled={isBusy}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          void reorder(order);
        }}
      >
        {isBusy ? (
          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
        ) : (
          <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
        )}
        Reorder
      </Button>

      <CartSwitchRestaurantDialog
        open={switchDialogOpen}
        currentRestaurantName={switchDialogCurrentName}
        targetRestaurantName={switchDialogTargetName}
        onConfirm={() => void confirmSwitchRestaurant()}
        onCancel={cancelSwitchRestaurant}
      />
    </>
  );
};

export default ReorderButton;
