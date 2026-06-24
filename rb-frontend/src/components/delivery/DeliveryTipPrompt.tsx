import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Star } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { deliveryEarningsApi } from "@/services/deliveryEarningsApi";

const PRESET_TIPS = [10, 20, 50];

type DeliveryTipPromptProps = {
  orderNumber: string;
  agentName?: string | null;
  onTipped?: () => void;
};

const DeliveryTipPrompt = ({ orderNumber, agentName, onTipped }: DeliveryTipPromptProps) => {
  const [custom, setCustom] = useState("");
  const [done, setDone] = useState(false);

  const tipMutation = useMutation({
    mutationFn: (amount: number) => deliveryEarningsApi.submitTip(orderNumber, amount),
    onSuccess: () => {
      toast.success("Thank you for your tip!");
      setDone(true);
      onTipped?.();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  if (done) {
    return (
      <section className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-center">
        <p className="font-semibold text-emerald-800">Thanks for rating your delivery!</p>
      </section>
    );
  }

  return (
    <section className="mb-4 rounded-2xl border border-orange-100 bg-orange-50/60 p-4">
      <h2 className="mb-1 flex items-center gap-2 text-base font-semibold text-slate-800">
        <Star className="h-4 w-4 text-[#f05a28]" />
        Rate your delivery
      </h2>
      <p className="mb-3 text-sm text-muted-foreground">
        {agentName ? `${agentName} delivered your order.` : "Your order was delivered."} Add a tip?
      </p>
      <div className="flex flex-wrap gap-2">
        {PRESET_TIPS.map((amount) => (
          <Button
            key={amount}
            size="sm"
            variant="outline"
            className="border-orange-200 bg-white"
            disabled={tipMutation.isPending}
            onClick={() => void tipMutation.mutateAsync(amount)}
          >
            ₹{amount}
          </Button>
        ))}
        <Button
          size="sm"
          variant="ghost"
          disabled={tipMutation.isPending}
          onClick={() => {
            setDone(true);
            onTipped?.();
          }}
        >
          No tip
        </Button>
      </div>
      <div className="mt-3 flex gap-2">
        <Input
          type="number"
          min={1}
          placeholder="Custom amount"
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
        />
        <Button
          className="bg-[#f05a28] text-white hover:bg-[#d94f21]"
          disabled={tipMutation.isPending || !custom}
          onClick={() => {
            const amount = parseFloat(custom);
            if (amount >= 1) void tipMutation.mutateAsync(amount);
          }}
        >
          Send
        </Button>
      </div>
    </section>
  );
};

export default DeliveryTipPrompt;
