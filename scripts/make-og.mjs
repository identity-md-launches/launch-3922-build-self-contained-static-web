// Draws public/og.png (1200 by 630) and public/icon-180.png from the built site's own stage.
// Run `npm run build` first, then: PLAYWRIGHT=/path/to/playwright/index.mjs node scripts/make-og.mjs
// Playwright is not a dependency of this project. CHROMIUM_ARGS passes extra launch flags.
import { readFile } from "node:fs/promises";
import { extname } from "node:path";

const { chromium } = await import(process.env.PLAYWRIGHT ?? "playwright");
const args = process.env.CHROMIUM_ARGS?.split(" ") ?? [];
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png" };

async function shoot(options, draw) {
  const browser = await chromium.launch({ args });
  const page = await (await browser.newContext(options)).newPage();
  const result = await draw(page);
  await browser.close();
  return result;
}

const stage = await shoot({ viewport: { width: 720, height: 1000 }, deviceScaleFactor: 1.2 }, async (page) => {
  await page.route("https://card.local/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace(/\/$/, "/index.html");
    route.fulfill({ body: await readFile(`dist${path}`), contentType: types[extname(path)] });
  });
  await page.goto("https://card.local/");
  await page.addStyleTag({ content: "#play .field{width:540px!important;height:522px!important;aspect-ratio:auto!important}" });
  // Beat 46: the third phrase is complete, its ring and last cell lit.
  await page.locator("#play .seek input").fill("46");
  await page.waitForTimeout(400);
  return page.locator("#play .field").screenshot();
});

const icon = await readFile("public/favicon.svg", "utf8");
const card = `<!doctype html><style>
*{box-sizing:border-box;margin:0}body{width:1200px;height:630px;background:#eceadf;color:#141414;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;padding:44px;display:grid;grid-template-columns:1fr 544px;gap:44px}
.words{display:flex;flex-direction:column}.brand{display:flex;gap:14px;align-items:center;font-weight:700;font-size:28px}.brand svg{width:52px;height:52px}
h1{font:700 82px/1.02 Georgia,serif;letter-spacing:-.02em;margin:auto 0 24px}p{font-size:30px;line-height:1.35;color:#3a3935;margin-bottom:auto}
.site{font-size:24px;font-weight:700;border-left:8px solid #c84b24;padding-left:16px;margin:0}
.stage{height:526px;border:2px solid #141414;box-shadow:9px 9px 0 #141414;background:#0f1218;overflow:hidden}.stage img{display:block;width:540px;height:522px}
</style><div class="words"><div class="brand">${icon}Lyric Cells Studio</div><h1>Every word grows a cell</h1><p>Play Melos’s 64-beat round, or grow one from your own song.</p><div class="site">Plane Sound on Ethereum</div></div>
<div class="stage"><img src="data:image/png;base64,${stage.toString("base64")}"></div>`;
await shoot({ viewport: { width: 1200, height: 630 } }, async (page) => {
  await page.setContent(card);
  await page.screenshot({ path: "public/og.png" });
});
await shoot({ viewport: { width: 180, height: 180 } }, async (page) => {
  await page.setContent(`<style>body{margin:0;background:#eceadf}svg{display:block;width:140px;height:140px;margin:20px}</style>${icon}`);
  await page.screenshot({ path: "public/icon-180.png" });
});
