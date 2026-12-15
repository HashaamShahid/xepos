// Urban Kitchen (FOS094) page wiring. Delivery only: the postcode decides the kitchen, the delivery
// time, the fee and the minimum order, so every page can set it (hero, header pill, delivery map)
// and every page reads it back. Shared FoodOS modules do the ordering, checkout and tracking.
import { $, $$, esc, money, moneyShort, setLocale, toast, toMinutes } from '../../../../shared/js/format.js';
import * as Data from '../../../../shared/js/demo-data-service.js';
import * as Basket from '../../../../shared/js/basket.js';
import { initNavigation } from '../../../../shared/js/navigation.js';
import { configureOrdering, initOrderPage, mountProductGrid, openProductModal, DIET_CODES } from '../../../../shared/js/ordering.js';
import { initCheckout } from '../../../../shared/js/checkout.js';
import { initTracking } from '../../../../shared/js/tracking.js';
import { initForm, RULES } from '../../../../shared/js/forms.js';
import { initOfferBar } from '../../../../shared/js/offer-bar.js';
import { renderMedia, zoneIndex, hexMapSvg, selectHex, legendHtml } from './art.js';

const page = document.body.dataset.page;
const star = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m12 2 3 6.9 7.5.7-5.7 5 1.7 7.4L12 18.3 5.5 22l1.7-7.4-5.7-5 7.5-.7z"/></svg>';
const dateLong = (iso) => new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
const dateParts = (iso) => {
  const d = new Date(`${iso}T12:00:00Z`);
  const f = (o) => new Intl.DateTimeFormat('en-GB', { ...o, timeZone: 'UTC' }).format(d);
  return { dow: f({ weekday: 'short' }), day: f({ day: 'numeric' }), mon: f({ month: 'short' }) };
};
const eta = (z) => `${z.etaMin}–${z.etaMax} min`;

// Shared state for this page load.
const S = { config: null, menu: null, content: null, locations: [], zones: {}, mediaById: {} };

async function boot() {
  const [config, menu, content, locations, media] = await Promise.all([Data.getConfig(), Data.getMenu(), Data.getContent(), Data.getLocations(), Data.getMedia()]);
  Object.assign(S, { config, menu, content, locations, zones: zoneIndex(locations), mediaById: Object.fromEntries(media.map((m) => [m.id, m])) });
  setLocale(config.business.locale, config.business.currency);
  Basket.initBasket(config.templateId);
  // This week's drop can go in the basket like any dish while it's live.
  const drop = dropState();
  if (drop.product) menu.byId[drop.product.id] = drop.product;
  Basket.reprice(menu.byId);
  if (Basket.getContext().mode !== 'delivery') Basket.setContext({ mode: 'delivery' });
  initNavigation();
  initOfferBar(undefined, { href: 'order.html' }).catch(() => {});
  configureOrdering({ renderMedia, menu, config });
  initPostcodePill();
  paintFooterHours();

  await PAGES[page]?.({ config, menu, content, locations });

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-order-product]');
    if (!b) return;
    e.preventDefault();
    openProductModal(menu.byId[b.dataset.orderProduct]);
  });
}

/* ---------- postcode: one check used by the hero, the header pill and the delivery map ---------- */
async function checkArea(value) {
  const res = await Data.checkDeliveryPostcode(value, { partial: true });
  if (res.ok) Basket.setContext({ mode: 'delivery', ...Basket.deliveryContext(res) });
  return res;
}

