// Gera o app desktop portátil (Windows x64) em dist/desktop/JogaloReborn-win-x64.zip.
// Monta a pasta manualmente a partir do runtime do Electron — sem code signing.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const ELECTRON = path.join(ROOT, "node_modules", "electron", "dist");
const OUT_DIR = path.join(ROOT, "dist", "desktop");
const APP_DIR = path.join(OUT_DIR, "JogaloReborn-win-x64");
const ZIP = path.join(OUT_DIR, "JogaloReborn-win-x64.zip");
const SEVEN_ZIP = path.join(ROOT, "node_modules", "7zip-bin", "win", "x64", "7za.exe");

if (!fs.existsSync(path.join(ELECTRON, "electron.exe"))) {
  console.error("Electron não encontrado em node_modules/electron/dist (rode npm install).");
  process.exit(1);
}

console.log("> montando dist/web (starter pack)");
execFileSync(process.execPath, [path.join(ROOT, "tools", "pack-site.mjs")], { cwd: ROOT, stdio: "inherit" });

console.log("> copiando runtime do Electron");
fs.rmSync(APP_DIR, { recursive: true, force: true });
fs.rmSync(ZIP, { force: true });
fs.mkdirSync(APP_DIR, { recursive: true });
fs.cpSync(ELECTRON, APP_DIR, { recursive: true });

const exe = path.join(APP_DIR, "electron.exe");
fs.renameSync(exe, path.join(APP_DIR, "Jogalo Reborn.exe"));

const appRoot = path.join(APP_DIR, "resources", "app");
fs.mkdirSync(path.join(appRoot, "desktop"), { recursive: true });
fs.copyFileSync(path.join(ROOT, "desktop", "main.cjs"), path.join(appRoot, "desktop", "main.cjs"));
fs.writeFileSync(
  path.join(appRoot, "package.json"),
  JSON.stringify(
    {
      name: "jogalo-reborn",
      productName: "Jogalo Reborn",
      version: "1.0.0",
      description: "Jogalo Reborn — preservação do portal Jogalo",
      main: "desktop/main.cjs",
    },
    null,
    2,
  ),
);

console.log("> copiando site para resources/web");
fs.cpSync(path.join(ROOT, "dist", "web"), path.join(APP_DIR, "resources", "web"), { recursive: true });
fs.copyFileSync(path.join(ROOT, "assets", "icon.png"), path.join(APP_DIR, "resources", "web", "assets", "icon.png"));

console.log("> compactando");
if (fs.existsSync(SEVEN_ZIP)) {
  execFileSync(SEVEN_ZIP, ["a", "-tzip", "-mx=5", ZIP, APP_DIR], { cwd: OUT_DIR, stdio: "inherit" });
} else {
  execFileSync(
    "powershell",
    ["-NoProfile", "-Command", `Compress-Archive -Path '${APP_DIR}' -DestinationPath '${ZIP}' -CompressionLevel Optimal`],
    { stdio: "inherit" },
  );
}

const mb = (fs.statSync(ZIP).size / 1048576).toFixed(0);
console.log(`pronto: ${ZIP} (${mb} MB)`);
