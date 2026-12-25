/**
 * Opens one row of the Effects rack, adding the effect from the library first if the layer does not have it yet. An effect
 * is added at 0%; `on` then switches it on at its usual amount. Without a name, whatever is open closes.
 */
export async function openFinish(page, name, { on = false } = {}) {
  const open = page.locator('.finish-row-open[aria-expanded="true"]');
  if (!name) { if (await open.count()) await open.click(); return; }
  const row = page.getByRole('button', { name: `${name} settings`, exact: true });
  if (await row.count()) { if (await row.getAttribute('aria-expanded') !== 'true') await row.click(); }
  else {
    await page.getByRole('button', { name: 'Add effect', exact: true }).click();
    await page.getByRole('button', { name: `Add ${name}`, exact: true }).locator('visible=true').and(page.locator('.fx-add')).click(); // an instrument may have the same name
    await page.locator('.finish-row-open[aria-expanded="true"]', { hasText: name }).waitFor();
  }
  const power = page.getByRole('switch', { name: `${name} on`, exact: true });
  if (on && await power.getAttribute('aria-checked') !== 'true') await power.click();
}

/** Create's Effects tab (the library's Effects chip has the same name). */
export const effectsTab = page => page.locator('.inspector-tabs').getByRole('button', { name: 'Effects', exact: true });
