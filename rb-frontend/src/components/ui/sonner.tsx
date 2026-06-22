import { Toaster as Sonner, toast } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="light"
      position="top-right"
      className="toaster group"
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
