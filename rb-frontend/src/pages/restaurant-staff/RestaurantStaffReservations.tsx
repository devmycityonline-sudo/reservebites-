import { RestaurantPanelLayout } from '@/components/panel/AppPanelLayout';
import BranchReservationsPanel from '@/components/reservations/BranchReservationsPanel';
import { useBranchContext } from '@/hooks/useBranchContext';
import { useStaffPanelProps } from '@/hooks/useStaffPanelProps';

const RestaurantStaffReservations = () => {
  const panel = useStaffPanelProps('Reservations');
  const { restaurantId, branchId } = useBranchContext();

  return (
    <RestaurantPanelLayout {...panel}>
      <BranchReservationsPanel
        restaurantId={restaurantId ?? 0}
        branchId={branchId ?? 0}
      />
    </RestaurantPanelLayout>
  );
};

export default RestaurantStaffReservations;
