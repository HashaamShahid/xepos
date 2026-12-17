// Seoul Social (FOS044) page wiring: a Korean barbecue restaurant in Glasgow's Merchant City with
// charcoal grill tables, booths, a private room and a kitchen counter, plus takeaway and delivery.
// What's its own: the table guide on the home page (an overhead photo of a grill table with numbered
// spots, in the order you use them), the grill planner (guests and appetite → a suggested order), the
// next free grill table in the header, the butcher's cut sheet on the menu, and a photo of each seating
// area while you book. Ordering, checkout, tracking and the booking journey are shared.
import { $, $$, esc, money, setLocale } from '../../../../shared/js/format.js';
import * as Data from '../../../../shared/js/demo-data-service.js';
import * as Basket from '../../../../shared/js/basket.js';
import { initNavigation } from '../../../../shared/js/navigation.js';
import { configureOrdering, initOrderPage, openProductModal } from '../../../../shared/js/ordering.js';
import { initCheckout } from '../../../../shared/js/checkout.js';
import { initTracking } from '../../../../shared/js/tracking.js';
import { initOfferBar } from '../../../../shared/js/offer-bar.js';
import { initForm, RULES } from '../../../../shared/js/forms.js';
import { img, initGallery } from '../../../../shared/js/media.js';
import { initBookingBar, initReservations, initManageBooking } from '../../../../shared/js/reservations.js';

const page = document.body.dataset.page;
const SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const star = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m12 2 3 6.9 7.5.7-5.7 5 1.7 7.4L12 18.3 5.5 22l1.7-7.4-5.7-5 7.5-.7z"/></svg>';
let config; let menu; let shop; let content = {}; let media = [];

