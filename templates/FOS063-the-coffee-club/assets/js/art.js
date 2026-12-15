// The Coffee Club (FOS063) product artwork. Everything is drawn side-on, standing on the counter.
// Drinks are takeaway cups with the barista boxes printed down the side (DECAF, SHOTS, SYRUP, MILK,
// CUSTOM, DRINK); the options a customer picks are written into those boxes in marker, the way a
// barista marks a cup. Food is drawn on a speckled plate, in a bowl or on the counter.
// art = { type: 'cup' | 'food' | 'bag', kind, item, code, liquid, layers: [tokens] }. Modifier options add
// and remove tokens through shared/js/ordering.js artFor(), so the picture follows the choices.

const INK = '#231A15';
const CHALK = '#FBFBF8';
const KRAFT = '#D6C3A1';
const KRAFT_D = '#B9A27B';
const CREMA = '#B9732F';
const BEAN = '#33402C';
const MARKER = "'Permanent Marker', 'Comic Sans MS', cursive";
const SANS = "Figtree, system-ui, sans-serif";
const G = 216; // the counter line every drawing stands on

let cupName = '';
/** Name written on cups in the product dialog and the hero (kept for the browser tab only). */
export const setCupName = (n) => { cupName = String(n || '').trim().slice(0, 12); };
export const getCupName = () => cupName;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const has = (art, t) => (art?.layers || []).includes(t);
const pick = (art, prefix) => (art?.layers || []).filter((l) => l.startsWith(prefix)).map((l) => l.slice(prefix.length));
const svg = (body, { label = '', box = '0 0 240 240' } = {}) => `<svg class="art" viewBox="${box}" xmlns="http://www.w3.org/2000/svg"${label ? ` role="img" aria-label="${esc(label)}"` : ' aria-hidden="true" focusable="false"'}>${body}</svg>`;
const shadow = (rx = 70, cx = 120) => `<ellipse cx="${cx}" cy="${G + 1}" rx="${rx}" ry="7" fill="${INK}" opacity=".1"/>`;
const mark = (x, y, r = 9) => `<g transform="translate(${x} ${y})"><circle r="${r}" fill="${CHALK}" stroke="${INK}" stroke-width="1.4"/><text y="${r * 0.36}" text-anchor="middle" font-family="'Young Serif', Georgia, serif" font-size="${r * 0.95}" fill="${INK}">cc</text></g>`;

/* ---------- drinks ---------- */
const SIZES = { 4: { h: 84, tw: 78 }, 8: { h: 118, tw: 96 }, 12: { h: 140, tw: 106 } };
const MILK_CODE = { S: 'S', O: 'O', SY: 'SY', A: 'A', LF: 'LF', W: 'W' };

function marksFor(art) {
  const extras = pick(art, 'custom:');
  if (has(art, 'xhot')) extras.unshift('XH');
  const tea = pick(art, 'tea:')[0];
  return {
    DECAF: has(art, 'decaf') ? 'X' : '',
    SHOTS: has(art, 'shot') ? (art.code === 'ESP' ? '3' : '+1') : '',
    SYRUP: pick(art, 'syrup:').join('/'),
    MILK: pick(art, 'milk:').map((m) => MILK_CODE[m] || m).join(''),
    CUSTOM: extras.join(' '),
    DRINK: tea || art.code
  };
}

function cupSize(art) {
  const s = Number(pick(art, 'size:').at(-1) || 8);
  return SIZES[s] ? s : 8;
}

function paperCup(art, { name = '', large = false } = {}) {
  const s = cupSize(art);
  const { h, tw } = SIZES[s];
  const bw = tw * 0.74; const cx = 120; const y0 = G - h;
  const xl = (y) => cx - (tw / 2 - ((tw - bw) / 2) * ((y - y0) / h));
  const xr = (y) => 2 * cx - xl(y);
  const sleeve = s >= 8;
  const yA = y0 + h * 0.46; const yB = y0 + h * 0.8;
  let out = shadow(bw * 0.75);
  out += `<path d="M${xl(y0)} ${y0} L${xr(y0)} ${y0} L${xr(G - 2)} ${G - 2} Q${cx + bw / 2} ${G} ${cx + bw / 2 - 3} ${G} L${cx - bw / 2 + 3} ${G} Q${cx - bw / 2} ${G} ${xl(G - 2)} ${G - 2} Z" fill="${CHALK}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`;
  out += `<path d="M${xl(y0) + 5} ${y0 + 4} L${xl(G) + 4} ${G - 4}" stroke="${INK}" stroke-opacity=".07" stroke-width="6"/>`;
  out += `<path d="M${xl(G - 6)} ${G - 6} L${xr(G - 6)} ${G - 6}" stroke="${INK}" stroke-opacity=".25" stroke-width="1.2"/>`;
  if (sleeve) {
    out += `<path d="M${xl(yA)} ${yA} L${xr(yA)} ${yA} L${xr(yB)} ${yB} L${xl(yB)} ${yB} Z" fill="${KRAFT}" stroke="${INK}" stroke-width="1.6"/>`;
    for (let i = 1; i < 5; i++) { const y = yA + ((yB - yA) * i) / 5; out += `<path d="M${xl(y) + 1} ${y} L${xr(y) - 1} ${y}" stroke="${KRAFT_D}" stroke-width="1"/>`; }
    out += mark(cx, (yA + yB) / 2, Math.min(11, (yB - yA) * 0.34));
  }
  // Barista boxes, printed down the left of the cup.
  const top = y0 + 9; const bottom = sleeve ? yA - 5 : G - 10;
  const rows = ['DECAF', 'SHOTS', 'SYRUP', 'MILK', 'CUSTOM', 'DRINK'];
  const rh = Math.min(10, (bottom - top) / rows.length);
  const marks = marksFor(art);
  rows.forEach((r, i) => {
    const y = top + i * rh;
    const bx = xl(y + rh / 2) + 7; const bs = rh - 2.6;
    out += `<rect x="${bx}" y="${y + 1}" width="${bs}" height="${bs}" fill="none" stroke="${INK}" stroke-opacity=".55" stroke-width=".8"/>`;
    out += `<text x="${bx + bs + 2.5}" y="${y + bs * 0.82}" font-family="${SANS}" font-weight="700" font-size="${Math.max(3.6, rh * 0.42)}" letter-spacing=".4" fill="${INK}" fill-opacity=".55">${r}</text>`;
    if (marks[r]) out += `<text x="${bx + bs / 2}" y="${y + bs * 0.95}" text-anchor="middle" font-family="${MARKER}" font-size="${rh * (marks[r].length > 2 ? 0.82 : 1.15)}" fill="${INK}" transform="rotate(-6 ${bx + bs / 2} ${y + bs / 2})">${esc(marks[r])}</text>`;
  });
  if (name) {
    const nx = cx + tw * 0.2; const ny = top + (bottom - top) * 0.55;
    const fs = Math.min(large ? 17 : 14, (tw * 0.46) / Math.max(3, name.length) * 1.7);
    out += `<text x="${nx}" y="${ny}" text-anchor="middle" font-family="${MARKER}" font-size="${fs}" fill="${CREMA}" transform="rotate(-9 ${nx} ${ny})">${esc(name)}</text>`;
  }
  // Lid: rim, dome and sip hole.
  out += `<path d="M${xl(y0) + 3} ${y0 - 7} L${xl(y0) + 9} ${y0 - 16} Q${cx} ${y0 - 19} ${xr(y0) - 9} ${y0 - 16} L${xr(y0) - 3} ${y0 - 7} Z" fill="${CHALK}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`;
  out += `<rect x="${xl(y0) - 4}" y="${y0 - 8}" width="${tw + 8}" height="9" rx="3.5" fill="${CHALK}" stroke="${INK}" stroke-width="2"/>`;
  out += `<ellipse cx="${xl(y0) + 22}" cy="${y0 - 15.5}" rx="6" ry="1.6" fill="${INK}"/>`;
  if (art.kind === 'tea') {
    const tea = pick(art, 'tea:')[0] || 'EB';
    const col = { EB: '#7A4A2A', EG: '#5D6B78', SEN: '#7C9A4A', MINT: '#59A27C', RB: '#B4503A' }[tea] || '#7A4A2A';
    const tx = xr(y0) - 14;
    out += `<path d="M${tx} ${y0 - 14} C${tx + 16} ${y0 - 26} ${tx + 22} ${y0 + 2} ${tx + 18} ${y0 + 22}" fill="none" stroke="${INK}" stroke-width="1"/>`;
    out += `<rect x="${tx + 10}" y="${y0 + 22}" width="16" height="20" rx="2" fill="${col}" stroke="${INK}" stroke-width="1.2" transform="rotate(8 ${tx + 18} ${y0 + 32})"/>`;
  }
  return out;
}

