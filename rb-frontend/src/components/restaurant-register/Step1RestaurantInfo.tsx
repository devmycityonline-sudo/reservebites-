import { motion } from 'framer-motion';
import { CheckCircle2 } from 'lucide-react';

import FormField from '@/components/restaurant-register/FormField';
import FormSectionCard from '@/components/restaurant-register/FormSectionCard';
import LocationMap from '@/components/restaurant-register/LocationMap';
import LocationSearch from '@/components/restaurant-register/LocationSearch';
import type { RegisterFieldErrors } from '@/lib/registerValidation';
import type { PartnerRegisterForm } from '@/types/partnerRegisterForm';

type Props = {
  form: PartnerRegisterForm;
  onChange: (patch: Partial<PartnerRegisterForm>) => void;
  fieldErrors: RegisterFieldErrors;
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
  'w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/15';

const underlineInputClass =
  'w-full border-0 border-b-2 border-gray-200 bg-transparent py-2.5 text-sm outline-none transition-colors focus:border-primary';

const Step1RestaurantInfo = ({ form, onChange, fieldErrors }: Props) => {
  return (
    <div>
      <FormSectionCard icon="🍽" title="Restaurant name" desc="Customers will see this name on ReserveBites" delay={0}>
        <FormField
          label="Restaurant name"
          htmlFor="restaurantName"
          error={fieldErrors.restaurantName}
          required
        >
          <div className="flex items-center gap-3">
            <input
              id="restaurantName"
              value={form.restaurantName}
              onChange={(e) => onChange({ restaurantName: e.target.value })}
              placeholder="Enter your restaurant name"
              className={underlineInputClass}
            />
            <Verified show={form.restaurantName.trim().length >= 2} />
          </div>
        </FormField>
      </FormSectionCard>

      <FormSectionCard icon="🏪" title="Outlets" desc="How many outlets will you operate on ReserveBites? You register your primary location now and can add more branches after approval." delay={0.02}>
        <FormField
          label="Number of outlets"
          htmlFor="numberOfOutlets"
          error={fieldErrors.numberOfOutlets}
          required
        >
          <input
            id="numberOfOutlets"
            type="number"
            min={1}
            max={10}
            value={form.numberOfOutlets}
            onChange={(e) => onChange({ numberOfOutlets: Math.max(1, Number(e.target.value) || 1) })}
            className={inputClass}
          />
        </FormField>
      </FormSectionCard>

      <FormSectionCard icon="👤" title="Owner details" desc="We will use these details for all business communications and updates" delay={0.05}>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Full name" htmlFor="fullName" error={fieldErrors.fullName} required>
            <input
              id="fullName"
              value={form.fullName}
              onChange={(e) => onChange({ fullName: e.target.value })}
              placeholder="Enter owner's full name"
              className={underlineInputClass}
            />
          </FormField>
          <FormField label="Email address" htmlFor="email">
            <input
              id="email"
              value={form.email}
              disabled
              placeholder="Verified email address"
              className="w-full rounded-lg border border-gray-200 bg-gray-50/80 px-3 py-2.5 text-sm text-muted-foreground"
            />
          </FormField>
        </div>

        <FormField
          label="Phone number"
          htmlFor="phone"
          error={fieldErrors.phone}
          hint="e.g. +91 98765 43210"
          required
          className="mt-4"
        >
          <div className="flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2.5">
            <span className="text-sm text-muted-foreground">🇮🇳 +91</span>
            <input
              id="phone"
              value={form.phone}
              onChange={(e) =>
                onChange({
                  phone: e.target.value.replace(/\D/g, '').slice(0, 10),
                })
              }
              placeholder="Enter 10-digit mobile number"
              className="flex-1 outline-none"
            />
          </div>
        </FormField>

        <FormField
          label="Restaurant contact number"
          htmlFor="contactPhone"
          error={fieldErrors.contactPhone}
          hint="Customers and delivery partners may call this for order support"
          className="mt-6"
        >
          <label className="mb-2 flex items-center gap-2 text-sm text-muted-foreground">
            <input
              type="checkbox"
              checked={form.sameAsOwnerPhone}
              onChange={(e) => onChange({ sameAsOwnerPhone: e.target.checked })}
            />
            Same as owner mobile number
          </label>
          {!form.sameAsOwnerPhone ? (
            <div className="flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2.5">
              <span className="text-sm text-muted-foreground">🇮🇳 +91</span>
              <input
                id="contactPhone"
                value={form.contactPhone}
                onChange={(e) => onChange({ contactPhone: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                placeholder="Enter restaurant contact number"
                className="flex-1 outline-none"
              />
            </div>
          ) : null}
        </FormField>
      </FormSectionCard>

      <FormSectionCard icon="📍" title="Restaurant location" desc="Add your restaurant's location for order pick-up" delay={0.08}>
        <FormField
          label="Search location"
          htmlFor="location-search"
          hint="Search by area name or drag the pin on the map"
        >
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
        </FormField>

        <div className="mt-4">
          <p className="mb-2 text-sm font-medium text-foreground">Map pin</p>
          <LocationMap
            lat={form.latitude}
            lng={form.longitude}
            onLocationChange={(lat, lng, areaName, areaSubtext, extras) =>
              onChange({
                latitude: lat,
                longitude: lng,
                areaName: areaName || form.areaName,
                areaSubtext: areaSubtext || form.areaSubtext,
                locality: areaName || form.locality,
                city: extras?.city || form.city,
                pincode: extras?.pincode || form.pincode,
              })
            }
          />
        </div>

        {form.areaName ? (
          <div className="mt-3">
            <p className="font-semibold">{form.areaName}</p>
            <p className="text-sm text-muted-foreground">{form.areaSubtext}</p>
          </div>
        ) : null}

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <FormField label="Latitude" htmlFor="latitude">
            <input
              id="latitude"
              type="number"
              step="any"
              value={form.latitude}
              onChange={(e) => onChange({ latitude: parseFloat(e.target.value) || 0 })}
              placeholder="e.g. 23.0225"
              className={inputClass}
            />
          </FormField>
          <FormField label="Longitude" htmlFor="longitude">
            <input
              id="longitude"
              type="number"
              step="any"
              value={form.longitude}
              onChange={(e) => onChange({ longitude: parseFloat(e.target.value) || 0 })}
              placeholder="e.g. 72.5714"
              className={inputClass}
            />
          </FormField>
        </div>

        <div className="mt-6" data-field="address">
          <p className="mb-3 text-sm font-medium text-foreground">Restaurant address details</p>
          <p className="mb-3 text-xs text-muted-foreground">
            Address details are based on the restaurant location mentioned above
          </p>
          {fieldErrors.address ? <p className="mb-3 text-sm text-red-500">{fieldErrors.address}</p> : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Shop / building number" htmlFor="shopNo">
              <input
                id="shopNo"
                value={form.shopNo}
                onChange={(e) => onChange({ shopNo: e.target.value })}
                placeholder="e.g. Shop 12, Ground Floor"
                className={inputClass}
              />
            </FormField>
            <FormField label="Floor / tower" htmlFor="floor">
              <input
                id="floor"
                value={form.floor}
                onChange={(e) => onChange({ floor: e.target.value })}
                placeholder="e.g. Tower B, 2nd Floor"
                className={inputClass}
              />
            </FormField>
            <FormField label="Area / sector / locality" htmlFor="locality" error={fieldErrors.locality} required>
              <input
                id="locality"
                value={form.locality}
                onChange={(e) => onChange({ locality: e.target.value })}
                placeholder="Enter area or locality"
                className={inputClass}
              />
            </FormField>
            <FormField label="City" htmlFor="city" error={fieldErrors.city} required>
              <input
                id="city"
                value={form.city}
                onChange={(e) => onChange({ city: e.target.value })}
                placeholder="Enter city"
                className={inputClass}
              />
            </FormField>
            <FormField label="Pincode" htmlFor="pincode" error={fieldErrors.pincode} required>
              <input
                id="pincode"
                value={form.pincode}
                onChange={(e) => onChange({ pincode: e.target.value.replace(/\D/g, '').slice(0, 6) })}
                placeholder="Enter 6-digit pincode"
                className={inputClass}
              />
            </FormField>
          </div>
          <FormField label="Nearby landmark" htmlFor="landmark" className="mt-4">
            <input
              id="landmark"
              value={form.landmark}
              onChange={(e) => onChange({ landmark: e.target.value })}
              placeholder="Add any nearby landmark (optional)"
              className={inputClass}
            />
          </FormField>
        </div>

        <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
          ℹ️ Please ensure this address matches your FSSAI license
        </div>
      </FormSectionCard>
    </div>
  );
};

export default Step1RestaurantInfo;
