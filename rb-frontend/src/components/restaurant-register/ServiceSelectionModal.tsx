import { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import ServiceCard from '@/components/restaurant-auth/ServiceCard';
import { SERVICE_TYPE_OPTIONS } from '@/types/restaurantRegister';

const SERVICE_DESCRIPTIONS: Record<string, string> = {
  dine_in: 'Guests dine at your restaurant',
  takeaway: 'Customers pick up their order',
  drive_through: 'Order from their car',
  delivery: 'Deliver to customer doorstep',
};

type ServiceSelectionModalProps = {
  onContinue: (serviceTypes: string[]) => void;
};

const ServiceSelectionModal = ({ onContinue }: ServiceSelectionModalProps) => {
  const navigate = useNavigate();
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState('');

  const toggle = (value: string) => {
    setError('');
    setSelected((prev) =>
      prev.includes(value) ? prev.filter((s) => s !== value) : [...prev, value],
    );
  };

  const handleContinue = () => {
    if (!selected.length) {
      setError('Please select at least one service type');
      return;
    }
    onContinue(selected);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" aria-hidden />

      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="relative z-10 w-full max-w-lg rounded-2xl border border-orange-100 bg-white shadow-2xl shadow-orange-500/10"
        role="dialog"
        aria-modal="true"
        aria-labelledby="service-modal-title"
      >
        <button
          type="button"
          onClick={() => navigate('/restaurant')}
          className="absolute right-4 top-4 rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-orange-50 hover:text-foreground"
          aria-label="Close"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="border-b border-orange-100 px-6 pb-4 pt-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">Next step</p>
          <h2 id="service-modal-title" className="mt-1 font-heading text-xl font-bold">
            What services will you offer?
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Select all that apply. You can update these later from your dashboard.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 px-6 py-5">
          {SERVICE_TYPE_OPTIONS.map((service) => (
            <ServiceCard
              key={service.value}
              value={service.value}
              label={service.label}
              description={SERVICE_DESCRIPTIONS[service.value] ?? ''}
              selected={selected.includes(service.value)}
              onToggle={() => toggle(service.value)}
            />
          ))}
        </div>

        {error ? <p className="px-6 text-sm text-red-600">{error}</p> : null}

        <div className="flex items-center justify-end gap-3 border-t border-orange-100 px-6 py-4">
          <button
            type="button"
            onClick={() => navigate('/restaurant')}
            className="rounded-lg px-4 py-2.5 text-sm font-medium text-muted-foreground hover:bg-orange-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleContinue}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-2.5 text-sm font-semibold text-white shadow-md shadow-primary/20 hover:bg-primary/90"
          >
            Continue
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </motion.div>
    </div>
  );
};

export default ServiceSelectionModal;
