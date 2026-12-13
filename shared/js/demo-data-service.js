// Data access layer. Every read and write the interface makes goes through here, so the
// FoodOS backend can replace these functions with API calls without touching the UI.
// Today they read the template's local JSON and keep demo orders in localStorage.
import { fromMinutes, toMinutes } from './format.js';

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

/** Menu, with shared modifier groups resolved → FoodOS menu management + modifier configuration. */
export async function getMenu() {
  const raw = await load('data/menu.json');
  if (raw._resolved) return raw._resolved;
  const lib = raw.modifierLibrary || {};
  const products = raw.products.map((p) => ({
    ...p,
    modifierGroups: (p.modifierGroups || []).map((g) => {
      const group = typeof g === 'string' ? lib[g] : g;
      if (!group) throw new Error(`Unknown modifier group "${g}" on ${p.id}`);
      return { selectionType: group.maxSelections === 1 ? 'single' : 'multiple', ...group };
    })
  }));
  const categories = [...raw.categories].sort((a, b) => a.sortOrder - b.sortOrder);
  raw._resolved = { ...raw, categories, products, byId: Object.fromEntries(products.map((p) => [p.id, p])) };
  return raw._resolved;
}

/** Locations → FoodOS multi-site management + location configuration. */
export const getLocations = async () => (await load('data/locations.json')).locations;

/** Offers, reviews, FAQs, loyalty copy → FoodOS CMS / promotion engine. */
export const getContent = () => load('data/content.json');

/* ---------- time & opening hours (Europe/London) ---------- */
export function londonNow(date = new Date(), timeZone = 'Europe/London') {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(date).map((p) => [p.type, p.value]));
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday);
  return { day, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

export function hoursFor(location, day) {
  return location.hours.find((h) => h.dayIndexes.includes(day));
}

/** Opening status → FoodOS location configuration. */
export function getOpenStatus(location, now = londonNow()) {
  const today = hoursFor(location, now.day);
  if (today) {
    const open = toMinutes(today.open); const close = toMinutes(today.close);
    if (now.minutes >= open && now.minutes < close) {
      return { open: true, label: `Open until ${today.close === '00:00' ? 'midnight' : today.close}`, closesAt: close };
    }
    if (now.minutes < open) return { open: false, label: `Opens today at ${today.open}`, opensAt: open };
  }
  const tomorrow = hoursFor(location, (now.day + 1) % 7);
  return { open: false, label: tomorrow ? `Closed · opens tomorrow at ${tomorrow.open}` : 'Closed' };
}

/** Collection/delivery time slots → FoodOS order scheduling. */
export function getTimeSlots(location, mode, { slotMinutes = 15, now = londonNow() } = {}) {
  const prep = location.prepMinutes?.[mode] || 20;
  const today = hoursFor(location, now.day);
  if (!today) return [];
  const start = Math.max(toMinutes(today.open) + prep, now.minutes + prep);
  const first = Math.ceil(start / slotMinutes) * slotMinutes;
  const slots = [];
  for (let m = first; m <= toMinutes(today.close) - 10; m += slotMinutes) slots.push(fromMinutes(m));
  return slots;
}

/* ---------- postcode & delivery zones ---------- */
const UK_POSTCODE = /^([A-Z]{1,2}\d[A-Z\d]?)\s*(\d[A-Z]{2})$/i;

export function normalisePostcode(value) {
  const m = String(value || '').trim().toUpperCase().match(UK_POSTCODE);
  return m ? { outward: m[1], formatted: `${m[1]} ${m[2]}` } : null;
}

/** Delivery zone validation → FoodOS delivery zones. Returns the location that delivers there. */
export async function checkDeliveryPostcode(value) {
  const pc = normalisePostcode(value);
  if (!pc) return { ok: false, reason: 'invalid' };
  const locations = await getLocations();
  const loc = locations.find((l) => l.delivery && l.deliveryPostcodes.includes(pc.outward));
  return loc ? { ok: true, postcode: pc.formatted, location: loc } : { ok: false, reason: 'out-of-area', postcode: pc.formatted };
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
