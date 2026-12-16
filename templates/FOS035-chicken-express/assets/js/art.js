// Chicken Express product artwork: chunky sticker illustrations with a fried-crumb outline,
// drawn from menu data. Options change the drawing: hot pieces turn red, sauces glaze the
// wings, a burger "made a box" gets fries and a drink, and peri heat darkens the grill.
// Replace with photography by setting product.image in menu.json.
const INK = '#2B1A10';
const SW = 4.5;
const o = `stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round" stroke-linecap="round"`;
const C = {
  crumb: '#DC8C2C', crumbLt: '#F4B655', crumbDk: '#A85A17', hot: '#B9411A', hotLt: '#DE6A2C',
  orange: '#FF6A13', lime: '#C6F432', cream: '#FFF4E2', paper: '#FFFFFF', bun: '#E9A23F', bunShade: '#C97F25',
  lettuce: '#7CBF3A', cheese: '#FFC92E', mayo: '#FFF6DC', bone: '#FFF3DE'
};
const SAUCE = { plain: null, buffalo: '#E2541C', bbq: '#7A2E12', honey: '#F2A319', lemon: '#E8D35A', inferno: '#B3130E', masala: '#C2541C' };
const DRINK = { cola: '#5B1A16', diet: '#C9CDD2', orange: '#F07A18', lemonade: '#E3EDB5', water: '#BFE3F2', shake: '#6A3A22', apple: '#F3C34A' };
const SIDE = { fries: 'fries', spicy: 'spicy', rice: '#E9A83A', slaw: '#F4F0DC', beans: '#C2531F', corn: '#F7CE3E', mac: '#F6C445' };

const wrap = (inner, label, vb = '0 0 260 220', cls = '') =>
  `<svg class="art${cls ? ` art--${cls}` : ''}" viewBox="${vb}" role="img" aria-label="${label}">${inner}</svg>`;
