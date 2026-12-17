// Saffron (FOS012) page wiring: a premium Indian restaurant in Birmingham's Jewellery Quarter with a dining
// room, a tandoor counter and the private Jewel Room, plus collection, delivery and event catering.
// What's its own: the spice tin on the home page (seven spices in a ring; choose one to see where it's from,
// the course of The Seven it leads and the dishes it's in), The Seven tasting menu with a pairing switch and
// a price for your table, an à la carte you can filter by spice, an offers page that says which offers are on
// now, and a catering estimate that updates as you choose. Ordering, checkout, tracking and booking are shared.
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
const LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const star = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m12 2 3 6.9 7.5.7-5.7 5 1.7 7.4L12 18.3 5.5 22l1.7-7.4-5.7-5 7.5-.7z"/></svg>';
let config; let menu; let shop; let content = {}; let media = [];

/* ---------- small helpers ---------- */
const mediaById = (id) => media.find((m) => m.id === id);
const photoOf = (p) => (typeof p.photo === 'string' ? mediaById(p.photo) : p.photo) || null;
const clock = () => Data.offerClock().date;
const now = () => Data.londonNow(clock());
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const toMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
/** "17:30" → "5:30pm", "12:00" → "noon". */
const ampm = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  if (h === 12 && !m) return 'noon';
  if (h === 0 || h === 24) return 'midnight';
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''}${h < 12 ? 'am' : 'pm'}`;
};
const pounds = (n) => money(n).replace(/\.00$/, '');
const dayWord = (iso) => new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
const dateWord = (iso) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
const spiceById = (id) => content.spices.find((s) => s.id === id);
/** Dishes without a photo get an emerald tile with their name on it. */
const tile = (p) => `<span class="ptile" aria-hidden="true"><span>${esc(p.name)}</span></span>`;
const HEAT = ['', 'Warm', 'Hot', 'Very hot'];
const heat = (n) => (n ? `<span class="heat heat--${n}" title="${HEAT[n]}"><span class="sr-only">${HEAT[n]}</span></span>` : '');
const dietBadges = (p) => (p.dietary || []).filter((d) => !(d === 'vegetarian' && p.dietary.includes('vegan')))
  .map((d) => `<span class="diet diet--${d}" title="${esc(menu.dietaryKeys[d])}">${d === 'vegan' ? 'VG' : 'V'}<span class="sr-only"> ${esc(menu.dietaryKeys[d])}</span></span>`).join('');
const fromPrice = (p) => `${p.modifierGroups.some((g) => typeof g === 'object' && g.id === 'size') ? 'From ' : ''}${money(p.price)}`;

async function boot() {
  config = await Data.getConfig();
  setLocale(config.business.locale, config.business.currency);
  Basket.initBasket(config.templateId);
  let locations;
  [menu, locations, content, media] = await Promise.all([Data.getMenu(), Data.getLocations(), Data.getContent(), Data.getMedia()]);
  shop = locations[0];
  Basket.reprice(menu.byId);
  // One restaurant: collection always means Frederick Street. Links can set the mode: order.html?mode=delivery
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
  setInterval(() => { paintHeader(); paintFooter(); }, 60000);
}

/* ---------- pictures ---------- */
function renderMedia(p, art, { large = false } = {}) {
  const ph = photoOf(p);
  return ph ? img(ph, { sizes: large ? '600px' : '(min-width: 900px) 260px, 45vw', alt: '' }) : tile(p);
}

/* ---------- hours, status and the header ---------- */
const openStatus = () => (Data.closedOn(shop, Data.isoDate(clock())) ? { open: false, label: 'Closed today' } : Data.getOpenStatus(shop, now()));
/** The header's left-hand line: open now, or when we next open, in words. */
function statusLine() {
  const s = openStatus();
  if (s.open) { const until = (s.label.match(/\d{1,2}:\d{2}/) || [])[0]; return { open: true, text: until ? `Open now until ${ampm(until)}` : s.label }; }
  const n = now();
  for (let i = 0; i < 8; i++) {
    const day = (n.day + i) % 7;
    const iso = Data.addDays(Data.isoDate(clock()), i);
    if (Data.closedOn(shop, iso)) continue;
    const next = Data.sessionsFor(shop, day).find((h) => i > 0 || toMin(h.open) > n.minutes);
    if (next) return { open: false, text: `${i === 0 ? (toMin(next.open) >= 17 * 60 ? 'Tonight' : 'Today') : i === 1 ? 'Tomorrow' : LONG[day]} from ${ampm(next.open)}` };
  }
  return { open: false, text: 'Closed' };
}
function paintHeader() {
  const el = $('[data-hdr-status]');
  if (!el) return;
  const s = statusLine();
  el.classList.toggle('is-open', s.open);
  $('[data-hdr-status-text]', el).textContent = s.text;
  const line = $('[data-tonight-line]');
  const n = nextTable();
  if (line && n) line.textContent = n.today ? `Next free table for two tonight: ${ampm(n.time)}${n.few ? ', and only a few left' : ''}.` : `We're full or closed today. Next free table for two: ${n.when} at ${ampm(n.time)}.`;
}
/** The first dining-room table for two still free today or on the next open day, from the booking rules. */
function nextTable() {
  const rules = config.reservations;
  for (let i = 0; i < 8; i++) {
    const iso = Data.addDays(Data.isoDate(), i);
    const st = Data.getDateStatus(rules, iso, 2, 'dining').state;
    if (st === 'closed' || st === 'outside') continue;
    const day = Data.getAvailability(rules, iso, 2, 'dining');
    const slots = day.sittings.flatMap((s) => s.slots);
    const free = slots.filter((t) => t.status !== 'full');
    if (!free.length) continue;
    return { today: i === 0, when: i === 1 ? 'tomorrow' : dayWord(iso), time: free[0].time, few: free.length <= Math.ceil(slots.length / 3) };
  }
  return null;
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
const closedText = () => 'Closed on Christmas Day, Boxing Day and New Year\'s Day. New Year\'s Eve is The Seven only, booked by phone.';
const statusHtml = () => { const s = openStatus(); return `<span class="status ${s.open ? 'is-open' : 'is-closed'}">${esc(s.label.replace(/\b\d{1,2}:\d{2}\b/g, ampm))}</span>`; };
function paintFooter() {
  const el = $('[data-footer-hours]');
  if (el) el.innerHTML = hoursHtml();
  const st = $('[data-footer-status]');
  if (st) st.innerHTML = statusHtml();
}

/* ---------- offers: on now, later today, or the next day ---------- */
function offerStatus(o) {
  const n = now(); const today = Data.isoDate(clock());
  if (o.showUntil && today > o.showUntil) return { state: 'over', label: 'Finished', rank: 9 };
  if (o.dates) {
    const d = o.dates.find((x) => x >= today);
    if (!d) return { state: 'over', label: 'Finished', rank: 9 };
    return d === today ? { state: 'now', label: 'Tonight', rank: 0 } : { state: 'date', label: `${dayWord(d)} ${dateWord(d)}`, rank: 3 };
  }
  const s = o.schedule;
  if (!s) return { state: 'always', label: 'Every day', rank: 2 };
  if (s.days.includes(n.day) && !Data.closedOn(shop, today)) {
    if (n.minutes >= toMin(s.from) && n.minutes < toMin(s.to)) return { state: 'now', label: `On now until ${ampm(s.to)}`, rank: 0 };
    if (n.minutes < toMin(s.from)) return { state: 'later', label: `Today from ${ampm(s.from)}`, rank: 1 };
  }
  for (let i = 1; i <= 7; i++) {
    const d = (n.day + i) % 7;
    if (s.days.includes(d)) return { state: 'next', label: `Next: ${i === 1 ? 'tomorrow' : LONG[d]} from ${ampm(s.from)}`, rank: 3 };
  }
  return { state: 'over', label: '', rank: 9 };
}
const offerCard = (o) => {
  const st = offerStatus(o);
  return `<li class="offer offer--${st.state}">
    <p class="offer__status"><span class="offer__dot" aria-hidden="true"></span>${esc(st.label)}</p>
    <p class="offer__kicker">${esc(o.kicker)} · ${esc(o.tag)}</p>
    <h3 class="offer__title">${esc(o.title)}</h3>
    <p class="offer__body">${esc(o.body)}</p>
    ${o.code ? `<p class="offer__code">Code <b class="mono">${esc(o.code)}</b></p>` : ''}
    <p class="offer__cta"><a class="link" href="${esc(o.href)}">${esc(o.cta)}</a></p></li>`;
};
const liveOffers = () => content.offers.map((o) => ({ o, st: offerStatus(o) })).filter((x) => x.st.state !== 'over');

/* ---------- cards ---------- */
function dishCard(p, { order = true } = {}) {
  const ph = photoOf(p);
  return `<li class="dish">
    <div class="dish__photo">${ph ? img(ph, { sizes: '(min-width: 900px) 300px, 70vw', alt: '' }) : tile(p)}</div>
    <div class="dish__body">
      ${p.labels?.length ? `<p class="dish__label">${esc(p.labels[0])}</p>` : ''}
      <h3 class="dish__name">${esc(p.name)} ${heat(p.heat)}${dietBadges(p)}</h3>
      <p class="dish__desc">${esc(p.description)}</p>
      <p class="dish__foot"><b>${fromPrice(p)}</b>${order ? `<button type="button" class="btn btn--sm btn--ghost" data-order-product="${esc(p.id)}" aria-label="Order ${esc(p.name)} for collection or delivery">Order</button>` : ''}</p>
    </div></li>`;
}
const reviewCard = (r) => `<figure class="review"><p class="stars" aria-label="${r.stars} out of 5 stars">${star.repeat(r.stars)}</p><blockquote><p>${esc(r.text)}</p></blockquote><figcaption>${esc(r.name)}, ${esc(r.area)} <small>${esc(r.when)}</small></figcaption></figure>`;
const roomCard = (r) => {
  const a = config.reservations.areas.find((x) => x.id === r.id);
  return `<li class="room">
    <figure class="room__photo">${img(mediaById(a.photo), { sizes: '(min-width: 1000px) 33vw, 100vw' })}</figure>
    <div class="room__body"><h3 class="room__name">${esc(a.name)}</h3><p>${esc(r.body)}</p>
    <p class="room__foot"><span class="mono">${a.id === 'jewel' ? 'Up to 10 online · 12 by enquiry' : `Up to ${a.maxParty}`}</span><a class="link" href="reservations.html?area=${esc(a.id)}">Book ${a.id === 'counter' ? 'the counter' : a.id === 'jewel' ? 'the room' : 'a table'}</a></p></div></li>`;
};

/* ---------- the spice tin ---------- */
function mountTin() {
  const tin = $('[data-tin]'); const centre = $('[data-tin-centre]'); const card = $('[data-spicecard]');
  const spices = content.spices;
  const n = spices.length;
  tin.insertAdjacentHTML('beforeend', spices.map((s, i) => {
    const a = (-90 + (360 / n) * i) * Math.PI / 180;
    return `<button type="button" class="bowl" style="--x:${(50 + 36.5 * Math.cos(a)).toFixed(2)}%;--y:${(50 + 36.5 * Math.sin(a)).toFixed(2)}%" data-spice="${esc(s.id)}" aria-pressed="false">
      ${img(mediaById(s.photo), { sizes: '(min-width: 1000px) 130px, 24vw', alt: '' })}<span class="bowl__name">${esc(s.name)}</span></button>`;
  }).join(''));
  const show = (id, focus = false) => {
    const s = spiceById(id);
    $$('.bowl', tin).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.spice === id)));
    centre.innerHTML = `<span class="tin__hi" lang="hi">${esc(s.hi)}</span><span class="tin__say">${esc(s.say)}</span><span class="tin__en">${esc(s.name)}</span>`;
    const course = content.tasting.courses.find((c) => c.spice === id);
    const dishes = menu.products.filter((p) => p.spices.includes(id));
    const shown = dishes.filter((p) => p.photo).slice(0, 3);
    card.innerHTML = `<h2 class="sr-only">What we cook with ${esc(s.name.toLowerCase())}</h2>
      <div class="spicecard__about">
        <p class="spicecard__from">From ${esc(s.from)}</p>
        <h3 class="spicecard__h">${esc(s.name)} <span lang="hi">${esc(s.hi)}</span></h3>
        <p>${esc(s.note)}</p>
        ${course ? `<p class="spicecard__course"><span class="mono">Course ${course.n} of 7</span> <a class="link" href="#seven">${esc(course.name)}, in The Seven</a></p>` : ''}
      </div>
      <div class="spicecard__dishes">
        <p class="spicecard__count">In ${plural(dishes.length, 'dish', 'dishes')} on the à la carte</p>
        <ul class="minidishes" role="list">${shown.map((p) => `<li class="minidish">
          <span class="minidish__photo">${img(photoOf(p), { sizes: '96px', alt: '' })}</span>
          <span class="minidish__name">${esc(p.name)} ${heat(p.heat)}</span><span class="minidish__price">${money(p.price)}</span>
          <button type="button" class="btn btn--sm btn--ghost" data-order-product="${esc(p.id)}" aria-label="Order ${esc(p.name)}">Order</button></li>`).join('')}</ul>
        <a class="link" href="menu.html?spice=${esc(id)}#carte">See all ${dishes.length} on the menu</a>
      </div>`;
    if (focus) $(`[data-spice="${CSS.escape(id)}"]`, tin).focus();
  };
  tin.addEventListener('click', (e) => { const b = e.target.closest('[data-spice]'); if (b) show(b.dataset.spice); });
  tin.addEventListener('keydown', (e) => {
    const b = e.target.closest('[data-spice]'); if (!b) return;
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const i = spices.findIndex((s) => s.id === b.dataset.spice);
    show(spices[(i + step + n) % n].id, true);
  });
  show('saffron');
}

