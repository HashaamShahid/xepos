// Data access layer. Every read and write the interface makes goes through here, so the
// FoodOS backend can replace these functions with API calls without touching the UI.
// Today they read the template's local JSON and keep demo orders in localStorage.
import { dayName, fromMinutes, toMinutes } from './format.js';

const cache = new Map();
async function load(path) {
  if (!cache.has(path)) {
    cache.set(path, fetch(path).then((r) => {
      if (!r.ok) throw new Error(`Could not load ${path} (${r.status})`);
      return r.json();
    }));
  }
  return cache.get(path);
}

/** Website configuration → FoodOS website configuration / business profile. */
export const getConfig = () => load('config.json');

/** Menu, with shared modifier groups resolved → FoodOS menu management + modifier configuration.
 *  { locationId } gives that branch's local menu (multi-location chains):
 *  - its price band: locations.json localMenu.band names an entry in menu.json priceBands ({ add: 0.3 })
 *    added to each product's base price (not to options);
 *  - what it doesn't sell: products with onlyAt [ids] elsewhere, and localMenu.notSold [ids];
 *  - offers whose locationIds include it (offers without locationIds run everywhere).
 *  Without a location, onlyAt products are labelled and branch-only offers are left out. */
export async function getMenu({ locationId = null } = {}) {
  const raw = await load('data/menu.json');
  raw._resolved ||= {};
  const key = locationId || '_';
  if (raw._resolved[key]) return raw._resolved[key];
  const loc = locationId ? (await getLocations()).find((l) => l.id === locationId) || null : null;
  const local = loc?.localMenu || {};
  const band = raw.priceBands?.[local.band]?.add || 0;
  const lib = raw.modifierLibrary || {};
  const products = raw.products.map((p) => ({
    ...p,
    modifierGroups: (p.modifierGroups || []).map((g) => {
      const group = typeof g === 'string' ? lib[g] : g;
      if (!group) throw new Error(`Unknown modifier group "${g}" on ${p.id}`);
      return { selectionType: group.maxSelections === 1 ? 'single' : 'multiple', ...group };
    })
  }));
  for (const p of products) {
    if (band && !p.fixedPrice) p.price = Math.round((p.price + band) * 100) / 100;
    const notHere = loc && ((p.onlyAt && !p.onlyAt.includes(loc.id)) || (local.notSold || []).includes(p.id));
    if (notHere) Object.assign(p, { available: false, unavailableLabel: `Not at ${loc.name}` });
    else if (!loc && p.onlyAt) p.labels = [...(p.labels || []), p.onlyAtLabel || 'Selected branches'];
  }
  // Scheduled offers set a promoPrice on their products while they run (UK time).
  for (const offer of await activeOffers()) {
    if (offer.locationIds && !offer.locationIds.includes(locationId)) continue;
    for (const id of offer.promo.productIds) {
      const p = products.find((x) => x.id === id);
      if (p && offer.promo.price < p.price) Object.assign(p, { promoPrice: offer.promo.price, promoLabel: offer.promo.label || offer.title });
    }
  }
  const categories = [...raw.categories].sort((a, b) => a.sortOrder - b.sortOrder);
  raw._resolved[key] = { ...raw, _resolved: undefined, locationId, location: loc, priceBand: local.band || null, categories, products, byId: Object.fromEntries(products.map((p) => [p.id, p])) };
  return raw._resolved[key];
}

/** Locations → FoodOS multi-site management + location configuration. */
export const getLocations = async () => (await load('data/locations.json')).locations;

/** Offers, reviews, FAQs, loyalty copy → FoodOS CMS / promotion engine. */
export const getContent = () => load('data/content.json');

/* ---------- scheduled offers → FoodOS promotion engine ---------- */
/** The clock offers are judged against. Reviewers can preview another moment with
 *  ?preview-time=2026-12-25T13:00 (kept for the browser tab, cleared with ?preview-time=off). */
