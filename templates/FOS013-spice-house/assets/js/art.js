// Spice House artwork: flat, top-down illustrations drawn from menu data (no photos to load).
// Curries are drawn from their sauce colour, filling and heat, so the order window redraws the
// bowl as the customer changes them. Replace with photography by setting product.image in menu.json.

/* ---------- helpers ---------- */
function rng(seed) {
  let h = 1779033703;
  for (const c of String(seed)) { h = Math.imul(h ^ c.charCodeAt(0), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const toHex = (rgb) => `#${rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
export const mix = (a, b, t) => { const A = hex(a); const B = hex(b); return toHex(A.map((v, i) => v + (B[i] - v) * t)); };
const f = (n) => Math.round(n * 10) / 10;

/** Points spread inside a circle (rejection sampling, so pieces rarely overlap). */
function scatter(r, n, R, minD, cx = 150, cy = 150) {
  const pts = [];
  for (let tries = 0; pts.length < n && tries < n * 60; tries++) {
    const a = r() * Math.PI * 2; const d = Math.sqrt(r()) * R;
    const p = { x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, rot: r() * 360 };
    if (pts.every((q) => Math.hypot(q.x - p.x, q.y - p.y) >= minD)) pts.push(p);
  }
  return pts;
}
const svg = (body, { title = '', vb = '0 0 300 300', cls = '' } = {}) =>
  `<svg class="art${cls ? ` ${cls}` : ''}" viewBox="${vb}" xmlns="http://www.w3.org/2000/svg" ${title ? `role="img" aria-label="${title.replace(/"/g, '&quot;')}"` : 'aria-hidden="true"'}>${body}</svg>`;
const shadow = (rx = 128, ry = 22, y = 274) => `<ellipse cx="150" cy="${y}" rx="${rx}" ry="${ry}" fill="rgba(40,20,5,.16)"/>`;

/* ---------- small parts ---------- */
const leaf = (x, y, rot, s = 1) => `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)}) scale(${s})"><path d="M0 0c-6-3-9-9-5-13 2 3 5 3 5 0 0 3 3 3 5 0 4 4 1 10-5 13z" fill="#3C8A35"/><path d="M0 0V-9" stroke="#2A6526" stroke-width="1.2"/></g>`;
const chilliRing = (x, y, red = false) => `<g transform="translate(${f(x)} ${f(y)})"><circle r="6.5" fill="${red ? '#E14B2B' : '#5BAE3C'}"/><circle r="3.6" fill="#F4F0C8"/><circle r="1" cx="-1.2" cy=".4" fill="#E9D98A"/><circle r="1" cx="1.3" cy="-.6" fill="#E9D98A"/></g>`;
const driedChilli = (x, y, rot) => `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)})"><path d="M-22 0c8-7 30-7 38 0-8 6-30 6-38 0z" fill="#B3221A"/><path d="M-16-2c8-3 20-3 26 0" stroke="#E3563C" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M16 0q6-1 9 3" stroke="#4E7A2A" stroke-width="3.5" fill="none" stroke-linecap="round"/></g>`;

