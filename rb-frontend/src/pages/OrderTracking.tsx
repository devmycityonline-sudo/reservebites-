import AppLayout from "@/components/layout/AppLayout";
import { ArrowLeft, Phone, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

const steps = [
  { label: "Order Placed", time: "12:30 PM", done: true },
  { label: "Confirmed", time: "12:31 PM", done: true },
  { label: "Preparing", time: "12:35 PM", done: true },
  { label: "On the Way", time: "12:55 PM", done: false, active: true },
  { label: "Delivered", time: "~1:10 PM", done: false },
];

const OrderTracking = () => {
  return (
    <AppLayout>
      <div className="container max-w-lg py-4">
        <div className="flex items-center gap-3 mb-6">
          <Link to="/orders"><Button variant="ghost" size="icon"><ArrowLeft className="h-5 w-5" /></Button></Link>
          <h1 className="text-xl font-heading font-bold">Order #RB2847</h1>
        </div>

        {/* Map placeholder */}
        <div className="relative h-48 rounded-xl bg-muted mb-6 overflow-hidden">
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="text-center">
              <p className="text-4xl mb-2">🛵</p>
              <p className="text-sm text-muted-foreground">Live tracking map</p>
            </div>
          </div>
          <div className="absolute bottom-0 left-0 right-0 h-1 gradient-primary" style={{ width: "65%" }} />
        </div>

        {/* ETA */}
        <div className="bg-card rounded-xl border p-4 mb-6 text-center">
          <p className="text-sm text-muted-foreground">Estimated delivery</p>
          <p className="text-3xl font-heading font-bold text-gradient">15 min</p>
          <p className="text-xs text-muted-foreground mt-1">Your rider Rahul is on the way</p>
        </div>

        {/* Status Steps */}
        <div className="bg-card rounded-xl border p-4 mb-6">
          <div className="space-y-0">
            {steps.map((step, i) => (
              <div key={step.label} className="flex gap-4">
                <div className="flex flex-col items-center">
                  <div className={cn(
                    "w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0",
                    step.done ? "gradient-primary border-0" : step.active ? "border-primary bg-primary/20" : "border-border"
                  )}>
                    {step.done && <span className="text-primary-foreground text-[8px]">✓</span>}
                  </div>
                  {i < steps.length - 1 && (
                    <div className={cn("w-0.5 h-10", step.done ? "bg-primary" : "bg-border")} />
                  )}
                </div>
                <div className="pb-8">
                  <p className={cn("text-sm font-medium", step.done || step.active ? "text-foreground" : "text-muted-foreground")}>{step.label}</p>
                  <p className="text-xs text-muted-foreground">{step.time}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Actions */}
        <div className="flex gap-3">
          <Button variant="outline" className="flex-1 gap-2"><Phone className="h-4 w-4" /> Call Rider</Button>
          <Button variant="outline" className="flex-1 gap-2"><MessageCircle className="h-4 w-4" /> Chat</Button>
        </div>

        {/* Order summary */}
        <div className="bg-card rounded-xl border p-4 mt-6">
          <h3 className="font-heading font-semibold text-sm mb-3">Order Summary</h3>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">2x Butter Chicken</span><span>₹698</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">3x Garlic Naan</span><span>₹207</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">1x Chicken Biryani</span><span>₹329</span></div>
            <div className="flex justify-between font-bold border-t pt-2 mt-2"><span>Total</span><span>₹1,234</span></div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
};

export default OrderTracking;
