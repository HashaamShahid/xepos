// The Chippy (FOS079) page wiring: a traditional fish and chip shop in Tynemouth with split hours
// (dinner and tea), a side hatch for online orders and delivery round the bay.
// What's its own: the peg letterboard (today's catch with portions left, and the menu board), the
// queue at the counter in the header, ten-minute hatch slots that show how full they are (chosen on
// the home page, labelled in checkout), fish that are only on when the boats land them, set meals
// that only run at certain times, and the two fryers (beef dripping and veggie). Ordering, checkout
// and tracking are shared.
import { $, $$, esc, money, setLocale, slotLabel, toast, toMinutes } from '../../../../shared/js/format.js';
import * as Data from '../../../../shared/js/demo-data-service.js';
import * as Basket from '../../../../shared/js/basket.js';
import { initNavigation } from '../../../../shared/js/navigation.js';
import { configureOrdering, initOrderPage, openProductModal } from '../../../../shared/js/ordering.js';
import { initCheckout } from '../../../../shared/js/checkout.js';
import { initTracking } from '../../../../shared/js/tracking.js';
import { initOfferBar } from '../../../../shared/js/offer-bar.js';
import { initForm, RULES } from '../../../../shared/js/forms.js';
import { img } from '../../../../shared/js/media.js';

const page = document.body.dataset.page;
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const star = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m12 2 3 6.9 7.5.7-5.7 5 1.7 7.4L12 18.3 5.5 22l1.7-7.4-5.7-5 7.5-.7z"/></svg>';
let config; let menu; let shop; let content = {}; let media = [];