const PIECES = {
  chicken: (p, r) => `<g transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.rot)})"><rect x="-14" y="-10" width="28" height="20" rx="8" fill="#F0C98C"/><path d="M-9-4h14" stroke="#DDA865" stroke-width="2.5" stroke-linecap="round"/></g>`,
  'chicken-tikka': (p, r) => `<g transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.rot)})"><rect x="-14" y="-10" width="28" height="20" rx="7" fill="#C8612C"/><circle cx="${f(r() * 16 - 8)}" cy="${f(r() * 8 - 4)}" r="3.2" fill="#5A2410"/><circle cx="${f(r() * 16 - 8)}" cy="${f(r() * 8 - 4)}" r="2.2" fill="#6E2E12"/><path d="M-9 5h12" stroke="#E5874A" stroke-width="2" stroke-linecap="round"/></g>`,
  lamb: (p) => `<g transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.rot)})"><path d="M-14-6l9-7 13 2 7 10-6 10-15 2-9-8z" fill="#6E3220"/><path d="M-6-6l10 1" stroke="#94513A" stroke-width="3" stroke-linecap="round"/></g>`,
  prawn: (p) => `<g transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.rot)})"><path d="M-12 6a14 14 0 1 1 18 8" stroke="#EE8456" stroke-width="10" fill="none" stroke-linecap="round"/><path d="M-12 6a14 14 0 1 1 18 8" stroke="#F9BE9B" stroke-width="2" fill="none" stroke-dasharray="3 5"/></g>`,
  paneer: (p) => `<g transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.rot)})"><rect x="-10" y="-10" width="20" height="20" rx="3" fill="#FFF4DB"/><path d="M-10 6h20" stroke="#E4BE7E" stroke-width="3"/></g>`,
  veg: (p, r) => {
    const k = Math.floor(r() * 4);
    const t = `translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.rot)})`;
    if (k === 0) return `<g transform="${t}"><circle r="5" fill="#7DB346"/><circle cx="9" cy="3" r="5" fill="#7DB346"/></g>`;
    if (k === 1) return `<g transform="${t}"><rect x="-7" y="-7" width="14" height="14" rx="3" fill="#F08A2E"/></g>`;
    if (k === 2) return `<g transform="${t}"><circle r="7" fill="#F4ECD3"/><circle cx="7" cy="-4" r="6" fill="#F4ECD3"/><circle cx="2" cy="6" r="5" fill="#EADDB8"/></g>`;
    return `<g transform="${t}"><rect x="-9" y="-8" width="18" height="16" rx="5" fill="#E7C15F"/></g>`;
  },
  keema: (p, r) => `<g transform="translate(${f(p.x)} ${f(p.y)})">${Array.from({ length: 5 }, () => `<circle cx="${f(r() * 20 - 10)}" cy="${f(r() * 20 - 10)}" r="${f(3 + r() * 3)}" fill="${r() > 0.3 ? '#6A3520' : '#7DB346'}"/>`).join('')}</g>`,
  mushroom: (p) => `<g transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.rot)})"><path d="M-11 0a11 9 0 0 1 22 0z" fill="#C9A27E"/><rect x="-3.5" y="-1" width="7" height="10" rx="2" fill="#E8D3B5"/></g>`
};
PIECES.mixed = (p, r) => PIECES[['chicken', 'lamb', 'prawn', 'mushroom'][Math.floor(r() * 4)]](p, r);

const EXTRAS = {
  pepper: (p, r) => `<rect x="${f(p.x - 16)}" y="${f(p.y - 3)}" width="32" height="7" rx="3.5" transform="rotate(${f(p.rot)} ${f(p.x)} ${f(p.y)})" fill="${r() > 0.5 ? '#4E9A2E' : '#D8352A'}"/>`,
  onion: (p) => `<path d="M${f(p.x - 14)} ${f(p.y)}q14-14 28 0" stroke="#F1DCE6" stroke-width="5" fill="none" stroke-linecap="round" transform="rotate(${f(p.rot)} ${f(p.x)} ${f(p.y)})"/>`,
  ginger: (p) => `<path d="M${f(p.x - 12)} ${f(p.y)}h24" stroke="#EBCB78" stroke-width="2.5" stroke-linecap="round" transform="rotate(${f(p.rot)} ${f(p.x)} ${f(p.y)})"/>`,
  cream: () => '<path d="M150 150c0-14 22-12 22 2s-20 28-40 18-24-40 4-52 56 6 52 40" stroke="#FFF4DE" stroke-width="6" fill="none" stroke-linecap="round" opacity=".92"/>',
  potato: (p, r) => PIECES.veg({ ...p }, () => 0.9),
  dal: () => '<path d="M120 140q30-20 60 0" stroke="#FFE7A8" stroke-width="5" fill="none" opacity=".7"/><circle cx="150" cy="150" r="18" fill="#7A3A14" opacity=".35"/>',
  chickpea: (p) => `<circle cx="${f(p.x)}" cy="${f(p.y)}" r="7" fill="#E4BC6E"/><circle cx="${f(p.x + 2)}" cy="${f(p.y - 2)}" r="2" fill="#F3D79C"/>`,
  okra: (p) => `<g transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.rot)})"><circle r="8" fill="#5F8A2A"/><circle r="4.5" fill="#CFE3A0"/><circle r="1.3" fill="#F4F8E2"/></g>`,
  paneer: (p) => PIECES.paneer(p),
  mushroom: (p) => PIECES.mushroom(p),
  gobi: (p) => `<g transform="translate(${f(p.x)} ${f(p.y)})"><circle r="8" fill="#F2D27A"/><circle cx="7" cy="-3" r="6" fill="#F2D27A"/><circle cx="1" cy="7" r="5" fill="#E6BE5C"/></g>`
};

