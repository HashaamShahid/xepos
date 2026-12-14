// Spice House (FOS013) page wiring. Shared FoodOS modules do the work; this file supplies the
// artwork, the curry builder and the numbered takeaway menu, and decides what each page mounts.
import { $, $$, esc, money, moneyShort, setLocale, toast } from '../../../../shared/js/format.js';
import * as Data from '../../../../shared/js/demo-data-service.js';
import * as Basket from '../../../../shared/js/basket.js';
import { initNavigation } from '../../../../shared/js/navigation.js';
import { configureOrdering, initOrderPage, mountProductGrid, openProductModal } from '../../../../shared/js/ordering.js';
import { initCheckout } from '../../../../shared/js/checkout.js';
import { initTracking } from '../../../../shared/js/tracking.js';
import { initOfferBar } from '../../../../shared/js/offer-bar.js';
import { initForm } from '../../../../shared/js/forms.js';
import { initManageBooking, initReservations } from '../../../../shared/js/reservations.js';
import { ART_DEFS, artSvg, currySvg, renderMedia } from './art.js';

const page = document.body.dataset.page;
const star = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m12 2 3 6.9 7.5.7-5.7 5 1.7 7.4L12 18.3 5.5 22l1.7-7.4-5.7-5 7.5-.7z"/></svg>';
const HEAT = ['Mild', 'Medium', 'Hot', 'Extra hot'];
const chillies = (n, label = true) => `<span class="chillies"${label ? ` title="${HEAT[n]}"` : ''}>${'<i></i>'.repeat(n)}${label ? `<span class="sr-only">${HEAT[n]}</span>` : ''}</span>`;
// Default heat of a product: the option marked default in its "heat" group (0 mild … 3 extra hot).
const heatOf = (p) => {
  const g = p.modifierGroups.find((x) => x.id === 'heat');
  const i = g ? g.options.findIndex((o) => o.default) : -1;
  return i >= 0 && g.options.length === 4 ? i : null;
};

async function boot() {
  // Gradients for every drawing, mounted once (never inside a hidden tab or dialog).
  document.body.insertAdjacentHTML('afterbegin', `<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">${ART_DEFS}</svg>`);
  const [config, menu] = await Promise.all([Data.getConfig(), Data.getMenu()]);
  setLocale(config.business.locale, config.business.currency);
  Basket.initBasket(config.templateId);
  Basket.reprice(menu.byId);
  initOfferBar().catch(() => {});
  initNavigation();
  configureOrdering({ renderMedia, menu, config });

  // Any element with data-order-product opens that dish; data-preset="protein:lamb" pre-selects options.
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-order-product]');
    if (!b) return;
    e.preventDefault();
    const preset = b.dataset.preset ? Object.fromEntries(b.dataset.preset.split(',').map((kv) => kv.split(':'))) : null;
    openProductModal(menu.byId[b.dataset.orderProduct], { preset });
  });

  const run = PAGES[page];
  if (run) await run({ config, menu });
}

/* ---------- shared bits ---------- */
function startOrderForm(form) {
  if (!form) return;
  const paint = () => {
    const mode = form.querySelector('input[name="mode"]:checked')?.value;
    $('[data-pc]', form).hidden = mode !== 'delivery';
    $('[data-go]', form).textContent = mode === 'delivery' ? 'Check my postcode' : 'Start my order';
  };
  form.addEventListener('change', paint);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const mode = form.querySelector('input[name="mode"]:checked').value;
    const msg = $('[data-msg]', form);
    const [loc] = await Data.getLocations();
    if (mode === 'collection') { Basket.setContext({ mode, locationId: loc.id }); location.href = 'order.html'; return; }
    const res = await Data.checkDeliveryPostcode(form.postcode.value);
    if (!res.ok) {
      msg.hidden = false;
      msg.textContent = res.reason === 'invalid' ? 'Enter a full UK postcode, for example B12 9RT.' : `We don't deliver to ${res.postcode} yet. Collection is always open, with 10% off orders over £15.`;
      form.postcode.focus();
      return;
    }
    Basket.setContext({ mode, postcode: res.postcode, locationId: res.location.id });
    location.href = 'order.html';
  });
  paint();
}

function reviewCards(reviews) {
  return reviews.map((r) => `<figure class="review">
    <div class="stars" role="img" aria-label="${r.rating} out of 5 stars">${star.repeat(r.rating)}</div>
    <blockquote>“${esc(r.text)}”</blockquote>
    <figcaption><strong>${esc(r.name)}</strong>, ${esc(r.location)} <span class="muted">via ${esc(r.source)} (sample)</span></figcaption></figure>`).join('');
}