/* ---------- small helpers ---------- */
const mediaById = (id) => media.find((m) => m.id === id);
const photoOf = (p) => (typeof p.photo === 'string' ? mediaById(p.photo) : p.photo) || null;
const clock = () => Data.offerClock().date;
const now = () => Data.londonNow(clock());
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** "16:30" → "4:30pm", "12:00" → "noon", "14:00" → "2pm" (how a chip shop writes its hours). */
const ampm = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  if (h === 12 && !m) return 'noon';
  if (h === 0 || h === 24) return 'midnight';
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''}${h < 12 ? 'am' : 'pm'}`;
};
const fmtDate = (d, o) => new Intl.DateTimeFormat('en-GB', { ...o, timeZone: 'Europe/London' }).format(d);
const nextOn = (days) => { // the next day (after today) a day-locked item is on, as "Friday"
  for (let n = 1; n <= 7; n++) if (days.includes((now().day + n) % 7)) return n === 1 ? 'tomorrow' : DAYS[(now().day + n) % 7];
  return '';
};
/** Products without a photo get a little letterboard tile with their name, like the board itself. */
const tile = (p) => `<span class="ptile" aria-hidden="true"><span>${esc(p.name)}</span></span>`;
/** A tiny seeded random number (0–1), so the same slot shows the same fullness all evening. */
const seeded = (s) => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 1000) / 1000; };

async function boot() {
  config = await Data.getConfig();
  setLocale(config.business.locale, config.business.currency);
  Basket.initBasket(config.templateId);
  let locations;
  [menu, locations, content, media] = await Promise.all([Data.getMenu(), Data.getLocations(), Data.getContent(), Data.getMedia()]);
  shop = locations[0];
  applyAvailability();
  Basket.reprice(menu.byId);
  // One shop: collection always means this shop. Links can set the mode: order.html?mode=collection
  const q = new URLSearchParams(location.search);
  if (['delivery', 'collection'].includes(q.get('mode'))) Basket.setContext(q.get('mode') === 'collection' ? { ...Basket.deliveryContext(null), mode: 'collection', locationId: shop.id } : { mode: 'delivery' });
  if (Basket.getContext().mode === 'collection' && Basket.getContext().locationId !== shop.id) Basket.setContext({ locationId: shop.id });
  initOfferBar().catch(() => {});
  initNavigation();
  configureOrdering({ renderMedia, menu, config });
  paintHeader();
  Basket.onChange(paintHeader);
  paintFooter();
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-order-product]');
    if (!b) return;
    e.preventDefault();
    const p = menu.byId[b.dataset.orderProduct];
    if (!p) return;
    if (!p.available) { toast(`${p.name}: ${p.unavailableLabel}`); return; }
    openProductModal(p, { preset: b.dataset.preset ? JSON.parse(b.dataset.preset) : null });
  });
  const run = PAGES[page];
  if (run) await run();
  setInterval(paintHeader, 60000); // the queue moves on through the evening
}

/** Fish that only come in on some days, set meals that only run at some times, and gluten-free Monday. */
function applyAvailability() {
  const t = now();
  for (const p of menu.products) {
    if (p.days) {
      const on = p.days.includes(t.day);
      p.available = on;
      if (!on) p.unavailableLabel = `Not landed today · back ${nextOn(p.days)}`;
    }
    if (p.window) {
      const w = p.window;
      const on = w.days.includes(t.day) && t.minutes >= toMinutes(w.from) && t.minutes < toMinutes(w.to);
      p.available = on;
      if (!on) p.unavailableLabel = p.windowLabel;
    }
  }
  // Gluten-free batter costs £1, free on Mondays. Every fish shares the same option, so one change does it.
  const gf = menu.modifierLibrary.batter.options.find((o) => o.id === 'gluten-free');
  if (t.day === 1) { gf.price = 0; gf.name = 'Gluten-free batter, from the separate fryer (free on Mondays)'; }
}

/* ---------- pictures ---------- */
function renderMedia(p, art, { large = false } = {}) {
  const ph = photoOf(p);
  return ph ? img(ph, { sizes: large ? '600px' : '(min-width: 900px) 260px, 45vw', alt: '' }) : tile(p);
}
const dietBadges = (p) => (p.dietary || []).filter((d) => !(d === 'vegetarian' && p.dietary.includes('vegan')))
  .map((d) => `<span class="diet diet--${d}" title="${esc(menu.dietaryKeys[d])}">${d === 'vegan' ? 'VG' : 'V'}<span class="sr-only"> ${esc(menu.dietaryKeys[d])}</span></span>`).join('');

/* ---------- the queue and the hatch ---------- */
/** Minutes of queue at the counter right now, from content.json → queue (sample figures by day and hour). */
function queueNow(t = now()) {
  const s = Data.getOpenStatus(shop, t);
  if (Data.closedOn(shop, Data.isoDate(clock()))) return { open: false, status: { open: false, label: 'Closed today' } };
  if (!s.open) return { open: false, status: s };
  const qq = content.queue;
  const f = qq.byHour[String(Math.floor(t.minutes / 60))] ?? 0.4;
  const wobble = 0.85 + seeded(`${Data.isoDate(clock())}:${Math.floor(t.minutes / 10)}`) * 0.3;
  return { open: true, status: s, minutes: Math.max(2, Math.round(qq.byDay[t.day] * f * wobble)) };
}

/** Collection slots with how full each one is: [{ value, label, time, booked, cap, state }].
 *  Fullness is sample data seeded by date and time; a live site would count the hatch orders. */
function hatchSlots() {
  const t = now();
  const qq = content.queue;
  const raw = Data.getTimeSlots(shop, 'collection', { slotMinutes: config.ordering.slotMinutes, now: t, orderAhead: true });
  return raw.map((value) => {
    const ahead = value.startsWith('+') ? Number(value.slice(1, value.indexOf(' '))) : 0;
    const hhmm = value.slice(-5);
    const day = (t.day + ahead) % 7;
    const busy = (qq.byDay[day] / 14) * (qq.byHour[hhmm.slice(0, 2)] ?? 0.4);
    const fill = clamp(busy * 0.55 + seeded(`${Data.isoDate(clock())}:${value}`) * 0.4, 0, 1);
    const booked = Math.round(fill * qq.hatchCapacity);
    const state = booked >= qq.hatchCapacity ? 'full' : booked / qq.hatchCapacity >= qq.busy.busy - 0.2 ? 'busy' : 'quiet';
    return { value, time: hhmm, ahead, label: slotLabel(value), booked, cap: qq.hatchCapacity, state };
  });
}
const stateWord = { quiet: 'quiet', busy: 'busy', full: 'full' };

function paintHeader() {
  const qn = queueNow();
  const k = $('[data-queue-k]'); const v = $('[data-queue-v]'); const dot = $('[data-queue-dot]');
  if (k && v) {
    if (qn.open) {
      k.textContent = `Queue about ${qn.minutes} min`;
      v.textContent = 'Skip it: order for the hatch';
      dot.dataset.level = qn.minutes >= 12 ? 'high' : qn.minutes >= 7 ? 'mid' : 'low';
    } else {
      k.textContent = 'Fryers off';
      v.textContent = qn.status.label.replace(/^Closed · o/, 'O');
      dot.dataset.level = 'off';
    }
    $('[data-queue-pill]').setAttribute('aria-label', qn.open ? `Queue at the counter about ${qn.minutes} minutes. Order online for the side hatch instead.` : `Closed now. ${qn.status.label}. Order ahead for the side hatch.`);
  }
  const lines = Basket.getLines();
  const sub = lines.reduce((s, x) => s + x.unitPrice * x.qty, 0);
  $$('[data-basket-total]').forEach((el) => { el.hidden = !lines.length; el.textContent = money(sub); });
  $$('[data-basket-link]').forEach((el) => el.setAttribute('aria-label', lines.length ? `Basket: ${plural(Basket.count(lines), 'item')}, ${money(sub)}` : 'Basket, empty'));
}

/** Hours as a chip shop writes them: one row per run of days with the same sessions. */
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
const closedText = () => `Closed on Christmas Day, Boxing Day and New Year's Day.`;
const statusHtml = () => { const s = Data.getOpenStatus(shop, now()); return `<span class="status ${s.open ? 'is-open' : 'is-closed'}">${esc(s.label)}</span>`; };

