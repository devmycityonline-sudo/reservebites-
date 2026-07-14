import { useMemo } from "react";
import { Download, Printer } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";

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

export function TableQRModal({ table, open, onClose }: TableQRModalProps) {
  const qrUrl = useMemo(() => getQrUrl(table), [table]);

  const handleDownload = () => {
    const svg = document.getElementById("table-qr-svg");
    if (!svg) return;

    const svgData = new XMLSerializer().serializeToString(svg);
    const canvas = document.createElement("canvas");
    canvas.width = 260;
    canvas.height = 260;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, 0, 0);
      const a = document.createElement("a");
      a.download = `table-${table.table_number}-qr.png`;
      a.href = canvas.toDataURL("image/png");
      a.click();
    };
    img.src = `data:image/svg+xml;base64,${btoa(svgData)}`;
  };

  const handlePrint = () => {
    window.print();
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
