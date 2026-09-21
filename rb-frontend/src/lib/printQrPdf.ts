import QRCode from "qrcode";

function escapeHtml(value: string | number | null | undefined) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export type PrintQrPdfOptions = {
  url: string;
  heading: string;
  badge?: string | null;
  branchName?: string | null;
  hint: string;
  subhint?: string | null;
};

export function buildGuestQrPrintHtml(options: PrintQrPdfOptions, qrDataUrl: string) {
  const branch = options.branchName?.trim();
  const badge = options.badge?.trim();
  const subhint = options.subhint?.trim();

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(options.heading)}${branch ? ` · ${escapeHtml(branch)}` : ""}</title>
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
      width: 400px;
      max-width: 100%;
      background: #ffffff;
      border: 2px solid #e2e8f0;
      border-radius: 24px;
      padding: 32px 28px;
      text-align: center;
      box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.05), 0 8px 10px -6px rgba(0, 0, 0, 0.02);
    }
    .brand-pill {
      display: inline-block;
      margin: 0 0 10px;
      color: #ea580c;
      background: #fff7ed;
      border: 1px solid #ffedd5;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      padding: 4px 12px;
      border-radius: 9999px;
    }
    h1 {
      margin: 4px 0 0;
      font-size: 26px;
      font-weight: 800;
      letter-spacing: -0.02em;
      color: #0f172a;
    }
    .badge {
      display: inline-block;
      margin-top: 8px;
      padding: 3px 10px;
      font-size: 11px;
      font-weight: 600;
      border-radius: 6px;
      background: #f1f5f9;
      color: #475569;
    }
    .branch {
      margin-top: 6px;
      color: #334155;
      font-size: 15px;
      font-weight: 600;
    }
    .qr-container {
      margin: 22px auto 16px;
      padding: 14px;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 18px;
      display: inline-block;
      box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.04);
    }
    .qr-container img {
      display: block;
      width: 250px;
      height: 250px;
      border-radius: 8px;
    }
    .hint {
      margin-top: 6px;
      color: #0f172a;
      font-size: 14px;
      font-weight: 600;
    }
    .subhint {
      margin-top: 4px;
      color: #64748b;
      font-size: 12px;
      line-height: 1.4;
    }
    .url-box {
      margin-top: 18px;
      padding: 8px 12px;
      background: #f8fafc;
      border-radius: 10px;
      border: 1px dashed #cbd5e1;
    }
    .url {
      overflow-wrap: anywhere;
      color: #64748b;
      font-size: 10px;
      font-family: monospace;
      line-height: 1.35;
    }
    @page {
      size: A4;
      margin: 10mm;
    }
    @media print {
      body {
        background: #ffffff;
        padding: 0;
      }
      .card {
        border: 2px solid #cbd5e1;
        box-shadow: none;
        margin: 0 auto;
        page-break-inside: avoid;
      }
    }
  </style>
</head>
<body>
  <main class="card">
    <div class="brand-pill">ReserveBites</div>
    <h1>${escapeHtml(options.heading)}</h1>
    ${badge ? `<div class="badge">${escapeHtml(badge)}</div>` : ""}
    ${branch ? `<div class="branch">${escapeHtml(branch)}</div>` : ""}
    
    <div class="qr-container">
      <img src="${qrDataUrl}" alt="${escapeHtml(options.heading)}" />
    </div>

    <div class="hint">${escapeHtml(options.hint)}</div>
    ${subhint ? `<div class="subhint">${escapeHtml(subhint)}</div>` : ""}

    <div class="url-box">
      <div class="url">${escapeHtml(options.url)}</div>
    </div>
  </main>
</body>
</html>`;
}

export async function printQrAsPdf(options: PrintQrPdfOptions): Promise<boolean> {
  const printWindow = window.open("", "_blank", "width=750,height=920");
  if (!printWindow) return false;
  
  try {
    printWindow.document.write('<p style="font-family: sans-serif; padding: 24px; color: #475569;">Preparing printable PDF card…</p>');
    const dataUrl = await QRCode.toDataURL(options.url, {
      width: 400,
      margin: 2,
      errorCorrectionLevel: "H",
    });
    printWindow.document.open();
    printWindow.document.write(buildGuestQrPrintHtml(options, dataUrl));
    printWindow.document.close();
    printWindow.addEventListener("load", () => {
      printWindow.focus();
      printWindow.print();
    });
    return true;
  } catch {
    printWindow.close();
    return false;
  }
}

export async function downloadQrPng(url: string, filename: string): Promise<void> {
  const dataUrl = await QRCode.toDataURL(url, {
    width: 480,
    margin: 2,
    errorCorrectionLevel: "H",
  });
  const a = document.createElement("a");
  a.download = filename;
  a.href = dataUrl;
  a.click();
}