export function offerClock() {
  try {
    const q = new URLSearchParams(location.search).get('preview-time');
    if (q === 'off') sessionStorage.removeItem('foodos:preview-time');
    else if (q && londonDate(q)) sessionStorage.setItem('foodos:preview-time', q);
    const saved = sessionStorage.getItem('foodos:preview-time');
    if (saved && londonDate(saved)) return { date: londonDate(saved), preview: true };
  } catch { /* storage blocked: use the real time */ }
  return { date: new Date(), preview: false };
}

/** "2026-12-25T13:00" read as UK time (GMT or BST), whatever the visitor's own time zone. */
function londonDate(str) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/.exec(String(str).trim());
  if (!m) return null;
  const [, y, mo, d, h = '12', mi = '00'] = m;
  const guess = Date.UTC(+y, +mo - 1, +d, +h, +mi);
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(guess)).map((x) => [x.type, x.value]));
  const shown = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  return new Date(guess - (shown - guess));
}

/** { scheduled, active } for an offer with schedule { days:[0-6], dates:["12-25" | "2026-12-25"], from, to }. */
export function offerStatus(offer, date = new Date()) {
  const s = offer.schedule;
  if (!s) return { scheduled: false, active: true };
  const now = londonNow(date);
  const iso = isoDate(date);
  const onDay = s.dates ? s.dates.some((d) => d === iso || d === iso.slice(5))
    : s.days ? s.days.includes(now.day) : true;
  const from = s.from ? toMinutes(s.from) % 1440 : 0;
  const to = s.to ? toMinutes(s.to) : 1440;
  return { scheduled: true, active: onDay && now.minutes >= from && now.minutes < to };
}

/** Offers with a price rule that are running right now. */
export async function activeOffers(date = offerClock().date) {
  let offers = [];
  try { offers = (await load('data/content.json')).offers || []; } catch { return []; }
  return offers.filter((o) => o.promo && offerStatus(o, date).active);
}

