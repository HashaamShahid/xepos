// The Artisan (FOS069) drawings: product photographs, the drawn street plan, the cake preview
// on the cake builder and the hand-drawn strike through sold-out bakes on the board.
import { esc } from '../../../../shared/js/format.js';

/** Product photographs from menu.json → photo. Cards hide them from screen readers; large (modal, product page) describes them. */
export function renderMedia(product, _art, { large = false, sizes } = {}) {
  const ph = product.photo;
  if (!ph) return `<div class="media-fallback" aria-hidden="true">${esc(product.name.charAt(0))}</div>`;
  const set = ph.widths.map((w) => `${ph.src}-${w}.webp ${w}w`).join(', ');
  const sz = sizes || (large ? '(max-width: 719px) 100vw, 560px' : '(max-width: 719px) 50vw, 320px');
  return `<img class="photo" src="${esc(ph.src)}-800.webp" srcset="${esc(set)}" sizes="${sz}" width="${ph.width}" height="${ph.height}" alt="${large ? esc(ph.alt) : ''}" loading="lazy" decoding="async">`;
}

/** A pencil strike with a little wobble, different for every bake (seeded by its id). */
export function strikeSvg(seed) {
  let h = 0; for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const r = (n) => ((h = (h * 1103515245 + 12345) >>> 0) % n);
  const y1 = 9 + r(4); const y2 = 7 + r(5);
  return `<svg class="strike" viewBox="0 0 200 20" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M2 ${y1} C 50 ${y1 - 3 + r(4)}, 120 ${y2 + 3 - r(5)}, 198 ${y2}"/></svg>`;
}

/** Side view of the cake as it is built: tiers, sponge and filling layers, finish and toppings. */
export function cakeSvg({ size, tiers, sponge, filling, finish, toppings = [], message = '' }) {
  const W = 320; const base = 214;
  const tiersList = [{ w: size.width, h: 92 }];
  if (tiers === '2') tiersList.push({ w: Math.min(140, size.width - 50), h: 70 });
  const cream = '#FBF3E2';
  let y = base; let out = '';
  tiersList.forEach((t, i) => {
    const x = (W - t.w) / 2; const top = y - t.h;
    if (finish === 'naked') {
      // sponge layers with filling between, a thin scrape of buttercream over the top
      const layers = 3; const fh = 7; const sh = (t.h - fh * (layers - 1)) / layers;
      for (let l = 0; l < layers; l++) {
        const ly = top + l * (sh + fh);
        out += `<rect x="${x}" y="${ly}" width="${t.w}" height="${sh}" fill="${sponge.color}"/>`;
        if (l < layers - 1) out += `<rect x="${x}" y="${ly + sh}" width="${t.w}" height="${fh}" fill="${filling.color}"/>`;
      }
      out += `<rect x="${x}" y="${top}" width="${t.w}" height="${t.h}" fill="${cream}" opacity=".32"/>`;
      out += `<rect x="${x - 1}" y="${top - 4}" width="${t.w + 2}" height="7" rx="3.5" fill="${cream}"/>`;
    } else {
      out += `<rect x="${x}" y="${top}" width="${t.w}" height="${t.h}" rx="4" fill="${cream}" stroke="#E7DCC5" stroke-width="1.5"/>`;
      // a cut slice on the front so the inside shows
      const sx = x + t.w * 0.62; const sw = Math.min(34, t.w * 0.2);
      const fh = 6; const sh = (t.h - 12 - fh * 2) / 3;
      for (let l = 0; l < 3; l++) {
        const ly = top + 6 + l * (sh + fh);
        out += `<rect x="${sx}" y="${ly}" width="${sw}" height="${sh}" fill="${sponge.color}"/>`;
        if (l < 2) out += `<rect x="${sx}" y="${ly + sh}" width="${sw}" height="${fh}" fill="${filling.color}"/>`;
      }
      if (finish === 'drip') {
        let d = `M${x} ${top + 6} L${x} ${top + 2} Q${x} ${top} ${x + 4} ${top} L${x + t.w - 4} ${top} Q${x + t.w} ${top} ${x + t.w} ${top + 2} L${x + t.w} ${top + 10}`;
        const drips = Math.round(t.w / 22);
        for (let k = drips; k >= 0; k--) {
          const dx = x + (t.w / drips) * k; const len = 10 + ((k * 37 + i * 11) % 26);
          d += ` L${dx + 4} ${top + 10} Q${dx} ${top + len} ${dx - 4} ${top + 10}`;
        }
        out += `<path d="${d} Z" fill="#3A2418"/>`;
      }
    }
    y = top;
  });
  // toppings sit on the top tier
  const top = tiersList.at(-1); const tx = (W - top.w) / 2;
  const has = (id) => toppings.includes(id);
  if (has('candles')) for (let k = 0; k < 5; k++) { const cx = tx + top.w * (0.2 + k * 0.15); out += `<rect x="${cx - 2}" y="${y - 26}" width="4" height="24" fill="${k % 2 ? '#2D4F86' : '#C99A4B'}"/><path d="M${cx} ${y - 36} q5 6 0 9 q-5 -3 0 -9" fill="#F2A33A"/>`; }
  if (has('berries')) for (let k = 0; k < 9; k++) { const cx = tx + 10 + ((top.w - 20) / 8) * k; out += `<circle cx="${cx}" cy="${y - 5 - (k % 2) * 4}" r="${5 + (k % 3)}" fill="${['#9C1B2E', '#3B2A5C', '#C2283A'][k % 3]}"/>`; }
  if (has('flowers')) {
    const fx = tx + top.w * 0.78;
    [[0, 0, '#E9A3B5'], [-16, 6, '#FFFFFF'], [14, 7, '#F3C6CF'], [-4, 10, '#7D9A6B']].forEach(([dx, dy, c], k) => {
      out += k === 3 ? `<ellipse cx="${fx + dx - 18}" cy="${y - 2 + dy}" rx="12" ry="5" fill="${c}" transform="rotate(-18 ${fx + dx - 18} ${y - 2 + dy})"/>` : `<circle cx="${fx + dx}" cy="${y - 10 + dy}" r="11" fill="${c}" stroke="#D88A9E" stroke-width="1"/><circle cx="${fx + dx}" cy="${y - 10 + dy}" r="3.5" fill="#E7C46A"/>`;
    });
  }
  const plaque = message ? `<g transform="translate(${W / 2} ${base + 30})"><rect x="-110" y="-13" width="220" height="26" rx="13" fill="#FFFFFF" stroke="#2E2118" stroke-width="1.2"/><text text-anchor="middle" y="5" font-family="Gloock, Georgia, serif" font-size="14" fill="#2E2118">${esc(message.length > 28 ? `${message.slice(0, 27)}…` : message)}</text></g>` : '';
  const label = `${size.label} ${tiers === '2' ? 'two-tier ' : ''}${sponge.label.toLowerCase()} cake with ${filling.label.toLowerCase()}, ${finish} finish${toppings.length ? `, topped with ${toppings.join(' and ')}` : ''}${message ? `, with “${message}” piped on top` : ''}`;
  return `<svg viewBox="0 0 ${W} 260" role="img" aria-label="${esc(label)}">
    <ellipse cx="${W / 2}" cy="${base + 4}" rx="${Math.max(size.width, 150) / 2 + 26}" ry="9" fill="#2E2118" opacity=".12"/>
    <rect x="${W / 2 - size.width / 2 - 18}" y="${base}" width="${size.width + 36}" height="6" rx="3" fill="#B9B3A6"/>
    ${out}${plaque}</svg>`;
}

