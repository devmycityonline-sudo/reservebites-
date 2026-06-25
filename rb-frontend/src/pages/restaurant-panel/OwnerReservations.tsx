import OwnerPanelLayout from '@/components/panel/OwnerPanelLayout';
import BranchReservationsPanel from '@/components/reservations/BranchReservationsPanel';
import OwnerTimeSlotsPanel from '@/components/reservations/OwnerTimeSlotsPanel';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useBranchContext } from '@/hooks/useBranchContext';

const OwnerReservations = () => {
  const { restaurantId, branchId } = useBranchContext();

  return (
    <OwnerPanelLayout>
      <Tabs defaultValue="bookings" className="space-y-4">
        <TabsList className="rounded-xl bg-slate-100 p-1">
          <TabsTrigger value="bookings" className="rounded-lg">
            Bookings
          </TabsTrigger>
          <TabsTrigger value="time-slots" className="rounded-lg">
            Time slots
          </TabsTrigger>
        </TabsList>
        <TabsContent value="bookings">
          <BranchReservationsPanel
            restaurantId={restaurantId ?? 0}
            branchId={branchId ?? 0}
          />
        </TabsContent>
        <TabsContent value="time-slots">
          <OwnerTimeSlotsPanel
            restaurantId={restaurantId ?? 0}
            branchId={branchId ?? 0}
          />
        </TabsContent>
      </Tabs>
    </OwnerPanelLayout>
  );
};

export default OwnerReservations;