/* ---------- The Seven ---------- */
const pairingById = (id) => content.tasting.pairings.find((p) => p.id === id);
function mountSevenHome() {
  const t = content.tasting;
  $('[data-seven-intro]').textContent = t.intro;
  const seg = $('[data-pairing]');
  seg.innerHTML = t.pairings.map((p, i) => `<button type="button" data-pair="${p.id}" aria-pressed="${i === 0}">${esc(p.id === 'none' ? 'Food only' : p.id === 'wine' ? 'With wine' : 'Zero-proof')}</button>`).join('');
  const list = $('[data-courses]');
  const paint = (pid) => {
    const pr = pairingById(pid);
    $$('[data-pair]', seg).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.pair === pid)));
    $('[data-seven-price]').innerHTML = `<b>${pounds(t.price + pr.price)}</b> a head${pr.price ? ` <span>with the ${esc(pr.name.toLowerCase())}</span>` : ' <span>food only</span>'}`;
    list.innerHTML = t.courses.map((c) => {
      const s = spiceById(c.spice);
      return `<li class="course">
        <figure class="course__photo">${img(mediaById(c.photo), { sizes: '(min-width: 1100px) 15vw, (min-width: 640px) 30vw, 70vw' })}</figure>
        <div class="course__body">
          <p class="course__n"><span class="mono">${c.n}</span> ${esc(s.name)} <span lang="hi">${esc(s.hi)}</span></p>
          <h3 class="course__name">${esc(c.name)}</h3>
          ${pid === 'none' ? `<p class="course__desc">${esc(c.body)}</p>` : `<p class="course__pair">${esc(pid === 'wine' ? c.wine : c.zero)}</p>`}
        </div></li>`;
    }).join('');
  };
  seg.addEventListener('click', (e) => { const b = e.target.closest('[data-pair]'); if (b) paint(b.dataset.pair); });
  paint('none');
}