function icedCup(art, { name = '' } = {}) {
  const h = 150; const tw = 104; const bw = 74; const cx = 120; const y0 = G - h;
  const xl = (y) => cx - (tw / 2 - ((tw - bw) / 2) * ((y - y0) / h));
  const xr = (y) => 2 * cx - xl(y);
  const yl = y0 + h * 0.16;
  const milky = pick(art, 'milk:').length > 0;
  const liquid = art.liquid || '#8A5A35';
  let out = shadow(56);
  out += `<path d="M${xl(yl)} ${yl} L${xr(yl)} ${yl} L${xr(G - 1)} ${G - 1} L${xl(G - 1)} ${G - 1} Z" fill="${liquid}"/>`;
  if (milky || /IL|IM/.test(art.code)) out += `<path d="M${xl(yl)} ${yl} L${xr(yl)} ${yl} L${xr(yl + 34)} ${yl + 30} C${cx + 20} ${yl + 44} ${cx - 10} ${yl + 22} ${xl(yl + 36)} ${yl + 38} Z" fill="#F1E6D3" opacity=".85"/>`;
  [[cx - 26, yl - 6, 8], [cx + 6, yl - 2, -10], [cx - 8, yl + 14, 14], [cx + 22, yl + 18, 4]].forEach(([x, y, r]) => {
    out += `<rect x="${x}" y="${y}" width="22" height="20" rx="4" fill="#fff" fill-opacity=".5" stroke="#fff" stroke-opacity=".9" stroke-width="1.2" transform="rotate(${r} ${x + 11} ${y + 10})"/>`;
  });
  out += `<path d="M${xl(y0)} ${y0} L${xr(y0)} ${y0} L${xr(G)} ${G} L${xl(G)} ${G} Z" fill="#fff" fill-opacity=".18" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`;
  out += `<path d="M${xl(y0) + 7} ${y0 + 8} L${xl(G) + 6} ${G - 8}" stroke="#fff" stroke-opacity=".6" stroke-width="5" stroke-linecap="round"/>`;
  // Paper straw through a dome lid.
  out += `<g transform="rotate(14 ${cx + 6} ${y0})"><rect x="${cx}" y="${y0 - 40}" width="11" height="102" rx="2" fill="${KRAFT}" stroke="${INK}" stroke-width="1.6"/>${[0, 1, 2, 3].map((i) => `<path d="M${cx} ${y0 - 32 + i * 12} l11 -6" stroke="${BEAN}" stroke-width="2.4"/>`).join('')}</g>`;
  out += `<path d="M${xl(y0) - 3} ${y0} C${xl(y0) + 2} ${y0 - 34} ${xr(y0) - 2} ${y0 - 34} ${xr(y0) + 3} ${y0} Z" fill="#fff" fill-opacity=".35" stroke="${INK}" stroke-width="2"/>`;
  out += `<rect x="${xl(y0) - 5}" y="${y0 - 3}" width="${tw + 10}" height="6" rx="3" fill="#fff" fill-opacity=".6" stroke="${INK}" stroke-width="1.8"/>`;
  // Sticker with the order written on it.
  const m = marksFor(art);
  const line2 = [m.MILK, m.SHOTS, m.DECAF && 'DECAF', m.SYRUP].filter(Boolean).join(' · ');
  const sy = y0 + h * 0.5;
  out += `<rect x="${cx - 30}" y="${sy}" width="60" height="${name ? 46 : 36}" rx="4" fill="${CHALK}" stroke="${INK}" stroke-width="1.4" transform="rotate(-3 ${cx} ${sy + 18})"/>`;
  out += `<g transform="rotate(-3 ${cx} ${sy + 18})"><text x="${cx}" y="${sy + 17}" text-anchor="middle" font-family="${MARKER}" font-size="14" fill="${INK}">${esc(m.DRINK)}</text>`;
  if (line2) out += `<text x="${cx}" y="${sy + 30}" text-anchor="middle" font-family="${MARKER}" font-size="9" fill="${INK}">${esc(line2)}</text>`;
  if (name) out += `<text x="${cx}" y="${sy + 42}" text-anchor="middle" font-family="${MARKER}" font-size="10" fill="${CREMA}">${esc(name)}</text>`;
  return out;
}

