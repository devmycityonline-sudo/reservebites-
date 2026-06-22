import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const AdminMarketing = () => {
  const [bannerRows, setBannerRows] = useState([
    { id: "BN-1", title: "Summer Splash", schedule: "2026-05-01 to 2026-05-14", link: "/offers/summer" },
    { id: "BN-2", title: "Weekend Feast", schedule: "2026-05-15 to 2026-05-21", link: "/offers/weekend" },
  ]);

  return (
    <AdminPanelLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-2xl font-bold">Offers & Banners</h1>
          <Link to="/admin/marketing/add"><Button className="rounded-xl bg-orange-500 text-white hover:bg-orange-600">Add Offer / Banner</Button></Link>
        </div>

        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-bold">Platform Offer</h2>
          <div className="grid gap-3 md:grid-cols-3">
            <Input placeholder="Offer title" />
            <Input placeholder="Discount details" />
            <Input placeholder="Applicable segments" />
          </div>
          <Button className="mt-3 rounded-xl bg-orange-500 text-white hover:bg-orange-600" onClick={() => toast.success("Offer saved")}>Save Offer</Button>
        </section>

        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-bold">Homepage Banners</h2>
          <div className="mb-3 grid gap-3 md:grid-cols-4">
            <Input placeholder="Banner title" />
            <Input placeholder="Image URL" />
            <Input placeholder="Link URL" />
            <Input placeholder="Schedule" />
          </div>
          <Button className="mb-3 rounded-xl bg-orange-500 text-white hover:bg-orange-600" onClick={() => { setBannerRows((prev) => [...prev, { id: `BN-${prev.length + 1}`, title: "New Banner", schedule: "Draft", link: "/" }]); toast.success("Banner row added"); }}>Add Banner</Button>
          <div className="space-y-2">
            {bannerRows.map((row) => (
              <div key={row.id} className="rounded-xl border border-gray-100 bg-gray-50 p-3 text-sm">
                <p className="font-semibold">{row.title}</p>
                <p className="text-gray-600">{row.schedule} • {row.link}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-bold">Push Notification Sender</h2>
          <div className="grid gap-3 md:grid-cols-2">
            <Input placeholder="Notification title" />
            <Input placeholder="Audience (all, city, segment)" />
            <Input className="md:col-span-2" placeholder="Message body" />
          </div>
          <Button className="mt-3 rounded-xl bg-orange-500 text-white hover:bg-orange-600" onClick={() => toast.success("Notification sent")}>Send Notification</Button>
        </section>
      </div>
    </AdminPanelLayout>
  );
};

export default AdminMarketing;
