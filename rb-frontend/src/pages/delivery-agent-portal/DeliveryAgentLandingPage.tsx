import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bike,
  Clock,
  ClipboardList,
  IndianRupee,
  MapPin,
  ShieldCheck,
  Smartphone,
  TrendingUp,
  Wallet,
} from 'lucide-react';

import { useAuth } from '@/context/AuthContext';
import { deliveryAgentPortalApi } from '@/services/deliveryAgentPortalApi';
import { Button } from '@/components/ui/button';
import scooterImage from '@/assets/delivery_scooter.png';
import { cn } from '@/lib/utils';

const perks = [
  { icon: IndianRupee, title: 'Earn up to ₹25,000/month', desc: 'Flexible shifts, peak-hour bonuses & tips' },
  { icon: Clock, title: 'Work on your schedule', desc: 'Full-time or part-time — you choose your hours' },
  { icon: Wallet, title: 'Weekly payouts', desc: 'Transparent earnings directly to your bank account' },
  { icon: MapPin, title: 'Deliver near you', desc: 'Choose your city & preferred delivery zones' },
];

const steps = [
  { n: '1', title: 'Register online', desc: 'Fill your details & upload documents in 5 minutes' },
  { n: '2', title: 'Get verified', desc: 'Our team reviews your profile within 24–48 hours' },
  { n: '3', title: 'Start delivering', desc: 'Go online, accept orders & earn from day one' },
];

const statusCopy = (status: string | null) => {
  if (status === 'approved') return { label: 'Approved', hint: 'Go online and start accepting delivery orders.' };
  if (status === 'rejected') return { label: 'Not approved', hint: 'Update your application and resubmit for review.' };
  if (status === 'pending') return { label: 'Under review', hint: 'Admin is reviewing your application.' };
  return { label: 'Application submitted', hint: 'Track your onboarding progress on the dashboard.' };
};