function paintFooter() {
  const el = $('[data-footer-hours]');
  if (el) el.innerHTML = hoursHtml();
  const st = $('[data-footer-status]');
  if (st) st.innerHTML = `${statusHtml()} ${esc(closedText())}`;
}

/* ---------- delivery checks ---------- */
function deliveryMessage(res) {
  const z = res.zone;
  return `We deliver to <b>${esc(res.postcode)}</b> (${esc(z.label)}) in ${z.etaMin}–${z.etaMax} minutes. Delivery ${money(z.fee)}, free over ${money(config.ordering.freeDeliveryOver)}; minimum order ${money(z.minOrder)}.`;
}
async function checkPostcode(value) {
  const res = await Data.checkDeliveryPostcode(value);
  if (res.ok) Basket.setContext({ mode: 'delivery', ...Basket.deliveryContext(res) });
  return res;
}
const postcodeError = (res) => (res.reason === 'invalid'
  ? `Enter a full UK postcode, for example ${config.ordering.postcodeExample}.`
  : `We don't deliver to ${esc(res.postcode)}: it's too far for the chips to stay crisp. You can <a class="link" href="order.html?mode=collection">collect from the side hatch</a>.`);
function bindPostcode(form, out) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await checkPostcode(form.postcode.value);
    form.classList.toggle('is-invalid', !res.ok);
    out.innerHTML = res.ok ? `<span class="ok">✓ ${deliveryMessage(res)}</span> <a class="link" href="order.html">Start your order</a>` : postcodeError(res);
  });
  const c = Basket.getContext();
  if (c.mode === 'delivery' && c.postcode) form.postcode.value = c.postcode;
}

/* ---------- the letterboard ---------- */
/** Portions left of each fish, counted down through the day's sessions (sample figures). */
function catchRows() {
  const t = now();
  return content.catch.map((c) => {
    const p = menu.byId[c.id];
    const sessions = Data.sessionsFor(shop, t.day);
    const open = sessions.length ? toMinutes(sessions[0].open) : 0;
    const close = sessions.length ? toMinutes(sessions[sessions.length - 1].close) : 1;
    const through = clamp((t.minutes - open) / (close - open), 0, 1);
    const left = p.available ? Math.max(0, Math.round(c.portions * (1 - through * 0.82))) : 0;
    return { c, p, left };
  });
}
function paintCatch() {
  const ul = $('[data-catch]');
  if (!ul) return;
  $('[data-catch-date]').textContent = fmtDate(clock(), { weekday: 'long', day: 'numeric', month: 'short' });
  ul.innerHTML = catchRows().map(({ c, p, left }) => {
    const reg = p.price; const off = !p.available;
    return `<li class="lrow${off ? ' is-off' : ''}">
      <span class="lrow__name">${esc(c.fish)}</span>
      <span class="lrow__from">${off ? esc(p.unavailableLabel.replace('Not landed today · ', 'Not landed today, ')) : `${esc(c.boat)} · ${esc(c.from === 'North Shields Fish Quay' ? `landed ${c.landed}` : c.ground)}`}</span>
      <span class="lrow__left">${off ? '—' : `${left} left`}</span>
      <span class="lrow__price">${off ? '' : `<button type="button" class="lbtn" data-order-product="${esc(p.id)}" aria-label="Order ${esc(c.fish)}, from ${money(reg)}">${money(reg)}</button>`}</span>
    </li>`;
  }).join('');
}

