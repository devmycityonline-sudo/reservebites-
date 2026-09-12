import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import axios from 'axios';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, ChevronLeft, FileText, Loader2, LogOut } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';

import MobileStepPills from '@/components/restaurant-register/MobileStepPills';
import RegisterStepHeader from '@/components/restaurant-register/RegisterStepHeader';
import SidebarTracker from '@/components/restaurant-register/SidebarTracker';
import Step1RestaurantInfo from '@/components/restaurant-register/Step1RestaurantInfo';
import Step2MenuOperational from '@/components/restaurant-register/Step2MenuOperational';
import Step3Documents from '@/components/restaurant-register/Step3Documents';
import FullScreenLoader from '@/components/restaurant-register/FullScreenLoader';
import { partnerFormToRegister } from '@/types/partnerRegisterForm';
import { TOTAL_REGISTER_STEPS } from '@/constants/restaurantPartnerImages';
import { useAuth } from '@/context/AuthContext';
import {
  FILE_TOO_LARGE_MESSAGE,
  MAX_UPLOAD_FILE_BYTES,
  PAYLOAD_TOO_LARGE_MESSAGE,
  extractOversizedImageRejects,
  formatBytes,
  imageTooLargeMessage,
  largestFileFields,
  type RejectedUpload,
} from '@/lib/uploadLimits';
import { submitPartnerRegistration, saveDraft, updateDraft, deleteDraft } from '@/services/ownerRegisterService';
import type { PartnerRegisterFiles, PartnerRegisterForm } from '@/types/partnerRegisterForm';
import {
  scrollToFirstRegisterError,
  validateRegisterStep1,
  validateRegisterStep2,
  validateRegisterStep3,
  isRegisterStep2Ready,
  type RegisterFieldErrors,
} from '@/lib/registerValidation';
import { clearPartnerDraft, getPartnerDraft, savePartnerDraft, saveVerifiedPartnerEmail } from '@/utils/partnerDraftStorage';
import { draftImagesToFiles } from '@/utils/partnerDraftFiles';
import { buildServerDraftData, filesFingerprint } from '@/utils/partnerDraftPayload';
import {
  partnerFormToApplicationDetailAsync,
  savePartnerApplication,
} from '@/utils/partnerApplicationStorage';

type RegistrationLayoutProps = {
  initialForm: PartnerRegisterForm;
  initialStep?: number;
  initialCompleted?: number[];
  initialDraftId?: number | null;
  rejectionReason?: string | null;
  initialSavedImages?: any;
  initialPreviewUrls?: {
    restaurantImages: string[];
    foodImages: string[];
    deliveryMenuImages: string[];
    profileImage?: string | null;
    fssaiDocument: string | null;
    aadharDocument: string | null;
    panDocument: string | null;
    gstDocument: string | null;
    cancelledCheque: string | null;
  } | null;
};

const emptyFiles = (): PartnerRegisterFiles => ({
  fssaiDocument: null,
  aadharDocument: null,
  panDocument: null,
  gstDocument: null,
  cancelledCheque: null,
  restaurantImages: [],
  foodImages: [],
  deliveryMenuImages: [],
  diningMenuImages: [],
  profileImage: null,
});

const STEP_PROGRESS = [33, 66, 100];