/* ---------- small helpers ---------- */
const mediaById = (id) => media.find((m) => m.id === id);
const photoOf = (p) => (typeof p.photo === 'string' ? mediaById(p.photo) : p.photo) || null;
const clock = () => Data.offerClock().date;
const now = () => Data.londonNow(clock());
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** "17:00" → "5pm", "12:00" → "noon", "22:30" → "10:30pm". */
const ampm = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  if (h === 12 && !m) return 'noon';
  if (h === 0 || h === 24) return 'midnight';
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''}${h < 12 ? 'am' : 'pm'}`;
};
const dayWord = (iso) => new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
/** Dishes without a photo get a dark tile with their name on it. */
const tile = (p) => `<span class="ptile" aria-hidden="true"><span>${esc(p.name)}</span></span>`;
/** Chilli marks: 1 = a little spicy, 2 = spicy. */
const heat = (n) => (n ? `<span class="heat heat--${n}" title="${n > 1 ? 'Spicy' : 'A little spicy'}"><span class="sr-only">${n > 1 ? 'Spicy' : 'A little spicy'}</span></span>` : '');
const dietBadges = (p) => (p.dietary || []).filter((d) => !(d === 'vegetarian' && p.dietary.includes('vegan')))
  .map((d) => `<span class="diet diet--${d}" title="${esc(menu.dietaryKeys[d])}">${d === 'vegan' ? 'VG' : 'V'}<span class="sr-only"> ${esc(menu.dietaryKeys[d])}</span></span>`).join('');
const fromPrice = (p) => `${p.modifierGroups.some((g) => typeof g === 'object' && g.options.some((o) => o.price > 0) && (g.id === 'size' || g.id === 'kit-size')) ? 'From ' : ''}${money(p.price)}`;

async function boot() {
  config = await Data.getConfig();
  setLocale(config.business.locale, config.business.currency);
  Basket.initBasket(config.templateId);
  let locations;
  [menu, locations, content, media] = await Promise.all([Data.getMenu(), Data.getLocations(), Data.getContent(), Data.getMedia()]);
  shop = locations[0];
  Basket.reprice(menu.byId);
  // One restaurant: collection always means Wilson Street. Links can set the mode: order.html?mode=delivery
  const q = new URLSearchParams(location.search);
  if (['delivery', 'collection'].includes(q.get('mode'))) Basket.setContext(q.get('mode') === 'collection' ? { ...Basket.deliveryContext(null), mode: 'collection', locationId: shop.id } : { mode: 'delivery' });
  if (Basket.getContext().mode === 'collection' && Basket.getContext().locationId !== shop.id) Basket.setContext({ locationId: shop.id });
  initOfferBar().catch(() => {});
  initNavigation();
  configureOrdering({ renderMedia, menu, config });
  paintHeader();
  paintFooter();
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-order-product]');
    if (!b) return;
    e.preventDefault();
    const p = menu.byId[b.dataset.orderProduct];
    if (p) openProductModal(p);
  });
  const run = PAGES[page];
  if (run) await run();
  setInterval(paintHeader, 60000); // tables fill up through the evening
}

/* ---------- pictures ---------- */
function renderMedia(p, art, { large = false } = {}) {
  const ph = photoOf(p);
  return ph ? img(ph, { sizes: large ? '600px' : '(min-width: 900px) 260px, 45vw', alt: '' }) : tile(p);
}

/* ---------- the next free grill table ---------- */
/** The first grill table for two still free today (or the next day we're open), from the booking rules.
 *  Uses the real date and time, like the booking page. */
function nextGrill() {
  const rules = config.reservations;
  for (let i = 0; i < 8; i++) {
    const iso = Data.addDays(Data.isoDate(), i);
    const st = Data.getDateStatus(rules, iso, 2, 'grill').state;
    if (st === 'closed' || st === 'outside') continue;
    const day = Data.getAvailability(rules, iso, 2, 'grill');
    const slots = day.sittings.flatMap((s) => s.slots.map((t) => ({ ...t, sitting: s.id })));
    const free = slots.filter((t) => t.status !== 'full');
    if (!free.length) continue;
    const t = free[0];
    const when = i === 0 ? (t.sitting === 'lunch' ? 'today' : 'tonight') : i === 1 ? 'tomorrow' : dayWord(iso);
    return { iso, when, time: t.time, few: free.length <= Math.ceil(slots.length / 3), today: i === 0,
      href: `reservations.html?${new URLSearchParams({ party: 2, date: iso, sitting: t.sitting, area: 'grill' })}` };
  }
  return null;
}

function paintHeader() {
  const n = nextGrill();
  const k = $('[data-tonight-k]'); const v = $('[data-tonight-v]'); const pill = $('[data-tonight-pill]');
  if (k && v && n) {
    k.textContent = n.today ? 'Grill for 2' : 'Next grill for 2';
    v.textContent = `${n.when[0].toUpperCase()}${n.when.slice(1)} at ${n.time}`;
    $('[data-tonight-dot]').dataset.level = n.today ? (n.few ? 'few' : 'ok') : 'off';
    pill.href = n.href;
    pill.setAttribute('aria-label', `Next free grill table for two: ${n.when} at ${n.time}${n.few ? ', few tables left' : ''}. Book it.`);
  }
  const line = $('[data-tonight-line]');
  if (line && n) line.textContent = n.today ? `Next free grill table for two: ${n.time}${n.few ? ', and only a few left' : ''}. The counter keeps six stools for walk-ins.` : `We're fully booked or closed today. Next free grill table: ${n.when} at ${n.time}.`;
}

/** Hours, one row per run of days with the same sessions. */
function hourRows() {
  const order = [1, 2, 3, 4, 5, 6, 0];
  const rows = [];
  for (const d of order) {
    const txt = Data.sessionsFor(shop, d).map((h) => `${ampm(h.open)}–${ampm(h.close)}`).join(', ') || 'Closed';
    const last = rows[rows.length - 1];
    if (last && last.txt === txt) last.days.push(d); else rows.push({ days: [d], txt });
  }
  return rows.map((r) => ({ label: r.days.length === 1 ? SHORT[r.days[0]] : `${SHORT[r.days[0]]}–${SHORT[r.days[r.days.length - 1]]}`, txt: r.txt, today: r.days.includes(now().day) }));
}
const hoursHtml = () => hourRows().map((r) => `<div${r.today ? ' class="is-today"' : ''}><dt>${r.label}${r.today ? ' <small>today</small>' : ''}</dt><dd>${r.txt}</dd></div>`).join('');
const closedText = () => 'Closed on Christmas Day, Boxing Day and New Year\'s Day. Open as normal on Christmas Eve and Hogmanay.';
const statusHtml = () => {
  const s = Data.closedOn(shop, Data.isoDate(clock())) ? { open: false, label: 'Closed today' } : Data.getOpenStatus(shop, now());
  return `<span class="status ${s.open ? 'is-open' : 'is-closed'}">${esc(s.label)}</span>`;
};