/* ---------- pages ---------- */
const PAGES = {
  async home() {
    paintCatch();
    // the queue card in the hero
    const qn = queueNow();
    const slots = hatchSlots();
    const next = slots.find((s) => s.state !== 'full');
    $('[data-q-now]').textContent = qn.open ? `About ${qn.minutes} min queue` : 'Fryers off';
    $('[data-q-next]').textContent = next ? (next.ahead ? next.label.replace(' at ', ', ') : next.time) : 'None left today';
    $('[data-q-note]').textContent = qn.open ? 'Order online and walk past the queue. Sample figures: a live site reads them from the till.' : `${Data.getOpenStatus(shop, now()).label}. You can order now for the first slot.`;
    paintHatch($('[data-hatch-slots]'), slots);
    // favourites
    $('[data-favs]').innerHTML = ['haddock', 'cod', 'fishcake', 'battered-sausage', 'scampi', 'kids-fish'].map((id) => favCard(menu.byId[id])).join('');
    $('[data-fryers]').innerHTML = fryerCards();
    paintWeek($('[data-week]'), 7, { compact: true });
    bindPostcode($('[data-where-form]'), $('[data-where-result]'));
    $('[data-reviews]').innerHTML = content.reviews.slice(0, 3).map(reviewCard).join('');
    $('[data-home-hours]').innerHTML = hoursHtml();
    $('[data-home-status]').innerHTML = statusHtml();
  },

  async menu() {
    const boards = $('[data-boards]');
    const draw = (filter) => {
      const keep = (p) => filter === 'all'
        || (filter === 'veggie' && (p.dietary.includes('vegetarian') || p.modifierGroups.some((g) => g.id === 'fryer')))
        || (filter === 'gf' && (p.modifierGroups.some((g) => g.id === 'batter') || (!p.allergens.includes('gluten') && p.categoryId !== 'specials')));
      boards.innerHTML = menu.categories.map((c) => {
        const list = menu.products.filter((p) => p.categoryId === c.id && keep(p));
        if (!list.length) return '';
        // two price columns when anything on this board comes in sizes, headed by the first sized item's sizes
        const sized = list.map(sizeGroup).find(Boolean);
        const cols = sized ? 2 : 1;
        const head = sized ? `<span class="lboard__cols" aria-hidden="true">${sized.options.slice(0, 2).map((o) => `<span>${COL[o.id] || esc(o.name)}</span>`).join('')}</span>` : '';
        return `<section class="lboard lboard--menu lboard--cols${cols}" id="cat-${esc(c.id)}" aria-labelledby="b-${esc(c.id)}">
          <h2 class="lboard__h" id="b-${esc(c.id)}"><span>${esc(c.name)}</span>${head}</h2>
          <p class="lboard__blurb">${esc(c.blurb)}</p>
          <ul class="lboard__rows" role="list">${list.map((p) => boardRow(p, cols)).join('')}</ul>
        </section>`;
      }).join('');
      const note = $('[data-board-note]');
      note.hidden = filter === 'all';
      note.textContent = filter === 'veggie'
        ? 'Showing what can come from the veggie fryer (vegetable oil). Ask for it when you order: chips come from the beef dripping range unless you do.'
        : filter === 'gf' ? 'Showing fish that can be done in gluten-free batter from the separate fryer, and items with no gluten as standard. Our kitchen handles wheat, so we can\'t promise there are no traces.' : '';
    };
    $('[data-board-filter]').addEventListener('click', (e) => {
      const b = e.target.closest('[data-filter]');
      if (!b) return;
      $$('[data-filter]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      draw(b.dataset.filter);
    });
    draw('all');
    $('[data-fryers]').innerHTML = fryerCards();
    allergenTable($('[data-allergen-table]'));
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  },

  async order() {
    await initOrderPage(document);
    const relabel = () => { // the order page's time list, with how busy each hatch slot is
      const sel = $('[data-time] select');
      if (!sel || Basket.getContext().mode !== 'collection') return;
      const byValue = Object.fromEntries(hatchSlots().map((s) => [s.value, s]));
      for (const o of sel.options) {
        const s = byValue[o.value];
        if (s && !o.dataset.done) { o.textContent = `${o.textContent} · ${stateWord[s.state]}`; o.disabled = s.state === 'full'; o.dataset.done = '1'; }
      }
    };
    relabel();
    Basket.onChange(relabel);
    if (location.hash === '#basket') $('[data-basket-bar]')?.click();
  },

  async offers() {
    const t = now();
    const today = content.week[String(t.day)];
    $('[data-offers-today]').textContent = `Today: ${today.title}. ${today.body}`;
    paintWeek($('[data-weekboard]'), 7);
    const d0 = Data.isoDate(clock());
    $('[data-offer-cards]').innerHTML = content.offers.filter((o) => !(o.showUntil && d0 > o.showUntil)).map((o) => {
      const live = o.schedule && Data.offerStatus(o, clock()).active;
      return `<article class="ocard${live ? ' is-live' : ''}" id="offer-${esc(o.id)}">
        <p class="ocard__k">${live ? '<span class="badge badge--live">On now</span> ' : ''}${esc(o.kicker)}</p><h3 class="ocard__title">${esc(o.title)}</h3><p>${esc(o.body)}</p>
        ${o.code ? `<p class="ocard__code"><span>Code</span><b>${esc(o.code)}</b></p>` : ''}
        ${o.cta ? `<a class="btn ${live ? 'btn--primary' : 'btn--ghost'} btn--sm" href="${esc(o.href)}">${esc(o.cta)}</a>` : ''}</article>`;
    }).join('');
    valueTable($('[data-value-table]'));
  },

  async delivery() {
    bindPostcode($('[data-loc-form]'), $('[data-loc-result]'));
    $('[data-promise]').textContent = content.delivery.promise;
    $('[data-zones]').innerHTML = shop.deliveryZones.map((z) => `<article class="zone">
      <p class="zone__codes">${z.postcodes.map((p) => `<span>${esc(p)}</span>`).join('')}</p>
      <h3 class="zone__name">${esc(z.label)}</h3>
      <dl class="zone__facts"><div><dt>Delivery</dt><dd>${money(z.fee)}</dd></div><div><dt>Minimum</dt><dd>${money(z.minOrder)}</dd></div><div><dt>Time</dt><dd>${z.etaMin}–${z.etaMax} min</dd></div><div><dt>Distance</dt><dd>Up to ${z.miles} miles</dd></div></dl>
    </article>`).join('') + `<article class="zone zone--out"><p class="zone__codes"><span>NE25</span><span>NE28</span><span>Further</span></p><h3 class="zone__name">Too far for crisp chips</h3><p>Monkseaton, Wallsend and beyond. Collect from the side hatch instead: ready in about ten minutes.</p></article>`;
    $('[data-delivery-notes]').innerHTML = content.delivery.notes.map((n) => `<li>${esc(n)}</li>`).join('');
    // the journey from fryer to door, for the zone you choose
    let zi = 0;
    const seg = $('[data-journey-zones]');
    seg.innerHTML = shop.deliveryZones.map((z, i) => `<button type="button" data-zone="${i}" aria-pressed="${i === 0}">${esc(z.postcodes.join(' and '))}</button>`).join('');
    const paint = () => {
      const z = shop.deliveryZones[zi];
      const steps = [...content.delivery.steps, { min: content.delivery.steps.at(-1).min + z.etaMin - 12, title: 'At your door', body: `${esc(z.label)}: ${z.etaMin}–${z.etaMax} minutes after you order, on a normal night.` }];
      const end = steps.at(-1).min;
      $('[data-journey]').innerHTML = steps.map((s) => `<li class="jstep" style="--at:${(s.min / end * 100).toFixed(1)}%"><span class="jstep__min">${s.min} min</span><b>${esc(s.title)}</b><span>${s.body}</span></li>`).join('');
      $$('[data-zone]', seg).forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.zone) === zi)));
    };
    seg.addEventListener('click', (e) => { const b = e.target.closest('[data-zone]'); if (b) { zi = Number(b.dataset.zone); paint(); } });
    paint();
    $('[data-hatch-hours]').textContent = hourRows().map((r) => `${r.label} ${r.txt}`).join('; ');
  },

  async about() {
    $('[data-steps]').innerHTML = content.story.steps.map((s) => `<li class="dstep"><figure class="dstep__photo">${img(mediaById(s.photo), { sizes: '(min-width: 900px) 25vw, 90vw' })}</figure><p class="dstep__time">${esc(s.time)}</p><h3 class="h4">${esc(s.title)}</h3><p>${esc(s.body)}</p></li>`).join('');
    $('[data-stats]').innerHTML = content.stats.map((s) => `<li><b>${esc(s.n)}<small>${esc(s.u)}</small></b><span>${esc(s.l)}</span></li>`).join('');
    $('[data-history]').innerHTML = content.story.history.map((h) => `<li><b>${esc(h.year)}</b><span>${esc(h.text)}</span></li>`).join('');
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
          order: 'The shop would ring you back within the hour while it\'s open. Demo: nothing was sent.',
          big: `For ${n} fish we'd fry in batches of twelve and have it ready to collect in about ${Math.ceil(n / 12) * 8 + 10} minutes. We'd confirm by email within a day. Demo: nothing was sent.`,
          jobs: 'Thanks. We\'d reply within a week. Demo: nothing was sent.'
        };
        $('[data-success-text]').textContent = t[topic()] || 'We\'d reply within a day. Demo: nothing was sent.';
      }
    });
    $('[data-faqs]').innerHTML = content.faqs.map((f) => `<details class="faq"><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('');
  },

  async checkout() {
    // Collection gets the hatch slots with how busy each is, and full ones left out. Delivery uses the standard times.
    const slotOptions = ({ context }) => {
      const qn = queueNow();
      if (context.mode !== 'collection') {
        // delivery: the same clock as the rest of the page, so a previewed time gives that day's slots
        const eta = context.eta ? `${context.eta[0]}–${context.eta[1]} min` : `about ${shop.prepMinutes.delivery} min`;
        const raw = Data.getTimeSlots(shop, 'delivery', { slotMinutes: config.ordering.slotMinutes, now: now(), orderAhead: true });
        return [...(qn.open ? [{ value: 'asap', label: `As soon as possible (${eta})` }] : []), ...raw.map((v) => ({ value: v, label: slotLabel(v) }))];
      }
      const list = hatchSlots().filter((s) => s.state !== 'full').map((s) => ({ value: s.value, label: s.label }));
      return [...(qn.open ? [{ value: 'asap', label: `As soon as it's fried (about ${shop.prepMinutes.collection} min)` }] : []), ...list];
    };
    await initCheckout(document, { config, menu, slotOptions });
    // how busy the chosen hatch slot is goes in the hint, so the option text (kept on the ticket) stays a plain time
    const form = $('form[data-checkout]'); const hint = $('[data-slot-hint]');
    const base = hint?.textContent || '';
    const showHint = () => {
      if (!form || !hint) return;
      const s = Basket.getContext().mode === 'collection' && hatchSlots().find((x) => x.value === form.time.value);
      hint.textContent = s ? `${s.state === 'busy' ? 'A busy slot' : 'A quiet slot'}: ${s.cap - s.booked} of ${s.cap} places left at the hatch (sample figures).` : base;
    };
    form?.addEventListener('change', () => setTimeout(showHint));
    Basket.onChange(() => setTimeout(showHint));
    showHint();
  },

  async confirmation() {
    initTracking(document, { config });
    const ref = new URLSearchParams(location.search).get('ref');
    const o = ref && Data.getOrder(config.templateId, ref);
    const el = $('[data-hatch-where]');
    if (el && (!o || o.mode === 'collection')) { el.hidden = false; el.textContent = `${shop.hatch}. Give your name at the window.`; }
  }
};

