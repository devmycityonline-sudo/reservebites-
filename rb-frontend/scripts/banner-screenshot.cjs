const { chromium } = require('playwright');
const path = require('path');

(async () => {
  const out = path.join('d:/reservebites/rb-frontend/src/assets/banner-live-full.png');
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto('http://localhost:8081/restaurants', { waitUntil: 'domcontentloaded', timeout: 25000 });
  await page.waitForTimeout(4000);
  // Click first restaurant card/link if any
  const link = page.locator('a[href*="/restaurant/"]').first();
  if (await link.count()) {
    const href = await link.getAttribute('href');
    console.log('opening', href);
    await link.click();
    await page.waitForTimeout(4000);
  } else {
    console.log('no restaurant links, body:', (await page.locator('body').innerText()).slice(0, 200));
  }
  await page.screenshot({ path: out, fullPage: false });
  console.log('saved', out);
  const bannerImg = page.locator('img[src*="restaurant-detail-banner"]').first();
  if (await bannerImg.count()) {
    const crop = path.join('d:/reservebites/rb-frontend/src/assets/banner-live-crop.png');
    await bannerImg.locator('xpath=ancestor::section[1]').screenshot({ path: crop });
    console.log('crop', crop);
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
