import { Home, Search, Utensils, Heart, User } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";

const navItems = [
  { icon: Home, label: "Home", path: "/" },
  { icon: Search, label: "Search", path: "/search" },
  { icon: Utensils, label: "Orders", path: "/orders", raised: true },
  { icon: Heart, label: "Saved", path: "/saved" },
  { icon: User, label: "Profile", path: "/profile" },
];

const BottomNav = () => {
  const { pathname } = useLocation();

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-card/95 backdrop-blur-md border-t">
      <div className="flex items-end justify-around h-[4.25rem] px-1">
        {navItems.map(({ icon: Icon, label, path, raised }) => {
          const active = pathname === path || (path !== "/" && pathname.startsWith(path));
          if (raised) {
            return (
              <Link
                key={path}
                to={path}
                aria-current={active ? "page" : undefined}
                aria-label={label}
                className="rb-focus-ring relative -top-3 flex flex-col items-center"
              >
                <span
                  className={cn(
                    "flex h-12 w-12 items-center justify-center rounded-full text-white shadow-lg shadow-brand-orange/35",
                    "bg-gradient-to-br from-brand-orange to-brand-deep",
                    "ring-4 ring-white",
                  )}
                >
                  <Icon className="h-5 w-5" />
                </span>
                <span className={cn("mt-1 text-[10px] font-medium", active ? "text-primary" : "text-muted-foreground")}>
                  {label}
                </span>
              </Link>
            );
          }
          return (
            <Link
              key={path}
              to={path}
              aria-current={active ? "page" : undefined}
              className="rb-focus-ring flex flex-col items-center gap-1 rounded-lg py-2"
            >
              <Icon className={cn("h-5 w-5 transition-colors", active ? "text-primary" : "text-muted-foreground")} />
              <span className={cn("text-[10px] font-medium transition-colors", active ? "text-primary" : "text-muted-foreground")}>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
};

export default BottomNav;
