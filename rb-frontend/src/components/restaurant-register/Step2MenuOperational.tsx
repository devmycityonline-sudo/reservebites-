import CuisineMultiSelect from '@/components/restaurant-register/CuisineMultiSelect';
import DayWiseSlotHoursGrid from '@/components/restaurant-register/DayWiseSlotHoursGrid';
import FormField from '@/components/restaurant-register/FormField';
import FormSectionCard from '@/components/restaurant-register/FormSectionCard';
import ImageThumbnails from '@/components/restaurant-register/ImageThumbnails';
import UploadHintIcons, {
  MENU_UPLOAD_HINTS,
  RESTAURANT_UPLOAD_HINTS,
} from '@/components/restaurant-register/UploadHintIcons';
import UploadZone from '@/components/restaurant-register/UploadZone';
import type { RegisterFieldErrors } from '@/lib/registerValidation';
import { IMAGE_UPLOAD_HINT } from '@/types/restaurantRegister';
import type { FlexibleOperatingHours } from '@/types/restaurantRegister';
import { normalizeFlexibleOperatingHours, type DayKey } from '@/types/restaurantRegister';
import type { PartnerRegisterFiles, PartnerRegisterForm } from '@/types/partnerRegisterForm';

const DAYS_KEYS: DayKey[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

const ALL_DAYS_LINKED: Record<DayKey, boolean> = {
  mon: true,
  tue: true,
  wed: true,
  thu: true,
  fri: true,
  sat: true,
  sun: true,
};

const ALL_DAYS_UNLINKED: Record<DayKey, boolean> = {
  mon: false,
  tue: false,
  wed: false,
  thu: false,
  fri: false,
  sat: false,
  sun: false,
};

type Props = {
  form: PartnerRegisterForm;
  files: PartnerRegisterFiles;
  onChange: (patch: Partial<PartnerRegisterForm>) => void;
  onFiles: (patch: Partial<PartnerRegisterFiles>) => void;
  fieldErrors: RegisterFieldErrors;
  previewUrls?: {
    restaurantImages: string[];
    deliveryMenuImages?: string[];
    profileImage?: string | null;
  } | null;
  onRemovePreviewUrl?: (category: string, index: number) => void;
  onClearProfilePreview?: () => void;
};

const Step2MenuOperational = ({
  form,
  files,
  onChange,
  onFiles,
  fieldErrors,
  previewUrls = null,
  onRemovePreviewUrl,
  onClearProfilePreview,
}: Props) => {
  const coverPreviewUrl =
    !files.profileImage && previewUrls?.profileImage ? previewUrls.profileImage : null;
  const hasDelivery = form.serviceTypes.includes('delivery');
  const hasDineIn = form.serviceTypes.includes('dine_in');

  const deliveryHours = normalizeFlexibleOperatingHours(form.deliveryHours);
  const diningHours = normalizeFlexibleOperatingHours(form.diningHours);

  const deliveryLinkedGlobally =
    hasDineIn && DAYS_KEYS.every((d) => form.deliveryLinkedToDining?.[d] === true);

  const cloneFlexibleHours = (hours: FlexibleOperatingHours): FlexibleOperatingHours =>
    JSON.parse(JSON.stringify(hours)) as FlexibleOperatingHours;

  const handleDiningHoursChange = (hours: FlexibleOperatingHours) => {
    if (hasDelivery && deliveryLinkedGlobally) {
      onChange({ diningHours: hours, deliveryHours: cloneFlexibleHours(hours) });
      return;
    }
    onChange({ diningHours: hours });
  };

  const handleDeliveryHoursChange = (hours: FlexibleOperatingHours) => {
    onChange({ deliveryHours: hours });
  };

  const handleGlobalDeliveryLink = (checked: boolean) => {
    if (checked) {
      onChange({
        deliveryLinkedToDining: ALL_DAYS_LINKED,
        deliveryHours: cloneFlexibleHours(diningHours),
      });
      return;
    }
    onChange({ deliveryLinkedToDining: ALL_DAYS_UNLINKED });
  };

  const copyDeliveryScheduleToDineIn = () => {
    onChange({ diningHours: cloneFlexibleHours(deliveryHours) });
  };

  return (
    <div>
      <FormSectionCard
        icon="🖼️"
        title="Restaurant images"
        desc="Optional — upload photos of your restaurant for reference during review"
      >
        <div data-field="restaurantImages">
          <FormField
            label="Restaurant photos"
            error={fieldErrors.restaurantImages}
            hint={`${IMAGE_UPLOAD_HINT} · optional`}
          >
            <UploadZone
              label="Add restaurant images"
              multiple
              linkStyle
              hint=""
              currentCount={files.restaurantImages.length}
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
          </FormField>
        </div>
      </FormSectionCard>

      <FormSectionCard
        icon="⭐"
        title="Cover / Listing Image"
        desc="This image appears in search results and restaurant listings"
      >
        <FormField
          label="Cover / Listing Image"
          error={fieldErrors.profileImage}
          hint="This image appears in search results and restaurant listings"
          required
        >
          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <UploadZone
                label="Upload cover / listing image"
                height={180}
                hint=""
                onFiles={(f) => onFiles({ profileImage: f[0] ?? null })}
              />
              {files.profileImage ? (
                <img
                  src={URL.createObjectURL(files.profileImage)}
                  alt=""
                  className="mt-2 h-[180px] w-full rounded-lg object-cover"
                />
              ) : coverPreviewUrl ? (
                <div className="relative mt-2">
                  <img
                    src={coverPreviewUrl}
                    alt="Saved cover image"
                    className="h-[180px] w-full rounded-lg object-cover"
                  />
                  {onClearProfilePreview ? (
                    <button
                      type="button"
                      onClick={onClearProfilePreview}
                      className="absolute right-2 top-2 rounded-md bg-black/60 px-2 py-1 text-xs font-medium text-white hover:bg-black/75"
                    >
                      Remove
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
            <div>
              <p className="mb-2 text-xs text-muted-foreground">Example of a listing cover image</p>
              <div className="overflow-hidden rounded-lg border border-orange-100">
                <img
                  src="https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=800&q=80"
                  alt="Example restaurant cover"
                  className="h-[200px] w-full object-cover"
                />
              </div>
            </div>
          </div>
        </FormField>
      </FormSectionCard>

      <FormSectionCard
        icon="📋"
        title="Menu images"
        desc="Upload photos of your menu for reference during review (required, max 15)"
      >
        <div data-field="menuImages">
          <FormField
            label="Menu photos"
            error={fieldErrors.menuImages}
            hint={`${IMAGE_UPLOAD_HINT} · max 15 · required`}
            required
          >
            <UploadZone
              label="Add menu images"
              multiple
              linkStyle
              hint=""
              currentCount={files.deliveryMenuImages.length}
              onFiles={(f) => onFiles({ deliveryMenuImages: [...files.deliveryMenuImages, ...f] })}
            />
            <ImageThumbnails
              files={files.deliveryMenuImages}
              urls={
                files.deliveryMenuImages.length ? [] : (previewUrls?.deliveryMenuImages ?? [])
              }
              onRemove={(i) =>
                onFiles({
                  deliveryMenuImages: files.deliveryMenuImages.filter((_, idx) => idx !== i),
                })
              }
              onRemoveUrl={(i) => onRemovePreviewUrl?.('deliveryMenuImages', i)}
            />
            <UploadHintIcons hints={MENU_UPLOAD_HINTS} />
          </FormField>
        </div>
      </FormSectionCard>

      <FormSectionCard icon="🌶️" title="Cuisines" desc="Your restaurant will appear in searches for these cuisines">
        <div data-field="cuisineTypes">
          <CuisineMultiSelect
            value={form.cuisineTypes}
            primaryCuisine={form.primaryCuisine}
            onChange={(cuisineTypes) => {
              const patch: Partial<PartnerRegisterForm> = { cuisineTypes };
              if (form.primaryCuisine && !cuisineTypes.includes(form.primaryCuisine)) {
                patch.primaryCuisine = cuisineTypes[0] ?? '';
              }
              onChange(patch);
            }}
            onPrimaryCuisineChange={(primaryCuisine) => onChange({ primaryCuisine })}
            error={fieldErrors.cuisineTypes}
            primaryError={fieldErrors.primaryCuisine}
          />
        </div>
      </FormSectionCard>

      {hasDelivery ? (
        <FormSectionCard icon="🕐" title="Delivery timings" desc="Set day-wise hours for delivery orders">
          <div data-field="deliveryHours">
            {hasDineIn ? (
              <label className="mb-4 flex cursor-pointer select-none items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={deliveryLinkedGlobally}
                  onChange={(e) => handleGlobalDeliveryLink(e.target.checked)}
                  className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                />
                <span className="text-sm font-medium text-gray-700">Same timings as dine-in</span>
              </label>
            ) : null}
           
            {deliveryLinkedGlobally ? (
              <div className="rounded-lg border border-orange-100 bg-orange-50 px-4 py-3 text-sm text-gray-600">
                Delivery timings will automatically follow dine-in timings.
              </div>
            ) : (
              <DayWiseSlotHoursGrid
                value={deliveryHours}
                onChange={handleDeliveryHoursChange}
                error={fieldErrors.deliveryHours}
              />
            )}
          </div>
        </FormSectionCard>
      ) : null}

      {hasDineIn ? (
        <FormSectionCard icon="🪑" title="Dine-in timings" desc="Set day-wise hours for dine-in guests">
          <div data-field="diningHours">
            <DayWiseSlotHoursGrid
              value={diningHours}
              onChange={handleDiningHoursChange}
              error={fieldErrors.diningHours}
            />
          </div>
        </FormSectionCard>
      ) : null}
    </div>
  );
};

export default Step2MenuOperational;
