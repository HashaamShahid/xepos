// Smash District product artwork: flat, thick-outlined SVG illustrations drawn from menu data.
// Burgers are built from their layer list, so customising a burger redraws it live.
// Replace with photography by setting product.image in menu.json.
const INK = '#121212';
const SW = 4; // outline weight
const C = {
  bun: '#F2A93B', bunShade: '#D9862A', seed: '#FFF3D6', cheese: '#FFC61A', patty: '#5A2E1B', pattyEdge: '#3B1C10',
  plant: '#4E3A22', lettuce: '#7DBB3C', tomato: '#E5322D', onion: '#F3E6F0', pickle: '#9CB83A', bacon: '#C2412F',
  sauce: '#F08A3C', chicken: '#E9A23B', halloumi: '#F5E7C4', jalapeno: '#3F8F2F', honey: '#F7B733', slaw: '#F4F0DC', crispy: '#C8792A', hashbrown: '#E0A848'
};

const LAYER_H = {
  'bun-top': 54, sauce: 7, lettuce: 12, tomato: 12, onion: 8, pickles: 9, cheese: 9, patty: 20, 'plant-patty': 20,
  bacon: 11, jalapeno: 9, 'crispy-onion': 11, chicken: 28, halloumi: 16, honey: 6, slaw: 13, hashbrown: 16, 'bun-bottom': 24
};

const wave = (x, y, w, amp, n) => {
  let d = `M${x} ${y}`; const step = w / n;
  for (let i = 0; i < n; i++) d += ` q${step / 2} ${i % 2 ? amp : -amp} ${step} 0`;
  return d;
};
const lacy = (x, y, w, h) => { // jagged smash-burger edge
  let top = `M${x + 6} ${y}`; const n = 14; const s = w / n;
  for (let i = 0; i <= n; i++) top += ` L${x + i * s} ${y + (i % 2 ? 3 : -1)}`;
  return `${top} L${x + w + 8} ${y + h / 2} L${x + w} ${y + h} L${x} ${y + h} L${x - 8} ${y + h / 2} Z`;
};