function juiceGlass(art) {
  const cx = 120; const h = 100; const tw = 86; const bw = 68; const y0 = G - h;
  const xl = (y) => cx - (tw / 2 - ((tw - bw) / 2) * ((y - y0) / h));
  const xr = (y) => 2 * cx - xl(y);
  const yl = y0 + 14;
  let out = shadow(48);
  out += `<path d="M${xl(yl)} ${yl} L${xr(yl)} ${yl} L${xr(G - 6)} ${G - 6} L${xl(G - 6)} ${G - 6} Z" fill="${art.liquid}"/>`;
  for (let i = 0; i < 14; i++) out += `<circle cx="${cx - 26 + ((i * 37) % 54)}" cy="${yl + 10 + ((i * 23) % 64)}" r="1.6" fill="#fff" opacity=".45"/>`;
  out += `<path d="M${xl(y0)} ${y0} L${xr(y0)} ${y0} L${xr(G)} ${G} L${xl(G)} ${G} Z" fill="#fff" fill-opacity=".2" stroke="${INK}" stroke-width="2"/>`;
  out += `<rect x="${xl(G - 8)}" y="${G - 8}" width="${bw}" height="8" fill="#fff" fill-opacity=".5"/>`;
  out += `<g transform="translate(${xr(y0) - 6} ${y0 + 2})"><path d="M-20 0 A20 20 0 0 1 20 0 Z" fill="#F4B54A" stroke="${INK}" stroke-width="1.6"/><path d="M-15 0 A15 15 0 0 1 15 0 Z" fill="#F7CF6C"/>${[-60, -30, 0, 30, 60].map((a) => `<path d="M0 0 L${(15 * Math.sin((a * Math.PI) / 180)).toFixed(1)} ${(-15 * Math.cos((a * Math.PI) / 180)).toFixed(1)}" stroke="#F4B54A" stroke-width="1.2"/>`).join('')}</g>`;
  return out;
}

function bottle(art) {
  const cx = 120; let out = shadow(36);
  const body = `M${cx - 30} ${G} L${cx - 30} ${G - 104} C${cx - 30} ${G - 128} ${cx - 11} ${G - 130} ${cx - 11} ${G - 150} L${cx - 11} ${G - 166} L${cx + 11} ${G - 166} L${cx + 11} ${G - 150} C${cx + 11} ${G - 130} ${cx + 30} ${G - 128} ${cx + 30} ${G - 104} L${cx + 30} ${G} Z`;
  out += `<path d="${body}" fill="${art.liquid}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`;
  out += `<path d="M${cx - 21} ${G - 12} L${cx - 21} ${G - 104}" stroke="#fff" stroke-opacity=".55" stroke-width="5" stroke-linecap="round"/>`;
  out += `<rect x="${cx - 13}" y="${G - 176}" width="26" height="12" rx="2" fill="${BEAN}" stroke="${INK}" stroke-width="1.6"/>`;
  out += `<rect x="${cx - 30}" y="${G - 92}" width="60" height="48" fill="${KRAFT}" stroke="${INK}" stroke-width="1.6"/>`;
  out += `<text x="${cx}" y="${G - 70}" text-anchor="middle" font-family="${SANS}" font-weight="700" font-size="7.4" letter-spacing="1.2" fill="${INK}">CLOUDY</text><text x="${cx}" y="${G - 60}" text-anchor="middle" font-family="${SANS}" font-weight="700" font-size="7.4" letter-spacing="1.2" fill="${INK}">LEMONADE</text><text x="${cx}" y="${G - 50}" text-anchor="middle" font-family="${SANS}" font-size="5.6" fill="${INK}">275ml</text>`;
  return out;
}

export function cupSvg(art, { name = '', large = false, label = '' } = {}) {
  const body = art.kind === 'iced' ? icedCup(art, { name }) : art.kind === 'juice' ? juiceGlass(art) : art.kind === 'bottle' ? bottle(art) : paperCup(art, { name, large });
  // Cropped to the drink so it fills its tile; plates keep the full counter width.
  const box = art.kind === 'iced' ? '34 34 172 190' : art.kind === 'juice' || art.kind === 'bottle' ? '40 34 160 190' : '36 46 170 178';
  return svg(body, { label, box });
}

/**
 * The named cup as a photograph: a plain takeaway cup (Unsplash, see content.json → cupPhoto) with
 * the name and the barista's drink code written over it in marker. The writing is an SVG laid over
 * the photo in the photo's own pixel coordinates (content.json → cupPhoto.width and height), so it scales with the image and
 * stays live text that changes as the name is typed. Multiply blending lets the paper texture and
 * shading show through the ink, and makes the studio-white backdrop take the page colour.
 */
export function cupCode(art) {
  const m = marksFor(art);
  const size = cupSize(art);
  return [m.DRINK, m.MILK, m.SHOTS && `${m.SHOTS} shot`, m.SYRUP, m.DECAF && 'DECAF', m.CUSTOM, size === 12 && '12oz'].filter(Boolean).join(' · ');
}

export function cupPhoto(photo, { name = '', code = '', label = '', sizes = '(min-width: 960px) 38vw, 300px', eager = false } = {}) {
  const src = (w) => `assets/images/photos/${photo.id}-${w}.webp`;
  const n = String(name).slice(0, 12);
  // Permanent Marker runs about 0.62em a character; keep the name inside the cup's 640px of flat paper.
  const fs = n ? Math.min(210, Math.round(640 / (Math.max(3, n.length) * 0.62))) : 0;
  const cs = code ? Math.min(92, Math.round(560 / (Math.max(6, code.length) * 0.6))) : 0;
  const { cx, nameY, codeY } = photo.writing;
  // The camera looks slightly down on the cup, so a line written round it bows downward in the middle.
  const arc = (id, y, half, sag) => `<path id="${id}" d="M${cx - half} ${y - sag} Q${cx} ${y + sag} ${cx + half} ${y - sag}" fill="none"/>`;
  const cy = codeY + (n ? 0 : -140);
  return `<figure class="cup-photo" role="img" aria-label="${esc(label || photo.alt)}">
    <img src="${src(800)}" srcset="${photo.widths.map((w) => `${src(w)} ${w}w`).join(', ')}" sizes="${sizes}" width="${photo.width}" height="${photo.height}" alt=""${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">
    <svg class="cup-photo__ink" viewBox="0 0 ${photo.width} ${photo.height}" aria-hidden="true" focusable="false">
      <defs>
        <filter id="cup-ink" x="-5%" y="-20%" width="110%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".045" numOctaves="2" seed="7"/><feDisplacementMap in="SourceGraphic" scale="7"/></filter>
        ${arc('cup-line-1', nameY, 430, 26)}${arc('cup-line-2', cy, 400, 22)}
      </defs>
      <g filter="url(#cup-ink)">
      ${n ? `<text font-family="${MARKER}" font-size="${fs}" transform="rotate(-6 ${cx} ${nameY})"><textPath href="#cup-line-1" startOffset="50%" text-anchor="middle">${esc(n)}</textPath></text>` : ''}
      ${code ? `<text class="cup-photo__code" font-family="${MARKER}" font-size="${cs}" transform="rotate(-3 ${cx} ${cy})"><textPath href="#cup-line-2" startOffset="52%" text-anchor="middle">${esc(code)}</textPath></text>` : ''}
      </g>
    </svg>
  </figure>`;
}

/* ---------- food ---------- */
const plate = (cx = 120, rx = 98) => `${shadow(rx * 0.9, cx)}<ellipse cx="${cx}" cy="${G - 6}" rx="${rx}" ry="12" fill="${CHALK}" stroke="${INK}" stroke-width="1.8"/><ellipse cx="${cx}" cy="${G - 8}" rx="${rx * 0.72}" ry="7" fill="none" stroke="${INK}" stroke-opacity=".12"/>${[[-60, -4], [-22, -2], [30, -5], [68, -3], [5, -9]].map(([x, y]) => `<circle cx="${cx + x}" cy="${G - 6 + y}" r="1" fill="${INK}" opacity=".35"/>`).join('')}`;
const B = G - 14; // top of a plate

