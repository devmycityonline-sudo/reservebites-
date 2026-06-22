import { useCallback, useEffect, useMemo, useState } from 'react';

import axios from 'axios';

import { ArrowLeft, Sparkles } from 'lucide-react';

import { Link, useLocation, useNavigate } from 'react-router-dom';



import AuthToggle from '@/components/restaurant-auth/AuthToggle';

import BrandingPanel from '@/components/restaurant-auth/BrandingPanel';

import LoginOtp from '@/components/restaurant-auth/LoginOtp';

import Step1Account from '@/components/restaurant-auth/Step1Account';

import Step2RestaurantInfo from '@/components/restaurant-auth/Step2RestaurantInfo';

import Step3Location from '@/components/restaurant-auth/Step3Location';

import Step4Services from '@/components/restaurant-auth/Step4Services';

import Step5Documents from '@/components/restaurant-auth/Step5Documents';

import Step6Bank from '@/components/restaurant-auth/Step6Bank';

import Step7Review from '@/components/restaurant-auth/Step7Review';

import StepProgressBar from '@/components/restaurant-auth/StepProgressBar';

import SuccessScreen from '@/components/restaurant-auth/SuccessScreen';

import { useAuth } from '@/context/AuthContext';

import { cn } from '@/lib/utils';

import { submitOwnerRegistration } from '@/services/ownerRegisterService';

import type { AuthMode } from '@/types/restaurantAuth';

import {

  emptyRegisterForm,

  type RegisterFiles,

  type RegisterFormState,

} from '@/types/restaurantRegisterForm';



const emptyFiles = (): RegisterFiles => ({

  fssaiDocument: null,

  panDocument: null,

  gstDocument: null,

  cancelledCheque: null,

});



