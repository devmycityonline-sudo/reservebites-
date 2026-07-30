import OwnerPanelLayout from '@/components/panel/OwnerPanelLayout';
import BranchReservationsPanel from '@/components/reservations/BranchReservationsPanel';
import OwnerBookingLoadPanel from '@/components/reservations/OwnerBookingLoadPanel';
import OwnerTimeSlotsPanel from '@/components/reservations/OwnerTimeSlotsPanel';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useBranchContext } from '@/hooks/useBranchContext';
import { CalendarClock, ChartColumn, Clock } from 'lucide-react';

const OwnerReservations = () => {
  const { restaurantId, branchId } = useBranchContext();

  return (
    <OwnerPanelLayout>
      <Tabs defaultValue="bookings" className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-slate-900">Bookings & availability</h1>
            <p className="text-xs text-slate-500">
              Manage reservations and online booking windows for this branch.
            </p>
          </div>

          <TabsList className="h-9 shrink-0 self-start gap-0.5 rounded-lg border border-slate-200 bg-slate-50/80 p-0.5 sm:self-center">
            <TabsTrigger
              value="bookings"
              className="h-8 gap-1.5 rounded-md px-3 text-xs data-[state=active]:bg-white data-[state=active]:text-[#f05a28] data-[state=active]:shadow-sm"
            >
              <CalendarClock className="h-3.5 w-3.5" />
              Bookings
            </TabsTrigger>
            <TabsTrigger
              value="booking-load"
              className="h-8 gap-1.5 rounded-md px-3 text-xs data-[state=active]:bg-white data-[state=active]:text-[#f05a28] data-[state=active]:shadow-sm"
            >
              <ChartColumn className="h-3.5 w-3.5" />
              Booking Load
            </TabsTrigger>
            <TabsTrigger
              value="time-slots"
              className="h-8 gap-1.5 rounded-md px-3 text-xs data-[state=active]:bg-white data-[state=active]:text-[#f05a28] data-[state=active]:shadow-sm"
            >
              <Clock className="h-3.5 w-3.5" />
              Time slots
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="bookings" className="mt-0">
          <BranchReservationsPanel restaurantId={restaurantId ?? 0} branchId={branchId ?? 0} />
        </TabsContent>
        <TabsContent value="booking-load" className="mt-0">
          <OwnerBookingLoadPanel restaurantId={restaurantId ?? 0} branchId={branchId ?? 0} />
        </TabsContent>
        <TabsContent value="time-slots" className="mt-0">
          <OwnerTimeSlotsPanel restaurantId={restaurantId ?? 0} branchId={branchId ?? 0} />
        </TabsContent>
      </Tabs>
    </OwnerPanelLayout>
  );
};

export default OwnerReservations;
