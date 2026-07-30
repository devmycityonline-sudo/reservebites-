import AppLayout from '@/components/layout/AppLayout';
import PageContainer from '@/components/layout/PageContainer';

type StaticPageShellProps = {
  title: string;
  subtitle?: string;
  lastUpdated?: string;
  children: React.ReactNode;
};

/** Shared chrome for public marketing / legal content pages. */
export default function StaticPageShell({
  title,
  subtitle,
  lastUpdated = '30 July 2026',
  children,
}: StaticPageShellProps) {
  return (
    <AppLayout>
      <PageContainer className="max-w-3xl py-10 md:py-14">
        <header className="mb-10 border-b border-border pb-8">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            ReserveBites
          </p>
          <h1 className="mt-3 font-heading text-3xl font-bold tracking-tight text-foreground md:text-4xl">
            {title}
          </h1>
          {subtitle ? (
            <p className="mt-3 text-base text-muted-foreground">{subtitle}</p>
          ) : null}
          <p className="mt-4 text-xs text-muted-foreground">Last updated: {lastUpdated}</p>
        </header>
        <div className="space-y-8 text-[15px] leading-relaxed text-foreground/90 [&_h2]:font-heading [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:tracking-tight [&_h2]:text-foreground [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-5">
          {children}
        </div>
      </PageContainer>
    </AppLayout>
  );
}
