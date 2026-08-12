import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, "screenshots");
const BASE = "http://localhost:8080";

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

let md = `# ReserveBites — Complete Screen Flow Guide

Generated: ${new Date().toISOString()}

Base URL: \`${BASE}\`

## Credentials used

| Role | Login |
|---|---|
| Super Admin | vanjaragargi@gmail.com (OTP \`123456\`) |
| Restaurant Admin / Owner | mairusharma05@gmail.com (OTP \`123456\`) |
| Customer | vanjaragargi3@gmail.com (OTP \`123456\`) |
| Delivery Agent | presharma293@gmail.com (OTP \`123456\`) — from DB |
| Staff / POS / KDS | username \`ss_pos\` / password \`Staff@123456\` @ \`bitess-1/paldi-branch-14\` (also \`ss_manager\`, \`ss_kitchen\`) |

## How to use

Screens are ordered **module → flow**. Each entry shows route, role, what it does, and the screenshot.

Re-run: \`node capture.mjs\` (full) or \`node capture-resume.mjs\` (remaining).

---

`;

const byModule = new Map();
for (const s of screens) {
  if (!byModule.has(s.module)) byModule.set(s.module, []);
  byModule.get(s.module).push(s);
}

for (const [module, items] of byModule) {
  md += `## ${module.replace(/^\d+-/, "").replace(/-/g, " ")}\n\n`;
  let flow = "";
  for (const s of items) {
    if (s.flow !== flow) {
      flow = s.flow;
      md += `### Flow: ${flow}\n\n`;
    }
    const rel = `screenshots/${s.module}/${s.name}.png`;
    const abs = path.join(OUT, s.module, `${s.name}.png`);
    const exists = fs.existsSync(abs);
    md += `#### ${s.name} — ${s.functionality}\n\n`;
    md += `- **Route:** \`${s.path}\`\n`;
    md += `- **Role:** \`${s.role}\`\n`;
    md += `- **Screenshot file:** \`${rel}\`\n`;
    if (!exists) md += `- **Missing screenshot**\n`;
    md += `\n`;
    if (exists) md += `![${s.name}](${rel})\n\n`;
  }
  md += `---\n\n`;
}

const outPath = path.join(__dirname, "SCREEN_FLOW_GUIDE.md");
fs.writeFileSync(outPath, md);
console.log(`Wrote ${outPath} (${(md.length / 1024).toFixed(1)} KB, ${screens.length} screens)`);
