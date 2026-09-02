// Renders the app mark to the PNG sizes the PWA installers need.
// Run with: node scripts/make-icons.mjs
import { mkdir, writeFile } from "node:fs/promises";
import sharp from "sharp";

// IRON, from src/app/globals.css. Worn rubber, chalk, and one real plate.
const IRON = "#14120f";
const CHALK = "#f3efe7";
const PLATE_20 = "#2a6ee8";

/**
 * Barbell mark on a 512 grid, centred. Bar and collars are chalk; the plates
 * wear the colour a 20 kg plate wears in every gym on earth, which is the
 * whole idea the app is built on.
 */
const mark = () => `
  <g fill="${CHALK}">
    <rect x="88"  y="224" width="24"  height="64"  rx="10"/>
    <rect x="136" y="240" width="240" height="32"  rx="16"/>
    <rect x="400" y="224" width="24"  height="64"  rx="10"/>
  </g>
  <g fill="${PLATE_20}">
    <rect x="120" y="200" width="40"  height="112" rx="14"/>
    <rect x="352" y="200" width="40"  height="112" rx="14"/>
  </g>`;

const rounded = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="112" fill="${IRON}"/>
  ${mark()}
</svg>`;

const square = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="${IRON}"/>
  ${mark()}
</svg>`;

// Maskable: the mark shrinks into the 80% safe zone so no crop can clip it.
const maskable = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="${IRON}"/>
  <g transform="translate(256 256) scale(0.72) translate(-256 -256)">${mark()}</g>
</svg>`;

const png = (svg, size) =>
  sharp(Buffer.from(svg)).resize(size, size).png({ compressionLevel: 9 }).toBuffer();

await mkdir("public/icons", { recursive: true });

const jobs = [
  ["public/icons/icon-192.png", rounded, 192],
  ["public/icons/icon-512.png", rounded, 512],
  ["public/icons/icon-maskable-512.png", maskable, 512],
  ["public/icons/apple-touch-icon.png", square, 180],
];

for (const [path, svg, size] of jobs) {
  await writeFile(path, await png(svg, size));
  console.log("wrote", path);
}

// Source of truth for the browser tab icon.
await writeFile("src/app/icon.svg", rounded);
console.log("wrote src/app/icon.svg");
