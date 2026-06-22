import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import OtpGate from '@/components/restaurant-register/OtpGate';
import RegistrationLayout from '@/components/restaurant-register/RegistrationLayout';
import ServiceSelectionModal from '@/components/restaurant-register/ServiceSelectionModal';
import { useAuth } from '@/context/AuthContext';
import type { OwnerVerifyResponse } from '@/types/restaurantRegister';
import { emptyPartnerForm, type PartnerRegisterForm } from '@/types/partnerRegisterForm';
import { clearStoredPartnerApplication } from '@/utils/partnerApplicationStorage';
import {
  clearVerifiedPartnerEmail,
  saveVerifiedPartnerEmail,
} from '@/utils/partnerDraftStorage';
import { getApplicationDetailById, getDrafts } from '@/services/ownerRegisterService';

const mapDetailToForm = (detail: any): PartnerRegisterForm => {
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
    operatingHours: detail.operating_hours || empty.operating_hours,
    deliveryHours: detail.operating_hours || empty.deliveryHours,
    diningHours: detail.operating_hours || empty.diningHours,
    fssaiNumber: detail.fssai_number || '',
    fssaiExpiry: detail.fssai_expiry || '',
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
  };
};

const RestaurantRegister = () => {
  const [searchParams] = useSearchParams();
  const { login, user, isAuthenticated, isLoading: authLoading } = useAuth();
  const resumeEmail = searchParams.get('resume');
  const draftIdParam = searchParams.get('draft_id');
  const resubmitParam = searchParams.get('resubmit');

  const [verified, setVerified] = useState(false);
  const [servicesChosen, setServicesChosen] = useState(false);
  const [formSeed, setFormSeed] = useState(emptyPartnerForm());
  const [resumeStep, setResumeStep] = useState(1);
  const [resumeCompleted, setResumeCompleted] = useState<number[]>([]);
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [draftIdState, setDraftIdState] = useState<number | null>(null);
  const [rejectionReason, setRejectionReason] = useState<string | null>(null);
  const [savedImagesSeed, setSavedImagesSeed] = useState<any>(null);
  const [previewUrls, setPreviewUrls] = useState<any>(null);

  const completeSession = async (email: string) => {
    saveVerifiedPartnerEmail(email);
    setFormSeed(emptyPartnerForm(email));
    setVerified(true);
  };

  useEffect(() => {
    if (authLoading) return;

    const bootstrap = async () => {
      try {
        if (isAuthenticated && user?.email) {
          // If resubmit param is present
          if (resubmitParam) {
            const { data } = await getApplicationDetailById(Number(resubmitParam));
            if (data) {
              setFormSeed(mapDetailToForm(data));
              if (data.media) {
                setSavedImagesSeed({
                  restaurantImages: data.media.restaurant || [],
                  foodImages: data.media.food || [],
                  deliveryMenuImages: data.media.menu || [],
                  diningMenuImages: [],
                  profileImage: null,
                  fssaiDocument: data.media.documents?.fssai || null,
                  panDocument: data.media.documents?.pan || null,
                  gstDocument: data.media.documents?.gst || null,
                  cancelledCheque: data.media.documents?.cancelled_cheque || null,
                });
                setPreviewUrls({
                  restaurantImages: data.media.restaurant || [],
                  foodImages: data.media.food || [],
                  deliveryMenuImages: data.media.menu || [],
                  fssaiDocument: data.media.documents?.fssai || null,
                  panDocument: data.media.documents?.pan || null,
                  gstDocument: data.media.documents?.gst || null,
                  cancelledCheque: data.media.documents?.cancelled_cheque || null,
                });
              }
              setRejectionReason(data.rejection_reason || 'Not specified');
              setResumeStep(1);
              setResumeCompleted([]);
              setServicesChosen(true);
              setVerified(true);
              setCheckingStatus(false);
              return;
            }
          }

          // If draft_id param is present
          if (draftIdParam) {
            const { data: drafts } = await getDrafts();
            const draft = drafts.find((d) => String(d.id) === draftIdParam);
            if (draft && draft.data) {
              setFormSeed({ ...draft.data.form, email: user.email, otpVerified: true });
              setResumeStep(draft.data.step || 1);
              setResumeCompleted(draft.data.completed || []);
              if (draft.data.serviceTypes?.length) {
                setServicesChosen(true);
              }
              setDraftIdState(draft.id);
              setSavedImagesSeed(draft.data.savedImages || null);
              setVerified(true);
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

        // Check if legacy resumeEmail is present (localstorage draft)
        if (resumeEmail) {
          // Keep legacy localstorage check as fallback
          const raw = localStorage.getItem(`rb_partner_draft_${resumeEmail.trim().toLowerCase()}`);
          if (raw) {
            const draft = JSON.parse(raw);
            if (draft) {
              setFormSeed({ ...draft.form, email: resumeEmail, otpVerified: true });
              setResumeStep(draft.step);
              setResumeCompleted(draft.completed);
              if (draft.serviceTypes?.length) {
                setServicesChosen(true);
              }
              setVerified(true);
              setCheckingStatus(false);
              return;
            }
          }
        }

        // Clear stale session
        clearVerifiedPartnerEmail();
        clearStoredPartnerApplication();
        setCheckingStatus(false);
      } catch (err) {
        console.error('Error bootstrapping registration form:', err);
        setCheckingStatus(false);
      }
    };

    bootstrap();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, isAuthenticated, user?.email, resumeEmail, draftIdParam, resubmitParam]);

  const handleVerified = (data: OwnerVerifyResponse, email: string) => {
    login(data.access, data.refresh, data.user);
    saveVerifiedPartnerEmail(email);
    void completeSession(email);
  };

  const handleServicesContinue = (serviceTypes: string[]) => {
    setFormSeed((prev) => ({ ...prev, serviceTypes }));
    setServicesChosen(true);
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
