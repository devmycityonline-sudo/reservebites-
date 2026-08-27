import { cn } from "@/lib/utils";

type PageContainerProps = {
  children: React.ReactNode;
  className?: string;
  /** Drop the shared `container` / max-w-7xl shell (e.g. wider restaurant detail). */
  fluid?: boolean;
};

/** Shared page width — matches /restaurants listing (`container max-w-7xl`) */
const PageContainer = ({ children, className, fluid = false }: PageContainerProps) => (
  <div className={cn(fluid ? "w-full" : "container max-w-7xl py-6", className)}>{children}</div>
);

export default PageContainer;