function hoursTable(loc) {
  const today = Data.londonNow().day;
  return `<table class="hours"><caption class="sr-only">Opening hours</caption><tbody>${loc.hours.map((h) => `<tr${h.dayIndexes.includes(today) ? ' class="is-today"' : ''}><th scope="row">${esc(h.days)}${h.dayIndexes.includes(today) ? ' <small>today</small>' : ''}</th><td>${esc(h.open)}–${h.close === '00:00' ? 'midnight' : esc(h.close)}</td></tr>`).join('')}</tbody></table>`;
}

const openLine = (loc) => { const s = Data.getOpenStatus(loc); return `<span class="status ${s.open ? 'is-open' : 'is-closed'}">${esc(s.label)}</span>`; };

// Stylised streets: a recognisable "map" without loading a third-party map.
function mapArt() {
  const roads = ['M0 120 L600 96', 'M0 260 L600 300', 'M150 0 L190 400', 'M420 0 L380 400', 'M0 30 L600 10'];
  return `<svg viewBox="0 0 600 400" preserveAspectRatio="xMidYMid slice"><rect width="600" height="400" fill="#E9DDBF"/>
    <g fill="#DCCCA6">${[[30, 140, 100, 90], [220, 140, 140, 100], [440, 130, 140, 110], [30, 290, 100, 90], [220, 310, 130, 90], [440, 320, 140, 80], [220, 30, 140, 50]].map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6"/>`).join('')}</g>
    <g stroke="#FFF8EB" stroke-width="22" fill="none" stroke-linecap="round">${roads.map((d) => `<path d="${d}"/>`).join('')}</g>
    <text x="300" y="92" font-family="Hind,sans-serif" font-size="15" font-weight="700" fill="#8A7650" text-anchor="middle" transform="rotate(-2 300 92)">LADYPOOL ROAD</text>
    <g transform="translate(300 168)"><circle r="36" fill="rgba(194,50,31,.16)"/><path d="M0 16C-18-2-18-24 0-28 18-24 18-2 0 16Z" fill="#C2321F"/><circle cy="-12" r="6" fill="#FFF8EB"/></g></svg>`;
}

/* ---------- the curry builder (homepage hero) ---------- */
const PROTEIN_NAME = { chicken: 'Chicken', 'chicken-tikka': 'Chicken tikka', lamb: 'Lamb', prawn: 'King prawn', paneer: 'Paneer', veg: 'Vegetable' };
function dishName(sauce, protein) {
  if (sauce.id === 'tikka-masala') return protein.startsWith('chicken') ? 'Chicken tikka masala' : `${PROTEIN_NAME[protein]} tikka masala`;
  if (sauce.id === 'butter-chicken') return protein.startsWith('chicken') ? 'Butter chicken' : `${PROTEIN_NAME[protein]} makhani`;
  return `${PROTEIN_NAME[protein]} ${sauce.name.toLowerCase()}`;
}

function initBuilder(form, menu) {
  const sauces = menu.products.filter((p) => p.categoryId === 'curries');
  const state = { sauce: sauces.find((s) => s.id === 'tikka-masala') || sauces[0], protein: null, heat: null, heatTouched: false };
  const group = (p, id) => p.modifierGroups.find((g) => g.id === id);
  const art = $('[data-builder-art]');

  $('[data-sauces]', form).innerHTML = sauces.map((s) => `<label class="chip-r"><input type="radio" name="sauce" value="${esc(s.id)}"${s === state.sauce ? ' checked' : ''}><span><i style="--sauce:${esc(s.art.sauce)}"></i>${esc(s.name.replace(' (makhani)', ''))}</span></label>`).join('');
  const proteins = group(state.sauce, 'protein').options;
  $('[data-proteins]', form).innerHTML = proteins.map((o) => `<label class="chip-r"><input type="radio" name="protein" value="${esc(o.id)}"><span>${esc(PROTEIN_NAME[o.id])}</span></label>`).join('');
  $('[data-heat]', form).innerHTML = HEAT.map((h, i) => `<label class="heat__opt" style="--i:${i}"><input type="radio" name="heat" value="${i}"><span>${chillies(i, false)}<b>${h}</b></span></label>`).join('');

  const paint = (stir) => {
    const s = state.sauce;
    const pg = group(s, 'protein'); const hg = group(s, 'heat');
    if (!pg.options.some((o) => o.id === state.protein)) state.protein = pg.options.find((o) => o.default).id;
    if (!state.heatTouched) state.heat = hg.options.findIndex((o) => o.default);
    form.protein.value = state.protein; form.heat.value = String(state.heat);
    const sel = { protein: { [state.protein]: 1 }, heat: { [hg.options[state.heat].id]: 1 } };
    const name = dishName(s, state.protein);
    $('[data-sauce-desc]', form).textContent = s.description;
    $('[data-builder-name]', form).textContent = `${name}, ${HEAT[state.heat].toLowerCase()}`;
    $('[data-builder-price]', form).textContent = money(Basket.unitPrice(s, sel));
    $('[data-builder-no]').textContent = s.number;
    art.innerHTML = currySvg({ ...s.art, layers: [`p-${state.protein}`, `h-${state.heat}`] }, { seed: s.id, title: `${name}, ${HEAT[state.heat].toLowerCase()}, seen from above` });
    const mini = $('[data-builder-mini]', form);
    if (mini) mini.innerHTML = art.innerHTML.replace(/<title>.*?<\/title>/, '');
    if (stir) { art.classList.remove('is-stirring'); void art.offsetWidth; art.classList.add('is-stirring'); }
    return { sel, name };
  };
  form.addEventListener('change', (e) => {
    if (e.target.name === 'sauce') state.sauce = sauces.find((s) => s.id === e.target.value);
    if (e.target.name === 'protein') state.protein = e.target.value;
    if (e.target.name === 'heat') { state.heat = Number(e.target.value); state.heatTouched = true; }
    paint(true);
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const { sel, name } = paint(false);
    Basket.addLine(state.sauce, sel, 1);
    toast(`${name} (${HEAT[state.heat].toLowerCase()}) added. Add rice and a naan?`);
    const btn = $('button[type="submit"]', form);
    btn.textContent = 'Add another';
    if (!$('[data-builder-next]', form)) $('.builder__go', form).insertAdjacentHTML('afterend', '<p class="builder__next" data-builder-next><a href="order.html#cat-rice">Add rice &amp; bread</a> · <a href="order.html#basket">View basket</a></p>');
  });
  paint(false);
}

/* ---------- the numbered takeaway menu ---------- */
function menuRow(p, menu) {
  const heat = heatOf(p);
  const diet = (p.dietary || []).map((d) => `<span class="diet diet--${d}">${d === 'vegetarian' ? 'V' : d === 'vegan' ? 'VG' : 'H'}<span class="sr-only"> ${esc(menu.dietaryKeys[d])}</span></span>`).join('');
  const price = p.promoPrice != null ? `<s><span class="sr-only">Was </span>${money(p.price)}</s> <b><span class="sr-only">now </span>${money(p.promoPrice)}</b>` : `<b>${money(p.price)}</b>`;
  return `<li class="mrow${p.available ? '' : ' is-unavailable'}">
    <span class="mrow__no" aria-hidden="true">${p.number}</span>
    <div class="mrow__text"><h3><span class="sr-only">Number ${p.number}: </span>${esc(p.name)}</h3>${heat ? chillies(heat) : ''}${diet}${p.promoLabel ? ` <span class="badge badge--accent">${esc(p.promoLabel)}</span>` : ''}
      <p>${esc(p.description)}</p></div>
    <span class="mrow__dots" aria-hidden="true"></span>
    <span class="mrow__price">${price}</span>
    <button type="button" class="mrow__add" data-order-product="${esc(p.id)}" aria-label="Add ${esc(p.name)}">+</button></li>`;
}

function curryGrid(curries) {
  const opts = curries[0].modifierGroups.find((g) => g.id === 'protein').options;
  const cols = ['chicken', 'chicken-tikka', 'lamb', 'prawn', 'paneer', 'veg'];
  const priceFor = (p, id) => {
    const g = p.modifierGroups.find((x) => x.id === 'protein');
    const o = g.options.find((x) => x.id === id);
    return (p.promoPrice ?? p.price) + (o?.price || 0);
  };
  return `<div class="table-scroll cgrid" tabindex="0" role="region" aria-label="Curry prices by filling, scrolls sideways">
    <table><caption class="sr-only">Curry prices: each sauce with each filling</caption>
      <thead><tr><th scope="col">Sauce</th>${cols.map((c) => `<th scope="col">${esc(PROTEIN_NAME[c])}</th>`).join('')}</tr></thead>
      <tbody>${curries.map((p) => `<tr>
        <th scope="row"><span class="mrow__no" aria-hidden="true">${p.number}</span><span class="cgrid__name"><b><span class="sr-only">Number ${p.number}: </span>${esc(p.name)}</b> ${chillies(heatOf(p) ?? 1)}<small>${esc(p.description)}</small></span></th>
        ${cols.map((c) => `<td><button type="button" class="cgrid__btn" data-order-product="${esc(p.id)}" data-preset="protein:${c}" aria-label="${esc(dishName(p, c))}, ${money(priceFor(p, c))}">${money(priceFor(p, c))}</button></td>`).join('')}
      </tr>`).join('')}</tbody></table></div>
    <p class="small muted cgrid__note">Tap a price to choose your heat and add it. ${esc(opts.find((o) => o.id === 'veg') ? 'Vegetable curries are £1 less than chicken.' : '')}</p>`;
}

/* ---------- pages ---------- */
const PAGES = {
  async home({ menu }) {
    initBuilder($('[data-builder]'), menu);
    startOrderForm($('[data-start-order]'));
    const [loc] = await Data.getLocations();
    const content = await Data.getContent();
    $('[data-open-status]').innerHTML = openLine(loc);
    mountProductGrid($('[data-featured]'), menu.products.filter((p) => p.featured && p.categoryId !== 'meals').slice(0, 8));
    mountProductGrid($('[data-meals]'), menu.products.filter((p) => p.categoryId === 'meals'));
    const house = menu.byId['balti-house'];
    $('[data-balti-art]').innerHTML = renderMedia(house, house.art, { large: true });
    const tue = content.offers.find((o) => o.id === 'balti-tuesday');
    const live = tue && Data.offerStatus(tue, Data.offerClock().date).active;
    $('[data-balti-deal]').innerHTML = live ? '<b>On tonight:</b> Balti Tuesday, every balti £8.95.' : '<b>Every Tuesday:</b> every balti £8.95.';
    $('[data-reviews]').innerHTML = reviewCards(content.reviews.slice(0, 3));
    $('[data-hours]').innerHTML = hoursTable(loc);
    $('[data-postcodes]').innerHTML = loc.deliveryPostcodes.map((pc) => `<li>${esc(pc)}</li>`).join('');
  },

  async order() { await initOrderPage(document); },

  async menu({ menu }) {
    $('[data-menu-jump]').innerHTML = menu.categories.map((c) => `<a href="#m-${esc(c.id)}">${esc(c.short || c.name)}</a>`).join('');
    $('[data-tmenu]').innerHTML = menu.categories.map((c) => {
      const items = menu.products.filter((p) => p.categoryId === c.id);
      const first = items[0]?.number; const last = items.at(-1)?.number;
      return `<section class="msec msec--${esc(c.id)}" id="m-${esc(c.id)}" aria-labelledby="m-${esc(c.id)}-h">
        <header class="msec__head"><h2 id="m-${esc(c.id)}-h">${esc(c.name)}</h2><span class="msec__range" aria-hidden="true">${first}–${last}</span><p>${esc(c.blurb || '')}</p></header>
        ${c.id === 'curries' ? curryGrid(items) : `<ul class="mlist" role="list">${items.map((p) => menuRow(p, menu)).join('')}</ul>`}
      </section>`;
    }).join('');
    const target = location.hash && document.getElementById(location.hash.slice(1));
    if (target) target.scrollIntoView({ block: 'start' });
  },

  async checkout({ config, menu }) { await initCheckout(document, { config, menu }); },
  async confirmation({ config }) { initTracking(document, { config }); },

  async offers({ menu }) {
    const content = await Data.getContent();
    const { date } = Data.offerClock();
    $('[data-offers]').innerHTML = content.offers.map((o) => {
      const live = o.schedule && Data.offerStatus(o, date).active;
      return `<article class="deal deal--${esc(o.style)}" id="offer-${esc(o.id)}">
      ${live ? '<span class="deal__live">On now</span>' : ''}
      <p class="deal__kicker">${esc(o.kicker)}</p><h2 class="deal__title">${esc(o.title)}</h2><p>${esc(o.body)}</p>
      ${o.productId ? `<button type="button" class="btn ${o.style === 'turmeric' || o.style === 'red' ? '' : 'btn--primary'}" data-order-product="${esc(o.productId)}">${esc(o.cta)}</button>` : `<a class="btn ${o.style === 'turmeric' || o.style === 'red' ? '' : 'btn--primary'}" href="${esc(o.href)}">${esc(o.cta)}</a>`}
    </article>`;
    }).join('');
    mountProductGrid($('[data-meals]'), menu.products.filter((p) => p.categoryId === 'meals'));
    const target = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (target) target.scrollIntoView({ block: 'start' });
  },

  async reservations({ config }) {
    $('[data-occasions]').insertAdjacentHTML('beforeend', config.reservations.occasions.map((o) => `<option>${esc(o)}</option>`).join(''));
    await initReservations($('[data-reservations]'), { config });
  },
  async booking({ config }) { await initManageBooking($('[data-manage]'), { config }); },

  async catering() {
    const { catering } = await Data.getContent();
    $('[data-services]').innerHTML = catering.services.map((s, i) => `<article class="svc-card svc-card--${i}"><h2 class="h3">${esc(s.title)}</h2><p>${esc(s.body)}</p></article>`).join('');
    $('[data-trays]').innerHTML = catering.trays.map((t) => `<li><span><b>${esc(t.name)}</b><small>${esc(t.serves)}</small></span><span class="mrow__dots" aria-hidden="true"></span><b class="trays__price">${moneyShort(t.price)}</b></li>`).join('');
    initForm($('[data-enquiry-form]'), { onSubmit: () => Data.submitEnquiry('catering') });
  },

  async gallery({ menu }) {
    const wall = $('[data-wall]');
    wall.innerHTML = menu.products.map((p) => `<li class="wall__item" data-cat="${esc(p.categoryId)}">
      <button type="button" class="wall__btn" data-order-product="${esc(p.id)}" aria-label="Order ${esc(p.name)}, ${money(p.promoPrice ?? p.price)}">
        <span class="wall__art">${renderMedia(p)}</span>
        <span class="wall__cap"><span class="wall__no">${p.number}</span><span>${esc(p.name)}</span><b>${money(p.promoPrice ?? p.price)}</b></span>
      </button></li>`).join('');
    const filters = $('[data-wall-filters]');
    filters.innerHTML = [{ id: 'all', short: 'Everything' }, ...menu.categories].map((c, i) => `<button type="button" class="chip" aria-pressed="${i === 0}" data-f="${esc(c.id)}">${esc(c.short || c.name)}</button>`).join('');
    filters.addEventListener('click', (e) => {
      const b = e.target.closest('[data-f]'); if (!b) return;
      $$('[data-f]', filters).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      $$('.wall__item', wall).forEach((li) => { li.hidden = b.dataset.f !== 'all' && li.dataset.cat !== b.dataset.f; });
    });
  },

  async about({ menu }) {
    const { story } = await Data.getContent();
    $('[data-story]').innerHTML = story.map((s) => `<li><span class="years__y">${esc(s.year)}</span><p>${esc(s.text)}</p></li>`).join('');
    $('[data-about-art]').innerHTML = artSvg(menu.byId['meal-four'].art, { seed: 'about', title: 'A family feast on a steel thali, seen from above' });
  },

  async contact() {
    const [loc] = await Data.getLocations();
    const { faqs } = await Data.getContent();
    $('[data-map]').innerHTML = mapArt();
    $('[data-hours]').innerHTML = hoursTable(loc);
    $('[data-open-status]').innerHTML = openLine(loc);
    $('[data-faqs]').innerHTML = faqs.map((q) => `<details class="faq"><summary>${esc(q.q)}</summary><p>${esc(q.a)}</p></details>`).join('');
    initForm($('[data-contact-form]'), { onSubmit: () => Data.submitEnquiry('contact') });
  },

  async allergens({ menu }) {
    const keys = Object.entries(menu.allergenKeys);
    $('[data-allergen-table]').innerHTML = `<table class="dtable allergen-table"><caption class="sr-only">Allergens in each dish (sample data)</caption>
      <thead><tr><th scope="col">Dish</th>${keys.map(([, v]) => `<th scope="col"><span>${esc(v)}</span></th>`).join('')}</tr></thead>
      <tbody>${menu.categories.map((c) => `<tr class="allergen-table__cat"><th scope="rowgroup" colspan="${keys.length + 1}">${esc(c.name)}</th></tr>${menu.products.filter((p) => p.categoryId === c.id).map((p) => `<tr><th scope="row">${p.number}. ${esc(p.name)}</th>${keys.map(([k, v]) => (p.allergens || []).includes(k) ? `<td class="has"><span aria-hidden="true">●</span><span class="sr-only">Contains ${esc(v)}</span></td>` : '<td><span class="sr-only">No</span></td>').join('')}</tr>`).join('')}`).join('')}</tbody></table>`;
  }
};

boot().catch((err) => {
  console.error(err);
  document.getElementById('main')?.insertAdjacentHTML('afterbegin', '<p class="wrap" role="alert" style="padding:24px 0">Something went wrong loading this page. Please refresh.</p>');
});
