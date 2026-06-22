import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';

import PartnerFormShell from '@/components/restaurant-auth/PartnerFormShell';
import Step1Account from '@/components/restaurant-auth/Step1Account';
import Step2RestaurantInfo from '@/components/restaurant-auth/Step2RestaurantInfo';
import Step3Services from '@/components/restaurant-auth/Step3Services';
import StepProgressBar from '@/components/restaurant-auth/StepProgressBar';
import { useAuth } from '@/context/AuthContext';
import { getRegistrationStatus } from '@/services/ownerRegisterService';
import {
  emptyAccountStep,
  emptyRestaurantInfo,
  emptyServicesStep,
  type AccountStepData,
  type RestaurantInfoStepData,
  type ServicesStepData,
} from '@/types/restaurantAuth';

const RestaurantPartnerApply = () => {
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const [step, setStep] = useState(1);
  const [account, setAccount] = useState<AccountStepData>(emptyAccountStep());
  const [info, setInfo] = useState<RestaurantInfoStepData>(emptyRestaurantInfo());
  const [services, setServices] = useState<ServicesStepData>(emptyServicesStep());
  const [checkingStatus, setCheckingStatus] = useState(true);

  useEffect(() => {
    const check = async () => {
      if (!isAuthenticated || user?.role !== 'restaurant_owner') {
        setCheckingStatus(false);
        return;
      }

      setAccount((prev) => ({
        ...prev,
        email: user.email || prev.email,
        full_name: user.full_name || prev.full_name,
        phone: user.phone?.replace(/\D/g, '').slice(-10) || prev.phone,
      }));

      try {
        const { data } = await getRegistrationStatus();
        if (data.approval_status === 'pending') {
          navigate('/restaurant/register/success', { state: { email: user.email }, replace: true });
          return;
        }
        if (data.approval_status === 'approved') {
          navigate(user.redirect_to || '/restaurant-panel', { replace: true });
          return;
        }
        // rejected or no restaurant — stay on apply form (step 2+ if already verified)
        if (user.email) {
          setAccount((prev) => ({ ...prev, email: user.email!, otpVerified: true }));
          setStep(2);
        }
      } catch {
        // not logged in or status unavailable
      } finally {
        setCheckingStatus(false);
      }
    };

    check();
  }, [isAuthenticated, user, navigate]);

  const handleExistingOwner = (status: string) => {
    if (status === 'pending') {
      navigate('/restaurant/register/success', { state: { email: account.email } });
    }
  };

  const handleSuccess = (email: string) => {
    navigate('/restaurant/register/success', { state: { email } });
  };

  if (checkingStatus) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f8f6f4]">
        <p className="text-sm text-muted-foreground">Loading your application…</p>
      </div>
    );
  }

  return (
    <PartnerFormShell
      title="Register your restaurant"
      subtitle="Complete all 3 steps. Our team reviews applications within 24–48 hours."
      sideTitle="Join India's fastest-growing food platform"
      sideDescription="Secure OTP verification. Your data is encrypted and never shared with third parties."
    >
      <StepProgressBar currentStep={step} />
      <AnimatePresence mode="wait">
        <motion.div
          key={step}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -16 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
        >
          {step === 1 ? (
            <Step1Account
              data={account}
              onChange={setAccount}
              onNext={() => setStep(2)}
              onExistingOwner={handleExistingOwner}
            />
          ) : null}
          {step === 2 ? (
            <Step2RestaurantInfo
              data={info}
              onChange={setInfo}
              onBack={() => setStep(1)}
              onNext={() => setStep(3)}
            />
          ) : null}
          {step === 3 ? (
            <Step3Services
              account={account}
              info={info}
              data={services}
              onChange={setServices}
              onBack={() => setStep(2)}
              onSuccess={handleSuccess}
            />
          ) : null}
        </motion.div>
      </AnimatePresence>
    </PartnerFormShell>
  );
};

export default RestaurantPartnerApply;