/** Backend field → wizard step + frontend field key for inline errors. */
const REGISTER_API_FIELD_MAP: Record<string, { step: number; field: string }> = {
  name: { step: 1, field: 'restaurantName' },
  restaurant_name: { step: 1, field: 'restaurantName' },
  address_line1: { step: 1, field: 'address' },
  address_line2: { step: 1, field: 'landmark' },
  city: { step: 1, field: 'city' },
  state: { step: 1, field: 'state' },
  pincode: { step: 1, field: 'pincode' },
  phone: { step: 1, field: 'phone' },
  cuisine_types: { step: 1, field: 'cuisineTypes' },
  number_of_outlets: { step: 1, field: 'numberOfOutlets' },
  opening_time: { step: 2, field: 'operatingHours' },
  closing_time: { step: 2, field: 'operatingHours' },
  services: { step: 2, field: 'serviceTypes' },
  service_types: { step: 2, field: 'serviceTypes' },
  operating_hours: { step: 2, field: 'operatingHours' },
  gst_number: { step: 3, field: 'gstNumber' },
  pan_number: { step: 3, field: 'panNumber' },
  fssai_number: { step: 3, field: 'fssaiNumber' },
  fssai_expiry: { step: 3, field: 'fssaiExpiry' },
  bank_account: { step: 3, field: 'accountNumber' },
  bank_account_number: { step: 3, field: 'accountNumber' },
  business_type: { step: 3, field: 'businessType' },
  aadhar_number: { step: 3, field: 'aadharNumber' },
  aadhar_document: { step: 3, field: 'aadharDocument' },
  fssai_document: { step: 3, field: 'fssaiDocument' },
  pan_document: { step: 3, field: 'panDocument' },
  gst_document: { step: 3, field: 'gstDocument' },
  cancelled_cheque: { step: 3, field: 'cancelledCheque' },
  cancelled_cheque_document: { step: 3, field: 'cancelledCheque' },
  menu_images: { step: 2, field: 'deliveryMenuImages' },
  restaurant_images: { step: 2, field: 'restaurantImages' },
  food_images: { step: 2, field: 'foodImages' },
  ifsc_code: { step: 3, field: 'ifscCode' },
  account_holder_name: { step: 3, field: 'accountHolderName' },
};

const firstApiErrorMessage = (value: unknown): string => {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    for (const item of value) {
      const msg = firstApiErrorMessage(item);
      if (msg) return msg;
    }
    return '';
  }
  if (value && typeof value === 'object') {
    for (const nested of Object.values(value as Record<string, unknown>)) {
      const msg = firstApiErrorMessage(nested);
      if (msg) return msg;
    }
  }
  return '';
};

