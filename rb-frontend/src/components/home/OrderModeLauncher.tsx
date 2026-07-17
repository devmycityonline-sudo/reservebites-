import { useState } from "react";
import { Bike, CarFront, Store, UtensilsCrossed } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ModeNavLink } from "@/hooks/useModeSwitchGuard";
import { ORDER_MODE_HUB_PATHS } from "@/lib/orderMode";

const modes = [
  {
    title: "Delivery",
    desc: "Choose address, browse menu, live cart & checkout.",
    icon: Bike,
    to: ORDER_MODE_HUB_PATHS.delivery,
  },
  {
    title: "Takeaway",
    desc: "Order ahead, select pickup slot, collect faster.",
    icon: Store,
    to: ORDER_MODE_HUB_PATHS.takeaway,
  },
  {
    title: "Dine In",
    desc: "Advance booking, join queue, or direct seating.",
    icon: UtensilsCrossed,
    to: ORDER_MODE_HUB_PATHS.dine_in,
  },
  {
    title: "Drive Through",
    desc: "Number plate flow + ticket-style confirmation.",
    icon: CarFront,
    to: ORDER_MODE_HUB_PATHS.drive_through,
  },
];

const OrderModeLauncher = () => {
  const [open, setOpen] = useState(false);

  return (
    <section className="px-4 mt-4">
      <div className="rounded-2xl border bg-card p-4 shadow-[0_10px_28px_rgba(229,57,53,0.08)] flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Order & Reserve</p>
          <p className="font-heading text-lg font-semibold">Start a premium flow in one tap</p>
          <p className="text-sm text-muted-foreground">Delivery, Takeaway, Dine In, or Drive Through.</p>
        </div>
        <Button className="gradient-primary rounded-xl text-primary-foreground h-11 px-6" onClick={() => setOpen(true)}>
          Start Order
        </Button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-2xl max-w-3xl">
          <DialogHeader>
            <DialogTitle className="font-heading">Choose a mode</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 md:grid-cols-2">
            {modes.map((mode) => (
              <Card key={mode.title} className="rounded-2xl border-0 shadow-[0_10px_28px_rgba(229,57,53,0.08)]">
                <CardContent className="p-5 space-y-3">
                  <mode.icon className="h-6 w-6 text-primary" />
                  <div>
                    <p className="font-heading text-lg font-semibold">{mode.title}</p>
                    <p className="text-sm text-muted-foreground">{mode.desc}</p>
                  </div>
                  <Button
                    asChild
                    className="w-full gradient-primary rounded-xl text-primary-foreground"
                    onClick={() => setOpen(false)}
                  >
                    <ModeNavLink to={mode.to}>Continue</ModeNavLink>
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
};

export default OrderModeLauncher;
