import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import { LayoutDashboard, Users, Store, ShoppingBag, Tag, BarChart3, Utensils, ChevronLeft, Menu, Shield } from "lucide-react";
import { Button } from "@/components/ui/button";

const navItems = [
  { icon: LayoutDashboard, label: "Dashboard", path: "/admin" },
  { icon: Users, label: "Users", path: "/admin/users" },
  { icon: Store, label: "Restaurants", path: "/admin/restaurants" },
  { icon: ShoppingBag, label: "Orders", path: "/admin/orders" },
  { icon: Utensils, label: "Categories", path: "/admin/categories" },
  { icon: Tag, label: "Coupons", path: "/admin/coupons" },
  { icon: BarChart3, label: "Analytics", path: "/admin/analytics" },
];

const AdminLayout = ({ children }: { children: React.ReactNode }) => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { pathname } = useLocation();

  return (
    <div className="min-h-screen flex bg-muted/30">
      <aside className={cn(
        "fixed lg:sticky top-0 h-screen bg-card border-r z-50 transition-all duration-300 flex flex-col",
        collapsed ? "w-16" : "w-60",
        mobileOpen ? "left-0" : "-left-60 lg:left-0"
      )}>
        <div className={cn("h-16 flex items-center border-b px-4", collapsed ? "justify-center" : "justify-between")}>
          {!collapsed && (
            <span className="font-heading font-bold text-sm flex items-center gap-2">
              <Shield className="h-5 w-5 text-primary" /> Admin Panel
            </span>
          )}
          <Button variant="ghost" size="icon" onClick={() => setCollapsed(!collapsed)} className="hidden lg:flex">
            <ChevronLeft className={cn("h-4 w-4 transition-transform", collapsed && "rotate-180")} />
          </Button>
        </div>
        <nav className="flex-1 p-2 space-y-1">
          {navItems.map(({ icon: Icon, label, path }) => {
            const active = pathname === path;
            return (
              <Link key={path} to={path} onClick={() => setMobileOpen(false)}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors",
                  active ? "gradient-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  collapsed && "justify-center px-2"
                )}>
                <Icon className="h-5 w-5 shrink-0" />
                {!collapsed && <span>{label}</span>}
              </Link>
            );
          })}
        </nav>
      </aside>

      {mobileOpen && <div className="fixed inset-0 bg-foreground/50 z-40 lg:hidden" onClick={() => setMobileOpen(false)} />}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-card border-b flex items-center px-4 gap-3 sticky top-0 z-30">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(true)}>
            <Menu className="h-5 w-5" />
          </Button>
          <span className="font-heading font-semibold text-sm">ReserveBites Admin</span>
          <div className="flex-1" />
          <Link to="/"><Button variant="outline" size="sm" className="text-xs">View Site</Button></Link>
        </header>
        <main className="flex-1 p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
};

export default AdminLayout;