function mountTastingMenu() {
  const t = content.tasting;
  $('[data-tasting-intro]').textContent = `${t.intro} ${pounds(t.price)} a head, or ${pounds(t.vegPrice)} for the vegetarian Seven.`;
  let view = 'wine';
  const list = $('[data-tcourses]');
  const draw = () => {
    list.innerHTML = t.courses.map((c) => {
      const s = spiceById(c.spice);
      return `<li class="tcourse">
        <p class="tcourse__n mono">${c.n}</p>
        <div class="tcourse__body">
          <p class="tcourse__spice">${esc(s.name)} <span lang="hi">${esc(s.hi)}</span></p>
          <h3 class="tcourse__name">${esc(c.name)}</h3>
          <p class="tcourse__desc">${esc(c.body)}</p>
          ${c.veg ? `<p class="tcourse__veg"><span class="diet diet--vegetarian">V</span> ${esc(c.veg)}</p>` : ''}
        </div>
        <p class="tcourse__pair"><span class="sr-only">${view === 'wine' ? 'Wine' : 'Zero-proof'}: </span>${esc(view === 'wine' ? c.wine : c.zero)}</p></li>`;
    }).join('');
  };
  $('[data-tasting-view]').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tv]'); if (!b) return;
    view = b.dataset.tv;
    $$('[data-tv]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    draw();
  });
  draw();

  // the price for your table
  const form = $('[data-tcalc]');
  const state = { guests: 2, veg: 0, pair: 'none' };
  $('[data-tc-pairings]').innerHTML = t.pairings.map((p) => `<label class="opt"><input type="radio" name="pair" value="${p.id}"${p.id === 'none' ? ' checked' : ''}><span class="opt__tick" aria-hidden="true"></span><span class="opt__name">${esc(p.name)}</span><span class="opt__price">${p.price ? `+${pounds(p.price)}` : ''}</span></label>`).join('');
  const paint = () => {
    state.veg = Math.min(state.veg, state.guests);
    $('[data-tc-guests]').textContent = state.guests;
    $('[data-tc-vegn]').textContent = state.veg;
    const pr = pairingById(state.pair);
    const meat = state.guests - state.veg;
    const food = meat * t.price + state.veg * t.vegPrice;
    const drink = state.guests * pr.price;
    $('[data-tc-sum]').innerHTML = `${meat ? `<div><dt>${meat} × The Seven</dt><dd>${pounds(meat * t.price)}</dd></div>` : ''}
      ${state.veg ? `<div><dt>${state.veg} × vegetarian Seven</dt><dd>${pounds(state.veg * t.vegPrice)}</dd></div>` : ''}
      ${drink ? `<div><dt>${state.guests} × ${esc(pr.name.toLowerCase())}</dt><dd>${pounds(drink)}</dd></div>` : ''}
      <div class="tcalc__total"><dt>For the table</dt><dd>${pounds(food + drink)}</dd></div>
      <div class="tcalc__each"><dt>Each</dt><dd>${money((food + drink) / state.guests)}</dd></div>`;
    $('[data-tc-book]').href = `reservations.html?sitting=dinner&party=${Math.min(state.guests, config.reservations.maxPartyOnline)}`;
    $('[data-tc-book]').textContent = state.guests > config.reservations.maxPartyOnline ? 'Ask about the Jewel Room' : `Book The Seven for ${state.guests}`;
    if (state.guests > config.reservations.maxPartyOnline) $('[data-tc-book]').href = 'contact.html?topic=group#enquire';
  };
  form.addEventListener('click', (e) => {
    const g = e.target.closest('[data-tc-step]'); const v = e.target.closest('[data-tc-veg]');
    if (g) state.guests = Math.max(t.minGuests, Math.min(12, state.guests + Number(g.dataset.tcStep)));
    if (v) state.veg = Math.max(0, Math.min(state.guests, state.veg + Number(v.dataset.tcVeg)));
    if (g || v) paint();
  });
  form.addEventListener('change', (e) => { if (e.target.name === 'pair') { state.pair = e.target.value; paint(); } });
  paint();
}