/* ---------- shared bits ---------- */
function paintHatch(ol, slots) {
  if (!ol) return;
  const c = Basket.getContext();
  const first = slots[0];
  $('[data-hatch-day]').textContent = !first ? 'No slots left' : first.ahead ? `${slotLabel(first.value).split(' at ')[0]}: the shop is closed now, so these are the next slots` : 'Today';
  const show = slots.filter((s) => s.ahead === (first?.ahead ?? 0)).slice(0, 18);
  ol.innerHTML = show.map((s) => {
    const on = c.mode === 'collection' && c.time === s.value;
    return `<li><button type="button" class="slot slot--${s.state}" data-slot="${esc(s.value)}" aria-pressed="${on}"${s.state === 'full' ? ' disabled' : ''} aria-label="${esc(s.label)}, ${s.state === 'full' ? 'full' : `${s.cap - s.booked} of ${s.cap} places left`}">
      <b>${esc(s.time)}</b><span class="slot__bar" style="--f:${(s.booked / s.cap * 100).toFixed(0)}%"></span><small>${s.state === 'full' ? 'Full' : `${s.cap - s.booked} left`}</small></button></li>`;
  }).join('') || '<li class="muted">No more hatch slots today.</li>';
  ol.onclick = (e) => {
    const b = e.target.closest('[data-slot]');
    if (!b || b.disabled) return;
    Basket.setContext({ ...Basket.deliveryContext(null), mode: 'collection', locationId: shop.id, time: b.dataset.slot });
    $$('[data-slot]', ol).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    toast(`Hatch slot ${slotLabel(b.dataset.slot)} saved. Add your food and it'll be ready then.`);
  };
}