const croissant = (cx, base, almond) => {
  const fill = '#C98236'; const light = '#E2A95C'; const line = '#8E5420';
  let o = '';
  [[-58, 10, 13, 9, -22], [58, 10, 13, 9, 22], [-34, 18, 22, 19, -16], [34, 18, 22, 19, 16]].forEach(([dx, dy, rx, ry, r]) => {
    o += `<ellipse cx="${cx + dx}" cy="${base - dy}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${line}" stroke-width="1.6" transform="rotate(${r} ${cx + dx} ${base - dy})"/>`;
    o += `<path d="M${cx + dx - rx * 0.4} ${base - dy - ry * 0.7} q${rx * 0.4} ${ry * 0.9} ${rx * 0.2} ${ry * 1.5}" fill="none" stroke="${line}" stroke-width="1.4" transform="rotate(${r} ${cx + dx} ${base - dy})"/>`;
  });
  o += `<ellipse cx="${cx}" cy="${base - 27}" rx="31" ry="27" fill="${fill}" stroke="${line}" stroke-width="1.6"/>`;
  o += `<path d="M${cx - 16} ${base - 50} q14 18 4 44 M${cx + 6} ${base - 53} q14 20 4 48" fill="none" stroke="${line}" stroke-width="1.6"/>`;
  o += `<ellipse cx="${cx - 6}" cy="${base - 42}" rx="14" ry="6" fill="${light}" opacity=".7"/>`;
  if (almond) {
    for (let i = 0; i < 12; i++) o += `<ellipse cx="${cx - 50 + ((i * 41) % 100)}" cy="${base - 22 - ((i * 17) % 30)}" rx="5" ry="2.4" fill="#F1E2C2" stroke="#B99B6A" stroke-width=".6" transform="rotate(${(i * 47) % 180} ${cx - 50 + ((i * 41) % 100)} ${base - 22 - ((i * 17) % 30)})"/>`;
    for (let i = 0; i < 24; i++) o += `<circle cx="${cx - 56 + ((i * 29) % 112)}" cy="${base - 14 - ((i * 13) % 40)}" r="1.1" fill="#fff"/>`;
  }
  return o;
};

const toppings = {
  avo: (cx, y) => `<path d="M${cx - 50} ${y} C${cx - 40} ${y - 18} ${cx + 30} ${y - 22} ${cx + 52} ${y} Z" fill="#8FA65A" stroke="#5E7336" stroke-width="1.4"/>${[[-30, -6], [-8, -12], [14, -9], [34, -5]].map(([x, yy]) => `<circle cx="${cx + x}" cy="${y + yy}" r="2.6" fill="#B5C77A"/>`).join('')}${[[-20, -9], [6, -14], [26, -8], [-36, -4]].map(([x, yy]) => `<rect x="${cx + x}" y="${y + yy}" width="3" height="1.6" fill="#C2321F" transform="rotate(30 ${cx + x} ${y + yy})"/>`).join('')}${[[-12, -13], [18, -12], [40, -4]].map(([x, yy]) => `<ellipse cx="${cx + x}" cy="${y + yy}" rx="2" ry="1.1" fill="${CHALK}"/>`).join('')}`,
  'egg:p': (cx, y) => `<path d="M${cx - 28} ${y} C${cx - 30} ${y - 26} ${cx + 30} ${y - 28} ${cx + 30} ${y} Z" fill="#FBF6EA" stroke="#D9CBB0" stroke-width="1.4"/><ellipse cx="${cx + 4}" cy="${y - 13}" rx="9" ry="6" fill="#F2C14E" opacity=".55"/>`,
  'egg:s': (cx, y) => [[-26, 0, 12], [-8, -6, 14], [12, -2, 13], [28, 2, 10], [0, 4, 12]].map(([x, yy, r]) => `<circle cx="${cx + x}" cy="${y + yy - r * 0.5}" r="${r}" fill="${x % 3 ? '#F3CF5A' : '#EAB93E'}" stroke="#C99A2A" stroke-width="1"/>`).join(''),
  'egg:f': (cx, y) => `<path d="M${cx - 42} ${y} C${cx - 38} ${y - 10} ${cx + 40} ${y - 12} ${cx + 44} ${y} Z" fill="#FBF6EA" stroke="#D9CBB0" stroke-width="1.4"/><path d="M${cx - 10} ${y - 5} A12 11 0 0 1 ${cx + 14} ${y - 5} Z" fill="#F2B530" stroke="#C98D1C" stroke-width="1.2"/>`,
  egg: (cx, y) => toppings['egg:p'](cx + 14, y),
  mush: (cx, y) => [[-34, 0], [-12, -4], [10, -2], [32, 0], [-22, -10], [20, -12]].map(([x, yy]) => `<path d="M${cx + x - 12} ${y + yy} A12 9 0 0 1 ${cx + x + 12} ${y + yy} Z" fill="#8C6239" stroke="#5E3F22" stroke-width="1.2"/><path d="M${cx + x - 6} ${y + yy} l2 -5 M${cx + x} ${y + yy} v-6 M${cx + x + 6} ${y + yy} l-2 -5" stroke="#C9A77D" stroke-width=".9"/>`).join('') + `<circle cx="${cx - 4}" cy="${y - 16}" r="1.6" fill="#5E8A3A"/><circle cx="${cx + 14}" cy="${y - 18}" r="1.4" fill="#5E8A3A"/>`,
  bacon: (cx, y) => [0, 1].map((i) => `<path d="M${cx - 44} ${y - 4 - i * 7} q11 -8 22 0 t22 0 t22 0 t22 0" fill="none" stroke="#B5513F" stroke-width="7" stroke-linecap="round"/><path d="M${cx - 44} ${y - 4 - i * 7} q11 -8 22 0 t22 0 t22 0 t22 0" fill="none" stroke="#F0D9C8" stroke-width="1.6" stroke-linecap="round"/>`).join(''),
  halloumi: (cx, y) => [[-30, -2], [2, -6]].map(([x, yy]) => `<rect x="${cx + x - 4}" y="${y + yy - 12}" width="34" height="12" rx="2" fill="#F1E3C0" stroke="#BFA77A" stroke-width="1.2"/><path d="M${cx + x + 2} ${y + yy - 12} l6 12 M${cx + x + 12} ${y + yy - 12} l6 12 M${cx + x + 22} ${y + yy - 12} l5 10" stroke="#6B4A2E" stroke-width="2"/>`).join(''),
  vsausage: (cx, y) => [0, 1].map((i) => `<rect x="${cx - 34 + i * 10}" y="${y - 12 - i * 10}" width="62" height="13" rx="6.5" fill="#9C6A3E" stroke="#5E3F22" stroke-width="1.3"/>`).join('')
};

