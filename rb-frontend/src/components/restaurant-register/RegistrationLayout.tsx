import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import axios from 'axios';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, ChevronLeft, FileText, Loader2, LogOut } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';

import MobileStepPills from '@/components/restaurant-register/MobileStepPills';
import RegisterStepHeader from '@/components/restaurant-register/RegisterStepHeader';
import SidebarTracker from '@/components/restaurant-register/SidebarTracker';
import Step1RestaurantInfo from '@/components/restaurant-register/Step1RestaurantInfo';
import Step2MenuOperational from '@/components/restaurant-register/Step2MenuOperational';
import Step3Documents from '@/components/restaurant-register/Step3Documents';
import SuccessScreen from '@/components/restaurant-register/SuccessScreen';
import { TOTAL_REGISTER_STEPS } from '@/constants/restaurantPartnerImages';
import { useAuth } from '@/context/AuthContext';
import { submitPartnerRegistration, saveDraft, updateDraft, deleteDraft } from '@/services/ownerRegisterService';
import type { PartnerRegisterFiles, PartnerRegisterForm } from '@/types/partnerRegisterForm';
import { buildPartnerAddressLine1, partnerFormToRegister } from '@/types/partnerRegisterForm';
import { clearPartnerDraft, getPartnerDraft, savePartnerDraft, saveVerifiedPartnerEmail } from '@/utils/partnerDraftStorage';
import { draftImagesToFiles, filesToDraftImages } from '@/utils/partnerDraftFiles';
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
    fssaiDocument: string | null;
    panDocument: string | null;
    gstDocument: string | null;
    cancelledCheque: string | null;
  } | null;
};

