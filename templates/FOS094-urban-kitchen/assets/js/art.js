// Urban Kitchen (FOS094) artwork: the delivery map of Birmingham postcode districts drawn as hexagons,
// shaded by delivery zone, plus product photographs. No third-party map is loaded.
import { esc } from '../../../../shared/js/format.js';

/* ---------- product photographs (menu.json → photo) ---------- */
export function renderMedia(product, art, { large = false } = {}) {
  const ph = product.photo;
  if (!ph) return `<div class="media-fallback" aria-hidden="true">${esc(product.name.charAt(0))}</div>`;
  const set = ph.widths.map((w) => `${ph.src}-${w}.webp ${w}w`).join(', ');
  const sizes = large ? '(max-width: 719px) 100vw, 520px' : '(max-width: 599px) 50vw, (max-width: 1099px) 33vw, 300px';
  // Cards and lists hide media from screen readers; the product modal (large) describes the photo.
  return `<img class="photo" src="${esc(ph.src)}-800.webp" srcset="${esc(set)}" sizes="${sizes}" width="${ph.width}" height="${ph.height}" alt="${large ? esc(ph.alt) : ''}" loading="lazy" decoding="async">`;
}

/* ---------- delivery zones per district ---------- */
/** { B12: { zone: 1, kitchen, fee, minOrder, etaMin, etaMax }, … } using the faster kitchen where two overlap. */
export function zoneIndex(locations) {
  const out = {};
  for (const l of locations) {
    for (const z of l.deliveryZones || []) {
      const n = Number(z.label.replace(/\D/g, '')) || 1;
      for (const pc of z.postcodes) {
        if (!out[pc] || z.etaMin < out[pc].etaMin) out[pc] = { zone: n, kitchen: l, fee: z.fee, minOrder: z.minOrder, etaMin: z.etaMin, etaMax: z.etaMax };
      }
    }
  }
  return out;
}

/* ---------- hex geometry: pointy-top hexagons on an odd-r grid ---------- */
const S = 34;                 // hexagon radius
const W = Math.sqrt(3) * S;   // column width
const PAD = 14;
const centre = (h) => ({ x: PAD + W * (h.c + 0.5 * (h.r & 1)) + W / 2, y: PAD + S + 1.5 * S * h.r });
const corners = ({ x, y }, r = S - 1.5) => Array.from({ length: 6 }, (_, i) => {
  const a = (Math.PI / 180) * (60 * i - 30);
  return `${(x + r * Math.cos(a)).toFixed(1)},${(y + r * Math.sin(a)).toFixed(1)}`;
}).join(' ');
const cube = (h) => { const x = h.c - (h.r - (h.r & 1)) / 2; return { x, y: -x - h.r, z: h.r }; };
const fromCube = ({ x, z }) => ({ r: z, c: x + (z - (z & 1)) / 2 });
function cubeRound(p) {
  let rx = Math.round(p.x), ry = Math.round(p.y), rz = Math.round(p.z);
  const dx = Math.abs(rx - p.x), dy = Math.abs(ry - p.y), dz = Math.abs(rz - p.z);
  if (dx > dy && dx > dz) rx = -ry - rz; else if (dy > dz) ry = -rx - rz; else rz = -rx - ry;
  return { x: rx, y: ry, z: rz };
}
/** The hexes a straight line passes through, kitchen first: the rider's route across the grid. */
function hexLine(a, b) {
  const p = cube(a), q = cube(b);
  const n = Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y), Math.abs(p.z - q.z));
  const nudge = 1e-6;
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = n ? i / n : 0;
    return fromCube(cubeRound({ x: p.x + (q.x - p.x) * t + nudge, y: p.y + (q.y - p.y) * t + nudge, z: p.z + (q.z - p.z) * t - 2 * nudge }));
  });
}

/**
 * The delivery map. Returns { svg, size } for the area map in content.json.
 * Hexes carry data-pc so a template can light one up with selectHex().
 */
