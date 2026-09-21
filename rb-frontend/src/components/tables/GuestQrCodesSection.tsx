import { QrCode, Sparkles, UtensilsCrossed, Users } from "lucide-react";
import { GuestQrCard } from "@/components/tables/GuestQrCard";

type GuestQrCodesSectionProps = {
  branchName: string;
  walkinUrl?: string | null;
  menuUrl?: string | null;
};

export function GuestQrCodesSection({ branchName, walkinUrl, menuUrl }: GuestQrCodesSectionProps) {
  if (!walkinUrl && !menuUrl) return null;

  return (
    <section className="space-y-4 rounded-3xl border border-slate-200/80 bg-gradient-to-b from-slate-50/90 to-slate-100/40 p-5 shadow-sm">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500/10 text-orange-600">
            <QrCode className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Restaurant & Guest QR Codes</h2>
            <p className="text-xs text-slate-500">
              Download or print standalone QR codes for stands, counters, and entrance areas.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11px] text-slate-600">
          <UtensilsCrossed className="h-3.5 w-3.5 text-orange-500" />
          <span>
            <strong className="font-semibold text-slate-800">Dine-in Table Ordering:</strong> Use the dedicated table QRs on the floor plan below.
          </span>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {menuUrl ? <GuestQrCard kind="menu" qrUrl={menuUrl} branchName={branchName} /> : null}
        {walkinUrl ? <GuestQrCard kind="walkin" qrUrl={walkinUrl} branchName={branchName} /> : null}
      </div>
    </section>
  );
}
