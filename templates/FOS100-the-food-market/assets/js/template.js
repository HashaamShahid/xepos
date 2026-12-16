// The Food Market (FOS100) page wiring. A specialist food hall that sells online: aisles with search,
// filters and sorting; products sold by weight with UK unit prices; a basket drawer; three ways to get it
// (click & collect, the Norwich van, a UK chilled courier) with an order-by countdown; the Christmas feast
// planner; and corporate gifting quotes. Basket, checkout and tracking run on the shared FoodOS modules.
import { $, $$, esc, money, moneyShort, setLocale, toast, toMinutes, fromMinutes } from '../../../../shared/js/format.js';
import * as Data from '../../../../shared/js/demo-data-service.js';
import * as Basket from '../../../../shared/js/basket.js';
import { initNavigation } from '../../../../shared/js/navigation.js';
import { initCheckout } from '../../../../shared/js/checkout.js';
import { initTracking } from '../../../../shared/js/tracking.js';
import { initForm, RULES } from '../../../../shared/js/forms.js';
import { initOfferBar } from '../../../../shared/js/offer-bar.js';
import { img } from '../../../../shared/js/media.js';

const page = document.body.dataset.page;
const S = { config: null, menu: null, content: null, loc: null, mediaById: {}, byId: {} };

/* ---------- dates (all UK time) ---------- */
const today = () => Data.isoDate();
const md = (iso = today()) => iso.slice(5);
const daysFrom = (iso) => Math.round((Date.parse(`${iso}T12:00:00Z`) - Date.parse(`${today()}T12:00:00Z`)) / 864e5);
const fmt = (iso, o) => new Intl.DateTimeFormat('en-GB', { ...o, timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
const inWindow = (d, from, to) => (from <= to ? d >= from && d <= to : d >= from || d <= to);
/** 'today', 'tomorrow', 'Friday' or 'Tue 5 Jan' for a date k days away. */
const dayWord = (iso) => { const k = daysFrom(iso); return k === 0 ? 'today' : k === 1 ? 'tomorrow' : k < 7 ? fmt(iso, { weekday: 'long' }) : fmt(iso, { weekday: 'short', day: 'numeric', month: 'short' }); };
/** 'Today', 'Tomorrow', 'Friday 18 Dec' or 'Wed 23 Dec': a day people can't misread. */
const dayDate = (iso) => { const k = daysFrom(iso); return k < 2 ? cap(dayWord(iso)) : k < 7 ? fmt(iso, { weekday: 'long', day: 'numeric', month: 'short' }) : dayWord(iso); };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
/** 14:00 → 2pm, 10:30 → 10:30am */
const clock = (hhmm) => { const m = toMinutes(hhmm); const h = Math.floor(m / 60) % 24; const mm = m % 60; return `${h % 12 || 12}${mm ? `:${String(mm).padStart(2, '0')}` : ''}${h < 12 ? 'am' : 'pm'}`; };
const range = ([a, b]) => { const x = clock(a); const y = clock(b); return x.slice(-2) === y.slice(-2) ? `${x.slice(0, -2)}–${y}` : `${x}–${y}`; };
const until = (mins) => (mins >= 60 ? `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m` : `${mins} min`);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const star = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m12 2 3 6.9 7.5.7-5.7 5 1.7 7.4L12 18.3 5.5 22l1.7-7.4-5.7-5 7.5-.7z"/></svg>';

async function boot() {
  const [config, menu, content, locations, media] = await Promise.all([Data.getConfig(), Data.getMenu(), Data.getContent(), Data.getLocations(), Data.getMedia()]);
  Object.assign(S, { config, menu, content, loc: locations[0], locations, byId: menu.byId, mediaById: Object.fromEntries(media.map((m) => [m.id, m])) });
  setLocale(config.business.locale, config.business.currency);
  Basket.initBasket(config.templateId);
  Basket.reprice(menu.byId);
  // A food shop that posts: until someone says otherwise, show UK courier times.
  if (!Basket.getContext().mode) Basket.setContext({ mode: 'delivery', locationId: S.loc.id });
  initNavigation();
  initOfferBar(undefined, { href: 'delivery.html' }).catch(() => {});
  initHeader();
  initDrawer();
  initCards();
  initFooter();
  paintTickets();
  setInterval(paintTickets, 30000);
  Basket.onChange(() => { paintHeader(); paintDrawer(); paintActs(); paintTickets(); });
  await PAGES[page]?.({ config, menu, content });
}

/* =========================================================================
   Getting it: the next collection, van window and courier day
   ========================================================================= */
const D = () => S.content.delivery;
function nextCollect() {
  const now = Data.londonNow();
  for (let k = 0; k <= 10; k++) {
    const iso = Data.addDays(today(), k);
    const h = Data.hoursFor(S.loc, Data.dayOfWeek(iso));
    if (!h || Data.closedOn(S.loc, iso)) continue;
    const ready = Math.ceil(((k === 0 ? Math.max(toMinutes(h.open), now.minutes) : toMinutes(h.open)) + S.loc.prepMinutes.collection) / 15) * 15;
    if (ready <= toMinutes(h.close) - 15) return { kind: 'collect', date: iso, at: fromMinutes(ready) };
  }
  return null;
}
function nextVan() {
  const V = D().van; const now = Data.londonNow();
  for (let k = 0; k <= 10; k++) {
    const iso = Data.addDays(today(), k);
    if (!V.days.includes(Data.dayOfWeek(iso)) || Data.closedOn(S.loc, iso)) continue;
    const windows = md(iso) === '12-24' ? V.windows.slice(0, 1) : V.windows; // Christmas Eve: mornings only
    for (const w of windows) {
      const cutoff = toMinutes(w[0]) - 120; // two hours to pick and load
      if (k === 0 && now.minutes >= cutoff) continue;
      return { kind: 'van', date: iso, window: w, cutoffIn: k === 0 ? cutoff - now.minutes : null, cutoff: fromMinutes(cutoff) };
    }
  }
  return null;
}
/** Couriers collect Monday to Friday before 2pm and deliver the next day, never into the Christmas break. */
function courierDays(limit = 1, from = 0) {
  const C = D().courier; const now = Data.londonNow(); const out = [];
  for (let k = from; k <= 30 && out.length < limit; k++) {
    const sent = Data.addDays(today(), k);
    if (!C.dispatchDays.includes(Data.dayOfWeek(sent)) || Data.closedOn(S.loc, sent)) continue;
    if (k === 0 && now.minutes >= toMinutes(C.cutoff)) continue;
    const date = Data.addDays(sent, 1);
    if (!C.deliveryDays.includes(Data.dayOfWeek(date)) || C.blackout.includes(md(date))) continue;
    out.push({ kind: 'courier', date, sent, cutoffIn: k === 0 ? toMinutes(C.cutoff) - now.minutes : null });
  }
  return out;
}
const nextCourier = () => courierDays(1)[0] || null;

/** Which of the three applies to this basket: collection, the van (a Norwich postcode) or the courier. */
function currentKind() {
  const c = Basket.getContext();
  return c.mode === 'collection' ? 'collect' : c.zoneId === 'van' ? 'van' : 'courier';
}
const promiseOf = (kind) => ({ collect: nextCollect, van: nextVan, courier: nextCourier }[kind]());

/** The order-by ticket: { k: small line, big: the number, v: what you get }. */
function ticketParts(p) {
  if (!p) return { k: 'Ring the shop', big: S.config.business.telephone, v: 'to arrange a time' };
  if (p.kind === 'collect') return { k: 'Click & collect', big: `${cap(dayWord(p.date))}, ${clock(p.at)}`, v: `ready on the shelf at ${S.loc.address[1]}` };
  if (p.kind === 'van') return p.cutoffIn != null
    ? { k: 'Order within', big: until(p.cutoffIn), v: `for the Norwich van ${dayWord(p.date)}, ${range(p.window)}` }
    : { k: `Next van ${dayWord(p.date)}`, big: range(p.window), v: `in Norwich. Order by ${clock(p.cutoff)} that day` };
  return p.cutoffIn != null
    ? { k: 'Order within', big: until(p.cutoffIn), v: `for UK delivery ${dayDate(p.date)}` }
    : { k: `Order by ${clock(D().courier.cutoff)} ${dayWord(p.sent)}`, big: fmt(p.date, { weekday: 'short', day: 'numeric', month: 'short' }), v: 'UK chilled delivery, packed in wool' };
}
const TICKET_ICONS = {
  courier: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9.5 2.5h5"/></svg>',
  van: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M2.5 6.5h11v10h-11zM13.5 10h4l3 3.2v3.3h-7z"/><circle cx="6.5" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/></svg>',
  collect: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M5 8h14l-1 13H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>'
};
function paintTickets() {
  $$('[data-ticket]').forEach((el) => {
    const t = ticketParts(promiseOf(el.dataset.ticket || currentKind()));
    el.innerHTML = `<span class="ticket__ico" aria-hidden="true">${TICKET_ICONS[el.dataset.ticket || currentKind()]}</span><span class="ticket__k">${esc(t.k)}</span><strong class="ticket__big">${esc(t.big)}</strong><span class="ticket__v">${esc(t.v)}</span>`;
  });
  paintHeader();
}
/** One line per way of getting it, for method cards. */
function promiseLine(kind) {
  const p = promiseOf(kind);
  if (!p) return 'Ring us to arrange a time';
  if (kind === 'collect') return `Ready ${dayWord(p.date)} from ${clock(p.at)}`;
  if (kind === 'van') return `${cap(dayWord(p.date))}, ${range(p.window)}${p.cutoffIn != null ? ` · order in ${until(p.cutoffIn)}` : ''}`;
  return `${dayDate(p.date)}${p.cutoffIn != null ? ` · order in ${until(p.cutoffIn)}` : ''}`;
}

/* =========================================================================
   Products: sizes, unit prices, availability
   ========================================================================= */
const sizeGroup = (p) => p.modifierGroups.find((g) => g.id === 'size');
function defaultSel(p) {
  const sel = {};
  for (const g of p.modifierGroups) if (g.maxSelections === 1) sel[g.id] = { [(g.options.find((o) => o.default) || g.options[0]).id]: 1 };
  return sel;
}
const selWith = (p, sel, groupId, optId) => Object.fromEntries(p.modifierGroups.filter((g) => sel[g.id] || g.id === groupId).map((g) => [g.id, g.id === groupId ? { [optId]: 1 } : sel[g.id]]));
const chosen = (p, sel, gid) => { const g = p.modifierGroups.find((x) => x.id === gid); const id = Object.keys(sel[gid] || {})[0]; return g?.options.find((o) => o.id === id); };
/** £/kg, £/litre or each, as UK shelf labels show it. */
function unitText(p, sel) {
  const q = chosen(p, sel, 'size')?.qty ?? p.unit?.qty;
  const per = p.unit?.per;
  if (!q || !per) return '';
  const price = Basket.unitPrice(p, sel);
  if (per === 'kg') return `${money(price / q)}/kg`;
  if (per === 'l') return `${money(price / q)}/litre`;
  return q > 1 ? `${money(price / q)} each` : '';
}
function packText(p) {
  const u = p.unit;
  if (!u?.qty || /\d/.test(p.name)) return '';
  if (u.per === 'kg') return u.qty < 1 ? `${Math.round(u.qty * 1000)}g` : `${u.qty}kg`;
  if (u.per === 'l') return u.qty < 1 ? `${Math.round(u.qty * 100)}cl` : `${u.qty} litres`;
  return '';
}
const milesText = (p) => (p.miles === 0 ? 'Made here' : p.miles <= 30 ? `${p.miles} miles away` : p.origin);
/** Christmas pre-orders run from ordersOpen to orderBy; everything else is always on sale. */
function availability(p) {
  if (!p.christmas) return { ok: true };
  const X = S.content.christmas; const d = md();
  if (inWindow(d, X.ordersOpen, X.orderBy)) return { ok: true, note: `Pre-order. Collect or have it delivered ${fmt(`${today().slice(0, 4)}-${X.collectFrom}`, { day: 'numeric' })}–${fmt(`${today().slice(0, 4)}-${X.collectTo}`, { day: 'numeric', month: 'long' })}. Orders close ${fmt(`${today().slice(0, 4)}-${X.orderBy}`, { weekday: 'long', day: 'numeric', month: 'long' })}.` };
  return { ok: false, label: d > X.orderBy && d <= '12-31' ? 'Christmas orders closed' : 'Back in October' };
}
const lineFor = (p, sel) => Basket.getLines().find((l) => l.sig === JSON.stringify([p.id, sel, '']));

function photo(p, { large = false, eager = false } = {}) {
  const ph = p.photo;
  const set = ph.widths.map((w) => `${ph.src}-${w}.webp ${w}w`).join(', ');
  const sizes = large ? '(max-width: 899px) 100vw, 600px' : '(max-width: 599px) 50vw, (max-width: 1099px) 33vw, 280px';
  return `<img class="photo" src="${esc(ph.src)}-800.webp" srcset="${esc(set)}" sizes="${sizes}" width="${ph.width}" height="${ph.height}" alt="${large ? esc(ph.alt) : ''}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
}
const labelsHtml = (p) => (p.labels || []).filter((l) => l !== '18+').map((l) => `<span class="plabel${/christmas/i.test(l) ? ' plabel--xmas' : ''}">${esc(l)}</span>`).join('') + (p.age18 ? '<span class="plabel plabel--age" title="Over-18s only">18+</span>' : '');

/** Retail product card: photo, maker and food miles, a size choice, a price ticket with its unit price, and Add. */
function card(p, { compact = false } = {}) {
  const sz = sizeGroup(p);
  const sel = defaultSel(p);
  return `<article class="prod${compact ? ' prod--compact' : ''}" data-prod="${esc(p.id)}" data-sel='${esc(JSON.stringify(sel))}'>
    <a class="prod__media" href="product.html?id=${esc(p.id)}" tabindex="-1" aria-hidden="true">${photo(p)}<span class="prod__labels">${labelsHtml(p)}</span></a>
    <div class="prod__body">
      <p class="prod__maker">${esc(p.maker)} · ${esc(milesText(p))}</p>
      <h3 class="prod__name"><a href="product.html?id=${esc(p.id)}">${esc(p.name)}</a></h3>
      ${sz && !compact ? `<label class="sr-only" for="sz-${esc(p.id)}">Size of ${esc(p.name)}</label><select class="prod__size" id="sz-${esc(p.id)}" data-size>${sz.options.map((o) => `<option value="${esc(o.id)}"${o.default ? ' selected' : ''}>${esc(o.name)}</option>`).join('')}</select>` : `<p class="prod__pack">${esc(sz ? chosen(p, sel, 'size').name : packText(p))}</p>`}
      <div class="prod__buy">
        <p class="tag"><span class="tag__price" data-price>${money(Basket.unitPrice(p, sel))}</span><span class="tag__unit" data-unit>${esc(unitText(p, sel))}</span></p>
        <div class="prod__act" data-act></div>
      </div>
    </div>
  </article>`;
}
const selOf = (el) => JSON.parse(el.dataset.sel);
function actHtml(p, sel, { big = false } = {}) {
  const a = availability(p);
  if (!a.ok) return `<span class="soon">${esc(a.label)}</span>`;
  if (p.modifierGroups.some((g) => g.id !== 'size') && !big) return `<a class="addbtn addbtn--ghost" href="product.html?id=${esc(p.id)}">Choose<span class="sr-only"> options for ${esc(p.name)}</span></a>`;
  const line = lineFor(p, sel);
  return line
    ? `<div class="stepper stepper--sm qty" data-line="${esc(line.id)}"><button type="button" data-dec aria-label="One less ${esc(p.name)}">−</button><output aria-live="polite">${line.qty}</output><button type="button" data-inc aria-label="One more ${esc(p.name)}">+</button></div>`
    : `<button class="addbtn" type="button" data-add>Add<span class="sr-only"> ${esc(p.name)} to basket</span></button>`;
}
function paintCard(el) {
  const p = S.byId[el.dataset.prod]; const sel = selOf(el);
  $('[data-price]', el).textContent = money(Basket.unitPrice(p, sel));
  $('[data-unit]', el).textContent = unitText(p, sel);
  const act = $('[data-act]', el);
  const html = actHtml(p, sel);
  if (act.innerHTML !== html) {
    const hadFocus = act.contains(document.activeElement) ? document.activeElement.matches('[data-inc]') ? '[data-inc]' : document.activeElement.matches('[data-dec]') ? '[data-dec]' : null : null;
    act.innerHTML = html;
    if (hadFocus) ($(hadFocus, act) || $('[data-add]', act))?.focus();
  }
}
const paintActs = () => $$('[data-prod]').forEach(paintCard);
const grid = (products, o) => products.map((p) => card(p, o)).join('');

function add(p, sel, qty = 1) {
  Basket.addLine(p, sel, qty);
  toast(`${p.name} added${p.age18 ? '. 18+: we check ID on delivery' : ''}`);
}
function initCards() {
  document.addEventListener('change', (e) => {
    const s = e.target.closest('[data-size]'); if (!s) return;
    const el = s.closest('[data-prod]'); const p = S.byId[el.dataset.prod];
    el.dataset.sel = JSON.stringify(selWith(p, selOf(el), 'size', s.value));
    paintCard(el);
  });
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-prod]');
    if (!el) return;
    const p = S.byId[el.dataset.prod];
    if (e.target.closest('[data-add]')) add(p, selOf(el));
    const b = e.target.closest('[data-inc],[data-dec]');
    if (b) {
      const line = Basket.getLines().find((l) => l.id === b.closest('[data-line]').dataset.line);
      if (line) Basket.updateLine(line.id, { qty: Math.min(99, line.qty + (b.matches('[data-inc]') ? 1 : -1)) });
    }
  });
}

/* =========================================================================
   Header: basket total, delivery chip, search, delivery picker
   ========================================================================= */
function paintHeader() {
  const t = Basket.totals(Basket.getLines(), Basket.getContext(), S.config.ordering);
  $$('[data-basket-total]').forEach((el) => { el.textContent = money(t.subtotal); });
  const chip = $('[data-promise="header"]');
  if (!chip) return;
  const kind = currentKind(); const p = promiseOf(kind); const c = Basket.getContext();
  const k = kind === 'collect' ? 'Click & collect' : kind === 'van' ? `Van to ${c.postcode?.split(' ')[0] || 'Norwich'}` : c.postcode ? `UK delivery to ${c.postcode.split(' ')[0]}` : 'UK delivery';
  const v = !p ? 'Ring us' : kind === 'collect' ? `${cap(dayWord(p.date))} ${clock(p.at)}` : kind === 'van' ? `${cap(dayWord(p.date))} ${range(p.window)}` : dayDate(p.date);
  chip.innerHTML = `<span class="hdr__promise-k">${esc(k)}</span><span class="hdr__promise-v">${esc(v)}</span>`;
  chip.setAttribute('aria-label', `${k}: ${v}. Change how you get your order`);
}
function initHeader() {
  const chip = $('[data-promise="header"]');
  chip?.addEventListener('click', (e) => { e.preventDefault(); openPicker(); });
  // Search from anywhere lands on the shop; on the shop page it filters in place.
  $$('[data-search-form]').forEach((f) => f.addEventListener('submit', (e) => {
    if (page !== 'shop') return;
    e.preventDefault();
    const q = f.q.value.trim();
    const box = $('#search'); if (box) box.value = q;
    window.dispatchEvent(new CustomEvent('shop:search', { detail: q }));
  }));
  paintHeader();
}

/** Result of a postcode check, worded for people. */
function zoneText(res) {
  if (!res.ok) return res.reason === 'invalid' ? 'Enter a full UK postcode, for example NR2 1AT.' : `${res.postcode} is outside our overnight area. ${D().excluded}`;
  const z = res.zone; const p = promiseOf(z.id);
  const free = S.config.ordering.freeDeliveryOver;
  return z.id === 'van'
    ? `Our Norwich van comes to ${res.district}: ${p ? `${dayWord(p.date)}, ${range(p.window)}` : 'ring us for a time'}. ${money(z.fee)}, free over ${moneyShort(free)}. Minimum order ${moneyShort(z.minOrder)}.`
    : `UK chilled courier to ${res.district}: ${p ? dayDate(p.date) : 'next working day'}. ${money(z.fee)}, free over ${moneyShort(free)}. Minimum order ${moneyShort(z.minOrder)}.`;
}
let picker;
function openPicker() {
  if (!picker) {
    document.body.insertAdjacentHTML('beforeend', `<dialog class="picker" aria-labelledby="pick-h">
      <form class="picker__in" data-picker novalidate>
        <button class="drawer__close" type="button" data-picker-close aria-label="Close">×</button>
        <h2 class="picker__title" id="pick-h">How would you like it?</h2>
        <div class="popts" role="radiogroup" aria-label="Collection or delivery">
          <label class="popt"><input type="radio" name="pmode" value="collection"><span><b>Collect from the market</b><small data-pick-collect></small></span></label>
          <label class="popt"><input type="radio" name="pmode" value="delivery"><span><b>Deliver it</b><small>Our van in Norwich, a chilled courier everywhere else</small></span></label>
        </div>
        <div class="field" data-pick-pc>
          <label for="pick-pc">Delivery postcode</label>
          <div class="coderow"><input class="input" id="pick-pc" name="pc" autocomplete="postal-code" placeholder="e.g. ${esc(S.config.ordering.postcodeExample)}"><button class="btn" type="button" data-pick-check>Check</button></div>
          <p class="pcres" data-pick-res role="status"></p>
        </div>
        <button class="btn btn--primary btn--block" type="submit">Save and show my times</button>
      </form>
    </dialog>`);
    picker = $('.picker');
    const f = $('[data-picker]', picker);
    let res = null;
    const paint = () => { $('[data-pick-pc]', f).hidden = f.pmode.value !== 'delivery'; };
    const check = async () => {
      res = await Data.checkDeliveryPostcode(f.pc.value);
      const out = $('[data-pick-res]', f);
      out.textContent = zoneText(res); out.classList.toggle('is-bad', !res.ok);
      if (res.ok) f.pc.value = res.postcode;
      return res;
    };
    f.addEventListener('change', (e) => { if (e.target.name === 'pmode') paint(); });
    $('[data-pick-check]', f).addEventListener('click', check);
    f.pc.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); check(); } });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (f.pmode.value === 'collection') Basket.setContext({ mode: 'collection', locationId: S.loc.id });
      else {
        if (f.pc.value.trim() && (!res || res.postcode !== f.pc.value.trim().toUpperCase())) await check();
        if (f.pc.value.trim() && !res?.ok) { f.pc.focus(); return; }
        Basket.setContext({ mode: 'delivery', ...(res?.ok ? Basket.deliveryContext(res) : { zoneId: null, postcode: null, deliveryFee: null, minOrder: null, eta: null }) });
      }
      picker.close();
      toast('Delivery times updated');
    });
    $('[data-picker-close]', f).addEventListener('click', () => picker.close());
    picker.addEventListener('click', (e) => { if (e.target === picker) picker.close(); });
    picker.paint = paint;
  }
  const f = $('[data-picker]', picker); const c = Basket.getContext();
  f.pmode.value = c.mode || 'delivery';
  f.pc.value = c.postcode || '';
  $('[data-pick-res]', f).textContent = '';
  const p = nextCollect();
  $('[data-pick-collect]', f).textContent = p ? `Free. Ready ${dayWord(p.date)} from ${clock(p.at)}` : 'Free';
  picker.paint();
  picker.showModal();
}

/** Postcode checkers on the page ([data-pc-form]): say which service covers it and save it for the basket. */
function initPostcodeForms() {
  $$('[data-pc-form]').forEach((f) => f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const out = $('[data-pc-out]', f);
    const res = await Data.checkDeliveryPostcode(f.postcode.value);
    out.innerHTML = `<span>${esc(zoneText(res))}</span>${res.ok ? ' <span class="pcres__saved">Saved for your basket.</span>' : ''}`;
    out.classList.toggle('is-bad', !res.ok);
    if (res.ok) { f.postcode.value = res.postcode; Basket.setContext({ mode: 'delivery', ...Basket.deliveryContext(res) }); }
  }));
}

/* =========================================================================
   Basket drawer
   ========================================================================= */
let drawer;
function initDrawer() {
  drawer = $('[data-drawer]');
  if (!drawer) return;
  document.addEventListener('click', (e) => {
    const open = e.target.closest('[data-basket-open], a[href="#basket"]');
    if (open) { e.preventDefault(); paintDrawer(); drawer.showModal(); }
  });
  drawer.addEventListener('click', (e) => {
    if (e.target === drawer || e.target.closest('[data-drawer-close]')) { drawer.close(); return; }
    const b = e.target.closest('[data-line-inc],[data-line-dec],[data-line-del]');
    if (!b) return;
    const id = b.closest('[data-dline]').dataset.dline;
    const line = Basket.getLines().find((l) => l.id === id);
    if (!line) return;
    if (b.matches('[data-line-del]')) Basket.removeLine(id);
    else Basket.updateLine(id, { qty: Math.min(99, line.qty + (b.matches('[data-line-inc]') ? 1 : -1)) });
    requestAnimationFrame(() => $(`[data-dline="${id}"] ${b.matches('[data-line-inc]') ? '[data-line-inc]' : '[data-line-dec]'}`, drawer)?.focus());
  });
  paintDrawer();
}
function paintDrawer() {
  if (!drawer) return;
  const body = $('[data-drawer-body]', drawer);
  const lines = Basket.getLines(); const c = Basket.getContext();
  const t = Basket.totals(lines, c, S.config.ordering);
  if (!lines.length) {
    body.innerHTML = `<div class="dempty"><p class="dempty__t">Your basket is empty</p><p class="muted">${esc(S.config.ordering.emptyBasketText)}</p>
      <ul class="dempty__aisles" role="list">${S.menu.categories.map((a) => `<li><a href="${a.id === 'hampers' ? 'hampers.html' : `shop.html?aisle=${a.id}`}">${esc(a.short)}</a></li>`).join('')}</ul></div>`;
    return;
  }
  const free = S.config.ordering.freeDeliveryOver;
  const deliv = c.mode === 'delivery';
  const pct = Math.min(100, Math.round((t.subtotal / free) * 100));
  body.innerHTML = `
    <div class="ticket ticket--wide" data-ticket></div>
    ${deliv ? `<div class="freebar"><p>${t.subtotal >= free ? '<strong>Free delivery</strong> on this order' : `<strong>${money(free - t.subtotal)}</strong> away from free delivery`}</p><div class="freebar__track" role="progressbar" aria-label="Progress to free delivery" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width:${pct}%"></span></div></div>` : ''}
    <ul class="dlines" role="list">${lines.map((l) => {
      const p = S.byId[l.productId];
      return `<li class="dline" data-dline="${esc(l.id)}">
        <a class="dline__img" href="product.html?id=${esc(l.productId)}" tabindex="-1" aria-hidden="true">${p ? photo(p) : ''}</a>
        <div class="dline__main"><a class="dline__name" href="product.html?id=${esc(l.productId)}">${esc(l.name)}</a>${l.modifiers.length ? `<small>${l.modifiers.map((m) => esc(m.name)).join(' · ')}</small>` : ''}
          <div class="dline__row"><div class="stepper stepper--sm"><button type="button" data-line-dec aria-label="One less ${esc(l.name)}">−</button><output>${l.qty}</output><button type="button" data-line-inc aria-label="One more ${esc(l.name)}">+</button></div>
          <button class="link-btn dline__del" type="button" data-line-del>Remove<span class="sr-only"> ${esc(l.name)}</span></button></div></div>
        <span class="dline__price">${money(l.unitPrice * l.qty)}</span></li>`;
    }).join('')}</ul>
    <div class="drawer__foot">
      <dl class="basket__totals"><div><dt>Subtotal</dt><dd>${money(t.subtotal)}</dd></div>
        <div><dt>${deliv ? (c.zoneId === 'van' ? 'Norwich van' : 'UK chilled courier') : 'Click & collect'}</dt><dd>${deliv ? (t.delivery ? money(t.delivery) : 'Free') : 'Free'}</dd></div>
        <div class="basket__total"><dt>Total</dt><dd>${money(t.total)}</dd></div></dl>
      ${t.belowMinimum ? `<p class="basket__note basket__note--warn">Delivery orders start at ${money(t.minimum)}. Add ${money(t.minimum - t.subtotal)} more, or collect from the market.</p>` : ''}
      <a class="btn btn--primary btn--block" href="checkout.html">Checkout · ${money(t.total)}</a>
      <button class="link-btn drawer__keep" type="button" data-drawer-close>Keep shopping</button>
    </div>`;
  paintTickets();
}

function initFooter() {
  const dl = $('[data-footer-hours]');
  if (dl) dl.innerHTML = S.loc.hours.map((h) => `<div><dt>${esc(h.days)}</dt><dd>${h.closed ? 'Closed' : `${clock(h.open)}–${clock(h.close)}`}</dd></div>`).join('');
  initForm($('[data-newsletter]'), { onSubmit: () => Data.submitEnquiry('newsletter') });
}

/* =========================================================================
   Shared page pieces
   ========================================================================= */
function methodsHtml() {
  const icons = {
    bag: '<path d="M5 8h14l-1 13H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
    van: '<path d="M2.5 6.5h11v10h-11zM13.5 10h4l3 3.2v3.3h-7z"/><circle cx="6.5" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
    pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'
  };
  const kinds = { collect: 'collect', van: 'van', courier: 'courier' };
  return D().methods.map((m) => `<article class="method" id="${esc(m.id)}">
      <svg class="method__icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round">${icons[m.icon]}</svg>
      <h3 class="method__name">${esc(m.name)}</h3>
      <p class="method__price">${esc(m.price)}</p>
      <p class="method__next"><span class="sr-only">Next: </span>${esc(promiseLine(kinds[m.id]))}</p>
      <p class="method__body">${esc(m.body)}</p>
    </article>`).join('');
}
function reviewsHtml(n = 4) {
  return S.content.reviews.slice(0, n).map((r) => `<figure class="review">
      <span class="stars" role="img" aria-label="${r.rating} out of 5">${star.repeat(r.rating)}</span>
      <blockquote><p>${esc(r.text)}</p></blockquote>
      <figcaption>${esc(r.name)} · ${esc(r.where)}</figcaption></figure>`).join('');
}
function makersHtml(list = S.content.makers) {
  return list.map((m) => `<article class="maker" id="${esc(m.id)}">
      <div class="maker__img">${img(S.mediaById[m.photo], { sizes: '(max-width: 719px) 100vw, 40vw' })}</div>
      <div class="maker__body">
        <p class="maker__miles">${m.miles ? `${m.miles} miles from the market` : 'Under the market hall'}</p>
        <h3 class="maker__name">${esc(m.name)}</h3>
        <p class="maker__who">${esc(m.who)}, ${esc(m.craft.toLowerCase())}</p>
        <p>${esc(m.story)}</p>
        <p class="maker__buy">${m.products.map((id) => S.byId[id]).filter(Boolean).map((p) => `<a href="product.html?id=${esc(p.id)}">${esc(p.name)}</a>`).join('')}</p>
      </div></article>`).join('');
}
const occasion = () => S.content.planner.find((o) => inWindow(md(), o.from, o.to));

/* =========================================================================
   Feast planner: guests → a sized shopping list → the basket
   ========================================================================= */
function initPlanner(root) {
  if (!root) return;
  const occ = occasion();
  let guests = occ.guests.default;
  const toggles = Object.fromEntries(occ.toggles.map((t) => [t.id, t.default]));
  const off = new Set();
  $('[data-plan-name]', root).textContent = occ.name;
  $('[data-plan-intro]', root).textContent = occ.intro;
  const tog = $('[data-plan-toggles]', root);
  tog.innerHTML = occ.toggles.map((t) => `<label class="check"><input type="checkbox" data-plan-toggle="${esc(t.id)}"${t.default ? ' checked' : ''}><span>${esc(t.label)}</span></label>`).join('');

  const rows = () => occ.items.map((it) => {
    const p = S.byId[it.id]; if (!p) return null;
    let sel = defaultSel(p); let qty = 1;
    if (it.size) {
      const sizes = it.size; let i = sizes.findIndex(([max]) => guests <= max); if (i < 0) i = sizes.length - 1;
      if (it.bumpWith && toggles[it.bumpWith]) i = Math.min(sizes.length - 1, i + 1);
      sel = selWith(p, sel, 'size', sizes[i][1]);
    } else if (it.perHead) qty = Math.ceil((guests * it.perHead) / it.pack);
    else if (it.per) qty = Math.ceil(guests / it.per);
    else if (it.fixed) qty = it.fixed;
    return { it, p, sel, qty, price: Basket.unitPrice(p, sel) * qty, ok: availability(p).ok, on: !off.has(it.id) };
  }).filter(Boolean);

  const paint = () => {
    const list = rows();
    $('[data-plan-guests]', root).textContent = guests;
    $('[data-plan-minus]', root).disabled = guests <= occ.guests.min;
    $('[data-plan-plus]', root).disabled = guests >= occ.guests.max;
    $('[data-plan-list]', root).innerHTML = list.map((r) => `<li class="prow${r.on && r.ok ? '' : ' is-off'}">
        <label class="prow__pick"><input type="checkbox" data-plan-item="${esc(r.it.id)}"${r.on && r.ok ? ' checked' : ''}${r.ok ? '' : ' disabled'}><span class="sr-only">Include ${esc(r.p.name)}</span></label>
        <span class="prow__img" aria-hidden="true">${photo(r.p)}</span>
        <span class="prow__what"><strong>${r.qty > 1 ? `${r.qty} × ` : ''}${esc(r.p.name)}</strong><small>${esc(sizeGroup(r.p) ? chosen(r.p, r.sel, 'size').name : r.it.why)}${sizeGroup(r.p) ? ` · ${esc(r.it.why)}` : ''}</small>${r.ok ? '' : `<small class="prow__na">${esc(availability(r.p).label)}</small>`}</span>
        <span class="prow__price">${money(r.price)}</span></li>`).join('');
    const on = list.filter((r) => r.on && r.ok);
    const total = on.reduce((s, r) => s + r.price, 0);
    $('[data-plan-total]', root).textContent = money(total);
    $('[data-plan-head]', root).textContent = `${moneyShort(Math.round((total / guests) * 100) / 100)} a head`;
    const btn = $('[data-plan-add]', root);
    btn.disabled = !on.length;
    btn.textContent = `Add ${plural(on.reduce((n, r) => n + r.qty, 0), 'item')} to basket`;
  };
  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-plan-minus]')) { guests = Math.max(occ.guests.min, guests - 1); paint(); }
    if (e.target.closest('[data-plan-plus]')) { guests = Math.min(occ.guests.max, guests + 1); paint(); }
    if (e.target.closest('[data-plan-add]')) {
      const on = rows().filter((r) => r.on && r.ok);
      on.forEach((r) => Basket.addLine(r.p, r.sel, r.qty));
      toast(`${occ.name} for ${guests} is in your basket`);
      paintDrawer(); drawer?.showModal();
    }
  });
  root.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.planToggle) { toggles[t.dataset.planToggle] = t.checked; paint(); }
    if (t.dataset.planItem) { if (t.checked) off.delete(t.dataset.planItem); else off.add(t.dataset.planItem); paint(); }
  });
  paint();
}

/* =========================================================================
   Pages
   ========================================================================= */
const PAGES = {
  index({ menu, content }) {
    $$('[data-aisle-count]').forEach((el) => { el.textContent = plural(menu.products.filter((p) => p.categoryId === el.dataset.aisleCount).length, 'product'); });
    $('[data-featured]').innerHTML = grid(menu.products.filter((p) => p.featured).slice(0, 8));
    $('[data-methods]').innerHTML = methodsHtml();
    $('[data-reviews]').innerHTML = reviewsHtml(3);
    $('[data-makers]').innerHTML = makersHtml(content.makers.slice(0, 3));
    const occ = occasion();
    const xmas = occ.id === 'christmas';
    $('[data-season]').hidden = false;
    $('[data-season-title]').textContent = xmas ? 'Christmas, sorted by the twentieth' : 'Sunday lunch for everyone';
    $('[data-season-lede]').textContent = xmas
      ? 'Turkeys from Breck Farm, cheese from the counter and mince pies from the bakery. Tell us how many are coming and the planner fills your basket.'
      : 'Beef from Fenn Farm, potatoes for roasting and a Bramley crumble. Tell us how many are coming and the planner fills your basket.';
    $('[data-season-dates]').innerHTML = xmas ? content.christmas.dates.slice(0, 4).map((d) => `<li><span>${esc(d.label)}</span><strong>${esc(d.date)}</strong></li>`).join('') : '';
    initPostcodeForms();
    paintActs();
  },

  shop({ menu }) {
    const params = new URLSearchParams(location.search);
    const st = { aisle: params.get('aisle') || 'all', q: params.get('q') || '', sort: params.get('sort') || 'featured', f: new Set((params.get('f') || '').split(',').filter(Boolean)) };
    if (!menu.categories.some((c) => c.id === st.aisle)) st.aisle = 'all';
    const box = $('#search'); box.value = st.q; $('#hdr-q') && ($('#hdr-q').value = st.q);
    const sortSel = $('[data-sort]'); sortSel.value = st.sort;
    $$('[data-filter]').forEach((c) => { c.checked = st.f.has(c.value); });
    const FILTERS = {
      vegetarian: (p) => p.dietary.includes('vegetarian'),
      vegan: (p) => p.dietary.includes('vegan'),
      local: (p) => p.miles <= 30,
      posts: (p) => p.storage === 'ambient',
      christmas: (p) => p.christmas || (p.labels || []).includes('Christmas')
    };
    const SORTS = {
      featured: (a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0),
      'price-asc': (a, b) => a.price - b.price,
      'price-desc': (a, b) => b.price - a.price,
      miles: (a, b) => a.miles - b.miles,
      az: (a, b) => a.name.localeCompare(b.name)
    };
    const catName = Object.fromEntries(menu.categories.map((c) => [c.id, c.name]));
    const words = (q) => q.toLowerCase().split(/\s+/).filter(Boolean);
    const matches = (p, q) => { const hay = `${p.name} ${p.description} ${p.maker} ${p.origin} ${catName[p.categoryId]} ${(p.labels || []).join(' ')}`.toLowerCase(); return words(q).every((w) => hay.includes(w) || hay.includes(w.replace(/s$/, ''))); };
    const base = () => menu.products.filter((p) => (!st.q || matches(p, st.q)) && [...st.f].every((k) => FILTERS[k]?.(p)));

    const paint = () => {
      const pool = base();
      const list = pool.filter((p) => st.aisle === 'all' || p.categoryId === st.aisle).sort((a, b) => SORTS[st.sort](a, b) || menu.categories.findIndex((c) => c.id === a.categoryId) - menu.categories.findIndex((c) => c.id === b.categoryId));
      const cat = menu.categories.find((c) => c.id === st.aisle);
      $('[data-shop-title]').textContent = st.q ? `Results for “${st.q}”` : cat ? cat.name : 'The whole market';
      $('[data-shop-lede]').textContent = cat && !st.q ? cat.blurb : st.q ? 'Searching names, makers, places and aisles.' : 'Sixty Norfolk makers, eight counters, one basket.';
      $('[data-aisles]').innerHTML = [{ id: 'all', short: 'Everything' }, ...menu.categories].map((c) => {
        const n = c.id === 'all' ? pool.length : pool.filter((p) => p.categoryId === c.id).length;
        return `<li><a href="shop.html?aisle=${c.id}" data-aisle="${c.id}"${st.aisle === c.id ? ' aria-current="true"' : ''}><span>${esc(c.short)}</span><small>${n}</small></a></li>`;
      }).join('');
      $('[data-count]').textContent = `${plural(list.length, 'product')}${st.f.size ? ` · ${plural(st.f.size, 'filter')} on` : ''}`;
      const g = $('[data-grid]');
      if (st.aisle === 'all' && !st.q && st.sort === 'featured') {
        g.innerHTML = menu.categories.map((c) => { const ps = list.filter((p) => p.categoryId === c.id); return ps.length ? `<section class="aisle" aria-labelledby="a-${c.id}"><div class="aisle__head"><h2 class="aisle__title" id="a-${c.id}">${esc(c.name)}</h2><a class="link" href="shop.html?aisle=${c.id}" data-aisle="${c.id}">All ${esc(c.short.toLowerCase())}<span aria-hidden="true"> →</span></a></div><div class="prods">${grid(ps)}</div></section>` : ''; }).join('');
      } else g.innerHTML = `<div class="prods">${grid(list)}</div>`;
      $('[data-empty]').hidden = list.length > 0;
      const qs = new URLSearchParams();
      if (st.aisle !== 'all') qs.set('aisle', st.aisle);
      if (st.q) qs.set('q', st.q);
      if (st.sort !== 'featured') qs.set('sort', st.sort);
      if (st.f.size) qs.set('f', [...st.f].join(','));
      history.replaceState(null, '', `shop.html${qs.toString() ? `?${qs}` : ''}`);
      $$('[data-nav] a').forEach((a) => { const on = a.getAttribute('href') === `shop.html?aisle=${st.aisle}`; if (on) a.setAttribute('aria-current', 'page'); else if (a.getAttribute('href').startsWith('shop.html')) a.removeAttribute('aria-current'); });
      paintActs();
    };
    document.addEventListener('click', (e) => {
      const a = e.target.closest('[data-aisle], [data-nav] a[href^="shop.html?aisle="]');
      if (!a) return;
      e.preventDefault();
      st.aisle = a.dataset.aisle || new URL(a.href).searchParams.get('aisle');
      paint();
      $('[data-shop-title]').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
    let t;
    box.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { st.q = box.value.trim(); paint(); }, 180); });
    box.closest('form').addEventListener('submit', (e) => { e.preventDefault(); st.q = box.value.trim(); paint(); });
    window.addEventListener('shop:search', (e) => { st.q = e.detail; st.aisle = 'all'; paint(); });
    sortSel.addEventListener('change', () => { st.sort = sortSel.value; paint(); });
    $('[data-filters]').addEventListener('change', (e) => { const c = e.target; if (!c.matches('[data-filter]')) return; if (c.checked) st.f.add(c.value); else st.f.delete(c.value); paint(); });
    $('[data-clear]').addEventListener('click', () => { st.q = ''; st.f.clear(); st.aisle = 'all'; box.value = ''; $$('[data-filter]').forEach((c) => { c.checked = false; }); paint(); box.focus(); });
    if (location.hash === '#search') box.focus();
    if (matchMedia('(min-width: 900px)').matches) $('.filters').open = true;
    paint();
  },

  product({ menu, content }) {
    const p = menu.byId[new URLSearchParams(location.search).get('id')];
    const root = $('[data-pdp]');
    if (!p) { root.hidden = true; $('[data-pdp-missing]').hidden = false; return; }
    const cat = menu.categories.find((c) => c.id === p.categoryId);
    document.title = document.title.replace(/^[^|]+/, `${p.name} `);
    $('meta[name="description"]').content = p.description;
    $('[data-crumb-aisle]').innerHTML = `<a href="${cat.id === 'hampers' ? 'hampers.html' : `shop.html?aisle=${cat.id}`}">${esc(cat.name)}</a>`;
    $('[data-crumb-name]').textContent = p.name;
    $('[data-pdp-media]').innerHTML = photo(p, { large: true, eager: true }) + `<span class="prod__labels">${labelsHtml(p)}</span>`;
    const maker = content.makers.find((m) => m.products.includes(p.id));
    $('[data-pdp-maker]').innerHTML = maker ? `<a href="makers.html#${esc(maker.id)}">${esc(p.maker)}</a> · ${esc(milesText(p))}` : `${esc(p.maker)} · ${esc(milesText(p))}`;
    $('[data-pdp-title]').textContent = p.name;
    $('[data-pdp-desc]').textContent = p.description;
    let sel = defaultSel(p); let qty = 1;
    const av = availability(p);
    $('[data-pdp-groups]').innerHTML = p.modifierGroups.map((g) => `<fieldset class="choice"><legend>${esc(g.name)}</legend><div class="choice__opts">${g.options.map((o) => `<label class="copt"><input type="radio" name="g-${esc(g.id)}" value="${esc(o.id)}" data-group="${esc(g.id)}"${sel[g.id]?.[o.id] ? ' checked' : ''}><span>${esc(o.name)}${o.price && g.id !== 'size' ? ` <small>${o.price > 0 ? '+' : '−'}${money(Math.abs(o.price))}</small>` : ''}</span></label>`).join('')}</div></fieldset>`).join('');
    const notes = [av.note, p.age18 && 'Over-18s only. Whoever takes the delivery or collects may be asked for ID.'].filter(Boolean);
    $('[data-pdp-notes]').innerHTML = notes.map((n) => `<p class="pnote">${esc(n)}</p>`).join('');
    const A = menu.allergenKeys;
    $('[data-pdp-facts]').innerHTML = [
      ['Made by', `${esc(p.maker)}${p.miles ? `, ${esc(p.origin)}` : ''}`],
      ['Food miles', p.miles === 0 ? 'None. Made at the market' : p.miles <= 30 ? `${p.miles} miles` : `${esc(p.origin)}, ${p.miles.toLocaleString('en-GB')} miles`],
      ['Storage', p.storage === 'chilled' ? 'Chilled. Packed with wool and ice packs' : 'Cupboard. Posts anywhere'],
      ['Keeps', esc(p.keeps)],
      ['Allergens', p.allergens.length ? `<strong>${p.allergens.map((a) => esc(A[a])).join(', ')}</strong>` : 'None of the 14 major allergens'],
      ['Suitable for', p.dietary.length ? p.dietary.map((d) => esc(menu.dietaryKeys[d])).join(', ') : 'Not vegetarian']
    ].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    const pairs = (p.pairs || []).map((id) => menu.byId[id]).filter(Boolean);
    $('[data-pairs-wrap]').hidden = !pairs.length;
    $('[data-pairs]').innerHTML = grid(pairs, { compact: true });
    $('[data-more-title]').textContent = `More from the ${cat.short.toLowerCase()}`;
    $('[data-more]').innerHTML = grid(menu.products.filter((x) => x.categoryId === p.categoryId && x.id !== p.id && !pairs.includes(x)).slice(0, 4));

    const paint = () => {
      const unit = Basket.unitPrice(p, sel);
      $('[data-pdp-price]').textContent = money(unit);
      $('[data-pdp-unit]').textContent = unitText(p, sel);
      $('[data-pdp-qty]').textContent = qty;
      $('[data-pdp-minus]').disabled = qty <= 1;
      const btn = $('[data-pdp-add]');
      btn.disabled = !av.ok;
      btn.innerHTML = av.ok ? `Add to basket <span aria-hidden="true">·</span> ${money(unit * qty)}` : esc(av.label);
      const line = lineFor(p, sel);
      $('[data-pdp-inbasket]').textContent = line ? `${line.qty} already in your basket` : '';
    };
    $('[data-pdp-groups]').addEventListener('change', (e) => { const r = e.target; if (r.dataset.group) { sel = selWith(p, sel, r.dataset.group, r.value); paint(); } });
    $('[data-pdp-minus]').addEventListener('click', () => { qty = Math.max(1, qty - 1); paint(); });
    $('[data-pdp-plus]').addEventListener('click', () => { qty = Math.min(20, qty + 1); paint(); });
    $('[data-pdp-add]').addEventListener('click', () => { add(p, sel, qty); qty = 1; paint(); });
    Basket.onChange(paint);
    $('[data-ticket]', root).hidden = Boolean(p.christmas); // Christmas pre-orders have their own dates (the note above)
    root.hidden = false;
    paint(); paintActs(); paintTickets();
  },

  christmas({ menu, content }) {
    const X = content.christmas;
    $('[data-xmas-dates]').innerHTML = X.dates.map((d) => `<li><span class="xdate__d">${esc(d.date)}</span><span class="xdate__l"><strong>${esc(d.label)}</strong>${esc(d.note)}</span></li>`).join('');
    initPlanner($('[data-planner]'));
    const occ = occasion();
    $('[data-off-season]').hidden = occ.id === 'christmas';
    $('[data-xmas-grid]').innerHTML = grid(menu.products.filter((p) => p.christmas || (p.labels || []).includes('Christmas')));
    paintActs();
  },

  hampers({ menu, content }) {
    $('[data-hampers]').innerHTML = grid(menu.products.filter((p) => p.categoryId === 'hampers'));
    $('[data-tiers]').innerHTML = content.gifting.tiers.map((t) => `<li><strong>${t.off}% off</strong><span>${esc(t.range)}</span></li>`).join('');
    $('[data-extras]').innerHTML = content.gifting.extras.map((x) => `<li>${esc(x)}</li>`).join('');
    $('[data-hamper-fill]').innerHTML = grid(menu.products.filter((p) => p.storage === 'ambient' && p.categoryId === 'larder').slice(0, 4));
    paintActs();
  },

  enquiry({ menu, content }) {
    const G = content.gifting;
    const form = $('[data-quote]');
    const hampers = menu.products.filter((p) => p.categoryId === 'hampers');
    $('[data-q-hampers]').innerHTML = hampers.map((p, i) => `<label class="hopt"><input type="radio" name="hamper" value="${esc(p.id)}"${i === 0 ? ' checked' : ''}><span class="hopt__img" aria-hidden="true">${photo(p)}</span><span class="hopt__t"><strong>${esc(p.name)}</strong><small>${money(p.price)} each${p.age18 ? ' · includes wine' : ''}</small></span></label>`).join('')
      + '<label class="hopt hopt--mix"><input type="radio" name="hamper" value="mix"><span class="hopt__t"><strong>Make me one</strong><small>Tell us a budget and we\'ll put one together</small></span></label>';
    const lead = Data.addDays(today(), G.leadDays);
    form.date.min = lead;
    $('[data-q-lead]').textContent = `We need ${G.leadDays} days to pack: ${fmt(lead, { weekday: 'long', day: 'numeric', month: 'long' })} at the earliest.`;
    RULES.lead = (v) => v === '' || v >= lead || `Choose ${fmt(lead, { day: 'numeric', month: 'long' })} or later. We need ${G.leadDays} days to pack.`;
    const tierFor = (n) => { const s = [[10, 24, 5], [25, 99, 10], [100, Infinity, 15]].find(([a, b]) => n >= a && n <= b); return s ? s[2] : 0; };
    const nextTier = (n) => [[10, 5], [25, 10], [100, 15]].find(([a]) => n < a);
    const paint = () => {
      const n = Math.max(0, Number(form.qty.value) || 0);
      const id = form.hamper.value;
      const p = menu.byId[id];
      const each = p ? p.price : Number(form.budget.value) || 40;
      const off = tierFor(n);
      const goods = each * n;
      const disc = Math.round(goods * off) / 100;
      const homes = form.where.value === 'homes';
      const post = homes ? n * 6.5 : n ? 0 : 0;
      const logo = form.logo.checked ? n * 0.5 : 0;
      const total = goods - disc + post + logo;
      $('[data-q-budget]').hidden = id !== 'mix';
      $('[data-est]').innerHTML = `
        <div><dt>${n} × ${esc(p ? p.name : 'made-to-budget hamper')}</dt><dd>${money(goods)}</dd></div>
        ${off ? `<div class="is-saving"><dt>${off}% off for ${n} hampers</dt><dd>−${money(disc)}</dd></div>` : ''}
        ${logo ? `<div><dt>Your logo on every tag</dt><dd>${money(logo)}</dd></div>` : ''}
        <div><dt>${homes ? `Sent to ${plural(n, 'home address', 'home addresses')}` : 'Delivered to one UK address'}</dt><dd>${homes ? money(post) : 'Free'}</dd></div>
        <div class="basket__total"><dt>Estimate</dt><dd>${money(total)}</dd></div>`;
      const nt = nextTier(n);
      $('[data-q-next]').textContent = n < 10 ? `Gifting quotes start at 10 hampers. For fewer, order them in the shop.` : nt ? `${nt[0] - n} more and it's ${nt[1]}% off.` : 'Our best rate. We\'ll call to plan the packing.';
      $$('[data-tier]').forEach((li) => li.classList.toggle('is-on', Number(li.dataset.tier) === off));
    };
    $('[data-tiers]').innerHTML = G.tiers.map((t) => `<li data-tier="${t.off}"><strong>${t.off}%</strong><span>${esc(t.range)}</span></li>`).join('');
    form.addEventListener('input', paint); form.addEventListener('change', paint);
    initForm(form, {
      onSubmit: () => Data.submitEnquiry('quote'),
      onSuccess: (res, box) => { $('[data-q-ref]', box).textContent = res.ref; $('[data-q-email]', box).textContent = form.email.value.trim(); }
    });
    paint();
  },

  makers({ content }) {
    $('[data-makers]').innerHTML = makersHtml();
    $('[data-more-makers]').innerHTML = content.moreMakers.map((m) => `<li><strong>${esc(m.name)}</strong><span>${esc(m.craft)}</span><small>${esc(m.place)}${m.miles ? ` · ${m.miles} miles` : ''}</small></li>`).join('');
    $('[data-story]').innerHTML = content.story.map((s) => `<li><span class="story__y">${esc(s.year)}</span><p>${esc(s.text)}</p></li>`).join('');
  },

  delivery({ content }) {
    $('[data-methods]').innerHTML = methodsHtml();
    $('[data-xmas-dates]').innerHTML = content.christmas.dates.map((d) => `<li><span class="xdate__d">${esc(d.date)}</span><span class="xdate__l"><strong>${esc(d.label)}</strong>${esc(d.note)}</span></li>`).join('');
    $('[data-excluded]').textContent = D().excluded;
    $('[data-courier-days]').innerHTML = courierDays(5).map((c) => `<li><span>${esc(dayDate(c.date))}</span><small>order by ${clock(D().courier.cutoff)} ${esc(dayWord(c.sent))}</small></li>`).join('');
    $('[data-faqs]').innerHTML = content.faqs.map((f) => `<details><summary>${esc(f.q)}</summary><div><p>${esc(f.a)}</p></div></details>`).join('');
    initPostcodeForms();
  },

  contact() {
    $('[data-hours]').innerHTML = S.loc.hours.map((h) => `<div><dt>${esc(h.days)}</dt><dd>${h.closed ? 'Closed' : `${clock(h.open)}–${clock(h.close)}`}</dd></div>`).join('');
    const st = Data.getOpenStatus(S.loc);
    $('[data-open-status]').innerHTML = `<span class="status ${st.open ? 'is-open' : 'is-closed'}">${esc(st.label)}</span>`;
    const form = $('[data-contact-form]');
    const ref = $('[data-topic-field="order"]');
    const sync = () => { ref.hidden = form.topic.value !== 'order'; };
    form.addEventListener('change', sync); sync();
    RULES.orderRef = (v) => v.trim() === '' || /^#?\d{4,6}$/.test(v.trim()) || 'Order numbers are four to six digits, for example 1042';
    initForm(form, { onSubmit: () => Data.submitEnquiry('contact') });
  },

  checkout({ config, menu, content }) {
    const X = content.christmas;
    const year = today().slice(0, 4);
    /** Courier days, van windows and Christmas collection dates instead of the standard same-day slots. */
    const slotOptions = ({ context, lines }) => {
      const xmas = lines.some((l) => menu.byId[l.productId]?.christmas);
      const inXmas = (iso) => md(iso) >= X.collectFrom && md(iso) <= X.collectTo;
      const ages = $('[data-age18]');
      if (ages) ages.hidden = !lines.some((l) => menu.byId[l.productId]?.age18);
      const hint = $('[data-time-hint]');
      if (context.mode === 'collection') {
        if (!xmas) { hint.textContent = 'Ready an hour after you order. We hold collections until closing the next day.'; return null; }
        hint.textContent = `Christmas collection runs ${Number(X.collectFrom.slice(3))}–${Number(X.collectTo.slice(3))} December. Choose a two-hour slot.`;
        const out = [];
        for (let k = 1; k <= 14; k++) {
          const iso = Data.addDays(today(), k);
          if (!inXmas(iso)) continue;
          for (const t of md(iso) === X.collectTo ? X.eveTimes : X.times) out.push({ value: `+${k} ${t}`, label: `${fmt(iso, { weekday: 'long', day: 'numeric', month: 'short' })}, ${range([t, fromMinutes(toMinutes(t) + 120)])}` });
        }
        return out.length ? out : [{ value: '', label: 'Christmas collection dates have passed' }];
      }
      if (context.zoneId === 'van') {
        hint.textContent = `Our van in Norwich. Order two hours before a window starts.${xmas ? ' Christmas orders arrive 21–24 December.' : ''}`;
        const V = D().van; const now = Data.londonNow(); const out = [];
        for (let k = 0; k <= 14 && out.length < 8; k++) {
          const iso = Data.addDays(today(), k);
          if (!V.days.includes(Data.dayOfWeek(iso)) || Data.closedOn(S.loc, iso) || (xmas && !inXmas(iso))) continue;
          for (const w of md(iso) === '12-24' ? V.windows.slice(0, 1) : V.windows) {
            if (k === 0 && now.minutes >= toMinutes(w[0]) - 120) continue;
            out.push({ value: k === 0 ? w[0] : `+${k} ${w[0]}`, label: `${dayDate(iso)}, ${range(w)}` });
          }
        }
        return out.length ? out : [{ value: '', label: 'No van dates left. Please ring us' }];
      }
      hint.textContent = `Couriers deliver Tuesday to Saturday, the day after we pack. Order by ${clock(D().courier.cutoff)}.${xmas ? ` Christmas orders arrive by ${fmt(`${year}-${X.courierLast}`, { weekday: 'long', day: 'numeric', month: 'long' })}.` : ''}`;
      const days = courierDays(8).filter((c) => !xmas || (md(c.date) >= X.collectFrom && md(c.date) <= X.courierLast));
      return days.length ? days.map((c) => ({ value: `+${daysFrom(c.date)} day`, label: `${dayDate(c.date)}, by 6pm` }))
        : [{ value: '', label: 'The last courier day for Christmas has passed' }];
    };
    return initCheckout(document.querySelector('main'), { config, menu, slotOptions });
  },

  confirmation({ config }) { initTracking(document.querySelector('main'), { config }); },

  allergens({ menu }) {
    const keys = Object.keys(menu.allergenKeys);
    $('[data-allergen-table]').innerHTML = `<table class="dtable"><caption class="sr-only">Allergens in each product</caption><thead><tr><th scope="col">Product</th>${keys.map((k) => `<th scope="col">${esc(menu.allergenKeys[k])}</th>`).join('')}</tr></thead><tbody>${menu.categories.map((c) => `<tr class="dtable__sec"><th scope="rowgroup" colspan="${keys.length + 1}">${esc(c.name)}</th></tr>${menu.products.filter((p) => p.categoryId === c.id).map((p) => `<tr><th scope="row"><a href="product.html?id=${esc(p.id)}">${esc(p.name)}</a></th>${keys.map((k) => `<td>${p.allergens.includes(k) ? '<span aria-hidden="true">●</span><span class="sr-only">Contains</span>' : ''}</td>`).join('')}</tr>`).join('')}`).join('')}</tbody></table>`;
  }
};

boot().catch((err) => { console.error(err); });