/* ---------- curries, baltis, sides, biryani ---------- */
const HEAT_TINT = [0, 0.08, 0.18, 0.3];
function vessel(kind) {
  if (kind === 'balti') {
    return `<rect x="6" y="136" width="44" height="28" rx="14" fill="none" stroke="#2C2C2C" stroke-width="10"/><rect x="250" y="136" width="44" height="28" rx="14" fill="none" stroke="#2C2C2C" stroke-width="10"/>
      <circle cx="150" cy="150" r="126" fill="url(#steel)"/><circle cx="150" cy="150" r="114" fill="#1F1F1F"/>`;
  }
  if (kind === 'side') return '<circle cx="150" cy="150" r="118" fill="#F6F0E4"/><circle cx="150" cy="150" r="118" fill="none" stroke="#E2D6BE" stroke-width="4"/><circle cx="150" cy="150" r="104" fill="#EDE3D0"/>';
  return '<circle cx="150" cy="150" r="128" fill="url(#copper)"/><circle cx="150" cy="150" r="128" fill="none" stroke="#7A3B18" stroke-width="3"/><circle cx="150" cy="150" r="113" fill="#6E3415"/>';
}
/** Gradients every drawing uses. Mounted once per page (see template.js), never inside a hidden element. */
export const ART_DEFS = `<defs>
  <radialGradient id="copper" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#E3995A"/><stop offset=".55" stop-color="#C06E34"/><stop offset="1" stop-color="#8A4520"/></radialGradient>
  <radialGradient id="steel" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#8E8E8E"/><stop offset=".6" stop-color="#4E4E4E"/><stop offset="1" stop-color="#2A2A2A"/></radialGradient>
  <radialGradient id="sheen" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></radialGradient>
  <radialGradient id="dough" cx=".5" cy=".45" r=".6"><stop offset="0" stop-color="#F8E2B4"/><stop offset="1" stop-color="#E2B571"/></radialGradient>
</defs>`;

function readTokens(art) {
  const L = art.layers || [];
  const p = L.find((t) => t.startsWith('p-'));
  const h = L.find((t) => t.startsWith('h-'));
  return { protein: p ? p.slice(2) : art.protein, heat: h ? Number(h.slice(2)) : (art.heat ?? 1), noCor: L.includes('no-cor') };
}

export function currySvg(art, { title = '', seed = 'x' } = {}) {
  const { protein, heat, noCor } = readTokens(art);
  const r = rng(`${seed}${protein}`);
  const kind = art.type === 'balti' ? 'balti' : art.type === 'side' ? 'side' : 'handi';
  const R = kind === 'side' ? 96 : 104;
  const base = art.sauce || '#A0461E';
  const sauce = mix(base, '#8E1C12', HEAT_TINT[Math.min(3, heat)] || 0);
  const oil = heat >= 2 ? 'rgba(214,52,24,.35)' : 'rgba(255,196,96,.3)';
  const extras = Array.isArray(art.extra) ? art.extra : art.extra ? [art.extra] : [];
  let body = shadow(kind === 'balti' ? 140 : 124) + vessel(kind);
  body += `<circle cx="150" cy="150" r="${R}" fill="${sauce}"/>`;
  body += scatter(r, 7, R - 18, 26).map((p) => `<ellipse cx="${f(p.x)}" cy="${f(p.y)}" rx="${f(6 + r() * 10)}" ry="${f(3 + r() * 4)}" fill="${oil}" transform="rotate(${f(p.rot)} ${f(p.x)} ${f(p.y)})"/>`).join('');
  if (extras.includes('cream')) body += EXTRAS.cream();
  if (extras.includes('dal')) body += EXTRAS.dal();
  for (const ex of extras) {
    if (['cream', 'dal'].includes(ex)) continue;
    const draw = EXTRAS[ex]; if (!draw) continue;
    body += scatter(r, ex === 'chickpea' || ex === 'okra' || ex === 'gobi' || ex === 'potato' ? 9 : 6, R - 22, 20).map((p) => draw(p, r)).join('');
  }
  if (art.type !== 'side') {
    const draw = PIECES[protein] || PIECES.chicken;
    body += scatter(r, protein === 'keema' ? 9 : 8, R - 24, 30).map((p) => draw(p, r)).join('');
  }
  body += `<circle cx="150" cy="150" r="${R}" fill="url(#sheen)"/>`;
  const greens = Math.min(4, heat === 0 ? 0 : heat + 1);
  body += scatter(r, greens, R - 30, 34).map((p, i) => chilliRing(p.x, p.y, heat >= 3 && i % 2 === 1)).join('');
  if (heat >= 2) body += scatter(r, heat - 1, R - 40, 50).map((p) => driedChilli(p.x, p.y, p.rot)).join('');
  if (!noCor) body += scatter(r, 6, R - 16, 22).map((p) => leaf(p.x, p.y, p.rot, 1.1)).join('');
  return svg(body, { title, cls: `art--${kind}` });
}