function toast(art, cx = 120, base = B, w = 70) {
  const crumb = has(art, 'rye') ? '#8A5A34' : has(art, 'gf') ? '#EAD7A8' : '#E5C28A';
  let o = `<path d="M${cx - w} ${base} L${cx - w + 2} ${base - 12} C${cx - w / 2} ${base - 18} ${cx + w / 2} ${base - 16} ${cx + w - 2} ${base - 13} L${cx + w} ${base} Z" fill="#A8692F" stroke="${INK}" stroke-width="1.4"/>`;
  o += `<path d="M${cx - w + 3} ${base - 11} C${cx - w / 2} ${base - 17} ${cx + w / 2} ${base - 15} ${cx + w - 3} ${base - 12} L${cx + w - 6} ${base - 6} C${cx} ${base - 9} ${cx - w / 2} ${base - 8} ${cx - w + 5} ${base - 5} Z" fill="${crumb}"/>`;
  let y = base - 13;
  const layers = (art.layers || []).filter((l) => toppings[l]);
  layers.forEach((l, i) => { o += toppings[l](cx + (i % 2 ? 8 : -4), y); y -= l === 'avo' || l.startsWith('egg') ? 10 : 7; });
  return o;
}

function bowl(art) {
  const cx = 120; const top = G - 62; let o = shadow(64);
  o += `<path d="M${cx - 74} ${top} C${cx - 72} ${G - 12} ${cx + 72} ${G - 12} ${cx + 74} ${top} Z" fill="${CHALK}" stroke="${INK}" stroke-width="2"/>`;
  o += `<rect x="${cx - 26}" y="${G - 12}" width="52" height="10" rx="2" fill="${CHALK}" stroke="${INK}" stroke-width="1.8"/>`;
  o += `<path d="M${cx - 71} ${top + 12} C${cx - 30} ${top + 22} ${cx + 30} ${top + 22} ${cx + 71} ${top + 12}" fill="none" stroke="${BEAN}" stroke-width="3" opacity=".6"/>`;
  [[-40, 28], [-10, 34], [30, 26], [52, 18]].forEach(([x, y]) => { o += `<circle cx="${cx + x}" cy="${top + y}" r="1.1" fill="${INK}" opacity=".35"/>`; });
  if (has(art, 'soup')) {
    o += `<ellipse cx="${cx}" cy="${top}" rx="72" ry="9" fill="#E08A3C" stroke="${INK}" stroke-width="1.6"/><path d="M${cx - 30} ${top} q15 -6 30 0 t30 0" fill="none" stroke="#F6E7CF" stroke-width="2.4"/><circle cx="${cx - 10}" cy="${top - 2}" r="2" fill="#5E8A3A"/>`;
    o += `<g transform="rotate(-18 ${cx + 60} ${top - 20})"><rect x="${cx + 34}" y="${top - 52}" width="56" height="60" rx="18" fill="#A8692F" stroke="${INK}" stroke-width="1.6"/><rect x="${cx + 39}" y="${top - 46}" width="46" height="50" rx="14" fill="#E5C28A"/></g>`;
    return o;
  }
  const granola = has(art, 'granola');
  o += `<path d="M${cx - 72} ${top} C${cx - 50} ${top - 26} ${cx + 50} ${top - 26} ${cx + 72} ${top} Z" fill="${granola ? '#F8F4EA' : '#E8D3A8'}" stroke="${INK}" stroke-width="1.6"/>`;
  if (granola) {
    for (let i = 0; i < 16; i++) o += `<circle cx="${cx - 44 + ((i * 37) % 88)}" cy="${top - 6 - ((i * 11) % 14)}" r="${3 + (i % 3)}" fill="${i % 4 ? '#B07A3E' : '#8A5A2B'}"/>`;
    o += `<path d="M${cx - 10} ${top - 16} q12 -6 24 2 q-6 8 -24 -2Z" fill="#8E2F4A"/>`;
    [[-30, -10], [20, -14], [38, -6]].forEach(([x, y]) => { o += `<circle cx="${cx + x}" cy="${top + y}" r="4" fill="#B3263E"/>`; });
  } else {
    const banana = has(art, 'top:banana') || has(art, 'top:pb');
    if (banana) [[-30, -8], [-8, -13], [16, -12], [36, -6]].forEach(([x, y]) => { o += `<ellipse cx="${cx + x}" cy="${top + y}" rx="8" ry="4.5" fill="#F1DE8F" stroke="#C9B05A" stroke-width="1"/><circle cx="${cx + x}" cy="${top + y}" r="1.4" fill="#C9B05A"/>`; });
    if (has(art, 'top:berry')) o += `<path d="M${cx - 34} ${top - 8} C${cx - 16} ${top - 20} ${cx + 18} ${top - 18} ${cx + 34} ${top - 6} C${cx + 10} ${top - 2} ${cx - 10} ${top - 2} ${cx - 34} ${top - 8} Z" fill="#6E2B4E"/>${[[-14, -12], [8, -13], [22, -9]].map(([x, y]) => `<circle cx="${cx + x}" cy="${top + y}" r="3.4" fill="#8E3460"/>`).join('')}`;
    if (has(art, 'top:pb')) o += `<path d="M${cx - 36} ${top - 10} q12 -8 22 0 t22 0 t22 -2" fill="none" stroke="#8A5A2B" stroke-width="3.4" stroke-linecap="round"/>`;
    if (has(art, 'top:banana')) o += `<path d="M${cx - 30} ${top - 15} q14 -6 28 -1 t26 0" fill="none" stroke="#D99A2B" stroke-width="2" stroke-linecap="round"/>`;
  }
  return o;
}

function bap(art) {
  const cx = 120; let o = plate();
  o += `<path d="M${cx - 62} ${B} C${cx - 62} ${B - 18} ${cx + 62} ${B - 18} ${cx + 62} ${B} Z" fill="#E3B270" stroke="${INK}" stroke-width="1.6"/>`;
  let y = B - 14;
  if (has(art, 'cheese')) { o += `<path d="M${cx - 52} ${y} L${cx + 52} ${y} L${cx + 44} ${y + 10} L${cx + 30} ${y + 2} L${cx - 40} ${y + 8} Z" fill="#F2C744" stroke="#C99A2A" stroke-width="1"/>`; y -= 4; }
  if (has(art, 'egg')) { o += toppings['egg:f'](cx, y + 2); y -= 6; }
  if (has(art, 'bacon')) { o += toppings.bacon(cx - 6, y + 4); y -= 10; }
  if (has(art, 'sausage') || has(art, 'vsausage')) { o += `<rect x="${cx - 50}" y="${y - 10}" width="100" height="14" rx="7" fill="${has(art, 'vsausage') ? '#9C6A3E' : '#8A4B2C'}" stroke="#5E3F22" stroke-width="1.3"/>`; y -= 12; }
  if (has(art, 'sauce:brown') || has(art, 'sauce:red')) o += `<path d="M${cx + 20} ${y + 6} q4 12 0 18 q-4 -6 0 -18Z" fill="${has(art, 'sauce:red') ? '#B8261B' : '#5A2E1A'}"/>`;
  o += `<path d="M${cx - 64} ${y + 2} C${cx - 66} ${y - 52} ${cx + 66} ${y - 52} ${cx + 64} ${y + 2} Z" fill="#E7B978" stroke="${INK}" stroke-width="1.6"/>`;
  o += `<ellipse cx="${cx - 16}" cy="${y - 28}" rx="20" ry="7" fill="#F3D5A0" opacity=".8"/>`;
  for (let i = 0; i < 18; i++) o += `<circle cx="${cx - 44 + ((i * 31) % 88)}" cy="${y - 10 - ((i * 13) % 28)}" r="1.1" fill="#fff" opacity=".9"/>`;
  return o;
}

