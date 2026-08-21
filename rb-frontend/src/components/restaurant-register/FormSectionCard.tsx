import { motion } from 'framer-motion';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

type FormSectionCardProps = {
  title: string;
  desc?: string;
  icon?: string;
  iconNode?: ReactNode;
  children: ReactNode;
  className?: string;
  delay?: number;
};

const FormSectionCard = ({
  title,
  desc,
  icon,
  iconNode,
  children,
  className,
  delay = 0,
}: FormSectionCardProps) => (
  <motion.div
    initial={{ opacity: 0, y: 16 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.35, delay, ease: [0.22, 1, 0.36, 1] }}
    className={cn(
      'group mb-5 overflow-hidden rounded-xl border border-orange-100/80 bg-white shadow-sm transition-shadow duration-300 hover:border-orange-200 hover:shadow-md hover:shadow-primary/5',
      className,
    )}
  >
    <div className="h-1 w-full bg-gradient-to-r from-primary/80 via-orange-400/60 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
    <div className="p-6">
      <div className="flex items-start gap-3">
        {iconNode ? (
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600 transition-transform duration-300 group-hover:scale-105">
            {iconNode}
          </span>
        ) : icon ? (
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-lg transition-transform duration-300 group-hover:scale-105">
            {icon}
          </span>
        ) : null}
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold text-foreground">{title}</h3>
          {desc ? <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{desc}</p> : null}
        </div>
      </div>
      <div className="mt-5">{children}</div>
    </div>
  </motion.div>
);

export default FormSectionCard;
