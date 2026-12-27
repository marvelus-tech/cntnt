/**
 * Builds a PNG contact sheet of web + native icons for PR verification.
 */
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(__dirname, "..");
const outDir = "/opt/cursor/artifacts";

const panels = [
  { label: "Web favicon.svg → 512", file: "apps/web/public/icon-512.png", size: 220 },
  { label: "Web favicon 32px", file: "apps/web/public/favicon-32.png", size: 96 },
  { label: "Apple touch 180", file: "apps/web/public/apple-touch-icon.png", size: 180 },
  {
    label: "iOS App Store 1024",
    file: "apps/mobile/ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png",
    size: 220,
  },
  {
    label: "Android xxxhdpi launcher",
    file: "apps/mobile/android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png",
    size: 192,
  },
  {
    label: "Android foreground (safe zone)",
    file: "apps/mobile/android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_foreground.png",
    size: 192,
  },
];

async function loadPanel({ file, size }) {
  const full = path.join(repoRoot, file);
  return sharp(await readFile(full))
    .resize(size, size, { fit: "contain", background: "#F2F0EB" })
    .png()
    .toBuffer();
}

async function main() {
  await mkdir(outDir, { recursive: true });
  const pad = 40;
  const labelH = 36;
  const colW = 280;
  const rowH = 280;
  const cols = 3;
  const rows = Math.ceil(panels.length / cols);
  const width = cols * colW + pad * 2;
  const height = rows * (rowH + labelH) + pad * 2;

  const composites = [];
  for (let i = 0; i < panels.length; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const panel = panels[i];
    const img = await loadPanel(panel);
    const x = pad + col * colW + Math.round((colW - panel.size) / 2);
    const y = pad + row * (rowH + labelH) + labelH;
    composites.push({ input: img, left: x, top: y });
  }

  const svgLabels = panels
    .map((p, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = pad + col * colW + colW / 2;
      const y = pad + row * (rowH + labelH) + 24;
      return `<text x="${x}" y="${y}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#121110">${p.label}</text>`;
    })
    .join("");

  const base = await sharp({
    create: { width, height, channels: 3, background: "#F2F0EB" },
  })
    .composite([
      {
        input: Buffer.from(
          `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">${svgLabels}</svg>`,
        ),
      },
      ...composites,
    ])
    .png()
    .toBuffer();

  const outPath = path.join(outDir, "r33l-4c-icons-verification.png");
  await writeFile(outPath, base);
  console.log(outPath);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});