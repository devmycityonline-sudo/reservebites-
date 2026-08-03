import { motion } from 'framer-motion';
import { Check, Circle, Minus } from 'lucide-react';

import { REQUIRED_DOCS_LIST } from '@/constants/restaurantPartnerImages';
import { cn } from '@/lib/utils';

/** true = done, false = pending/incomplete, null = optional skipped (neutral). */
export type DocCompletionStatus = boolean | null;

type DocumentsChecklistProps = {
  completed: Record<string, DocCompletionStatus>;
  compact?: boolean;
};

const DocumentsChecklist = ({ completed, compact }: DocumentsChecklistProps) => {
  const trackedDocs = REQUIRED_DOCS_LIST.filter((d) => completed[d.id] !== null);
  const doneCount = trackedDocs.filter((d) => completed[d.id] === true).length;
  const totalCount = trackedDocs.length;

  return (
    <div className={cn('rounded-xl border border-orange-100 bg-gradient-to-br from-orange-50/80 to-white p-3', compact && 'p-2.5')}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-primary">Documents</p>
          <p className="text-[11px] text-muted-foreground">Keep these ready</p>
        </div>
        <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-primary shadow-sm">
          {doneCount}/{totalCount}
        </span>
      </div>

      <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-orange-100">
        <motion.div
          className="h-full rounded-full bg-gradient-to-r from-primary to-orange-400"
          animate={{ width: `${totalCount ? (doneCount / totalCount) * 100 : 0}%` }}
          transition={{ duration: 0.4 }}
        />
      </div>

      <ul className="space-y-2">
        {REQUIRED_DOCS_LIST.map((doc, i) => {
          const status = completed[doc.id];
          const done = status === true;
          const skipped = status === null;

          return (
            <motion.li
              key={doc.id}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.05 }}
              className={cn(
                'flex items-start gap-2.5 rounded-lg border px-2.5 py-2 transition-colors',
                done && 'border-green-200 bg-green-50/80',
                skipped && 'border-gray-100 bg-gray-50/80',
                status === false && 'border-white/80 bg-white/70 hover:border-orange-200',
              )}
            >
              <span className="text-base leading-none">{doc.icon}</span>
              <div className="min-w-0 flex-1">
                <p
                  className={cn(
                    'text-xs font-semibold leading-tight',
                    done && 'text-green-800',
                    skipped && 'text-muted-foreground',
                    status === false && 'text-foreground',
                  )}
                >
                  {doc.title}
                  {skipped ? (
                    <span className="ml-1.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                      Optional
                    </span>
                  ) : null}
                </p>
                <p className="mt-0.5 text-[10px] leading-snug text-muted-foreground">{doc.hint}</p>
              </div>
              <span
                className={cn(
                  'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full',
                  done && 'bg-green-500 text-white',
                  skipped && 'bg-gray-200 text-gray-500',
                  status === false && 'bg-orange-100 text-orange-400',
                )}
              >
                {done ? (
                  <Check className="h-3 w-3" />
                ) : skipped ? (
                  <Minus className="h-3 w-3" />
                ) : (
                  <Circle className="h-3 w-3" />
                )}
              </span>
            </motion.li>
          );
        })}
      </ul>
    </div>
  );
};

export default DocumentsChecklist;
