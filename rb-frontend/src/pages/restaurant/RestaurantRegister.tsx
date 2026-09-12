import { useEffect, useRef, useState } from 'react';
import { Bookmark, Loader2 } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';

import OtpGate from '@/components/restaurant-register/OtpGate';
import RegistrationLayout from '@/components/restaurant-register/RegistrationLayout';
import ServiceSelectionModal from '@/components/restaurant-register/ServiceSelectionModal';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useAuth } from '@/context/AuthContext';
import {
  deleteOwnerDraft,
  getApplicationDetailById,
  getOwnerDraftById,
  getOwnerDrafts,
  type OwnerDraft,
  type OwnerRegistrationDetail,
} from '@/services/ownerRegisterService';
import type { OwnerVerifyResponse } from '@/types/restaurantRegister';
import { normalizeFlexibleOperatingHours } from '@/types/restaurantRegister';
import { emptyPartnerForm, type PartnerRegisterForm } from '@/types/partnerRegisterForm';
import { documentMediaUrl } from '@/utils/documentMedia';
import { clearStoredPartnerApplication } from '@/utils/partnerApplicationStorage';
import {
  clearVerifiedPartnerEmail,
  saveVerifiedPartnerEmail,
} from '@/utils/partnerDraftStorage';

const TOTAL_WIZARD_STEPS = 3;

const parseWizardStep = (raw: string | null | undefined, fallback = 1): number => {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 1 || n > TOTAL_WIZARD_STEPS) return fallback;
  return Math.floor(n);
};

type DraftPayload = {
  form?: PartnerRegisterForm;
  step?: number;
  completed?: number[];
  serviceTypes?: string[];
  savedImages?: unknown;
};

const normalizeMediaUrl = (url: string) => url.split('?')[0];

/** Cover is stored as the first restaurant gallery image; split for Step 2 fields. */
const splitCoverFromRestaurantMedia = (
  coverUrl: string | null | undefined,
  restaurantUrls: string[],
) => {
  const cover = coverUrl || null;
  if (!cover || !restaurantUrls.length) {
    return { coverUrl: cover, restaurantUrls };
  }
  const restaurantOnly =
    normalizeMediaUrl(restaurantUrls[0]) === normalizeMediaUrl(cover)
      ? restaurantUrls.slice(1)
      : restaurantUrls;
  return { coverUrl: cover, restaurantUrls: restaurantOnly };
};

const mapDetailToForm = (detail: OwnerRegistrationDetail): PartnerRegisterForm => {
  const empty = emptyPartnerForm(detail.email);
  return {
    ...empty,
    email: detail.email || '',
    fullName: detail.full_name || '',
    phone: detail.phone || '',
    restaurantName: detail.restaurant_name || '',
    outletType: detail.outlet_type || 'both',
    cuisineTypes: detail.cuisine_types || [],
    description: detail.description || '',
    priceRange: detail.price_range || 'mid',
    addressLine1: detail.address_line1 || '',
    addressLine2: detail.address_line2 || '',
    locality: detail.locality || '',
    city: detail.city || 'Ahmedabad',
    state: detail.state || 'Gujarat',
    pincode: detail.pincode || '',
    mapsLink: detail.google_maps_link || '',
    serviceTypes: detail.service_types || [],
    seatingType: detail.seating_type || '',
    deliveryType: detail.delivery_type || '',
    operatingHours: detail.operating_hours || empty.operatingHours,
    deliveryHours: normalizeFlexibleOperatingHours(detail.delivery_hours || detail.operating_hours),
    diningHours: normalizeFlexibleOperatingHours(detail.dining_hours || detail.operating_hours),
    primaryCuisine: detail.cuisine_types?.[0] ?? '',
    foodCoverImageIndex: 0,
    fssaiNumber: detail.fssai_number || '',
    fssaiExpiry: detail.fssai_expiry || '',
    aadharNumber: detail.aadhar_number || '',
    panNumber: detail.pan_number || '',
    ownerNameOnPan: detail.owner_name_on_pan || '',
    gstNumber: detail.gst_number || '',
    showGst: Boolean(detail.gst_number),
    businessType: detail.business_type || '',
    accountHolderName: detail.account_holder_name || '',
    accountNumber: detail.bank_account_number || '',
    confirmAccountNumber: detail.bank_account_number || '',
    ifscCode: detail.ifsc_code || '',
    bankName: detail.bank_name || '',
    accountType: detail.account_type || '',
    otpVerified: true,
    phoneVerified: true,
    wantsPremiumListing: Boolean((detail as { premium_listing_requested?: boolean }).premium_listing_requested),
  };
};

