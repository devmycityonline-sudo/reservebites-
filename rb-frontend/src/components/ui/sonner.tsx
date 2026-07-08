import { Toaster as Sonner, toast } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="light"
      position="top-right"
      // Clear the fixed customer header (cart / profile) so toasts never steal clicks.
      offset={80}
      className="toaster group pointer-events-none [&_[data-sonner-toast]]:pointer-events-auto"
      toastOptions={{
        duration: 4000,
        classNames: {
          toast:
            "group toast border-0 shadow-lg data-[type=success]:bg-orange-500 data-[type=success]:text-white data-[type=error]:bg-red-600 data-[type=error]:text-white",
          description: "text-white/90",
          actionButton: "bg-white/20 text-white hover:bg-white/30",
          cancelButton: "bg-white/20 text-white hover:bg-white/30",
        },
      }}
      {...props}
    />
  );
};

export { Toaster, toast };
