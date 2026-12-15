// Urban Kitchen (FOS094): product photographs and the delivery zone for each postcode district.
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
