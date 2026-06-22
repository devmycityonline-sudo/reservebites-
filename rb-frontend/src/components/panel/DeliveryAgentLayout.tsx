import PanelLayout from "@/components/panel/PanelLayout";

const DeliveryAgentLayout = ({ children }: { children: React.ReactNode }) => {
  return (
    <PanelLayout role="delivery_agent" brand="ReserveBites" profileName="Driver">
      {children}
    </PanelLayout>
  );
};

export default DeliveryAgentLayout;
