// Chicken Express imagery: menu photos (self-hosted Unsplash WebP sets from menu.json) and the lime deal sticker.
const INK = '#2B1A10';
const LIME = '#C6F432';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/**
 * A product photo. Cards and thumbnails sit next to the product name, so their photo is decorative (empty alt);
 * the product dialog (large) describes it. Falls back to the product's initial if a photo is missing.
 */
export function renderMedia(product, _art, { large = false, sizes, eager = false } = {}) {
  const ph = product.photo;
  if (!ph) return `<div class="media-fallback" aria-hidden="true">${esc(product.name.charAt(0))}</div>`;
  const set = ph.widths.map((w) => `${esc(ph.src)}-${w}.webp ${w}w`).join(', ');
  const sz = sizes || (large ? '(min-width: 700px) 560px, 100vw' : '(min-width: 1100px) 320px, (min-width: 640px) 45vw, 92vw');
  return `<img class="photo" src="${esc(ph.src)}-${ph.widths.includes(800) ? 800 : ph.widths[0]}.webp" srcset="${set}" sizes="${sz}" width="${ph.width}" height="${ph.height}" alt="${large ? esc(ph.alt) : ''}" ${eager ? 'fetchpriority="high"' : 'loading="lazy" decoding="async"'}>`;
}

const star = (cx, cy, r1, r2, n = 14) => {
  let d = '';
  for (let i = 0; i < n * 2; i++) { const t = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2; const r = i % 2 ? r2 : r1; d += `${i ? 'L' : 'M'}${(cx + Math.cos(t) * r).toFixed(1)} ${(cy + Math.sin(t) * r).toFixed(1)}`; }
  return `${d}Z`;
};

/** The deal sticker: a lime starburst with the price, used in the hero and on deal cards. */
export function priceSticker(price, { was = '', size = 150, note = 'TODAY ONLY' } = {}) {
  return `<svg class="sticker" viewBox="0 0 160 160" width="${size}" height="${size}" aria-hidden="true">
    <path d="${star(80, 80, 76, 62, 18)}" fill="${LIME}" stroke="${INK}" stroke-width="4.5" stroke-linejoin="round"/>
    ${was ? `<text x="80" y="52" text-anchor="middle" font-family="Albert Sans, sans-serif" font-weight="700" font-size="15" fill="${INK}" text-decoration="line-through">${was}</text>` : ''}
    <text x="80" y="${was ? 96 : 92}" text-anchor="middle" font-family="Kanit, Impact, sans-serif" font-style="italic" font-weight="900" font-size="${price.length > 5 ? 36 : 42}" fill="${INK}">${price}</text>
    <text x="80" y="${was ? 118 : 114}" text-anchor="middle" font-family="Kanit, Impact, sans-serif" font-weight="800" font-size="13" letter-spacing="1.5" fill="${INK}">${note}</text></svg>`;
}
