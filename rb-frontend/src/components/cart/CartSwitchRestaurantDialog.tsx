import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

type CartSwitchRestaurantDialogProps = {
  open: boolean;
  currentRestaurantName: string;
  targetRestaurantName: string;
  onConfirm: () => void;
  onCancel: () => void;
};

const CartSwitchRestaurantDialog = ({
  open,
  currentRestaurantName,
  targetRestaurantName,
  onConfirm,
  onCancel,
}: CartSwitchRestaurantDialogProps) => (
  <AlertDialog
    open={open}
    onOpenChange={(nextOpen) => {
      if (!nextOpen) onCancel();
    }}
  >
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Start a new cart?</AlertDialogTitle>
        <AlertDialogDescription>
          Your cart has items from <span className="font-medium text-foreground">{currentRestaurantName}</span>.
          Start a new cart with <span className="font-medium text-foreground">{targetRestaurantName}</span>?
          Your current cart items will be removed.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel onClick={onCancel}>Keep current cart</AlertDialogCancel>
        <AlertDialogAction
          className="bg-[#FF5722] hover:bg-[#e64a19]"
          onClick={(event) => {
            event.preventDefault();
            onConfirm();
          }}
        >
          Start new cart
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
);

export default CartSwitchRestaurantDialog;
