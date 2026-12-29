// Theme tokens from three inputs (base, accent, contrast), built in OKLCH.
// Tokens are namespaced --ff-* so they never collide with the legacy variables in styles.css.

/** `colour`: how strong the ground's own colour may be; quiet unless said. */
export type ThemeInput = { base: string; accent: string; contrast: number; colour?: number };
export type Theme = Record<`--ff-${string}`, string>;
type Oklch = { l: number; c: number; h: number };

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

function hexToLinear(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) throw new Error(`Expected a #rrggbb colour, got "${hex}"`);
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
}

function oklabFromLinear([r, g, b]: [number, number, number]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return { L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s };
}

function hexToOklch(hex: string): Oklch {
  const { L, a, b } = oklabFromLinear(hexToLinear(hex));
  return { l: L, c: Math.hypot(a, b), h: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 };
}

function oklchToLinear({ l, c, h }: Oklch): [number, number, number] {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_, -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_, -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_];
}

const inGamut = (rgb: number[]) => rgb.every((v) => v >= -1e-6 && v <= 1 + 1e-6);

// Gamut clip: keep lightness and hue, reduce chroma until the colour fits sRGB.
function toHex(color: Oklch): string {
  let { c } = color;
  let rgb = oklchToLinear(color);
  for (let i = 0; i < 24 && !inGamut(rgb); i++) {
    c *= 0.9;
    rgb = oklchToLinear({ ...color, c });
  }
  return '#' + rgb.map((v) => {
    const x = clamp01(v);
    const s = x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
    return Math.round(s * 255).toString(16).padStart(2, '0');
  }).join('');
}

function luminance(hex: string): number {
  const [r, g, b] = hexToLinear(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2.x contrast ratio between two #rrggbb colours. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// Move lightness away from `against` (dir +1 lighter, -1 darker) until the ratio floor is met.
function fit(color: Oklch, against: string, floor: number, dir: 1 | -1): string {
  let l = color.l;
  let hex = toHex({ ...color, l });
  for (let i = 0; i < 200 && contrastRatio(hex, against) < floor; i++) {
    l = clamp01(l + dir * 0.005);
    hex = toHex({ ...color, l });
  }
  return hex;
}

export function makeTheme({ base, accent, contrast = 0.5, colour = 0.045 }: ThemeInput): Theme {
  const k = clamp01(contrast);
  const b = hexToOklch(base);
  const dark = b.l < 0.6;
  const dir: 1 | -1 = dark ? 1 : -1;
  const neutral = (l: number, chroma = Math.min(b.c, 0.045)): Oklch => ({ l: clamp01(l), c: chroma, h: b.h });
  const ground = (l: number) => neutral(l, Math.min(b.c, colour));
  const step = 0.025 + 0.03 * k;

  // Never pure black or white: keep the background inside a soft band.
  const bgL = Math.min(0.97, Math.max(0.1, b.l));
  const bg = toHex(ground(bgL));
  const panel = toHex(ground(bgL + dir * step));
  const raised = toHex(ground(bgL + dir * step * 2));
  const hover = toHex(ground(bgL + dir * step * 3));
  const line = toHex(neutral(bgL + dir * step * 1.6));
  const line2 = fit(neutral(bgL + dir * step * 3), panel, 1.6, dir);

  const text = fit(neutral(dark ? 0.9 + 0.06 * k : 0.2 - 0.06 * k), panel, 7 + 2 * k, dir);
  // On a strong ground the raised plate asks for more than the panel does.
  const quiet = neutral(dark ? 0.72 + 0.1 * k : 0.4 - 0.1 * k), onPanel = fit(quiet, panel, 4.5 + 1.5 * k, dir);
  const muted = contrastRatio(onPanel, raised) < 4.5 ? fit(quiet, raised, 4.5, dir) : onPanel;
  // Faint text is 11px: AA small text, on the lightest surface that carries it.
  const faint = fit(neutral(dark ? 0.55 + 0.1 * k : 0.55 - 0.1 * k), raised, 4.5 + 0.3 * k, dir);
  // Borders of fields and buttons: 3:1 against the panel, so a control's edge can be seen (line and line2 are dividers).
  const edge = fit(neutral(bgL + dir * step * 3), panel, 3, dir);

  const a = hexToOklch(accent);
  const accentHex = toHex(a);
  const lightInk = fit({ l: 0.97, c: 0.01, h: a.h }, accentHex, 7, 1);
  const darkInk = fit({ l: 0.15, c: 0.02, h: a.h }, accentHex, 7, -1);
  const accentInk = contrastRatio(darkInk, accentHex) >= contrastRatio(lightInk, accentHex) ? darkInk : lightInk;

  // On a light or strong ground these are words as well as lamps, and stand on every plate.
  const state = (hue: number, chroma: number) => fit({ l: dark ? 0.72 : 0.5, c: chroma, h: hue }, panel, dark && colour <= 0.045 ? 3 + 1.5 * k : 5.6, dir);

  return {
    '--ff-bg': bg,
    '--ff-panel': panel,
    '--ff-raised': raised,
    '--ff-hover': hover,
    '--ff-line': line,
    '--ff-line2': line2,
    '--ff-edge': edge,
    '--ff-text': text,
    '--ff-muted': muted,
    '--ff-faint': faint,
    '--ff-accent': accentHex,
    '--ff-accent-ink': accentInk,
    '--ff-live': state(12, 0.22),
    '--ff-next': state(150, 0.17),
    '--ff-warn': state(95, 0.15),
    '--ff-sound': state(100, 0.14),
    '--ff-midi': state(230, 0.15),
    '--ff-r': '6px',
    '--ff-font': '"Hanken Grotesk", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  };
}

export function applyTheme(t: Theme): void {
  const style = document.documentElement.style;
  for (const [name, value] of Object.entries(t)) style.setProperty(name, value);
}
