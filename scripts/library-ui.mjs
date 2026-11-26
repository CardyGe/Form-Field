/**
 * Create's instruments and layer presets live in the library panel as its two first chips: shows the panel from its
 * strip if it is collapsed, then chooses the chip ('Instruments' or 'Layer presets'). Returns the panel.
 */
export async function createChip(page, chip = 'Instruments') {
  const lib = page.locator('aside.lib');
  if (await lib.getAttribute('data-shown') !== 'true') await lib.getByRole('button', { name: 'Library', exact: true }).click();
  await lib.getByRole('button', { name: chip, exact: true }).click();
  return lib;
}
