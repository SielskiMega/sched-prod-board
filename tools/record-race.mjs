// Records the ack race on the deployed board: aim at a row's Ack, an incident lands, the click goes where the pointer was.
// Usage: node tools/record-race.mjs <url> <out-dir>   (writes <out-dir>/race.json)
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
const url = process.argv[2];
const outDir = process.argv[3];
const browser = await chromium.launch({ channel: 'chrome' });
const ctx = await browser.newContext({
  viewport: { width: 1280, height: 720 },
  recordVideo: { dir: outDir, size: { width: 1280, height: 720 } },
  locale: 'en-GB',
  timezoneId: 'Europe/Berlin',
});
await ctx.addInitScript(() => {
  // Playwright's video has no pointer: draw one that follows the real mouse events.
  addEventListener('DOMContentLoaded', () => {
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;width:18px;height:18px;border-radius:50%;background:rgba(229,50,45,.75);border:2px solid #fff;pointer-events:none;z-index:100000;left:-50px;top:-50px;transform:translate(-9px,-9px)';
    document.body.append(d);
    addEventListener('mousemove', (e) => { d.style.left = e.clientX + 'px'; d.style.top = e.clientY + 'px'; }, true);
  });
});
const page = await ctx.newPage();
const t0 = Date.now();
const mmss = () => { const s = Math.round((Date.now() - t0) / 1000); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
const out = { events: [] };
const note = (m) => { const e = `${mmss()} ${m}`; out.events.push(e); console.log(e); };
page.on('console', (m) => {
  const t = m.text();
  if (t.startsWith('ack ')) { const [, id, ackedAt, receipt] = t.split(' '); out.ack = { id, ackedAt, receipt, at: mmss() }; note(`ack reply for ${id}`); }
});
const caption = (text) => page.evaluate((t) => {
  let c = document.getElementById('rec-caption');
  if (!c) { c = document.createElement('div'); c.id = 'rec-caption'; c.style.cssText = 'position:fixed;left:0;right:0;bottom:0;padding:10px 24px;background:rgba(20,20,20,.88);color:#fff;font:16px system-ui;z-index:99999'; document.body.append(c); }
  c.textContent = t;
}, text);
const ids = () => page.locator('[data-testid="incident-row"]').evaluateAll((r) => r.map((x) => x.dataset.id));

await page.goto(url);
await page.locator('[data-testid="incident-row"]').first().waitFor();
note('board open');
await page.waitForTimeout(1500);

// aim at the Ack of the 3rd row
const before = await ids();
const meant = before[2];
const box = await page.locator(`[data-id="${meant}"] [data-testid="ack"]`).boundingBox();
const x = box.x + box.width / 2, y = box.y + box.height / 2;
await caption(`I mean to ack ${meant} (row 3). Pointer aimed at its Ack button.`);
await page.mouse.move(x - 200, y - 60, { steps: 10 });
await page.mouse.move(x, y, { steps: 20 });
note(`aimed at Ack of ${meant}, top=${before[0]}`);

// wait for a new incident to land at the top, then click where I aimed after a human reaction time
let landed = null;
for (let k = 0; k < 400; k++) {
  const now = await ids();
  if (now[0] !== before[0]) { landed = now; break; }
  await page.waitForTimeout(100);
}
if (!landed) { note('no incident landed in 40 s'); await ctx.close(); await browser.close(); process.exit(2); }
note(`incident ${landed[0]} landed at the top; rows shifted down`);
await page.waitForTimeout(300); // reaction time
const under = await page.evaluate(([px, py]) => document.elementFromPoint(px, py)?.closest('[data-testid="incident-row"]')?.dataset.id, [x, y]);
await page.mouse.click(x, y);
note(`clicked at the aimed spot; the row under the pointer was ${under}`);
await page.waitForTimeout(1200);
const ackedIds = await page.locator('[data-testid="acked"]').evaluateAll((a) => a.map((m) => m.closest('[data-testid="incident-row"]').dataset.id));
note(`rows marked acked: ${ackedIds.join(',')}`);
await caption(`Meant ${meant}. Acked ${ackedIds.join(',')} instead: a new incident (${landed[0]}) landed and moved the rows.`);
out.meant = meant; out.landed = landed[0]; out.under = under; out.acked = ackedIds;
await page.waitForTimeout(6000);
await ctx.close();
await browser.close();
writeFileSync(`${outDir}/race.json`, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