const RegistrationLayout = ({
  initialForm,
  initialStep = 1,
  initialCompleted = [],
  initialDraftId = null,
  rejectionReason = null,
  initialSavedImages = null,
  initialPreviewUrls = null,
}: RegistrationLayoutProps) => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, isAuthenticated, logout } = useAuth();
  const [step, setStep] = useState(initialStep);
  const [completed, setCompleted] = useState<number[]>(initialCompleted);
  const [form, setForm] = useState<PartnerRegisterForm>({ ...initialForm, otpVerified: true });
  const [files, setFiles] = useState<PartnerRegisterFiles>(emptyFiles());
  const [filesReady, setFilesReady] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<RegisterFieldErrors>({});
  const [rejectedRestaurant, setRejectedRestaurant] = useState<RejectedUpload[]>([]);
  const [rejectedCover, setRejectedCover] = useState<RejectedUpload[]>([]);
  const [rejectedMenu, setRejectedMenu] = useState<RejectedUpload[]>([]);
  const [direction, setDirection] = useState(1);
  const isOwner = isAuthenticated && user?.role === 'restaurant_owner';

  const syncDraftQuery = (id: number, stepNum: number) => {
    const next = new URLSearchParams(searchParams);
    const draftIdStr = String(id);
    const stepStr = String(stepNum);
    if (next.get('draft_id') === draftIdStr && next.get('step') === stepStr) return;
    next.set('draft_id', draftIdStr);
    next.set('step', stepStr);
    setSearchParams(next, { replace: true });
  };

  const patch = (p: Partial<PartnerRegisterForm>) => {
    setForm((f) => {
      const next = { ...f, ...p };
      if (!restoringFiles.current && next.email) {
        savePartnerDraft(next.email, {
          form: next,
          step,
          completed,
          serviceTypes: next.serviceTypes,
        });
      }
      return next;
    });
    if (Object.keys(fieldErrors).length) {
      setFieldErrors({});
    }
  };
  const patchFiles = (p: Partial<PartnerRegisterFiles>) => {
    setFiles((f) => ({ ...f, ...p }));
    if (Object.keys(fieldErrors).length) {
      setFieldErrors({});
    }
  };

  const [previewUrls, setPreviewUrls] = useState(initialPreviewUrls ?? {
    restaurantImages: [],
    foodImages: [],
    deliveryMenuImages: [],
    profileImage: null,
    fssaiDocument: null,
    aadharDocument: null,
    panDocument: null,
    gstDocument: null,
    cancelledCheque: null,
  });

  const [draftId, setDraftId] = useState<number | null>(initialDraftId || null);
  const draftIdRef = useRef<number | null>(initialDraftId || null);
  const isSaving = useRef(false);
  const pendingSave = useRef<boolean>(false);
  const restoringFiles = useRef(true);
  /** Last file fingerprint successfully considered for server image embed. */
  const lastEmbeddedFilesFp = useRef<string>('');

  useEffect(() => {
    draftIdRef.current = draftId;
  }, [draftId]);

  useEffect(() => {
    let cancelled = false;
    restoringFiles.current = true;
    if (initialSavedImages) {
      draftImagesToFiles(initialSavedImages)
        .then((restored) => {
          if (!cancelled) {
            setFiles(restored);
            lastEmbeddedFilesFp.current = filesFingerprint(restored);
          }
        })
        .finally(() => {
          if (!cancelled) {
            setFilesReady(true);
            restoringFiles.current = false;
          }
        });
      return () => {
        cancelled = true;
      };
    }

    const email = initialForm.email?.trim().toLowerCase();
    if (!email) {
      setFilesReady(true);
      restoringFiles.current = false;
      return;
    }
    const draft = getPartnerDraft(email);
    if (!draft?.savedImages) {
      setFilesReady(true);
      restoringFiles.current = false;
      return;
    }
    draftImagesToFiles(draft.savedImages)
      .then((restored) => {
        if (!cancelled) {
          setFiles(restored);
          lastEmbeddedFilesFp.current = filesFingerprint(restored);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setFilesReady(true);
          restoringFiles.current = false;
        }
      });
    return () => {
      cancelled = true;
    };
  }, [initialForm.email, initialSavedImages]);

  useEffect(() => {
    if (restoringFiles.current) return;
    if (!form.email || !filesReady) return;
    if (rejectionReason) return;

    const performSave = async () => {
      if (isSaving.current) {
        pendingSave.current = true;
        return;
      }
      isSaving.current = true;
      pendingSave.current = false;
      try {
        const meta = {
          form,
          step,
          completed,
          serviceTypes: form.serviceTypes,
        };
        const fp = filesFingerprint(files);
        // Text-only edits must not re-base64 every document on each keystroke.
        const filesChanged = fp !== lastEmbeddedFilesFp.current;
        const { data: serverDraftData } = await buildServerDraftData({
          meta,
          files,
          includeImages: filesChanged,
        });
        const resName = form.restaurantName || 'Untitled Restaurant';
        if (draftIdRef.current != null) {
          await updateDraft(draftIdRef.current, resName, serverDraftData);
        } else {
          const { data } = await saveDraft(resName, serverDraftData);
          draftIdRef.current = data.id;
          setDraftId(data.id);
          // Persist draft id in the URL so a plain refresh can auto-resume.
          syncDraftQuery(data.id, step);
        }
        // Mark fingerprint synced whether we embedded or intentionally skipped
        // (oversized) so we don't retry encoding on every subsequent text edit.
        if (filesChanged) {
          lastEmbeddedFilesFp.current = fp;
        }
      } catch (err) {
        console.error('Failed to save draft:', err);
      } finally {
        isSaving.current = false;
        if (pendingSave.current) {
          void performSave();
        }
      }
    };

    void performSave();
  }, [form, step, completed, files, filesReady]);


  const docCompletion = useMemo(
    () => ({
      aadhar: /^\d{12}$/.test(form.aadharNumber) && Boolean(files.aadharDocument),
      fssai: form.fssaiNumber
        ? form.fssaiNumber.length === 14 &&
          Boolean(form.fssaiExpiry) &&
          Boolean(files.fssaiDocument)
        : null,
      pan:
        /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(form.panNumber) &&
        Boolean(form.ownerNameOnPan.trim()) &&
        Boolean(files.panDocument),
      bank:
        form.accountHolderName.trim().length > 0 &&
        /^\d{9,18}$/.test(form.accountNumber) &&
        form.accountNumber === form.confirmAccountNumber &&
        /^[A-Z]{4}0[A-Z0-9]{6}$/.test(form.ifscCode.toUpperCase()) &&
        Boolean(form.accountType) &&
        Boolean(files.cancelledCheque),
      menu: files.restaurantImages.length > 0,
    }),
    [form, files],
  );

  const step2PreviewCounts = useMemo(
    () => ({
      restaurant: previewUrls.restaurantImages.length,
      profileImage: Boolean(files.profileImage || previewUrls.profileImage),
      menu: previewUrls.deliveryMenuImages.length,
    }),
    [
      files.profileImage,
      previewUrls.profileImage,
      previewUrls.restaurantImages.length,
      previewUrls.deliveryMenuImages.length,
    ],
  );

  const canProceedFromStep2 = useMemo(
    () => isRegisterStep2Ready(form, files, step2PreviewCounts),
    [form, files, step2PreviewCounts],
  );

  const validateStep = (s: number): RegisterFieldErrors => {
    if (s === 1) return validateRegisterStep1(form);
    if (s === 2) return validateRegisterStep2(form, files, step2PreviewCounts);
    if (s === 3) return validateRegisterStep3(form, files);
    return {};
  };

  const goToStep = (next: number) => {
    setDirection(next > step ? 1 : -1);
    setStep(next);
    setFieldErrors({});
    if (draftIdRef.current != null) {
      syncDraftQuery(draftIdRef.current, next);
    }
  };

  const goNext = () => {
    const errors = validateStep(step);
    if (Object.keys(errors).length) {
      setFieldErrors(errors);
      scrollToFirstRegisterError(errors);
      return;
    }
    setFieldErrors({});
    setCompleted((c) => (c.includes(step) ? c : [...c, step]));
    if (step < TOTAL_REGISTER_STEPS) {
      goToStep(step + 1);
    }
  };

  const goBack = () => {
    if (step > 1) goToStep(step - 1);
  };

  const handleSubmit = async () => {
    const errors = validateStep(3);
    if (Object.keys(errors).length) {
      setFieldErrors(errors);
      scrollToFirstRegisterError(errors);
      return;
    }
    setSubmitting(true);
    setFieldErrors({});
    try {
      const registerForm = partnerFormToRegister({ ...form, agreeTerms: true, confirmAccurate: true });
      registerForm.phone = form.sameAsOwnerPhone ? form.phone : form.contactPhone || form.phone;
      const { data: registerData } = await submitPartnerRegistration(
        { ...form, ...registerForm, agreeTerms: true, confirmAccurate: true },
        files,
      );

      // Non-blocking cleanup — don't let these kill the success flow
      if (draftIdRef.current != null) {
        deleteDraft(draftIdRef.current).catch((e) => console.error('Draft delete failed:', e));
      }
      clearPartnerDraft(form.email);
      saveVerifiedPartnerEmail(form.email);

      // Wrap local storage ops separately — API already succeeded
      try {
        const submittedAt = new Date().toISOString();
        const applicationDetail = await partnerFormToApplicationDetailAsync(form, files, submittedAt);
        savePartnerApplication(
          { email: form.email, restaurantName: form.restaurantName, submittedAt, viewToken: registerData.view_token },
          applicationDetail,
        );
      } catch (storageErr) {
        console.error('Local save failed (non-critical):', storageErr);
      }

      navigate('/restaurant/application', {
        replace: true,
        state: {
          justSubmitted: true,
          restaurantName: form.restaurantName,
          fullName: form.fullName,
          email: form.email,
          wantsPremiumListing: Boolean(form.wantsPremiumListing),
        },
      });
    } catch (err) {
      if (axios.isAxiosError(err)) {
        const status = err.response?.status;
        const data = err.response?.data as Record<string, unknown> | string | undefined;

        // nginx 413 returns HTML before Django — map to the largest upload fields.
        if (status === 413) {
          const restaurantSplit = extractOversizedImageRejects(files.restaurantImages);
          const menuSplit = extractOversizedImageRejects(files.deliveryMenuImages);
          const coverSplit = files.profileImage
            ? extractOversizedImageRejects([files.profileImage])
            : { kept: [] as File[], rejected: [] as RejectedUpload[] };

          // Prefer true per-file size rejects (name + size on thumbnail cards).
          let restaurantRejects = restaurantSplit.rejected;
          let menuRejects = menuSplit.rejected;
          let coverRejects = coverSplit.rejected;
          let nextRestaurant = restaurantSplit.kept;
          let nextMenu = menuSplit.kept;
          let nextCover = coverSplit.kept[0] ?? null;

          const oversized = largestFileFields([
            { field: 'aadharDocument', label: 'Aadhaar', file: files.aadharDocument },
            { field: 'fssaiDocument', label: 'FSSAI', file: files.fssaiDocument },
            { field: 'panDocument', label: 'PAN', file: files.panDocument },
            { field: 'gstDocument', label: 'GST', file: files.gstDocument },
            { field: 'cancelledCheque', label: 'Bank / cheque', file: files.cancelledCheque },
            { field: 'profileImage', label: 'Cover / listing image', file: nextCover ?? files.profileImage },
            ...nextMenu.map((file, i) => ({
              field: 'deliveryMenuImages',
              label: `Menu image ${i + 1} (${file.name})`,
              file,
            })),
            ...nextRestaurant.map((file, i) => ({
              field: 'restaurantImages',
              label: `Restaurant image ${i + 1} (${file.name})`,
              file,
            })),
          ]);

          // Combined-payload 413 with no individual >5MB file: still mark the heaviest images by name.
          if (!restaurantRejects.length && !menuRejects.length && !coverRejects.length) {
            const heavyRestaurant = oversized.filter((o) => o.field === 'restaurantImages' && o.file);
            for (const item of heavyRestaurant.slice(0, 3)) {
              const file = item.file!;
              restaurantRejects.push({
                id: `413-${file.name}-${file.size}-${restaurantRejects.length}`,
                name: file.name,
                size: file.size,
                message:
                  file.size > MAX_UPLOAD_FILE_BYTES
                    ? imageTooLargeMessage(file.size)
                    : `Too heavy for upload (${formatBytes(file.size)}) — compress or remove`,
              });
              nextRestaurant = nextRestaurant.filter((f) => f !== file);
            }
            const heavyMenu = oversized.filter((o) => o.field === 'deliveryMenuImages' && o.file);
            for (const item of heavyMenu.slice(0, 3)) {
              const file = item.file!;
              menuRejects.push({
                id: `413-menu-${file.name}-${file.size}-${menuRejects.length}`,
                name: file.name,
                size: file.size,
                message: `Too heavy for upload (${formatBytes(file.size)}) — compress or remove`,
              });
              nextMenu = nextMenu.filter((f) => f !== file);
            }
            const heavyCover = oversized.find((o) => o.field === 'profileImage' && o.file);
            if (heavyCover?.file) {
              const file = heavyCover.file;
              coverRejects.push({
                id: `413-cover-${file.name}-${file.size}`,
                name: file.name,
                size: file.size,
                message: `Too heavy for upload (${formatBytes(file.size)}) — compress or remove`,
              });
              nextCover = null;
            }
          }

          if (restaurantRejects.length) setRejectedRestaurant((prev) => [...prev, ...restaurantRejects]);
          if (menuRejects.length) setRejectedMenu((prev) => [...prev, ...menuRejects]);
          if (coverRejects.length) setRejectedCover((prev) => [...prev, ...coverRejects]);

          setFiles((prev) => ({
            ...prev,
            restaurantImages: nextRestaurant,
            deliveryMenuImages: nextMenu,
            profileImage: nextCover,
          }));

          const mapped: RegisterFieldErrors = {
            submit: PAYLOAD_TOO_LARGE_MESSAGE,
          };
          if (restaurantRejects.length) {
            mapped.restaurantImages =
              restaurantRejects.length === 1
                ? '1 image couldn’t be uploaded — see the red card below'
                : `${restaurantRejects.length} images couldn’t be uploaded — see the red cards below`;
          }
          if (menuRejects.length) {
            mapped.menuImages =
              menuRejects.length === 1
                ? '1 image couldn’t be uploaded — see the red card below'
                : `${menuRejects.length} images couldn’t be uploaded — see the red cards below`;
          }
          if (coverRejects.length) {
            mapped.profileImage = 'Cover image couldn’t be uploaded — see the red card below';
          }
          for (const item of oversized.slice(0, 3)) {
            if (
              item.field !== 'restaurantImages' &&
              item.field !== 'deliveryMenuImages' &&
              item.field !== 'profileImage'
            ) {
              mapped[item.field] = FILE_TOO_LARGE_MESSAGE;
            }
          }

          const targetStep = oversized.some((f) =>
            ['deliveryMenuImages', 'restaurantImages', 'foodImages', 'profileImage'].includes(f.field),
          ) || restaurantRejects.length || menuRejects.length || coverRejects.length
            ? 2
            : 3;
          setFieldErrors(mapped);
          goToStep(targetStep);
          const named = [...restaurantRejects, ...menuRejects, ...coverRejects];
          toast.error(
            named.length === 1
              ? `1 image couldn’t be uploaded — see ${named[0].name} below`
              : named.length > 1
                ? `${named.length} images couldn’t be uploaded — see red cards below`
                : oversized.length === 1
                  ? `1 file couldn’t be uploaded — see ${oversized[0].label} below`
                  : `${Math.min(oversized.length, 3)} files couldn’t be uploaded — see highlighted fields below`,
          );
          window.setTimeout(() => scrollToFirstRegisterError(mapped), 50);
          return;
        }

        const apiErrors = (
          data && typeof data === 'object' ? ((data as Record<string, unknown>).errors ?? data) : undefined
        ) as Record<string, unknown> | undefined;

        if (apiErrors && typeof apiErrors === 'object' && !Array.isArray(apiErrors)) {
          const branchErrors = apiErrors.branches;
          if (Array.isArray(branchErrors)) {
            const first = branchErrors[0] as { errors?: Record<string, string> } | undefined;
            const fieldMsg = first?.errors ? Object.values(first.errors)[0] : null;
            setFieldErrors({
              address: fieldMsg || 'Please complete your restaurant address in Step 1.',
            });
            goToStep(1);
            toast.error('Please fix the errors on Step 1 before submitting.');
            scrollToFirstRegisterError({ address: 'x' });
            return;
          }

          const mappedErrors: RegisterFieldErrors = {};
          const unmappedParts: string[] = [];
          let targetStep: number | null = null;

          for (const [key, raw] of Object.entries(apiErrors)) {
            if (key === 'detail' || key === 'message' || key === 'errors') continue;
            const msg = firstApiErrorMessage(raw);
            if (!msg) continue;

            const mapped = REGISTER_API_FIELD_MAP[key];
            if (mapped) {
              mappedErrors[mapped.field] = msg;
              if (targetStep == null || mapped.step < targetStep) {
                targetStep = mapped.step;
              }
            } else {
              unmappedParts.push(`${key}: ${msg}`);
            }
          }

          if (Object.keys(mappedErrors).length || unmappedParts.length) {
            if (unmappedParts.length) {
              mappedErrors.submit = unmappedParts.join(' · ');
            }
            setFieldErrors(mappedErrors);
            if (targetStep != null) {
              goToStep(targetStep);
              toast.error(`Please fix the errors on Step ${targetStep} before submitting.`);
            } else {
              toast.error('Please fix the highlighted errors before submitting.');
            }
            // Allow step UI to paint before scrolling to the first error.
            window.setTimeout(() => scrollToFirstRegisterError(mappedErrors), 50);
            return;
          }
        }

        const detail =
          data && typeof data === 'object' && typeof (data as Record<string, unknown>).detail === 'string'
            ? ((data as Record<string, unknown>).detail as string)
            : null;
        const message =
          data && typeof data === 'object' && typeof (data as Record<string, unknown>).message === 'string'
            ? ((data as Record<string, unknown>).message as string)
            : null;
        setFieldErrors({
          submit:
            detail ||
            message ||
            (status
              ? `Submission failed (HTTP ${status}). Please fix any highlighted fields and try again.`
              : 'Submission failed due to a network error. Please check your connection and try again.'),
        });
        return;
      }
      setFieldErrors({
        submit: 'Submission failed unexpectedly. Please try again in a moment.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const progress = STEP_PROGRESS[step - 1] ?? 33;
  const isLastStep = step === TOTAL_REGISTER_STEPS;

  return (
    <div className="restaurant-partner-auth flex min-h-screen bg-gradient-to-br from-[#f8f6f4] via-orange-50/30 to-white">
      {submitting ? <FullScreenLoader /> : null}
      <SidebarTracker
        activeStep={step}
        completedSteps={completed}
        docCompletion={docCompletion}
        onStepClick={(s) => s <= Math.max(step, ...completed, 1) && goToStep(s)}
        onContinue={goNext}
      />
      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <MobileStepPills
          activeStep={step}
          completedSteps={completed}
          docCompletion={docCompletion}
          onStepClick={goToStep}
        />

        <header className="hidden items-center justify-between border-b border-orange-100/80 bg-white/80 px-8 py-3 backdrop-blur-md lg:flex">
          <Link to="/restaurant" className="text-sm text-muted-foreground transition-colors hover:text-primary">
            ← Partner home
          </Link>
          <div className="flex items-center gap-3 text-sm text-muted-foreground">
            <p>
              Registering as <strong className="text-foreground">{form.email}</strong>
            </p>
            {isOwner ? (
              <>
                <button
                  type="button"
                  onClick={() => navigate('/restaurant/application')}
                  className="flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:border-orange-200 hover:text-primary"
                >
                  <FileText className="h-3.5 w-3.5" />
                  View applications
                </button>
                <button
                  type="button"
                  onClick={() => void logout('/restaurant')}
                  className="flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:border-red-200 hover:text-red-500"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Logout
                </button>
              </>
            ) : null}
          </div>
        </header>

        <main className="flex-1 overflow-y-auto px-4 py-6 pb-32 sm:px-8 lg:px-10">
          {!filesReady ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
              Restoring your saved photos…
            </div>
          ) : (
            <>
              {step > 1 && filesReady && !files.restaurantImages.length && initialStep > 1 ? (
                <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                  Welcome back — your details were saved. Please re-upload photos and documents before submitting.
                </p>
              ) : null}
              {rejectionReason && (
                <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900 shadow-sm">
                  <p className="font-semibold">Your previous application was rejected.</p>
                  <p className="mt-1">Reason: <strong className="font-bold">{rejectionReason}</strong></p>
                  <p className="mt-2 text-xs text-red-700">Please update your details and resubmit.</p>
                </div>
              )}
              <RegisterStepHeader step={step} progress={progress} />

              <AnimatePresence mode="wait" custom={direction}>
                <motion.div
                  key={step}
                  custom={direction}
                  initial={{ opacity: 0, x: direction * 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: direction * -24 }}
                  transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                >
                  {step === 1 ? (
                    <Step1RestaurantInfo form={form} onChange={patch} fieldErrors={fieldErrors} />
                  ) : null}
                  {step === 2 ? (
                    <Step2MenuOperational
                      form={form}
                      files={files}
                      onChange={patch}
                      onFiles={(p) => {
                        patchFiles(p);
                        if (p.profileImage !== undefined) {
                          setPreviewUrls((prev) => ({ ...prev, profileImage: null }));
                        }
                      }}
                      fieldErrors={fieldErrors}
                      previewUrls={previewUrls}
                      onRemovePreviewUrl={(category, index) =>
                        setPreviewUrls((p) => ({
                          ...p,
                          [category]: (p[category] as string[]).filter((_, i) => i !== index),
                        }))
                      }
                      onClearProfilePreview={() => {
                        setPreviewUrls((p) => ({ ...p, profileImage: null }));
                      }}
                      rejectedRestaurant={rejectedRestaurant}
                      rejectedCover={rejectedCover}
                      rejectedMenu={rejectedMenu}
                      onRejectedRestaurant={setRejectedRestaurant}
                      onRejectedCover={setRejectedCover}
                      onRejectedMenu={setRejectedMenu}
                    />
                  ) : null}

                  {step === 3 ? (
                    <Step3Documents
                      form={form}
                      files={files}
                      docCompletion={docCompletion}
                      onChange={patch}
                      fieldErrors={fieldErrors}
                      onFiles={(p) => {
                        patchFiles(p);
                        // Clear preview URL for any doc key the user just replaced
                        const docKeys = ['fssaiDocument', 'aadharDocument', 'panDocument', 'gstDocument', 'cancelledCheque'] as const;
                        docKeys.forEach((key) => {
                          if (p[key] !== undefined) {
                            setPreviewUrls((prev: typeof previewUrls) => ({ ...prev, [key]: null }));
                          }
                        });
                      }}
                      onUploadReject={(field, message) => {
                        setFieldErrors((prev) => {
                          if (!message) {
                            const next = { ...prev };
                            delete next[field];
                            return next;
                          }
                          return { ...prev, [field]: message };
                        });
                      }}
                      previewUrls={previewUrls}
                      onClearPreviewUrl={(key) => {
                        setPreviewUrls((p) => ({ ...p, [key]: null }));
                        setFiles((f) => ({ ...f, [key]: null }));
                      }}
                    />
                  ) : null}
                </motion.div>
              </AnimatePresence>

              <AnimatePresence>
                {fieldErrors.submit ? (
                  <motion.p
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600"
                    data-field="submit"
                  >
                    {fieldErrors.submit}
                  </motion.p>
                ) : null}
              </AnimatePresence>
            </>
          )}
        </main>

        <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-orange-100 bg-white/95 p-4 shadow-[0_-8px_30px_rgba(255,100,0,0.06)] backdrop-blur-md lg:left-[280px]">
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
            <button
              type="button"
              onClick={goBack}
              disabled={step === 1}
              className="flex items-center gap-1 rounded-lg px-4 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-orange-50 hover:text-foreground disabled:invisible"
            >
              <ChevronLeft className="h-4 w-4" />
              Back
            </button>
            {isLastStep ? (
              <button
                type="button"
                onClick={handleSubmit}
                disabled={submitting}
                className="group flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-8 py-3 text-sm font-semibold text-white shadow-lg shadow-primary/20 transition-all hover:bg-primary/90 hover:shadow-primary/30 disabled:opacity-60 sm:flex-none sm:min-w-[200px]"
              >
                Submit Application
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={goNext}
                disabled={step === 2 && !canProceedFromStep2}
                className="group flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-8 py-3 text-sm font-semibold text-white shadow-lg shadow-primary/20 transition-all hover:bg-primary/90 hover:shadow-primary/30 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none sm:min-w-[160px]"
              >
                Next
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default RegistrationLayout;