function resultHtml(res, { cta = '' } = {}) {
  if (res.reason === 'invalid') return '<p class="pres pres--err">Enter a postcode like B12 9QL, or just the first half, like B12.</p>';
  if (!res.ok) {
    const ask = `contact.html?topic=area&amp;pc=${encodeURIComponent(res.district)}`;
    return `<p class="pres pres--err"><strong>We don't deliver to ${esc(res.postcode)} yet.</strong> We pick new areas by where people ask from. <a class="link" href="${ask}">Ask us to come to ${esc(res.district)}</a></p>`;
  }
  const z = res.zone;
  const status = Data.getOpenStatus(res.location);
  // A nearer kitchen that's shut right now: say why this order comes from further away.
  const nearest = S.zones[res.district];
  const nearerShut = nearest && nearest.kitchen.id !== res.location.id && !Data.getOpenStatus(nearest.kitchen).open
    ? `<p class="pres__note">Our ${esc(nearest.kitchen.name)} kitchen is nearer but closed (${esc(Data.getOpenStatus(nearest.kitchen).label.replace(/^Closed · /, '').toLowerCase())}), so ${esc(res.location.name)} is cooking for you.</p>` : '';
  return `<div class="pres pres--ok">
    <p class="pres__head"><span class="pres__pc">${esc(res.postcode)}</span> ${esc(z.label)} · from ${esc(res.location.name)}</p>
    <dl class="pres__facts">
      <div><dt>Delivery</dt><dd>${eta(z)}</dd></div>
      <div><dt>Fee</dt><dd>${money(z.fee)}</dd></div>
      <div><dt>Minimum</dt><dd>${moneyShort(z.minOrder)}</dd></div>
    </dl>
    ${nearerShut}${status.open ? '' : `<p class="pres__note">${esc(res.location.name)} kitchen: ${esc(status.label)}. You can order ahead for later.</p>`}
    ${cta}</div>`;
}

/** Header pill + dialog, on every page. */
function initPostcodePill() {
  const pill = $('[data-postcode-pill]');
  if (!pill) return;
  const paint = () => {
    const c = Basket.getContext();
    const txt = $('[data-pill-text]', pill);
    if (c.postcode) {
      const when = c.eta ? ` · ${c.eta[0]}–${c.eta[1]} min` : '';
      txt.innerHTML = `<b>${esc(c.postcode)}</b><span class="dpill__eta">${esc(when)}</span>`;
      pill.setAttribute('aria-label', `Delivering to ${c.postcode}${c.eta ? `, ${c.eta[0]} to ${c.eta[1]} minutes` : ''}. Change postcode`);
      pill.classList.add('is-set');
    } else {
      txt.textContent = 'Add your postcode';
      pill.removeAttribute('aria-label');
      pill.classList.remove('is-set');
    }
  };
  paint();
  Basket.onChange(paint);

  let dlg;
  pill.addEventListener('click', () => {
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.className = 'modal pcdialog';
      dlg.setAttribute('aria-labelledby', 'pcd-h');
      dlg.innerHTML = `<button class="modal__close" type="button" aria-label="Close" data-close>×</button>
        <h2 class="h3" id="pcd-h">Where are we delivering?</h2>
        <form class="pcheck pcheck--light" novalidate>
          <label class="sr-only" for="pcd-pc">Postcode</label>
          <div class="pcheck__row"><input class="input pcheck__input" id="pcd-pc" name="postcode" autocomplete="postal-code" placeholder="B12 9QL" spellcheck="false" aria-describedby="pcd-res"><button class="btn btn--primary" type="submit">Check</button></div>
          <div class="pcheck__result" id="pcd-res" aria-live="polite"></div>
        </form>
        <p class="small muted">The first half is enough for now. <a class="link" href="locations.html#map">See the delivery map</a></p>`;
      document.body.append(dlg);
      dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); });
      $('form', dlg).addEventListener('submit', async (e) => {
        e.preventDefault();
        const res = await checkArea(e.target.postcode.value);
        $('.pcheck__result', dlg).innerHTML = resultHtml(res, { cta: '<button type="button" class="btn btn--primary btn--sm pres__go" data-close>Done</button>' });
        if (res.ok) toast(`Delivering to ${res.postcode}`);
      });
    }
    const c = Basket.getContext();
    $('input', dlg).value = c.postcode || '';
    $('.pcheck__result', dlg).innerHTML = '';
    dlg.showModal();
    $('input', dlg).focus();
  });
}

function paintFooterHours() {
  const el = $('[data-kitchen-hours]');
  if (!el) return;
  el.innerHTML = S.locations.map((l) => `<div><dt>${esc(l.name)}</dt><dd>${l.hours.map((h) => `${esc(h.days)} ${esc(h.open)}–${esc(h.close)}`).join('<br>')}</dd></div>`).join('');
}