function layer(name, y, i) {
  const x = 30; const w = 200; const h = LAYER_H[name] || 10; const o = `stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"`;
  switch (name) {
    case 'bun-top': return `<path d="M${x} ${y + h} C${x} ${y + 8} ${x + w * .2} ${y} ${x + w / 2} ${y} C${x + w * .8} ${y} ${x + w} ${y + 8} ${x + w} ${y + h} Z" fill="${C.bun}" ${o}/>
      <path d="M${x + 22} ${y + h - 10} C${x + 40} ${y + h - 4} ${x + w - 40} ${y + h - 4} ${x + w - 22} ${y + h - 10}" fill="none" stroke="${C.bunShade}" stroke-width="5" stroke-linecap="round"/>
      ${[[64, 18], [96, 10], [130, 15], [162, 9], [190, 20], [112, 28], [150, 30], [80, 32]].map(([sx, sy]) => `<ellipse cx="${sx}" cy="${y + sy}" rx="5" ry="2.6" transform="rotate(${(sx % 3 - 1) * 25} ${sx} ${y + sy})" fill="${C.seed}"/>`).join('')}`;
    case 'bun-bottom': return `<path d="M${x + 4} ${y} H${x + w - 4} V${y + h - 8} Q${x + w - 4} ${y + h} ${x + w - 14} ${y + h} H${x + 14} Q${x + 4} ${y + h} ${x + 4} ${y + h - 8} Z" fill="${C.bun}" ${o}/>`;
    case 'patty': case 'plant-patty': return `<path d="${lacy(x - 4, y, w + 8, h)}" fill="${name === 'patty' ? C.patty : C.plant}" ${o}/>
      <path d="M${x + 20} ${y + 7} h18 M${x + 70} ${y + 12} h26 M${x + 130} ${y + 7} h14 M${x + 165} ${y + 12} h12" stroke="${C.pattyEdge}" stroke-width="3" stroke-linecap="round"/>`;
    case 'cheese': return `<path d="M${x - 6} ${y} H${x + w + 6} V${y + h} H${x + 172} l-9 ${i % 2 ? 14 : 11} -9 -${i % 2 ? 14 : 11} H${x + 64} l-8 ${i % 2 ? 9 : 15} -8 -${i % 2 ? 9 : 15} H${x - 6} Z" fill="${C.cheese}" ${o}/>`;
    case 'lettuce': return `<path d="${wave(x - 8, y + h / 2, w + 16, 6, 12)} L${x + w + 8} ${y + h} H${x - 8} Z" fill="${C.lettuce}" ${o}/>`;
    case 'slaw': return `<path d="${wave(x - 2, y + 4, w + 4, 4, 14)} L${x + w + 2} ${y + h} H${x - 2} Z" fill="${C.slaw}" ${o}/><path d="M${x + 30} ${y + 8} l10 2 M${x + 90} ${y + 9} l12 -2 M${x + 150} ${y + 8} l9 3" stroke="#7B4BA0" stroke-width="3" stroke-linecap="round"/>`;
    case 'tomato': return `<rect x="${x + 4}" y="${y}" width="${w / 2 - 6}" height="${h}" rx="6" fill="${C.tomato}" ${o}/><rect x="${x + w / 2 + 2}" y="${y}" width="${w / 2 - 6}" height="${h}" rx="6" fill="${C.tomato}" ${o}/>`;
    case 'onion': return `<rect x="${x + 8}" y="${y}" width="${w - 16}" height="${h}" rx="4" fill="${C.onion}" ${o}/>`;
    case 'pickles': return [0, 1, 2, 3].map((k) => `<ellipse cx="${x + 30 + k * 47}" cy="${y + h / 2}" rx="22" ry="${h / 2}" fill="${C.pickle}" ${o}/>`).join('');
    case 'jalapeno': return [0, 1, 2, 3, 4].map((k) => `<circle cx="${x + 22 + k * 39}" cy="${y + h / 2}" r="${h / 2 + 1}" fill="${C.jalapeno}" ${o}/>`).join('');
    case 'bacon': {
      const step = (w + 20) / 8; let back = '';
      for (let k = 0; k < 8; k++) back += ` q${-step / 2} ${k % 2 ? -4 : 4} ${-step} 0`;
      return `<path d="${wave(x - 10, y + 3, w + 20, 4, 8)} L${x + w + 10} ${y + h}${back} Z" fill="${C.bacon}" ${o}/>`;
    }
    case 'crispy-onion': return `<path d="${wave(x, y + h, w, 7, 16)} Z" fill="${C.crispy}" ${o}/>`;
    case 'sauce': return `<path d="M${x + 6} ${y} H${x + w - 6} V${y + 2} q-10 ${h + 4} -20 0 q-14 ${h} -30 0 H${x + 70} q-12 ${h + 5} -24 0 H${x + 6} Z" fill="${C.sauce}" ${o}/>`;
    case 'honey': return `<path d="M${x + 10} ${y} H${x + w - 10} V${y + 2} q-8 ${h + 6} -16 0 H${x + 60} q-8 ${h + 8} -16 0 H${x + 10} Z" fill="${C.honey}" ${o}/>`;
    case 'chicken': return `<path d="M${x - 10} ${y + 8} q8 -12 30 -6 q14 -6 30 0 q16 -7 34 -1 q18 -6 34 0 q18 -7 36 1 q22 -5 34 8 q8 10 0 20 q-16 12 -40 6 q-16 6 -34 0 q-18 6 -36 0 q-18 6 -34 0 q-22 8 -44 -4 q-14 -10 -10 -24 Z" fill="${C.chicken}" ${o}/>`;
    case 'halloumi': return `<rect x="${x - 2}" y="${y}" width="${w + 4}" height="${h}" rx="5" fill="${C.halloumi}" ${o}/><path d="M${x + 30} ${y + 4} l14 8 M${x + 80} ${y + 4} l14 8 M${x + 130} ${y + 4} l14 8 M${x + 172} ${y + 4} l14 8" stroke="#B98A4A" stroke-width="4" stroke-linecap="round"/>`;
    case 'hashbrown': return `<rect x="${x + 16}" y="${y}" width="${w - 32}" height="${h}" rx="8" fill="${C.hashbrown}" ${o}/>`;
    default: return '';
  }
}

export function burgerSvg(layers, { title = '', animate = false, minH = 200 } = {}) {
  // Draw bottom-up so upper layers overlap lower ones like a real stack.
  const heights = layers.map((l) => (LAYER_H[l] || 10) - 3);
  const total = heights.reduce((a, b) => a + b, 0) + 3;
  const H = Math.max(minH, total + 40);
  let y = H - 20 - total;
  const placed = layers.map((l, i) => { const out = { l, y, i }; y += heights[i]; return out; });
  const body = placed.reverse().map(({ l, y: ly, i }) =>
    `<g class="lyr${animate ? ' lyr--drop' : ''}" data-l="${l}" style="--i:${layers.length - i}">${layer(l, ly, i)}</g>`).join('');
  return `<svg class="art art--burger" viewBox="0 0 260 ${H}" role="img" aria-label="${title}"><ellipse cx="130" cy="${H - 14}" rx="118" ry="9" fill="rgba(0,0,0,.16)"/>${body}</svg>`;
}

