// Builds the bonus artwork served by the Bonus panel (/images/bonus/<id>.png) from the full-size source PNGs the
// client supplied in public/images/bonus/Bonus/. The panel shows them at 60 px (64 px on mobile), so 192 px covers 3x.
// Run: node scripts/build-bonus-images.mjs
import path from "node:path";
import sharp from "sharp";

const dir = "public/images/bonus";
const sources = {
  "Caviar en stock.png": "caviar-en-stock",
  "Draps_propres.png": "draps-propres",
  "Football champagne.png": "football-champagne",
  "Here we go.png": "here-we-go",
  "La chatte à Dédé.png": "la-chatte-a-dede",
  "Le Cholismo.png": "cholismo",
  "Prime Time.png": "prime-time",
  "Sorti du frigo.png": "sorti-du-frigo",
};

for (const [source, name] of Object.entries(sources)) {
  const out = path.join(dir, `${name}.png`);
  const info = await sharp(path.join(dir, "Bonus", source)).resize(192, 192, { kernel: "lanczos3" }).png({ compressionLevel: 9, adaptiveFiltering: true }).toFile(out);
  console.log(`${out} ${info.width}x${info.height} ${info.size} B`);
}
