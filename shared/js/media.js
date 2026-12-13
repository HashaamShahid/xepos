// Responsive photography from data/media.json, plus the shared gallery with filters and lightbox.
// A media item is { id, src, alt, credit, creditUrl, tags, focus } where src is either a local
// path (assets/images/x.webp) or an Unsplash photo id (photo-123…), served through its image CDN.
import { $, $$, esc } from './format.js';

const WIDTHS = [480, 800, 1200, 1600, 2200];
const isCdn = (src) => /^photo-/.test(src);
const cdn = (src, w, q = 72) => `https://images.unsplash.com/${src}?auto=format&fit=crop&w=${w}&q=${q}`;

/** <img> markup with srcset for one media item. */
export function img(item, { sizes = '100vw', eager = false, className = '', alt } = {}) {
  if (!item) return '';
  const a = esc(alt ?? item.alt);
  const pos = item.focus ? ` style="object-position:${esc(item.focus)}"` : '';
  const load = eager ? 'fetchpriority="high"' : 'loading="lazy"';
  if (!isCdn(item.src)) return `<img class="${className}" src="${esc(item.src)}" alt="${a}" ${load} decoding="async"${pos}>`;
  const srcset = WIDTHS.map((w) => `${cdn(item.src, w)} ${w}w`).join(', ');
  return `<img class="${className}" src="${cdn(item.src, 1200)}" srcset="${srcset}" sizes="${esc(sizes)}" alt="${a}" ${load} decoding="async"${pos}>`;
}

/** Replaces every <… data-media="id" data-sizes="…"> placeholder with its photo. */
export function mountMedia(media, root = document) {
  const byId = Object.fromEntries(media.map((m) => [m.id, m]));
  $$('[data-media]', root).forEach((el) => {
    const item = byId[el.dataset.media];
    if (!item) return;
    el.insertAdjacentHTML('afterbegin', img(item, { sizes: el.dataset.sizes || '100vw', eager: el.hasAttribute('data-eager'), className: 'media' }));
  });
}

/**
 * Gallery: filter chips ([data-gallery-filters]), grid ([data-gallery-grid]) and a
 * <dialog> lightbox with previous/next, arrow keys and captions.
 */
export function initGallery(root, items) {
  const grid = $('[data-gallery-grid]', root);
  const filters = $('[data-gallery-filters]', root);
  const tags = [...new Set(items.flatMap((i) => i.tags || []))];
  let shown = items;

  if (filters) {
    filters.innerHTML = ['All', ...tags].map((t, i) => `<button type="button" aria-pressed="${i === 0}" data-tag="${esc(t)}">${esc(t)}</button>`).join('');
    filters.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      $$('button', filters).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      shown = b.dataset.tag === 'All' ? items : items.filter((i) => i.tags?.includes(b.dataset.tag));
      paint();
    });
  }

  const paint = () => {
    grid.innerHTML = shown.map((m, i) => `<li class="gal__item gal__item--${esc(m.shape || 'land')}">
      <button type="button" class="gal__btn" data-open="${i}" aria-label="View larger: ${esc(m.alt)}">${img(m, { sizes: '(min-width:900px) 33vw, (min-width:600px) 50vw, 100vw' })}</button></li>`).join('');
  };
  paint();

  const dlg = document.createElement('dialog');
  dlg.className = 'lightbox';
  dlg.setAttribute('aria-label', 'Photo viewer');
  dlg.innerHTML = `<figure class="lightbox__fig"><div class="lightbox__img" data-lb-img></div><figcaption data-lb-cap></figcaption></figure>
    <button type="button" class="lightbox__close" data-lb-close aria-label="Close photo viewer">×</button>
    <button type="button" class="lightbox__nav lightbox__nav--prev" data-lb-step="-1" aria-label="Previous photo">‹</button>
    <button type="button" class="lightbox__nav lightbox__nav--next" data-lb-step="1" aria-label="Next photo">›</button>`;
  document.body.append(dlg);
  let at = 0;
  const show = (i) => {
    at = (i + shown.length) % shown.length;
    const m = shown[at];
    $('[data-lb-img]', dlg).innerHTML = img(m, { sizes: '92vw', eager: true });
    $('[data-lb-cap]', dlg).innerHTML = `<span>${esc(m.caption || m.alt)}</span><span class="lightbox__count">${at + 1} / ${shown.length}${m.credit ? ` · Photo: <a href="${esc(m.creditUrl)}" target="_blank" rel="noopener">${esc(m.credit)}</a>` : ''}</span>`;
  };
  grid.addEventListener('click', (e) => {
    const b = e.target.closest('[data-open]'); if (!b) return;
    show(Number(b.dataset.open)); dlg.showModal();
  });
  dlg.addEventListener('click', (e) => {
    if (e.target.closest('[data-lb-close]') || e.target === dlg) dlg.close();
    const s = e.target.closest('[data-lb-step]'); if (s) show(at + Number(s.dataset.lbStep));
  });
  dlg.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') show(at + 1);
    if (e.key === 'ArrowLeft') show(at - 1);
  });
}
