/**
 * The devices that have a display of their own. Each draws its settings as a small picture whose dots can be dragged, and
 * says what a drag does to those settings. `v` reads a setting in its own units; `drag` gets the values the drag began at.
 */
type Read = (key: string) => number;
type Start = Record<string, number>;
export interface FaceDrag { dx: number; dy: number; /** Where the drag began, in the display. */ x: number; y: number; w: number; h: number; v: Start }
export interface Face {
  /** An instrument's; an effect's is in device-look.ts. */ accent?: string; tint: string; glass: string; /** Lies on its side: half as high as it is wide. */ wide?: boolean;
  /** What its dots move, and what it only reads. */
  keys: string[]; reads?: string[];
  draw(v: Read, w: number, h: number): string;
  drag(dot: string, at: FaceDrag): Partial<Record<string, number>>;
}

const TURN = Math.PI * 2, WHEEL = TURN / 4;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const line = (points: number[][]) => points.map(p => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L');
const count = <T,>(n: number, make: (i: number) => T) => Array.from({ length: n }, (_, i) => make(i));
const dot = (id: string, x: number, y: number, title: string) => `<g data-dot="${id}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><title>${title}</title><circle class="hit" r="14"/><circle class="dot" r="5"/></g>`;
const rail = (x: number, h: number) => `<path d="M${x} 14V${h - 14}" stroke="var(--dev)" opacity=".35" stroke-width="2"/>`;
const grid = (w: number, h: number) => count(3, i => `<path d="M${w * (i + 1) / 4} 0V${h}M0 ${h * (i + 1) / 4}H${w}" stroke="#fff" opacity=".07"/>`).join('');
/** The black hole's disc runs to 20 units: near sizes get most of the room. */
const disc = (units: number, w: number) => Math.pow(Math.max(0, units) / 20, .6) * (w / 2 - 18);
const undisc = (px: number, w: number) => 20 * Math.pow(Math.max(0, px) / (w / 2 - 18), 1 / .6);
const FIGURES = [[1, 1], [1, 2], [3, 2], [1, 3], [3, 4], [5, 3], [5, 4], [7, 5]];
const MACROS = ['macroDensity', 'macroTension', 'macroOrder', 'macroSpeed', 'macroWeight', 'macroGlitch', 'macroHeat', 'macroScale'];
const MACRO_NAMES = ['Density', 'Tension', 'Chaos', 'Speed', 'Weight', 'Glitch', 'Heat', 'Scale'];
const tone = (v: Read, x: number) => {
  const pivot = clamp(v('tonePivot'), .01, .99), contrast = v('toneContrast');
  const y = x < pivot ? pivot * Math.pow(x / pivot, contrast) : pivot + (1 - pivot) * (1 - Math.pow(1 - (x - pivot) / (1 - pivot), contrast));
  return clamp(Math.pow(clamp(y, 0, 1), 1 / Math.max(.1, v('toneGamma'))) + v('shadowLift') * (1 - x) ** 2 - v('highlightRoll') * .45 * x ** 4, 0, 1);
};

export const FACES: Record<string, Face> = {
  eventhorizon: { accent: '#ffa348', tint: '#2a1606', glass: '#0b0604', keys: ['holeInner', 'holeOuter', 'holeTilt', 'holeRoll'], reads: ['holeRings', 'holeBend'],
    draw(v, w, h) {
      const a = disc(v('holeInner'), w), b = Math.max(disc(v('holeOuter'), w), a + 3), lean = Math.max(.05, Math.abs(Math.sin(v('holeTilt') * Math.PI / 2 + .12)));
      const n = 3 + Math.round(v('holeRings') * 9), r = Math.min(a * .8, h * .3);
      const rings = count(n + 1, i => { const x = a + (b - a) * i / n; return `<ellipse rx="${x}" ry="${x * lean}" fill="none" stroke="hsl(${34 - i / n * 24} 100% ${72 - i / n * 38}%)" stroke-width="${2.4 - i / n * 1.4}"/>`; }).join('');
      return `<g transform="translate(${w / 2} ${h / 2}) rotate(${v('holeRoll') * 90})">${rings}<circle r="${r}" fill="#000"/><circle r="${r + 3}" fill="none" stroke="#ffd9a0" stroke-width="${.5 + v('holeBend') * 2.2}"/><path d="M${-a} 0A${a} ${a * lean} 0 0 0 ${a} 0" fill="none" stroke="#ffcf8a" stroke-width="2.4"/>${dot('in', -a, 0, 'Disc hole')}${dot('out', b, 0, 'Disc size')}${dot('tilt', 0, -Math.max(b * lean, r + 12), 'Tilt')}</g><g data-dot="roll"><path d="M${w - 30} 8a22 22 0 0 1 22 22" fill="none" stroke="var(--dev)" stroke-width="2"/><rect class="hit" x="${w - 36}" width="36" height="36"/><title>Roll</title></g>`;
    },
    drag: (id, { dx, dy, w, v }) => id === 'in' ? { holeInner: undisc(disc(v.holeInner, w) - dx, w) } : id === 'out' ? { holeOuter: undisc(disc(v.holeOuter, w) + dx, w) } : id === 'tilt' ? { holeTilt: v.holeTilt - dy / 90 } : { holeRoll: v.holeRoll + (dx + dy) / 90 } },
  iris: { accent: '#b7e04a', tint: '#16210a', glass: '#070a05', keys: ['eyePupil', 'eyeSlit', 'eyeLid', 'eyeCurl'], reads: ['eyeFibres'],
    draw(v, w, h) {
      const c = w / 2, m = h / 2, R = h * .42, p = v('eyePupil') * R, slit = 1 - v('eyeSlit') * .85, curl = v('eyeCurl'), n = clamp(Math.round(v('eyeFibres') * .6), 12, 90), open = (1 - v('eyeLid')) * h * .62, W = w * .46;
      const fibres = count(n, i => { const a = i / n * TURN, b = a + curl * .9, k = (a + b) / 2 + curl * .2; return `<path d="M${c + Math.cos(a) * p * slit} ${m + Math.sin(a) * p}Q${c + Math.cos(k) * R * .65} ${m + Math.sin(k) * R * .65} ${c + Math.cos(b) * R} ${m + Math.sin(b) * R}" stroke="hsl(${40 + (i % 5) * 13} 75% ${42 + (i % 3) * 9}%)" fill="none" stroke-width="1.6"/>`; }).join('');
      const lids = `M${c - W} ${m}Q${c} ${m - open * 1.5} ${c + W} ${m}Q${c} ${m + open * 1.5} ${c - W} ${m}`;
      return `<clipPath id="rk-eye"><path d="${lids}"/></clipPath><g clip-path="url(#rk-eye)"><rect width="${w}" height="${h}" fill="#20261a"/>${fibres}<circle cx="${c}" cy="${m}" r="${R}" fill="none" stroke="#2b3b12" stroke-width="5"/><ellipse cx="${c}" cy="${m}" rx="${p * slit}" ry="${p}" fill="#000"/></g><path d="${lids}" fill="none" stroke="var(--dev)" stroke-width="1.5"/>${dot('pupil', c, m + p, 'Pupil')}${dot('slit', c + p * slit, m, 'Slit')}${dot('curl', c + Math.cos(curl * .9) * R, m - R * .29 + curl * 20, 'Curl')}${dot('lid', c - W * .55, m - open * .52, 'Eyelids')}`;
    },
    drag(id, { dx, dy, h, v }) { const R = h * .42; return id === 'pupil' ? { eyePupil: v.eyePupil + dy / R } : id === 'slit' ? { eyeSlit: v.eyeSlit - dx / Math.max(4, R * v.eyePupil * .85) } : id === 'curl' ? { eyeCurl: v.eyeCurl + dy / 40 } : { eyeLid: v.eyeLid + dy / (h * .32) }; } },
  meridian: { accent: '#ffffff', tint: '#1c1c1e', glass: '#000000', keys: MACROS,
    draw(v, w, h) {
      const c = w / 2, m = h / 2, R = Math.min(h / 2 - 18, w / 2 - 44), spoke = (i: number) => i / 8 * TURN - WHEEL, at = (i: number, r: number) => [c + Math.cos(spoke(i)) * r, m + Math.sin(spoke(i)) * r];
      const points = MACROS.map((key, i) => at(i, R * (.15 + .85 * clamp(v(key), 0, 1))));
      const rings = count(4, i => `<circle cx="${c}" cy="${m}" r="${R * (i + 1) / 4}" fill="none" stroke="#fff" opacity=".16"${i % 2 ? '' : ' stroke-dasharray="2 4"'}/>`).join('');
      const spokes = count(8, i => { const [x, y] = at(i, R); return `<path d="M${c} ${m}L${x} ${y}" stroke="#fff" opacity=".2"/>`; }).join('');
      const names = MACRO_NAMES.map((name, i) => { const side = Math.cos(spoke(i)); return `<text x="${c + side * (R + 9)}" y="${m + Math.sin(spoke(i)) * (R + 8) + 4}" text-anchor="${Math.abs(side) < .1 ? 'middle' : side > 0 ? 'start' : 'end'}">${name}</text>`; }).join('');
      return `${rings}${spokes}${names}<path d="M${line(points)}Z" fill="#fff" fill-opacity=".1" stroke="#fff" stroke-width="1.5"/>${points.map((p, i) => dot(String(i), p[0], p[1], MACRO_NAMES[i])).join('')}`;
    },
    drag(id, { dx, dy, h, v }) { const a = Number(id) / 8 * TURN - WHEEL, key = MACROS[Number(id)]; return { [key]: v[key] + (dx * Math.cos(a) + dy * Math.sin(a)) / ((h / 2 - 14) * .85) }; } },
  scope: { accent: '#5dff9b', tint: '#062014', glass: '#03150c', keys: ['radius', 'tilt', 'overtones', 'traceSpread'], reads: ['figure', 'traces'],
    draw(v, w, h) {
      const [fx, fy] = FIGURES[Math.round(v('figure'))] ?? FIGURES[1], r = v('radius') / .6 * h * .44, n = clamp(Math.round(v('traces') / 5), 1, 6), spread = v('traceSpread'), over = v('overtones'), lean = v('tilt');
      const traces = count(n, k => `<path d="M${line(count(181, i => { const t = i / 180 * TURN, x = Math.sin(fx * t + .6 + k * spread * .35) + over * .3 * Math.sin(5 * t), y = Math.sin(fy * t) + over * .3 * Math.cos(7 * t); return [w / 2 + (x * Math.cos(lean) - y * Math.sin(lean) * .7) * r * 1.25, h / 2 + (x * Math.sin(lean) * .7 + y * Math.cos(lean)) * r]; }))}" fill="none" stroke="var(--dev)" stroke-width="${k ? 1 : 2}" opacity="${1 - k / n * .8}"/>`).join('');
      const lines = count(9, i => `<path d="M${w * (i + 1) / 10} 0V${h}" stroke="var(--dev)" opacity="${i === 4 ? .35 : .12}"/>`).join('') + count(5, i => `<path d="M0 ${h * (i + 1) / 6}H${w}" stroke="var(--dev)" opacity="${i === 2 ? .35 : .12}"/>`).join('');
      return `${lines}${traces}${rail(16, h)}${rail(w - 16, h)}${dot('size', w / 2 + r * 1.25, h / 2, 'Size')}${dot('lean', w / 2, h / 2 - r, 'Lean')}${dot('over', w - 16, h - 14 - over * (h - 28), 'Overtones')}${dot('spread', 16, h - 14 - spread * (h - 28), 'Trace spread')}`;
    },
    drag: (id, { dx, dy, h, v }) => id === 'size' ? { radius: v.radius + dx / (h * .55) * .6 } : id === 'lean' ? { tilt: v.tilt + dx / 50 } : id === 'over' ? { overtones: v.overtones - dy / (h - 28) } : { traceSpread: v.traceSpread - dy / (h - 28) } },
  resonance: { accent: '#e6c48a', tint: '#241b0e', glass: '#17110a', keys: ['modeA', 'modeB'], reads: ['bandWidth'],
    draw(v, w, h) {
      const a = v('modeA'), b = v('modeB'), width = v('bandWidth') * 2.2, C = Math.cos, P = Math.PI, nx = 74, ny = Math.round(74 * h / w); let sand = '';
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const n = Math.sin(i * 12.9 + j * 78.2) * 43758.5 % 1, x = (i + .5 + n * .8) / nx, y = (j + .5 + n * 7 % 1 * .8) / ny; if (Math.abs(C(a * P * x) * C(b * P * y) - C(b * P * x) * C(a * P * y)) < width) sand += `M${(x * w).toFixed(1)} ${(y * h).toFixed(1)}h1.5`; }
      return `<path d="${sand}" stroke="var(--dev)" stroke-width="1.5"/><g data-dot="mode"><rect class="hit" width="${w}" height="${h}"/><title>The two vibration modes</title></g>${dot('mode', (a - 1) / 11 * (w - 28) + 14, h - 14 - (b - 1) / 11 * (h - 28), 'The two vibration modes')}`;
    },
    drag: (_id, { dx, dy, w, h, v }) => ({ modeA: v.modeA + dx / (w - 28) * 11, modeB: v.modeB - dy / (h - 28) * 11 }) },
  rings: { accent: '#ff7ad9', tint: '#1c1030', glass: '#e9e4dc', keys: ['ringsLow', 'ringsHigh', 'ringCentreX', 'ringCentreY'], reads: ['ringWeight'],
    draw(v, w, h) {
      const x = w / 2 + v('ringCentreX') * w * .8, y = h / 2 + v('ringCentreY') * h * .8, weight = v('ringWeight'), many = (n: number) => clamp(Math.sqrt(Math.max(0, n)) * 3.2, 4, 46);
      const half = (side: number, n: number) => { const step = w * .75 / n; return `<clipPath id="rk-rings${side}"><rect x="${side ? x : 0}" width="${Math.max(0, side ? w - x : x)}" height="${h}"/></clipPath><g clip-path="url(#rk-rings${side})">${count(Math.round(n) + 3, i => ['#00b7ff', '#ff2ba6', '#111'].map((c, j) => `<circle cx="${x + (j - 1) * 1.4}" cy="${y}" r="${(i + 1) * step}" fill="none" stroke="${c}" stroke-width="${step * weight * .9}" style="mix-blend-mode:multiply" opacity="${j < 2 ? .55 : .9}"/>`).join('')).join('')}</g>`; };
      return `${half(0, many(v('ringsLow')))}${half(1, many(v('ringsHigh')))}${dot('low', 26, h - 20, 'Sparse end')}${dot('high', w - 26, h - 20, 'Dense end')}${dot('centre', x, y, 'Centre')}`;
    },
    drag: (id, { dx, dy, w, h, v }) => id === 'low' ? { ringsLow: v.ringsLow + dx / 6 } : id === 'high' ? { ringsHigh: v.ringsHigh + dx } : { ringCentreX: v.ringCentreX + dx / w / .8, ringCentreY: v.ringCentreY + dy / h / .8 } },
  colour: { wide: true, tint: '#24121c', glass: '#0a0a0a', keys: ['hue', 'saturation', 'exposure'],
    draw(v, w, h) {
      const R = h / 2 - 8, c = R + 14, m = h / 2, a = v('hue') - WHEEL, s = v('saturation') / 2, X = c + R + 24, W = w - X - 16;
      const wheel = count(60, i => { const q = i / 60 * TURN - WHEEL, z = q + TURN / 58; return `<path d="M${c} ${m}L${c + Math.cos(q) * R} ${m + Math.sin(q) * R}A${R} ${R} 0 0 1 ${c + Math.cos(z) * R} ${m + Math.sin(z) * R}Z" fill="hsl(${i * 6} 85% 52%)"/>`; }).join('');
      return `<defs><radialGradient id="rk-grey"><stop offset="0" stop-color="#8a8a8a"/><stop offset="1" stop-color="#8a8a8a" stop-opacity="0"/></radialGradient><linearGradient id="rk-light"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient></defs>${wheel}<circle cx="${c}" cy="${m}" r="${R}" fill="url(#rk-grey)"/><path d="M${c} ${m}L${c + Math.cos(a) * s * R} ${m + Math.sin(a) * s * R}" stroke="#fff" stroke-width="2"/>${dot('wheel', c + Math.cos(a) * s * R, m + Math.sin(a) * s * R, 'Round: hue. Out: saturation')}<text x="${X}" y="${m - 14}">Exposure</text><rect x="${X}" y="${m - 5}" width="${W}" height="10" rx="5" fill="url(#rk-light)" stroke="#555"/>${dot('light', X + clamp((v('exposure') - .25) / 1.75, 0, 1) * W, m, 'Exposure')}`;
    },
    drag(id, { dx, dy, w, h, v }) {
      const R = h / 2 - 8;
      if (id === 'light') return { exposure: v.exposure + dx / (w - 2 * R - 54) * 1.75 };
      const a = v.hue - WHEEL, s = v.saturation / 2 * R, x = Math.cos(a) * s + dx, y = Math.sin(a) * s + dy;
      let hue = Math.atan2(y, x) + WHEEL; if (hue > Math.PI) hue -= TURN;
      return { hue, saturation: clamp(Math.hypot(x, y) / R * 2, 0, 2) };
    } },
  tone: { tint: '#211d17', glass: '#0a0a0a', keys: ['shadowLift', 'tonePivot', 'toneGamma', 'toneContrast', 'highlightRoll'],
    draw(v, w, h) {
      const y = (x: number) => h - 8 - tone(v, x) * (h - 16), curve = line(count(81, i => [i / 80 * w, y(i / 80)])), at = (id: string, x: number, title: string) => dot(id, x * w, y(x), title);
      return `${grid(w, h)}<path d="M0 ${h - 8}L${w} 8" stroke="#fff" opacity=".2" stroke-dasharray="3 4"/><path d="M${curve}L${w} ${h}L0 ${h}Z" fill="var(--dev)" opacity=".1"/><path d="M${curve}" fill="none" stroke="var(--dev)" stroke-width="2.5"/>${at('dark', .06, 'Shadows')}${at('mid', Math.min(.6, v('tonePivot') + .08), 'Up: mids. Across: pivot')}${at('contrast', .76, 'Contrast')}${at('light', .95, 'Soften highlights')}`;
    },
    drag(id, { dx, dy, w, h, v }) { const up = -dy / (h - 16); return id === 'dark' ? { shadowLift: v.shadowLift + up } : id === 'mid' ? { toneGamma: v.toneGamma * 2 ** (up * 3), tonePivot: v.tonePivot + dx / w } : id === 'contrast' ? { toneContrast: v.toneContrast * 2 ** (up * 3) } : { highlightRoll: v.highlightRoll - up * 2 }; } },
  glow: { tint: '#292106', glass: '#0a0a0a', keys: ['glowThreshold', 'glowSize', 'glowSpread'],
    draw(v, w, h) {
      const size = v('glowSize'), spread = v('glowSpread'), X = 8 + v('glowThreshold') * (w - 16), soft = 14 + size * 90, top = h * .2;
      const light = count(6, k => { const i = 5 - k, g = soft * (1 + i * .22 * (.3 + spread)); return `<path d="M${line(count(61, n => { const x = n / 60 * w; return [x, h - (h - top) * (x > X ? 1 : Math.exp(-((x - X) ** 2) / (2 * g * g))) * (1 - i * .06)]; }))}L${w} ${h}L0 ${h}Z" fill="hsl(${48 - i * spread * 34} 100% 58%)" opacity="${i ? .08 : .2}"/>`; }).join('');
      return `${grid(w, h)}${light}<path d="M${X} 0V${h}" stroke="var(--dev)" stroke-width="1.5"/>${dot('from', X, top, 'How bright before it glows')}${dot('size', Math.max(8, X - soft * 1.18), h - (h - top) * .5, 'Glow size')}${rail(w - 16, h)}${dot('spread', w - 16, h - 14 - spread * (h - 28), 'Colour spread')}<text x="6" y="14">Dark</text><text x="${w - 28}" y="14" text-anchor="end">Bright</text>`;
    },
    drag: (id, { dx, dy, w, h, v }) => id === 'from' ? { glowThreshold: v.glowThreshold + dx / (w - 16) } : id === 'size' ? { glowSize: v.glowSize - dx / 106 } : { glowSpread: v.glowSpread - dy / (h - 28) } },
  key: { tint: '#07232b', glass: '#0a0a0a', keys: ['keyLow', 'keyHigh', 'keySoftness', 'keyHue', 'keyHueRange'], reads: ['keyMode'],
    draw(v, w, h) {
      if (v('keyMode') > .5) {
        const c = v('keyHue') / 360 * w, r = v('keyHueRange') / 360 * w;
        return `${count(72, i => { const far = Math.abs(i * w / 72 - c); return `<rect x="${i * w / 72}" width="${w / 72 + .5}" height="${h}" fill="hsl(${i * 5} 85% 50%)" opacity="${Math.min(far, w - far) < r ? 1 : .18}"/>`; }).join('')}${dot('hue', c, h / 2, 'The colour to keep')}${dot('range', Math.min(w - 8, c + r), h / 2, 'How wide')}`;
      }
      const a = v('keyLow'), b = v('keyHigh'), s = v('keySoftness'), x = (q: number) => 8 + q * (w - 16);
      return `${grid(w, h)}<path d="M${line([[x(a - s), h], [x(a), 14], [x(b), 14], [x(b + s), h]])}" fill="var(--dev)" fill-opacity=".12" stroke="var(--dev)" stroke-width="2"/><g data-dot="band"><rect class="hit" x="${x(a)}" width="${Math.max(0, x(b) - x(a))}" height="${h}"/><title>Move the whole band</title></g>${dot('low', x(a), 14, 'Darkest kept')}${dot('high', x(b), 14, 'Brightest kept')}${dot('soft', Math.max(8, x(a - s * .5)), (h + 14) / 2, 'Softness')}<text x="6" y="${h - 6}">Dark</text><text x="${w - 6}" y="${h - 6}" text-anchor="end">Bright</text>`;
    },
    drag(id, { dx, w, v }) {
      const by = dx / (w - 16);
      if (id === 'hue') return { keyHue: clamp(v.keyHue + dx / w * 360, 0, 360) };
      if (id === 'range') return { keyHueRange: v.keyHueRange + dx / w * 360 };
      if (id === 'band') { const all = clamp(by, -v.keyLow, 1 - v.keyHigh); return { keyLow: v.keyLow + all, keyHigh: v.keyHigh + all }; }
      return id === 'low' ? { keyLow: Math.min(v.keyLow + by, v.keyHigh) } : id === 'high' ? { keyHigh: Math.max(v.keyHigh + by, v.keyLow) } : { keySoftness: v.keySoftness - by * 2 };
    } },
  mirror: { tint: '#0e1a30', glass: '#0a0a0a', keys: ['mirrorSegments', 'mirrorAngle'], reads: ['mirrorMode'],
    draw(v, w, h) {
      const mode = Math.round(v('mirrorMode')), n = mode < 2 ? 1 : mode === 2 ? 2 : Math.round(v('mirrorSegments')), a = v('mirrorAngle') * Math.PI / 180 - (mode === 1 ? 0 : WHEEL), R = h / 2 - 12, c = w / 2, m = h / 2, part = TURN / (n * 2);
      const wedges = count(n * 2, i => { const x = a + i * part, y = x + part - .0001; return `<path d="M${c} ${m}L${c + Math.cos(x) * R} ${m + Math.sin(x) * R}A${R} ${R} 0 0 1 ${c + Math.cos(y) * R} ${m + Math.sin(y) * R}Z" fill="${i ? i % 2 ? '#7fb2ff' : '#28508f' : '#fff'}" opacity="${i ? .35 : .85}" stroke="#cfe1ff" stroke-width="1"/>`; }).join('');
      return `${wedges}${dot('turn', c + Math.cos(a) * (R + 5), m + Math.sin(a) * (R + 5), 'Angle')}${mode < 3 ? '' : `${rail(w - 20, h)}${dot('many', w - 20, h - 14 - (n - 2) / 14 * (h - 28), 'Segments')}`}`;
    },
    drag(id, { dx, dy, x, y, w, h, v }) {
      if (id === 'many') return { mirrorSegments: Math.round(v.mirrorSegments - dy / (h - 28) * 14) };
      const angle = (px: number, py: number) => Math.atan2(py - h / 2, px - w / 2);
      return { mirrorAngle: ((v.mirrorAngle + (angle(x + dx, y + dy) - angle(x, y)) * 180 / Math.PI + 540) % 360 + 360) % 360 - 180 };
    } },
  feedback: { tint: '#1d102b', glass: '#0a0a0a', keys: ['echoZoom', 'echoRotate', 'echoCentreX', 'echoCentreY', 'echoHue'],
    draw(v, w, h) {
      const zoom = v('echoZoom'), X = w / 2 + v('echoCentreX') * w * .6, Y = h / 2 + v('echoCentreY') * h * .6, bw = w * (zoom > 1 ? .3 : .66), bh = bw * .5, hue = v('echoHue');
      const frames = count(14, k => { const i = 13 - k, s = Math.pow(zoom, i * 1.6); return `<g transform="translate(${X} ${Y}) rotate(${v('echoRotate') * i * .9}) scale(${s}) translate(${w / 2 - X} ${h / 2 - Y})"><rect x="${-bw / 2}" y="${-bh / 2}" width="${bw}" height="${bh}" fill="none" stroke="hsl(${270 + hue * i} 85% 74%)" stroke-width="${1.6 / s}" opacity="${1 - i * .065}"/></g>`; }).join('');
      return `${frames}${rail(14, h)}${dot('zoom', w / 2 + bw / 2, h / 2 - bh / 2, 'Out: zoom. Down: turn')}${dot('centre', X, Y, 'Where the echoes go')}${dot('hue', 14, h / 2 - hue / 30 * (h / 2 - 14), 'Colour of each echo')}`;
    },
    drag: (id, { dx, dy, w, h, v }) => id === 'zoom' ? { echoZoom: v.echoZoom + dx / w * .6, echoRotate: v.echoRotate + dy / h * 20 } : id === 'centre' ? { echoCentreX: v.echoCentreX + dx / w / .6, echoCentreY: v.echoCentreY + dy / h / .6 } : { echoHue: v.echoHue - dy / (h / 2 - 14) * 30 } },
};
