import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { format } from "date-fns";
import { ArrowLeft, Building2, Loader2, MapPin } from "lucide-react";
import { toast } from "sonner";

import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import { Button } from "@/components/ui/button";
import { adminRestaurantApi, type AdminRestaurantDetail } from "@/services/adminRestaurantService";
import { resolveMediaUrl } from "@/lib/mediaUrl";

const statusBadgeClass = (status: string) => {
  if (status === "active") return "bg-green-100 text-green-700";
  if (status === "pending") return "bg-orange-100 text-orange-700";
  if (status === "rejected") return "bg-gray-100 text-gray-700";
  return "bg-red-100 text-red-700";
};

const AdminRestaurantDetail = () => {
  const { restaurantId } = useParams();
  const [detail, setDetail] = useState<AdminRestaurantDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const id = Number(restaurantId);
    if (!id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    adminRestaurantApi
      .detail(id)
      .then(({ data }) => setDetail(data))
      .catch(() => toast.error("Failed to load restaurant."))
      .finally(() => setLoading(false));
  }, [restaurantId]);

  if (loading) {
    return (
      <AdminPanelLayout>
        <div className="flex min-h-[40vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
        </div>
      </AdminPanelLayout>
    );
  }

  if (!detail) {
    return (
      <AdminPanelLayout>
        <div className="rounded-2xl border border-dashed bg-white p-10 text-center">
          <p className="font-semibold">Restaurant not found</p>
          <Link to="/admin/restaurants" className="mt-4 inline-block">
            <Button variant="outline" className="rounded-xl">
              Back to restaurants
            </Button>
          </Link>
        </div>
      </AdminPanelLayout>
    );
  }

  return (
    <AdminPanelLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link to="/admin/restaurants">
              <Button variant="ghost" size="icon" className="rounded-xl">
                <ArrowLeft className="h-5 w-5" />
              </Button>
            </Link>
            <div>
              <h1 className="text-2xl font-bold">{detail.name}</h1>
              <p className="text-sm text-gray-500">#{detail.id} • {detail.city || "—"}</p>
            </div>
          </div>
          <span
            className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${statusBadgeClass(detail.status)}`}
          >
            {detail.status}
          </span>
        </div>

        <section className="rounded-2xl bg-white p-5 shadow-sm">
          <div className="flex flex-wrap gap-5">
            {detail.cover_image_url ? (
              <img
                src={resolveMediaUrl(detail.cover_image_url)}
                alt=""
                className="h-20 w-20 rounded-2xl object-cover ring-1 ring-black/5"
              />
            ) : (
              <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-orange-50">
                <Building2 className="h-8 w-8 text-orange-400" />
              </div>
            )}
            <div className="min-w-0 flex-1 grid gap-2 sm:grid-cols-2 text-sm">
              <p><span className="font-semibold">Owner:</span> {detail.owner_name}</p>
              <p><span className="font-semibold">Email:</span> {detail.owner_email}</p>
              <p><span className="font-semibold">Phone:</span> {detail.phone || "—"}</p>
              <p><span className="font-semibold">FSSAI:</span> {detail.fssai_number || "—"}</p>
              <p><span className="font-semibold">Orders today:</span> {detail.orders_today}</p>
              <p>
                <span className="font-semibold">Revenue today:</span> ₹
                {parseFloat(detail.revenue_today || "0").toLocaleString()}
              </p>
              <p><span className="font-semibold">Branches:</span> {detail.branch_count}</p>
              <p><span className="font-semibold">Staff:</span> {detail.staff_count}</p>
            </div>
          </div>
          {detail.description ? (
            <p className="mt-4 text-sm text-gray-600">{detail.description}</p>
          ) : null}
        </section>

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-2xl bg-white p-5 shadow-sm">
            <h2 className="mb-3 text-lg font-bold">Branches</h2>
            <div className="space-y-3">
              {detail.branches.length === 0 ? (
                <p className="text-sm text-gray-500">No branches.</p>
              ) : (
                detail.branches.map((branch) => (
                  <div key={branch.id} className="rounded-xl border border-gray-100 p-3 text-sm">
                    <p className="font-medium">{branch.name}</p>
                    <p className="mt-1 inline-flex items-start gap-1 text-gray-600">
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-orange-500" />
                      {branch.address || branch.city || "—"}
                    </p>
                    <p className="mt-1 text-gray-500">
                      {branch.is_primary ? "Primary • " : ""}
                      {branch.is_active ? "Active" : "Inactive"} • {branch.orders_today} orders today
                    </p>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="rounded-2xl bg-white p-5 shadow-sm">
            <h2 className="mb-3 text-lg font-bold">Menu preview</h2>
            {detail.menu_preview.length === 0 ? (
              <p className="text-sm text-gray-500">No menu items yet.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {detail.menu_preview.map((item) => (
                  <span
                    key={item}
                    className="rounded-xl border border-gray-100 bg-gray-50 px-3 py-2 text-sm font-medium"
                  >
                    {item}
                  </span>
                ))}
              </div>
            )}
          </section>
        </div>

        <section className="rounded-2xl bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-lg font-bold">Recent orders</h2>
          {detail.recent_orders.length === 0 ? (
            <p className="text-sm text-gray-500">No orders yet.</p>
          ) : (
            <div className="space-y-2">
              {detail.recent_orders.map((order) => (
                <div
                  key={order.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gray-100 bg-gray-50 p-3 text-sm"
                >
                  <div>
                    <p className="font-medium">#{order.order_number}</p>
                    <p className="text-gray-500">
                      {order.service_type} • {order.status}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold">₹{order.total_amount}</p>
                    <p className="text-xs text-gray-400">
                      {format(new Date(order.created_at), "MMM d, h:mm a")}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-lg font-bold">Staff</h2>
          {detail.staff.length === 0 ? (
            <p className="text-sm text-gray-500">No staff members.</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {detail.staff.map((member) => (
                <div key={member.id} className="rounded-xl border border-gray-100 p-3 text-sm">
                  <p className="font-medium">{member.full_name}</p>
                  <p className="text-gray-500">{member.email}</p>
                  <p className="mt-1 text-xs text-gray-400">
                    {member.role}
                    {member.branch_name ? ` • ${member.branch_name}` : ""}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </AdminPanelLayout>
  );
};

export default AdminRestaurantDetail;