/** Drawn street plan of Fossgate: the River Foss, Fossgate and Walmgate, Pavement and a pin. */
export function mapArt(loc) {
  return `<svg viewBox="0 0 600 450" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Street plan showing ${esc(loc.address[0])}, beside Foss Bridge">
    <rect width="600" height="450" fill="#E4DFD3"/>
    <g fill="#2D4F86" opacity=".08">${Array.from({ length: 16 }, (_, i) => `<rect x="${i * 40}" y="0" width="5" height="450"/>`).join('')}</g>
    <path d="M610 250 C520 230 470 300 400 320 S250 330 180 420 L160 470 L200 470 C260 380 320 370 410 350 S540 280 610 290Z" fill="#A9BAD3"/>
    <g fill="none" stroke="#F8F7F3" stroke-linecap="round">
      <path d="M90 -20 C150 90 230 180 300 260 S400 400 430 470" stroke-width="28"/>
      <path d="M-20 120 C80 110 160 105 240 60" stroke-width="18"/>
      <path d="M-20 300 L250 230" stroke-width="14"/>
      <path d="M470 -20 C430 120 420 200 470 330" stroke-width="16"/>
    </g>
    <g font-family="DM Mono, monospace" font-size="12" letter-spacing="2" fill="#5B4636">
      <text transform="translate(176 140) rotate(50)">FOSSGATE</text>
      <text transform="translate(338 362) rotate(62)">WALMGATE</text>
      <text x="22" y="100">PAVEMENT</text>
      <text transform="translate(452 70) rotate(98)">PICCADILLY</text>
      <text x="470" y="318" fill="#2D4F86">RIVER FOSS</text>
    </g>
    <g transform="translate(268 222)">
      <circle r="30" fill="#2D4F86" fill-opacity=".14"/>
      <path d="M0 14 C-16 -2 -16 -22 0 -26 C16 -22 16 -2 0 14Z" fill="#2D4F86" stroke="#2E2118" stroke-width="2.5"/>
      <circle cy="-11" r="5" fill="#F8F7F3"/>
      <rect x="-150" y="-40" width="128" height="28" rx="4" fill="#F8F7F3" stroke="#2E2118" stroke-width="1.5"/>
      <text x="-86" y="-21" text-anchor="middle" font-family="Gloock, Georgia, serif" font-size="15" fill="#2E2118">The Artisan</text>
    </g></svg>`;
}