const wrap = (inner, label, vb = '0 0 260 220') => `<svg class="art" viewBox="${vb}" role="img" aria-label="${label}">${inner}</svg>`;
const o = `stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"`;
const shadow = '<ellipse cx="130" cy="204" rx="100" ry="8" fill="rgba(0,0,0,.16)"/>';

function friesSvg(label, tone) {
  const fry = tone === 'seasoned' ? '#E58A35' : '#FFD25A';
  const sticks = [[78, 40, -8], [96, 26, -3], [114, 34, 2], [132, 20, 6], [150, 30, 10], [168, 44, 14], [104, 50, -12], [142, 46, 8]]
    .map(([x, y, r]) => `<rect x="${x}" y="${y}" width="16" height="96" rx="3" fill="${fry}" ${o} transform="rotate(${r} ${x + 8} ${y + 96})"/>`).join('');
  return wrap(`${shadow}${sticks}<path d="M66 96 H194 L180 200 H80 Z" fill="#E5322D" ${o}/><path d="M66 96 Q130 130 194 96" fill="#C42722" ${o}/><text x="130" y="168" text-anchor="middle" font-family="Big Shoulders Display, Impact, sans-serif" font-weight="900" font-size="30" fill="#FFC61A">SD</text>`, label);
}
function loadedSvg(label, tone) {
  const fries = Array.from({ length: 12 }, (_, k) => `<rect x="${44 + k * 14}" y="${78 + (k % 3) * 8}" width="14" height="70" rx="3" fill="#FFD25A" ${o} transform="rotate(${(k % 5 - 2) * 14} ${51 + k * 14} 140)"/>`).join('');
  const topping = tone === 'cheese' ? '' : `<path d="M70 104 h24 M120 96 h20 M164 106 h18" stroke="#5A2E1B" stroke-width="9" stroke-linecap="round"/>${[[90, 92], [150, 90], [182, 98], [110, 110]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6" fill="#3F8F2F" ${o}/>`).join('')}<path d="M60 116 q20 -14 40 0 t40 0 t40 0 t36 0" fill="none" stroke="#F08A3C" stroke-width="5" stroke-linecap="round"/>`;
  return wrap(`${shadow}${fries}<path d="M48 108 q30 -22 54 -2 q22 -20 46 0 q24 -18 56 4 q10 10 -4 14 H52 q-14 -4 -4 -16Z" fill="#FFC61A" ${o}/>${topping}<path d="M30 130 H230 L212 196 H48 Z" fill="#121212" ${o}/><path d="M30 130 H230" stroke="#FFC61A" stroke-width="5"/>`, label);
}
function shakeSvg(label, tone) {
  return wrap(`${shadow}<path d="M158 14 L136 70" stroke="${INK}" stroke-width="12" stroke-linecap="round"/><path d="M158 14 L136 70" stroke="#E5322D" stroke-width="6" stroke-linecap="round"/>
    <path d="M80 70 q0 -26 26 -26 q8 -18 26 -12 q18 -8 28 10 q24 2 22 28 Z" fill="#FFF8EC" ${o}/>
    <path d="M74 70 H186 L170 200 H90 Z" fill="${tone}" ${o}/><path d="M78 100 H182" stroke="${INK}" stroke-width="${SW}"/><path d="M84 112 H176 L172 140 H88 Z" fill="#FFF8EC" ${o}/><text x="130" y="134" text-anchor="middle" font-family="Big Shoulders Display, Impact, sans-serif" font-weight="900" font-size="22" fill="#121212">SHAKE</text>`, label);
}
function canSvg(label, tone) {
  return wrap(`${shadow}<rect x="88" y="34" width="84" height="166" rx="14" fill="${tone}" ${o}/><path d="M92 50 H168 M92 184 H168" stroke="#E8E8E8" stroke-width="6"/><rect x="88" y="34" width="84" height="166" rx="14" fill="none" ${o}/><path d="M104 120 q26 -40 52 0 q-26 40 -52 0Z" fill="#FFC61A" ${o}/>`, label);
}
function cupSvg(label, tone) {
  return wrap(`${shadow}<path d="M150 8 L138 52" stroke="${INK}" stroke-width="10" stroke-linecap="round"/><rect x="76" y="48" width="108" height="16" rx="6" fill="#fff" ${o}/><path d="M82 64 H178 L164 200 H96 Z" fill="${tone}" ${o}/><circle cx="130" cy="128" r="22" fill="#fff" ${o}/><path d="M130 112 v32 M114 128 h32" stroke="#7DBB3C" stroke-width="5" stroke-linecap="round"/>`, label);
}
function bottleSvg(label, tone) {
  return wrap(`${shadow}<rect x="114" y="18" width="32" height="22" rx="4" fill="#3E7FBF" ${o}/><path d="M110 40 H150 V62 Q176 76 176 104 V188 Q176 200 164 200 H96 Q84 200 84 188 V104 Q84 76 110 62 Z" fill="${tone}" ${o}/><rect x="84" y="120" width="92" height="40" fill="#fff" ${o}/>`, label);
}
function dipSvg(label, tone) {
  return wrap(`${shadow}<path d="M70 96 H190 L178 196 H82 Z" fill="#fff" ${o}/><ellipse cx="130" cy="96" rx="60" ry="16" fill="${tone}" ${o}/><path d="M100 92 q14 -14 30 -4 q14 -14 30 2" fill="none" stroke="rgba(0,0,0,.25)" stroke-width="4" stroke-linecap="round"/>`, label);
}
function ringsSvg(label) {
  return wrap(`${shadow}${[[94, 150], [166, 150], [130, 112], [100, 78], [160, 74]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="40" fill="#E9A23B" ${o}/><circle cx="${x}" cy="${y}" r="20" fill="#F7F5EE" ${o}/>`).join('')}`, label);
}
function tendersSvg(label) {
  return wrap(`${shadow}<path d="M40 130 H220 L204 196 H56 Z" fill="#F7F5EE" ${o}/><path d="M48 160 H212" stroke="#E5322D" stroke-width="10"/>${[[70, -24], [112, -8], [150, 8], [186, 22]].map(([x, r]) => `<path d="M${x - 16} 140 q-6 -50 10 -96 q12 -14 24 0 q14 46 4 96 Z" fill="#E9A23B" ${o} transform="rotate(${r} ${x} 140)"/>`).join('')}<path d="M40 130 H220" stroke="${INK}" stroke-width="${SW}"/>`, label);
}
function bitesSvg(label) {
  return wrap(`${shadow}<path d="M40 150 H220 L204 196 H56 Z" fill="#121212" ${o}/>${[[80, 130], [130, 122], [180, 132], [104, 94], [156, 92]].map(([x, y]) => `<rect x="${x - 26}" y="${y - 24}" width="52" height="48" rx="14" fill="#E9A23B" ${o}/><path d="M${x - 12} ${y - 6} h6 M${x + 4} ${y + 6} h6" stroke="#B5651D" stroke-width="4" stroke-linecap="round"/>`).join('')}`, label);
}
function boxSvg(label) {
  return wrap(`${shadow}<path d="M24 88 H236 V196 H24 Z" fill="#121212" ${o}/><path d="M24 88 L52 40 H208 L236 88" fill="#2A2A2A" ${o}/><text x="130" y="150" text-anchor="middle" font-family="Big Shoulders Display, Impact, sans-serif" font-weight="900" font-size="40" fill="#FFC61A">FAMILY BOX</text><text x="130" y="178" text-anchor="middle" font-family="Schibsted Grotesk, sans-serif" font-weight="700" font-size="14" fill="#F7F5EE">4 BURGERS · 2 SIDES · 4 DRINKS</text>`, label);
}

