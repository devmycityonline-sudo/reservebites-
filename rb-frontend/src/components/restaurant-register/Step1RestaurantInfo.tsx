import { motion } from 'framer-motion';
import { CheckCircle2 } from 'lucide-react';

import FormSectionCard from '@/components/restaurant-register/FormSectionCard';
import LocationMap from '@/components/restaurant-register/LocationMap';
import LocationSearch from '@/components/restaurant-register/LocationSearch';
import type { PartnerRegisterForm } from '@/types/partnerRegisterForm';

type Props = {
  form: PartnerRegisterForm;
  onChange: (patch: Partial<PartnerRegisterForm>) => void;
};

const Verified = ({ show }: { show: boolean }) =>
  show ? (
    <motion.span
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      className="flex items-center gap-1 rounded-full bg-green-50 px-2 py-0.5 text-xs font-semibold text-green-600"
    >
      <CheckCircle2 className="h-3.5 w-3.5" /> Verified
    </motion.span>
  ) : null;

const inputClass =
  'border-0 border-b-2 border-gray-200 bg-transparent py-2.5 text-sm outline-none transition-colors focus:border-primary';

const Step1RestaurantInfo = ({ form, onChange }: Props) => {
  return (
    <div>
      <FormSectionCard icon="🍽" title="Restaurant name" desc="Customers will see this name on ReserveBites" delay={0}>
        <div className="flex items-center gap-3">
          <input
            value={form.restaurantName}
            onChange={(e) => onChange({ restaurantName: e.target.value })}
            placeholder="Restaurant name*"
            className={`flex-1 ${inputClass}`}
          />
          <Verified show={form.restaurantName.trim().length >= 2} />
        </div>
      </FormSectionCard>

      <FormSectionCard icon="👤" title="Owner details" desc="We will use these details for all business communications and updates" delay={0.05}>
        <div className="grid gap-4 sm:grid-cols-2">
          <input
            value={form.fullName}
            onChange={(e) => onChange({ fullName: e.target.value })}
            placeholder="Full name*"
            className={inputClass}
          />
          <input
            value={form.email}
            disabled
            placeholder="Email address*"
            className="border-0 border-b-2 border-gray-200 bg-gray-50/80 py-2.5 text-sm text-muted-foreground"
          />
        </div>
        <div className="mt-4 flex items-center gap-2 border-b border-gray-200 pb-2">
          <span>🇮🇳 +91</span>
          <input
            value={form.phone}
            onChange={(e) =>
              onChange({
                phone: e.target.value.replace(/\D/g, '').slice(0, 10),
              })
            }
            placeholder="Phone number*"
            className="w-36 outline-none"
          />
        </div>
        <p className="mt-6 text-sm font-medium">Restaurant&apos;s primary contact number</p>
        <p className="text-xs text-muted-foreground">Customers and delivery partners may call this for order support</p>
        <label className="mt-2 flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.sameAsOwnerPhone}
            onChange={(e) => onChange({ sameAsOwnerPhone: e.target.checked })}
          />
          Same as owner mobile number
        </label>
        {!form.sameAsOwnerPhone ? (
          <input
            value={form.contactPhone}
            onChange={(e) => onChange({ contactPhone: e.target.value.replace(/\D/g, '').slice(0, 10) })}
            placeholder="Contact phone*"
            className="mt-2 w-full border-0 border-b border-gray-200 py-2 outline-none focus:border-primary"
          />
        ) : null}
      </FormSectionCard>

      <FormSectionCard icon="📍" title="Restaurant location" desc="Add your restaurant's location for order pick-up" delay={0.08}>
        <LocationSearch
          onSelect={(lat, lng, areaName, areaSubtext, locality, city, pincode) =>
            onChange({
              latitude: lat,
              longitude: lng,
              areaName,
              areaSubtext,
              locality: locality || areaName,
              city: city || form.city,
              pincode: pincode || form.pincode,
            })
          }
        />
        <LocationMap
          lat={form.latitude}
          lng={form.longitude}
          onLocationChange={(lat, lng, areaName, areaSubtext) =>
            onChange({
              latitude: lat,
              longitude: lng,
              areaName: areaName || form.areaName,
              areaSubtext: areaSubtext || form.areaSubtext,
              locality: areaName || form.locality,
            })
          }
        />
        {form.areaName ? (
          <div className="mt-3">
            <p className="font-semibold">{form.areaName}</p>
            <p className="text-sm text-muted-foreground">{form.areaSubtext}</p>
          </div>
        ) : null}
        <p className="mt-4 text-sm font-medium">Enter the co-ordinates</p>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          <input
            type="number"
            step="any"
            value={form.latitude}
            onChange={(e) => onChange({ latitude: parseFloat(e.target.value) || 0 })}
            placeholder="Latitude"
            className="rounded-lg border border-gray-200 px-3 py-2 text-sm"
          />
          <input
            type="number"
            step="any"
            value={form.longitude}
            onChange={(e) => onChange({ longitude: parseFloat(e.target.value) || 0 })}
            placeholder="Longitude"
            className="rounded-lg border border-gray-200 px-3 py-2 text-sm"
          />
        </div>
        <p className="mt-6 text-sm font-medium">Restaurant address details</p>
        <p className="text-xs text-muted-foreground">Address details are basis the restaurant location mentioned above</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <input
            value={form.shopNo}
            onChange={(e) => onChange({ shopNo: e.target.value })}
            placeholder="Shop no. / building no. (optional)"
            className="border-0 border-b border-gray-200 py-2 outline-none focus:border-primary"
          />
          <input
            value={form.floor}
            onChange={(e) => onChange({ floor: e.target.value })}
            placeholder="Floor / tower (optional)"
            className="border-0 border-b border-gray-200 py-2 outline-none focus:border-primary"
          />
          <input
            value={form.locality}
            onChange={(e) => onChange({ locality: e.target.value })}
            placeholder="Area / Sector / Locality*"
            className="border-0 border-b border-gray-200 py-2 outline-none focus:border-primary"
          />
          <input
            value={form.city}
            onChange={(e) => onChange({ city: e.target.value })}
            placeholder="City*"
            className="border-0 border-b border-gray-200 py-2 outline-none focus:border-primary"
          />
          <input
            value={form.pincode}
            onChange={(e) => onChange({ pincode: e.target.value.replace(/\D/g, '').slice(0, 6) })}
            placeholder="Pincode*"
            className="border-0 border-b border-gray-200 py-2 outline-none focus:border-primary"
          />
        </div>
        <input
          value={form.landmark}
          onChange={(e) => onChange({ landmark: e.target.value })}
          placeholder="Add any nearby landmark (optional)"
          className="mt-3 w-full border-0 border-b border-gray-200 py-2 outline-none focus:border-primary"
        />
        <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
          ℹ️ Please ensure this address matches your FSSAI license
        </div>
      </FormSectionCard>
    </div>
  );
};

export default Step1RestaurantInfo;
