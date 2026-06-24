import { RestaurantPanelLayout } from '@/components/panel/AppPanelLayout';
import BranchReservationsPanel from '@/components/reservations/BranchReservationsPanel';
import { useBranchContext } from '@/hooks/useBranchContext';

const RestaurantStaffReservations = () => {
  const { restaurantId, branchId } = useBranchContext();

  return (
    <RestaurantPanelLayout>
      <BranchReservationsPanel
        restaurantId={restaurantId ?? 0}
        branchId={branchId ?? 0}
      />
    </RestaurantPanelLayout>
  );
};

export default RestaurantStaffReservations;