/* ---------- rice & biryani ---------- */
function grains(r, n, R, palette, cx = 150, cy = 150) {
  let out = '';
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2; const d = Math.sqrt(r()) * R;
    const x = cx + Math.cos(a) * d; const y = cy + Math.sin(a) * d;
    out += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="5.2" ry="1.9" fill="${palette[Math.floor(r() * palette.length)]}" transform="rotate(${f(r() * 180)} ${f(x)} ${f(y)})"/>`;
  }
  return out;
}
export function riceSvg(art, { title = '', seed = 'r' } = {}) {
  const r = rng(seed);
  const biryani = art.type === 'biryani';
  const pal = art.kind === 'plain' ? ['#FFFDF5', '#F7F1E1', '#FFFFFF'] : ['#FFFDF5', '#FFFDF5', '#F7F1E1', '#F3C24C', '#E98A2A'];
  let body = shadow(124);
  body += biryani ? vessel('handi') + '<circle cx="150" cy="150" r="104" fill="#F4E6C4"/>' : vessel('side') + '<circle cx="150" cy="150" r="96" fill="#FBF6EA"/>';
  body += grains(r, biryani ? 420 : 360, biryani ? 98 : 90, pal);
  if (biryani) {
    const { protein } = readTokens(art);
    body += scatter(r, 6, 72, 34).map((p) => (PIECES[protein] || PIECES.chicken)(p, r)).join('');
    body += scatter(r, 10, 88, 16).map((p) => `<path d="M${f(p.x - 8)} ${f(p.y)}q8-8 16 0" stroke="#8A4B1E" stroke-width="3" fill="none" stroke-linecap="round" transform="rotate(${f(p.rot)} ${f(p.x)} ${f(p.y)})"/>`).join('');
    body += scatter(r, 5, 86, 24).map((p) => leaf(p.x, p.y, p.rot)).join('');
  }
  if (art.kind === 'special') body += scatter(r, 9, 80, 16).map((p) => (r() > 0.45 ? `<path d="M${f(p.x)} ${f(p.y)}l8 3-4 7-8-2z" fill="#F7D74C"/>` : `<circle cx="${f(p.x)}" cy="${f(p.y)}" r="4.5" fill="#7DB346"/>`)).join('');
  if (art.kind === 'mushroom') body += scatter(r, 8, 80, 22).map((p) => PIECES.mushroom(p)).join('');
  return svg(body, { title, cls: 'art--rice' });
}

/* ---------- breads ---------- */
export function naanSvg(art, { title = '', seed = 'n' } = {}) {
  const r = rng(seed);
  const k = art.kind;
  if (k === 'roti' || k === 'chapati') {
    const col = k === 'roti' ? '#D7A462' : '#E9C88E';
    let body = shadow(110) + `<circle cx="150" cy="148" r="112" fill="${col}"/>`;
    body += scatter(r, 26, 100, 14, 150, 148).map((p) => `<ellipse cx="${f(p.x)}" cy="${f(p.y)}" rx="${f(3 + r() * 6)}" ry="${f(2 + r() * 3)}" fill="#8E5A26" opacity="${f(0.3 + r() * 0.4)}"/>`).join('');
    if (k === 'chapati') body += '<path d="M60 190q90 40 180-20" stroke="#D4AE70" stroke-width="3" fill="none"/>';
    return svg(body, { title, cls: 'art--bread' });
  }
  const big = k === 'table';
  const path = big ? 'M150 16c70 0 128 80 128 150s-50 118-128 118S22 236 22 166 80 16 150 16z' : 'M150 34c56 0 104 66 104 126s-42 104-104 104S46 220 46 160 94 34 150 34z';
  let body = shadow(big ? 128 : 104, 20, 282) + `<path d="${path}" fill="url(#dough)"/>`;
  const R = big ? 104 : 82; const cy = big ? 160 : 160;
  body += scatter(r, big ? 40 : 26, R, 14, 150, cy).map((p) => `<ellipse cx="${f(p.x)}" cy="${f(p.y)}" rx="${f(4 + r() * 8)}" ry="${f(3 + r() * 4)}" fill="${r() > 0.35 ? '#8B5524' : '#5E3414'}" opacity="${f(0.35 + r() * 0.45)}" transform="rotate(${f(p.rot)} ${f(p.x)} ${f(p.y)})"/>`).join('');
  body += scatter(r, 14, R, 18, 150, cy).map((p) => `<circle cx="${f(p.x)}" cy="${f(p.y)}" r="${f(3 + r() * 4)}" fill="#FCEBC7" opacity=".8"/>`).join('');
  if (k === 'garlic') body += scatter(r, 34, R, 8, 150, cy).map((p, i) => (i % 3 ? leaf(p.x, p.y, p.rot, 0.55) : `<rect x="${f(p.x)}" y="${f(p.y)}" width="4" height="3" fill="#FFF6E0"/>`)).join('');
  if (k === 'peshwari') body += scatter(r, 30, R, 9, 150, cy).map((p) => `<circle cx="${f(p.x)}" cy="${f(p.y)}" r="${f(2 + r() * 2.5)}" fill="${['#FFFFFF', '#F6C9CF', '#6B3A2A'][Math.floor(r() * 3)]}"/>`).join('');
  if (k === 'keema') body += scatter(r, 8, R - 10, 24, 150, cy).map((p) => `<ellipse cx="${f(p.x)}" cy="${f(p.y)}" rx="10" ry="6" fill="#7A3E22" opacity=".55" transform="rotate(${f(p.rot)} ${f(p.x)} ${f(p.y)})"/>`).join('');
  if (k === 'cheese') body += scatter(r, 9, R - 10, 24, 150, cy).map((p) => `<ellipse cx="${f(p.x)}" cy="${f(p.y)}" rx="12" ry="7" fill="#F4B53A" opacity=".85" transform="rotate(${f(p.rot)} ${f(p.x)} ${f(p.y)})"/>`).join('') + scatter(r, 6, R - 10, 24, 150, cy).map((p) => chilliRing(p.x, p.y)).join('');
  body += `<path d="${path}" fill="none" stroke="#C99550" stroke-width="2" opacity=".6"/>`;
  return svg(body, { title, cls: 'art--bread' });
}

/* ---------- poppadoms & chutney tray ---------- */
export function poppadomSvg(art, { title = '', seed = 'p' } = {}) {
  const r = rng(seed);
  const disc = (cx, cy, R) => `<circle cx="${cx}" cy="${cy}" r="${R}" fill="#F7E8BA"/>${scatter(r, 40, R - 8, 10, cx, cy).map((p) => `<circle cx="${f(p.x)}" cy="${f(p.y)}" r="${f(2 + r() * 4)}" fill="none" stroke="#E2C985" stroke-width="1.4"/>`).join('')}${scatter(r, 16, R - 8, 12, cx, cy).map((p) => `<circle cx="${f(p.x)}" cy="${f(p.y)}" r="1.2" fill="#3B2A1A" opacity=".7"/>`).join('')}`;
  return svg(shadow(118) + disc(140, 160, 112) + disc(162, 138, 110), { title, cls: 'art--poppadom' });
}
export function chutneySvg(art, { title = '' } = {}) {
  const r = rng('chutney');
  const pot = (cx, cy, fill, bits) => `<circle cx="${cx}" cy="${cy}" r="48" fill="#DCE0E2"/><circle cx="${cx}" cy="${cy}" r="40" fill="${fill}"/>${scatter(r, 8, 30, 10, cx, cy).map((p) => `<circle cx="${f(p.x)}" cy="${f(p.y)}" r="${f(2 + r() * 3)}" fill="${bits[Math.floor(r() * bits.length)]}"/>`).join('')}`;
  return svg(shadow(130) + '<rect x="24" y="28" width="252" height="244" rx="30" fill="#B9BFC3"/><rect x="34" y="38" width="232" height="224" rx="24" fill="#CBD0D3"/>'
    + pot(96, 96, '#E9A23B', ['#C9741E', '#F6C86B']) + pot(204, 96, '#EFF1E4', ['#5BAE3C', '#8CC46C']) + pot(96, 204, '#8A5A1E', ['#5A3410', '#C7A14A']) + pot(204, 204, '#F2E1E6', ['#C2321F', '#5BAE3C', '#9B3B6E']), { title, cls: 'art--tray' });
}

/* ---------- starters & tandoor ---------- */
const lemon = (x, y, rot) => `<g transform="translate(${x} ${y}) rotate(${rot})"><path d="M-22 0a22 22 0 0 1 44 0z" fill="#F7D53A"/><path d="M-16 0a16 16 0 0 1 32 0z" fill="#FBE68A"/><path d="M0 0V-15M0 0l-11-10M0 0l11-10" stroke="#F7D53A" stroke-width="2"/></g>`;
const salad = (r, cx, cy) => scatter(r, 5, 26, 14, cx, cy).map((p) => `<path d="M${f(p.x)} ${f(p.y)}c10-12 26-8 22 6-8 8-18 6-22-6z" fill="${r() > 0.5 ? '#7DBB3C' : '#5C9E2E'}"/>`).join('') + `<circle cx="${cx + 8}" cy="${cy - 6}" r="9" fill="none" stroke="#B5487A" stroke-width="3"/>`;
const ITEMS = {
  bhaji: (p, r) => `<g transform="translate(${f(p.x)} ${f(p.y)})"><circle r="30" fill="#C98A2E"/>${Array.from({ length: 14 }, () => { const a = r() * 6.28; const d = r() * 22; return `<path d="M${f(Math.cos(a) * d)} ${f(Math.sin(a) * d)}q${f(r() * 16 - 8)} ${f(r() * 16 - 8)} ${f(r() * 20 - 10)} ${f(r() * 20 - 10)}" stroke="${r() > 0.5 ? '#E8B552' : '#9B5E1C'}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`; }).join('')}</g>`,
  samosa: (p, r, dark) => `<g transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.rot)})"><path d="M0-36 32 22H-32z" fill="${dark ? '#D29A4F' : '#E6B96E'}" stroke="${dark ? '#B07A34' : '#CF9C4E'}" stroke-width="4" stroke-linejoin="round" stroke-dasharray="5 3"/><circle cx="-6" cy="4" r="2.5" fill="#F4D49A"/><circle cx="8" cy="10" r="2" fill="#F4D49A"/></g>`,
  tikka: (p, r) => PIECES['chicken-tikka'](p, r),
  seekh: (p, r) => `<g transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.rot)})"><rect x="-44" y="-9" width="88" height="18" rx="9" fill="#7A3A22"/>${[-30, -12, 6, 24].map((x) => `<path d="M${x} -9l6 18" stroke="#4A2112" stroke-width="3"/>`).join('')}<circle cx="-20" cy="2" r="2" fill="#5BAE3C"/><circle cx="14" cy="-3" r="2" fill="#5BAE3C"/></g>`,
  pakora: (p, r) => `<path d="M${f(p.x - 18)} ${f(p.y)}c0-12 10-20 22-16s16 14 10 22-26 10-32-6z" fill="#C07A2C" stroke="#9E5E1E" stroke-width="2" transform="rotate(${f(p.rot)} ${f(p.x)} ${f(p.y)})"/>`,
  paneer: (p, r) => (r() > 0.4 ? `<g transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.rot)})"><rect x="-13" y="-13" width="26" height="26" rx="4" fill="#FFF1D2"/><path d="M-13 9h26M-13-9h26" stroke="#B9692A" stroke-width="3"/></g>` : EXTRAS.pepper(p, r)),
  tandoori: (p) => `<g transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.rot)})"><path d="M-40-14c22-16 58-12 62 4s-36 26-62 14z" fill="#B8361C"/><path d="M20 -4h22" stroke="#F3E6CF" stroke-width="8" stroke-linecap="round"/><circle cx="-12" cy="-4" r="4" fill="#5A1A0C"/><circle cx="4" cy="4" r="3" fill="#5A1A0C"/></g>`,
  chops: (p) => `<g transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.rot)})"><path d="M-30-14c16-8 36-6 38 8s-20 22-38 12z" fill="#8E3E26"/><path d="M6-4h34" stroke="#F3E6CF" stroke-width="7" stroke-linecap="round"/><path d="M-22-6l14 10" stroke="#4E1E10" stroke-width="3"/></g>`,
  prawn: (p) => `<g transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.rot)}) scale(1.5)">${PIECES.prawn({ x: 0, y: 0, rot: 0 })}</g>`
};
function plate(kind, r) {
  const k = art_kind(kind);
  const n = { bhaji: 3, samosa: 2, tikka: 6, seekh: 2, pakora: 6, paneer: 7, tandoori: 2, chops: 4, prawn: 5 }[k] || 4;
  const minD = { bhaji: 58, samosa: 70, seekh: 46, tandoori: 70, chops: 50, prawn: 46 }[k] || 30;
  return scatter(r, n, 62, minD, 140, 154).map((p) => ITEMS[k](p, r)).join('');
}
const art_kind = (k) => k;
export function plateSvg(art, { title = '', seed = 's' } = {}) {
  const r = rng(seed);
  const sizzler = art.type === 'sizzler';
  let body = shadow(sizzler ? 138 : 120);
  body += sizzler
    ? '<rect x="8" y="42" width="284" height="222" rx="26" fill="#8A5A33"/><ellipse cx="150" cy="153" rx="132" ry="98" fill="#2B2623"/><ellipse cx="150" cy="153" rx="118" ry="86" fill="#3A332F"/>'
      + scatter(r, 9, 70, 22).map((p) => EXTRAS.onion(p)).join('')
    : '<circle cx="150" cy="150" r="124" fill="#FBF8F2"/><circle cx="150" cy="150" r="124" fill="none" stroke="#E7DECD" stroke-width="3"/><circle cx="150" cy="150" r="96" fill="none" stroke="#EFE7D8" stroke-width="2"/>';
  if (art.kind === 'mixed') {
    body += ITEMS.bhaji({ x: 110, y: 120 }, r) + ITEMS.samosa({ x: 182, y: 116, rot: 20 }, r) + ITEMS.seekh({ x: 150, y: 196, rot: -8 }, r) + ITEMS.tikka({ x: 104, y: 178, rot: 30 }, r) + ITEMS.tikka({ x: 196, y: 170, rot: -20 }, r);
  } else body += art.kind === 'samosa' ? [{ x: 108, y: 140, rot: -18 }, { x: 178, y: 166, rot: 24 }].map((p) => ITEMS.samosa(p, r, art.tone === 'dark')).join('') : plate(art.kind, r);
  body += sizzler ? lemon(236, 226, -30) : salad(r, 222, 206) + lemon(214, 92, 40);
  return svg(body, { title, cls: sizzler ? 'art--sizzler' : 'art--plate' });
}