const asDraftPayload = (data: Record<string, unknown> | undefined): DraftPayload | null => {
  if (!data || typeof data !== 'object') return null;
  return data as DraftPayload;
};

const applyDraftToState = (
  draft: OwnerDraft,
  email: string,
  setters: {
    setFormSeed: (form: PartnerRegisterForm) => void;
    setResumeStep: (step: number) => void;
    setResumeCompleted: (completed: number[]) => void;
    setServicesChosen: (chosen: boolean) => void;
    setDraftIdState: (id: number) => void;
    setSavedImagesSeed: (images: unknown) => void;
  },
  stepOverride?: number | null,
): number | null => {
  const payload = asDraftPayload(draft.data);
  if (!payload?.form) return null;

  const draftStep = payload.step ?? draft.current_step ?? 1;
  const resolvedStep =
    stepOverride != null ? parseWizardStep(String(stepOverride), draftStep) : draftStep;

  setters.setFormSeed({ ...payload.form, email, otpVerified: true });
  setters.setResumeStep(resolvedStep);
  setters.setResumeCompleted(payload.completed ?? draft.completed_steps ?? []);
  if (payload.serviceTypes?.length) {
    setters.setServicesChosen(true);
  }
  setters.setDraftIdState(draft.id);
  setters.setSavedImagesSeed(payload.savedImages ?? null);
  return resolvedStep;
};

