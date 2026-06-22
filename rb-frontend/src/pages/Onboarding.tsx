import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MapPin, ChevronRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const cities = ["Mumbai", "Delhi", "Bangalore", "Hyderabad", "Chennai", "Kolkata", "Pune", "Ahmedabad"];
const preferences = ["North Indian", "South Indian", "Chinese", "Italian", "Fast Food", "Desserts", "Healthy", "Street Food", "Japanese", "Mexican", "Thai", "Korean"];

const Onboarding = () => {
  const [step, setStep] = useState(0);
  const [selectedCity, setSelectedCity] = useState("");
  const [selectedPrefs, setSelectedPrefs] = useState<string[]>([]);
  const navigate = useNavigate();

  const togglePref = (p: string) => {
    setSelectedPrefs((prev) => prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]);
  };

  const handleFinish = () => {
    toast.success("You're all set! 🎉");
    navigate("/");
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-md space-y-8">
        {/* Progress */}
        <div className="flex gap-2">
          {[0, 1].map((s) => (
            <div key={s} className={cn("h-1.5 flex-1 rounded-full transition-colors", step >= s ? "gradient-primary" : "bg-border")} />
          ))}
        </div>

        {step === 0 && (
          <div className="space-y-6 animate-fade-in">
            <div>
              <h2 className="text-2xl font-heading font-bold">Select your city</h2>
              <p className="text-muted-foreground text-sm mt-1">We'll show you the best restaurants nearby</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {cities.map((city) => (
                <button
                  key={city}
                  onClick={() => setSelectedCity(city)}
                  className={cn(
                    "flex items-center gap-2 p-4 rounded-xl border text-left transition-all",
                    selectedCity === city ? "border-primary bg-primary/5 shadow-sm" : "hover:border-primary/30"
                  )}
                >
                  <MapPin className={cn("h-4 w-4", selectedCity === city ? "text-primary" : "text-muted-foreground")} />
                  <span className="font-medium text-sm">{city}</span>
                </button>
              ))}
            </div>
            <Button onClick={() => selectedCity ? setStep(1) : toast.error("Please select a city")} className="w-full h-11 gradient-primary text-primary-foreground font-bold">
              Continue <ChevronRight className="h-4 w-4 ml-1" />
            </Button>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-6 animate-fade-in">
            <div>
              <h2 className="text-2xl font-heading font-bold">What do you love?</h2>
              <p className="text-muted-foreground text-sm mt-1">Pick your favorite cuisines (at least 3)</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {preferences.map((p) => (
                <Badge
                  key={p}
                  variant={selectedPrefs.includes(p) ? "default" : "outline"}
                  className={cn(
                    "px-4 py-2 text-sm cursor-pointer transition-all",
                    selectedPrefs.includes(p) ? "gradient-primary text-primary-foreground border-0" : "hover:border-primary/30"
                  )}
                  onClick={() => togglePref(p)}
                >
                  {p}
                </Badge>
              ))}
            </div>
            <Button
              onClick={() => selectedPrefs.length >= 3 ? handleFinish() : toast.error("Pick at least 3 cuisines")}
              className="w-full h-11 gradient-primary text-primary-foreground font-bold"
            >
              Get Started 🚀
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};

export default Onboarding;
