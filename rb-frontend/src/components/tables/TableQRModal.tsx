import { useMemo } from "react";
import { Download, Printer, Utensils } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import QRCode from "qrcode";
import { toast } from "sonner";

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
  return normalizePublicUrl(table.qr_url, `/table/${table.qr_token}`);
}

function getTitle(table: Table) {
  if (table.floor_name) {
    return `Table ${table.table_number} · ${table.floor_name}`;
  }
  return `Table ${table.table_number}`;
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
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Table ${escapeHtml(table.table_number)} — Dine-in Order QR</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #0f172a;
      background: #f8fafc;
      padding: 20px;
    }
    .card {
      width: 380px;
      max-width: 100%;
      background: #ffffff;
      border: 2px solid #e2e8f0;
      border-radius: 24px;
      padding: 30px 24px;
      text-align: center;
      box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.05);
    }
    .brand-pill {
      display: inline-block;
      margin: 0 0 8px;
      color: #ea580c;
      background: #fff7ed;
      border: 1px solid #ffedd5;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      padding: 3px 10px;
      border-radius: 9999px;
    }
    h1 {
      margin: 4px 0 0;
      font-size: 28px;
      font-weight: 800;
      letter-spacing: -0.02em;
    }
    .meta {
      margin-top: 4px;
      color: #475569;
      font-size: 13px;
      font-weight: 500;
    }
    .qr-container {
      margin: 20px auto 14px;
      padding: 12px;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 16px;
      display: inline-block;
      box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.04);
    }
    .qr-container img {
      display: block;
      width: 240px;
      height: 240px;
      border-radius: 8px;
    }
    .instruction {
      margin-top: 6px;
      color: #0f172a;
      font-size: 14px;
      font-weight: 600;
    }
    .capacity {
      margin-top: 4px;
      color: #64748b;
      font-size: 12px;
    }
    .url-box {
      margin-top: 16px;
      padding: 6px 10px;
      background: #f8fafc;
      border-radius: 8px;
      border: 1px dashed #cbd5e1;
    }
    .url {
      overflow-wrap: anywhere;
      color: #64748b;
      font-size: 9px;
      font-family: monospace;
      line-height: 1.35;
    }
    @page {
      size: A4;
      margin: 10mm;
    }
    @media print {
      body { background: #ffffff; padding: 0; }
      .card { border: 2px solid #cbd5e1; box-shadow: none; margin: 0 auto; page-break-inside: avoid; }
    }
  </style>
</head>
<body>
  <main class="card">
    <div class="brand-pill">ReserveBites</div>
    <h1>Table ${escapeHtml(table.table_number)}</h1>
    ${location ? `<div class="meta">${escapeHtml(location)}</div>` : ""}
    
    <div class="qr-container">
      <img src="${qrDataUrl}" alt="QR for table ${escapeHtml(table.table_number)}" />
    </div>

    <div class="instruction">Scan with camera to order from this table</div>
    <div class="capacity">Seating Capacity: ${escapeHtml(table.min_capacity)}–${escapeHtml(table.capacity)} guests</div>

    <div class="url-box">
      <div class="url">${escapeHtml(qrUrl)}</div>
    </div>
  </main>
</body>
</html>`;
}

export function TableQRModal({ table, open, onClose }: TableQRModalProps) {
  const qrUrl = useMemo(() => getQrUrl(table), [table]);

  const handleDownload = async () => {
    try {
      const dataUrl = await QRCode.toDataURL(qrUrl, { width: 400, margin: 2, errorCorrectionLevel: "H" });
      const a = document.createElement("a");
      a.download = `table-${table.table_number}-order-qr.png`;
      a.href = dataUrl;
      a.click();
      toast.success(`Downloaded Table ${table.table_number} QR`);
    } catch {
      toast.error("Failed to download QR code");
    }
  };

  const handlePrint = async () => {
    const printWindow = window.open("", "_blank", "width=750,height=850");
    if (!printWindow) {
      toast.error("Allow pop-ups to print the QR code");
      return;
    }
    printWindow.document.write('<p style="font-family: sans-serif; padding: 24px; color: #475569;">Preparing printable table card…</p>');
    try {
      const dataUrl = await QRCode.toDataURL(qrUrl, { width: 400, margin: 2, errorCorrectionLevel: "H" });
      printWindow.document.open();
      printWindow.document.write(buildSingleQrPrintHtml(table, qrUrl, dataUrl));
      printWindow.document.close();
      printWindow.addEventListener("load", () => {
        printWindow.focus();
        printWindow.print();
      });
    } catch {
      printWindow.close();
      toast.error("Failed to prepare printable table card");
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-md print:border-0 print:shadow-none">
        <div className="qr-print-area">
          <DialogHeader className="print:items-center">
            <div className="flex items-center justify-between gap-2 pr-6">
              <DialogTitle className="text-lg font-bold text-slate-900 print:text-center">
                {getTitle(table)}
              </DialogTitle>
              <Badge variant="secondary" className="bg-orange-50 font-medium text-orange-700 border-orange-200">
                Dine-in Order QR
              </Badge>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Placed on Table {table.table_number}. Guests scan this QR to order food to this table and track their table bill.
            </p>
          </DialogHeader>

          <div className="mt-3 flex flex-col items-center gap-3">
            <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-inner">
              <QRCodeSVG
                id="table-qr-svg"
                value={qrUrl}
                size={200}
                level="H"
                includeMargin
              />
            </div>
            <p className="max-w-full break-all px-2 text-center font-mono text-[11px] text-slate-600 print:max-w-none">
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

        <div className="mt-2 flex gap-2 print:hidden">
          <Button type="button" variant="outline" className="flex-1 rounded-xl" onClick={() => void handleDownload()}>
            <Download className="mr-2 h-4 w-4" />
            Download PNG
          </Button>
          <Button type="button" className="flex-1 rounded-xl bg-orange-500 text-white hover:bg-orange-600" onClick={() => void handlePrint()}>
            <Printer className="mr-2 h-4 w-4" />
            Print PDF
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