const RestaurantRegister = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { login, user, isAuthenticated, isLoading: authLoading } = useAuth();
  const resumeEmail = searchParams.get('resume');
  const draftIdParam = searchParams.get('draft_id');
  const stepParam = searchParams.get('step');
  const resubmitParam = searchParams.get('resubmit');

  const [verified, setVerified] = useState(false);
  const [servicesChosen, setServicesChosen] = useState(false);
  const [formSeed, setFormSeed] = useState(emptyPartnerForm());
  const [resumeStep, setResumeStep] = useState(1);
  const [resumeCompleted, setResumeCompleted] = useState<number[]>([]);
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [draftIdState, setDraftIdState] = useState<number | null>(null);
  const [rejectionReason, setRejectionReason] = useState<string | null>(null);
  const [savedImagesSeed, setSavedImagesSeed] = useState<unknown>(null);
  const [previewUrls, setPreviewUrls] = useState<{
    restaurantImages: string[];
    foodImages: string[];
    deliveryMenuImages: string[];
    profileImage: string | null;
    fssaiDocument: string | null;
    aadharDocument: string | null;
    panDocument: string | null;
    gstDocument: string | null;
    cancelledCheque: string | null;
  } | null>(null);

  const [skipDraftBanner, setSkipDraftBanner] = useState(false);
  const [pendingDraft, setPendingDraft] = useState<OwnerDraft | null>(null);
  const [checkingDraft, setCheckingDraft] = useState(false);
  const [draftCheckComplete, setDraftCheckComplete] = useState(false);
  const [startingFresh, setStartingFresh] = useState(false);
  const [showStartFreshConfirm, setShowStartFreshConfirm] = useState(false);
  const loadedDraftIdRef = useRef<string | null>(null);

  const draftSetters = {
    setFormSeed,
    setResumeStep,
    setResumeCompleted,
    setServicesChosen,
    setDraftIdState,
    setSavedImagesSeed,
  };

  const syncDraftQuery = (draftId: number, step: number) => {
    const next = new URLSearchParams(searchParams);
    const draftIdStr = String(draftId);
    const stepStr = String(parseWizardStep(String(step), 1));
    if (next.get('draft_id') === draftIdStr && next.get('step') === stepStr) return;
    next.set('draft_id', draftIdStr);
    next.set('step', stepStr);
    next.delete('resume');
    setSearchParams(next, { replace: true });
  };

  const completeSession = async (email: string) => {
    saveVerifiedPartnerEmail(email);
    setFormSeed(emptyPartnerForm(email));
    setVerified(true);
  };

  const resolveStepOverride = (): number | null => {
    if (!stepParam) return null;
    const n = Number(stepParam);
    if (!Number.isFinite(n) || n < 1 || n > TOTAL_WIZARD_STEPS) return null;
    return Math.floor(n);
  };

  const loadDraftById = async (
    id: string,
    email: string,
    options?: { autoResume?: boolean; stepOverride?: number | null },
  ): Promise<boolean> => {
    try {
      const { data: draft } = await getOwnerDraftById(Number(id));
      const payload = asDraftPayload(draft.data);
      if (!payload?.form) return false;

      const urlStep =
        options?.stepOverride !== undefined ? options.stepOverride : resolveStepOverride();
      const resolvedStep = applyDraftToState(draft, email, draftSetters, urlStep);
      if (resolvedStep == null) return false;

      setVerified(true);
      setSkipDraftBanner(true);
      setDraftCheckComplete(true);
      loadedDraftIdRef.current = String(draft.id);
      syncDraftQuery(draft.id, resolvedStep);

      if (options?.autoResume) {
        toast.message('Resuming your saved application...');
      }
      return true;
    } catch (err) {
      console.error('Failed to load draft:', err);
      return false;
    }
  };

  const tryAutoResumeLatestDraft = async (email: string): Promise<boolean> => {
    try {
      const { data: drafts } = await getOwnerDrafts();
      if (!drafts.length) return false;
      return loadDraftById(String(drafts[0].id), email, { autoResume: true });
    } catch (err) {
      console.error('Failed to auto-resume latest draft:', err);
      return false;
    }
  };

  useEffect(() => {
    if (authLoading) return;

    const bootstrap = async () => {
      try {
        if (isAuthenticated && user?.email) {
          if (resubmitParam) {
            const { data } = await getApplicationDetailById(Number(resubmitParam));
            if (data) {
              setFormSeed(mapDetailToForm(data));
              if (data.media) {
                const { coverUrl, restaurantUrls } = splitCoverFromRestaurantMedia(
                  data.cover_image_url,
                  data.media.restaurant || [],
                );
                setSavedImagesSeed({
                  restaurantImages: restaurantUrls,
                  foodImages: data.media.food || [],
                  deliveryMenuImages: data.media.menu || [],
                  diningMenuImages: [],
                  profileImage: coverUrl,
                  fssaiDocument: documentMediaUrl(data.media.documents?.fssai),
                  aadharDocument: documentMediaUrl(data.media.documents?.aadhar),
                  panDocument: documentMediaUrl(data.media.documents?.pan),
                  gstDocument: documentMediaUrl(data.media.documents?.gst),
                  cancelledCheque: documentMediaUrl(data.media.documents?.cancelled_cheque),
                });
                setPreviewUrls({
                  restaurantImages: restaurantUrls,
                  foodImages: data.media.food || [],
                  deliveryMenuImages: data.media.menu || [],
                  profileImage: coverUrl,
                  fssaiDocument: documentMediaUrl(data.media.documents?.fssai),
                  aadharDocument: documentMediaUrl(data.media.documents?.aadhar),
                  panDocument: documentMediaUrl(data.media.documents?.pan),
                  gstDocument: documentMediaUrl(data.media.documents?.gst),
                  cancelledCheque: documentMediaUrl(data.media.documents?.cancelled_cheque),
                });
              }
              setRejectionReason(data.rejection_reason || 'Not specified');
              setResumeStep(1);
              setResumeCompleted([]);
              setServicesChosen(true);
              setVerified(true);
              setSkipDraftBanner(true);
              setDraftCheckComplete(true);
              setCheckingStatus(false);
              return;
            }
          }

          if (draftIdParam) {
            // Skip re-fetch when RegistrationLayout (or a prior bootstrap) already hydrated this draft.
            if (loadedDraftIdRef.current === draftIdParam && verified) {
              setCheckingStatus(false);
              return;
            }
            const loaded = await loadDraftById(draftIdParam, user.email);
            setCheckingStatus(false);
            if (loaded) return;
          }

          // Bare /restaurant/register: auto-hydrate latest server draft when present.
          if (!resumeEmail) {
            const autoLoaded = await tryAutoResumeLatestDraft(user.email);
            if (autoLoaded) {
              setCheckingStatus(false);
              return;
            }
          }

          saveVerifiedPartnerEmail(user.email);
          setFormSeed(emptyPartnerForm(user.email));
          setVerified(true);
          setCheckingStatus(false);
          return;
        }

        if (draftIdParam) {
          setCheckingStatus(false);
          return;
        }

        if (resumeEmail) {
          const raw = localStorage.getItem(`rb_partner_draft_${resumeEmail.trim().toLowerCase()}`);
          if (raw) {
            const draft = JSON.parse(raw) as DraftPayload & { form?: PartnerRegisterForm };
            if (draft?.form) {
              setFormSeed({ ...draft.form, email: resumeEmail, otpVerified: true });
              setResumeStep(parseWizardStep(stepParam, draft.step ?? 1));
              setResumeCompleted(draft.completed ?? []);
              if (draft.serviceTypes?.length) {
                setServicesChosen(true);
              }
              setVerified(true);
              setSkipDraftBanner(true);
              setDraftCheckComplete(true);
              setCheckingStatus(false);
              return;
            }
          }
        }

        clearVerifiedPartnerEmail();
        clearStoredPartnerApplication();
        setCheckingStatus(false);
      } catch (err) {
        console.error('Error bootstrapping registration form:', err);
        setCheckingStatus(false);
      }
    };

    void bootstrap();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, isAuthenticated, user?.email, resumeEmail, draftIdParam, resubmitParam]);

  useEffect(() => {
    if (!verified || servicesChosen || skipDraftBanner || draftCheckComplete || checkingStatus) {
      return;
    }

    const checkForDraft = async () => {
      setCheckingDraft(true);
      try {
        const { data: drafts } = await getOwnerDrafts();
        if (drafts.length > 0) {
          setPendingDraft(drafts[0]);
        }
      } catch {
        // silently proceed to service selection
      } finally {
        setCheckingDraft(false);
        setDraftCheckComplete(true);
      }
    };

    void checkForDraft();
  }, [verified, servicesChosen, skipDraftBanner, draftCheckComplete, checkingStatus]);

  const handleVerified = async (data: OwnerVerifyResponse, email: string) => {
    login(data.access, data.refresh, data.user);
    saveVerifiedPartnerEmail(email);
    if (draftIdParam) {
      const loaded = await loadDraftById(draftIdParam, email);
      if (loaded) {
        setCheckingStatus(false);
        return;
      }
    }
    if (!resumeEmail) {
      const autoLoaded = await tryAutoResumeLatestDraft(email);
      if (autoLoaded) {
        setCheckingStatus(false);
        return;
      }
    }
    void completeSession(email);
  };

  const handleServicesContinue = (serviceTypes: string[]) => {
    setFormSeed((prev) => ({ ...prev, serviceTypes }));
    setServicesChosen(true);
  };

  const handleContinueDraft = async () => {
    if (!pendingDraft || !user?.email) return;

    try {
      const { data: draft } = await getOwnerDraftById(pendingDraft.id);
      const resolvedStep = applyDraftToState(
        draft,
        user.email,
        draftSetters,
        resolveStepOverride(),
      );
      if (resolvedStep == null) {
        setPendingDraft(null);
        return;
      }
      syncDraftQuery(draft.id, resolvedStep);
      loadedDraftIdRef.current = String(draft.id);
      setPendingDraft(null);
      setVerified(true);
      setSkipDraftBanner(true);
      setDraftCheckComplete(true);
    } catch {
      setPendingDraft(null);
    }
  };

  const handleStartFresh = async () => {
    if (!pendingDraft) return;
    setStartingFresh(true);
    try {
      await deleteOwnerDraft(pendingDraft.id);
      loadedDraftIdRef.current = null;
      setShowStartFreshConfirm(false);
      setPendingDraft(null);
    } catch {
      // proceed even if delete fails
      loadedDraftIdRef.current = null;
      setShowStartFreshConfirm(false);
      setPendingDraft(null);
    } finally {
      setStartingFresh(false);
    }
  };

  if (checkingStatus) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f8f6f4] text-sm text-muted-foreground">
        Loading your registration…
      </div>
    );
  }

  if (!verified) {
    return <OtpGate onVerified={handleVerified} />;
  }

  if (checkingDraft || (!draftCheckComplete && !skipDraftBanner)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f8f6f4]">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
          Checking for saved progress…
        </div>
      </div>
    );
  }

  if (pendingDraft && !servicesChosen) {
    const restaurantLabel = pendingDraft.restaurant_name?.trim() || 'Untitled Restaurant';
    const lastSaved = pendingDraft.updated_at
      ? new Date(pendingDraft.updated_at).toLocaleString(undefined, {
          dateStyle: 'medium',
          timeStyle: 'short',
        })
      : null;

    return (
      <div className="restaurant-partner-auth flex min-h-screen items-center justify-center bg-gradient-to-b from-orange-50/50 to-[#f8f6f4] px-4 py-10">
        <div className="w-full max-w-lg rounded-xl border border-orange-100 bg-white p-6 shadow-lg border-l-4 border-l-orange-500 sm:p-8">
          <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-orange-100 text-orange-600">
            <Bookmark className="h-5 w-5" />
          </div>
          <h2 className="text-xl font-bold text-gray-900">Resume your registration</h2>
          <p className="mt-2 text-sm text-gray-600">
            You left off at Step {pendingDraft.current_step} of 3 —{' '}
            <span className="font-medium text-gray-800">{restaurantLabel}</span>
          </p>
          {lastSaved ? (
            <p className="mt-1 text-xs text-gray-500">Last saved {lastSaved}</p>
          ) : null}
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Button
              className="flex-1 bg-primary text-white hover:bg-primary/90"
              onClick={handleContinueDraft}
            >
              Continue where I left off
            </Button>
            <Button
              variant="outline"
              className="flex-1 border-orange-200 hover:bg-orange-50"
              disabled={startingFresh}
              onClick={() => setShowStartFreshConfirm(true)}
            >
              Start fresh
            </Button>
          </div>
        </div>

        <Dialog
          open={showStartFreshConfirm}
          onOpenChange={(open) => !open && !startingFresh && setShowStartFreshConfirm(false)}
        >
          <DialogContent className="max-w-md rounded-2xl">
            <DialogHeader>
              <DialogTitle>Start fresh?</DialogTitle>
              <DialogDescription>
                This will delete your saved draft for{' '}
                <strong>{restaurantLabel}</strong> and begin a new registration. This cannot be
                undone.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                variant="outline"
                disabled={startingFresh}
                onClick={() => setShowStartFreshConfirm(false)}
              >
                Cancel
              </Button>
              <Button
                className="bg-red-600 text-white hover:bg-red-700"
                disabled={startingFresh}
                onClick={() => void handleStartFresh()}
              >
                {startingFresh ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Deleting…
                  </>
                ) : (
                  'Delete draft & start fresh'
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  if (!servicesChosen) {
    return <ServiceSelectionModal onContinue={handleServicesContinue} />;
  }

  return (
    <RegistrationLayout
      initialForm={formSeed}
      initialStep={resumeStep}
      initialCompleted={resumeCompleted}
      initialDraftId={draftIdState}
      rejectionReason={rejectionReason}
      initialSavedImages={savedImagesSeed}
      initialPreviewUrls={previewUrls}
    />
  );
};

export default RestaurantRegister;
