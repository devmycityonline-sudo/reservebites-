import { useMemo, useState } from "react";
import { Check, Copy, Download, ExternalLink, Printer, QrCode } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { downloadQrPng, printQrAsPdf } from "@/lib/printQrPdf";
import { cn } from "@/lib/utils";

export type GuestQrKind = "walkin" | "menu";

interface GuestQrMeta {
  heading: string;
  badge: string;
  badgeTone: "indigo" | "amber";
  description: string;
  locationTip: string;
  printHeading: string;
  hint: string;
  subhint: string;
  fileStem: string;
}

const COPY: Record<GuestQrKind, GuestQrMeta> = {
  menu: {
    heading: "Digital Menu QR Code",
    badge: "View Only · No Ordering",
    badgeTone: "indigo",
    description:
      "Scanning opens the digital menu to explore dishes, prices, photos, and allergen tags directly on mobile devices.",
    locationTip: "Place on table stands, acrylic holders, bar counters, or display screens.",
    printHeading: "Digital Menu",
    hint: "Scan with your camera to view our digital menu",
    subhint: "Browse categories, ingredients, and prices · No ordering required",
    fileStem: "digital-menu-qr",
  },
  walkin: {
    heading: "Walk-in Queue QR Code",
    badge: "Entrance Waiting List",
    badgeTone: "amber",
    description:
      "Scanning allows walk-in guests to enter their party size and join the live waiting queue from their phone.",
    locationTip: "Place at the restaurant entrance, reception podium, or host stand.",
    printHeading: "Walk-in Waiting List",
    hint: "Scan with your camera to join the waiting list",
    subhint: "Track your queue number live · We'll notify you when your table is ready",
    fileStem: "walkin-queue-qr",
  },
};

type GuestQrCardProps = {
  kind: GuestQrKind;
  qrUrl: string;
  branchName: string;
};

function fileSafe(value: string) {
  return value.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "branch";
}

export function GuestQrCard({ kind, qrUrl, branchName }: GuestQrCardProps) {
  const copy = COPY[kind];
  const svgId = useMemo(() => `${kind}-guest-qr-svg`, [kind]);
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [printing, setPrinting] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(qrUrl);
      setCopied(true);
      toast.success("Link copied to clipboard");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Failed to copy link");
    }
  };

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadQrPng(qrUrl, `${copy.fileStem}-${fileSafe(branchName)}.png`);
      toast.success(`Downloaded ${copy.heading} PNG`);
    } catch {
      toast.error("Failed to download QR code image");
    } finally {
      setDownloading(false);
    }
  };

  const handlePrintPdf = async () => {
    setPrinting(true);
    try {
      const opened = await printQrAsPdf({
        url: qrUrl,
        heading: copy.printHeading,
        badge: copy.badge,
        branchName,
        hint: copy.hint,
        subhint: copy.subhint,
      });
      if (!opened) {
        toast.error("Please allow pop-ups to open the printable PDF preview.");
      }
    } catch {
      toast.error("Failed to prepare printable PDF");
    } finally {
      setPrinting(false);
    }
  };

  return (
    <div
      className={cn(
        "relative flex flex-col justify-between overflow-hidden rounded-2xl border bg-white p-5 shadow-sm transition-all hover:shadow-md",
        kind === "menu" ? "border-indigo-100/80 hover:border-indigo-200" : "border-amber-100/80 hover:border-amber-200",
      )}
    >
      <div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-bold tracking-tight text-slate-900">{copy.heading}</h3>
            <p className="mt-0.5 text-xs text-slate-500">{copy.locationTip}</p>
          </div>
          <Badge
            variant="outline"
            className={cn(
              "font-medium",
              copy.badgeTone === "indigo"
                ? "border-indigo-200 bg-indigo-50/80 text-indigo-700"
                : "border-amber-200 bg-amber-50/80 text-amber-700",
            )}
          >
            {copy.badge}
          </Badge>
        </div>

        <p className="mt-2.5 text-xs leading-relaxed text-slate-600">{copy.description}</p>

        <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row sm:items-start">
          <div className="group relative shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white p-3 shadow-inner">
            <QRCodeSVG id={svgId} value={qrUrl} size={150} level="H" includeMargin />
          </div>

          <div className="min-w-0 flex-1 space-y-3">
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-2.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Target URL</span>
              <p className="mt-0.5 break-all font-mono text-[11px] leading-tight text-slate-700">{qrUrl}</p>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 rounded-lg text-xs"
                onClick={() => void handleCopy()}
              >
                {copied ? <Check className="mr-1.5 h-3.5 w-3.5 text-emerald-600" /> : <Copy className="mr-1.5 h-3.5 w-3.5" />}
                {copied ? "Copied" : "Copy Link"}
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 rounded-lg text-xs"
                disabled={downloading}
                onClick={() => void handleDownload()}
              >
                <Download className="mr-1.5 h-3.5 w-3.5" />
                {downloading ? "Saving…" : "Download PNG"}
              </Button>

              <Button
                type="button"
                variant="default"
                size="sm"
                className={cn(
                  "h-8 rounded-lg text-xs text-white",
                  kind === "menu" ? "bg-indigo-600 hover:bg-indigo-700" : "bg-orange-500 hover:bg-orange-600",
                )}
                disabled={printing}
                onClick={() => void handlePrintPdf()}
              >
                <Printer className="mr-1.5 h-3.5 w-3.5" />
                {printing ? "Preparing…" : "Print PDF"}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
