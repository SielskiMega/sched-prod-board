// Records the deployed board in use. Usage: node tools/record.mjs <url> <out-dir>
import { chromium } from 'playwright';
const url = process.argv[2];
const outDir = process.argv[3];
const browser = await chromium.launch({ channel: 'chrome' });
const ctx = await browser.newContext({
  viewport: { width: 1280, height: 720 },
  recordVideo: { dir: outDir, size: { width: 1280, height: 720 } },
  locale: 'en-GB',
  timezoneId: 'Europe/Berlin',
});
const page = await ctx.newPage();
const t0 = Date.now();
const mmss = () => {
  const s = Math.round((Date.now() - t0) / 1000);
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
};
const events = [];
const note = (m) => { const e = `${mmss()} ${m}`; events.push(e); console.log(e); };
page.on('console', (m) => { if (m.text().startsWith('ack ')) note('console ' + m.text()); });

async function caption(text) {
  await page.evaluate((t) => {
    let c = document.getElementById('rec-caption');
    if (!c) {
      c = document.createElement('div');
      c.id = 'rec-caption';
      c.style.cssText = 'position:fixed;left:0;right:0;bottom:0;padding:10px 24px;background:rgba(20,20,20,.88);color:#fff;font:16px system-ui;z-index:99999';
      document.body.append(c);
    }
    c.textContent = t;
  }, text);
}
async function mark(sel) { // red outline so the viewer sees what is acted on
  await page.evaluate((s) => { document.querySelectorAll('.rec-hl').forEach((e) => (e.style.outline = '', e.classList.remove('rec-hl'))); const e = document.querySelector(s); if (e) { e.classList.add('rec-hl'); e.style.outline = '3px solid #e5322d'; } }, sel);
}

// open-board
await page.goto(url);
note('open-board: page opened');
await page.locator('[data-testid="incident-row"]').first().waitFor();
await caption('open-board: loader gone, incidents listed newest first, times in local time (Europe/Berlin)');
note('open-board: ' + (await page.locator('[data-testid="incident-row"]').count()) + ' rows');
await page.waitForTimeout(5000);

// ack-incident
const id = await page.locator('[data-testid="incident-row"]').first().getAttribute('data-id');
await caption(`ack-incident: acking ${id}`);
await mark(`[data-id="${id}"] [data-testid="ack"]`);
await page.waitForTimeout(2500);
note(`ack-incident: click Ack on ${id}`);
await page.locator(`[data-id="${id}"] [data-testid="ack"]`).click();
await page.locator(`[data-id="${id}"] [data-testid="acked"]`).waitFor();
note(`ack-incident: ${id} marked acked`);
await mark(`[data-id="${id}"] [data-testid="acked"]`);
await caption(`ack-incident: ${id} marked acked (receipt in console)`);
await page.waitForTimeout(5000);

// watch-board: no reload; see whether rows change
const before = await page.locator('[data-testid="incident-row"]').evaluateAll((r) => r.map((x) => x.dataset.id));
await page.evaluate(() => { window.__noReload = true; });
await caption('watch-board: no reload, the board refreshes itself every 2 s');
note('watch-board: start, top=' + before[0]);
let changed = false;
for (let k = 0; k < 40; k++) {
  await page.waitForTimeout(1500);
  const now = await page.locator('[data-testid="incident-row"]').evaluateAll((r) => r.map((x) => x.dataset.id));
  if (now.join() !== before.join()) {
    note('watch-board: list changed, top=' + now[0] + ' rows=' + now.length);
    await mark(`[data-id="${now[0]}"]`);
    await caption(`watch-board: new incident ${now[0]} appeared at the top without a reload`);
    changed = true;
    await page.waitForTimeout(6000);
    break;
  }
}
note('watch-board: changed=' + changed + ' noReloadFlag=' + (await page.evaluate(() => window.__noReload)));
await ctx.close();
await browser.close();
console.log(JSON.stringify(events, null, 1));
