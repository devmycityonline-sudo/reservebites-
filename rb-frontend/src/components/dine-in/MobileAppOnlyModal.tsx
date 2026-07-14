import { useEffect } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";

import { MOBILE_APP_STORE_URL, MOBILE_GOOGLE_PLAY_URL } from "@/constants/mobileAppLinks";
import { cn } from "@/lib/utils";

const BRAND_ORANGE = "#f05a28";

const backdropVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.28, ease: [0.22, 1, 0.36, 1] } },
  exit: { opacity: 0, transition: { duration: 0.2, ease: "easeIn" } },
};

const cardVariants = {
  hidden: { opacity: 0, scale: 0.8, y: 12 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { duration: 0.38, ease: [0.22, 1, 0.36, 1], delay: 0.04 },
  },
  exit: {
    opacity: 0,
    scale: 0.92,
    y: 8,
    transition: { duration: 0.22, ease: "easeIn" },
  },
};

const contentStagger = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.08, delayChildren: 0.12 },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 14 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] },
  },
};

function SmartphoneIllustration({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 88 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden
    >
      <defs>
        <linearGradient id="rb-screen-glow" x1="44" y1="16" x2="44" y2="144" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fff8f5" />
          <stop offset="100%" stopColor="#ffffff" />
        </linearGradient>
        <linearGradient id="rb-accent-glow" x1="44" y1="56" x2="44" y2="104" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={BRAND_ORANGE} stopOpacity="0.18" />
          <stop offset="100%" stopColor={BRAND_ORANGE} stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Outer phone shell */}
      <rect
        x="3"
        y="1.5"
        width="82"
        height="157"
        rx="15"
        stroke={BRAND_ORANGE}
        strokeWidth="2.25"
        fill="white"
      />
      <rect x="5.5" y="4" width="77" height="152" rx="13" fill="#f9fafb" />

      {/* Front camera */}
      <circle cx="44" cy="9.5" r="2.2" fill="#4b5563" />
      <circle cx="44" cy="9.5" r="1.1" fill="#9ca3af" opacity="0.45" />

      {/* Screen bezel */}
      <rect x="10" y="16" width="68" height="128" rx="5" fill="url(#rb-screen-glow)" stroke="#e5e7eb" strokeWidth="1" />
      <ellipse cx="44" cy="80" rx="26" ry="30" fill="url(#rb-accent-glow)" />

      {/* Fork & knife — ReserveBites dine-in motif */}
      <g transform="translate(44, 80)" fill={BRAND_ORANGE}>
        {/* Fork */}
        <path d="M-12 -12v7.5a2.25 2.25 0 0 0 2.25 2.25h.75v11.25h2.25V-2.25h.75A2.25 2.25 0 0 0 -4.5 -4.5V-12h-2.25v7.5a.75.75 0 0 1-.75.75h-.75a.75.75 0 0 1-.75-.75V-12H-12z" />
        <path d="M-10.5 -12h1.5v8.25a.75.75 0 0 1-.75.75h-.75a.75.75 0 0 1-.75-.75V-12h1.5z" opacity="0.75" />
        {/* Knife */}
        <path d="M6 -12h2.25c3.314 0 6 2.686 6 6 0 2.45-1.47 4.55-3.57 5.49L8.25 12H6l2.19-12.51C6.09-.45 4.62-2.55 4.62-5c0-3.314 2.686-6 6-6H6z" />
      </g>

      {/* Home indicator */}
      <rect x="31" y="138.5" width="26" height="4" rx="2" fill="#d1d5db" />
      <rect x="31" y="138.5" width="26" height="4" rx="2" fill={BRAND_ORANGE} opacity="0.35" />
    </svg>
  );
}

/** Official Google Play four-color triangle mark */
function GooglePlayIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path
        fill="#EA4335"
        d="M1.956 1.28C1.72 1.574 1.57 1.958 1.57 2.382v19.236c0 .424.15.808.386 1.102l.01-.006 10.753-10.753v-.18L1.966 1.286l-.01-.006z"
      />
      <path
        fill="#FBBC04"
        d="m15.853 15.147-3.53-3.53 3.53-3.53 4.425 2.61a1.527 1.527 0 0 1 0 2.64l-4.425 2.61z"
      />
      <path
        fill="#4285F4"
        d="M1.956 1.28 12.709 12.033l3.114-3.114 4.425-2.61A1.527 1.527 0 0 0 21.43 4.573L15.853 1.28H1.956z"
      />
      <path
        fill="#34A853"
        d="M1.956 22.718 15.853 22.72l5.577-3.293a1.527 1.527 0 0 0 .452-1.85l-3.114-3.114L12.709 12.033 1.956 22.718z"
      />
    </svg>
  );
}