const DeliveryAgentLandingPage = () => {
  const navigate = useNavigate();
  const { user, isAuthenticated, isLoading } = useAuth();
  const [agentStatus, setAgentStatus] = useState<string | null>(null);

  const hasApplication = isAuthenticated && user?.role === 'delivery_agent';
  const status = statusCopy(agentStatus);

  useEffect(() => {
    if (!hasApplication) {
      setAgentStatus(null);
      return;
    }
    deliveryAgentPortalApi
      .me()
      .then((res) => setAgentStatus(res.data.status))
      .catch(() => setAgentStatus('pending'));
  }, [hasApplication]);

  useEffect(() => {
    if (!isLoading && hasApplication && agentStatus === 'approved') {
      navigate('/delivery-agent/home', { replace: true });
    }
  }, [agentStatus, hasApplication, isLoading, navigate]);

  return (
    <div className="min-h-screen bg-white">
      {/* Hero */}
      <header className="relative overflow-hidden bg-gradient-to-br from-[#E23744] via-[#e84550] to-[#c62828] text-white">
        <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
        <div className="absolute -bottom-20 -left-10 h-56 w-56 rounded-full bg-black/10 blur-2xl" />

        <div className="relative mx-auto flex max-w-6xl flex-col items-center gap-8 px-4 py-10 md:flex-row md:py-16">
          <div className="flex-1 text-center md:text-left">
            <p className="text-sm font-semibold uppercase tracking-widest text-white/80">ReserveBites Delivery</p>
            <h1 className="mt-3 text-4xl font-extrabold leading-tight md:text-5xl">
              Deliver happiness.
              <br />
              <span className="text-yellow-300">Earn every mile.</span>
            </h1>
            <p className="mt-4 max-w-lg text-base text-white/90 md:text-lg">
              {hasApplication
                ? `Welcome back, ${user?.full_name || 'Partner'}! Your delivery partner application is on file.`
                : "Join Gujarat's fastest-growing food delivery fleet. Flexible hours, instant order alerts & weekly payouts — just like Swiggy & Zomato partners."}
            </p>

            {!isLoading && hasApplication ? (
              <div className="mt-8 space-y-4">
                <div className="inline-flex flex-col items-center gap-2 rounded-2xl border border-white/25 bg-white/10 px-4 py-3 backdrop-blur-sm sm:flex-row sm:items-center md:inline-flex">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-white/20">
                    <ClipboardList className="h-5 w-5" />
                  </span>
                  <div className="text-center sm:text-left">
                    <p className="text-sm font-bold">
                      Application status:{' '}
                      <span
                        className={cn(
                          agentStatus === 'approved' && 'text-yellow-300',
                          agentStatus === 'rejected' && 'text-red-200',
                          (!agentStatus || agentStatus === 'pending') && 'text-yellow-200',
                        )}
                      >
                        {status.label}
                      </span>
                    </p>
                    <p className="text-xs text-white/80">{status.hint}</p>
                  </div>
                </div>
                <div className="flex flex-col gap-3 sm:flex-row sm:justify-center md:justify-start">
                  <Link to="/delivery-agent/dashboard">
                    <Button className="h-12 w-full rounded-xl bg-white px-8 text-base font-bold text-[#E23744] shadow-lg shadow-black/10 hover:bg-gray-100 sm:w-auto">
                      View Application
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </Button>
                  </Link>
                  {agentStatus === 'rejected' ? (
                    <Link to="/delivery-agent/application/edit">
                      <Button
                        variant="outline"
                        className="h-12 w-full rounded-xl border-2 border-white bg-transparent px-8 text-base font-semibold text-white hover:bg-white/10 sm:w-auto"
                      >
                        Edit & Resubmit
                      </Button>
                    </Link>
                  ) : null}
                  {agentStatus === 'approved' ? (
                    <Link to="/delivery-agent/home">
                      <Button
                        variant="outline"
                        className="h-12 w-full rounded-xl border-2 border-white bg-transparent px-8 text-base font-semibold text-white hover:bg-white/10 sm:w-auto"
                      >
                        Open Dashboard
                      </Button>
                    </Link>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center md:justify-start">
                <Link to="/delivery-agent/register">
                  <Button className="h-12 w-full rounded-xl bg-white px-8 text-base font-bold text-[#E23744] hover:bg-gray-100 sm:w-auto">
                    Join as Delivery Partner
                  </Button>
                </Link>
                <Link to="/delivery-agent/login">
                  <Button
                    variant="outline"
                    className="h-12 w-full rounded-xl border-2 border-white bg-transparent px-8 text-base font-semibold text-white hover:bg-white/10 sm:w-auto"
                  >
                    Partner Login
                  </Button>
                </Link>
              </div>
            )}

            <p className="mt-4 flex items-center justify-center gap-2 text-sm text-white/80 md:justify-start">
              <ShieldCheck className="h-4 w-4" /> 10,000+ deliveries completed across Ahmedabad
            </p>
          </div>

          <div className="flex flex-1 justify-center">
            <div className="relative">
              <div className="absolute inset-0 rounded-full bg-yellow-300/20 blur-2xl" />
              <img src={scooterImage} alt="Delivery partner" className="relative h-56 w-56 object-contain drop-shadow-2xl md:h-72 md:w-72" />
            </div>
          </div>
        </div>
      </header>

      {/* Stats strip */}
      <section className="border-b border-gray-100 bg-gray-50 py-6">
        <div className="mx-auto grid max-w-4xl grid-cols-3 gap-4 px-4 text-center">
          {[
            { value: '₹180+', label: 'Avg. per delivery' },
            { value: '24/7', label: 'Support' },
            { value: '48h', label: 'Fast onboarding' },
          ].map((s) => (
            <div key={s.label}>
              <p className="text-2xl font-extrabold text-[#E23744]">{s.value}</p>
              <p className="text-xs text-gray-600 sm:text-sm">{s.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Perks */}
      <section className="mx-auto max-w-6xl px-4 py-14">
        <h2 className="text-center text-2xl font-bold text-gray-900 md:text-3xl">Why partner with ReserveBites?</h2>
        <p className="mx-auto mt-2 max-w-xl text-center text-gray-600">Everything you need to start earning as a delivery partner</p>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {perks.map(({ icon: Icon, title, desc }) => (
            <div key={title} className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
              <div className="mb-3 grid h-11 w-11 place-items-center rounded-xl bg-red-50 text-[#E23744]">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="font-bold text-gray-900">{title}</h3>
              <p className="mt-1 text-sm text-gray-600">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="bg-gray-50 py-14">
        <div className="mx-auto max-w-4xl px-4">
          <h2 className="text-center text-2xl font-bold text-gray-900">How it works</h2>
          <div className="mt-10 space-y-6">
            {steps.map((step) => (
              <div key={step.n} className="flex items-start gap-4 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#E23744] text-sm font-bold text-white">
                  {step.n}
                </span>
                <div>
                  <h3 className="font-bold text-gray-900">{step.title}</h3>
                  <p className="mt-1 text-sm text-gray-600">{step.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Requirements */}
      <section className="mx-auto max-w-4xl px-4 py-14">
        <h2 className="text-center text-2xl font-bold text-gray-900">What you&apos;ll need</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {[
            { icon: Smartphone, text: 'Android smartphone with internet' },
            { icon: Bike, text: 'Bike, scooter or car with valid RC' },
            { icon: ShieldCheck, text: 'Aadhar, PAN & driving license' },
            { icon: TrendingUp, text: 'Bank account for weekly payouts' },
          ].map(({ icon: Icon, text }) => (
            <div key={text} className="flex items-center gap-3 rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
              <Icon className="h-5 w-5 shrink-0 text-[#E23744]" />
              <span className="text-sm font-medium text-gray-800">{text}</span>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="bg-[#E23744] px-4 py-12 text-center text-white">
        {hasApplication ? (
          <>
            <h2 className="text-2xl font-bold">Your application is on file</h2>
            <p className="mt-2 text-white/90">{status.hint}</p>
            <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link to="/delivery-agent/dashboard">
                <Button className="h-12 rounded-xl bg-white px-10 text-base font-bold text-[#E23744] hover:bg-gray-100">
                  View Application
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
              {agentStatus === 'rejected' ? (
                <Link to="/delivery-agent/application/edit">
                  <Button
                    variant="outline"
                    className="h-12 rounded-xl border-2 border-white bg-transparent px-10 text-base font-semibold text-white hover:bg-white/10"
                  >
                    Edit & Resubmit
                  </Button>
                </Link>
              ) : null}
            </div>
          </>
        ) : (
          <>
            <h2 className="text-2xl font-bold">Ready to hit the road?</h2>
            <p className="mt-2 text-white/90">Register now — approval within 48 hours</p>
            <Link to="/delivery-agent/register" className="mt-6 inline-block">
              <Button className="h-12 rounded-xl bg-white px-10 text-base font-bold text-[#E23744] hover:bg-gray-100">
                Start Registration
              </Button>
            </Link>
          </>
        )}
      </section>

      <footer className="border-t border-gray-100 py-6 text-center text-sm text-gray-500">
        <p>© ReserveBites Delivery Partners</p>
        <p className="mt-1">
          {hasApplication ? (
            <>
              Track your application on the{' '}
              <Link to="/delivery-agent/dashboard" className="font-semibold text-[#E23744] hover:underline">
                partner dashboard
              </Link>
            </>
          ) : (
            <>
              Already a partner?{' '}
              <Link to="/delivery-agent/login" className="font-semibold text-[#E23744] hover:underline">
                Login here
              </Link>
            </>
          )}
        </p>
      </footer>
    </div>
  );
};

export default DeliveryAgentLandingPage;