/** Draws a map into [data-hexmap], lights up the current district and returns a select(pc) function. */
function mountMap(root, { title, onHex } = {}) {
  const box = $('[data-hexmap]', root);
  if (!box) return () => {};
  const map = S.content.areaMap;
  box.innerHTML = hexMapSvg(map, S.zones, { title });
  const legend = $('[data-hexmap-legend]', root);
  if (legend) legend.innerHTML = legendHtml(S.locations, { money: moneyShort });
  const select = (pc, kitchenId, animate = true) => {
    const k = S.locations.find((l) => l.id === kitchenId);
    selectHex(box, map, pc, k?.district, { animate });
  };
  if (onHex) {
    box.addEventListener('click', (e) => { const g = e.target.closest('.hx'); if (g) onHex(g.dataset.pc); });
  }
  const c = Basket.getContext();
  const pc = c.postcode && Data.normaliseDistrict(c.postcode)?.outward;
  if (pc) select(pc, c.locationId, false);
  return select;
}

/** Postcode form + map pairing (hero and delivery map page). */
function wireAreaForm(form, out, select, { cta = '' } = {}) {
  const run = async (value) => {
    const res = await checkArea(value);
    out.innerHTML = resultHtml(res, { cta: res.ok ? cta : '' });
    form.querySelector('.pcheck__row')?.classList.toggle('is-invalid', !res.ok);
    if (res.ok) select(res.district, res.location.id);
    else select(res.district || null, null);
    return res;
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); run(form.postcode.value); });
  const c = Basket.getContext();
  if (c.postcode) { form.postcode.value = c.postcode; run(c.postcode); }
  return (pc) => { form.postcode.value = pc; run(pc); };
}

/* ---------- the Thursday drop ---------- */
function seeded(str) {
  let h = 2166136261;
  for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 1000) / 1000;
}
/** Which drop this week, whether it's live and how many portions are left (sample numbers). */
function dropState() {
  const ev = S.content.events.find((e) => e.id === 'drop');
  const today = Data.isoDate();
  const now = Data.londonNow();
  const start = toMinutes(ev.start);
  const since = (now.day + 7 - 4) % 7; // days since Thursday
  const liveWindow = (since === 0 && now.minutes >= start) || (since >= 1 && since <= 3);
  const thursday = Data.addDays(today, liveWindow ? -since : (since === 0 ? 0 : 7 - since));
  const week = Math.floor((Date.parse(`${thursday}T12:00:00Z`) - Date.parse('2026-01-01T12:00:00Z')) / (7 * 864e5));
  const dish = S.content.drops[((week % S.content.drops.length) + S.content.drops.length) % S.content.drops.length];
  let left = ev.portions;
  if (liveWindow) {
    const hours = since * 24 + (now.minutes - start) / 60;
    const lasts = 52 + seeded(thursday) * 30; // usually gone by Saturday night or Sunday
    left = Math.max(0, Math.round(ev.portions * (1 - hours / lasts)));
  }
  const live = liveWindow && left > 0;
  const product = live ? {
    id: `drop-${dish.id}`, categoryId: 'drop', name: dish.name, description: dish.body, price: dish.price, available: true,
    dietary: dish.dietary || [], allergens: dish.allergens || [], spicy: dish.spicy, labels: ['Drop'], modifierGroups: [],
    photo: { ...S.mediaById[ev.photo], alt: `${dish.name}, this week's drop` }
  } : null;
  return { ev, dish, thursday, live, soldOut: liveWindow && !left, left, product,
    when: live ? `Live now · about ${left} portions left` : liveWindow ? 'Sold out · next drop Thursday at 17:00' : since === 0 ? `Goes live today at ${ev.start}` : `Goes live ${dateLong(thursday)} at ${ev.start}` };
}

