// Builds the playable page into dist/. Run with: bun run build
import { copyFileSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { makeBundle, root, writeIds } from "./bundle";

const dist = join(root, "dist");
mkdirSync(dist, { recursive: true });
writeIds();
writeFileSync(join(dist, "assets.js"), `window.SANS_ASSETS=${JSON.stringify(makeBundle())};\n`);
for (const f of ["index.html", "style.css"]) copyFileSync(join(root, "src", f), join(dist, f));
// iife, because browsers refuse to load module scripts from file:// pages.
const built = Bun.spawnSync(["bun", "build", join(root, "src/main.ts"), "--outfile", join(dist, "game.js"), "--format=iife", "--target=browser", "--sourcemap=linked"],
  { stdout: "inherit", stderr: "inherit", env: { ...process.env, PATH: `${join(process.execPath, "..")}:${process.env.PATH}` } });
if (!built.success) process.exit(1);
console.log(`Open dist/index.html (assets ${(statSync(join(dist, "assets.js")).size / 1e6).toFixed(1)} MB)`);
