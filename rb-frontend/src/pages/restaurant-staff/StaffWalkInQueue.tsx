import WalkInQueuePanel from "@/components/walkin/WalkInQueuePanel";
import { AppPageTransition, RestaurantPanelLayout } from "@/components/panel/AppPanelLayout";
import { useStaffPanelProps } from "@/hooks/useStaffPanelProps";

const StaffWalkInQueue = () => {
  const panel = useStaffPanelProps("Walk-in Queue");

  return (
    <RestaurantPanelLayout {...panel}>
      <AppPageTransition>
        <WalkInQueuePanel />
      </AppPageTransition>
    </RestaurantPanelLayout>
  );
};

export default StaffWalkInQueue;
