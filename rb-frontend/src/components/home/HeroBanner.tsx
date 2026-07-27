import { motion, useReducedMotion } from "framer-motion";
import heroImage from "@/assets/hero-food.jpg";
import { CravingHeadline } from "@/components/home/CravingHeadline";

const HeroBanner = () => {
  const reduceMotion = useReducedMotion();

  const textWrapProps = reduceMotion
    ? {}
    : {
        initial: "hidden" as const,
        animate: "show" as const,
        variants: {
          hidden: {},
          show: { transition: { staggerChildren: 0.1 } },
        },
      };

  const item = {
    hidden: { opacity: 0, y: 12 },
    show: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.38, ease: [0.22, 1, 0.36, 1] },
    },
  };

  return (
    <section className="relative mx-4 mt-3 h-[180px] overflow-hidden rounded-2xl sm:h-[200px] md:mx-6 md:mt-4 md:h-[260px] md:rounded-3xl lg:mx-8 lg:h-[280px] xl:mx-10">
      <img
        src={heroImage}
        alt="Delicious food spread"
        className="absolute inset-0 h-full w-full object-cover object-center"
        width={1920}
        height={800}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(105deg, rgba(0,0,0,0.72) 0%, rgba(0,0,0,0.42) 42%, rgba(0,0,0,0.12) 72%, transparent 100%)",
        }}
      />
      <div className="relative z-10 flex h-full flex-col justify-center px-5 py-5 sm:px-6 md:px-10 md:py-6">
        <motion.div {...textWrapProps}>
          {reduceMotion ? (
            <>
              <CravingHeadline className="mb-1.5 font-heading text-xl font-bold leading-tight text-primary-foreground sm:text-2xl md:mb-2 md:text-3xl lg:text-4xl" />
              <p className="max-w-md text-xs leading-relaxed text-primary-foreground/85 sm:text-sm md:max-w-lg md:text-base">
                Order from the best restaurants near you — delivery, dine-out, takeaway & more.
              </p>
              <button
                type="button"
                className="mt-3 w-fit rounded-full px-5 py-2 text-sm font-bold text-white transition-[filter] duration-200 hover:brightness-110"
                style={{ background: "#E8612C" }}
              >
                Order Now →
              </button>
            </>
          ) : (
            <>
              <motion.div variants={item}>
                <CravingHeadline className="mb-1.5 font-heading text-xl font-bold leading-tight text-primary-foreground sm:text-2xl md:mb-2 md:text-3xl lg:text-4xl" />
              </motion.div>
              <motion.p
                variants={item}
                className="max-w-md text-xs leading-relaxed text-primary-foreground/85 sm:text-sm md:max-w-lg md:text-base"
              >
                Order from the best restaurants near you — delivery, dine-out, takeaway & more.
              </motion.p>
              <motion.button
                type="button"
                variants={item}
                className="mt-3 w-fit rounded-full px-5 py-2 text-sm font-bold text-white transition-[filter] duration-200 hover:brightness-110"
                style={{ background: "#E8612C" }}
              >
                Order Now →
              </motion.button>
            </>
          )}
        </motion.div>
      </div>
    </section>
  );
};

export default HeroBanner;
