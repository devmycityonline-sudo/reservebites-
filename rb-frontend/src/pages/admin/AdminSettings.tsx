import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const AdminSettings = () => {
  return (
    <AdminPanelLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Platform Settings</h1>

        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-bold">Commission & Fees</h2>
          <div className="grid gap-3 md:grid-cols-2">
            <Input placeholder="Delivery commission %" defaultValue="14" />
            <Input placeholder="Dine-in commission %" defaultValue="9" />
            <Input placeholder="Takeaway commission %" defaultValue="11" />
            <Input placeholder="Drive-through commission %" defaultValue="10" />
            <Input placeholder="Default delivery fee" defaultValue="39" />
            <Input placeholder="Minimum order amount" defaultValue="149" />
          </div>
        </section>

        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-bold">Tax & Feature Flags</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            <Input placeholder="GST %" defaultValue="5" />
            <Input placeholder="Service tax %" defaultValue="2" />
            <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" defaultChecked /> Enable Drive-through globally</label>
            <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" defaultChecked /> Enable Takeaway globally</label>
          </div>
        </section>

        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-bold">Email / SMS Templates</h2>
          <div className="space-y-2">
            <Input defaultValue="Order Confirmed: Your order {{orderId}} is accepted." />
            <Input defaultValue="Booking Confirmed: Table for {{guests}} on {{date}}" />
            <Input defaultValue="Payout Processed: Rs {{amount}} transferred." />
          </div>
        </section>

        <Button className="rounded-xl bg-orange-500 text-white hover:bg-orange-600">Save Settings</Button>
      </div>
    </AdminPanelLayout>
  );
};

export default AdminSettings;
