// Basket state + price calculation. Pure functions for maths, one small store for state.
// State lives in localStorage (demo basket only; no personal or payment data).

const listeners = new Set();
let key = 'foodos:basket';
let ctxKey = 'foodos:order-context';

export function initBasket(templateId) {
  key = `foodos:${templateId}:basket`;
  ctxKey = `foodos:${templateId}:order-context`;
  window.addEventListener('storage', (e) => { if (e.key === key || e.key === ctxKey) emit(); });
}

const read = (k, fallback) => { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } };
const write = (k, v) => { localStorage.setItem(k, JSON.stringify(v)); emit(); };
function emit() { const s = getState(); listeners.forEach((fn) => fn(s)); }

export const onChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const getLines = () => read(key, []);
export const getContext = () => read(ctxKey, { mode: null, locationId: null, postcode: null, time: 'asap' });
export const setContext = (patch) => write(ctxKey, { ...getContext(), ...patch });
export const getState = () => ({ lines: getLines(), context: getContext() });

/** Context patch for a delivery postcode check (Data.checkDeliveryPostcode). A zone brings its own
 *  fee, minimum order and delivery time; without one the config.ordering defaults apply. */
export function deliveryContext(res) {
  if (!res?.ok) return { postcode: null, locationId: null, zoneId: null, deliveryFee: null, minOrder: null, eta: null };
  const z = res.zone;
  return { postcode: res.postcode, locationId: res.location.id, zoneId: z?.id ?? null, deliveryFee: z?.fee ?? null, minOrder: z?.minOrder ?? null, eta: z ? [z.etaMin, z.etaMax] : null };
}
export const count = (lines = getLines()) => lines.reduce((n, l) => n + l.qty, 0);

/* ---------- pricing ---------- */

/** One option's price. A group with priceBy names another group (say "size"): its options carry
 *  prices keyed by that group's chosen option ({ s10: 0.9, s14: 1.4 }), so a topping costs more on a bigger pizza. */
export function optionPrice(group, opt, selections = {}) {
  if (group.priceBy && opt.prices) {
    const by = Object.keys(selections[group.priceBy] || {})[0];
    if (by && opt.prices[by] != null) return opt.prices[by];
  }
  return opt.price || 0;
}

/** Price of one unit of a product with the chosen modifiers.
 *  selections: { [groupId]: { [optionId]: qty } } */
export function unitPrice(product, selections = {}) {
  let total = product.promoPrice ?? product.price;
  for (const group of product.modifierGroups || []) {
    const chosen = selections[group.id] || {};
    for (const opt of group.options) total += (chosen[opt.id] || 0) * optionPrice(group, opt, selections);
  }
  return round(total);
}

/** Validates a selection against required/min/max rules. Returns { ok, errors: {groupId: message} }. */
export function validateSelections(product, selections = {}) {
  const errors = {};
  for (const g of product.modifierGroups || []) {
    const n = Object.values(selections[g.id] || {}).reduce((a, b) => a + b, 0);
    const min = g.required ? Math.max(1, g.minSelections || 0) : (g.minSelections || 0);
    if (n < min) errors[g.id] = g.minSelections === g.maxSelections && g.maxSelections > 1 ? `Choose ${g.maxSelections} (${n} chosen)` : (g.maxSelections === 1 ? 'Choose one' : `Choose at least ${min}`);
    else if (g.maxSelections && n > g.maxSelections) errors[g.id] = `Choose up to ${g.maxSelections}`;
  }
  return { ok: Object.keys(errors).length === 0, errors };
}

/** Readable modifier summary for basket lines and order summaries. */
export function describeSelections(product, selections = {}) {
  const out = [];
  for (const g of product.modifierGroups || []) {
    const chosen = selections[g.id] || {};
    for (const opt of g.options) {
      const q = chosen[opt.id] || 0;
      if (!q) continue;
      // "Single", "Regular" etc. go unsaid; a weight (qty) is always said, and so is every choice in a group marked alwaysSay (a built meal)
      const price = optionPrice(g, opt, selections);
      if (opt.default && !price && g.maxSelections === 1 && opt.qty == null && !g.alwaysSay) continue;
      // prefix: "Left half: " names the slot a choice fills (half and half pizzas, meal deals)
      const name = `${g.prefix || ''}${opt.name}`;
      out.push({ name: q > 1 ? `${q} × ${name}` : name, price: round(price * q) });
    }
  }
  return out;
}

/* ---------- mutations ---------- */
export function addLine(product, selections, qty = 1, notes = '') {
  const lines = getLines();
  const sig = JSON.stringify([product.id, selections, notes]);
  const existing = lines.find((l) => l.sig === sig);
  if (existing) existing.qty = Math.min(99, existing.qty + qty);
  else lines.push({
    id: Math.random().toString(36).slice(2, 10), sig, productId: product.id, name: product.name,
    selections, modifiers: describeSelections(product, selections), unitPrice: unitPrice(product, selections), qty, notes,
    offer: product.promoPrice != null ? (product.promoLabel || 'Offer price') : ''
  });
  write(key, lines);
}
/** Replaces the whole basket in one write (one change event): [{ product, selections, qty, notes }].
 *  For templates that keep their own plan of the order, such as a meal-prep week planner. */
