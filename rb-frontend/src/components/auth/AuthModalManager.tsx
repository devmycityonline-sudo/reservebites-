import { useCallback } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import AuthModal from "@/components/auth/AuthModal";

type AuthModalView = "closed" | "login" | "signup";

const focusFirstField = (container: HTMLElement | null) => {
  if (!container) return;
  const field = container.querySelector<HTMLElement>(
    'input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), select:not([disabled])',
  );
  field?.focus();
};

export const AuthModalManager = ({
  activeView,
  setActiveView,
  onAuthSuccess,
  sessionKey,
}: {
  activeView: AuthModalView;
  setActiveView: (view: AuthModalView) => void;
  onAuthSuccess?: () => void;
  sessionKey: number;
}) => {
  const isOpen = activeView === "login" || activeView === "signup";
  const activeTab = activeView === "signup" ? "signup" : "login";

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (!open) {
        setActiveView("closed");
      }
    },
    [setActiveView],
  );

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogContent
        className="left-4 right-4 top-[50%] w-auto max-w-md translate-x-0 translate-y-[-50%] gap-4 overflow-x-hidden rounded-2xl border-primary/10 bg-card p-4 shadow-[0_24px_60px_-28px_rgba(229,57,53,0.42)] data-[state=open]:slide-in-from-bottom-0 data-[state=closed]:slide-out-to-bottom-0 sm:left-[50%] sm:right-auto sm:w-full sm:translate-x-[-50%] sm:p-6"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          window.setTimeout(() => focusFirstField(event.currentTarget), 0);
        }}
      >
        <DialogHeader className="space-y-2 pr-6 text-left sm:space-y-3">
          <DialogTitle className="font-heading text-xl leading-snug sm:text-2xl">
            {activeTab === "signup" ? "Create your account" : "Log in to ReserveBites"}
          </DialogTitle>
          <DialogDescription>
            {activeTab === "signup"
              ? "Reserve in seconds with one premium profile."
              : "Book top tables in seconds."}
          </DialogDescription>
        </DialogHeader>

        {isOpen && (
          <AuthModal
            key={`${activeTab}-${sessionKey}`}
            activeTab={activeTab}
            onTabChange={(tab) => setActiveView(tab)}
            onClose={() => setActiveView("closed")}
            onAuthSuccess={onAuthSuccess}
          />
        )}
      </DialogContent>
    </Dialog>
  );
};
