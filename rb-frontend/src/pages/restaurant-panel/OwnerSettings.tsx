import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const OwnerSettings = () => {
  return (
    <OwnerPanelLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Settings</h1>

        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-bold">Restaurant Profile</h2>
          <div className="grid gap-3 md:grid-cols-2">
            <Input placeholder="Restaurant name" defaultValue="Spice Garden" />
            <Input placeholder="Cuisine" defaultValue="North Indian, Mughlai" />
            <Input placeholder="Address" defaultValue="Satellite Road, Ahmedabad" />
            <Input placeholder="Image URL" defaultValue="https://images.unsplash.com/..." />
          </div>
        </section>

        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-bold">Operating Hours</h2>
          <div className="space-y-2">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
              <div key={day} className="grid items-center gap-2 sm:grid-cols-[70px_1fr_1fr_120px]">
                <p className="text-sm font-semibold">{day}</p>
                <Input defaultValue="10:00" />
                <Input defaultValue="23:00" />
                <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" defaultChecked /> Open</label>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-bold">Service Modes</h2>
          <div className="grid gap-3 md:grid-cols-2">
            {[
              "Delivery",
              "Dine-in",
              "Takeaway",
              "Drive-through",
            ].map((item) => (
              <label key={item} className="inline-flex items-center gap-2 rounded-xl border p-3 text-sm font-medium">
                <input type="checkbox" defaultChecked /> {item}
              </label>
            ))}
          </div>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <Input placeholder="Delivery Radius (km)" defaultValue="8" />
            <Input placeholder="Minimum order" defaultValue="199" />
          </div>
        </section>

        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-bold">Payout Details</h2>
          <div className="grid gap-3 md:grid-cols-2">
            <Input placeholder="Bank account" defaultValue="XXXXXX1245" />
            <Input placeholder="IFSC" defaultValue="HDFC0000108" />
            <Input placeholder="UPI" defaultValue="spicegarden@upi" />
            <Input placeholder="PAN" defaultValue="AAAPL1234C" />
          </div>
        </section>

        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-bold">Notification Preferences</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {[
              "New order push",
              "Kitchen delay alerts",
              "Reservation reminders",
              "Daily summary email",
            ].map((item) => (
              <label key={item} className="inline-flex items-center gap-2 text-sm"><input type="checkbox" defaultChecked /> {item}</label>
            ))}
          </div>
        </section>

        <Button className="rounded-xl bg-orange-500 text-white hover:bg-orange-600">Save Settings</Button>
      </div>
    </OwnerPanelLayout>
  );
};

export default OwnerSettings;