/** Official Apple logo silhouette */
function AppleIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path
        fill="#000000"
        d="M17.05 20.28c-.98.95-2.05.88-3.08.4-1.09-.5-2.08-.48-3.24 0-1.44.62-2.2.44-3.06-.4C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09l.01-.01zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z"
      />
    </svg>
  );
}

type MobileAppOnlyModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export default function MobileAppOnlyModal({ open, onOpenChange }: MobileAppOnlyModalProps) {
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onOpenChange(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
          <motion.button
            type="button"
            aria-label="Close modal backdrop"
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            variants={backdropVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={() => onOpenChange(false)}
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="mobile-app-modal-title"
            aria-describedby="mobile-app-modal-description"
            className="relative w-full max-w-md"
            variants={cardVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
          >
            <div
              className={cn(
                "relative rounded-3xl p-[1px]",
                "bg-gradient-to-br from-[#f05a28] via-[#ff9f6b] to-[#1f8ef1]",
                "shadow-[0_0_0_1px_rgba(255,255,255,0.08),0_24px_60px_-12px_rgba(240,90,40,0.35),0_12px_32px_-8px_rgba(31,142,241,0.2)]",
              )}
            >
              <div className="relative overflow-hidden rounded-[calc(1.5rem-1px)] bg-white px-6 pb-6 pt-8">
                <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-[#fff2ec] blur-2xl" />
                <div className="pointer-events-none absolute -bottom-12 -left-8 h-32 w-32 rounded-full bg-[#eef6ff] blur-2xl" />

                <motion.button
                  type="button"
                  aria-label="Close"
                  className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-gray-200/80 bg-white/90 text-gray-500 shadow-sm backdrop-blur-sm"
                  onClick={() => onOpenChange(false)}
                  whileHover={{ scale: 1.08, rotate: 90, color: "#f05a28" }}
                  whileTap={{ scale: 0.92 }}
                  transition={{ type: "spring", stiffness: 420, damping: 22 }}
                >
                  <X className="h-4 w-4" />
                </motion.button>

                <motion.div
                  className="relative z-[1] flex flex-col items-center text-center"
                  variants={contentStagger}
                  initial="hidden"
                  animate="visible"
                >
                  <motion.div
                    variants={itemVariants}
                    className="relative mb-5 flex h-[7.5rem] w-full items-center justify-center"
                  >
                    <motion.span
                      className="absolute h-24 w-24 rounded-full bg-[#fff2ec]"
                      animate={{ scale: [1, 1.12, 1], opacity: [0.5, 0.85, 0.5] }}
                      transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
                    />
                    <motion.div
                      className="relative drop-shadow-[0_8px_24px_rgba(240,90,40,0.22)]"
                      animate={{ y: [0, -6, 0] }}
                      transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
                    >
                      <SmartphoneIllustration className="h-[7.5rem] w-auto" />
                    </motion.div>
                  </motion.div>

                  <motion.h2
                    id="mobile-app-modal-title"
                    variants={itemVariants}
                    className="text-xl font-bold tracking-tight text-gray-900 sm:text-2xl"
                  >
                    Available on Mobile App Only
                  </motion.h2>

                  <motion.p
                    id="mobile-app-modal-description"
                    variants={itemVariants}
                    className="mt-2 max-w-sm text-sm leading-relaxed text-gray-500"
                  >
                    QR scanning, table booking, and menu browsing are exclusive to the ReserveBites
                    mobile app. Download now for the full dine-in experience.
                  </motion.p>

                  <motion.div
                    variants={itemVariants}
                    className="mt-6 grid w-full grid-cols-2 gap-3"
                  >
                    <motion.a
                      href={MOBILE_GOOGLE_PLAY_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-3 text-sm font-semibold text-gray-900 shadow-sm"
                      whileHover={{ scale: 1.04, y: -1 }}
                      whileTap={{ scale: 0.97 }}
                      transition={{ type: "spring", stiffness: 400, damping: 20 }}
                    >
                      <GooglePlayIcon className="h-5 w-5 shrink-0" />
                      Google Play
                    </motion.a>
                    <motion.a
                      href={MOBILE_APP_STORE_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-3 text-sm font-semibold text-gray-900 shadow-sm"
                      whileHover={{ scale: 1.04, y: -1 }}
                      whileTap={{ scale: 0.97 }}
                      transition={{ type: "spring", stiffness: 400, damping: 20 }}
                    >
                      <AppleIcon className="h-5 w-5 shrink-0" />
                      App Store
                    </motion.a>
                  </motion.div>
                </motion.div>
              </div>
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