function mealSvg(layers, label) {
  const burger = burgerSvg(layers).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
  const H = Math.max(200, layers.reduce((a, l) => a + (LAYER_H[l] || 10) - 3, 0) + 43);
  return `<svg class="art art--meal" viewBox="0 0 400 ${H}" role="img" aria-label="${label}">
    <g transform="translate(236 ${H - 142}) scale(.62)">${friesSvg('', '').replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '')}</g>
    <g transform="translate(-10 ${H - 138}) scale(.6)">${canSvg('', '#B3261E').replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '')}</g>
    <g transform="translate(70 0)">${burger}</g></svg>`;
}

/** renderMedia contract for the shared ordering module. */
export function renderMedia(product, art, { large = false } = {}) {
  if (product.image) return `<img src="${product.image}" alt="${product.imageAlt || product.name}" loading="lazy" decoding="async">`;
  const a = art || product.art || {};
  const label = product.name.replace(/"/g, '');
  switch (a.type) {
    case 'burger': return burgerSvg(a.layers, { title: label, minH: large ? 230 : 150 });
    case 'meal': return mealSvg(a.layers, label);
    case 'fries': return friesSvg(label, a.tone);
    case 'loaded': return loadedSvg(label, a.tone);
    case 'shake': return shakeSvg(label, a.tone);
    case 'can': return canSvg(label, a.tone);
    case 'cup': return cupSvg(label, a.tone);
    case 'bottle': return bottleSvg(label, a.tone);
    case 'dip': return dipSvg(label, a.tone);
    case 'rings': return ringsSvg(label);
    case 'tenders': return tendersSvg(label);
    case 'bites': return bitesSvg(label);
    case 'box': return boxSvg(label);
    default: return `<div class="media-fallback" aria-hidden="true">${label.charAt(0)}</div>`;
  }
}
