import { useMemo } from "react";
import { Download } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { normalizePublicUrl } from "@/lib/publicUrl";

type WalkInEntranceQRProps = {
  walkinUrl: string;
  branchName: string;
};

export function WalkInEntranceQR({ walkinUrl, branchName }: WalkInEntranceQRProps) {
  const title = useMemo(() => `Walk-in — ${branchName}`, [branchName]);
  const qrUrl = useMemo(() => normalizePublicUrl(walkinUrl, '/walkin'), [walkinUrl]);

  const handleDownload = () => {
    const svg = document.getElementById("walkin-entrance-qr-svg");
    if (!svg) return;
    const svgData = new XMLSerializer().serializeToString(svg);
    const canvas = document.createElement("canvas");
    canvas.width = 280;
    canvas.height = 280;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const img = new Image();
    img.onload = () => {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
      const a = document.createElement("a");
      a.download = `walkin-qr-${branchName.replace(/\s+/g, "-").toLowerCase()}.png`;
      a.href = canvas.toDataURL("image/png");
      a.click();
    };
    img.src = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svgData)))}`;
  };

  return (
    <div className="rounded-xl border border-orange-100 bg-orange-50/40 p-4">
      <Label className="text-sm font-semibold text-slate-800">Walk-in entrance QR</Label>
      <p className="mt-1 text-xs text-slate-500">
        Print at the entrance so guests can join the waiting list.
      </p>
      <div className="mt-3 flex flex-col items-center gap-3 sm:flex-row sm:items-start">
        <div className="rounded-lg border bg-white p-3">
          <QRCodeSVG id="walkin-entrance-qr-svg" value={qrUrl} size={160} level="M" />
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <p className="break-all text-xs text-slate-600">{qrUrl}</p>
          <Button type="button" variant="outline" size="sm" className="rounded-lg" onClick={handleDownload}>
            <Download className="mr-2 h-4 w-4" />
            Download PNG
          </Button>
        </div>
      </div>
    </div>
  );
}