const RestaurantAuth = () => {

  const location = useLocation();

  const navigate = useNavigate();

  const { user, isAuthenticated } = useAuth();



  const initialMode: AuthMode = location.pathname.includes('/login') ? 'login' : 'register';

  const [mode, setMode] = useState<AuthMode>(initialMode);

  const [step, setStep] = useState(1);

  const [form, setForm] = useState<RegisterFormState>(() => {

    const base = emptyRegisterForm();

    if (user?.email) {

      return { ...base, email: user.email, fullName: user.full_name || '', otpVerified: isAuthenticated };

    }

    return base;

  });

  const [files, setFiles] = useState<RegisterFiles>(emptyFiles);

  const [submitted, setSubmitted] = useState(false);

  const [submitting, setSubmitting] = useState(false);

  const [submitError, setSubmitError] = useState('');

  const [stepKey, setStepKey] = useState(0);



  useEffect(() => {

    setMode(location.pathname.includes('/login') ? 'login' : 'register');

  }, [location.pathname]);



  useEffect(() => {

    if (user?.email && isAuthenticated) {

      setForm((prev) => ({

        ...prev,

        email: user.email,

        fullName: prev.fullName || user.full_name || '',

        otpVerified: true,

      }));

    }

  }, [user, isAuthenticated]);



  const patchForm = useCallback((patch: Partial<RegisterFormState>) => {

    setForm((prev) => ({ ...prev, ...patch }));

  }, []);



  const patchFiles = useCallback((patch: Partial<RegisterFiles>) => {

    setFiles((prev) => ({ ...prev, ...patch }));

  }, []);



  const switchMode = (next: AuthMode) => {

    setMode(next);

    navigate(next === 'login' ? '/restaurant/login' : '/restaurant/register', { replace: true });

  };



  const goNext = () => {

    setStep((s) => Math.min(7, s + 1));

    setStepKey((k) => k + 1);

  };



  const goBack = () => {

    setStep((s) => Math.max(1, s - 1));

    setStepKey((k) => k + 1);

  };



  const goToStep = (target: number) => {

    setStep(target);

    setStepKey((k) => k + 1);

  };



  const handleSubmit = async () => {

    setSubmitError('');

    setSubmitting(true);

    try {

      await submitOwnerRegistration(form, files);

      setSubmitted(true);

    } catch (err) {

      if (axios.isAxiosError(err)) {

        const detail = err.response?.data?.detail;

        setSubmitError(typeof detail === 'string' ? detail : 'Submission failed. Please try again.');

      } else {

        setSubmitError('Submission failed. Please try again.');

      }

    } finally {

      setSubmitting(false);

    }

  };



  const handleResubmit = (email: string) => {

    patchForm({ email, otpVerified: true });

    switchMode('register');

    setStep(1);

    setSubmitted(false);

  };



  const stepContent = useMemo(() => {

    if (submitted) {

      return <SuccessScreen fullName={form.fullName} email={form.email} />;

    }



    if (mode === 'login') {

      return <LoginOtp onSwitchRegister={() => switchMode('register')} onResubmit={handleResubmit} />;

    }



    switch (step) {

      case 1:

        return <Step1Account form={form} onChange={patchForm} onNext={goNext} />;

      case 2:

        return <Step2RestaurantInfo form={form} onChange={patchForm} onBack={goBack} onNext={goNext} />;

      case 3:

        return <Step3Location form={form} onChange={patchForm} onBack={goBack} onNext={goNext} />;

      case 4:

        return <Step4Services form={form} onChange={patchForm} onBack={goBack} onNext={goNext} />;

      case 5:

        return (

          <Step5Documents

            form={form}

            files={files}

            onChange={patchForm}

            onFilesChange={patchFiles}

            onBack={goBack}

            onNext={goNext}

          />

        );

      case 6:

        return (

          <Step6Bank

            form={form}

            files={files}

            onChange={patchForm}

            onFilesChange={patchFiles}

            onBack={goBack}

            onNext={goNext}

          />

        );

      case 7:

        return (

          <Step7Review

            form={form}

            onChange={patchForm}

            onBack={goBack}

            onEditStep={goToStep}

            onSubmit={handleSubmit}

            submitting={submitting}

          />

        );

      default:

        return null;

    }

  }, [submitted, mode, step, form, files, patchForm, patchFiles, submitting]);



  return (

    <div className="restaurant-partner-auth flex min-h-screen">

      <BrandingPanel />



      <main className="partner-form-panel flex min-h-screen w-full flex-col md:w-[60%] md:shadow-[-12px_0_40px_rgba(234,88,12,0.06)]">

        <div className="flex items-center justify-between border-b border-orange-100 bg-white px-5 py-4 md:hidden">

          <Link to="/" className="flex h-9 w-9 items-center justify-center rounded-lg border border-orange-100 text-muted-foreground">

            <ArrowLeft className="h-4 w-4" />

          </Link>

          <div className="flex items-center gap-2">

            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary shadow-sm shadow-primary/25">

              <Sparkles className="h-4 w-4 text-white" />

            </span>

            <p className="font-heading text-lg font-bold text-foreground">ReserveBites</p>

          </div>

          <div className="w-9" />

        </div>



        <div className="hidden items-center gap-3 border-b border-orange-100 bg-white px-8 py-4 md:flex">

          <Link

            to="/"

            className="flex h-9 w-9 items-center justify-center rounded-lg border border-orange-100 text-muted-foreground transition-colors hover:bg-orange-50 hover:text-primary"

          >

            <ArrowLeft className="h-4 w-4" />

          </Link>

          <p className="text-xs font-semibold uppercase tracking-widest text-primary">Partner with us</p>

        </div>



        <div className="flex flex-1 flex-col overflow-y-auto px-6 py-8 sm:px-10">

          <div className="mx-auto w-full max-w-[520px]">

            {!submitted ? (

              <>

                <AuthToggle mode={mode} onChange={switchMode} />

                {mode === 'register' ? <StepProgressBar currentStep={step} /> : null}

              </>

            ) : null}



            <div

              key={`${mode}-${step}-${stepKey}-${submitted}`}

              className={cn(

                'rounded-2xl transition-all duration-200 ease-in-out animate-in fade-in slide-in-from-right-2',

                !submitted && 'border border-orange-100/80 bg-white p-6 shadow-sm sm:p-8',

              )}

            >

              {stepContent}

            </div>



            {submitError ? <p className="mt-4 text-sm text-red-500">{submitError}</p> : null}

          </div>

        </div>

      </main>



      {submitting ? (

        <div className="fixed inset-0 z-50 flex items-center justify-center bg-orange-950/20 backdrop-blur-sm">

          <div className="rounded-2xl border border-orange-100 bg-white px-8 py-6 text-center shadow-xl">

            <p className="text-lg font-semibold text-foreground">Saving…</p>

            <p className="mt-1 text-sm text-muted-foreground">Submitting your application</p>

          </div>

        </div>

      ) : null}

    </div>

  );

};



export default RestaurantAuth;