/* ---------- the à la carte, filtered by diet and spice ---------- */
function mountCarte() {
  const el = $('[data-carte]');
  const q = new URLSearchParams(location.search);
  const state = { diet: 'all', spice: spiceById(q.get('spice') || '') ? q.get('spice') : '' };
  $('[data-spice-filter]').innerHTML = `<span class="spicefilter__label">Made with</span>${content.spices.map((s) => `<button type="button" class="spicechip" data-sf="${s.id}" aria-pressed="false">
    <span class="spicechip__img">${img(mediaById(s.photo), { sizes: '40px', alt: '' })}</span>${esc(s.name)}</button>`).join('')}`;
  const draw = () => {
    $$('[data-sf]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sf === state.spice)));
    $$('[data-df]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.df === state.diet)));
    const ok = (p) => (state.diet === 'all' || (state.diet === 'veg' && p.dietary.includes('vegetarian')) || (state.diet === 'vegan' && p.dietary.includes('vegan')) || (state.diet === 'mild' && (p.heat || 0) < 2))
      && (!state.spice || p.spices.includes(state.spice));
    const cats = menu.categories.filter((c) => c.id !== 'drinks').map((c) => ({ c, list: menu.products.filter((p) => p.categoryId === c.id && ok(p)) })).filter((x) => x.list.length);
    el.innerHTML = cats.length ? cats.map(({ c, list }) => `<section class="mcat" aria-labelledby="mc-${c.id}">
      <header class="mcat__head"><h3 class="mcat__h" id="mc-${c.id}">${esc(c.name)}</h3><p>${esc(c.blurb)}</p></header>
      <ul class="mlines" role="list">${list.map((p) => `<li class="mline">
        <div class="mline__main"><h4 class="mline__name">${esc(p.name)} ${heat(p.heat)}${dietBadges(p)}${p.labels?.[0] === 'Signature' ? '<span class="tag">Signature</span>' : ''}</h4>
        <p class="mline__desc">${esc(p.description)}</p>
        ${p.spices.length ? `<p class="mline__spices">${p.spices.map((id) => `<span${id === state.spice ? ' class="is-on"' : ''}>${esc(spiceById(id).name)}</span>`).join('')}</p>` : ''}</div>
        <p class="mline__price">${fromPrice(p)}</p>
        <button type="button" class="mline__add" data-order-product="${esc(p.id)}" aria-label="Order ${esc(p.name)} for collection or delivery"><span aria-hidden="true">+</span></button></li>`).join('')}</ul></section>`).join('')
      : '<p class="carte__empty">No dishes match both filters. <button type="button" class="link" data-clear-filters>Show everything</button></p>';
  };
  $('[data-spice-filter]').addEventListener('click', (e) => { const b = e.target.closest('[data-sf]'); if (!b) return; state.spice = state.spice === b.dataset.sf ? '' : b.dataset.sf; draw(); });
  $('[data-diet-filter]').addEventListener('click', (e) => { const b = e.target.closest('[data-df]'); if (!b) return; state.diet = b.dataset.df; draw(); });
  el.addEventListener('click', (e) => { if (e.target.closest('[data-clear-filters]')) { state.diet = 'all'; state.spice = ''; draw(); } });
  draw();
}

/* ---------- catering estimate ---------- */
function mountQuote() {
  const c = content.catering;
  const form = $('[data-quote]');
  $('[data-tiers]').innerHTML = c.tiers.map((t) => `<li class="tier tier--${t.id}">
    ${t.popular ? '<p class="tier__flag">Most booked</p>' : ''}
    <h3 class="tier__name">${esc(t.name)}</h3><p class="tier__lede">${esc(t.lede)}</p>
    <p class="tier__price"><b>${pounds(t.price)}</b> a guest</p>
    <ul class="tier__items" role="list">${t.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>
    <button type="button" class="btn btn--ghost btn--sm" data-pick-tier="${t.id}">Price the ${esc(t.name)} menu</button></li>`).join('');
  $('[data-q-events]').innerHTML = c.events.map((e) => `<option>${esc(e)}</option>`).join('');
  const radio = (name, items, checked, sub) => items.map((x) => `<label class="opt"><input type="radio" name="${name}" value="${x.id}"${x.id === checked ? ' checked' : ''}><span class="opt__tick" aria-hidden="true"></span><span class="opt__name">${esc(x.name)}<small>${esc(sub(x))}</small></span></label>`).join('');
  $('[data-q-tiers]').innerHTML = radio('tier', c.tiers, 'gold', (t) => `${pounds(t.price)} a guest`);
  $('[data-q-styles]').innerHTML = radio('style', c.styles, 'buffet', (s) => (s.perHead ? `+${pounds(s.perHead)} a guest. ${s.note}` : s.note));
  $('[data-q-extras]').innerHTML = c.extras.map((x) => `<label class="opt opt--check"><input type="checkbox" name="extra" value="${x.id}"><span class="opt__tick" aria-hidden="true"></span><span class="opt__name">${esc(x.name)}<small>${esc(x.note)}</small></span><span class="opt__price">${pounds(x.price)}${x.per === 'guest' ? ' a guest' : ''}</span></label>`).join('');
  $('[data-steps]').innerHTML = c.steps.map((s) => `<li class="step"><h3 class="step__t">${esc(s.t)}</h3><p>${esc(s.b)}</p></li>`).join('');
  $('[data-venues]').textContent = c.venues;
  let summary = '';
  const paint = () => {
    const guests = Number(form.guests.value);
    const tier = c.tiers.find((t) => t.id === form.tier.value);
    const style = c.styles.find((s) => s.id === form.style.value);
    const extras = $$('input[name="extra"]:checked', form).map((i) => c.extras.find((x) => x.id === i.value));
    const lines = [[`${tier.name} menu, ${guests} × ${pounds(tier.price)}`, guests * tier.price]];
    if (style.perHead) lines.push([`${style.name}, ${guests} × ${pounds(style.perHead)}`, guests * style.perHead]);
    extras.forEach((x) => lines.push([x.per === 'guest' ? `${x.name}, ${guests} × ${pounds(x.price)}` : x.name, x.per === 'guest' ? guests * x.price : x.price]));
    const total = lines.reduce((s, l) => s + l[1], 0);
    $('[data-q-guests-out]').textContent = guests;
    $('[data-quote-title]').textContent = `${form.event.value}: ${tier.name} menu for ${guests}`;
    $('[data-quote-lines]').innerHTML = lines.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${pounds(v)}</dd></div>`).join('');
    $('[data-quote-total]').textContent = pounds(total);
    $('[data-quote-deposit]').innerHTML = `About <b>${money(total / guests)}</b> a guest. A ${c.depositPercent}% deposit of <b>${pounds(Math.round(total * c.depositPercent / 100))}</b> holds the date.`;
    summary = `${form.event.value} for ${guests} guests: ${tier.name} menu, ${style.name.toLowerCase()}${extras.length ? `, with ${extras.map((x) => x.name.toLowerCase()).join(', ')}` : ''}. Estimate ${pounds(total)}.`;
    $('[data-enq-summary]').innerHTML = `<b>Your estimate</b> ${esc(summary)} <a class="link" href="#price">Change it</a>`;
  };
  form.addEventListener('input', paint);
  form.addEventListener('change', paint);
  $('[data-tiers]').addEventListener('click', (e) => {
    const b = e.target.closest('[data-pick-tier]'); if (!b) return;
    form.tier.value = b.dataset.pickTier; paint();
    $('#price').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });
  paint();
  const enq = $('[data-catering-form]');
  initForm(enq, {
    onSubmit: () => Data.submitEnquiry('catering'),
    onSuccess: () => { $('[data-success-text]').textContent = `We'd reply within two working days with a menu and a quote for: ${summary} Demo: nothing was sent.`; }
  });
}

/* ---------- pages ---------- */
const PAGES = {
  async home() {
    mountTin();
    initBookingBar($('[data-booking-bar]'), config.reservations);
    paintHeader();
    mountSevenHome();
    $('[data-favourites]').innerHTML = ['butter-chicken', 'lamb-biryani', 'lamb-chops', 'dal-saffron'].map((id) => dishCard(menu.byId[id])).join('');
    $('[data-rooms]').innerHTML = content.areas.map(roomCard).join('');
    $('[data-home-offers]').innerHTML = liveOffers().sort((a, b) => a.st.rank - b.st.rank).slice(0, 3).map((x) => offerCard(x.o)).join('');
    $('[data-reviews]').innerHTML = content.reviews.slice(0, 3).map(reviewCard).join('');
    $('[data-home-status]').innerHTML = statusHtml();
  },

  async menu() {
    mountCarte();
    mountTastingMenu();
    $('[data-lunch]').innerHTML = content.lunch.map((l) => `<li class="lunch">
      <figure class="lunch__photo">${img(mediaById(l.photo), { sizes: '(min-width: 960px) 30vw, 100vw' })}</figure>
      <div class="lunch__body"><h3 class="lunch__name">${esc(l.name)}</h3><p>${esc(l.body)}</p><p class="lunch__price">${pounds(l.price)}</p></div></li>`).join('');
    allergenTable($('[data-allergen-table]'));
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  },

  async drinks() {
    const kinds = ['All', ...new Set(content.wines.map((w) => w.kind))];
    const f = $('[data-wine-filter]');
    f.innerHTML = kinds.map((k, i) => `<button type="button" class="chip" data-wk="${esc(k)}" aria-pressed="${i === 0}">${esc(k)}</button>`).join('');
    const t = $('[data-wines]');
    const cap = t.querySelector('caption').outerHTML;
    const draw = (k) => {
      $$('[data-wk]', f).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.wk === k)));
      t.innerHTML = `${cap}<thead><tr><th scope="col">Wine</th><th scope="col">Drink it with</th><th scope="col">Glass</th><th scope="col">Bottle</th></tr></thead>
        <tbody>${content.wines.filter((w) => k === 'All' || w.kind === k).map((w) => `<tr><th scope="row">${esc(w.name)}<small>${esc(w.kind)}</small></th><td>${esc(w.note)}</td><td class="mono">${w.glass ? money(w.glass) : '–'}</td><td class="mono">${w.bottle ? pounds(w.bottle) : '–'}</td></tr>`).join('')}</tbody>`;
    };
    f.addEventListener('click', (e) => { const b = e.target.closest('[data-wk]'); if (b) draw(b.dataset.wk); });
    draw('All');
    $('[data-drinks]').innerHTML = content.drinks.map((d) => `<section class="drinks"><h3 class="drinks__h"><span lang="hi" aria-hidden="true">${esc(d.hi)}</span> ${esc(d.group)}</h3>
      <dl>${d.items.map(([n, p]) => `<div><dt>${esc(n)}</dt><dd>${esc(p)}</dd></div>`).join('')}</dl></section>`).join('');
  },

  async offers() {
    const list = $('[data-offers]');
    const draw = (tag) => {
      $$('[data-of]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.of === tag)));
      list.innerHTML = liveOffers().filter((x) => tag === 'all' || x.o.tag.toLowerCase().includes(tag.toLowerCase())).sort((a, b) => a.st.rank - b.st.rank).map((x) => offerCard(x.o)).join('');
    };
    $('[data-offer-filter]').addEventListener('click', (e) => { const b = e.target.closest('[data-of]'); if (b) draw(b.dataset.of); });
    draw('all');
  },

  async catering() { mountQuote(); },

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
      const room = content.areas.find((r) => r.id === id);
      pic.innerHTML = `${img(mediaById(a ? a.photo : 'dining-room'), { sizes: '(min-width: 1000px) 30vw, 90vw' })}
        <figcaption><b>${esc(a ? a.name : 'Anywhere')}</b> ${esc(room ? room.body : 'We\'ll give you the best table we have for your party, usually in the dining room.')}</figcaption>`;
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
    const tags = { food: 'Dishes', spice: 'Spices', kitchen: 'The kitchen', room: 'The rooms' };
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
          group: `For ${plural(n, 'guest')} we'd hold the Jewel Room and reply within a day with the menu and a link to secure it with a card. Demo: nothing was sent.`,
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
  el.innerHTML = `<table class="dtable allergen-table"><caption class="sr-only">Allergens in each dish as standard (sample data). Allergens in nothing on the menu are left out.</caption>
    <thead><tr><th scope="col">Dish</th>${used.map((k) => `<th scope="col"><span>${esc(menu.allergenKeys[k])}</span></th>`).join('')}</tr></thead>
    <tbody>${menu.categories.map((c) => `<tr class="allergen-table__cat"><th scope="rowgroup" colspan="${used.length + 1}">${esc(c.name)}</th></tr>${menu.products.filter((p) => p.categoryId === c.id).map((p) => `<tr><th scope="row">${esc(p.name)}</th>${used.map((k) => ((p.allergens || []).includes(k) ? `<td class="has"><span aria-hidden="true">●</span><span class="sr-only">Contains ${esc(menu.allergenKeys[k])}</span></td>` : '<td><span class="sr-only">No</span></td>')).join('')}</tr>`).join('')}`).join('')}</tbody></table>
    <p class="small muted allergen-note">Not listed because nothing on the menu contains them: ${Object.keys(menu.allergenKeys).filter((k) => !used.includes(k)).map((k) => menu.allergenKeys[k].toLowerCase()).join(', ')}. The Seven changes with the seasons: ask your server for its allergens on the night.</p>`;
}

boot();
