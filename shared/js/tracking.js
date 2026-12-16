// Order confirmation + live tracking (simulated). Collection and delivery have different steps;
// cancelled is its own state. The backend replaces getOrder()/status polling.
import { $, esc, money, slotLabel } from './format.js';
import * as Data from './demo-data-service.js';

const BASE_STEPS = {
  collection: [
    { id: 'received', title: 'Order received', body: 'Your order has been sent to the kitchen.' },
    { id: 'accepted', title: 'Order accepted', body: 'The restaurant has confirmed your order.' },
    { id: 'preparing', title: 'On the griddle', body: 'Your food is being smashed and assembled.' },
    { id: 'ready', title: 'Ready for collection', body: 'Head to the counter and give your order number.' }
  ],
  delivery: [
    { id: 'received', title: 'Order received', body: 'Your order has been sent to the kitchen.' },
    { id: 'accepted', title: 'Order accepted', body: 'The restaurant has confirmed your order.' },
    { id: 'preparing', title: 'On the griddle', body: 'Your food is being smashed and assembled.' },
    { id: 'dispatched', title: 'Out for delivery', body: 'Your rider has picked up your order.' },
    { id: 'delivered', title: 'Delivered', body: 'Enjoy it while it’s hot.' }
  ]
};
const STEP_SECONDS = 7; // demo pace

export function initTracking(root, { config }) {
  // Per-template wording for the cooking step and the sample order (config.ordering.tracking).
  const tc = config.ordering?.tracking || {};
  const STEPS = Object.fromEntries(Object.entries(BASE_STEPS).map(([mode, steps]) => [mode, steps.map((s) => (tc[s.id] ? { ...s, ...tc[s.id] } : s))]));
  const params = new URLSearchParams(location.search);
  let order = Data.getOrder(config.templateId, params.get('ref'));
  const sample = !order;
  // Delivery-only sites (features.collection false) show a delivery sample unless asked otherwise.
  const sampleMode = params.get('mode') === 'delivery' || (config.features?.collection === false && params.get('mode') !== 'collection') ? 'delivery' : 'collection';
  if (sample) {
    order = tc.sampleOrder ? { ...tc.sampleOrder, ref: '1042', mode: sampleMode, time: tc.sampleOrder.time || 'asap', createdAt: new Date().toISOString() } : {
      ref: '1042', mode: sampleMode, time: 'asap', firstName: 'Sam',
      locationName: 'Northern Quarter, Manchester', postcode: 'M4 1HN', createdAt: new Date().toISOString(),
      lines: [{ name: 'The District', qty: 2, unitPrice: 8.95, modifiers: [] }, { name: 'District Loaded Fries', qty: 1, unitPrice: 6.45, modifiers: [] }],
      totals: { subtotal: 24.35, total: 24.35 }
    };
  }
  let start = Date.now() - Math.min(Date.now() - new Date(order.createdAt).getTime(), 1000);
  let cancelled = false;
  // tracking.holdAhead: an order for another day waits at "accepted" until that day (demo: [data-demo="day"] skips ahead).
  let held = Boolean(tc.holdAhead && /^\+\d+ /.test(order.time || ''));

  $('[data-ref]', root).textContent = `#${order.ref}`;
  $('[data-hello]', root).textContent = `Thanks${order.firstName ? `, ${order.firstName}` : ''}! Your order is in.`;
  $('[data-sample-note]', root).hidden = !sample;

  const paint = () => {
    const steps = STEPS[order.mode];
    const idx = cancelled ? -1 : Math.min(held ? 1 : steps.length - 1, Math.floor((Date.now() - start) / 1000 / STEP_SECONDS));
    const where = order.mode === 'delivery' ? `Delivering to ${esc(order.postcode || 'your address')}` : `Collect from ${esc(order.locationName)}`;
    const asap = order.mode === 'delivery' && order.eta ? `Arriving in ${order.eta[0]}–${order.eta[1]} min` : 'As soon as possible';
    // A template's own slot label (checkout keeps the chosen option's text) reads better than the raw value.
    $('[data-where]', root).innerHTML = `${where} · ${esc(order.timeLabel || slotLabel(order.time, { asap }))}`;
    $('[data-track]', root).innerHTML = cancelled
      ? `<li class="tstep is-cancelled"><span class="tstep__dot" aria-hidden="true">×</span><div><strong>Order cancelled</strong><p>The restaurant couldn't accept this order. You haven't been charged. Any pre-authorisation is released by your bank within 3–5 working days.</p></div></li>`
      : steps.map((s, i) => `<li class="tstep ${i < idx ? 'is-done' : i === idx ? 'is-now' : ''}" ${i === idx ? 'aria-current="step"' : ''}>
          <span class="tstep__dot" aria-hidden="true">${i < idx ? '✓' : i + 1}</span>
          <div><strong>${esc(s.title)}</strong><p>${esc(s.body)}</p></div></li>`).join('');
    const live = $('[data-live]', root);
    const label = cancelled ? 'Order cancelled' : steps[idx].title;
    if (live.textContent !== label) live.textContent = label;
    return !cancelled && idx < (held ? 1 : steps.length - 1);
  };

  $('[data-order-lines]', root).innerHTML = order.lines.map((l) => `<li><span class="sum__qty">${l.qty}×</span><span><strong>${esc(l.name)}</strong>${l.modifiers?.length ? `<small>${l.modifiers.map((m) => esc(m.name)).join(' · ')}</small>` : ''}</span><span>${money(l.unitPrice * l.qty)}</span></li>`).join('');
  const tot = order.totals;
  $('[data-order-total]', root).textContent = money(tot.total);
  // Show how the total was reached when anything changed it (codes, rewards, collection discount, fees).
  const rows = [
    tot.multibuy && [`${tot.multibuyLabel || 'Multibuy'} (${tot.multibuyPercent}% off)`, -tot.multibuy],
    tot.discount && [`Discount${tot.discountCode ? ` (${tot.discountCode})` : ''}`, -tot.discount],
    tot.reward && [config.ordering.loyaltyReward?.rewardName || 'Reward', -tot.reward],
    tot.collection && [config.ordering.collectionDiscount?.label || 'Collection discount', -tot.collection],
    tot.gift && [`Free: ${tot.gift}`, 0],
    tot.delivery && ['Delivery', tot.delivery],
    tot.service && ['Service fee', tot.service],
    tot.tip && ['Rider tip', tot.tip]
  ].filter(Boolean);
  if (rows.length && tot.subtotal != null) {
    $('[data-order-total]', root).parentElement.insertAdjacentHTML('beforebegin', [[ 'Subtotal', tot.subtotal ], ...rows]
      .map(([k, v]) => `<div${v < 0 || v === 0 ? ' class="is-saving"' : ''}><dt>${esc(k)}</dt><dd>${v < 0 ? `−${money(-v)}` : money(v)}</dd></div>`).join(''));
  }

  let timer;
  const run = () => { clearInterval(timer); if (paint()) timer = setInterval(() => { if (!paint()) clearInterval(timer); }, 1000); };
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-demo]'); if (!b) return;
    const a = b.dataset.demo;
    if (a === 'restart') { cancelled = false; start = Date.now(); held = Boolean(tc.holdAhead && /^\+\d+ /.test(order.time || '')); }
    if (a === 'cancel') cancelled = true;
    if (a === 'day') { held = false; cancelled = false; start = Date.now() - STEP_SECONDS * 2000; }
    if (a === 'delivery' || a === 'collection') { order.mode = a; cancelled = false; start = Date.now(); }
    run();
  });
  run();
}