export function hexMapSvg(map, zones, { title = 'Delivery map', compact = false } = {}) {
  const maxC = Math.max(...map.hexes.map((h) => h.c + 0.5 * (h.r & 1)));
  const maxR = Math.max(...map.hexes.map((h) => h.r));
  const width = Math.ceil(PAD * 2 + W * (maxC + 1));
  const height = Math.ceil(PAD * 2 + S * 2 + 1.5 * S * maxR);
  const kitchens = new Set(map.kitchens.map((k) => k.pc));
  const cells = map.hexes.map((h) => {
    const z = zones[h.pc];
    const cls = kitchens.has(h.pc) ? 'hx hx--kitchen' : z ? `hx hx--z${z.zone}` : 'hx hx--out';
    const c = centre(h);
    return `<g class="${cls}" data-pc="${h.pc}"><polygon points="${corners(c)}"/></g>`;
  }).join('');
  // Labels sit in their own layer above the route line so it never strikes through a postcode.
  const labels = map.hexes.map((h) => {
    const c = centre(h);
    const cls = kitchens.has(h.pc) ? 'hl hl--kitchen' : zones[h.pc] ? 'hl' : 'hl hl--out';
    return `<text class="${cls}" data-pc="${h.pc}" x="${c.x.toFixed(1)}" y="${(c.y + (kitchens.has(h.pc) ? 9 : 4)).toFixed(1)}">${h.pc}</text>`;
  }).join('');
  const pins = map.kitchens.map((k) => {
    const h = map.hexes.find((x) => x.pc === k.pc);
    const c = centre(h);
    return `<g class="hx-pin" transform="translate(${c.x.toFixed(1)} ${(c.y - S * 0.5).toFixed(1)})"><circle r="5.5"/></g>`;
  }).join('');
  return `<svg class="hexmap__svg${compact ? ' is-compact' : ''}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}">
    <g class="hx-cells">${cells}</g>
    <path class="hx-route" d="" fill="none"/>
    <g class="hx-labels" aria-hidden="true">${labels}</g>
    <g class="hx-pins">${pins}</g>
    <g class="hx-home" opacity="0"><circle r="9"/><circle class="hx-home__dot" r="4"/></g>
    <circle class="hx-rider" r="6" opacity="0"/>
  </svg>`;
}

/** Light up a district and draw the route from its kitchen. Pass pc = null to clear. */
export function selectHex(root, map, pc, kitchenPc, { animate = true } = {}) {
  const svg = root.querySelector('svg');
  if (!svg) return;
  svg.querySelectorAll('.is-on').forEach((g) => g.classList.remove('is-on'));
  const route = svg.querySelector('.hx-route');
  const home = svg.querySelector('.hx-home');
  const rider = svg.querySelector('.hx-rider');
  cancelAnimationFrame(Number(svg.dataset.raf || 0));
  const to = map.hexes.find((h) => h.pc === pc);
  if (!to) { route.setAttribute('d', ''); home.setAttribute('opacity', '0'); rider.setAttribute('opacity', '0'); return; }
  svg.querySelectorAll(`[data-pc="${pc}"]`).forEach((n) => n.classList.add('is-on'));
  const end = centre(to);
  home.setAttribute('transform', `translate(${end.x.toFixed(1)} ${end.y.toFixed(1)})`);
  home.setAttribute('opacity', '1');
  const from = kitchenPc && map.hexes.find((h) => h.pc === kitchenPc);
  if (!from || from === to) { route.setAttribute('d', ''); rider.setAttribute('opacity', '0'); return; }
  const pts = hexLine(from, to).map(centre);
  pts[0] = { x: pts[0].x, y: pts[0].y - S * 0.5 }; // leave from the kitchen pin
  route.setAttribute('d', pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' '));
  const len = route.getTotalLength();
  const still = !animate || matchMedia('(prefers-reduced-motion: reduce)').matches;
  route.style.setProperty('--len', len);
  route.classList.remove('is-drawing'); void route.getBBox(); route.classList.toggle('is-drawing', !still);
  rider.setAttribute('opacity', '1');
  const place = (t) => { const p = route.getPointAtLength(len * t); rider.setAttribute('cx', p.x); rider.setAttribute('cy', p.y); };
  if (still) { place(1); return; }
  const t0 = performance.now(); const dur = Math.min(1600, 260 * pts.length);
  const step = (now) => {
    const t = Math.min(1, (now - t0) / dur);
    place(1 - (1 - t) ** 3);
    if (t < 1) svg.dataset.raf = requestAnimationFrame(step);
  };
  svg.dataset.raf = requestAnimationFrame(step);
}

/** Legend under the map, from the zones actually in use. */
export function legendHtml(locations, { money }) {
  const z = locations[0].deliveryZones;
  return `<ul class="legend" role="list">
    <li><span class="legend__sw legend__sw--kitchen" aria-hidden="true"></span>Kitchen</li>
    ${z.map((x, i) => `<li><span class="legend__sw legend__sw--z${i + 1}" aria-hidden="true"></span>${esc(x.label)} <span class="legend__m">${x.etaMin}–${x.etaMax} min · ${money(x.fee)}</span></li>`).join('')}
    <li><span class="legend__sw legend__sw--out" aria-hidden="true"></span>Not yet</li>
  </ul>`;
}
