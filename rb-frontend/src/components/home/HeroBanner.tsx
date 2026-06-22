import heroImage from "@/assets/hero-food.jpg";

const HeroBanner = () => {
  return (
    <section className="relative overflow-hidden rounded-2xl mx-4 mt-4 h-72 md:h-[420px]">
      <img
        src={heroImage}
        alt="Delicious food spread"
        className="absolute inset-0 w-full h-full object-cover"
        width={1920}
        height={800}
      />
      <div className="absolute inset-0" style={{ background: "linear-gradient(to right, rgba(0,0,0,0.78) 0%, rgba(0,0,0,0.35) 55%, transparent 100%)" }} />
      <div className="relative z-10 h-full flex flex-col justify-end p-6 md:p-10">
        <h1 className="text-3xl md:text-5xl font-heading font-bold text-primary-foreground mb-2 animate-fade-in">
          Craving something <span className="text-gradient">delicious?</span>
        </h1>
        <p className="text-primary-foreground/80 text-sm md:text-base max-w-sm md:max-w-lg animate-slide-up" style={{ animationDelay: "0.2s" }}>
          Order from the best restaurants near you — delivery, dine-out, takeaway & more.
        </p>
        <button
          type="button"
          className="mt-4 w-fit rounded-full px-6 py-2.5 text-sm font-bold text-white transition-[filter] duration-200 hover:brightness-110"
          style={{ background: "#E8612C" }}
        >
          Order Now →
        </button>
      </div>
    </section>
  );
};

export default HeroBanner;