function dropHtml(d, { big = false } = {}) {
  const ph = S.mediaById[d.ev.photo];
  const action = d.live
    ? `<button type="button" class="btn btn--primary" data-order-product="${esc(d.product.id)}">Add to basket · ${money(d.dish.price)}</button>`
    : `<a class="btn btn--primary" href="events.html#alerts-h">Get drop alerts</a>`;
  return `<div class="drop__photo"><img src="${ph.src}-800.webp" srcset="${ph.widths.map((w) => `${ph.src}-${w}.webp ${w}w`).join(', ')}" sizes="(max-width: 899px) 100vw, 50vw" width="1200" height="900" alt="" loading="lazy" decoding="async"></div>
    <div class="drop__copy">
      <p class="eyebrow">The Thursday drop</p>
      ${big ? '' : '<h2 id="drop-h">One new dish a week, until it runs out</h2>'}
      <p class="drop__status${d.live ? ' is-live' : ''}"><span class="drop__dot" aria-hidden="true"></span>${esc(d.when)}</p>
      <h3 class="drop__name">${esc(d.dish.name)}</h3>
      <p class="drop__body">${esc(d.dish.body)}</p>
      <p class="drop__price">${money(d.dish.price)} · ${d.ev.portions} portions a week · delivered from both kitchens</p>
      <div class="drop__actions">${action}${big ? '' : '<a class="btn btn--ghost" href="events.html">All drops &amp; pop-ups</a>'}</div>
    </div>`;
}

/* ---------- events: weekly, monthly ("first Saturday", "last Friday") and listed dates ---------- */
function occursOn(ev, iso) {
  const r = ev.repeat;
  const dow = Data.dayOfWeek(iso);
  const dom = Number(iso.slice(8, 10));
  if (r.skip?.includes(iso.slice(5))) return false;
  if (r.dates) return r.dates.includes(iso);
  if (r.weekly) return r.weekly.includes(dow);
  if (r.monthly) {
    if (dow !== r.monthly.day) return false;
    if (r.monthly.nth > 0) return Math.ceil(dom / 7) === r.monthly.nth;
    return Data.addDays(iso, 7).slice(5, 7) !== iso.slice(5, 7); // the last one in the month
  }
  return false;
}
function isOver(ev, iso) {
  if (iso !== Data.isoDate()) return iso < Data.isoDate();
  return Data.londonNow().minutes >= toMinutes(ev.end);
}
function occurrences(events, days) {
  const from = Data.isoDate();
  const out = [];
  for (let i = 0; i < days; i++) {
    const iso = Data.addDays(from, i);
    for (const ev of events) if (occursOn(ev, iso) && !isOver(ev, iso)) out.push({ ev, iso });
  }
  return out;
}

/* ---------- small renderers ---------- */
function reviewCards(reviews) {
  return reviews.map((r) => `<figure class="review">
    <div class="stars" role="img" aria-label="${r.rating} out of 5 stars">${star.repeat(r.rating)}</div>
    <blockquote>“${esc(r.text)}”</blockquote>
    <figcaption><strong>${esc(r.name)}</strong> · ${esc(r.location)} <span class="muted">via ${esc(r.source)} (sample)</span></figcaption></figure>`).join('');
}
function travelSteps(list, { photos = false } = {}) {
  return list.map((s, i) => {
    const ph = photos && S.mediaById[s.photo];
    return `<li class="tstepx">${ph ? `<img src="${ph.src}-800.webp" srcset="${ph.widths.map((w) => `${ph.src}-${w}.webp ${w}w`).join(', ')}" sizes="(max-width: 699px) 100vw, 33vw" width="1200" height="900" alt="${esc(ph.alt)}" loading="lazy" decoding="async">` : ''}
      <span class="tstepx__n" aria-hidden="true">${i + 1}</span><h3>${esc(s.title)}</h3><p>${esc(s.body)}</p></li>`;
  }).join('');
}
const dietAbbr = (p) => (p.dietary || []).map((d) => `<abbr class="diet diet--${d}" title="${esc(S.menu.dietaryKeys[d])}">${DIET_CODES[d] || ''}</abbr>`).join('');
const heat = (p) => (p.spicy ? `<span class="heat" role="img" aria-label="Spice level ${p.spicy} of 3">${'<i></i>'.repeat(p.spicy)}</span>` : '');

