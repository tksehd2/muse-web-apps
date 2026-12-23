import { build } from "esbuild";
import sharp from "sharp";
import { mkdir, copyFile, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
const out = "../../yeobaek/";
await mkdir(out, { recursive: true });
await build({
  entryPoints: ["src/main.tsx"],
  bundle: true,
  minify: true,
  jsx: "automatic",
  outfile: out + "app.js",
  target: "safari17",
});
execFileSync(process.execPath, [
  "node_modules/@tailwindcss/cli/dist/index.mjs",
  "-i",
  "src/theme.css",
  "-o",
  out + "app.css",
  "--minify",
]);
const assets = ["index.html", "manifest.webmanifest"];
for (const file of assets) await copyFile(file, out + file);
for (const size of [180, 192, 512]) {
  const file = "icon-" + size + ".png";
  await sharp("icon.svg").resize(size).png().toFile(file);
  await copyFile(file, out + file);
  assets.push(file);
}
assets.push("app.js", "app.css");
const hash = createHash("sha256");
for (const name of assets) hash.update(await readFile(out + name));
const worker = await readFile("src/sw.js", "utf8");
hash.update(worker);
await writeFile(
  out + "sw.js",
  worker
    .replace("VERSION", hash.digest("hex").slice(0, 16))
    .replace("ASSETS", JSON.stringify(assets)),
);
