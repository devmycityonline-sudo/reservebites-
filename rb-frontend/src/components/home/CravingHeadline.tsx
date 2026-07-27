import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

const CRAVING_WORDS = [
  "delicious",
  "amazing",
  "spicy",
  "tasty",
  "fresh",
  "savory",
  "crispy",
  "flavorful",
] as const;

const WORD_ROTATE_MS = 2800;

/** "Craving something {rotating word}?" — keeps "Craving something" fixed. */
export function CravingHeadline({ className }: { className?: string }) {
  const [index, setIndex] = useState(0);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (reduceMotion) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % CRAVING_WORDS.length);
    }, WORD_ROTATE_MS);
    return () => window.clearInterval(timer);
  }, [reduceMotion]);

  const word = CRAVING_WORDS[index];

  return (
    <h1 className={cn(className)}>
      Craving something{" "}
      <span className="relative inline-grid align-baseline">
        <span className="invisible col-start-1 row-start-1 whitespace-nowrap" aria-hidden>
          flavorful?
        </span>
        <span className="relative col-start-1 row-start-1 inline-flex h-[1.2em] items-end overflow-hidden pb-[0.08em]">
          {reduceMotion ? (
            <span className="text-gradient inline-block whitespace-nowrap">{word}?</span>
          ) : (
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={word}
                className="text-gradient inline-block whitespace-nowrap will-change-transform"
                initial={{ y: "100%", opacity: 0 }}
                animate={{ y: "0%", opacity: 1 }}
                exit={{ y: "-100%", opacity: 0 }}
                transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                aria-live="polite"
              >
                {word}?
              </motion.span>
            </AnimatePresence>
          )}
        </span>
      </span>
    </h1>
  );
}
