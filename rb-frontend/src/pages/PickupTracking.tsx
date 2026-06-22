import { useEffect, useMemo, useState } from "react";
import AppLayout from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Clock3, MapPin, Navigation, PackageCheck } from "lucide-react";

const flow = ["Order Placed", "Preparing", "Ready for Pickup", "Picked Up"];

const PickupTracking = () => {
  const [activeStep, setActiveStep] = useState(1);
  const [remainingSeconds, setRemainingSeconds] = useState(17 * 60);

  useEffect(() => {
    const timer = setInterval(() => {
      setRemainingSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const countdown = useMemo(() => {
    const minutes = String(Math.floor(remainingSeconds / 60)).padStart(2, "0");
    const seconds = String(remainingSeconds % 60).padStart(2, "0");
    return `${minutes}:${seconds}`;
  }, [remainingSeconds]);

  return (
    <AppLayout>
      <div className="container mx-auto max-w-3xl py-6">
        <div className="mb-5 rounded-2xl border bg-card p-4">
          <p className="text-xs text-muted-foreground">Order Token</p>
          <h1 className="font-heading text-4xl font-extrabold tracking-wide text-primary">A-142</h1>
          <p className="mt-1 text-sm text-muted-foreground">Show this token at the counter for quick pickup.</p>
        </div>

        <div className="mb-5 rounded-2xl border bg-card p-4">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold">Pickup Status</h2>
            <Badge variant="secondary" className="gap-1">
              <Clock3 className="h-3.5 w-3.5" />
              Live
            </Badge>
          </div>
          <div className="space-y-3">
            {flow.map((label, index) => {
              const isDone = index < activeStep;
              const isActive = index === activeStep;
              return (
                <div key={label} className="flex items-start gap-3">
                  <div className="mt-0.5 flex flex-col items-center">
                    <div
                      className={`h-4 w-4 rounded-full border-2 ${
                        isDone ? "border-primary bg-primary" : isActive ? "border-primary bg-primary/20 animate-pulse" : "border-muted-foreground/30"
                      }`}
                    />
                    {index !== flow.length - 1 && (
                      <div className={`mt-1 h-7 w-0.5 ${isDone ? "bg-primary" : "bg-muted-foreground/20"}`} />
                    )}
                  </div>
                  <div className="pb-1">
                    <p className={`text-sm font-medium ${isActive ? "text-primary" : ""}`}>{label}</p>
                    {isActive && <p className="text-xs text-muted-foreground">Current active step</p>}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-4 flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setActiveStep((prev) => Math.max(prev - 1, 0))}>Previous</Button>
            <Button size="sm" onClick={() => setActiveStep((prev) => Math.min(prev + 1, flow.length - 1))}>Advance Status</Button>
          </div>
        </div>

        <div className="mb-5 grid gap-4 md:grid-cols-2">
          <section className="rounded-2xl border bg-card p-4">
            <h2 className="mb-1 text-base font-semibold">Restaurant</h2>
            <p className="font-medium">Spice Garden</p>
            <p className="mt-1 text-sm text-muted-foreground">Satellite Road, near Iskcon Cross Road, Ahmedabad</p>
            <Button variant="outline" className="mt-3 gap-2">
              <Navigation className="h-4 w-4" />
              Get Directions
            </Button>
          </section>

          <section className="rounded-2xl border bg-card p-4">
            <h2 className="mb-1 text-base font-semibold">Estimated Ready In</h2>
            <p className="font-heading text-4xl font-extrabold text-primary">{countdown}</p>
            <p className="mt-1 text-sm text-muted-foreground">Kitchen is preparing your order right now.</p>
            <Button className="mt-3 w-full">I've Arrived</Button>
          </section>
        </div>

        <section className="rounded-2xl border bg-card p-4">
          <h2 className="mb-3 text-base font-semibold">Order Summary</h2>
          <div className="space-y-2">
            <div className="flex items-center justify-between rounded-xl border bg-background p-3">
              <div>
                <p className="text-sm font-medium">Paneer Tikka Wrap</p>
                <p className="text-xs text-muted-foreground">Qty 2</p>
              </div>
              <p className="text-sm font-semibold">Rs 398</p>
            </div>
            <div className="flex items-center justify-between rounded-xl border bg-background p-3">
              <div>
                <p className="text-sm font-medium">Peri Peri Fries</p>
                <p className="text-xs text-muted-foreground">Qty 1</p>
              </div>
              <p className="text-sm font-semibold">Rs 149</p>
            </div>
            <div className="flex items-center justify-between rounded-xl border bg-background p-3">
              <div className="flex items-center gap-2">
                <PackageCheck className="h-4 w-4 text-primary" />
                <p className="text-sm font-medium">Packed with cutlery and tissues</p>
              </div>
              <p className="text-sm font-semibold">Rs 0</p>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between border-t pt-3">
            <p className="text-sm text-muted-foreground">Pickup Total</p>
            <p className="text-lg font-bold">Rs 547</p>
          </div>
        </section>

        <div className="mt-5 rounded-2xl border bg-card p-3 text-sm text-muted-foreground">
          <p className="flex items-center gap-2"><MapPin className="h-4 w-4 text-primary" /> Reach before the timer ends for the best food quality.</p>
        </div>
      </div>
    </AppLayout>
  );
};

export default PickupTracking;
