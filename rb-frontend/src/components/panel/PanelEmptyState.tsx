import { Button } from "@/components/ui/button";

type PanelEmptyStateProps = {
  title: string;
  description: string;
  ctaLabel: string;
  onCtaClick?: () => void;
};

const PanelEmptyState = ({ title, description, ctaLabel, onCtaClick }: PanelEmptyStateProps) => {
  return (
    <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-10 text-center">
      <div className="mx-auto mb-3 grid h-20 w-20 place-items-center rounded-full bg-orange-50 text-4xl">📂</div>
      <p className="text-lg font-bold text-gray-900">{title}</p>
      <p className="mx-auto mt-1 max-w-lg text-sm text-gray-500">{description}</p>
      <Button className="mt-4 rounded-xl bg-orange-500 text-white hover:bg-orange-600" onClick={onCtaClick}>
        {ctaLabel}
      </Button>
    </div>
  );
};

export default PanelEmptyState;