function paintFooter() {
  const el = $('[data-footer-hours]');
  if (el) el.innerHTML = hoursHtml();
  const st = $('[data-footer-status]');
  if (st) st.innerHTML = statusHtml();
}

/* ---------- the table guide ---------- */
function mountGuide() {
  const steps = content.table.steps;
  const spots = $('[data-spots]');
  const guide = $('[data-guide]');
  const dots = $('[data-guide-dots]');
  let at = 0;
  spots.innerHTML = steps.map((s, i) => `<button type="button" class="spot" style="--x:${s.x}%;--y:${s.y}%" data-spot="${i}" aria-pressed="${i === 0}" aria-label="${s.n}: ${esc(s.title)}">${s.n}</button>`).join('');
  dots.innerHTML = steps.map(() => '<li></li>').join('');
  const show = (i, focus = false) => {
    at = (i + steps.length) % steps.length;
    const s = steps[at];
    guide.innerHTML = `<p class="guide__n"><b>${s.n}</b> of ${steps.length}</p>
      <p class="guide__ko" lang="ko" aria-hidden="true">${esc(s.ko)}</p>
      <h3 class="guide__title">${esc(s.title)}</h3>
      <p class="guide__body">${esc(s.body)}</p>`;
    $$('[data-spot]', spots).forEach((b, j) => b.setAttribute('aria-pressed', String(j === at)));
    $$('li', dots).forEach((d, j) => d.classList.toggle('is-on', j === at));
    if (focus) $(`[data-spot="${at}"]`, spots).focus();
  };
  spots.addEventListener('click', (e) => { const b = e.target.closest('[data-spot]'); if (b) show(Number(b.dataset.spot)); });
  spots.addEventListener('keydown', (e) => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (d) { e.preventDefault(); show(at + d, true); }
  });
  $$('[data-guide-step]').forEach((b) => b.addEventListener('click', () => show(at + Number(b.dataset.guideStep))));
  show(0);
}

/* ---------- the grill planner ---------- */
/** Suggest an order: a set for every two guests (big sets for four when you like both beef and pork),
 *  then plates until everyone has their share. Light eaters get plates only: one each, the minimum. */
function planGrill(guests, appetiteId, styleId) {
  const g = content.grill;
  const P = Object.fromEntries(g.plates.map((p) => [p.id, p]));
  const S = Object.fromEntries(g.sets.map((s) => [s.id, s]));
  const appetite = content.planner.appetites.find((a) => a.id === appetiteId);
  const style = content.planner.styles.find((s) => s.id === styleId);
  const need = guests * appetite.grams;
  const lines = []; let grams = 0;
  const add = (item, kind, qty = 1) => {
    const l = lines.find((x) => x.item === item);
    if (l) l.qty += qty; else lines.push({ item, kind, qty });
    grams += item.grams * qty;
  };
  if (appetiteId !== 'light') {
    let pairs = Math.floor(guests / 2);
    if (styleId === 'mix') while (pairs >= 2) { add(S.four, 'set'); pairs -= 2; }
    if (pairs) add(styleId === 'veg' ? S.garden : styleId === 'beef' ? S.beef : S.two, 'set', pairs);
  }
  let uncovered = guests - lines.reduce((n, l) => n + l.item.serves * l.qty, 0);
  const rota = style.plates.map((id) => P[id]);
  for (let k = 0; uncovered > 0 || grams < need - 60; k++, uncovered--) add(rota[k % rota.length], 'plate');
  const total = lines.reduce((s, l) => s + l.item.price * l.qty, 0);
  return { lines, grams, need, total, perHead: total / guests };
}

