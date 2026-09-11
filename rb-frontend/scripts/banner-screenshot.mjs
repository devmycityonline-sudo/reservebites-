const { chromium } = require('playwright');
const path = require('path');

(async () => {
  const outFull = path.join('d:/reservebites/rb-frontend/src/assets/banner-live-full.png');
  const outBanner = path.join('d:/reservebites/rb-frontend/src/assets/banner-live-crop.png');
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });

  const urls = [
    'http://localhost:8081/restaurant/spice-garden',
    'http://localhost:8081/restaurant/burger-boulevard',
    'http://localhost:8081/restaurants',
    'http://localhost:8081/',
  ];

  let used = null;
  for (const url of urls) {
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 25000 });
      await page.waitForTimeout(3000);
      const bodyText = await page.locator('body').innerText();
      console.log(url, 'text sample:', bodyText.slice(0, 120).replace(/\n/g, ' '));
      if (/ReserveBites|Good Food|Offers for you|restaurant/i.test(bodyText)) {
        used = url;
        break;
      }
    } catch (e) {
      console.log('fail', url, e.message);
    }
  }

  if (!used) throw new Error('Could not open ReserveBites page on :8081');

  await page.screenshot({ path: outFull, fullPage: false });

  // Crop to banner area if present
  const banner = page.locator('section').filter({ has: page.locator('img') }).first();
  if (await banner.count()) {
    await banner.screenshot({ path: outBanner });
    console.log('banner crop saved', outBanner);
  }

  console.log('full saved', outFull, 'from', used);
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
