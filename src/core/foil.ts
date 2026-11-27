export const FOLDED_FOIL_FORM = 4;

export const FOIL_MOTIONS = ['Rolling', 'Gather and release', 'Accordion'];
export const FOIL_SWATCHES = ['Base', 'Main reflection', 'Secondary reflection', 'Highlight', 'Background A', 'Background B'];

export const FOIL_PALETTES = [
  { name: 'Electric Prism', colors: ['#263dff', '#179dff', '#ff39c4', '#fff4c4', '#2427ed', '#ad35ff'] },
  { name: 'UV Citrus', colors: ['#241452', '#adff13', '#8225ff', '#fbffd2', '#170838', '#5723b9'] },
  { name: 'Ice', colors: ['#103a65', '#39ddff', '#9b9bff', '#e8ffff', '#132854', '#356dac'] },
  { name: 'Opal', colors: ['#625780', '#b2f5e4', '#efb0ff', '#fff4f1', '#373264', '#8479ac'] },
  { name: 'Silver', colors: ['#424d63', '#9faac0', '#717e9a', '#f2f6ff', '#121c2d', '#344563'] },
  { name: 'Copper', colors: ['#733332', '#fdb16e', '#fc6381', '#ffe3bc', '#2f1024', '#873c50'] },
  { name: 'Neon Sunset', colors: ['#451766', '#ff5968', '#d948ff', '#ffdc91', '#250e65', '#f04d83'] },
  { name: 'Pastel', colors: ['#8785b6', '#9df5de', '#ffb6ce', '#ffffe3', '#5564ab', '#d49cca'] },
];

export const FOIL_MATERIALS = [
  { name: 'Prismatic', params: { roughness: .17, metallic: .72, clearcoat: .94, iridescence: .88, filmScale: 1.12 } },
  { name: 'Polished metal', params: { roughness: .2, metallic: .95, clearcoat: .72, iridescence: .12, filmScale: .9 } },
  { name: 'Satin', params: { roughness: .39, metallic: .36, clearcoat: .45, iridescence: .34, filmScale: 1.04 } },
];
