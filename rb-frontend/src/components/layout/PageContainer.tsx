import { cn } from "@/lib/utils";

type PageContainerProps = {
  children: React.ReactNode;
  className?: string;
};

/** Shared page width — matches /restaurants listing (`container max-w-7xl`) */
const PageContainer = ({ children, className }: PageContainerProps) => (
  <div className={cn("container max-w-7xl py-6", className)}>{children}</div>
);

export default PageContainer;