function favCard(p) {
  const ph = photoOf(p);
  return `<article class="fav">
    <button type="button" class="fav__photo" data-order-product="${esc(p.id)}" tabindex="-1" aria-hidden="true"${p.available ? '' : ' disabled'}>${ph ? img(ph, { sizes: '(min-width: 900px) 30vw, 90vw', alt: '' }) : tile(p)}</button>
    <div class="fav__body">
      <h3 class="fav__name">${esc(p.name)} ${dietBadges(p)}</h3>
      <p class="fav__desc">${esc(p.description)}</p>
      <p class="fav__foot"><span class="fav__price">${p.promoPrice != null ? `<s>${money(p.price)}</s> ${money(p.promoPrice)}` : `${p.modifierGroups.some((g) => g.id === 'size') ? 'From ' : ''}${money(p.price)}`}</span>
      <button type="button" class="btn btn--sm btn--primary" data-order-product="${esc(p.id)}"${p.available ? '' : ' disabled'}>${p.available ? 'Add' : esc(p.unavailableLabel)}</button></p>
    </div></article>`;
}

function fryerCards() {
  return content.fryers.map((f) => `<article class="fryer fryer--${esc(f.id)}">
    <figure class="fryer__photo">${img(mediaById(f.photo), { sizes: '(min-width: 900px) 40vw, 90vw' })}</figure>
    <div class="fryer__body"><h3 class="fryer__name">${esc(f.name)}</h3><p>${esc(f.body)}</p><p class="fryer__items"><b>From this fryer:</b> ${esc(f.items)}</p></div>
  </article>`).join('');
}

