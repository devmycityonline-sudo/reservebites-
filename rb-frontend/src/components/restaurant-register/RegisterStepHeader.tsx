import { motion } from 'framer-motion';

import { PARTNER_STEPS, TOTAL_REGISTER_STEPS } from '@/constants/restaurantPartnerImages';

type RegisterStepHeaderProps = {
  step: number;
  progress: number;
};

const STEP_HINTS: Record<number, string> = {
  1: 'Tell us about your restaurant and where customers can pick up orders.',
  2: 'Add photos, menus, cuisines, and your operating hours.',
  3: 'Upload compliance documents and bank details, then submit.',
};

const RegisterStepHeader = ({ step, progress }: RegisterStepHeaderProps) => {
  const meta = PARTNER_STEPS[step - 1];
  if (!meta) return null;

  return (
    <motion.div
      key={step}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="mb-6"
    >
      <div className="mb-3 flex items-center justify-between gap-4">
        <p className="text-xs font-semibold uppercase tracking-widest text-primary">
          Step {step} of {TOTAL_REGISTER_STEPS}
        </p>
        <p className="text-xs font-medium text-muted-foreground">{progress}% complete</p>
      </div>
      <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-orange-100">
        <motion.div
          className="h-full rounded-full bg-gradient-to-r from-primary to-orange-400"
          initial={{ width: 0 }}
          animate={{ width: `${progress}%` }}
          transition={{ duration: 0.5, ease: 'easeOut' }}
        />
      </div>
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-orange-500 text-xl shadow-md shadow-primary/25">
          {meta.icon}
        </span>
        <div>
          <h2 className="font-heading text-xl font-bold text-foreground sm:text-2xl">{meta.title}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{STEP_HINTS[step]}</p>
        </div>
      </div>
    </motion.div>
  );
};

export default RegisterStepHeader;