/* ---------- set meals: a steel thali ---------- */
const THALI_SAUCES = ['#D9622B', '#9D2A1C', '#EAC36B', '#456F2B', '#C8852F', '#B9411F', '#E2B23F'];
export function thaliSvg(art, { title = '', seed = 't' } = {}) {
  const r = rng(seed);
  const n = art.n || 5;
  let body = shadow(136) + '<circle cx="150" cy="150" r="140" fill="#B7BDC1"/><circle cx="150" cy="150" r="130" fill="#D3D8DB"/><circle cx="150" cy="150" r="130" fill="url(#sheen)"/>';
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2 + 0.3;
    const x = 150 + Math.cos(a) * 88; const y = 150 + Math.sin(a) * 88;
    const col = THALI_SAUCES[i % THALI_SAUCES.length];
    body += `<circle cx="${f(x)}" cy="${f(y)}" r="${n > 5 ? 27 : 31}" fill="#A9AFB3"/><circle cx="${f(x)}" cy="${f(y)}" r="${n > 5 ? 22 : 26}" fill="${col}"/><circle cx="${f(x)}" cy="${f(y)}" r="${n > 5 ? 22 : 26}" fill="url(#sheen)"/>`;
    body += leaf(x - 6, y - 4, r() * 360, 0.8);
  }
  body += grains(r, 120, 38, ['#FFFDF5', '#F3C24C', '#FFFDF5', '#E98A2A'], 150, 150);
  body += '<path d="M118 196c18-12 48-14 66 0-6 22-58 22-66 0z" fill="#EDC787"/><ellipse cx="140" cy="200" rx="5" ry="3" fill="#8B5524" opacity=".6"/><ellipse cx="160" cy="204" rx="4" ry="2.5" fill="#8B5524" opacity=".6"/>';
  return svg(body, { title, cls: 'art--thali' });
}