function muffin(art) {
  const cx = 120; let o = plate();
  o += `<rect x="${cx - 52}" y="${B - 16}" width="104" height="16" rx="7" fill="#E8CFA0" stroke="${INK}" stroke-width="1.6"/>`;
  o += `<rect x="${cx - 48}" y="${B - 30}" width="96" height="14" rx="7" fill="${has(art, 'vsausage') ? '#9C6A3E' : '#8A4B2C'}" stroke="#5E3F22" stroke-width="1.3"/>`;
  o += `<path d="M${cx - 56} ${B - 30} C${cx - 40} ${B - 40} ${cx + 44} ${B - 40} ${cx + 58} ${B - 30} Z" fill="#FBF6EA" stroke="#D9CBB0" stroke-width="1.2"/>`;
  o += `<path d="M${cx - 50} ${B - 34} L${cx + 50} ${B - 34} L${cx + 40} ${B - 24} L${cx + 24} ${B - 32} L${cx - 36} ${B - 26} Z" fill="#F2A93B" stroke="#C97F1C" stroke-width="1"/>`;
  o += `<rect x="${cx - 54}" y="${B - 56}" width="108" height="22" rx="10" fill="#E8CFA0" stroke="${INK}" stroke-width="1.6"/><rect x="${cx - 54}" y="${B - 56}" width="108" height="8" rx="4" fill="#C99A5E"/>`;
  for (let i = 0; i < 14; i++) o += `<circle cx="${cx - 46 + ((i * 29) % 92)}" cy="${B - 52 + ((i * 7) % 5)}" r="1.2" fill="#F6E7C8"/>`;
  return o;
}

function toastie(art) {
  const cx = 120; let o = plate();
  const fill = has(art, 'kimchi') ? '#D9562E' : '#E3A3A0';
  const half = (x, y, r) => `<g transform="rotate(${r} ${x} ${y})"><path d="M${x - 50} ${y} L${x + 50} ${y} L${x + 50} ${y - 12} L${x - 50} ${y - 12} Z" fill="#D7A24E" stroke="${INK}" stroke-width="1.4"/><rect x="${x - 48}" y="${y - 20}" width="96" height="8" fill="${fill}"/><path d="M${x - 48} ${y - 16} h96 l-6 7 l-5 -4 l-8 9 l-6 -9 l-30 0 l-6 8 l-5 -8 Z" fill="#F2C744"/><path d="M${x - 50} ${y - 20} L${x + 50} ${y - 20} L${x + 46} ${y - 34} L${x - 46} ${y - 34} Z" fill="#D7A24E" stroke="${INK}" stroke-width="1.4"/>${[-30, -10, 10, 30].map((d) => `<path d="M${x + d - 6} ${y - 33} l12 12" stroke="#7A4A1E" stroke-width="2.4"/>`).join('')}</g>`;
  o += half(cx - 14, B, 0) + half(cx + 18, B - 30, -8);
  return o;
}

function focaccia() {
  const cx = 120; let o = plate();
  o += `<rect x="${cx - 62}" y="${B - 16}" width="124" height="16" rx="5" fill="#E0B36A" stroke="${INK}" stroke-width="1.4"/>`;
  o += `<path d="M${cx - 60} ${B - 16} q10 -6 20 0 t20 0 t20 0 t20 0 t20 0 t20 0" fill="#6E9A3E"/>`;
  o += `<rect x="${cx - 58}" y="${B - 26}" width="116" height="8" fill="#C7432F"/><rect x="${cx - 52}" y="${B - 32}" width="40" height="7" fill="#F7F1E4"/><rect x="${cx + 4}" y="${B - 32}" width="44" height="7" fill="#7FA35A"/>`;
  o += `<path d="M${cx - 64} ${B - 32} L${cx + 64} ${B - 32} L${cx + 60} ${B - 56} C${cx + 30} ${B - 62} ${cx - 30} ${B - 62} ${cx - 60} ${B - 56} Z" fill="#E7BD72" stroke="${INK}" stroke-width="1.4"/>`;
  for (let i = 0; i < 12; i++) o += `<ellipse cx="${cx - 50 + ((i * 37) % 100)}" cy="${B - 46 + ((i * 5) % 8)}" rx="3.4" ry="2" fill="#C48F3E"/>`;
  [[-30, -52], [20, -50]].forEach(([x, y]) => { o += `<path d="M${cx + x} ${B + y} l5 -4 l3 6 z" fill="#5E7D3A"/>`; });
  return o;
}

function sandwich() {
  const cx = 120; let o = plate();
  const half = (x, y, r) => `<g transform="rotate(${r} ${x} ${y})"><path d="M${x - 48} ${y} L${x + 48} ${y} L${x + 48} ${y - 11} L${x - 48} ${y - 11} Z" fill="#7A4E2C" stroke="${INK}" stroke-width="1.4"/><path d="M${x - 50} ${y - 12} q8 -8 16 0 t16 0 t16 0 t16 0 t16 0 t16 0" fill="#8FB35A" stroke="#5E7D3A" stroke-width="1"/><rect x="${x - 46}" y="${y - 24}" width="92" height="10" rx="3" fill="#F3E8D3"/><path d="M${x - 48} ${y - 24} L${x + 48} ${y - 24} L${x + 46} ${y - 36} L${x - 46} ${y - 36} Z" fill="#7A4E2C" stroke="${INK}" stroke-width="1.4"/>${[0, 1, 2, 3, 4, 5].map((i) => `<circle cx="${x - 36 + i * 14}" cy="${y - 30}" r="1.3" fill="#D8B98A"/>`).join('')}</g>`;
  return o + half(cx - 14, B, 0) + half(cx + 20, B - 34, -7);
}