/** One line on the menu board: name, a short description, and a price button for each size. */
const COL = { regular: 'Reg', large: 'Lge', small: 'Small' };
const sizeGroup = (p) => p.modifierGroups.find((g) => g.id === 'size' || g.id === 'chip-size' || g.id === 'pot-size');
function boardRow(p, cols = 1) {
  const sizeG = sizeGroup(p);
  const off = !p.available;
  const prices = sizeG
    ? sizeG.options.slice(0, 2).map((o) => `<button type="button" class="lbtn" data-order-product="${esc(p.id)}" data-preset='${esc(JSON.stringify({ [sizeG.id]: o.id }))}' aria-label="${esc(p.name)}, ${esc(o.short || o.name)}, ${money(p.price + o.price)}"${off ? ' disabled' : ''}>${money(p.price + o.price)}</button>`).join('')
    : `<button type="button" class="lbtn" data-order-product="${esc(p.id)}" aria-label="${esc(p.name)}, ${money(p.promoPrice ?? p.price)}"${off ? ' disabled' : ''}>${money(p.promoPrice ?? p.price)}</button>${cols === 2 ? '<span class="lbtn lbtn--empty" aria-hidden="true"></span>' : ''}`;
  const extra = sizeG && sizeG.options[2] ? `<span class="lrow__more">${esc(sizeG.options[2].short || sizeG.options[2].name)} ${money(p.price + sizeG.options[2].price)}</span>` : '';
  return `<li class="lrow lrow--menu${off ? ' is-off' : ''}">
    <span class="lrow__name">${esc(p.name)}${dietBadges(p) ? ` <span class="lrow__diet">${dietBadges(p)}</span>` : ''}</span>
    <span class="lrow__from">${off ? esc(p.unavailableLabel) : esc(p.description)}${p.dietNote ? ` <em>${esc(p.dietNote)}.</em>` : ''}${extra}</span>
    <span class="lrow__prices">${prices}</span>
  </li>`;
}

