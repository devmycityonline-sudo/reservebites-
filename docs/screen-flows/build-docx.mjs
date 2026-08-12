import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  ImageRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  PageBreak,
  AlignmentType,
} from "docx";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DOC = path.join(__dirname, "ReserveBites_Screen_Flow_Guide.docx");
const SCREENSHOTS = path.join(__dirname, "screenshots");

const src = fs.readFileSync(path.join(__dirname, "capture.mjs"), "utf8");
const re =
  /add\(\s*"([^"]+)"\s*,\s*"([^"]+)"\s*,\s*"([^"]+)"\s*,\s*"([^"]+)"\s*,\s*"([^"]+)"\s*,\s*"([^"]+)"\s*\)/g;
const screens = [];
let m;
while ((m = re.exec(src))) {
  screens.push({
    module: m[1],
    flow: m[2],
    name: m[3],
    path: m[4],
    role: m[5],
    functionality: m[6],
  });
}

function cell(text, bold = false) {
  return new TableCell({
    width: { size: bold ? 2800 : 6200, type: WidthType.DXA },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 4, color: "CCCCCC" },
      bottom: { style: BorderStyle.SINGLE, size: 4, color: "CCCCCC" },
      left: { style: BorderStyle.SINGLE, size: 4, color: "CCCCCC" },
      right: { style: BorderStyle.SINGLE, size: 4, color: "CCCCCC" },
    },
    children: [
      new Paragraph({
        children: [new TextRun({ text, bold, size: 20, font: "Calibri" })],
      }),
    ],
  });
}

function p(text, opts = {}) {
  return new Paragraph({
    spacing: { after: 120 },
    ...opts,
    children: [
      new TextRun({
        text,
        size: opts.size || 22,
        font: "Calibri",
        bold: opts.bold,
        color: opts.color,
      }),
    ],
  });
}

function heading(text, level) {
  return new Paragraph({
    heading: level,
    spacing: { before: 280, after: 160 },
    children: [new TextRun({ text, bold: true, font: "Calibri" })],
  });
}

/** Scale image to fit ~6.3" page width while keeping aspect ratio. */
function imageParagraph(absPath) {
  const buf = fs.readFileSync(absPath);
  // PNG IHDR width/height at bytes 16-23
  const natW = buf.readUInt32BE(16);
  const natH = buf.readUInt32BE(20);
  const maxW = 580;
  const maxH = 780;
  const scale = Math.min(maxW / natW, maxH / natH, 1);
  const width = Math.max(1, Math.round(natW * scale));
  const height = Math.max(1, Math.round(natH * scale));

  return new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 120, after: 240 },
    children: [
      new ImageRun({
        data: buf,
        transformation: { width, height },
        type: "png",
      }),
    ],
  });
}

const children = [];

children.push(
  new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { after: 200 },
    children: [
      new TextRun({
        text: "ReserveBites — Complete Screen Flow Guide",
        bold: true,
        size: 36,
        font: "Calibri",
        color: "E8441A",
      }),
    ],
  }),
);

children.push(p(`Generated: ${new Date().toISOString().slice(0, 10)}`, { size: 20 }));
children.push(p("Base URL: http://localhost:8080", { size: 20 }));
children.push(p(`Total screens: ${screens.length}`, { size: 20 }));

children.push(heading("Credentials used", HeadingLevel.HEADING_1));

const credRows = [
  ["Super Admin", "vanjaragargi@gmail.com (OTP 123456)"],
  ["Restaurant Admin / Owner", "mairusharma05@gmail.com (OTP 123456)"],
  ["Customer", "vanjaragargi3@gmail.com (OTP 123456)"],
  ["Delivery Agent", "presharma293@gmail.com (OTP 123456)"],
  [
    "Staff / POS / KDS",
    "ss_pos / Staff@123456 @ bitess-1/paldi-branch-14 (also ss_manager, ss_kitchen)",
  ],
].map(
  ([role, login]) =>
    new TableRow({
      children: [cell(role, true), cell(login)],
    }),
);

children.push(
  new Table({
    width: { size: 9000, type: WidthType.DXA },
    columnWidths: [2800, 6200],
    rows: [
      new TableRow({
        children: [cell("Role", true), cell("Login", true)],
      }),
      ...credRows,
    ],
  }),
);

children.push(
  p(
    "Screens are ordered module → flow. Each entry includes route, role, functionality, and screenshot.",
    { size: 20 },
  ),
);

const byModule = new Map();
for (const s of screens) {
  if (!byModule.has(s.module)) byModule.set(s.module, []);
  byModule.get(s.module).push(s);
}

let firstModule = true;
for (const [module, items] of byModule) {
  if (!firstModule) {
    children.push(new Paragraph({ children: [new PageBreak()] }));
  }
  firstModule = false;

  const title = module.replace(/^\d+-/, "").replace(/-/g, " ");
  children.push(heading(title, HeadingLevel.HEADING_1));

  let flow = "";
  for (const s of items) {
    if (s.flow !== flow) {
      flow = s.flow;
      children.push(heading(`Flow: ${flow}`, HeadingLevel.HEADING_2));
    }

    children.push(heading(`${s.name} — ${s.functionality}`, HeadingLevel.HEADING_3));
    children.push(p(`Route: ${s.path}`, { size: 20 }));
    children.push(p(`Role: ${s.role}`, { size: 20 }));
    children.push(p(`Screenshot: ${s.module}/${s.name}.png`, { size: 18, color: "666666" }));

    const imgPath = path.join(SCREENSHOTS, s.module, `${s.name}.png`);
    if (fs.existsSync(imgPath)) {
      try {
        children.push(imageParagraph(imgPath));
      } catch (err) {
        children.push(p(`[Could not embed image: ${err.message}]`, { size: 18, color: "AA0000" }));
      }
    } else {
      children.push(p("[Screenshot missing]", { size: 18, color: "AA0000" }));
    }
  }
}

const doc = new Document({
  creator: "ReserveBites",
  title: "ReserveBites Complete Screen Flow Guide",
  description: "Flow-wise screenshots of all modules",
  sections: [
    {
      properties: {
        page: {
          margin: { top: 720, right: 720, bottom: 720, left: 720 },
        },
      },
      children,
    },
  ],
});

const buffer = await Packer.toBuffer(doc);
fs.writeFileSync(OUT_DOC, buffer);
console.log(`Wrote ${OUT_DOC} (${(buffer.length / 1024 / 1024).toFixed(1)} MB)`);
