/**
 * Import this first in a check that works Create's settings in the panel at the side: the app then opens with View > Side
 * panel on. The rack at the foot, which is how it opens otherwise, has checks of its own (verify-rack, verify-rail).
 */
import { _electron } from 'playwright';
const launch = _electron.launch.bind(_electron);
_electron.launch = async options => {
  const app = await launch(options), first = app.firstWindow.bind(app);
  let done = false;
  app.firstWindow = async wait => {
    const page = await first(wait);
    if (done) return page;
    done = true;
    await page.waitForLoadState();
    await page.evaluate(() => { const key = 'formfield-workspace-v1'; localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key) ?? '{}'), sidePanel: true })); });
    await page.reload();
    return page;
  };
  return app;
};