function paintWeek(ol, n, { compact = false } = {}) {
  const d0 = clock();
  ol.innerHTML = Array.from({ length: n }, (_, i) => {
    const d = new Date(d0.getTime() + i * 864e5);
    const day = Data.londonNow(d).day; const iso = Data.isoDate(d);
    const closed = Data.closedOn(shop, iso);
    const w = content.week[String(day)];
    const fish = content.catch.filter((c) => { const p = menu.byId[c.id]; return !p.days || p.days.includes(day); }).map((c) => c.fish);
    return `<li class="wday${i === 0 ? ' is-today' : ''}${closed ? ' is-closed' : ''}">
      <p class="wday__name">${i === 0 ? 'Today' : fmtDate(d, { weekday: compact ? 'short' : 'long' })}<small>${fmtDate(d, { day: 'numeric', month: 'short' })}</small></p>
      ${closed ? '<p class="wday__title">Closed</p><p class="wday__body">Fryers off for the holiday.</p>' : `<p class="wday__title">${esc(w.title)}</p>${compact ? '' : `<p class="wday__body">${esc(w.body)}</p>`}
      <p class="wday__fish">${fish.map(esc).join(' · ')}</p>`}
    </li>`;
  }).join('');
}

function reviewCard(r) {
  return `<figure class="review"><p class="stars" aria-label="${r.stars} out of 5 stars">${star.repeat(r.stars)}</p><blockquote><p>${esc(r.text)}</p></blockquote><figcaption>${esc(r.name)}, ${esc(r.area)}</figcaption></figure>`;
}

function allergenTable(el) {
  const used = Object.keys(menu.allergenKeys).filter((k) => menu.products.some((p) => (p.allergens || []).includes(k)));
  el.innerHTML = `<table class="dtable allergen-table"><caption class="sr-only">Allergens in each item as standard (sample data). Allergens in nothing on the menu are left out.</caption>
    <thead><tr><th scope="col">Item</th>${used.map((k) => `<th scope="col"><span>${esc(menu.allergenKeys[k])}</span></th>`).join('')}</tr></thead>
    <tbody>${menu.categories.filter((c) => c.id !== 'specials').map((c) => `<tr class="allergen-table__cat"><th scope="rowgroup" colspan="${used.length + 1}">${esc(c.name)}</th></tr>${menu.products.filter((p) => p.categoryId === c.id).map((p) => `<tr><th scope="row">${esc(p.name)}</th>${used.map((k) => ((p.allergens || []).includes(k) ? `<td class="has"><span aria-hidden="true">●</span><span class="sr-only">Contains ${esc(menu.allergenKeys[k])}</span></td>` : '<td><span class="sr-only">No</span></td>')).join('')}</tr>`).join('')}`).join('')}</tbody></table>
    <p class="small muted" style="margin-top:10px">Not listed because nothing on the menu contains them: ${Object.keys(menu.allergenKeys).filter((k) => !used.includes(k)).map((k) => menu.allergenKeys[k].toLowerCase()).join(', ')}. Gluten-free batter has no gluten ingredients but is made in a kitchen that handles wheat.</p>`;
}

/** The set meals against the same food bought one item at a time. */
function valueTable(t) {
  const b = menu.byId;
  const chips = (size) => b.chips.price + b.chips.modifierGroups.find((g) => g.id === 'chip-size').options.find((o) => o.id === size).price;
  const pot = b['mushy-peas'].price;
  const rows = [
    { p: b['oap-lunch'], what: 'Small haddock, small chips, bread and butter, tea', alone: b.haddock.price - 1.5 + chips('small') + b['bread-butter'].price + b.tea.price, note: 'The small haddock is a lunch portion, about £1.50 less than a regular.' },
    { p: b['for-two'], what: '2 haddock, large chips, 2 pots', alone: 2 * b.haddock.price + chips('large') + 2 * pot },
    { p: b['family-tea'], what: '4 haddock, 2 large chips, 3 pots, 4 slices bread and butter', alone: 4 * b.haddock.price + 2 * chips('large') + 3 * pot + 2 * b['bread-butter'].price }
  ];
  t.insertAdjacentHTML('beforeend', `<thead><tr><th scope="col">Set meal</th><th scope="col">What's in it</th><th scope="col">On its own</th><th scope="col">Set price</th><th scope="col">You save</th></tr></thead>
    <tbody>${rows.map((r) => `<tr><th scope="row">${esc(r.p.name)}${r.p.windowLabel ? `<small>${esc(r.p.windowLabel)}</small>` : ''}</th><td>${esc(r.what)}</td><td>${money(r.alone)}</td><td>${money(r.p.price)}</td><td><b>${money(r.alone - r.p.price)}</b></td></tr>`).join('')}</tbody>`);
}

boot();
