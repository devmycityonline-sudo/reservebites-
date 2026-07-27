import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import AuthModal from "@/components/auth/AuthModal";
import { customerAuthSlides } from "@/components/auth/authShowcaseSlides";
import { cn } from "@/lib/utils";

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
  const [slideIndex, setSlideIndex] = useState(0);
  const activeSlide = customerAuthSlides[slideIndex] ?? customerAuthSlides[0];

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % customerAuthSlides.length);
    }, 4200);
    return () => window.clearInterval(timer);
  }, [isOpen]);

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
        className={cn(
          "left-4 right-4 top-[50%] w-auto translate-x-0 translate-y-[-50%] gap-0 overflow-hidden rounded-2xl border-primary/10 bg-card p-0 shadow-[0_24px_60px_-28px_rgba(229,57,53,0.42)]",
          "max-w-md sm:left-[50%] sm:right-auto sm:w-full sm:translate-x-[-50%] md:max-w-3xl",
          "data-[state=open]:slide-in-from-bottom-0 data-[state=closed]:slide-out-to-bottom-0",
        )}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          window.setTimeout(() => focusFirstField(event.currentTarget), 0);
        }}
      >
        <div className="grid md:grid-cols-2">
          <div className="relative hidden min-h-[420px] overflow-hidden md:block">
            <AnimatePresence mode="wait">
              <motion.img
                key={activeSlide.image}
                src={activeSlide.image}
                alt=""
                initial={{ opacity: 0, scale: 1.05 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.55 }}
                className="absolute inset-0 h-full w-full object-cover"
              />
            </AnimatePresence>
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-orange-950/20" />
            <div className="relative z-10 flex h-full flex-col justify-end p-6 text-white">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeSlide.title}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.3 }}
                >
                  <p className="text-xs font-semibold uppercase tracking-wider text-orange-200">ReserveBites</p>
                  <h3 className="mt-2 font-heading text-2xl font-bold leading-tight">{activeSlide.title}</h3>
                  <p className="mt-2 text-sm text-white/85">{activeSlide.subtitle}</p>
                </motion.div>
              </AnimatePresence>
              <div className="mt-4 flex gap-1.5">
                {customerAuthSlides.map((slide, i) => (
                  <button
                    key={slide.image}
                    type="button"
                    aria-label={`Show slide ${i + 1}`}
                    onClick={() => setSlideIndex(i)}
                    className={cn(
                      "h-1.5 rounded-full transition-all",
                      i === slideIndex ? "w-7 bg-orange-400" : "w-1.5 bg-white/35",
                    )}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="p-4 sm:p-6">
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
              <div className="mt-4">
                <AuthModal
                  key={`${activeTab}-${sessionKey}`}
                  activeTab={activeTab}
                  onTabChange={(tab) => setActiveView(tab)}
                  onClose={() => setActiveView("closed")}
                  onAuthSuccess={onAuthSuccess}
                />
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
