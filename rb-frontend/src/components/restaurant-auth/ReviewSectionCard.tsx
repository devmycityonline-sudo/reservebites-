import { Pencil } from 'lucide-react';

type ReviewSectionCardProps = {
  title: string;
  onEdit: () => void;
  children: React.ReactNode;
};

const ReviewSectionCard = ({ title, onEdit, children }: ReviewSectionCardProps) => (
  <div className="relative rounded-xl border border-border bg-card p-4 shadow-sm">
    <div className="mb-3 flex items-center justify-between">
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      <button
        type="button"
        onClick={onEdit}
        className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-primary"
        aria-label={`Edit ${title}`}
      >
        <Pencil className="h-4 w-4" />
      </button>
    </div>
    <div className="space-y-1 text-sm text-muted-foreground">{children}</div>
  </div>
);

export default ReviewSectionCard;
