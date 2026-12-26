import { chromium } from 'playwright';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  
  // Set viewport for a nice screenshot
  await page.setViewportSize({ width: 1280, height: 800 });
  
  // Go to the dev server
  await page.goto('http://localhost:5173', { waitUntil: 'networkidle' });
  
  // Take a full page screenshot
  await page.screenshot({ path: 'assets/snapshot-main.png', fullPage: true });

  // Let's also try to take a snapshot of a specific tool if possible
  // Clicking on "JSON Formatter" or similar
  try {
    await page.click('text=JSON Format');
    await page.waitForTimeout(1000);
    await page.screenshot({ path: 'assets/snapshot-json.png' });
  } catch (e) {
    console.log("Could not find/click JSON Format tool", e.message);
  }

  await browser.close();
})();
