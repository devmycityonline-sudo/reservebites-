import { Pencil } from 'lucide-react';

type ReviewRowProps = {
  label: string;
  value: string;
  onEdit: () => void;
};

const ReviewRow = ({ label, value, onEdit }: ReviewRowProps) => (
  <div className="flex items-start justify-between gap-3 border-b border-gray-100 py-3 last:border-0">
    <div className="min-w-0 flex-1">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-sm font-medium text-foreground">{value || '—'}</p>
    </div>
    <button
      type="button"
      onClick={onEdit}
      className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center text-muted-foreground hover:text-primary"
      aria-label={`Edit ${label}`}
    >
      <Pencil className="h-3.5 w-3.5" />
    </button>
  </div>
);

export default ReviewRow;
