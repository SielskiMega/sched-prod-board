// Local check of the built board with Playwright (system Chrome). Usage: node tools/check.mjs <url>
import { chromium } from 'playwright';
const url = process.argv[2] ?? 'http://localhost:3000';
const browser = await chromium.launch({ channel: 'chrome' });
const log = [];
for (const [locale, tz] of [['de-DE', 'Europe/Berlin'], ['en-NZ', 'Pacific/Auckland'], ['en-US', 'America/New_York']]) {
  const ctx = await browser.newContext({ locale, timezoneId: tz });
  const page = await ctx.newPage();
  page.on('console', (m) => log.push(`[${locale}] console: ${m.text()}`));
  page.on('pageerror', (e) => log.push(`[${locale}] pageerror: ${e.message}`));
  await page.goto(url);
  const sawLoader = await page.locator('[data-testid="loader"]').isVisible();
  await page.locator('[data-testid="incident-row"]').first().waitFor();
  const loaderGone = !(await page.locator('[data-testid="loader"]').isVisible());
  const rows = await page.locator('[data-testid="incident-row"]').count();
  const first = await page.locator('[data-testid="incident-row"] time').first().textContent();
  const attr = await page.locator('[data-testid="incident-row"] time').first().getAttribute('datetime');
  const last = await page.locator('[data-testid="incident-row"] time').last().textContent();
  console.log(locale, tz, { sawLoader, loaderGone, rows, first, attr, last });
  if (locale === 'de-DE') {
    const sha = await page.locator('[data-testid="build-sha"]').textContent();
    const meta = await page.locator('meta[name=build]').getAttribute('content');
    console.log('sha footer==meta', sha === meta, sha);
    const id = await page.locator('[data-testid="incident-row"]').nth(1).getAttribute('data-id');
    await page.locator(`[data-id="${id}"] [data-testid="ack"]`).click();
    const ct = await page.locator('[data-testid="confirm"]').textContent();
    console.log('confirm names id', ct.includes(id), JSON.stringify(ct));
    await page.locator('[data-testid="confirm-cancel"]').click();
    console.log('cancel acked nothing', (await page.locator('[data-testid="acked"]').count()) === 0);
    await page.locator(`[data-id="${id}"] [data-testid="ack"]`).click();
    await page.locator('[data-testid="confirm-ack"]').click();
    await page.locator(`[data-id="${id}"] [data-testid="acked"]`).waitFor();
    await page.waitForTimeout(5000); // survives two+ refreshes
    console.log('acked', id, await page.locator(`[data-id="${id}"] [data-testid="acked"]`).count());
  }
  await ctx.close();
}
console.log(log.join('\n'));
await browser.close();