export function replaceLines(items) {
  write(key, items.map(({ product, selections = {}, qty = 1, notes = '' }) => ({
    id: Math.random().toString(36).slice(2, 10), sig: JSON.stringify([product.id, selections, notes]), productId: product.id, name: product.name,
    selections, modifiers: describeSelections(product, selections), unitPrice: unitPrice(product, selections), qty, notes,
    offer: product.promoPrice != null ? (product.promoLabel || 'Offer price') : ''
  })));
}
export function updateLine(id, patch) {
  write(key, getLines().map((l) => (l.id === id ? { ...l, ...patch } : l)).filter((l) => l.qty > 0));
}
export const removeLine = (id) => write(key, getLines().filter((l) => l.id !== id));

/** Re-prices saved lines against the current menu, so an offer that starts or ends applies to the basket too. */
export function reprice(byId) {
  const lines = getLines();
  let changed = false;
  const next = lines.map((l) => {
    const p = byId[l.productId];
    if (!p) return l;
    const price = unitPrice(p, l.selections);
    const offer = p.promoPrice != null ? (p.promoLabel || 'Offer price') : '';
    if (price === l.unitPrice && offer === (l.offer || '')) return l;
    changed = true;
    return { ...l, unitPrice: price, offer };
  });
  if (changed) write(key, next);
}
export const clearBasket = () => write(key, []);

/* ---------- order totals ---------- */
/** Order calculation → FoodOS order calculation endpoint (the server must re-price; this is display only). */
export function totals(lines, context, ordering, { tip = 0, discount = null, reward = null } = {}) {
  const subtotal = round(lines.reduce((s, l) => s + l.unitPrice * l.qty, 0));
  const isDelivery = context.mode === 'delivery';
  // A delivery zone (deliveryContext) overrides the flat fee and minimum.
  const fee = context.deliveryFee ?? ordering.deliveryFee;
  const minimum = context.minOrder ?? ordering.minimumDeliveryOrder;
  const delivery = isDelivery && (ordering.freeDeliveryOver == null || subtotal < ordering.freeDeliveryOver) ? fee : 0;
  const service = ordering.serviceFeeAppliesTo?.includes(context.mode) ? ordering.serviceFee : 0;
  let discountAmt = 0;
  if (discount?.type === 'percent') discountAmt = round(subtotal * discount.value / 100);
  if (discount?.type === 'fixed') discountAmt = Math.min(subtotal, discount.value);
  const rewardAmt = reward ? Math.min(reward.value, subtotal - discountAmt) : 0;
  // Takeaway staples: a percentage off collection orders (ordering.collectionDiscount) and a free
  // item once the basket passes a threshold (ordering.freeGift). Both optional.
  const cd = ordering.collectionDiscount;
  const collectionAmt = cd && context.mode === 'collection' && subtotal >= (cd.minSubtotal || 0)
    ? round((subtotal - discountAmt - rewardAmt) * cd.percent / 100) : 0;
  const gift = ordering.freeGift && subtotal >= ordering.freeGift.over ? ordering.freeGift.label : null;
  // Multibuy (ordering.multibuy): a percentage off once enough items are in the order, by tier, e.g. meal prep
  // plans. { label, exclude: [productIds that don't count], tiers: [{ min, percent }] }. Applied before other codes.
  const mb = ordering.multibuy;
  const mbCount = mb ? lines.reduce((n, l) => n + (mb.exclude?.includes(l.productId) ? 0 : l.qty), 0) : 0;
  const mbTiers = mb ? [...mb.tiers].sort((a, b) => a.min - b.min) : [];
  const mbTier = mbTiers.filter((t) => mbCount >= t.min).pop() || null;
  const mbNext = mbTiers.find((t) => mbCount < t.min) || null;
  const mbBase = mb ? lines.reduce((s, l) => s + (mb.exclude?.includes(l.productId) ? 0 : l.unitPrice * l.qty), 0) : 0;
  const multibuyAmt = mbTier ? round(mbBase * mbTier.percent / 100) : 0;
  const tipAmt = isDelivery ? tip : 0;
  const total = round(Math.max(0, subtotal - multibuyAmt - discountAmt - rewardAmt - collectionAmt) + delivery + service + tipAmt);
  const belowMinimum = isDelivery && subtotal < minimum;
  return { subtotal, delivery, service, discount: discountAmt, multibuy: multibuyAmt, multibuyPercent: mbTier?.percent || 0, multibuyCount: mbCount,
    toMultibuy: mbNext ? { items: mbNext.min - mbCount, percent: mbNext.percent } : null, reward: rewardAmt, collection: collectionAmt, gift, tip: tipAmt, total, belowMinimum, minimum,
    toFreeDelivery: isDelivery && delivery && ordering.freeDeliveryOver != null ? round(ordering.freeDeliveryOver - subtotal) : 0,
    toGift: ordering.freeGift && !gift ? round(ordering.freeGift.over - subtotal) : 0,
    toCollectionDiscount: cd && context.mode === 'collection' && !collectionAmt ? round((cd.minSubtotal || 0) - subtotal) : 0 };
}

const round = (n) => Math.round(n * 100) / 100;
