import sharp from "sharp";
import { readFile, copyFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
const directory = new URL("../public/icons/", import.meta.url);
const source = await readFile(new URL("logoBG.svg", directory));
const background = "#121820";
const variants = [
  ["favicon-32", 32, "mogige-favicon-32.png"],
  ["icon-192", 192, "mogige-icon-192.png"],
  ["icon-512", 512, "mogige-icon-512.png"],
  ["apple-touch-icon", 180, "mogige-apple-touch-icon.png"],
  ["maskable-512", 512, "mogige-maskable-512.png"],
];
for (const [name, size, legacy] of variants) {
  const maskable = name.startsWith("maskable");
  const inner = maskable ? Math.round(size * 0.72) : size;
  let icon = sharp(source, { density: 192 })
    .resize(inner, inner, { fit: "contain", background })
    .flatten({ background });
  if (maskable) {
    const before = Math.floor((size - inner) / 2),
      after = size - inner - before;
    icon = icon.extend({
      top: before,
      left: before,
      bottom: after,
      right: after,
      background,
    });
  }
  const path = new URL(`mogige-${name}-v2.png`, directory);
  await icon.png().toFile(fileURLToPath(path));
  // Correct old URLs too, for clients still holding the previous manifest.
  await copyFile(path, new URL(legacy, directory));
}
for (const [legacy, current] of [
  ["apple-touch-icon.png", "mogige-apple-touch-icon-v2.png"],
  ["icon-192.png", "mogige-icon-192-v2.png"],
  ["icon-512.png", "mogige-icon-512-v2.png"],
  ["maskable-512.png", "mogige-maskable-512-v2.png"],
])
  await copyFile(new URL(current, directory), new URL(legacy, directory));
console.log(
  "Generated app icons directly from logoBG.svg (v2 + compatibility URLs)",
);
