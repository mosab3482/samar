// Draws the pictures at the top and the foot of the mails, from the site's own roofs and lettering.
// Mail programs show neither SVG nor web fonts, so they have to be pictures.
// Usage: npm run mail-art      (needs Chrome or Edge; set BROWSER if it is not found)
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));
const out = join(root, "public", "mail");
const browser = [
  process.env.BROWSER,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].find((path) => path && existsSync(path));
if (!browser) throw new Error("No Chrome or Edge found. Set BROWSER to its path.");

const WIDTH = 600;
/** The wall is cut between two rows of windows. The mail goes on in the same colour. */
const CUT = 353;
const TIMES = {
  dusk: { wall: "#12233a", off: "#0b1728", lit: "#f7bd5e", sky: "linear-gradient(#16335a 0%, #2c5480 34%, #6f8ca3 52%, #dcb48f 64%, #f3a953 74%)" },
  night: { wall: "#1a3454", off: "#12273f", lit: "#f0a93b", sky: "linear-gradient(#0b1524 0%, #0e1c30 60%, #14294a 100%)" },
};
const TITLES = {
  signup: { time: "dusk", ar: "السهرة بانتظارك", en: "The evening is waiting" },
  reset: { time: "night", ar: "مكانك محفوظ", en: "We kept your place" },
};

const vite = await createServer({ root, server: { middlewareMode: true }, appType: "custom", logLevel: "error" });
const { Rooftops } = await vite.ssrLoadModule("/src/components/brand/Rooftops.tsx");
const { Mark } = await vite.ssrLoadModule("/src/components/brand/Logo.tsx");

const font = (family, file) =>
  `@font-face{font-family:"${family}";font-weight:200 700;src:url(data:font/woff2;base64,${readFileSync(join(root, "node_modules", file)).toString("base64")})}`;
const FONTS = [
  font("RakkasAr", "@fontsource/rakkas/files/rakkas-arabic-400-normal.woff2"),
  font("RakkasLa", "@fontsource/rakkas/files/rakkas-latin-400-normal.woff2"),
  font("ReadexAr", "@fontsource-variable/readex-pro/files/readex-pro-arabic-wght-normal.woff2"),
  font("ReadexLa", "@fontsource-variable/readex-pro/files/readex-pro-latin-wght-normal.woff2"),
].join("");

const page = (lang, body) => `<!doctype html><html lang="${lang}"><meta charset="utf-8"><style>
${FONTS}
*{margin:0;box-sizing:border-box}
body{position:relative;overflow:hidden;color:#f5f9fd;font-family:ReadexAr,ReadexLa}
.roofs{position:absolute;width:900px;height:420px}
.name{position:absolute;inset-inline:0;top:22px;display:flex;justify-content:center;align-items:center;gap:9px;font-size:24px;font-weight:600;line-height:1}
.name svg{width:34px}
h1{position:absolute;inset-inline:0;top:74px;text-align:center;font:400 72px/1.2 RakkasAr,RakkasLa}
html[lang=en] h1{font-size:60px;top:70px}
</style><body><div dir="${lang === "ar" ? "rtl" : "ltr"}">${body}</div></body></html>`;

const work = mkdtempSync(join(tmpdir(), "samar-mail-art-"));
async function draw(name, height, html) {
  const source = join(work, `${name}.html`);
  const picture = join(out, `${name}.jpg`);
  writeFileSync(source, html);
  rmSync(picture, { force: true });
  await promisify(execFile)(browser, [
    "--headless=new", "--hide-scrollbars", "--force-device-scale-factor=2", "--virtual-time-budget=2000",
    `--user-data-dir=${join(work, name)}`, `--window-size=${WIDTH},${height}`, `--screenshot=${picture}`, pathToFileURL(source).href,
  ], { timeout: 60_000 });
  console.log(`${name}.jpg  ${Math.round(statSync(picture).size / 1024)} KB`);
}

const pictures = [];
try {
  mkdirSync(out, { recursive: true });
  const height = 404;
  for (const [purpose, { time, ...titles }] of Object.entries(TITLES)) {
    const roofs = renderToStaticMarkup(createElement(Rooftops, { time, placeKept: purpose === "reset", className: "roofs" }));
    for (const [lang, title] of Object.entries(titles)) {
      const mark = renderToStaticMarkup(createElement(Mark, { onNight: true }));
      pictures.push(draw(`${purpose}-${lang}`, height, page(lang, `
        <style>body{height:${height}px;background:${TIMES[time].sky}}.roofs{left:-150px;top:${height - CUT}px}</style>
        ${roofs}<p class="name">${mark}<span>${lang === "ar" ? "سمر" : "Samar"}</span></p><h1>${title}</h1>`)));
    }
    // The last row of windows before the street. Somebody is still awake.
    const { wall, off, lit } = TIMES[time];
    pictures.push(draw(`${purpose}-foot`, 62, page("en", `<style>body{height:62px;background:${wall}}</style>
      <svg width="600" height="62">${Array.from({ length: 11 }, (_, i) =>
        `<path fill="${i === 3 || i === 8 ? lit : off}" d="M${25 + i * 53} 40V20a9 9 0 0 1 18 0V40Z"/>`).join("")}</svg>`)));
  }
  await Promise.all(pictures);
} finally {
  await vite.close();
  rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