function mountPlanner() {
  const form = $('[data-planner-form]');
  const out = $('[data-planner-result]');
  const state = { guests: 4, appetite: 'normal', style: 'mix' };
  const seg = (el, list, key) => {
    el.innerHTML = list.map((x) => `<button type="button" data-${key}="${esc(x.id)}" aria-pressed="${state[key] === x.id}">${esc(x.name)}${x.note ? `<small>${esc(x.note)}</small>` : ''}</button>`).join('');
    el.addEventListener('click', (e) => {
      const b = e.target.closest(`[data-${key}]`); if (!b) return;
      state[key] = b.dataset[key];
      $$(`[data-${key}]`, el).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      paint();
    });
  };
  seg($('[data-appetites]'), content.planner.appetites, 'appetite');
  seg($('[data-styles]'), content.planner.styles, 'style');
  $$('[data-guests]', form).forEach((b) => b.addEventListener('click', () => {
    state.guests = Math.max(1, Math.min(14, state.guests + Number(b.dataset.guests)));
    paint();
  }));
  const paint = () => {
    $('[data-guests-out]').textContent = state.guests;
    const r = planGrill(state.guests, state.appetite, state.style);
    const tokens = r.lines.flatMap((l) => Array.from({ length: l.qty }, () => `<li class="token token--${l.kind}"><span lang="ko">${esc(l.kind === 'set' ? l.item.ko.split(' ')[0] : l.item.ko)}</span></li>`)).join('');
    const big = state.guests > config.reservations.maxPartyOnline;
    const tuesday = r.lines.find((l) => l.item.id === 'two');
    out.innerHTML = `<ul class="tokens" role="list" aria-hidden="true">${tokens}</ul>
      <ul class="planlines" role="list">${r.lines.map((l) => `<li><span class="planlines__q">${l.qty} ×</span><span class="planlines__n">${esc(l.item.name)}<small>${l.kind === 'set' ? `${l.item.grams}g ${l.item.vegan ? 'of vegetables and tofu' : 'of meat'}, serves ${l.item.serves}` : `${l.item.grams}g`}</small></span><b>${money(l.item.price * l.qty)}</b></li>`).join('')}</ul>
      <dl class="planfacts">
        <div><dt>On the grill</dt><dd>${Math.round(r.grams / state.guests)}g <small>a head</small></dd></div>
        <div><dt>Food total</dt><dd>${money(r.total)}</dd></div>
        <div><dt>Each</dt><dd>${money(r.perHead)}</dd></div>
      </dl>
      <p class="planner__note">Plus eight banchan, lettuce, dips and barley tea, refilled free.${tuesday ? ` On Tuesdays the set for two is £49, so this comes to ${money(r.total - 9 * tuesday.qty)}.` : ''} Sample prices.</p>
      <p class="planner__cta">${big ? `<a class="btn btn--primary" href="contact.html#enquire">Ask about the Hanok Room for ${state.guests}</a>` : `<a class="btn btn--primary" href="reservations.html?party=${state.guests}&area=${state.style === 'veg' || state.guests > 4 ? 'grill' : 'any'}">Book a table for ${state.guests}</a>`}<a class="link" href="menu.html#grill">See every cut</a></p>`;
  };
  paint();
}

/* ---------- cards ---------- */
function cutCard(p) {
  return `<li class="cut">
    <figure class="cut__photo">${p.photo ? img(mediaById(p.photo), { sizes: '(min-width: 900px) 280px, 70vw' }) : ''}</figure>
    <div class="cut__body">
      <p class="cut__ko" lang="ko" aria-hidden="true">${esc(p.ko)}</p>
      <h3 class="cut__name">${esc(p.name)} ${heat(p.heat)}</h3>
      <p class="cut__from">${esc(p.from)}</p>
      <p class="cut__foot"><span class="mono">${p.grams}g</span><b>${money(p.price)}</b></p>
    </div></li>`;
}

function dishCard(p, { order = true } = {}) {
  const ph = photoOf(p);
  return `<li class="dish">
    <div class="dish__photo">${ph ? img(ph, { sizes: '(min-width: 900px) 300px, 45vw', alt: '' }) : tile(p)}</div>
    <div class="dish__body">
      <h3 class="dish__name">${esc(p.name)} ${heat(p.heat)}${dietBadges(p)}</h3>
      <p class="dish__desc">${esc(p.description)}</p>
      <p class="dish__foot"><b>${fromPrice(p)}</b>${order ? `<button type="button" class="btn btn--sm btn--ghost" data-order-product="${esc(p.id)}" aria-label="Order ${esc(p.name)} for takeaway">Order</button>` : ''}</p>
    </div></li>`;
}

