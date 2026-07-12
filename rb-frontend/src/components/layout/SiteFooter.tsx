import { Facebook, Instagram, Twitter, Youtube } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";

const linkClass = "transition-colors hover:text-primary";

const SiteFooter = () => {
  return (
    <footer className="mt-12 bg-zinc-950 text-zinc-200">
      <div className="container max-w-7xl py-12">
        <div className="grid gap-8 md:grid-cols-4">
          <div className="space-y-4">
            <p className="font-heading text-2xl font-bold text-gradient">ReserveBites</p>
            <p className="text-sm text-zinc-400">Premium food ordering, reservations, and table experiences.</p>
            <div className="flex gap-2">
              {[Instagram, Twitter, Facebook, Youtube].map((Icon, index) => (
                <button
                  key={index}
                  className="rounded-full border border-zinc-700 p-2 text-zinc-400 transition-all hover:border-primary hover:text-primary"
                  type="button"
                >
                  <Icon className="h-4 w-4" />
                </button>
              ))}
            </div>
          </div>

          <div>
            <h4 className="font-heading mb-3 font-semibold">Explore</h4>
            <ul className="space-y-2 text-sm text-zinc-400">
              <li className={linkClass}>Delivery</li>
              <li className={linkClass}>Takeaway</li>
              <li className={linkClass}>Dine In</li>
              <li className={linkClass}>Drive Through</li>
            </ul>
          </div>

          <div>
            <h4 className="font-heading mb-3 font-semibold">Company</h4>
            <ul className="space-y-2 text-sm text-zinc-400">
              <li className={linkClass}>About</li>
              <li className={linkClass}>Careers</li>
              <li>
                <Link to="/restaurant" className={linkClass}>
                  Partner with Us
                </Link>
              </li>
              <li>
                <Link to="/delivery-agent" className={linkClass}>
                  Delivery Partner
                </Link>
              </li>
              <li className={linkClass}>Blog</li>
            </ul>
          </div>

          <div>
            <h4 className="font-heading mb-3 font-semibold">Support</h4>
            <ul className="space-y-2 text-sm text-zinc-400">
              <li className={linkClass}>Help Center</li>
              <li className={linkClass}>Sitemap</li>
              <li className={linkClass}>Privacy Policy</li>
              <li className={linkClass}>Terms</li>
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-start justify-between gap-3 border-t border-zinc-800 pt-6 md:flex-row md:items-center">
          <div className="flex gap-2">
            <Button variant="outline" className="rounded-xl border-zinc-700 bg-zinc-900 text-zinc-100 hover:text-primary">
              App Store
            </Button>
            <Button variant="outline" className="rounded-xl border-zinc-700 bg-zinc-900 text-zinc-100 hover:text-primary">
              Google Play
            </Button>
          </div>
          <p className="text-xs text-zinc-500">Copyright © 2026 ReserveBites. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
};

export default SiteFooter;
