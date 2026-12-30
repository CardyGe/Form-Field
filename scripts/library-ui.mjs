/**
 * Create's instruments and layer presets live in the library panel: shows the panel from its
 * strip if it is collapsed, then chooses the chip ('Instruments', 'Presets' or 'Show'). Returns the panel.
 */
export async function createChip(page, chip = 'Instruments') {
  const lib = page.locator('aside.lib');
  if (await lib.getAttribute('data-shown') !== 'true') await lib.getByRole('button', { name: 'Library', exact: true }).click();
  await lib.getByRole('button', { name: chip, exact: true }).click();
  return lib;
}

/** Drops down the presets of the instrument that has this look ('preset:<id>'), in the list on screen. A look of the show needs nothing. */
export async function unfold(where, value) {
  if (!value.startsWith('preset:')) return;
  const page = where.page?.() ?? where;
  await page.locator('aside.lib .lib-entry').first().waitFor();
  const there = await page.evaluate(value => {
    const there = () => !!document.querySelector(`aside.lib .lib-item[data-look="${value}"]`);
    for (const button of document.querySelectorAll('aside.lib .lib-entry > .lib-more[aria-expanded="false"]')) { if (there()) break; button.click(); }
    return there();
  }, value);
  if (!there) throw new Error(`No instrument in the library has ${value}`);
}
