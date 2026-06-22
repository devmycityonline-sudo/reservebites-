import { Link } from 'react-router-dom';
import { ArrowLeft, Shield, Sparkles } from 'lucide-react';

type PartnerFormShellProps = {
  title: string;
  subtitle: string;
  sideTitle: string;
  sideDescription: string;
  variant?: 'apply' | 'login';
  children: React.ReactNode;
};

const PartnerFormShell = ({
  title,
  subtitle,
  sideTitle,
  sideDescription,
  variant = 'apply',
  children,
}: PartnerFormShellProps) => (
  <div className="min-h-screen w-full bg-[#f8f6f4]">
    <header className="sticky top-0 z-50 border-b border-border bg-white/90 backdrop-blur-xl">
      <div className="flex w-full items-center justify-between gap-4 px-5 py-4 sm:px-8 lg:px-12">
        <div className="flex items-center gap-3">
          <Link
            to="/restaurant/register"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
              <Sparkles className="h-3.5 w-3.5 text-white" />
            </span>
            <div>
              <p className="font-heading text-sm font-bold leading-none sm:text-base">ReserveBites</p>
              <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Partner</p>
            </div>
          </div>
        </div>
        <Link
          to={variant === 'login' ? '/restaurant/register/apply' : '/restaurant/login'}
          className="text-sm font-semibold text-primary hover:underline"
        >
          {variant === 'login' ? 'Register Restaurant' : 'Partner Login'}
        </Link>
      </div>
    </header>

    <div className="w-full px-5 py-10 sm:px-8 lg:px-12 lg:py-14">
      <div className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-primary">Partner application</p>
        <h1 className="mt-2 font-heading text-3xl font-bold text-foreground sm:text-4xl">{title}</h1>
        <p className="mt-2 text-muted-foreground">{subtitle}</p>
      </div>

      <div className="w-full overflow-hidden rounded-3xl border border-border/60 bg-white shadow-[0_20px_60px_rgba(0,0,0,0.08)]">
        <div className="grid w-full lg:grid-cols-5">
          <div className="hidden border-r border-border/60 bg-gradient-to-br from-[#0f0f0f] to-[#1a1a1a] p-8 lg:col-span-2 lg:flex lg:flex-col lg:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-primary">Why ReserveBites</p>
              <h2 className="mt-3 font-heading text-2xl font-bold leading-snug text-white">{sideTitle}</h2>
              <p className="mt-3 text-sm leading-relaxed text-white/60">{sideDescription}</p>
            </div>
            <div className="mt-8 space-y-3">
              {['Email OTP verification', 'FSSAI & PAN compliance', 'Dedicated partner support'].map((item) => (
                <div key={item} className="flex items-center gap-2.5 text-sm text-white/70">
                  <Shield className="h-4 w-4 shrink-0 text-primary" />
                  {item}
                </div>
              ))}
            </div>
          </div>
          <div className="w-full p-6 sm:p-8 lg:col-span-3 lg:p-10">{children}</div>
        </div>
      </div>

      <p className="mt-8 flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
        <Shield className="h-3.5 w-3.5" />
        By continuing, you agree to ReserveBites partner terms &amp; privacy policy.
      </p>
    </div>
  </div>
);

export default PartnerFormShell;
