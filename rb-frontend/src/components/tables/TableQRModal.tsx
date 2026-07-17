import { useMemo } from "react";
import { Download, Printer } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import QRCode from "qrcode";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { normalizePublicUrl } from "@/lib/publicUrl";
import type { Table } from "@/types/table";

export interface TableQRModalProps {
  table: Table;
  open: boolean;
  onClose: () => void;
}

function getQrUrl(table: Table) {
  return normalizePublicUrl(table.qr_url, `/menu?tableId=${table.id}`);
}

function getTitle(table: Table) {
  if (table.floor_name) {
    return `Table ${table.table_number} · ${table.floor_name}`;
  }
  return `Table ${table.table_number} — QR Code`;
}

function escapeHtml(value: string | number | null | undefined) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildSingleQrPrintHtml(table: Table, qrUrl: string, qrDataUrl: string) {
  const location = [table.floor_name, table.zone].filter(Boolean).join(" · ");
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(getTitle(table))}</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; font-family: Arial, sans-serif; color: #0f172a; background: #fff; }
    .card { width: 360px; border: 1px solid #cbd5e1; border-radius: 20px; padding: 22px; text-align: center; }
    h1 { margin: 0; font-size: 24px; }
    .meta, .capacity { margin-top: 6px; color: #475569; font-size: 13px; }
    img { display: block; width: 260px; height: 260px; margin: 18px auto; }
    .url { overflow-wrap: anywhere; color: #64748b; font-size: 10px; line-height: 1.35; }
    @page { size: A4; margin: 12mm; }
  </style>
</head>
<body>
  <main class="card">
    <h1>Table ${escapeHtml(table.table_number)}</h1>
    ${location ? `<div class="meta">${escapeHtml(location)}</div>` : ""}
    <img src="${qrDataUrl}" alt="QR for table ${escapeHtml(table.table_number)}" />
    <div class="capacity">Capacity ${escapeHtml(table.min_capacity)}-${escapeHtml(table.capacity)}</div>
    <div class="url">${escapeHtml(qrUrl)}</div>
  </main>
</body>
</html>`;
}

export function TableQRModal({ table, open, onClose }: TableQRModalProps) {
  const qrUrl = useMemo(() => getQrUrl(table), [table]);

  const handleDownload = async () => {
    const dataUrl = await QRCode.toDataURL(qrUrl, { width: 360, margin: 2, errorCorrectionLevel: "H" });
    const a = document.createElement("a");
    a.download = `table-${table.table_number}-qr.png`;
    a.href = dataUrl;
    a.click();
  };

  const handlePrint = async () => {
    const printWindow = window.open("", "_blank", "width=700,height=700");
    if (!printWindow) return;
    printWindow.document.write("<p style=\"font-family: Arial, sans-serif; padding: 24px;\">Preparing QR code...</p>");
    const dataUrl = await QRCode.toDataURL(qrUrl, { width: 360, margin: 2, errorCorrectionLevel: "H" });
    printWindow.document.open();
    printWindow.document.write(buildSingleQrPrintHtml(table, qrUrl, dataUrl));
    printWindow.document.close();
    printWindow.addEventListener("load", () => {
      printWindow.focus();
      printWindow.print();
    });
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-md print:border-0 print:shadow-none">
        <div className="qr-print-area">
          <DialogHeader className="print:items-center">
            <DialogTitle className="print:text-center">{getTitle(table)}</DialogTitle>
          </DialogHeader>

          <div className="flex flex-col items-center gap-4">
            <QRCodeSVG
              id="table-qr-svg"
              value={qrUrl}
              size={220}
              level="H"
              includeMargin
            />
            <p className="max-w-full truncate px-2 text-center text-xs text-muted-foreground print:max-w-none">
              {qrUrl}
            </p>
            <div className="flex flex-wrap justify-center gap-2 print:hidden">
              <Badge variant="secondary">
                Cap {table.min_capacity}–{table.capacity}
              </Badge>
              {table.zone ? <Badge variant="outline">{table.zone}</Badge> : null}
              {table.floor_name ? <Badge variant="outline">{table.floor_name}</Badge> : null}
            </div>
          </div>
        </div>

        <div className="flex gap-2 print:hidden">
          <Button type="button" variant="outline" className="flex-1 rounded-xl" onClick={handleDownload}>
            <Download className="mr-2 h-4 w-4" />
            Download PNG
          </Button>
          <Button type="button" variant="outline" className="flex-1 rounded-xl" onClick={handlePrint}>
            <Printer className="mr-2 h-4 w-4" />
            Print
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
