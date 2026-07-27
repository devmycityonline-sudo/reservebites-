import { Facebook, Instagram, Twitter, Youtube } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ModeNavLink } from "@/hooks/useModeSwitchGuard";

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
              <a
                href="https://instagram.com/reservebites"
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-full border border-zinc-700 p-2 text-zinc-400 transition-all hover:border-primary hover:text-primary"
              >
                <Instagram className="h-4 w-4" />
              </a>
              <a
                href="https://twitter.com/reservebites"
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-full border border-zinc-700 p-2 text-zinc-400 transition-all hover:border-primary hover:text-primary"
              >
                <Twitter className="h-4 w-4" />
              </a>
              <a
                href="https://facebook.com/reservebites"
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-full border border-zinc-700 p-2 text-zinc-400 transition-all hover:border-primary hover:text-primary"
              >
                <Facebook className="h-4 w-4" />
              </a>
              <a
                href="https://youtube.com/@reservebites"
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-full border border-zinc-700 p-2 text-zinc-400 transition-all hover:border-primary hover:text-primary"
              >
                <Youtube className="h-4 w-4" />
              </a>
            </div>
          </div>

          <div>
            <h4 className="font-heading mb-3 font-semibold">Explore</h4>
            <ul className="space-y-2 text-sm text-zinc-400">
              <li>
                <ModeNavLink to="/delivery" className={linkClass}>
                  Delivery
                </ModeNavLink>
              </li>
              <li>
                <ModeNavLink to="/takeaway" className={linkClass}>
                  Takeaway
                </ModeNavLink>
              </li>
              <li>
                <ModeNavLink to="/dine-in" className={linkClass}>
                  Dine In
                </ModeNavLink>
              </li>
              <li>
                <ModeNavLink to="/drive-through" className={linkClass}>
                  Drive Through
                </ModeNavLink>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-heading mb-3 font-semibold">Company</h4>
            <ul className="space-y-2 text-sm text-zinc-400">
              <li>
                <Link to="/about" className={linkClass}>
                  About
                </Link>
              </li>
              <li>
                <Link to="/careers" className={linkClass}>
                  Careers
                </Link>
              </li>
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
              <li>
                <Link to="/blog" className={linkClass}>
                  Blog
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-heading mb-3 font-semibold">Support</h4>
            <ul className="space-y-2 text-sm text-zinc-400">
              <li>
                <Link to="/help" className={linkClass}>
                  Help Center
                </Link>
              </li>
              <li>
                <Link to="/sitemap" className={linkClass}>
                  Sitemap
                </Link>
              </li>
              <li>
                <Link to="/privacy" className={linkClass}>
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/terms" className={linkClass}>
                  Terms
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-start justify-between gap-3 border-t border-zinc-800 pt-6 md:flex-row md:items-center">
          <div className="flex gap-2">
            <Button
              variant="outline"
              className="rounded-xl border-zinc-700 bg-zinc-900 text-zinc-100 hover:text-primary"
              onClick={() => toast("Coming soon! Our app is on the way.")}
            >
              App Store
            </Button>
            <Button
              variant="outline"
              className="rounded-xl border-zinc-700 bg-zinc-900 text-zinc-100 hover:text-primary"
              onClick={() => toast("Coming soon! Our app is on the way.")}
            >
              Google Play
            </Button>
          </div>
          <p className="text-xs text-zinc-500">Copyright © {new Date().getFullYear()} ReserveBites. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
};

export default SiteFooter;
