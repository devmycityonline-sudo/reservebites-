import { NavLink, useParams } from 'react-router-dom';
import { LayoutDashboard, Settings, ShoppingBag, SquareMenu, Users } from 'lucide-react';

import RequireAuth from '@/components/auth/RequireAuth';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/utils';

const navItems = [
  { label: 'Dashboard', icon: LayoutDashboard, path: 'dashboard' },
  { label: 'Orders', icon: ShoppingBag, path: 'orders' },
  { label: 'Menu', icon: SquareMenu, path: 'menu' },
  { label: 'Staff', icon: Users, path: 'staff' },
  { label: 'Settings', icon: Settings, path: 'settings' },
];

const BranchDashboardContent = () => {
  const { slug, branch_code } = useParams<{ slug: string; branch_code: string }>();
  const { user } = useAuth();

  const restaurantName = user?.restaurant?.name ?? slug?.replace(/-/g, ' ');
  const branchName =
    user?.branch?.name ??
    user?.branches.find((b) => b.branch_code === branch_code)?.name ??
    branch_code?.replace(/-/g, ' ');

  const basePath = `/restaurant/${slug}/branch/${branch_code}`;

  return (
    <div className="flex min-h-screen bg-gray-50">
      <aside className="w-60 border-r border-gray-200 bg-white">
        <div className="border-b border-gray-200 px-5 py-4">
          <p className="text-sm font-bold text-[#FF4500]">ReserveBites</p>
          <p className="mt-1 truncate text-xs text-gray-500">{restaurantName}</p>
          <p className="truncate text-xs font-medium text-gray-700">{branchName}</p>
        </div>
        <nav className="space-y-1 p-3">
          {navItems.map(({ label, icon: Icon, path }) => (
            <NavLink
              key={path}
              to={`${basePath}/${path}`}
              end={path === 'dashboard'}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition',
                  isActive
                    ? 'bg-orange-50 text-[#FF4500]'
                    : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900',
                )
              }
            >
              <Icon className="h-4 w-4" />
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <main className="flex-1 p-6">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-gray-900">Welcome, {user?.full_name}</h1>
          <p className="mt-1 text-sm text-gray-500">
            {restaurantName} · {branchName}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          {[
            { title: "Today's Orders", value: '—' },
            { title: 'Revenue', value: '—' },
            { title: 'Pending', value: '—' },
          ].map((card) => (
            <div key={card.title} className="rounded-xl border border-gray-200 bg-white p-5">
              <p className="text-sm text-gray-500">{card.title}</p>
              <p className="mt-2 text-2xl font-bold text-gray-900">{card.value}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
};

const BranchDashboard = () => (
  <RequireAuth redirectTo="/restaurant/login">
    <BranchDashboardContent />
  </RequireAuth>
);

export default BranchDashboard;
