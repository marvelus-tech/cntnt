/**
 * Rasterizes apps/web/public/favicon.svg (R33L 4C) into web favicons, PWA icons,
 * and Capacitor source PNGs under apps/mobile/resources/.
 */
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import toIco from "to-ico";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(__dirname, "..");
const webPublic = path.join(repoRoot, "apps/web/public");
const mobileResources = path.join(repoRoot, "apps/mobile/resources");
const svgPath = path.join(webPublic, "favicon.svg");

const page = "#F2F0EB";
const ink = "#121110";

async function rasterize(size) {
  const svg = await readFile(svgPath);
  return sharp(svg, { density: Math.max(72, Math.ceil((size / 512) * 144)) })
    .resize(size, size, { fit: "fill" })
    .png()
    .toBuffer();
}

async function writeSplash(width, height, background) {
  const iconSize = Math.round(Math.min(width, height) * 0.34);
  const icon = await rasterize(iconSize);
  const left = Math.round((width - iconSize) / 2);
  const top = Math.round((height - iconSize) / 2);
  const splash = await sharp({
    create: {
      width,
      height,
      channels: 4,
      background,
    },
  })
    .composite([{ input: icon, left, top }])
    .png()
    .toBuffer();
  await writeFile(path.join(mobileResources, "splash.png"), splash);
}

async function main() {
  await mkdir(mobileResources, { recursive: true });
  await mkdir(webPublic, { recursive: true });

  const icon1024 = await rasterize(1024);
  await writeFile(path.join(mobileResources, "icon.png"), icon1024);

  const sizes = [16, 32, 48, 180, 192, 512];
  const pngs = {};
  for (const size of sizes) {
    pngs[size] = await rasterize(size);
  }

  await writeFile(path.join(webPublic, "favicon-32.png"), pngs[32]);
  await writeFile(path.join(webPublic, "favicon.ico"), await toIco([pngs[16], pngs[32], pngs[48]]));
  await writeFile(path.join(webPublic, "apple-touch-icon.png"), pngs[180]);
  await writeFile(path.join(webPublic, "icon-192.png"), pngs[192]);
  await writeFile(path.join(webPublic, "icon-512.png"), pngs[512]);

  await writeSplash(2732, 2732, page);

  console.log("Wrote web favicons + apps/mobile/resources/icon.png and splash.png");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});