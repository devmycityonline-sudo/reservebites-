import { useState } from 'react';
import { Check, Download } from 'lucide-react';

import DayWiseHoursGrid from '@/components/restaurant-register/DayWiseHoursGrid';
import FormSectionCard from '@/components/restaurant-register/FormSectionCard';
import ImageThumbnails from '@/components/restaurant-register/ImageThumbnails';
import UploadHintIcons, {
  FOOD_UPLOAD_HINTS,
  PROFILE_UPLOAD_HINT,
  RESTAURANT_UPLOAD_HINTS,
} from '@/components/restaurant-register/UploadHintIcons';
import UploadZone from '@/components/restaurant-register/UploadZone';
import { PARTNER_CUISINES } from '@/constants/restaurantPartnerImages';
import type { OperatingHours } from '@/types/restaurantRegister';
import type { PartnerRegisterFiles, PartnerRegisterForm } from '@/types/partnerRegisterForm';
import { downloadSampleMenuTemplate } from '@/utils/downloadSampleMenu';

type Props = {
  form: PartnerRegisterForm;
  files: PartnerRegisterFiles;
  onChange: (patch: Partial<PartnerRegisterForm>) => void;
  onFiles: (patch: Partial<PartnerRegisterFiles>) => void;
  previewUrls?: {
    restaurantImages: string[];
    foodImages: string[];
    deliveryMenuImages: string[];
  } | null;
  onRemovePreviewUrl?: (category: string, index: number) => void;
};