const reviewCard = (r) => `<figure class="review"><p class="stars" aria-label="${r.stars} out of 5 stars">${star.repeat(r.stars)}</p><blockquote><p>${esc(r.text)}</p></blockquote><figcaption>${esc(r.name)}, ${esc(r.area)} <small>${esc(r.when)}</small></figcaption></figure>`;

/* ---------- pages ---------- */
const PAGES = {
  async home() {
    mountGuide();
    initBookingBar($('[data-booking-bar]'), config.reservations);
    paintHeader();
    mountPlanner();
    $('[data-cuts]').innerHTML = content.grill.plates.filter((p) => p.photo).slice(0, 6).map(cutCard).join('');
    $('[data-rooms]').innerHTML = content.rooms.map((r) => {
      const a = config.reservations.areas.find((x) => x.id === r.id);
      return `<li class="room">
        <figure class="room__photo">${img(mediaById(r.photo), { sizes: '(min-width: 1000px) 25vw, (min-width: 640px) 50vw, 100vw' })}</figure>
        <div class="room__body"><h3 class="room__name">${esc(a.name)}</h3><p>${esc(r.body)}</p>
        <p class="room__foot"><span class="mono">${a.id === 'hanok' ? 'Up to 8 online · 14 by enquiry' : `Up to ${a.maxParty}`}</span><a class="link" href="reservations.html?area=${esc(a.id)}">Book ${a.id === 'counter' ? 'the counter' : a.id === 'hanok' ? 'the room' : 'one'}</a></p></div></li>`;
    }).join('');
    $('[data-takeaway]').innerHTML = ['kit-pork', 'kfc', 'bibimbap', 'tteokbokki'].map((id) => dishCard(menu.byId[id])).join('');
    $('[data-reviews]').innerHTML = content.reviews.slice(0, 3).map(reviewCard).join('');
    $('[data-home-status]').innerHTML = statusHtml();
  },

  async menu() {
    const g = content.grill;
    $('[data-sets]').innerHTML = g.sets.map((s) => `<li class="set${s.vegan ? ' set--vegan' : ''}">
      <figure class="set__photo">${img(mediaById(s.photo), { sizes: '(min-width: 1000px) 25vw, (min-width: 640px) 50vw, 100vw' })}</figure>
      <div class="set__body">
        <p class="set__ko" lang="ko" aria-hidden="true">${esc(s.ko)}</p>
        <h3 class="set__name">${esc(s.name)}</h3>
        <p class="set__price"><b>${money(s.price)}</b> <span class="mono">${s.grams}g · serves ${s.serves}</span></p>
        <ul class="set__items" role="list">${s.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>
        ${s.note ? `<p class="set__note">${esc(s.note)}</p>` : ''}
      </div></li>`).join('');
    $('[data-banchan]').textContent = g.banchan.join(', ');
    $('[data-dips]').textContent = g.dips.join(', ');
    $('[data-grill-rules]').innerHTML = g.rules.map((r) => `<li>${esc(r)}</li>`).join('');
    $('[data-plates]').innerHTML = `<div class="cutsheet__row cutsheet__head" role="row"><span role="columnheader">Cut</span><span role="columnheader">How to cook it</span><span role="columnheader">Raw weight</span><span role="columnheader">Price</span></div>`
      + g.plates.map((p) => `<div class="cutsheet__row" role="row">
        <span class="cutsheet__cut" role="cell"><span class="cutsheet__ko" lang="ko">${esc(p.ko)}</span><b>${esc(p.name)} ${heat(p.heat)}${p.vegan ? '<span class="diet diet--vegan">VG</span>' : ''}</b><small>${esc(p.from)}</small></span>
        <span class="cutsheet__cook" role="cell">${esc(p.cook)}</span>
        <span class="cutsheet__g mono" role="cell">${p.grams}g</span>
        <span class="cutsheet__p" role="cell">${money(p.price)}</span></div>`).join('');
    $('[data-lunch]').innerHTML = g.lunch.map((l) => `<li class="lunch"><h3 class="lunch__name">${esc(l.name)}</h3><p>${esc(l.body)}</p><p class="lunch__price">${money(l.price)}</p></li>`).join('');

    const kitchen = $('[data-kitchen]');
    const canVegan = (p) => p.dietary.includes('vegan') || JSON.stringify(p.modifierGroups).match(/vegan|Tofu \(vegan/i);
    const draw = (f) => {
      kitchen.innerHTML = menu.categories.map((c) => {
        const list = menu.products.filter((p) => p.categoryId === c.id && (f === 'all' || (f === 'vegan' && canVegan(p)) || (f === 'mild' && !p.heat)));
        if (!list.length) return '';
        return `<section class="kcat" id="k-${esc(c.id)}" aria-labelledby="kh-${esc(c.id)}">
          <header class="kcat__head"><h3 class="kcat__h" id="kh-${esc(c.id)}">${esc(c.name)}</h3>${c.id === 'kits' ? '<span class="tag">Takeaway only</span>' : ''}<p>${esc(c.blurb)}</p></header>
          <ul class="dishlist" role="list">${list.map((p) => dishCard(p)).join('')}</ul></section>`;
      }).join('');
    };
    $('[data-kitchen-filter]').addEventListener('click', (e) => {
      const b = e.target.closest('[data-kf]'); if (!b) return;
      $$('[data-kf]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      draw(b.dataset.kf);
    });
    draw('all');
    $('[data-drinks]').innerHTML = g.drinks.map((d) => `<section class="drinks"><h3 class="drinks__h"><span lang="ko" aria-hidden="true">${esc(d.ko)}</span> ${esc(d.group)}</h3>
      <dl>${d.items.map(([n, p]) => `<div><dt>${esc(n)}</dt><dd>${esc(p)}</dd></div>`).join('')}</dl></section>`).join('');
    $('[data-drinks-note]').textContent = g.drinksNote;
    allergenTable($('[data-allergen-table]'));
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  },

  async order() {
    await initOrderPage(document);
    if (location.hash === '#basket') $('[data-basket-bar]')?.click();
  },

  async checkout() { await initCheckout(document, { config, menu }); },

  async confirmation() {
    initTracking(document, { config });
    const ref = new URLSearchParams(location.search).get('ref');
    const o = ref && Data.getOrder(config.templateId, ref);
    const el = $('[data-pickup-where]');
    if (el && (!o || o.mode === 'collection')) { el.hidden = false; el.textContent = shop.pickup; }
  },

  async reservations() {
    const rules = config.reservations;
    $('[data-occasions]').insertAdjacentHTML('beforeend', rules.occasions.map((o) => `<option>${esc(o)}</option>`).join(''));
    const root = $('[data-reservations]');
    const pic = $('[data-area-pic]');
    let shown = null;
    root.addEventListener('areachange', (e) => {
      const id = e.detail.area;
      if (id === shown) return;
      shown = id;
      const a = rules.areas.find((x) => x.id === id);
      const room = content.rooms.find((r) => r.id === id);
      pic.innerHTML = `${img(mediaById(a ? a.photo : 'table'), { sizes: '(min-width: 1000px) 30vw, 90vw' })}
        <figcaption><b>${esc(a ? a.name : 'Anywhere')}</b> ${esc(room ? room.body : 'We\'ll give you the first good table we have: usually a grill table.')}</figcaption>`;
    });
    await initReservations(root, { config });
  },

  async booking() {
    await initManageBooking($('[data-manage]'), { config });
    const ref = new URLSearchParams(location.search).get('ref');
    const b = ref && Data.getBooking(config.templateId, ref);
    const tip = $('[data-firsttime]');
    if (tip && b && b.status === 'confirmed') tip.hidden = false;
  },

  async gallery() {
    const tags = { grill: 'The grill', kitchen: 'The kitchen', room: 'The room' };
    const items = content.gallery.map((g) => {
      const m = mediaById(g.photo);
      return { ...m, caption: g.caption, tags: [tags[g.tag]], shape: m.width >= m.height ? 'land' : 'tall', creditUrl: 'https://unsplash.com' };
    });
    initGallery($('[data-gallery]'), items);
  },

  async about() {
    const s = content.story;
    $('[data-story-lede]').textContent = s.lede;
    $('[data-years]').innerHTML = s.chapters.map((c) => `<li class="year"><p class="year__y mono">${esc(c.year)}</p><h3 class="year__t">${esc(c.title)}</h3><p>${esc(c.body)}</p></li>`).join('');
    $('[data-stats]').innerHTML = content.stats.map((x) => `<li><b>${esc(x.n)}</b><span>${esc(x.label)}</span></li>`).join('');
    $('[data-sourcing]').innerHTML = s.sourcing.map((x) => `<li><h3 class="h4">${esc(x.name)}</h3><p>${esc(x.body)}</p></li>`).join('');
  },

  async contact() {
    RULES.orderRef = (v) => v.trim() === '' || /^#?\d{4}$/.test(v.trim()) || 'Order numbers are four digits, for example 1042';
    $('[data-contact-hours]').innerHTML = hoursHtml();
    $('[data-contact-status]').innerHTML = statusHtml();
    $('[data-closed-dates]').textContent = closedText();
    const form = $('[data-contact-form]');
    const topic = () => form.topic.value;
    const paintTopic = () => $$('[data-topic-field]', form).forEach((f) => { f.hidden = f.dataset.topicField !== topic(); });
    form.addEventListener('change', (e) => { if (e.target.name === 'topic') paintTopic(); });
    const q = new URLSearchParams(location.search);
    if (q.get('topic') && form.querySelector(`input[name="topic"][value="${CSS.escape(q.get('topic'))}"]`)) form.topic.value = q.get('topic');
    paintTopic();
    initForm(form, {
      onSubmit: () => Data.submitEnquiry('contact'),
      onSuccess: () => {
        const n = Number(form.people?.value || 0);
        const t = {
          group: `For ${plural(n, 'guest')} we'd hold the Hanok Room and reply within a day with the set menu and a link to secure it with a card. Demo: nothing was sent.`,
          order: 'We\'d ring you back within the hour while we\'re open. Demo: nothing was sent.',
          jobs: 'Thanks. We\'d reply within a week. Demo: nothing was sent.'
        };
        $('[data-success-text]').textContent = t[topic()] || 'We\'d reply within a day. Demo: nothing was sent.';
      }
    });
    $('[data-faqs]').innerHTML = content.faqs.map((f) => `<details class="faq"><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('');
  }
};

function allergenTable(el) {
  const used = Object.keys(menu.allergenKeys).filter((k) => menu.products.some((p) => (p.allergens || []).includes(k)));
  el.innerHTML = `<table class="dtable allergen-table"><caption class="sr-only">Allergens in each kitchen dish as standard (sample data). Allergens in nothing on the menu are left out.</caption>
    <thead><tr><th scope="col">Dish</th>${used.map((k) => `<th scope="col"><span>${esc(menu.allergenKeys[k])}</span></th>`).join('')}</tr></thead>
    <tbody>${menu.categories.map((c) => `<tr class="allergen-table__cat"><th scope="rowgroup" colspan="${used.length + 1}">${esc(c.name)}</th></tr>${menu.products.filter((p) => p.categoryId === c.id).map((p) => `<tr><th scope="row">${esc(p.name)}</th>${used.map((k) => ((p.allergens || []).includes(k) ? `<td class="has"><span aria-hidden="true">●</span><span class="sr-only">Contains ${esc(menu.allergenKeys[k])}</span></td>` : '<td><span class="sr-only">No</span></td>')).join('')}</tr>`).join('')}`).join('')}</tbody></table>
    <p class="small muted allergen-note">Not listed because nothing on the menu contains them: ${Object.keys(menu.allergenKeys).filter((k) => !used.includes(k)).map((k) => menu.allergenKeys[k].toLowerCase()).join(', ')}. Grill meats: every marinade contains soya, sesame and wheat; plain pork belly, pork shoulder, ribeye and brisket have none, but the grills are shared.</p>`;
}

boot();