/* ---------- pages ---------- */
const PAGES = {
  async home({ menu, content }) {
    // Hero: postcode → map → menu
    const hero = $('.uhero');
    const select = mountMap(hero, { title: 'Delivery map of Birmingham postcode districts, shaded by delivery time from our two kitchens. The Where we deliver page has the same information as a table.', onHex: (pc) => fill(pc) });
    const fill = wireAreaForm($('[data-hero-postcode]'), $('[data-hero-result]'), select, { cta: '<a class="btn btn--primary btn--sm pres__go" href="#menu">See the menu <span aria-hidden="true">↓</span></a>' });

    // The whole menu, straight away
    const nav = $('[data-home-catnav]');
    nav.innerHTML = menu.categories.map((c) => `<a href="#m-${esc(c.id)}">${esc(c.short || c.name)}</a>`).join('');
    const list = $('[data-home-menu]');
    list.innerHTML = menu.categories.map((c) => `<section class="mcat" id="m-${esc(c.id)}" aria-labelledby="m-${esc(c.id)}-h">
      <header class="mcat__head"><h3 id="m-${esc(c.id)}-h">${esc(c.name)}</h3><p class="muted">${esc(c.blurb || '')}</p></header>
      <div class="pgrid" data-grid="${esc(c.id)}"></div></section>`).join('');
    menu.categories.forEach((c) => mountProductGrid($(`[data-grid="${c.id}"]`, list), menu.products.filter((p) => p.categoryId === c.id)));
    const spy = new IntersectionObserver((entries) => entries.forEach((en) => {
      if (!en.isIntersecting) return;
      $$('a', nav).forEach((a) => a.classList.toggle('is-active', a.getAttribute('href') === `#${en.target.id}`));
    }), { rootMargin: '-40% 0px -55% 0px' });
    $$('.mcat', list).forEach((s) => spy.observe(s));

    // Notes and the checkout bar follow the postcode and basket
    const bar = $('[data-go-bar]');
    const paint = () => {
      const { lines, context } = Basket.getState();
      const t = Basket.totals(lines, context, S.config.ordering);
      $('[data-menu-note]').innerHTML = context.postcode
        ? `Delivering to <b>${esc(context.postcode)}</b>${context.eta ? ` in ${context.eta[0]}–${context.eta[1]} min` : ''}. Minimum order ${moneyShort(t.minimum)}, free delivery over ${moneyShort(S.config.ordering.freeDeliveryOver)}.`
        : 'Add what you like. We check your address at checkout.';
      bar.hidden = !lines.length;
      document.body.classList.toggle('has-gobar', lines.length > 0);
      $('[data-go-count]', bar).textContent = `${Basket.count(lines)} item${Basket.count(lines) === 1 ? '' : 's'}`;
      $('[data-go-where]', bar).textContent = t.belowMinimum ? `${money(t.minimum - t.subtotal)} to the minimum` : context.postcode ? `To ${context.postcode}` : 'Postcode at checkout';
      $('[data-go-total]', bar).textContent = money(t.total);
    };
    Basket.onChange(paint);
    paint();

    $('[data-drop]').innerHTML = dropHtml(dropState());
    $('[data-travel]').innerHTML = travelSteps(content.travel);
    $('[data-reviews]').innerHTML = reviewCards(content.reviews);
    const next = occurrences(content.events.filter((e) => e.kind === 'popup'), 70)[0];
    if (next) $('[data-next-popup]').innerHTML = `<b>Next:</b> ${esc(next.ev.title)}, ${esc(dateLong(next.iso))}, ${esc(next.ev.start)}–${esc(next.ev.end)}`;
  },

  async order() { await initOrderPage(document); },

  async menu({ menu }) {
    const filters = [['vegan', 'Vegan'], ['vegetarian', 'Vegetarian'], ['mild', 'Not spicy']];
    const on = new Set();
    $('[data-menu-filters]').innerHTML = filters.map(([k, v]) => `<button type="button" class="chip" aria-pressed="false" data-f="${k}">${v}</button>`).join('');
    const match = (p) => [...on].every((f) => (f === 'mild' ? !p.spicy : f === 'vegetarian' ? p.dietary.some((d) => d === 'vegan' || d === 'vegetarian') : p.dietary.includes(f)));
    const draw = () => {
      let shown = 0;
      $('[data-menu-list]').innerHTML = menu.categories.map((c) => {
        const items = menu.products.filter((p) => p.categoryId === c.id && match(p));
        shown += items.length;
        if (!items.length) return '';
        return `<section class="mlist__cat" aria-labelledby="mc-${c.id}"><header class="mlist__head"><h2 id="mc-${c.id}">${esc(c.name)}</h2><p>${esc(c.blurb)}</p></header>
          <ul class="mlist__items" role="list">${items.map((p) => `<li class="mrow">
            <div class="mrow__img">${renderMedia(p)}</div>
            <div class="mrow__text"><h3>${esc(p.name)} ${dietAbbr(p)}${heat(p)}${p.promoLabel ? ` <span class="badge badge--accent">${esc(p.promoLabel)}</span>` : ''}${(p.labels || []).map((l) => ` <span class="badge badge--brand">${esc(l)}</span>`).join('')}</h3>
              <p>${esc(p.description)}</p>
              <p class="mrow__meta">${p.calories ? `${p.calories} kcal · ` : ''}${p.allergens.length ? `Contains ${p.allergens.map((a) => esc(menu.allergenKeys[a].toLowerCase())).join(', ')}` : 'None of the 14 major allergens'}</p></div>
            <div class="mrow__side"><span class="mrow__price">${p.promoPrice != null ? `<s><span class="sr-only">Was </span>${money(p.price)}</s> <strong><span class="sr-only">now </span>${money(p.promoPrice)}</strong>` : money(p.price)}</span><button type="button" class="btn btn--sm btn--primary" data-order-product="${esc(p.id)}">Add<span class="sr-only"> ${esc(p.name)}</span></button></div>
          </li>`).join('')}</ul></section>`;
      }).join('');
      $('[data-menu-empty]').hidden = shown > 0;
    };
    $('[data-menu-filters]').addEventListener('click', (e) => {
      const b = e.target.closest('[data-f]'); if (!b) return;
      const v = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', String(v));
      on[v ? 'add' : 'delete'](b.dataset.f);
      draw();
    });
    $('[data-menu-clear]').addEventListener('click', () => { on.clear(); $$('[data-f]').forEach((b) => b.setAttribute('aria-pressed', 'false')); draw(); });
    draw();
  },

  async checkout({ config, menu }) { await initCheckout(document, { config, menu }); },

  async confirmation({ config }) {
    initTracking(document, { config });
    // A small map of the ride: the kitchen that cooked it to the district it's going to.
    const ref = new URLSearchParams(location.search).get('ref');
    const order = Data.getOrder(config.templateId, ref) || { ...config.ordering.tracking.sampleOrder, locationId: 'digbeth' };
    const pc = order.postcode && Data.normaliseDistrict(order.postcode)?.outward;
    const ride = $('[data-ride]');
    if (pc && ride) {
      ride.innerHTML = `<div class="hexmap hexmap--mini" data-hexmap></div>`;
      const select = mountMap(ride, { title: 'Route from the kitchen to you' });
      select(pc, order.locationId);
    }
  },

  async locations({ locations }) {
    const root = $('.areamap');
    let fill;
    const select = mountMap(root, { title: 'Delivery map of Birmingham postcode districts, shaded by delivery zone. The table below the map has the same information.', onHex: (pc) => fill(pc) });
    fill = wireAreaForm($('[data-area-check]'), $('[data-area-result]'), select, { cta: '<a class="btn btn--primary btn--sm pres__go" href="order.html">Start my order</a>' });

    $('[data-zone-rows]').innerHTML = locations[0].deliveryZones.map((z, i) => `<tr><th scope="row"><span class="legend__sw legend__sw--z${i + 1}" aria-hidden="true"></span>${esc(z.label)}</th><td>${eta(z)}</td><td>${money(z.fee)}</td><td>${moneyShort(z.minOrder)}</td></tr>`).join('');
    const num = (pc) => Number(pc.slice(1));
    $('[data-district-rows]').innerHTML = [...S.content.areaMap.hexes].sort((a, b) => num(a.pc) - num(b.pc)).map((h) => {
      const z = S.zones[h.pc];
      return z ? `<tr><th scope="row">${h.pc}</th><td>${esc(h.name)}</td><td>${esc(z.kitchen.name)}</td><td>${eta(z)}</td><td>${money(z.fee)}</td><td>${moneyShort(z.minOrder)}</td></tr>`
        : `<tr class="is-out"><th scope="row">${h.pc}</th><td>${esc(h.name)}</td><td colspan="4">Not yet. <a class="link" href="contact.html?topic=area&amp;pc=${h.pc}">Ask us to come here</a></td></tr>`;
    }).join('');

    const today = Data.londonNow().day;
    const photos = { digbeth: 'arches', stirchley: 'kitchen' };
    $('[data-kitchens]').innerHTML = locations.map((l) => {
      const s = Data.getOpenStatus(l);
      const ph = S.mediaById[photos[l.id]];
      const z1 = l.deliveryZones[0].postcodes;
      return `<article class="kcard">
        <img class="kcard__img" src="${ph.src}-800.webp" srcset="${ph.widths.map((w) => `${ph.src}-${w}.webp ${w}w`).join(', ')}" sizes="(max-width: 899px) 100vw, 50vw" width="1200" height="900" alt="${esc(ph.alt)}" loading="lazy" decoding="async">
        <div class="kcard__body">
          <h3 class="kcard__name">${esc(l.name)} <span class="kcard__pc">${esc(l.district)}</span></h3>
          <p class="status ${s.open ? 'is-open' : 'is-closed'}">${esc(s.label)}</p>
          <p>${esc(l.note)}</p>
          <address>${l.address.map(esc).join(', ')}</address>
          <p class="small muted">Riders and deliveries only. ${esc(l.riders)}</p>
          <dl class="hours">${l.hours.map((h) => `<div${h.dayIndexes.includes(today) ? ' class="is-today"' : ''}><dt>${esc(h.days)}</dt><dd>${esc(h.open)}–${esc(h.close)}</dd></div>`).join('')}</dl>
          <p class="small">Fastest to ${z1.join(', ')}. <a class="link" href="tel:${esc(l.telephoneHref)}">${esc(l.telephone)}</a></p>
        </div></article>`;
    }).join('');
  },

  async events({ content }) {
    const d = dropState();
    $('[data-drop-card]').insertAdjacentHTML('beforeend', `<div class="drop__grid">${dropHtml(d, { big: true })}</div>`);
    const list = $('[data-event-list]');
    const all = occurrences(content.events, 56);
    let kind = 'all';
    const draw = () => {
      list.innerHTML = all.filter((o) => kind === 'all' || o.ev.kind === kind).map(({ ev, iso }) => {
        const p = dateParts(iso);
        return `<li class="evrow evrow--${ev.kind}">
          <p class="evrow__date"><span>${p.dow}</span><b>${p.day}</b><span>${p.mon}</span></p>
          <div class="evrow__text"><p class="evrow__kind">${ev.kind === 'popup' ? 'Pop-up · in person' : 'Drop · delivery'}</p>
            <h3>${esc(ev.title)}</h3><p>${esc(ev.start)}–${esc(ev.end)} · ${esc(ev.where)}</p></div>
          <a class="btn btn--sm ${ev.kind === 'popup' ? 'btn--ghost' : 'btn--primary'}" href="${ev.kind === 'popup' ? '#popups' : 'order.html'}">${ev.kind === 'popup' ? 'Find us' : 'Order'}<span class="sr-only">: ${esc(ev.title)}, ${esc(dateLong(iso))}</span></a>
        </li>`;
      }).join('') || '<li class="evrow"><p>Nothing in the next eight weeks.</p></li>';
    };
    $('[data-event-filter]').addEventListener('click', (e) => {
      const b = e.target.closest('[data-kind]'); if (!b) return;
      kind = b.dataset.kind;
      $$('[data-kind]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      draw();
    });
    draw();

    $('[data-popups]').innerHTML = content.events.filter((e) => e.kind === 'popup').map((ev) => {
      const ph = S.mediaById[ev.photo];
      const next = occurrences([ev], 70).slice(0, 2);
      return `<article class="pcardx">
        <img src="${ph.src}-800.webp" srcset="${ph.widths.map((w) => `${ph.src}-${w}.webp ${w}w`).join(', ')}" sizes="(max-width: 899px) 100vw, 50vw" width="1200" height="900" alt="${esc(ph.alt)}" loading="lazy" decoding="async">
        <div class="pcardx__body"><h3>${esc(ev.title)}</h3><p>${esc(ev.body)}</p>
          <address>${esc(ev.where)}</address>
          <p class="pcardx__next"><b>Next:</b> ${next.map((o) => `${esc(dateLong(o.iso))}, ${esc(ev.start)}–${esc(ev.end)}`).join('<br><b>Then:</b> ')}</p></div></article>`;
    }).join('');

    initForm($('[data-alerts]'), { onSubmit: () => Data.submitEnquiry('newsletter') });
  },

  async about({ content }) {
    $('[data-story-title]').textContent = content.story.title;
    $('[data-story]').innerHTML = content.story.paras.map((p) => `<p>${esc(p)}</p>`).join('');
    $('[data-facts]').innerHTML = content.story.facts.map((f) => `<div><dt>${esc(f.n)}</dt><dd>${esc(f.label)}</dd></div>`).join('');
    $('[data-travel]').innerHTML = travelSteps(content.travel, { photos: true });
  },

  async contact({ content, locations }) {
    $('[data-call-list]').innerHTML = locations.map((l) => {
      const s = Data.getOpenStatus(l);
      return `<li><span><strong>${esc(l.name)} kitchen</strong><span class="status ${s.open ? 'is-open' : 'is-closed'}">${esc(s.label)}</span></span><a class="btn btn--ghost btn--sm" href="tel:${esc(l.telephoneHref)}">${esc(l.telephone)}</a></li>`;
    }).join('');
    $('[data-faqs]').innerHTML = content.faqs.map((f) => `<details><summary>${esc(f.q)}</summary><div><p>${esc(f.a)}</p></div></details>`).join('');

    RULES.orderRef = (v) => v.trim() === '' || /^#?\d{4}$/.test(v.trim()) || 'Order numbers are four digits, for example 1042';
    RULES.district = (v) => v.trim() === '' || Boolean(Data.normaliseDistrict(v)) || 'Enter a postcode, for example B23 6AB, or just B23';
    const form = $('[data-contact-form]');
    const topic = () => form.topic.value;
    const paint = () => $$('[data-topic-field]', form).forEach((f) => { f.hidden = f.dataset.topicField !== topic(); });
    form.addEventListener('change', (e) => { if (e.target.name === 'topic') paint(); });
    const q = new URLSearchParams(location.search);
    if (q.get('topic') && form.querySelector(`input[name="topic"][value="${CSS.escape(q.get('topic'))}"]`)) form.topic.value = q.get('topic');
    if (q.get('pc')) form.postcode.value = q.get('pc').toUpperCase().slice(0, 8);
    if (topic() === 'area' && form.postcode.value) form.message.value = `Please deliver to ${form.postcode.value}.`;
    paint();
    initForm(form, {
      onSubmit: () => Data.submitEnquiry('contact'),
      onSuccess: () => {
        const t = { order: 'We\'d reply within the hour while the kitchens are open. Demo: nothing was sent.', area: 'Thanks. Every request counts when we choose where to go next. Demo: nothing was sent.', collab: 'We\'d reply within a couple of days. Demo: nothing was sent.' };
        $('[data-success-text]').textContent = t[topic()] || 'We\'d reply within a day. Demo: nothing was sent.';
      }
    });
  },

  async allergens({ menu }) {
    const keys = Object.entries(menu.allergenKeys);
    $('[data-allergen-table]').innerHTML = `<table class="dtable allergen-table"><caption class="sr-only">Allergens in each dish (sample data)</caption>
      <thead><tr><th scope="col">Dish</th>${keys.map(([, v]) => `<th scope="col"><span>${esc(v)}</span></th>`).join('')}</tr></thead>
      <tbody>${menu.categories.map((c) => `<tr class="allergen-table__cat"><th scope="rowgroup" colspan="${keys.length + 1}">${esc(c.name)}</th></tr>${menu.products.filter((p) => p.categoryId === c.id).map((p) => `<tr><th scope="row">${esc(p.name)}</th>${keys.map(([k, v]) => (p.allergens || []).includes(k) ? `<td class="has"><span aria-hidden="true">●</span><span class="sr-only">Contains ${esc(v)}</span></td>` : '<td><span class="sr-only">No</span></td>').join('')}</tr>`).join('')}`).join('')}</tbody></table>`;
  }
};

boot().catch((e) => { console.error(e); toast('Something went wrong loading this page. Please refresh.'); });
