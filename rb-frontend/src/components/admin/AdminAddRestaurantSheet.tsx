import { useState } from "react";

import {
  AdminAddRestaurantWizard,
  type AdminAddRestaurantResult,
} from "@/components/admin/AdminAddRestaurantWizard";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (result: AdminAddRestaurantResult) => void;
};

export function AdminAddRestaurantSheet({ open, onOpenChange, onCreated }: Props) {
  const [wizardKey, setWizardKey] = useState(0);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setWizardKey((value) => value + 1);
    }
    onOpenChange(nextOpen);
  };

  const handleSuccess = (result: AdminAddRestaurantResult) => {
    setWizardKey((value) => value + 1);
    onCreated(result);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-5xl gap-0 overflow-y-auto rounded-2xl p-6 sm:p-8">
        <DialogHeader className="space-y-1.5 pb-4 text-left">
          <DialogTitle>Add Restaurant</DialogTitle>
          <DialogDescription>
            Creates a live partner restaurant (owner logs in via email OTP at /restaurant/login).
          </DialogDescription>
        </DialogHeader>

        <AdminAddRestaurantWizard
          key={wizardKey}
          onSuccess={handleSuccess}
          onCancel={() => handleOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
