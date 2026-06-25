import { RestaurantPanelLayout } from '@/components/panel/AppPanelLayout';
import BranchReservationsPanel from '@/components/reservations/BranchReservationsPanel';
import { StaffBranchBlockingView } from '@/components/staff/StaffBranchGate';
import { useStaffBranchIds } from '@/hooks/useStaffBranchContext';
import { useStaffPanelProps } from '@/hooks/useStaffPanelProps';

const RestaurantStaffReservations = () => {
  const panel = useStaffPanelProps('Reservations');
  const { ctx, restaurantId, branchId, isReady } = useStaffBranchIds();

  return (
    <RestaurantPanelLayout {...panel}>
      {!isReady ? (
        <StaffBranchBlockingView context={ctx} />
      ) : (
        <BranchReservationsPanel
          restaurantId={restaurantId}
          branchId={branchId}
        />
      )}
    </RestaurantPanelLayout>
  );
};

export default RestaurantStaffReservations;
