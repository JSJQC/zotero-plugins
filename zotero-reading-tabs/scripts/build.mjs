import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";
import { zipSync } from "fflate";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const addonDir = path.join(rootDir, "addon");
const buildDir = path.join(rootDir, "build");
const distDir = path.join(rootDir, "dist");
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, "package.json"), "utf8"));

function copyDirRecursive(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function collectFilesForZip(dir, prefix = "", map = {}) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    const relPath = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      collectFilesForZip(fullPath, relPath, map);
    } else {
      map[relPath] = new Uint8Array(fs.readFileSync(fullPath));
    }
  }
  return map;
}

async function main() {
  // 1. Clean & prepare output directories
  fs.rmSync(buildDir, { recursive: true, force: true });
  fs.mkdirSync(buildDir, { recursive: true });
  fs.mkdirSync(distDir, { recursive: true });

  // 2. Copy static Zotero addon assets (manifest.json, chrome/, locale/, etc.)
  copyDirRecursive(addonDir, buildDir);

  // Sync version from package.json into built manifest.json
  const manifestPath = path.join(buildDir, "manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  manifest.version = pkg.version;
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");

  // 3. Bundle src/bootstrap.ts -> build/bootstrap.js for Zotero 7 & 8's bootstrap sandbox
  const bootstrapFooter = [
    "",
    "// Expose Zotero 7/8 bootstrap lifecycle hooks at sandbox top-level",
    "function install(data, reason) { return __ZRT_BOOTSTRAP__.install(data, reason); }",
    "function uninstall(data, reason) { return __ZRT_BOOTSTRAP__.uninstall(data, reason); }",
    "function startup(data, reason) { return __ZRT_BOOTSTRAP__.startup(data, reason); }",
    "function shutdown(data, reason) { return __ZRT_BOOTSTRAP__.shutdown(data, reason); }",
    "function onMainWindowLoad(data) { return __ZRT_BOOTSTRAP__.onMainWindowLoad(data); }",
    "function onMainWindowUnload(data) { return __ZRT_BOOTSTRAP__.onMainWindowUnload(data); }",
    "",
  ].join("\n");

  const stylesPath = path.join(addonDir, "chrome", "content", "styles", "reading-tabs.css");
  const stylesCss = fs.readFileSync(stylesPath, "utf8");

  await esbuild.build({
    entryPoints: [path.join(rootDir, "src", "bootstrap.ts")],
    bundle: true,
    format: "iife",
    globalName: "__ZRT_BOOTSTRAP__",
    platform: "browser",
    target: ["firefox115"],
    outfile: path.join(buildDir, "bootstrap.js"),
    define: {
      __ZRT_STYLES_CSS__: JSON.stringify(stylesCss),
    },
    banner: {
      js: `/* Reading Tabs v${pkg.version} - Built for Zotero 7 & 8 */`,
    },
    footer: {
      js: bootstrapFooter,
    },
    logLevel: "info",
  });

  // 4. Package build/ -> dist/zotero-reading-tabs.xpi
  const files = collectFilesForZip(buildDir);
  const zipped = zipSync(files, { level: 6 });
  const xpiPath = path.join(distDir, "zotero-reading-tabs.xpi");
  fs.writeFileSync(xpiPath, zipped);

  const fileList = Object.keys(files).sort();
  console.log(`\nBuilt ${path.relative(rootDir, xpiPath)} (${(zipped.byteLength / 1024).toFixed(1)} KB)`);
  console.log("Archive entries:");
  for (const name of fileList) {
    console.log(`  - ${name}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
