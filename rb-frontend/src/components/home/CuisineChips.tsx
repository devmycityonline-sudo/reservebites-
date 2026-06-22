import { cuisines } from "@/data/mockData";

const CuisineChips = () => {
  return (
    <section className="px-4 mt-6">
      <h2 className="text-lg font-heading font-semibold mb-3">What's on your mind?</h2>
      <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
        {cuisines.map((c) => (
          <button
            key={c}
            className="px-4 py-2 rounded-full bg-accent text-accent-foreground text-sm font-medium whitespace-nowrap hover:bg-primary hover:text-primary-foreground transition-colors"
          >
            {c}
          </button>
        ))}
      </div>
    </section>
  );
};

export default CuisineChips;