function bigPlate(art) {
  const cx = 120; let o = plate(cx, 104);
  o += toast({ layers: has(art, 'rye') ? ['rye'] : has(art, 'gf') ? ['gf'] : [] }, cx - 50, B, 38);
  o += `<path d="M${cx - 20} ${B} C${cx - 20} ${B - 14} ${cx + 10} ${B - 16} ${cx + 12} ${B} Z" fill="#D9682E" stroke="#9C4419" stroke-width="1.2"/>${[0, 1, 2, 3, 4].map((i) => `<ellipse cx="${cx - 14 + i * 5}" cy="${B - 4 - (i % 2) * 4}" rx="2.6" ry="1.8" fill="#EE8A48"/>`).join('')}`;
  o += `<path d="M${cx + 66} ${B} A18 16 0 0 1 ${cx + 102} ${B} Z" fill="#D2402C" stroke="#8E2617" stroke-width="1.3"/><path d="M${cx + 72} ${B - 4} A12 9 0 0 1 ${cx + 96} ${B - 4}" fill="none" stroke="#F08A6E" stroke-width="2"/>`;
  o += toppings.mush(cx + 44, B + 2);
  const p = has(art, 'halloumi') ? 'halloumi' : has(art, 'vsausage') ? 'vsausage' : 'bacon';
  o += toppings[p](cx - 50, B - 18);
  const egg = has(art, 'egg:s') ? 'egg:s' : has(art, 'egg:f') ? 'egg:f' : 'egg:p';
  o += toppings[egg](cx + 6, B - 2);
  return o;
}

function pan() {
  const cx = 116; let o = shadow(84, cx);
  o += `<rect x="${cx + 78}" y="${G - 30}" width="60" height="10" rx="5" fill="#3A3A3A" stroke="${INK}" stroke-width="1.6" transform="rotate(-8 ${cx + 78} ${G - 25})"/>`;
  o += `<path d="M${cx - 84} ${G - 36} L${cx + 84} ${G - 36} L${cx + 74} ${G} L${cx - 74} ${G} Z" fill="#2E2C2A" stroke="${INK}" stroke-width="2"/>`;
  o += `<ellipse cx="${cx}" cy="${G - 36}" rx="84" ry="11" fill="#C2432B" stroke="${INK}" stroke-width="1.8"/>`;
  o += `<path d="M${cx - 44} ${G - 38} C${cx - 46} ${G - 58} ${cx - 6} ${G - 60} ${cx - 6} ${G - 38} Z" fill="#FBF6EA" stroke="#D9CBB0" stroke-width="1.2"/><ellipse cx="${cx - 25}" cy="${G - 46}" rx="8" ry="6" fill="#F2B530"/>`;
  o += `<path d="M${cx + 10} ${G - 37} C${cx + 8} ${G - 56} ${cx + 48} ${G - 58} ${cx + 48} ${G - 37} Z" fill="#FBF6EA" stroke="#D9CBB0" stroke-width="1.2"/><ellipse cx="${cx + 29}" cy="${G - 45}" rx="8" ry="6" fill="#F2B530"/>`;
  [[-64, -38], [-2, -40], [56, -38], [64, -34]].forEach(([x, y]) => { o += `<rect x="${cx + x}" y="${G + y - 5}" width="8" height="6" fill="#F7F3EA" stroke="#CFC5B0" stroke-width=".6"/>`; });
  [[-56, -42], [-30, -36], [4, -44], [40, -36], [70, -40]].forEach(([x, y]) => { o += `<path d="M${cx + x} ${G + y} l4 -3 l2 4 z" fill="#5E8A3A"/>`; });
  return o;
}

function loaf(g = G, sh = true) {
  const cx = 120; let o = sh ? shadow(50) : '';
  o += `<g transform="rotate(-4 ${cx} ${g})"><path d="M${cx - 40} ${g} L${cx - 40} ${g - 70} C${cx - 40} ${g - 96} ${cx + 40} ${g - 96} ${cx + 40} ${g - 70} L${cx + 40} ${g} Z" fill="#5A3417" stroke="${INK}" stroke-width="1.8"/>`;
  o += `<path d="M${cx - 34} ${g - 5} L${cx - 34} ${g - 68} C${cx - 34} ${g - 88} ${cx + 34} ${g - 88} ${cx + 34} ${g - 68} L${cx + 34} ${g - 5} Z" fill="#9A6232"/>`;
  for (let i = 0; i < 22; i++) o += `<circle cx="${cx - 28 + ((i * 23) % 56)}" cy="${g - 12 - ((i * 37) % 70)}" r="${1 + (i % 3) * 0.6}" fill="#6E4120"/>`;
  [[-14, -90], [14, -91]].forEach(([x, y]) => { o += `<ellipse cx="${cx + x}" cy="${g + y}" rx="11" ry="5" fill="#E9D58A" stroke="#B49E52" stroke-width="1"/>`; });
  return `${o}</g>`;
}

function bun(art, g = G, sh = true) {
  const cx = 120; let o = sh ? shadow(52) : '';
  o += `<path d="M${cx - 52} ${g} C${cx - 60} ${g - 58} ${cx + 60} ${g - 58} ${cx + 52} ${g} Z" fill="#B8742F" stroke="${INK}" stroke-width="1.8"/>`;
  o += `<path d="M${cx - 40} ${g - 12} C${cx - 30} ${g - 46} ${cx + 4} ${g - 50} ${cx + 10} ${g - 30} C${cx + 14} ${g - 16} ${cx - 8} ${g - 14} ${cx - 6} ${g - 28} M${cx + 12} ${g - 8} C${cx + 20} ${g - 40} ${cx + 44} ${g - 34} ${cx + 40} ${g - 12}" fill="none" stroke="#7E4A1A" stroke-width="3" stroke-linecap="round"/>`;
  o += `<ellipse cx="${cx - 18}" cy="${g - 36}" rx="16" ry="6" fill="#D49450" opacity=".8"/>`;
  if (has(art, 'cardamom')) for (let i = 0; i < 22; i++) o += `<rect x="${cx - 40 + ((i * 31) % 80)}" y="${g - 14 - ((i * 17) % 32)}" width="3" height="3" rx=".6" fill="#fff" stroke="#E5DCCB" stroke-width=".4"/>`;
  if (has(art, 'cinnamon')) o += `<path d="M${cx - 40} ${g - 26} C${cx - 20} ${g - 40} ${cx + 20} ${g - 44} ${cx + 42} ${g - 24} l-4 10 l-4 -7 l-6 12 l-6 -12 l-30 -2 l-4 8 l-4 -9 Z" fill="#F8F3E8" opacity=".92"/>`;
  return o;
}

function pain(g = G, sh = true) {
  const cx = 120; let o = sh ? shadow(58) : '';
  o += `<rect x="${cx - 56}" y="${g - 44}" width="112" height="44" rx="16" fill="#C98236" stroke="${INK}" stroke-width="1.8"/>`;
  [12, 22, 32].forEach((d) => { o += `<path d="M${cx - 50} ${g - d} q50 -6 100 0" fill="none" stroke="#8E5420" stroke-width="1.4"/>`; });
  o += `<ellipse cx="${cx - 18}" cy="${g - 36}" rx="22" ry="5" fill="#E2A95C" opacity=".7"/>`;
  [[-58, -24], [52, -26], [-58, -14], [52, -14]].forEach(([x, y]) => { o += `<rect x="${cx + x}" y="${g + y}" width="7" height="6" rx="1.4" fill="#3B2416"/>`; });
  return o;
}

