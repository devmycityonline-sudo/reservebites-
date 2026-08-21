import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronDown } from "lucide-react";

import {
  SCROLL_HINT_BOB_DISTANCE_PX,
  SCROLL_HINT_BOB_DURATION_S,
} from "@/lib/adminUserDetailPanelScrollHint";

type AdminUserDetailScrollHintProps = {
  visible: boolean;
};

export default function AdminUserDetailScrollHint({ visible }: AdminUserDetailScrollHintProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <AnimatePresence>
      {visible ? (
        <motion.div
          key="admin-user-detail-scroll-hint"
          className="pointer-events-none absolute inset-x-0 bottom-3 z-10 flex justify-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25, ease: "easeInOut" }}
          aria-hidden
        >
          <div className="rounded-full border border-gray-200/80 bg-white/90 px-2.5 py-1 shadow-sm backdrop-blur-sm">
            <motion.div
              animate={
                prefersReducedMotion ? { y: 0 } : { y: [0, SCROLL_HINT_BOB_DISTANCE_PX, 0] }
              }
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : {
                      duration: SCROLL_HINT_BOB_DURATION_S,
                      repeat: Infinity,
                      ease: "easeInOut",
                    }
              }
            >
              <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" strokeWidth={2.25} />
            </motion.div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

export { SCROLL_HINT_BOB_DURATION_S, SCROLL_HINT_BOB_DISTANCE_PX };
