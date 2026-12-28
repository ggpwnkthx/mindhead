import { expect } from "bun:test";
import { createDemo } from "../../src/demo/index.ts";
import { serve } from "../../src/server/server.ts";
import { browserTest, startBrowser } from "./browser.ts";

for (const width of [1000, 390]) {
  browserTest(`project settings scroll to the last row in a ${width}px-wide window`, async () => {
    const browser = await startBrowser();
    try {
      const server = await serve({ port: 0, demo: createDemo() });
      try {
        const page = await browser.open(`${server.info.url}/#/p/p_shop/settings`);
        try {
          await page.send("Emulation.setDeviceMetricsOverride", { width, height: 400, deviceScaleFactor: 1, mobile: false });
          await page.until(`innerWidth === ${width} && !!document.getElementById("set-remove")`);

          const lastRow = 'document.getElementById("set-remove").closest(".set-row")';
          const scrollRange = await page.run<number>(`(() => {
            const scroller = ${lastRow}.closest(".page");
            return scroller.scrollHeight - scroller.clientHeight;
          })()`);
          expect(scrollRange).toBeGreaterThan(0);

          expect(await page.run(`(() => {
            const row = ${lastRow};
            const scroller = row.closest(".page");
            scroller.scrollTop = scroller.scrollHeight;
            const { top, bottom } = row.getBoundingClientRect();
            const viewport = scroller.getBoundingClientRect();
            return scroller.scrollTop > 0
              && top >= Math.max(0, viewport.top)
              && bottom <= Math.min(innerHeight, viewport.bottom);
          })()`)).toBe(true);
        } finally { await page.close(); }
      } finally { server.stop(); }
    } finally { browser.stop(); }
  }, 30_000);
}