function cookie(g = G, sh = true) {
  const cx = 120; let o = sh ? shadow(62) : '';
  o += `<ellipse cx="${cx}" cy="${g - 8}" rx="64" ry="14" fill="#A8692F" stroke="${INK}" stroke-width="1.6"/>`;
  o += `<path d="M${cx - 64} ${g - 8} L${cx - 64} ${g - 16} A64 16 0 0 1 ${cx + 64} ${g - 16} L${cx + 64} ${g - 8}" fill="#B7742F" stroke="${INK}" stroke-width="1.6"/>`;
  o += `<ellipse cx="${cx}" cy="${g - 17}" rx="63" ry="15" fill="#D09048" stroke="${INK}" stroke-width="1.6"/>`;
  [[-40, -18], [-14, -24], [12, -14], [34, -22], [-24, -10], [46, -14], [2, -26]].forEach(([x, y], i) => { o += `<path d="M${cx + x} ${g + y} l7 -2 l3 5 l-6 4 z" fill="#3B2416" transform="rotate(${i * 30} ${cx + x} ${g + y})"/>`; });
  [[-30, -22], [20, -26], [40, -12]].forEach(([x, y]) => { o += `<rect x="${cx + x}" y="${g + y}" width="3" height="2" fill="#fff"/>`; });
  return o;
}

function brownie(g = G, sh = true) {
  const cx = 112; let o = sh ? shadow(58, cx + 10) : '';
  o += `<path d="M${cx - 40} ${g - 40} L${cx - 20} ${g - 56} L${cx + 62} ${g - 56} L${cx + 42} ${g - 40} Z" fill="#4E301D" stroke="${INK}" stroke-width="1.6"/>`;
  o += `<path d="M${cx - 20} ${g - 50} l14 4 l10 -5 l16 6 l12 -4 l14 5 M${cx - 8} ${g - 44} l22 -2 l18 3" fill="none" stroke="#7A5235" stroke-width="1.2"/>`;
  o += `<rect x="${cx - 40}" y="${g - 40}" width="82" height="40" fill="#3B2416" stroke="${INK}" stroke-width="1.6"/>`;
  o += `<path d="M${cx + 42} ${g - 40} L${cx + 62} ${g - 56} L${cx + 62} ${g - 16} L${cx + 42} ${g} Z" fill="#2B190F" stroke="${INK}" stroke-width="1.6"/>`;
  [[-28, -28], [-6, -18], [18, -30], [30, -12]].forEach(([x, y]) => { o += `<circle cx="${cx + x}" cy="${g + y}" r="2.2" fill="#5A3A24"/>`; });
  return o;
}

function bag(art) {
  const big = has(art, 'bag:1kg');
  const cx = 120; const w = big ? 132 : 108; const h = big ? 176 : 150; const y0 = G - h;
  let o = shadow(w * 0.5);
  o += `<path d="M${cx - w / 2} ${G} L${cx - w / 2 + 4} ${y0 + 14} L${cx + w / 2 - 4} ${y0 + 14} L${cx + w / 2} ${G} Z" fill="${KRAFT}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`;
  o += `<path d="M${cx - w / 2 + 4} ${y0 + 14} L${cx - w / 2 + 4} ${y0} L${cx + w / 2 - 4} ${y0} L${cx + w / 2 - 4} ${y0 + 14}" fill="${KRAFT_D}" stroke="${INK}" stroke-width="2"/>`;
  o += `<path d="M${cx - w / 2 + 6} ${y0 + 10} H${cx + w / 2 - 6}" stroke="${INK}" stroke-width="1" stroke-dasharray="3 3"/>`;
  o += `<circle cx="${cx + w / 2 - 20}" cy="${y0 + 32}" r="6" fill="${KRAFT_D}" stroke="${INK}" stroke-width="1.4"/><circle cx="${cx + w / 2 - 20}" cy="${y0 + 32}" r="2" fill="${INK}"/>`;
  const ly = y0 + h * 0.42;
  o += `<rect x="${cx - w / 2 + 12}" y="${ly}" width="${w - 24}" height="${h * 0.36}" rx="3" fill="${art.label}" stroke="${INK}" stroke-width="1.4"/>`;
  o += mark(cx, ly + 18, 9);
  o += `<text x="${cx}" y="${ly + 42}" text-anchor="middle" font-family="${SANS}" font-weight="700" font-size="${big ? 11 : 9.5}" letter-spacing="1.6" fill="${CHALK}">${esc(art.code)}</text>`;
  o += `<text x="${cx}" y="${ly + 54}" text-anchor="middle" font-family="${SANS}" font-weight="600" font-size="7" letter-spacing="1" fill="${CHALK}" opacity=".85">${big ? '1KG' : '250G'} · LOCKSIDE ROASTERS</text>`;
  return o;
}

const FOOD = {
  croissant: (a) => plate() + croissant(120, B, has(a, 'almond')),
  pain: () => plate() + pain(B, false),
  bun: (a) => plate() + bun(a, B, false),
  loaf: () => plate() + loaf(B, false),
  cookie: () => plate() + cookie(B, false),
  brownie: () => plate() + brownie(B, false),
  toast: (a) => plate() + toast(a),
  plate: bigPlate, pan, bowl, bap, muffin, toastie, focaccia, sandwich
};

/** Product imagery for shared/js/ordering.js: (product, art, { large }) → SVG markup. */
export function renderMedia(product, art = product.art, { large = false } = {}) {
  // Product photographs (menu.json → photo) take over from the drawings where they exist.
  // Cards and lists hide media from screen readers; the modal (large) describes the photo.
  const ph = product.photo;
  if (ph) {
    const set = ph.widths.map((w) => `${ph.src}-${w}.webp ${w}w`).join(', ');
    const sizes = large ? '(max-width: 719px) 100vw, 520px' : '(max-width: 719px) 50vw, 320px';
    return `<img class="photo" src="${esc(ph.src)}-800.webp" srcset="${esc(set)}" sizes="${sizes}" width="${ph.width}" height="${ph.height}" alt="${large ? esc(ph.alt) : ''}" loading="lazy" decoding="async">`;
  }
  if (!art) return `<div class="media-fallback" aria-hidden="true">${esc(product.name.charAt(0))}</div>`;
  if (art.type === 'cup') return cupSvg(art, { name: large ? cupName : '', large });
  if (art.type === 'bag') return svg(bag(art));
  const draw = FOOD[art.item];
  // Cropped to the counter so a plate fills a 4:3 tile.
  return svg(draw ? draw(art) : '', { box: '8 70 224 168' });
}
