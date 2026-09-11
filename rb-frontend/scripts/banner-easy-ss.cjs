const { chromium } = require('playwright');
const path = require('path');

(async () => {
  const outFull = path.join('d:/reservebites/rb-frontend/src/assets/banner-easy-full-ss.png');
  const outCrop = path.join('d:/reservebites/rb-frontend/src/assets/banner-easy-crop-ss.png');
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

  await page.goto('http://localhost:8081/banner-preview.html', {
    waitUntil: 'networkidle',
    timeout: 30000,
  });
  await page.waitForTimeout(1200);

  await page.screenshot({ path: outFull, fullPage: true });
  const banner = page.locator('#banner');
  await banner.screenshot({ path: outCrop });

  console.log('FULL', outFull);
  console.log('CROP', outCrop);
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