const Step2MenuOperational = ({
  form,
  files,
  onChange,
  onFiles,
  previewUrls = null,
  onRemovePreviewUrl,
}: Props) => {
  const [cuisineSearch, setCuisineSearch] = useState('');
  const [showAllCuisines, setShowAllCuisines] = useState(false);

  const toggleCuisine = (c: string) => {
    const has = form.cuisineTypes.includes(c);
    if (!has && form.cuisineTypes.length >= 8) return;
    onChange({ cuisineTypes: has ? form.cuisineTypes.filter((x) => x !== c) : [...form.cuisineTypes, c] });
  };

  const handleDeliveryHoursChange = (deliveryHours: OperatingHours) => {
    const patch: Partial<PartnerRegisterForm> = { deliveryHours };
    if (form.diningSameAsDelivery) {
      patch.diningHours = deliveryHours;
    }
    onChange(patch);
  };

  const handleDiningSameToggle = (checked: boolean) => {
    onChange({
      diningSameAsDelivery: checked,
      diningHours: checked ? form.deliveryHours : form.diningHours,
    });
  };

  const filtered = PARTNER_CUISINES.filter((c) =>
    c.toLowerCase().includes(cuisineSearch.toLowerCase()),
  ).slice(0, showAllCuisines ? undefined : 12);

  const { Icon: ProfileIcon } = PROFILE_UPLOAD_HINT;

  return (
    <div>
      <FormSectionCard icon="🖼️" title="Add restaurant images" desc="Upload at least one entrance image of your restaurant">
        <UploadZone
          label="Add restaurant images"
          multiple
          linkStyle
          onFiles={(f) => onFiles({ restaurantImages: [...files.restaurantImages, ...f] })}
        />
        <ImageThumbnails
          files={files.restaurantImages}
          urls={files.restaurantImages.length ? [] : (previewUrls?.restaurantImages ?? [])}
          onRemove={(i) =>
            onFiles({ restaurantImages: files.restaurantImages.filter((_, idx) => idx !== i) })
          }
          onRemoveUrl={(i) => onRemovePreviewUrl?.('restaurantImages', i)}
        />
        <UploadHintIcons hints={RESTAURANT_UPLOAD_HINTS} />
      </FormSectionCard>

      <FormSectionCard icon="🍕" title="Add food images (optional)" desc="These images will be shown on your restaurant's page">
        <UploadZone
          label="Add food images"
          multiple
          onFiles={(f) => onFiles({ foodImages: [...files.foodImages, ...f] })}
        />
        <ImageThumbnails
          files={files.foodImages}
          urls={files.foodImages.length ? [] : (previewUrls?.foodImages ?? [])}
          onRemove={(i) => onFiles({ foodImages: files.foodImages.filter((_, idx) => idx !== i) })}
          onRemoveUrl={(i) => onRemovePreviewUrl?.('foodImages', i)}
        />
        <UploadHintIcons hints={FOOD_UPLOAD_HINTS} />
      </FormSectionCard>

      <FormSectionCard icon="📋" title="Add delivery menu" desc="Select the uploading method to add your delivery menu">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">Use our template for spreadsheet uploads or as a reference</p>
          <button
            type="button"
            onClick={downloadSampleMenuTemplate}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
          >
            <Download className="h-4 w-4" />
            Download sample menu
          </button>
        </div>
        <div className="space-y-2 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="radio"
              checked={form.menuUploadMethod === 'images'}
              onChange={() => onChange({ menuUploadMethod: 'images' })}
            />
            Upload menu images
          </label>
          <label className="flex items-center gap-2">
            <input
              type="radio"
              checked={form.menuUploadMethod === 'spreadsheet'}
              onChange={() => onChange({ menuUploadMethod: 'spreadsheet' })}
            />
            Upload spreadsheet (CSV or Excel)
          </label>
        </div>
        {form.menuUploadMethod === 'images' ? (
          <div className="mt-4">
            <UploadZone
              label="Upload delivery menu images"
              multiple
              onFiles={(f) => onFiles({ deliveryMenuImages: [...files.deliveryMenuImages, ...f] })}
            />
            <ImageThumbnails
              files={files.deliveryMenuImages}
              urls={files.deliveryMenuImages.length ? [] : (previewUrls?.deliveryMenuImages ?? [])}
              onRemove={(i) =>
                onFiles({ deliveryMenuImages: files.deliveryMenuImages.filter((_, idx) => idx !== i) })
              }
              onRemoveUrl={(i) => onRemovePreviewUrl?.('deliveryMenuImages', i)}
            />
          </div>
        ) : (
          <div className="mt-4">
            <UploadZone
              label="Upload spreadsheet"
              accept=".csv,.xlsx,.xls"
              hint=".csv or .xlsx · max 5MB"
              onFiles={() => { }}
            />
            <button
              type="button"
              onClick={downloadSampleMenuTemplate}
              className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
            >
              <Download className="h-4 w-4" />
              Download sample template
            </button>
          </div>
        )}
      </FormSectionCard>

      <FormSectionCard icon="🍽" title="Add dining menu">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.sameMenuDiningDelivery}
            onChange={(e) => onChange({ sameMenuDiningDelivery: e.target.checked })}
          />
          My menu is same for dining and delivery
        </label>
        {!form.sameMenuDiningDelivery ? (
          <div className="mt-4">
            <UploadZone
              label="Upload dining menu images"
              multiple
              onFiles={(f) => onFiles({ diningMenuImages: [...files.diningMenuImages, ...f] })}
            />
          </div>
        ) : null}
      </FormSectionCard>

      <FormSectionCard icon="⭐" title="Add restaurant profile image" desc="This will be your restaurant's profile picture — use your best food shot!">
        <div className="grid gap-4 lg:grid-cols-2">
          <div>
            <UploadZone
              label="Add profile image"
              height={180}
              onFiles={(f) => onFiles({ profileImage: f[0] ?? null })}
            />
            {files.profileImage ? (
              <img
                src={URL.createObjectURL(files.profileImage)}
                alt=""
                className="mt-2 h-[180px] w-full rounded-lg object-cover"
              />
            ) : null}
          </div>
          <div>
            <p className="mb-2 text-xs text-muted-foreground">Example of profile food image</p>
            <div className="flex h-[200px] w-full flex-col items-center justify-center rounded-lg border border-dashed border-orange-200 bg-gradient-to-br from-orange-50 to-white">
              <ProfileIcon className="h-14 w-14 text-primary/70" strokeWidth={1.5} />
              <p className="mt-3 text-sm font-medium text-muted-foreground">{PROFILE_UPLOAD_HINT.label}</p>
            </div>
          </div>
        </div>
      </FormSectionCard>

      <FormSectionCard icon="🌶️" title="Select up to 8 cuisines" desc="Your restaurant will appear in searches for these cuisines">
        <input
          value={cuisineSearch}
          onChange={(e) => setCuisineSearch(e.target.value)}
          placeholder="Search for cuisines"
          className="mb-4 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
        />
        <div className="grid grid-cols-2 gap-2">
          {filtered.map((c) => {
            const selected = form.cuisineTypes.includes(c);
            return (
              <button
                key={c}
                type="button"
                onClick={() => toggleCuisine(c)}
                className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-sm transition-all duration-200 ${selected
                  ? 'scale-[1.02] border-primary bg-primary text-white shadow-md shadow-primary/20'
                  : 'border-gray-200 bg-white hover:border-orange-200 hover:bg-orange-50/50'
                  }`}
              >
                {c}
                {selected ? <Check className="h-4 w-4" /> : null}
              </button>
            );
          })}
        </div>
        {!showAllCuisines ? (
          <button type="button" onClick={() => setShowAllCuisines(true)} className="mt-3 text-sm text-primary">
            Show more
          </button>
        ) : null}
        {form.cuisineTypes.length >= 8 ? (
          <p className="mt-2 text-xs text-amber-600">Maximum 8 cuisines selected</p>
        ) : null}
      </FormSectionCard>

      <FormSectionCard icon="🕐" title="Restaurant delivery timings" desc="Set open days and hours for delivery orders">
        <DayWiseHoursGrid value={form.deliveryHours} onChange={handleDeliveryHoursChange} />
      </FormSectionCard>

      <FormSectionCard icon="🪑" title="Restaurant dining timings" desc="Set day-wise hours for dine-in guests">
        <label className="mb-4 flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.diningSameAsDelivery}
            onChange={(e) => handleDiningSameToggle(e.target.checked)}
          />
          My dining timings are same as delivery timings
        </label>
        {form.diningSameAsDelivery ? (
          <p className="rounded-lg border border-orange-100 bg-orange-50/50 px-3 py-2 text-xs text-muted-foreground">
            Dining hours mirror your delivery schedule above.
          </p>
        ) : (
          <DayWiseHoursGrid value={form.diningHours} onChange={(diningHours) => onChange({ diningHours })} />
        )}
      </FormSectionCard>
    </div>
  );
};

export default Step2MenuOperational;
