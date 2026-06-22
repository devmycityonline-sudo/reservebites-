import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";

import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import { adminOrders, adminRestaurants } from "@/data/panelMockData";
import { Button } from "@/components/ui/button";

const AdminRestaurantDetail = () => {
  const { restaurantId } = useParams();

  const restaurant = useMemo(() => adminRestaurants.find((row) => row.id === restaurantId) ?? adminRestaurants[0], [restaurantId]);
  const orders = useMemo(() => adminOrders.filter((row) => row.restaurant === restaurant.name), [restaurant.name]);

  return (
    <AdminPanelLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Restaurant Detail</h1>
          <Link to="/admin/restaurants"><Button variant="outline" className="rounded-xl">Back</Button></Link>
        </div>

        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-bold">Profile</h2>
          <div className="grid gap-2 sm:grid-cols-2 text-sm">
            <p><span className="font-semibold">Name:</span> {restaurant.name}</p>
            <p><span className="font-semibold">Owner:</span> {restaurant.owner}</p>
            <p><span className="font-semibold">City:</span> {restaurant.city}</p>
            <p><span className="font-semibold">Status:</span> {restaurant.status}</p>
            <p><span className="font-semibold">Rating:</span> {restaurant.rating}</p>
            <p><span className="font-semibold">Revenue today:</span> Rs {restaurant.revenue.toLocaleString()}</p>
          </div>
        </section>

        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-bold">Menu Preview</h2>
          <div className="grid gap-2 sm:grid-cols-3">
            {["Paneer Tikka", "Butter Chicken", "Veg Biryani", "Chocolate Lava", "Cold Coffee", "Thai Curry"].map((item) => (
              <div key={item} className="rounded-xl border border-gray-100 bg-gray-50 p-3 text-sm font-medium">{item}</div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-bold">Recent Orders</h2>
          <div className="space-y-2 text-sm">
            {orders.map((row) => (
              <div key={row.id} className="rounded-xl border border-gray-100 bg-gray-50 p-3">{row.id} • {row.orderType} • Rs {row.amount} • {row.status}</div>
            ))}
          </div>
        </section>
      </div>
    </AdminPanelLayout>
  );
};

export default AdminRestaurantDetail;