/* ---------- time & opening hours (Europe/London) ---------- */
export function londonNow(date = new Date(), timeZone = 'Europe/London') {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(date).map((p) => [p.type, p.value]));
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday);
  return { day, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

/** Minutes from midnight a day's hours close at; '03:00' after an '11:00' open is 27:00 (late-night trading). */
export const closeMinutes = (h) => { const c = toMinutes(h.close); return c <= toMinutes(h.open) ? c + 1440 : c; };

export function hoursFor(location, day) {
  return location.hours.find((h) => h.dayIndexes.includes(day) && !h.closed); // an entry with closed: true is shown in hour lists but never opens
}
/** Every session a location trades on a weekday, earliest first. A shop with split hours (a chippy open
 *  11:30–14:00 and again 16:30–21:30) lists two entries for the same days; most locations have one. */
export const sessionsFor = (location, day) => location.hours
  .filter((h) => h.dayIndexes.includes(day) && !h.closed)
  .sort((a, b) => toMinutes(a.open) - toMinutes(b.open));

/** True when a location doesn't trade on that date (ISO), whatever its weekly hours say:
 *  outside its season (openFrom / openUntil, ISO dates, for residencies and pop-ups) or on one of
 *  its closedDates (['12-25'] every year, or ['2027-01-01'] once). */
export function closedOn(location, iso) {
  if (location.openFrom && iso < location.openFrom) return true;
  if (location.openUntil && iso > location.openUntil) return true;
  return (location.closedDates || []).some((d) => d === iso || d === iso.slice(5));
}
const isoIn = (n) => isoDate(new Date(Date.now() + n * DAY_MS));

/** Opening status → FoodOS location configuration. Skips closed dates and days out of season. */
export function getOpenStatus(location, now = londonNow()) {
  // Still open from last night (e.g. Friday 11:00–03:00 at 01:30 on Saturday).
  const last = closedOn(location, isoIn(-1)) ? null : hoursFor(location, (now.day + 6) % 7);
  if (last && closeMinutes(last) > 1440 && now.minutes < closeMinutes(last) - 1440) {
    return { open: true, label: `Open until ${last.close}`, closesAt: closeMinutes(last) - 1440 };
  }
  const sessions = closedOn(location, isoIn(0)) ? [] : sessionsFor(location, now.day);
  for (const today of sessions) {
    const open = toMinutes(today.open); const close = closeMinutes(today);
    if (now.minutes >= open && now.minutes < close) {
      return { open: true, label: `Open until ${today.close === '00:00' ? 'midnight' : today.close}`, closesAt: close };
    }
    // before the first session "Opens today at", between split sessions "Opens again at"
    if (now.minutes < open) return { open: false, label: `${now.minutes >= toMinutes(sessions[0].open) ? 'Opens again' : 'Opens today'} at ${today.open}`, opensAt: open };
  }
  for (let n = 1; n <= 21; n++) {
    const next = closedOn(location, isoIn(n)) ? null : hoursFor(location, (now.day + n) % 7);
    if (next) {
      const when = n === 1 ? 'tomorrow' : n < 7 ? dayName(n) : new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${isoIn(n)}T12:00:00Z`));
      return { open: false, label: `Closed · opens ${when} at ${next.open}` };
    }
  }
  return { open: false, label: 'Closed' };
}

/** Collection/delivery time slots → FoodOS order scheduling.
 *  With orderAhead, a day with no slots left offers the next open day's instead, as '+1 07:15' (see slotLabel).
 *  aheadDays (n) also lists the next n open days after today; cutoff ('14:00') closes tomorrow's slots after that time.
 *  noticeDays (n) skips today and the days before n: the first slot is n days ahead (a day later after cutoff).
 *  Dates a location is closed (closedDates, or outside openFrom / openUntil: see closedOn) are skipped. */
export function getTimeSlots(location, mode, { slotMinutes = 15, now = londonNow(), orderAhead = false, aheadDays = 0, cutoff = null, noticeDays = 0 } = {}) {
  const prep = location.prepMinutes?.[mode] || 20;
  const session = (hours, from, prefix) => {
    const first = Math.ceil(Math.max(toMinutes(hours.open) + prep, from) / slotMinutes) * slotMinutes;
    const out = [];
    // Late-night hours stop scheduled slots at midnight; ASAP still works while open.
    for (let m = first; m <= Math.min(closeMinutes(hours), 1440) - 10; m += slotMinutes) out.push(prefix + fromMinutes(m));
    return out;
  };
  // every session that day, so split hours (lunch and teatime) both offer slots
  const day = (sessions, from, prefix = '') => sessions.flatMap((h) => session(h, from, prefix));
  const closed = (n) => closedOn(location, isoIn(n));
  const slots = noticeDays || closed(0) ? [] : day(sessionsFor(location, now.day), now.minutes + prep);
  if (!aheadDays && !noticeDays && (slots.length || !orderAhead)) return slots;
  const pastCutoff = cutoff && now.minutes >= toMinutes(cutoff);
  const want = Math.max(aheadDays, 1);
  const out = aheadDays ? [...slots] : [];
  let found = 0;
  for (let n = Math.max(1, noticeDays) + (pastCutoff ? 1 : 0); n <= 14 && found < want; n++) {
    const s = closed(n) ? [] : day(sessionsFor(location, (now.day + n) % 7), 0, `+${n} `);
    if (s.length) { out.push(...s); found++; }
  }
  return out;
}

/* ---------- postcode & delivery zones ---------- */
const UK_POSTCODE = /^([A-Z]{1,2}\d[A-Z\d]?)\s*(\d[A-Z]{2})$/i;

export function normalisePostcode(value) {
  const m = String(value || '').trim().toUpperCase().match(UK_POSTCODE);
  return m ? { outward: m[1], formatted: `${m[1]} ${m[2]}` } : null;
}

/** "B12" from "b12" or "B12 9QL": the outward code (postcode district) alone. */
export function normaliseDistrict(value) {
  const full = normalisePostcode(value);
  if (full) return full;
  const m = String(value || '').trim().toUpperCase().match(/^([A-Z]{1,2}\d[A-Z\d]?)$/);
  return m ? { outward: m[1], formatted: m[1], partial: true } : null;
}

/** Delivery zone validation → FoodOS delivery zones. Returns the location that delivers there.
 *  A location either lists deliveryPostcodes (one flat fee from config.ordering) or has
 *  deliveryZones [{ id, label, fee, minOrder, etaMin, etaMax, postcodes }], each with its own
 *  fee, minimum and delivery time. When two kitchens cover a district, an open one beats a
 *  closed one and then the faster one wins.
 *  { partial: true } also accepts a district on its own ("B12"), for area checkers. */
/** A zone lists postcode districts (postcodes: ['NR1']) and/or whole postcode areas (areas: ['NR'], or ['*'] for
 *  everywhere, as a national courier would), less any excludeAreas (['BT', 'HS']) or excludeDistricts. */
function zoneCovers(zone, outward) {
  const area = outward.match(/^[A-Z]+/)[0];
  if ((zone.excludeAreas || []).includes(area) || (zone.excludeDistricts || []).includes(outward)) return false;
  return (zone.postcodes || []).includes(outward) || (zone.areas || []).some((a) => a === '*' || a === area);
}

export async function checkDeliveryPostcode(value, { partial = false } = {}) {
  const pc = partial ? normaliseDistrict(value) : normalisePostcode(value);
  if (!pc) return { ok: false, reason: 'invalid' };
  const locations = await getLocations();
  const matches = [];
  for (const l of locations.filter((x) => x.delivery)) {
    for (const zone of l.deliveryZones || []) if (zoneCovers(zone, pc.outward)) matches.push({ location: l, zone });
    if (l.deliveryPostcodes?.includes(pc.outward)) matches.push({ location: l, zone: null });
  }
  // A kitchen that is open now beats a closed one; then the faster zone wins.
  const shut = (m) => (getOpenStatus(m.location).open ? 0 : 1);
  matches.sort((a, b) => shut(a) - shut(b) || (a.zone?.etaMin ?? 99) - (b.zone?.etaMin ?? 99));
  const best = matches[0];
  return best ? { ok: true, postcode: pc.formatted, district: pc.outward, partial: Boolean(pc.partial), location: best.location, zone: best.zone }
    : { ok: false, reason: 'out-of-area', postcode: pc.formatted, district: pc.outward };
}

/* ---------- orders (demo only: nothing leaves the browser) ---------- */
const ordersKey = (templateId) => `foodos:${templateId}:orders`;

/** Order creation → FoodOS order API. The demo stores a copy locally so tracking can show it. */
export async function createOrder(templateId, payload) {
  await new Promise((r) => setTimeout(r, 900)); // simulate the network round trip
  const orders = getOrders(templateId);
  const ref = String(1040 + orders.length + 1);
  const order = { ...payload, ref, createdAt: new Date().toISOString(), status: 'received' };
  localStorage.setItem(ordersKey(templateId), JSON.stringify([order, ...orders].slice(0, 20)));
  return order;
}

export function getOrders(templateId) {
  try { return JSON.parse(localStorage.getItem(ordersKey(templateId))) || []; } catch { return []; }
}

/** Live order status → FoodOS order tracking. */
export const getOrder = (templateId, ref) => getOrders(templateId).find((o) => o.ref === ref) || null;

/* ---------- media ---------- */
/** Photography and its credits → FoodOS media library. */
export const getMedia = async () => (await load('data/media.json')).media;

/* ---------- reservations (demo only: nothing leaves the browser) ---------- */
const DAY_MS = 864e5;
const bookingsKey = (templateId) => `foodos:${templateId}:bookings`;

/** "2026-12-19" for a Date, in UK time. */
export function isoDate(date = new Date(), timeZone = 'Europe/London') {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}
export const dayOfWeek = (iso) => new Date(`${iso}T12:00:00Z`).getUTCDay();
export const addDays = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

// Small deterministic hash so the same date and time always shows the same availability.
function seeded(str) {
  let h = 2166136261;
  for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 1000) / 1000;
}

function sittingTimes(s) {
  const out = [];
  for (let m = toMinutes(s.start); m <= toMinutes(s.end); m += s.interval) out.push(fromMinutes(m));
  return out;
}

/** Bookable dates and their state → FoodOS table availability. */
export function getDateStatus(rules, iso, party, area) {
  const today = isoDate();
  if (iso < today || iso > addDays(today, rules.bookingWindowDays)) return { state: 'outside' };
  if ((rules.closedDates || []).includes(iso)) return { state: 'closed', label: 'Closed' };
  const day = getAvailability(rules, iso, party, area);
  if (!day.sittings.length) return { state: 'closed', label: 'Closed' };
  const slots = day.sittings.flatMap((s) => s.slots);
  const open = slots.filter((t) => t.status !== 'full');
  if (!open.length) return { state: 'full', label: 'Fully booked' };
  return open.length <= Math.ceil(slots.length / 3) ? { state: 'limited', label: 'Few tables left' } : { state: 'available', label: 'Available' };
}

/** Times for one date and party size → FoodOS table availability.
 *  With rules.areas, an area id (bar, snug…) narrows it to that part of the room: its own demand
 *  offset, its maxParty and, optionally, the sittings it takes. 'any' or no area means anywhere. */
export function getAvailability(rules, iso, party = 2, area) {
  const dow = dayOfWeek(iso);
  const zone = area && area !== 'any' ? (rules.areas || []).find((a) => a.id === area) : null;
  if (zone && party > zone.maxParty) return { date: iso, party, area, sittings: [] };
  const busy = (rules.demand?.[dow] ?? 0.4) + (zone?.demand || 0);
  const now = londonNow();
  const isToday = iso === isoDate();
  const sittings = rules.sittings.filter((s) => s.days.includes(dow) && (!zone?.sittings || zone.sittings.includes(s.id))).map((s) => ({
    id: s.id, label: s.label,
    slots: sittingTimes(s).filter((t) => !isToday || toMinutes(t) >= now.minutes + rules.minNoticeMinutes).map((time) => {
      const peak = (rules.peakTimes || []).includes(time) ? 0.2 : 0;
      const size = party >= 7 ? 0.25 : party >= 5 ? 0.12 : 0;
      const load = busy + peak + size;
      const r = seeded(`${iso} ${time} ${s.id}${zone ? ` ${zone.id}` : ''}`);
      return { time, status: r < load - 0.28 ? 'full' : r < load ? 'limited' : 'available' };
    })
  })).filter((s) => s.slots.length);
  return { date: iso, party, area, sittings };
}

export function getBookings(templateId) {
  try { return JSON.parse(localStorage.getItem(bookingsKey(templateId))) || []; } catch { return []; }
}
const saveBookings = (templateId, list) => localStorage.setItem(bookingsKey(templateId), JSON.stringify(list.slice(0, 20)));

function bookingRef(prefix) {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  return `${prefix}-${Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join('')}`;
}

/** Create a reservation → FoodOS reservations API. The demo keeps first name and table details only. */
export async function createBooking(templateId, payload, prefix = 'BK') {
  await new Promise((r) => setTimeout(r, 900));
  const booking = { ...payload, ref: bookingRef(prefix), status: 'confirmed', createdAt: new Date().toISOString() };
  saveBookings(templateId, [booking, ...getBookings(templateId)]);
  return booking;
}

export const getBooking = (templateId, ref) => getBookings(templateId).find((b) => b.ref === String(ref || '').trim().toUpperCase()) || null;

/** Amend or cancel a reservation → FoodOS reservations API. */
export async function updateBooking(templateId, ref, patch) {
  await new Promise((r) => setTimeout(r, 600));
  const list = getBookings(templateId);
  const i = list.findIndex((b) => b.ref === ref);
  if (i < 0) throw new Error('Booking not found');
  list[i] = { ...list[i], ...patch, updatedAt: new Date().toISOString() };
  saveBookings(templateId, list);
  return list[i];
}

/** Waitlist request for a full time → FoodOS reservations waitlist. Demo: nothing is stored. */
export async function joinWaitlist() { await new Promise((r) => setTimeout(r, 500)); return { ok: true }; }

/** Enquiries (private dining, contact, newsletter, gift cards) → FoodOS CRM. Demo: nothing is stored or sent. */
export async function submitEnquiry(type) {
  await new Promise((r) => setTimeout(r, 800));
  return { ok: true, type, ref: bookingRef(type.slice(0, 2).toUpperCase()) };
}

/** Set menus with courses, sections and allergens (fine dining, set-price restaurants) → FoodOS menu management. */
export const getMenus = () => load('data/menus.json');
