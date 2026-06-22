import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { UtensilsCrossed } from "lucide-react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-background via-orange-50/30 to-background px-4">
      <div className="w-full max-w-2xl rounded-3xl border bg-card p-8 text-center shadow-lg">
        <p className="text-sm font-semibold uppercase tracking-wider text-primary">ReserveBites</p>

        <div className="mx-auto mt-4 flex h-24 w-24 items-center justify-center rounded-full border-4 border-primary/20 bg-primary/10">
          <UtensilsCrossed className="h-11 w-11 text-primary" />
        </div>

        <p className="mt-5 text-5xl font-extrabold">404</p>
        <h1 className="mt-2 text-3xl font-heading font-bold">Oops! Page not found</h1>
        <p className="mx-auto mt-3 max-w-xl text-muted-foreground">
          Looks like this page went out for delivery and never came back.
        </p>

        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link to="/">
            <Button className="min-w-36">Go Home</Button>
          </Link>
          <Link to="/restaurants">
            <Button variant="outline" className="min-w-44">Browse Restaurants</Button>
          </Link>
          <Link to="/orders">
            <Button variant="outline" className="min-w-36">View Orders</Button>
          </Link>
        </div>

        <p className="mt-5 text-xs text-muted-foreground">
          Requested path: <span className="font-medium">{location.pathname}</span>
        </p>
      </div>
    </div>
  );
};

export default NotFound;