const strip = (svg) => svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
const shadow = (cx = 130, cy = 204, rx = 96) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="10" fill="rgba(43,26,16,.14)"/>`;
const tagsOf = (a) => a?.layers || [];
const count = (tags, t) => tags.filter((x) => x === t).length;
const lastTag = (tags, prefix) => [...tags].reverse().find((t) => t.startsWith(prefix))?.slice(prefix.length);

/** A craggy fried-coating outline around an ellipse: the bumps are what make it read as "fried". */
function crag(cx, cy, rx, ry, seed = 1, n = 20, rough = 0.11) {
  let d = '';
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    const k = 1 + ((((i * 7 + seed * 13) % 5) / 4) - 0.5) * rough * 2;
    d += `${i ? ' L' : 'M'}${(cx + Math.cos(t) * rx * k).toFixed(1)} ${(cy + Math.sin(t) * ry * k).toFixed(1)}`;
  }
  return `${d}Z`;
}
const flecks = (cx, cy, rx, ry, seed, col) => Array.from({ length: 5 }, (_, i) => {
  const t = (i * 2.4 + seed) % (Math.PI * 2); const r = 0.25 + ((i * 37 + seed * 11) % 50) / 100;
  return `<path d="M${(cx + Math.cos(t) * rx * r).toFixed(1)} ${(cy + Math.sin(t) * ry * r).toFixed(1)} l5 2" stroke="${col}" stroke-width="3.5" stroke-linecap="round"/>`;
}).join('');
const star = (cx, cy, r1, r2, n = 14) => {
  let d = '';
  for (let i = 0; i < n * 2; i++) { const t = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2; const r = i % 2 ? r2 : r1; d += `${i ? 'L' : 'M'}${(cx + Math.cos(t) * r).toFixed(1)} ${(cy + Math.sin(t) * r).toFixed(1)}`; }
  return `${d}Z`;
};

/* ---------- chicken pieces ---------- */
function drumstick(x, y, rot, hot, s = 1, seed = 1) {
  const fill = hot ? C.hot : C.crumb; const lt = hot ? C.hotLt : C.crumbLt;
  return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})">
    <path d="M14 -2 L50 -4" stroke="${INK}" stroke-width="17" stroke-linecap="round"/><path d="M14 -2 L50 -4" stroke="${C.bone}" stroke-width="8" stroke-linecap="round"/>
    <circle cx="54" cy="-10" r="7" fill="${C.bone}" ${o}/><circle cx="55" cy="3" r="7" fill="${C.bone}" ${o}/>
    <path d="${crag(-8, 0, 34, 26, seed)}" fill="${fill}" ${o}/>
    <path d="M-26 -10 q10 -10 26 -8" fill="none" stroke="${lt}" stroke-width="5" stroke-linecap="round"/>${flecks(-8, 2, 28, 20, seed, hot ? '#7E2A10' : C.crumbDk)}</g>`;
}
function thigh(x, y, rot, hot, s = 1, seed = 2) {
  return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})"><path d="${crag(0, 0, 38, 28, seed, 22, 0.14)}" fill="${hot ? C.hot : C.crumb}" ${o}/>
    <path d="M-22 -12 q14 -10 30 -6" fill="none" stroke="${hot ? C.hotLt : C.crumbLt}" stroke-width="5" stroke-linecap="round"/>${flecks(0, 2, 30, 20, seed, hot ? '#7E2A10' : C.crumbDk)}</g>`;
}
function wing(x, y, rot, glaze, s = 1) {
  return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})">
    <path d="M-30 -4 Q-16 -24 2 -12 Q20 -24 34 -6 Q26 14 6 8 Q-12 18 -30 -4Z" fill="${C.crumb}" ${o}/>
    ${glaze ? `<path d="M-24 -4 Q-14 -18 2 -8 Q18 -18 28 -5 Q22 8 6 4 Q-10 12 -24 -4Z" fill="${glaze}" opacity=".92"/><path d="M-16 -10 q8 -6 14 -2" stroke="rgba(255,255,255,.55)" stroke-width="3.5" fill="none" stroke-linecap="round"/>` : `<path d="M-18 -8 q8 -8 18 -4" stroke="${C.crumbLt}" stroke-width="4" fill="none" stroke-linecap="round"/>`}</g>`;
}
function stripPiece(x, y, rot, hot, s = 1, seed = 3) {
  return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})"><path d="${crag(0, 0, 13, 44, seed, 18, 0.13)}" fill="${hot ? C.hot : C.crumb}" ${o}/>
    <path d="M-4 -30 q-4 14 -2 30" stroke="${hot ? C.hotLt : C.crumbLt}" stroke-width="4" fill="none" stroke-linecap="round"/></g>`;
}
const bite = (x, y, r, seed, fill = C.crumb) => `<path d="${crag(x, y, r, r * 0.86, seed, 12, 0.16)}" fill="${fill}" ${o}/>`;

/* ---------- containers ---------- */
function bucketSvg(a, tags, label) {
  const hot = count(tags, 'ph') + count(tags, 'sh'); const total = count(tags, 'po') + count(tags, 'so') + hot;
  const isHot = (i) => (total ? i < Math.round((hot / total) * 5) : i % 2 === 1);
  const n = a.pieces || a.strips || a.wings;
  const unit = a.pieces ? 'PC' : a.strips ? 'STRIPS' : 'WINGS';
  const glaze = SAUCE[lastTag(tags, 's-')] || (a.wings ? SAUCE.buffalo : null);
  let peek = '';
  if (a.wings && !a.pieces) peek = [[90, 78, -20], [128, 70, 8], [168, 80, 24], [110, 88, 30], [150, 90, -14]].map(([x, y, r]) => wing(x, y, r, glaze, 0.9)).join('');
  else if (a.strips && !a.pieces) peek = [[96, 70, -18], [122, 62, -4], [146, 64, 8], [168, 72, 20]].map(([x, y, r], i) => stripPiece(x, y, r, isHot(i), 0.85, i + 2)).join('');
  else peek = [drumstick(92, 78, -125, isHot(0), 0.72, 1), thigh(130, 70, 6, isHot(1), 0.78, 3), drumstick(170, 80, -55, isHot(2), 0.72, 4), thigh(108, 92, -16, isHot(3), 0.7, 5), thigh(154, 94, 14, isHot(4), 0.7, 6)].join('')
    + (a.wings ? wing(70, 92, -30, glaze, 0.75) : '') + (a.strips ? stripPiece(192, 84, 26, false, 0.7) : '');
  const slices = Array.from({ length: 7 }, (_, i) => {
    const t0 = 62 + (136 * i) / 7; const t1 = 62 + (136 * (i + 1)) / 7; const b0 = 76 + (108 * i) / 7; const b1 = 76 + (108 * (i + 1)) / 7;
    return `<path d="M${t0} 100 L${t1} 100 L${b1} 204 L${b0} 204Z" fill="${i % 2 ? C.cream : C.orange}"/>`;
  }).join('');
  return wrap(`${shadow(130, 208, 80)}${peek}${slices}<path d="M62 100 L198 100 L184 204 L76 204Z" fill="none" ${o}/>
    <rect x="54" y="90" width="152" height="16" rx="5" fill="${C.cream}" ${o}/>
    <path d="${star(198, 168, 34, 27)}" fill="${C.lime}" ${o}/>
    <text x="198" y="170" text-anchor="middle" font-family="Kanit, Impact, sans-serif" font-style="italic" font-weight="900" font-size="${n > 9 ? 25 : 28}" fill="${INK}">${n}</text>
    <text x="198" y="186" text-anchor="middle" font-family="Kanit, Impact, sans-serif" font-weight="800" font-size="${unit === 'PC' ? 12 : 9}" fill="${INK}">${unit}</text>`, label, '0 0 260 220', 'bucket');
}

function trayItems(main, n, tags) {
  const hot = lastTag(tags, 'g-') === 'hot';
  const glaze = SAUCE[lastTag(tags, 's-')] || SAUCE.buffalo;
  switch (main) {
    case 'pieces': return [drumstick(84, 104, -150, hot, 0.78, 2), thigh(124, 112, 4, hot, 0.8, 4), n > 2 ? drumstick(100, 128, -170, hot, 0.72, 6) : ''].join('');
    case 'strips': return [0, 1, 2, 3].map((i) => stripPiece(78 + i * 20, 112, -70 + i * 6, hot, 0.72, i + 1)).join('');
    case 'wings': return [[78, 108, -12], [112, 102, 10], [92, 128, 20], [128, 126, -8]].map(([x, y, r]) => wing(x, y, r, glaze, 0.8)).join('');
    case 'burger': return `<g transform="translate(58 62) scale(.5)">${strip(burgerSvg(['bun-top', 'mayo', 'lettuce', 'fillet', 'bun-bottom']))}</g>`;
    case 'mix': return drumstick(88, 108, -150, hot, 0.72, 2) + wing(124, 108, 10, null, 0.72) + wing(104, 130, -16, null, 0.72);
    case 'kids': return [bite(84, 118, 12, 1), bite(104, 112, 11, 2), bite(96, 132, 12, 3), stripPiece(128, 116, -70, false, 0.6)].join('');
    case 'brunch': return [hashSvgInner(70, 110, 0.6), stripPiece(122, 114, -70, false, 0.68, 2), stripPiece(124, 132, -76, false, 0.68, 4), `<path d="M108 98 q10 -4 18 2 q8 6 16 0" stroke="${C.cheese}" stroke-width="6" fill="none" stroke-linecap="round"/>`].join('');
    default: return '';
  }
}
function boxSvg(a, tags, label) {
  const side = lastTag(tags, 'side-') || 'fries';
  const drink = lastTag(tags, 'drink-') || (a.main === 'kids' ? 'apple' : 'cola');
  const sideArt = side === 'fries' || side === 'spicy'
    ? `<g transform="translate(150 66) scale(.42)">${strip(friesSvg('', side === 'spicy' ? 'spicy' : 'plain'))}</g>`
    : `<g transform="translate(150 84) scale(.36)">${strip(potSvg('', SIDE[side] || SIDE.slaw, side))}</g>`;
  const cup = drink === 'shake'
    ? `<g transform="translate(186 40) scale(.36)">${strip(shakeSvg('', DRINK.shake))}</g>`
    : drink === 'apple' ? `<g transform="translate(192 90) scale(.3)">${strip(cartonSvg(''))}</g>`
      : `<g transform="translate(190 52) scale(.34)">${strip(cupSvg('', DRINK[drink] || DRINK.cola))}</g>`;
  return wrap(`${shadow(122, 204, 104)}
    <path d="M34 128 L52 56 H186 L204 128" fill="${C.orange}" ${o}/><path d="M60 70 H178" stroke="${C.cream}" stroke-width="7" stroke-linecap="round"/><path d="M58 84 H180" stroke="${C.cream}" stroke-width="4" stroke-linecap="round" opacity=".7"/>
    ${trayItems(a.main, a.n, tags)}${sideArt}
    <path d="M28 128 H210 L196 198 H42 Z" fill="${C.orange}" ${o}/><path d="M40 146 H198" stroke="${C.cream}" stroke-width="6"/><path d="M44 160 H194" stroke="${C.cream}" stroke-width="3" opacity=".7"/>
    ${cup}`, label, '0 0 260 220', 'box');
}

/* ---------- burgers & wraps ---------- */
const LAYER_H = { 'bun-top': 52, mayo: 7, hot: 7, sauce: 7, lettuce: 13, rocket: 11, jalapeno: 9, pickles: 9, cheese: 9, hash: 18, fillet: 32, 'fillet-hot': 32, thigh: 22, bean: 24, 'bun-bottom': 24 };
const X_LAYER = { 'x-cheese': 'cheese', 'x-hash': 'hash', 'x-jalapeno': 'jalapeno', 'x-fillet': 'fillet' };
function layer(name, y, i) {
  const x = 40; const w = 180; const h = LAYER_H[name] || 10;
  switch (name) {
    case 'bun-top': return `<path d="M${x} ${y + h} C${x} ${y + 6} ${x + w * 0.2} ${y} ${x + w / 2} ${y} C${x + w * 0.8} ${y} ${x + w} ${y + 6} ${x + w} ${y + h} Z" fill="${C.bun}" ${o}/>
      <path d="M${x + 22} ${y + 14} q24 -10 44 -6" stroke="#F7C46A" stroke-width="6" fill="none" stroke-linecap="round"/>
      ${[[78, 20], [108, 12], [138, 18], [166, 12], [188, 24], [122, 30], [94, 32], [154, 32]].map(([sx, sy]) => `<ellipse cx="${sx}" cy="${y + sy}" rx="4.5" ry="2.4" transform="rotate(${((sx % 3) - 1) * 25} ${sx} ${y + sy})" fill="${C.cream}"/>`).join('')}`;
    case 'bun-bottom': return `<path d="M${x + 4} ${y} H${x + w - 4} V${y + h - 8} Q${x + w - 4} ${y + h} ${x + w - 14} ${y + h} H${x + 14} Q${x + 4} ${y + h} ${x + 4} ${y + h - 8} Z" fill="${C.bun}" ${o}/>`;
    case 'fillet': case 'fillet-hot': {
      const hot = name === 'fillet-hot';
      return `<path d="${crag(x + w / 2, y + h / 2, w / 2 + 14, h / 2 + 2, i + 1, 30, 0.07)}" fill="${hot ? C.hot : C.crumb}" ${o}/>${flecks(x + w / 2, y + h / 2, w / 2, h / 3, i, hot ? '#7E2A10' : C.crumbDk)}`;
    }
    case 'thigh': return `<path d="M${x - 6} ${y + 4} Q${x + w / 2} ${y - 6} ${x + w + 6} ${y + 4} L${x + w + 2} ${y + h} Q${x + w / 2} ${y + h + 6} ${x - 2} ${y + h} Z" fill="#B65A22" ${o}/><path d="M${x + 24} ${y + 6} l18 12 M${x + 70} ${y + 4} l18 12 M${x + 116} ${y + 4} l18 12 M${x + 158} ${y + 6} l12 9" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`;
    case 'bean': return `<path d="${crag(x + w / 2, y + h / 2, w / 2 + 6, h / 2, 3, 26, 0.06)}" fill="#8A6A2C" ${o}/>${[30, 70, 110, 150].map((dx) => `<circle cx="${x + dx}" cy="${y + h / 2}" r="3.5" fill="${C.cheese}"/>`).join('')}`;
    case 'hash': return `<rect x="${x + 4}" y="${y}" width="${w - 8}" height="${h}" rx="9" fill="#E3A947" ${o}/><path d="M${x + 24} ${y + 7} h22 M${x + 80} ${y + 10} h28 M${x + 132} ${y + 7} h18" stroke="${C.crumbDk}" stroke-width="3" stroke-linecap="round"/>`;
    case 'cheese': return `<path d="M${x - 6} ${y} H${x + w + 6} V${y + h} H${x + 150} l-9 ${i % 2 ? 14 : 11} -9 -${i % 2 ? 14 : 11} H${x + 56} l-8 ${i % 2 ? 9 : 15} -8 -${i % 2 ? 9 : 15} H${x - 6} Z" fill="${C.cheese}" ${o}/>`;
    case 'lettuce': case 'rocket': {
      let d = `M${x - 10} ${y + h / 2}`; const n = 12; const s = (w + 20) / n;
      for (let k = 0; k < n; k++) d += ` q${s / 2} ${k % 2 ? 6 : -6} ${s} 0`;
      return `<path d="${d} L${x + w + 10} ${y + h} H${x - 10} Z" fill="${name === 'rocket' ? '#4E8F2A' : C.lettuce}" ${o}/>`;
    }
    case 'mayo': case 'hot': case 'sauce': {
      const col = name === 'mayo' ? C.mayo : name === 'hot' ? '#D4351C' : '#F0A55B';
      return `<path d="M${x} ${y + 2} H${x + w} q-8 10 -18 2 q-10 12 -22 2 q-14 10 -26 0 q-12 12 -24 2 q-12 10 -26 0 q-12 10 -24 2 q-12 8 -20 -2 Z" fill="${col}" ${o}/>`;
    }
    case 'jalapeno': return [x + 16, x + 58, x + 100, x + 142].map((cx) => `<ellipse cx="${cx + 10}" cy="${y + 5}" rx="15" ry="5" fill="#3F8F2F" ${o}/>`).join('');
    case 'pickles': return [x + 12, x + 64, x + 116].map((cx) => `<ellipse cx="${cx + 22}" cy="${y + 5}" rx="24" ry="5" fill="#9CB83A" ${o}/>`).join('');
    default: return '';
  }
}
export function burgerSvg(layers, { title = '' } = {}) {
  const list = (layers || []).map((l) => X_LAYER[l] || l).filter((l) => LAYER_H[l]);
  let y = 8; const drawn = [];
  list.forEach((name, i) => { drawn.push([name, y, i]); y += (LAYER_H[name] || 10) - 3; });
  const H = y + 18;
  return `<svg class="art art--burger" viewBox="0 0 260 ${Math.max(H, 150)}" role="img" aria-label="${title}">${shadow(130, H - 6, 92)}${drawn.reverse().map(([n, ly, i]) => layer(n, ly, i)).join('')}</svg>`;
}
function mealSvg(layers, label, big) {
  const burger = strip(burgerSvg(layers));
  return wrap(`${shadow(150, 206, 130)}<g transform="translate(176 54) scale(.56)">${strip(friesSvg('', big ? 'spicy' : 'plain'))}</g>
    <g transform="translate(222 62) scale(.4)">${strip(cupSvg('', DRINK.cola))}</g>
    ${big ? wing(196, 196, -10, SAUCE.buffalo, 0.6) + wing(236, 192, 14, SAUCE.buffalo, 0.6) : ''}
    <g transform="translate(-6 ${Math.max(0, 212 - layers.reduce((a, l) => a + (LAYER_H[X_LAYER[l] || l] || 0) - 3, 26))})">${burger}</g>`, label, '0 0 320 220', 'meal');
}
function wrapSvg(a, label) {
  return wrap(`${shadow()}<g transform="rotate(-14 130 120)">
    <path d="M44 100 Q44 70 74 70 H190 Q212 70 212 100 V150 Q212 176 190 176 H74 Q44 176 44 150Z" fill="#F3DDAA" ${o}/>
    <path d="M60 88 Q60 80 70 80 H120 V166 H70 Q60 166 60 156Z" fill="#E8C580" opacity=".7"/>
    <ellipse cx="196" cy="123" rx="26" ry="52" fill="#F3DDAA" ${o}/>
    <ellipse cx="196" cy="123" rx="17" ry="42" fill="${C.lettuce}" ${o}/>
    ${stripPiece(194, 112, 6, !!a.hot, 0.55, 2)}${stripPiece(200, 136, -8, !!a.hot, 0.5, 4)}
    <path d="M182 100 q10 6 20 -2 M180 146 q12 4 22 -4" stroke="${a.hot ? '#D4351C' : C.mayo}" stroke-width="5" fill="none" stroke-linecap="round"/></g>`, label);
}

/* ---------- grill ---------- */
const HEAT = ['#E5B35C', '#DE8A30', '#C9541E', '#9C2614'];
function periSvg(a, tags, label) {
  const heat = Number(lastTag(tags, 'heat-') ?? 1);
  const col = HEAT[heat] || HEAT[1];
  const big = a.cut === 'whole' ? 1.18 : a.cut === 'half' ? 1 : 0.8;
  const sides = a.cut === 'whole' ? '' : `<g transform="translate(172 110) scale(.32)">${strip(potSvg('', SIDE.rice, 'rice'))}</g>${a.cut === 'half' ? `<g transform="translate(190 142) scale(.28)">${strip(cornSvg(''))}</g>` : ''}`;
  return wrap(`${shadow(130, 200, 110)}<ellipse cx="124" cy="156" rx="112" ry="42" fill="${C.paper}" ${o}/>
    <g transform="translate(110 132) scale(${big})">
      <path d="M-60 6 Q-64 -40 -12 -46 Q40 -50 56 -14 Q66 14 40 30 Q0 46 -38 34 Q-58 26 -60 6Z" fill="${col}" ${o}/>
      <path d="M30 22 Q58 34 72 20 Q80 8 70 0" fill="${col}" ${o}/><circle cx="74" cy="-2" r="6" fill="${C.bone}" ${o}/>
      ${[-36, -14, 8, 30].map((dx) => `<path d="M${dx - 10} -30 l22 40" stroke="${INK}" stroke-width="5" stroke-linecap="round" opacity=".85"/>`).join('')}
      ${heat >= 2 ? `<path d="M-40 -14 l4 -2 M-6 -24 l4 2 M20 -6 l4 -2" stroke="#7A120C" stroke-width="4" stroke-linecap="round"/>` : `<path d="M-40 -14 l5 -2 M-6 -24 l5 2 M20 -6 l5 -2" stroke="#4E8F2A" stroke-width="4" stroke-linecap="round"/>`}</g>
    ${sides}
    <path d="${star(222, 54, 26, 20, 10)}" fill="${heat >= 2 ? C.orange : C.lime}" ${o}/><text x="222" y="60" text-anchor="middle" font-family="Kanit, Impact, sans-serif" font-weight="900" font-style="italic" font-size="16" fill="${INK}">${['L&amp;H', 'MILD', 'HOT', 'XHOT'][heat]}</text>`, label);
}
function riceboxSvg(a, tags, label) {
  const heat = Number(lastTag(tags, 'heat-') ?? 1);
  const top = a.top === 'thigh'
    ? [0, 1, 2].map((i) => `<path d="M${80 + i * 30} 96 q14 -10 26 0 l-4 22 q-12 6 -24 0Z" fill="${HEAT[heat] || HEAT[1]}" ${o}/><path d="M${86 + i * 30} 100 l12 10" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>`).join('')
    : stripPiece(98, 104, -76, true, 0.66, 1) + stripPiece(118, 116, -70, true, 0.66, 3);
  return wrap(`${shadow()}<path d="M34 104 H226 L210 196 H50 Z" fill="#C9A36A" ${o}/>
    <path d="M40 104 Q130 52 220 104 Z" fill="#EAA93C" ${o}/>${Array.from({ length: 16 }, (_, i) => `<path d="M${60 + (i * 41) % 150} ${92 - (i * 13) % 22} l6 -2" stroke="#B7731D" stroke-width="3" stroke-linecap="round"/>`).join('')}
    ${top}<path d="M164 90 q10 -10 24 -2 q-4 14 -24 2Z" fill="${C.cream}" ${o}/><path d="M168 86 l14 0" stroke="#7B4BA0" stroke-width="3"/>
    <path d="M74 92 q10 -6 20 0 t20 0 t20 0 t20 0" stroke="${a.top === 'thigh' ? '#FFB08A' : '#E8452A'}" stroke-width="4.5" fill="none" stroke-linecap="round"/>
    <path d="M44 130 H216" stroke="${C.orange}" stroke-width="9"/>`, label);
}

/* ---------- sides ---------- */
function friesSvg(label, kind = 'plain') {
  const sticks = [[92, -10], [106, -4], [120, -12], [134, 2], [148, -8], [162, 6], [112, 8], [140, 10]].map(([x, r], i) =>
    `<rect x="${x}" y="${34 + (i % 3) * 8}" width="13" height="96" rx="3" fill="#F7C64C" ${o} transform="rotate(${r} ${x} 140)"/>`).join('');
  const extra = kind === 'spicy' ? [[100, 44], [124, 36], [150, 46], [138, 60], [112, 62]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="#D4351C"/>`).join('')
    : kind === 'masala' ? `<path d="M84 74 Q130 46 178 74 Q170 96 130 92 Q92 96 84 74Z" fill="#C2541C" ${o}/><path d="M104 72 l6 -4 M140 66 l6 4 M120 80 l5 -3" stroke="#4E8F2A" stroke-width="4" stroke-linecap="round"/>`
      : kind === 'loaded' ? `${bite(110, 66, 13, 1)}${bite(146, 62, 12, 2)}${bite(128, 52, 11, 4)}<path d="M86 62 q12 14 24 0 t24 0 t24 0 t20 4" stroke="${C.cheese}" stroke-width="7" fill="none" stroke-linecap="round"/><ellipse cx="96" cy="54" rx="8" ry="4" fill="#3F8F2F" ${o}/><ellipse cx="164" cy="48" rx="8" ry="4" fill="#3F8F2F" ${o}/><path d="M100 46 q30 -12 60 0" stroke="${C.honey || '#F2A319'}" stroke-width="4" fill="none" stroke-linecap="round"/>` : '';
  return wrap(`${shadow(130, 204, 70)}${sticks}${extra}<path d="M76 94 L184 94 L168 200 L92 200 Z" fill="${C.orange}" ${o}/><path d="M76 94 Q130 120 184 94" fill="${C.orange}" ${o}/>
    <path d="M100 150 l10 -18 l10 18 l10 -18 l10 18 l10 -18 l10 18" stroke="${C.cream}" stroke-width="6" fill="none" stroke-linejoin="round"/>`, label);
}
function potSvg(label, fill, kind = '') {
  const top = kind === 'beans' ? [[110, 92], [126, 88], [142, 94], [120, 100], [150, 86]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="6" ry="4" fill="#E0773A" stroke="${INK}" stroke-width="2"/>`).join('')
    : kind === 'slaw' ? '<path d="M106 92 l14 -4 M132 96 l12 -6 M148 88 l10 4" stroke="#7B4BA0" stroke-width="4" stroke-linecap="round"/><path d="M114 98 l10 2 M140 86 l10 0" stroke="#F08A3C" stroke-width="4" stroke-linecap="round"/>'
      : kind === 'mac' ? '<path d="M108 90 q4 -6 8 0 M126 96 q4 -6 8 0 M144 88 q4 -6 8 0" stroke="#D18F1A" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M104 84 l6 -2 M150 98 l6 -2" stroke="#7A3B12" stroke-width="4" stroke-linecap="round"/>'
        : kind === 'rice' ? Array.from({ length: 9 }, (_, i) => `<path d="M${100 + (i * 13) % 60} ${86 + (i * 7) % 14} l6 -2" stroke="#B7731D" stroke-width="3" stroke-linecap="round"/>`).join('') + '<circle cx="118" cy="94" r="3" fill="#D4351C"/><circle cx="146" cy="88" r="3" fill="#4E8F2A"/>'
          : kind === 'gravy' ? '<path d="M110 92 q20 -8 40 0" stroke="rgba(255,255,255,.4)" stroke-width="4" fill="none" stroke-linecap="round"/>' : '';
  return wrap(`${shadow(130, 204, 70)}<path d="M74 92 L186 92 L172 196 L88 196 Z" fill="${C.paper}" ${o}/><path d="M80 130 H180 L176 158 H84 Z" fill="${C.orange}"/><path d="M74 92 L186 92 L172 196 L88 196 Z" fill="none" ${o}/>
    <ellipse cx="130" cy="92" rx="58" ry="16" fill="${fill}" ${o}/>${top}`, label);
}
function cornSvg(label) {
  return wrap(`${shadow()}<g transform="rotate(-24 130 120)"><path d="M40 120 Q40 92 70 92 H196 Q222 92 222 120 Q222 148 196 148 H70 Q40 148 40 120Z" fill="#F7CE3E" ${o}/>
    ${Array.from({ length: 7 }, (_, i) => `<path d="M${74 + i * 20} 96 V144" stroke="#D9A21E" stroke-width="3"/>`).join('')}<path d="M48 108 H216 M48 120 H220 M48 132 H216" stroke="#D9A21E" stroke-width="3"/>
    <path d="M40 120 Q20 102 8 112 Q18 124 8 134 Q22 140 40 120Z" fill="#9CB83A" ${o}/><path d="M90 98 q20 -6 40 0" stroke="#FFF1B0" stroke-width="6" fill="none" stroke-linecap="round"/></g>`, label);
}
function hashSvgInner(x, y, s) {
  return `<g transform="translate(${x} ${y}) scale(${s})">${[[0, 0, -6], [40, -10, 4], [80, 2, 8]].map(([dx, dy, r]) => `<rect x="${dx - 26}" y="${dy - 18}" width="52" height="36" rx="16" fill="#E3A947" ${o} transform="rotate(${r} ${dx} ${dy})"/><path d="M${dx - 12} ${dy - 4} h10 M${dx} ${dy + 6} h12" stroke="${C.crumbDk}" stroke-width="3" stroke-linecap="round"/>`).join('')}</g>`;
}
const hashSvg = (label) => wrap(`${shadow()}${hashSvgInner(90, 120, 1.1)}`, label);
function dipSvg(label, tone) {
  return wrap(`${shadow(130, 196, 58)}<path d="M80 112 H180 L170 190 H90 Z" fill="${C.paper}" ${o}/><ellipse cx="130" cy="112" rx="50" ry="14" fill="${tone}" ${o}/>
    <path d="M108 108 q12 -10 24 -2 q12 -10 22 2" fill="none" stroke="rgba(255,255,255,.45)" stroke-width="4" stroke-linecap="round"/><path d="M90 150 H170" stroke="${C.orange}" stroke-width="10"/>`, label);
}

/* ---------- drinks & desserts ---------- */
function canSvg(label, tone) {
  return wrap(`${shadow(130, 204, 52)}<rect x="94" y="40" width="72" height="160" rx="12" fill="${tone}" ${o}/><ellipse cx="130" cy="44" rx="34" ry="8" fill="#D9D9D9" ${o}/>
    <path d="M94 110 H166" stroke="${C.cream}" stroke-width="12"/><path d="M106 60 V180" stroke="rgba(255,255,255,.3)" stroke-width="7" stroke-linecap="round"/>`, label);
}
function cupSvg(label, tone) {
  return wrap(`${shadow(130, 204, 60)}<path d="M128 10 L142 46" stroke="${INK}" stroke-width="12" stroke-linecap="round"/><path d="M128 10 L142 46" stroke="${C.lime}" stroke-width="5" stroke-linecap="round"/>
    <path d="M84 46 H176 L164 200 H96 Z" fill="${C.paper}" ${o}/><rect x="80" y="38" width="100" height="14" rx="5" fill="${tone}" ${o}/><path d="M90 104 H170 L166 140 H94Z" fill="${C.orange}"/><path d="M84 46 H176 L164 200 H96 Z" fill="none" ${o}/>`, label);
}
function bottleSvg(label, tone, water = false) {
  return wrap(`${shadow(130, 206, 46)}<path d="M116 20 H144 V46 Q172 62 172 96 V190 Q172 202 160 202 H100 Q88 202 88 190 V96 Q88 62 116 46Z" fill="${water ? '#E4F4FB' : tone}" ${o}/>
    <rect x="114" y="12" width="32" height="14" rx="4" fill="${water ? '#3E8EC9' : C.orange}" ${o}/><rect x="88" y="118" width="84" height="38" fill="${water ? '#3E8EC9' : C.cream}" ${o}/>
    <path d="M100 76 V180" stroke="rgba(255,255,255,.35)" stroke-width="8" stroke-linecap="round"/>`, label);
}
function cartonSvg(label) {
  return wrap(`${shadow(130, 204, 50)}<path d="M96 70 L130 44 L164 70 V200 H96 Z" fill="${DRINK.apple}" ${o}/><path d="M96 70 H164" stroke="${INK}" stroke-width="${SW}"/><circle cx="130" cy="134" r="24" fill="#7CBF3A" ${o}/><path d="M144 46 l12 -30" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`, label);
}
function shakeSvg(label, tone) {
  return wrap(`${shadow(130, 204, 58)}<path d="M136 4 L150 60" stroke="${INK}" stroke-width="12" stroke-linecap="round"/><path d="M136 4 L150 60" stroke="${C.orange}" stroke-width="5" stroke-linecap="round"/>
    <path d="M82 70 Q82 30 130 30 Q178 30 178 70 Z" fill="#FFFFFF" ${o}/><path d="M86 70 H174 L162 200 H98 Z" fill="${tone}" ${o}/><rect x="80" y="64" width="100" height="12" rx="4" fill="${C.paper}" ${o}/><path d="M96 120 H164" stroke="${C.cream}" stroke-width="8" opacity=".7"/>`, label);
}
const cookieSvg = (label) => wrap(`${shadow()}<path d="${crag(130, 120, 74, 70, 4, 26, 0.05)}" fill="#D9A15A" ${o}/>${[[104, 96], [150, 104], [118, 144], [160, 146], [136, 120], [92, 128]].map(([x, y], i) => `<rect x="${x - 7}" y="${y - 6}" width="14" height="12" rx="3" fill="#4A2512" transform="rotate(${i * 23} ${x} ${y})"/>`).join('')}`, label);
const cakeSvg = (label) => wrap(`${shadow()}<path d="M40 150 L190 70 L220 150 Z" fill="#5A2E1B" ${o}/><path d="M40 150 L220 150 L220 190 L40 190 Z" fill="#6E3820" ${o}/><path d="M40 168 H220" stroke="#3B1C10" stroke-width="6"/><path d="M40 150 L190 70 L220 150" fill="none" stroke="#3B1C10" stroke-width="8" stroke-linejoin="round"/>`, label);
const sundaeSvg = (label) => wrap(`${shadow(130, 204, 56)}<path d="M84 104 H176 L158 200 H102 Z" fill="${C.paper}" ${o}/><path d="M86 104 Q86 40 130 36 Q174 40 174 104Z" fill="#FFF8EA" ${o}/><path d="M94 70 Q130 92 166 66 L170 92 Q130 112 90 92Z" fill="#B8641E" ${o}/><circle cx="130" cy="32" r="9" fill="#D4351C" ${o}/><path d="M90 148 H170" stroke="${C.orange}" stroke-width="9"/>`, label);
const churrosSvg = (label) => wrap(`${shadow()}${[-18, -6, 6, 18, 30].map((r, i) => `<g transform="rotate(${r} 120 190)"><rect x="${108}" y="40" width="22" height="150" rx="9" fill="#D9963C" ${o}/><path d="M114 52 V180 M124 52 V180" stroke="#B0701E" stroke-width="3"/></g>`).join('')}<g transform="translate(170 120) scale(.36)">${strip(dipSvg('', '#4A2512'))}</g>`, label);

/** renderMedia contract for the shared ordering module. */
export function renderMedia(product, art) {
  if (product.image) return `<img src="${product.image}" alt="${product.imageAlt || product.name}" loading="lazy" decoding="async">`;
  const a = art || product.art || {};
  const tags = tagsOf(a);
  const label = product.name.replace(/"/g, '');
  switch (a.type) {
    case 'bucket': return bucketSvg(a, tags, label);
    case 'box': return boxSvg(a, tags, label);
    case 'pieces': {
      const hot = lastTag(tags, 'g-') === 'hot';
      const set = [drumstick(92, 132, -150, hot, 1, 1), thigh(160, 126, 12, hot, 1, 3), drumstick(120, 96, -120, hot, 0.9, 5), thigh(84, 90, -20, hot, 0.86, 7), drumstick(170, 84, -40, hot, 0.86, 2)].slice(0, a.n);
      return wrap(`${shadow()}<path d="M30 150 Q130 196 230 150 L218 190 Q130 214 42 190Z" fill="${C.paper}" ${o}/>${set.reverse().join('')}`, label);
    }
    case 'wings': {
      const sauces = tags.filter((t) => t.startsWith('s-')).map((t) => SAUCE[t.slice(2)]);
      const g = (i) => (a.sauce || (sauces.length ? sauces[i % sauces.length] : SAUCE.buffalo));
      const spots = [[82, 132, -14], [130, 140, 8], [176, 128, 22], [104, 100, 20], [154, 98, -10], [128, 72, 4]].slice(0, Math.min(6, Math.ceil(a.n / 2) + 1));
      return wrap(`${shadow()}<path d="M26 120 H234 L214 196 H46 Z" fill="${C.cream}" ${o}/><path d="M36 150 H224" stroke="${C.orange}" stroke-width="8"/>${spots.reverse().map(([x, y, r], i) => wing(x, y, r, g(i), 1.05)).join('')}${a.sauce ? '<path d="M100 84 l4 4 M140 76 l4 -4 M168 108 l4 4" stroke="#4E8F2A" stroke-width="4" stroke-linecap="round"/>' : ''}`, label);
    }
    case 'strips': {
      const hot = lastTag(tags, 'g-') === 'hot'; const hotN = count(tags, 'sh');
      const n = Math.min(a.n, 6);
      return wrap(`${shadow()}${Array.from({ length: n }, (_, i) => stripPiece(76 + i * (110 / Math.max(1, n - 1)), 96, -20 + i * (40 / Math.max(1, n - 1)), hot || i < hotN, 1, i + 1)).join('')}
        <path d="M44 120 H216 L198 200 H62 Z" fill="${C.orange}" ${o}/><path d="M56 146 H204" stroke="${C.cream}" stroke-width="7"/>`, label);
    }
    case 'popcorn': {
      const hot = lastTag(tags, 'g-') === 'hot';
      const pts = [[100, 82], [128, 74], [156, 84], [114, 100], [144, 100], [88, 104], [170, 104], [130, 60]];
      return wrap(`${shadow(130, 204, 66)}${pts.map(([x, y], i) => bite(x, y, 15, i + 1, hot ? C.hot : C.crumb)).join('')}${a.honey ? '<path d="M90 74 q14 12 28 -2 t28 2 t26 -4" stroke="#F2A319" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M110 68 l3 3 M150 76 l3 -3" stroke="#B3130E" stroke-width="4" stroke-linecap="round"/>' : ''}
        <path d="M74 108 H186 L170 200 H90 Z" fill="${C.cream}" ${o}/>${[0, 1, 2, 3].map((i) => `<path d="M${88 + i * 26} 108 L${100 + i * 20} 200" stroke="${C.orange}" stroke-width="9"/>`).join('')}<path d="M74 108 H186 L170 200 H90 Z" fill="none" ${o}/>`, label);
    }
    case 'burger': {
      const layers = (a.layers || []).filter((l) => !['box', 'box-large'].includes(l) && !l.startsWith('heat-'));
      if ((a.layers || []).includes('box')) return mealSvg(layers, label, (a.layers || []).includes('box-large'));
      return burgerSvg(layers, { title: label });
    }
    case 'wrap': return wrapSvg(a, label);
    case 'peri': return periSvg(a, tags, label);
    case 'ricebox': return riceboxSvg(a, tags, label);
    case 'fries': return friesSvg(label, a.kind);
    case 'pot': return potSvg(label, { slaw: SIDE.slaw, beans: SIDE.beans, mac: SIDE.mac, rice: SIDE.rice, gravy: '#6B3A1E' }[a.fill], a.fill);
    case 'corn': return cornSvg(label);
    case 'hash': return hashSvg(label);
    case 'dip': return dipSvg(label, a.colour);
    case 'can': return canSvg(label, a.colour);
    case 'bottle': return bottleSvg(label, DRINK[lastTag(tags, 'drink-')] || DRINK.cola, a.water);
    case 'shake': return shakeSvg(label, a.colour);
    case 'cookie': return cookieSvg(label);
    case 'cake': return cakeSvg(label);
    case 'sundae': return sundaeSvg(label);
    case 'churros': return churrosSvg(label);
    default: return `<div class="media-fallback" aria-hidden="true">${label.charAt(0)}</div>`;
  }
}

/** The deal sticker: a lime starburst with the price, used in the hero and on deal cards. */
export function priceSticker(price, { was = '', size = 150, note = 'TODAY ONLY' } = {}) {
  return `<svg class="sticker" viewBox="0 0 160 160" width="${size}" height="${size}" aria-hidden="true">
    <path d="${star(80, 80, 76, 62, 18)}" fill="${C.lime}" ${o}/>
    ${was ? `<text x="80" y="52" text-anchor="middle" font-family="Albert Sans, sans-serif" font-weight="700" font-size="15" fill="${INK}" text-decoration="line-through">${was}</text>` : ''}
    <text x="80" y="${was ? 96 : 92}" text-anchor="middle" font-family="Kanit, Impact, sans-serif" font-style="italic" font-weight="900" font-size="${price.length > 5 ? 36 : 42}" fill="${INK}">${price}</text>
    <text x="80" y="${was ? 118 : 114}" text-anchor="middle" font-family="Kanit, Impact, sans-serif" font-weight="800" font-size="13" letter-spacing="1.5" fill="${INK}">${note}</text></svg>`;
}