const emptyFiles = (): PartnerRegisterFiles => ({
  fssaiDocument: null,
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
  const { user, isAuthenticated, logout } = useAuth();
  const [step, setStep] = useState(initialStep);
  const [completed, setCompleted] = useState<number[]>(initialCompleted);
  const [form, setForm] = useState<PartnerRegisterForm>({ ...initialForm, otpVerified: true });
  const [files, setFiles] = useState<PartnerRegisterFiles>(emptyFiles());
  const [filesReady, setFilesReady] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [direction, setDirection] = useState(1);
  const isOwner = isAuthenticated && user?.role === 'restaurant_owner';

  const patch = (p: Partial<PartnerRegisterForm>) => setForm((f) => ({ ...f, ...p }));
  const patchFiles = (p: Partial<PartnerRegisterFiles>) => setFiles((f) => ({ ...f, ...p }));

  const [previewUrls, setPreviewUrls] = useState(initialPreviewUrls ?? {
    restaurantImages: [],
    foodImages: [],
    deliveryMenuImages: [],
    fssaiDocument: null,
    panDocument: null,
    gstDocument: null,
    cancelledCheque: null,
  });

  const [draftId, setDraftId] = useState<number | null>(initialDraftId || null);
  const draftIdRef = useRef<number | null>(initialDraftId || null);
  const isSaving = useRef(false);
  const pendingSave = useRef<boolean>(false);
  const restoringFiles = useRef(true);

  useEffect(() => {
    draftIdRef.current = draftId;
  }, [draftId]);

  useEffect(() => {
    let cancelled = false;
    restoringFiles.current = true;
    if (initialSavedImages) {
      draftImagesToFiles(initialSavedImages)
        .then((restored) => {
          if (!cancelled) setFiles(restored);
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
        if (!cancelled) setFiles(restored);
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
    if (submitted || !form.email || !filesReady) return;
    if (rejectionReason) return;

    const performSave = async () => {
      if (isSaving.current) {
        pendingSave.current = true;
        return;
      }
      isSaving.current = true;
      pendingSave.current = false;
      try {
        const savedImages = await filesToDraftImages(files);
        const draftData = {
          form,
          step,
          completed,
          serviceTypes: form.serviceTypes,
          savedImages,
        };
        const resName = form.restaurantName || 'Untitled Restaurant';
        if (draftIdRef.current != null) {
          await updateDraft(draftIdRef.current, resName, draftData);
        } else {
          const { data } = await saveDraft(resName, draftData);
          draftIdRef.current = data.id;
          setDraftId(data.id);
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
  }, [form, step, completed, files, submitted, filesReady]);


  const docCompletion = useMemo(
    () => ({
      fssai:
        form.fssaiNumber.length === 14 &&
        Boolean(form.fssaiExpiry) &&
        Boolean(files.fssaiDocument),
      pan:
        /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(form.panNumber) &&
        Boolean(form.ownerNameOnPan.trim()) &&
        Boolean(files.panDocument),
      bank:
        Boolean(form.accountHolderName) &&
        Boolean(form.accountNumber) &&
        form.accountNumber === form.confirmAccountNumber &&
        form.ifscCode.length === 11 &&
        Boolean(form.accountType) &&
        Boolean(files.cancelledCheque),
      menu: files.deliveryMenuImages.length > 0 || files.restaurantImages.length > 0,
    }),
    [form, files],
  );

  const validateStep = (s: number): string | null => {
    if (s === 1) {
      if (!form.restaurantName.trim()) return 'Restaurant name is required';
      if (!form.fullName.trim()) return 'Full name is required';
      if (!/^\d{10}$/.test(form.phone)) return 'Enter a valid 10-digit phone';
      if (!form.locality.trim()) return 'Locality is required';
      if (!buildPartnerAddressLine1(form)) return 'Complete restaurant address (area or shop/building details)';
      if (!/^\d{6}$/.test(form.pincode)) return 'Enter a valid 6-digit pincode';
    }
    if (s === 2) {
      if (!files.restaurantImages.length) return 'Upload at least one restaurant image';
      if (!form.cuisineTypes.length) return 'Select at least one cuisine';
      const deliveryOpen = Object.values(form.deliveryHours).some((day) => day.is_open);
      if (!deliveryOpen) return 'Mark at least one delivery day as open';
      if (!form.diningSameAsDelivery) {
        const diningOpen = Object.values(form.diningHours).some((day) => day.is_open);
        if (!diningOpen) return 'Mark at least one dining day as open';
      }
    }
    if (s === 3) {
      if (form.fssaiNumber.length !== 14) return 'FSSAI must be 14 digits';
      if (!form.fssaiExpiry) return 'FSSAI expiry is required';
      if (!files.fssaiDocument) return 'Upload FSSAI document';
      if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(form.panNumber)) return 'Invalid PAN';
      if (!files.panDocument) return 'Upload PAN document';
      if (!form.accountHolderName || !form.accountNumber || form.accountNumber !== form.confirmAccountNumber) {
        return 'Check bank account details';
      }
      if (form.ifscCode.length !== 11) return 'IFSC must be 11 characters';
      if (!form.accountType) return 'Select account type';
      if (!files.cancelledCheque) return 'Upload cancelled cheque';
      if (!form.businessType) return 'Select business type';
    }
    return null;
  };

  const goToStep = (next: number) => {
    setDirection(next > step ? 1 : -1);
    setStep(next);
    setError('');
  };

  const goNext = () => {
    const err = validateStep(step);
    if (err) {
      setError(err);
      return;
    }
    setError('');
    setCompleted((c) => (c.includes(step) ? c : [...c, step]));
    if (step < TOTAL_REGISTER_STEPS) {
      goToStep(step + 1);
    }
  };

  const goBack = () => {
    if (step > 1) goToStep(step - 1);
  };

  const handleSubmit = async () => {
    const err = validateStep(3);
    if (err) { setError(err); return; }
    setSubmitting(true);
    setError('');
    try {
      const registerForm = partnerFormToRegister({ ...form, agreeTerms: true, confirmAccurate: true });
      registerForm.phone = form.sameAsOwnerPhone ? form.phone : form.contactPhone || form.phone;
      const { data: registerData } = await submitPartnerRegistration(registerForm, files);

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

      // Always navigate/show success regardless of local save
      if (rejectionReason) {
        navigate('/restaurant/application');
      } else {
        setSubmitted(true);
      }
    } catch (err) {
      if (axios.isAxiosError(err)) {
        const data = err.response?.data as Record<string, unknown> | undefined;
        const branchErrors = data?.branches;
        if (Array.isArray(branchErrors)) {
          const first = branchErrors[0] as { errors?: Record<string, string> } | undefined;
          const fieldMsg = first?.errors ? Object.values(first.errors)[0] : null;
          setError(fieldMsg || 'Please complete your restaurant address in Step 1.');
          return;
        }
        const detail = typeof data?.detail === 'string' ? data.detail : null;
        setError(detail || 'Submission failed. Please check your details and try again.');
        return;
      }
      setError('Submission failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="restaurant-partner-auth min-h-screen bg-gradient-to-b from-orange-50/50 to-[#f8f6f4]">
        <SuccessScreen fullName={form.fullName} restaurantName={form.restaurantName} email={form.email} />
      </div>
    );
  }

  const progress = STEP_PROGRESS[step - 1] ?? 33;
  const isLastStep = step === TOTAL_REGISTER_STEPS;

  return (
    <div className="restaurant-partner-auth flex min-h-screen bg-gradient-to-br from-[#f8f6f4] via-orange-50/30 to-white">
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
                  {step === 1 ? <Step1RestaurantInfo form={form} onChange={patch} /> : null}
                  {step === 2 ? (
                    <Step2MenuOperational
                      form={form}
                      files={files}
                      onChange={patch}
                      onFiles={patchFiles}
                      previewUrls={previewUrls}
                      onRemovePreviewUrl={(category, index) =>
                        setPreviewUrls((p) => ({
                          ...p,
                          [category]: (p[category] as string[]).filter((_, i) => i !== index),
                        }))
                      }
                    />
                  ) : null}

                  {step === 3 ? (
                    <Step3Documents
                      form={form}
                      files={files}
                      docCompletion={docCompletion}
                      onChange={patch}
                      onFiles={(p) => {
                        patchFiles(p);
                        // Clear preview URL for any doc key the user just replaced
                        const docKeys = ['fssaiDocument', 'panDocument', 'gstDocument', 'cancelledCheque'] as const;
                        docKeys.forEach((key) => {
                          if (p[key] !== undefined) {
                            setPreviewUrls((prev: typeof previewUrls) => ({ ...prev, [key]: null }));
                          }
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
                {error ? (
                  <motion.p
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600"
                  >
                    {error}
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
                className="group flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-8 py-3 text-sm font-semibold text-white shadow-lg shadow-primary/20 transition-all hover:bg-primary/90 hover:shadow-primary/30 sm:flex-none sm:min-w-[200px]"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Submitting…
                  </>
                ) : (
                  <>
                    Submit Application
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={goNext}
                className="group flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-8 py-3 text-sm font-semibold text-white shadow-lg shadow-primary/20 transition-all hover:bg-primary/90 hover:shadow-primary/30 sm:flex-none sm:min-w-[160px]"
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
