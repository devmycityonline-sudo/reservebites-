import OwnerPanelLayout from '@/components/panel/OwnerPanelLayout';
import BranchReservationsPanel from '@/components/reservations/BranchReservationsPanel';
import { useBranchContext } from '@/hooks/useBranchContext';

const OwnerReservations = () => {
  const { restaurantId, branchId } = useBranchContext();

  return (
    <OwnerPanelLayout>
      <BranchReservationsPanel
        restaurantId={restaurantId ?? 0}
        branchId={branchId ?? 0}
      />
    </OwnerPanelLayout>
  );
};

export default OwnerReservations;