/* ---------- desserts & drinks ---------- */
export function sweetSvg(art, { title = '' } = {}) {
  const r = rng(art.kind);
  const k = art.kind;
  if (k === 'jamun') return svg(shadow(110) + '<circle cx="150" cy="150" r="108" fill="#F4EEE4"/><circle cx="150" cy="150" r="90" fill="#E9B45C"/>' + [[118, 128], [182, 132], [150, 186]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="34" fill="#6B2E16"/><ellipse cx="${x - 10}" cy="${y - 12}" rx="10" ry="6" fill="#A4532C" opacity=".8"/>`).join('') + '<circle cx="150" cy="150" r="3" fill="#7DB346"/>', { title, cls: 'art--sweet' });
  if (k === 'kulfi') return svg(shadow(110) + '<circle cx="150" cy="150" r="112" fill="#FBF8F2"/>' + [0, 1, 2].map((i) => `<circle cx="${110 + i * 40}" cy="${150 + (i % 2 ? -16 : 14)}" r="34" fill="#F2C057"/><circle cx="${110 + i * 40}" cy="${150 + (i % 2 ? -16 : 14)}" r="28" fill="#F6D27A"/>`).join('') + scatter(r, 14, 70, 10).map((p) => `<rect x="${f(p.x)}" y="${f(p.y)}" width="5" height="4" rx="1" fill="#7FA83A"/>`).join(''), { title, cls: 'art--sweet' });
  if (k.startsWith('can')) {
    const band = k === 'can-red' ? '#C2321F' : '#5BAE3C';
    return svg(shadow(96) + `<circle cx="150" cy="150" r="98" fill="${band}"/><circle cx="150" cy="150" r="84" fill="#D7DBDE"/><circle cx="150" cy="150" r="76" fill="#C3C8CB"/><rect x="128" y="96" width="44" height="58" rx="22" fill="#E9ECEE" stroke="#A9AFB3" stroke-width="4"/><circle cx="150" cy="140" r="9" fill="#A9AFB3"/>`, { title, cls: 'art--drink' });
  }
  if (k === 'water') return svg(shadow(90) + '<circle cx="150" cy="150" r="96" fill="#CFE6F2" opacity=".8"/><circle cx="150" cy="150" r="44" fill="#2A7FB8"/>' + Array.from({ length: 24 }, (_, i) => `<path d="M${f(150 + Math.cos(i / 24 * 6.283) * 44)} ${f(150 + Math.sin(i / 24 * 6.283) * 44)}l${f(Math.cos(i / 24 * 6.283) * 4)} ${f(Math.sin(i / 24 * 6.283) * 4)}" stroke="#1E6A9C" stroke-width="3"/>`).join(''), { title, cls: 'art--drink' });
  const liquid = { 'lassi-mango': '#F4AE38', lassi: '#F7F1E1', 'lassi-salt': '#EEF0E2' }[k] || '#F7F1E1';
  return svg(shadow(100) + `<circle cx="150" cy="150" r="104" fill="#E6EEF1" opacity=".9"/><circle cx="150" cy="150" r="92" fill="${liquid}"/>` + scatter(r, 22, 80, 12).map((p) => `<circle cx="${f(p.x)}" cy="${f(p.y)}" r="${f(2 + r() * 5)}" fill="#FFFFFF" opacity=".55"/>`).join('')
    + (k === 'lassi-salt' ? scatter(r, 20, 70, 8).map((p) => `<circle cx="${f(p.x)}" cy="${f(p.y)}" r="1.6" fill="#5B4022"/>`).join('') : '') + '<path d="M150 60l30 140" stroke="#C2321F" stroke-width="10" stroke-linecap="round"/><path d="M150 60l30 140" stroke="#fff" stroke-width="3" stroke-dasharray="6 8"/>', { title, cls: 'art--drink' });
}

/* ---------- dispatch ---------- */
export function artSvg(art, { title = '', seed = 'x' } = {}) {
  if (!art) return '';
  switch (art.type) {
    case 'curry': case 'balti': case 'side': return currySvg(art, { title, seed });
    case 'rice': case 'biryani': return riceSvg(art, { title, seed });
    case 'naan': return naanSvg(art, { title, seed });
    case 'poppadom': return poppadomSvg(art, { title, seed });
    case 'chutney': return chutneySvg(art, { title });
    case 'starter': case 'sizzler': return plateSvg(art, { title, seed });
    case 'thali': return thaliSvg(art, { title, seed });
    case 'sweet': return sweetSvg(art, { title });
    default: return '';
  }
}

/** Hook for the shared ordering module: product cards and the order window. */
export function renderMedia(product, art = product.art, { large = false } = {}) {
  if (product.image) return `<img src="${product.image}" alt="" loading="lazy" decoding="async">`;
  return artSvg(art || product.art, { seed: product.id, title: large ? product.name : '' });
}

