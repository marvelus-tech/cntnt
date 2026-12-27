/**
 * Generates light-first R33L icon + splash sources under apps/mobile/resources/.
 * Requires: npm run assets:generate (uses sharp from @capacitor/assets).
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const resourcesDir = path.join(root, "resources");

const cream = "#f2f0eb";
const ink = "#121110";
const accent = "#c8f55a";

async function drawIcon(size) {
  const radius = Math.round(size * 0.22);
  const svg = `
    <svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${size}" height="${size}" rx="${radius}" fill="${cream}"/>
      <circle cx="${size * 0.5}" cy="${size * 0.46}" r="${size * 0.17}" fill="${accent}"/>
      <text x="50%" y="${size * 0.82}" text-anchor="middle"
        font-family="system-ui, sans-serif" font-weight="800" font-size="${size * 0.16}"
        fill="${ink}" letter-spacing="-2">R33L</text>
    </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

async function drawSplash(width, height) {
  const svg = `
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${width}" height="${height}" fill="${cream}"/>
      <circle cx="${width / 2}" cy="${height * 0.42}" r="${width * 0.12}" fill="${accent}"/>
      <text x="50%" y="${height * 0.58}" text-anchor="middle"
        font-family="system-ui, sans-serif" font-weight="800" font-size="${width * 0.09}"
        fill="${ink}" letter-spacing="-3">R33L</text>
    </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

await mkdir(resourcesDir, { recursive: true });
await writeFile(path.join(resourcesDir, "icon.png"), await drawIcon(1024));
await writeFile(path.join(resourcesDir, "splash.png"), await drawSplash(2732, 2732));
console.log("Wrote apps/mobile/resources/icon.png and splash.png");