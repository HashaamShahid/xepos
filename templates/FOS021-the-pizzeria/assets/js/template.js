// The Pizzeria (FOS021) page wiring: a three-shop pizza takeaway in Bristol.
// Pizza is sold by size, so the template draws every pizza as a photo cut to a true circle and
// scales it against a 16" box: the home page's size dial, the pizza builder (sizes, crusts,
// toppings priced by size, half and half) and the meal deal builder, which adds up what the same
// food costs on its own so every deal shows its saving. Ordering, checkout and tracking are shared.
import { $, $$, esc, money, setLocale, toast } from '../../../../shared/js/format.js';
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
const star = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m12 2 3 6.9 7.5.7-5.7 5 1.7 7.4L12 18.3 5.5 22l1.7-7.4-5.7-5 7.5-.7z"/></svg>';
let config; let menu; let locations = []; let content = {}; let media = [];

/* ---------- small helpers ---------- */
const sizeOf = (id) => menu.sizes.find((s) => s.id === id);
const area = (inches) => Math.PI * (inches / 2) ** 2;
const pizzas = () => menu.products.filter((p) => p.kind === 'pizza');
const pizzaPrice = (p, sizeId) => (p.promoPrice ?? p.price) + sizeOf(sizeId).price;
const lower = (s) => s.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase()); // "Pepperoni" → "pepperoni", "BBQ chicken" stays
const inch = (s) => `${s.inches}"`;
const shop = (id) => locations.find((l) => l.id === id) || null;
const mediaById = (id) => media.find((m) => m.id === id);
const pence = (n) => `${(n * 100).toFixed(1)}p`;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const today = () => Data.londonNow(Data.offerClock().date).day;
const lineSig = (product, selections, notes) => JSON.stringify([product.id, selections, notes]);
const tierName = { classic: 'Classic', favourite: 'Favourite', premium: 'Premium' };

async function boot() {
  config = await Data.getConfig();
  setLocale(config.business.locale, config.business.currency);
  Basket.initBasket(config.templateId);
  [menu, locations, content, media] = await Promise.all([Data.getMenu(), Data.getLocations(), Data.getContent(), Data.getMedia()]);
  applyDays();
  // A deal line should list every pizza, side and drink in it, so none of its choices count as a hidden default.
  for (const d of menu.products) if (d.kind === 'deal') for (const g of d.modifierGroups) for (const o of g.options) delete o.default;
  Basket.reprice(menu.byId);
  // Links can set how the order arrives: order.html?mode=collection&shop=north-street
  const q = new URLSearchParams(location.search);
  if (['delivery', 'collection'].includes(q.get('mode'))) Basket.setContext({ mode: q.get('mode') });
  if (q.get('shop') && shop(q.get('shop'))) Basket.setContext({ ...Basket.deliveryContext(null), mode: 'collection', locationId: q.get('shop') });
  initOfferBar().catch(() => {});
  initNavigation();
  configureOrdering({ renderMedia, menu, config, customModal });
  paintHeader();
  Basket.onChange(paintHeader);
  paintFooter();
  $$('[data-order-chip]').forEach((b) => b.addEventListener('click', () => openWhere()));
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-order-product]');
    if (!b) return;
    e.preventDefault();
    const p = menu.byId[b.dataset.orderProduct];
    if (!p) return;
    if (!p.available) { toast(`${p.name}: ${p.unavailableLabel}`); return; }
    openProductModal(p, { preset: b.dataset.size ? { size: b.dataset.size } : null });
  });
  const run = PAGES[page];
  if (run) await run();
}

/** Deals that only run on some days (Two for Tuesday) can't be added on the others. */
function applyDays() {
  for (const p of menu.products) {
    if (!p.days) continue;
    const on = p.days.includes(today());
    p.available = on;
    if (!on) p.unavailableLabel = p.daysLabel;
  }
}
const nextDay = (days) => { // the next date a day-locked deal runs, as "Tuesday 22 December"
  for (let n = 1; n <= 7; n++) {
    const d = new Date(Data.offerClock().date.getTime() + n * 864e5);
    if (days.includes(Data.londonNow(d).day)) return new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/London' }).format(d);
  }
  return '';
};

/* ---------- pictures: every pizza is a photo cut to a circle ---------- */
function disc(p, { sizes = '240px', cls = '' } = {}) {
  return `<span class="disc ${cls}">${img(p.photo, { sizes, alt: '' })}</span>`;
}
function halfDisc(a, b, { sizes = '320px', cls = '' } = {}) {
  return `<span class="disc disc--half ${cls}"><span class="disc__l">${img(a.photo, { sizes, alt: '' })}</span><span class="disc__r">${img(b.photo, { sizes, alt: '' })}</span></span>`;
}
function dealArt(p, sel = null) {
  const s = sel || defaultSel(p);
  const ids = p.modifierGroups.filter((g) => g.slot === 'pizza').map((g) => Object.keys(s[g.id] || {})[0]);
  return `<span class="dealart dealart--${ids.length}">${ids.map((id) => disc(menu.byId[id], { sizes: '200px' })).join('')}</span>`;
}
function renderMedia(p, art, { large = false } = {}) {
  if (p.kind === 'pizza') return `<span class="pmedia pmedia--pizza">${disc(p, { sizes: large ? '480px' : '260px' })}</span>`;
  if (p.kind === 'half') return `<span class="pmedia pmedia--pizza">${halfDisc(menu.byId.margherita, menu.byId.pepperoni, { sizes: '260px' })}</span>`;
  if (p.kind === 'deal') return `<span class="pmedia pmedia--deal">${dealArt(p)}</span>`;
  return p.photo ? img(p.photo, { sizes: large ? '600px' : '(min-width: 900px) 260px, 45vw' }) : '';
}
const dietBadges = (p) => [
  ...(p.dietary || []).filter((d) => !(d === 'vegetarian' && p.dietary.includes('vegan'))).map((d) => `<span class="diet diet--${d}" title="${esc(menu.dietaryKeys[d])}">${d === 'vegan' ? 'VG' : 'V'}<span class="sr-only"> ${esc(menu.dietaryKeys[d])}</span></span>`),
  p.spicy ? `<span class="chilli" title="Spicy">${'🌶'.repeat(p.spicy)}<span class="sr-only">Spicy level ${p.spicy} of 3</span></span>` : ''
].join('');

/* ---------- header: how the order is getting to you, and the basket total ---------- */
function paintHeader() {
  const c = Basket.getContext();
  const l = shop(c.locationId);
  let mode = 'Delivery or collection?'; let where = 'Choose';
  if (c.mode === 'delivery' && c.postcode) { mode = `Delivery to ${c.postcode}`; where = c.eta ? `${l?.short || ''} · ${c.eta[0]}–${c.eta[1]} min` : (l?.short || ''); }
  else if (c.mode === 'delivery') { mode = 'Delivery'; where = 'Add your postcode'; }
  else if (c.mode === 'collection' && l) { mode = 'Collect · 15% off'; where = l.name; }
  else if (c.mode === 'collection') { mode = 'Collection'; where = 'Choose a shop'; }
  $$('[data-chip-mode]').forEach((el) => { el.textContent = mode; });
  $$('[data-chip-where]').forEach((el) => { el.textContent = where; });
  const lines = Basket.getLines();
  const sub = lines.reduce((s, x) => s + x.unitPrice * x.qty, 0);
  $$('[data-basket-total]').forEach((el) => { el.hidden = !lines.length; el.textContent = money(sub); });
  $$('[data-basket-link]').forEach((el) => el.setAttribute('aria-label', lines.length ? `Basket: ${plural(Basket.count(lines), 'item')}, ${money(sub)}` : 'Basket, empty'));
}

function paintFooter() {
  const ul = $('[data-footer-shops]');
  if (!ul) return;
  ul.innerHTML = locations.map((l) => {
    const s = Data.getOpenStatus(l);
    return `<li><a href="locations.html#${esc(l.id)}"><b>${esc(l.name)}</b> <span>${esc(l.area)}</span></a>
      <span class="status ${s.open ? 'is-open' : 'is-closed'}">${esc(s.label)}</span>
      <a class="ftr__tel" href="tel:${esc(l.telephoneHref)}">${esc(l.telephone)}</a></li>`;
  }).join('');
}

/* ---------- delivery or collection sheet (header chip) ---------- */
function deliveryMessage(res) {
  const z = res.zone;
  return `We deliver to <b>${esc(res.postcode)}</b> from ${esc(res.location.name)} in ${z.etaMin}–${z.etaMax} minutes. Delivery ${money(z.fee)}, free over ${money(config.ordering.freeDeliveryOver)}; minimum order ${money(z.minOrder)}.`;
}
async function checkPostcode(value) {
  const res = await Data.checkDeliveryPostcode(value);
  if (res.ok) Basket.setContext({ mode: 'delivery', ...Basket.deliveryContext(res) });
  return res;
}
const postcodeError = (res) => (res.reason === 'invalid'
  ? `Enter a full UK postcode, for example ${config.ordering.postcodeExample}.`
  : `We don't deliver to ${esc(res.postcode)} yet. You can <a class="link" href="order.html?mode=collection">collect from a shop</a> and save 15%.`);

function openWhere() {
  let d = $('dialog.where-sheet');
  if (!d) {
    d = document.createElement('dialog');
    d.className = 'sheet where-sheet';
    d.setAttribute('aria-labelledby', 'where-title');
    document.body.append(d);
    d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
  }
  const c = Basket.getContext();
  let mode = c.mode || 'delivery';
  const draw = () => {
    d.innerHTML = `<div class="sheet__head"><h2 class="h3" id="where-title">How's it getting to you?</h2><button class="modal__close" type="button" data-close aria-label="Close">×</button></div>
      <div class="sheet__body">
        <div class="seg seg--wide" role="group" aria-label="Order type">
          <button type="button" data-w-mode="delivery" aria-pressed="${mode === 'delivery'}">Delivery</button>
          <button type="button" data-w-mode="collection" aria-pressed="${mode === 'collection'}">Collection · 15% off</button>
        </div>
        ${mode === 'delivery' ? `<form class="where-sheet__form" data-w-form novalidate>
            <label class="label" for="w-pc">Your postcode</label>
            <div class="pcrow"><input class="input" id="w-pc" name="postcode" autocomplete="postal-code" placeholder="e.g. ${esc(config.ordering.postcodeExample)}" value="${esc(c.mode === 'delivery' ? c.postcode || '' : '')}" aria-describedby="w-res"><button class="btn btn--primary" type="submit">Check</button></div>
            <p class="where-sheet__res" id="w-res" data-w-res aria-live="polite">${c.mode === 'delivery' && c.postcode ? 'Delivering here. Change the postcode to check another.' : 'We deliver from the nearest of our three shops.'}</p>
          </form>`
        : `<ul class="shoppick" role="list">${locations.map((l) => {
          const s = Data.getOpenStatus(l);
          return `<li><button type="button" class="shoppick__btn" data-w-shop="${esc(l.id)}" aria-pressed="${c.mode === 'collection' && c.locationId === l.id}">
            <b>${esc(l.name)}</b><span>${esc(l.address[0])}, ${esc(l.area)}</span><span class="status ${s.open ? 'is-open' : 'is-closed'}">${esc(s.label)}</span></button></li>`;
        }).join('')}</ul>`}
        <p class="where-sheet__go"><a class="btn btn--dark btn--block" href="order.html">Go to the menu</a></p>
      </div>`;
  };
  draw();
  d.onclick = async (e) => {
    if (e.target === d || e.target.closest('[data-close]')) { d.close(); return; }
    const m = e.target.closest('[data-w-mode]');
    if (m) { mode = m.dataset.wMode; draw(); return; }
    const s = e.target.closest('[data-w-shop]');
    if (s) {
      Basket.setContext({ ...Basket.deliveryContext(null), mode: 'collection', locationId: s.dataset.wShop });
      toast(`Collecting from ${shop(s.dataset.wShop).name}: 15% off orders over £15`);
      d.close();
    }
  };
  d.onsubmit = async (e) => {
    e.preventDefault();
    const res = await checkPostcode(e.target.postcode.value);
    $('[data-w-res]', d).innerHTML = res.ok ? `<span class="ok">✓ ${deliveryMessage(res)}</span>` : postcodeError(res);
    e.target.classList.toggle('is-invalid', !res.ok);
  };
  d.showModal();
}

/* ---------- the pizza builder ---------- */
function customModal(product, { line, preset }) {
  if (product.kind === 'pizza' || product.kind === 'half') { openBuilder(product, { line, preset }); return true; }
  if (product.kind === 'deal') {
    if (page === 'deals') { selectDeal(product.id, line); return true; }
    location.href = `deals.html?deal=${encodeURIComponent(product.id)}${line ? `&line=${encodeURIComponent(line.id)}` : ''}`;
    return true;
  }
  return false;
}

function openBuilder(product, { line = null, preset = null, seed = null } = {}) {
  let d = $('dialog.pb');
  if (!d) {
    d = document.createElement('dialog');
    d.className = 'modal pb';
    d.setAttribute('aria-labelledby', 'pb-title');
    document.body.append(d);
  }
  // state from the basket line, the preset (a size from the menu board) or the defaults
  const pick = (g, s) => Object.keys(s?.[g] || {})[0];
  const sel0 = line?.selections || seed || {};
  const st = {
    half: product.kind === 'half',
    pid: product.kind === 'half' ? (pick('half-1', sel0) || 'margherita') : product.id,
    right: pick('half-2', sel0) || (product.id === 'pepperoni' ? 'margherita' : 'pepperoni'),
    size: pick('size', sel0) || preset?.size || 's12',
    crust: pick('crust', sel0) || 'classic',
    sauce: pick('sauce', sel0) || null,
    extras: new Set(Object.keys(sel0.extras || {})),
    off: new Set(Object.keys(sel0['leave-off'] || {})),
    qty: line?.qty || 1,
    notes: line?.notes || ''
  };
  const base = () => menu.byId[st.pid];
  const productNow = () => (st.half ? menu.byId['half-half'] : base());
  const selections = () => {
    const s = { size: { [st.size]: 1 }, crust: { [st.crust]: 1 } };
    if (st.half) { s['half-1'] = { [st.pid]: 1 }; s['half-2'] = { [st.right]: 1 }; } else {
      s.sauce = { [st.sauce || base().modifierGroups.find((g) => g.id === 'sauce').options.find((o) => o.default).id]: 1 };
      if (st.off.size) s['leave-off'] = Object.fromEntries([...st.off].map((k) => [k, 1]));
    }
    if (st.extras.size) s.extras = Object.fromEntries([...st.extras].map((k) => [k, 1]));
    return s;
  };
  const group = (id) => productNow().modifierGroups.find((g) => g.id === id);

  const draw = () => {
    const p = productNow(); const b = base(); const size = sizeOf(st.size); const sel = selections();
    const crustG = group('crust'); const extrasG = group('extras');
    if (!crustG.options.find((o) => o.id === st.crust)?.prices?.[st.size] && st.crust !== 'classic' && st.crust !== 'thin') st.crust = 'classic';
    const unit = Basket.unitPrice(p, selections());
    const right = menu.byId[st.right];
    const halfOpts = (cur, other) => pizzas().map((x) => `<option value="${esc(x.id)}"${x.id === cur ? ' selected' : ''}${x.id === other ? ' disabled' : ''}>${esc(x.name)}${x.tier !== 'classic' ? ` (+${money((x.price - 9.99) / 2)})` : ''}</option>`).join('');
    const sauceG = b.modifierGroups.find((g) => g.id === 'sauce');
    const sauce = st.sauce || sauceG.options.find((o) => o.default).id;
    const offG = b.modifierGroups.find((g) => g.id === 'leave-off');
    const allergens = [...new Set([...(b.allergens || []), ...(st.half ? right.allergens || [] : [])])].map((a) => menu.allergenKeys[a]).join(', ');
    d.innerHTML = `
      <button class="modal__close" type="button" aria-label="Close" data-close>×</button>
      <div class="pb__scroll">
        <div class="pb__stage">
          <div class="stage stage--sm">
            ${[16, 14, 12, 10].map((n) => `<span class="stage__ring${n === size.inches ? ' is-on' : ''}" style="--in:${n}"><i>${n}"</i></span>`).join('')}
            <span class="stage__pizza" style="--in:${size.inches}">${st.half ? halfDisc(b, right, { sizes: '480px' }) : disc(b, { sizes: '480px' })}</span>
          </div>
          <p class="pb__facts"><b>${esc(size.name)}</b> · ${size.slices} slices · feeds ${esc(size.feeds)} · ${Math.round(area(size.inches))} sq in</p>
        </div>
        <div class="pb__body">
          <p class="pb__tier">${st.half ? 'Half and half · you pay half of each' : `${tierName[b.tier]}${dietBadges(b) ? ` · ${dietBadges(b)}` : ''}`}</p>
          <h2 class="pb__title" id="pb-title">${st.half ? `Half ${esc(lower(b.name))}, half ${esc(lower(right.name))}` : esc(b.name)}</h2>
          <p class="pb__desc">${st.half ? `${esc(b.description)} / ${esc(right.description)}` : esc(b.description)}</p>
          <label class="switch"><input type="checkbox" data-pb-half ${st.half ? 'checked' : ''}><span class="switch__ui" aria-hidden="true"></span><span>Make it half and half</span></label>
          ${st.half ? `<div class="pb__halves">
              <label class="field"><span>Left half</span><select class="select" data-pb-left>${halfOpts(st.pid, st.right)}</select></label>
              <label class="field"><span>Right half</span><select class="select" data-pb-right>${halfOpts(st.right, st.pid)}</select></label></div>` : ''}
          <fieldset class="pbg"><legend>Size</legend>
            <div class="sizes">${menu.sizes.map((s) => {
              const pr = Basket.unitPrice(p, { ...sel, size: { [s.id]: 1 } });
              return `<button type="button" class="sizebtn" data-pb-size="${s.id}" aria-pressed="${s.id === st.size}"><b>${inch(s)}</b><span>${money(pr)}</span><small>${s.slices} slices</small></button>`;
            }).join('')}</div>
            <p class="pb__value">${pence(pizzaPrice(st.half ? menu.byId['half-half'] : b, st.size) / area(size.inches))} per square inch${st.size !== 's10' ? `, against ${pence(pizzaPrice(st.half ? menu.byId['half-half'] : b, 's10') / area(10))} for a 10"` : ''}.</p>
          </fieldset>
          <fieldset class="pbg"><legend>Crust</legend><div class="chips">${crustG.options.map((o) => {
            const ok = !o.sizes || o.sizes.includes(st.size);
            const pr = Basket.optionPrice(crustG, o, sel);
            return `<button type="button" class="chip" data-pb-crust="${o.id}" aria-pressed="${o.id === st.crust}"${ok ? '' : ' disabled'}>${esc(o.short)}${pr ? ` <small>+${money(pr)}</small>` : ''}</button>`;
          }).join('')}</div>${crustG.options.filter((o) => o.note && (o.id === st.crust || (o.sizes && !o.sizes.includes(st.size)))).map((o) => `<p class="pbg__note">${esc(o.short)}: ${esc(o.note)}.</p>`).join('')}</fieldset>
          ${st.half ? '' : `<fieldset class="pbg"><legend>Base</legend><div class="chips">${sauceG.options.map((o) => `<button type="button" class="chip" data-pb-sauce="${o.id}" aria-pressed="${o.id === sauce}">${esc(o.name.replace(' base', ''))}</button>`).join('')}</div></fieldset>`}
          <fieldset class="pbg"><legend>Add toppings <small>${st.extras.size} of 8 · ${money(Basket.optionPrice(extrasG, extrasG.options[0], sel))} each on a ${inch(size)}, more for premium</small></legend>
            <div class="chips">${extrasG.options.map((o) => `<button type="button" class="chip" data-pb-extra="${o.id}" aria-pressed="${st.extras.has(o.id)}"${!st.extras.has(o.id) && st.extras.size >= 8 ? ' disabled' : ''}>${esc(o.name)} <small>+${money(Basket.optionPrice(extrasG, o, sel))}</small></button>`).join('')}</div></fieldset>
          ${!st.half && offG ? `<fieldset class="pbg"><legend>Leave off</legend><div class="chips">${offG.options.map((o) => `<button type="button" class="chip chip--off" data-pb-off="${o.id}" aria-pressed="${st.off.has(o.id)}">No ${esc(o.name)}</button>`).join('')}</div></fieldset>` : ''}
          <details class="pmodal__allergens"><summary>Allergens and calories</summary><p>Contains: ${esc(allergens)}. Toppings may add more. About ${Math.round((b.calories || 800) * area(size.inches) / area(10) / 10) * 10} kcal for the whole pizza, before extras. Sample data: always check with the shop.</p></details>
          <label class="field pmodal__notes"><span>Anything else? <small class="muted">(optional)</small></span>
            <textarea class="textarea" name="notes" maxlength="140" rows="2" placeholder="E.g. well done, cut into squares" data-pb-notes>${esc(st.notes)}</textarea>
            <small class="field__hint">We can't take allergy requests here. Please call the shop.</small></label>
        </div>
      </div>
      <div class="pmodal__foot">
        <div class="stepper" role="group" aria-label="Quantity"><button type="button" data-pb-qty="-1" aria-label="Decrease quantity"${st.qty <= 1 ? ' disabled' : ''}>−</button><output aria-live="polite">${st.qty}</output><button type="button" data-pb-qty="1" aria-label="Increase quantity">+</button></div>
        <button class="btn btn--primary pmodal__add" type="button" data-pb-add><span>${line ? 'Update basket' : `Add ${st.qty} to basket`}</span><span>${money(unit * st.qty)}</span></button>
      </div>`;
  };
  const keepScroll = (fn) => { const sc = $('.pb__scroll', d); const y = sc?.scrollTop || 0; fn(); const n = $('.pb__scroll', d); if (n) n.scrollTop = y; };
  d.onclick = (e) => {
    if (e.target === d || e.target.closest('[data-close]')) { d.close(); return; }
    const t = (sel) => e.target.closest(sel);
    let hit = true;
    if (t('[data-pb-size]')) {
      st.size = t('[data-pb-size]').dataset.pbSize;
      const c = group('crust').options.find((o) => o.id === st.crust);
      if (c.sizes && !c.sizes.includes(st.size)) { st.crust = 'classic'; toast(`${c.short} comes in 10" and 12" only, so we've switched to classic`); }
    } else if (t('[data-pb-crust]')) st.crust = t('[data-pb-crust]').dataset.pbCrust;
    else if (t('[data-pb-sauce]')) st.sauce = t('[data-pb-sauce]').dataset.pbSauce;
    else if (t('[data-pb-extra]')) { const k = t('[data-pb-extra]').dataset.pbExtra; st.extras.has(k) ? st.extras.delete(k) : st.extras.add(k); }
    else if (t('[data-pb-off]')) { const k = t('[data-pb-off]').dataset.pbOff; st.off.has(k) ? st.off.delete(k) : st.off.add(k); }
    else if (t('[data-pb-qty]')) st.qty = Math.max(1, Math.min(20, st.qty + Number(t('[data-pb-qty]').dataset.pbQty)));
    else if (t('[data-pb-add]')) { add(); return; }
    else hit = false;
    if (hit) {
      const focusSel = e.target.closest('button')?.dataset; const key = focusSel && Object.keys(focusSel)[0];
      keepScroll(draw);
      if (key) $(`[data-${key.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}="${focusSel[key]}"]`, d)?.focus();
    }
  };
  d.onchange = (e) => {
    if (e.target.matches('[data-pb-half]')) {
      st.half = e.target.checked;
      if (st.half && st.right === st.pid) st.right = st.pid === 'pepperoni' ? 'margherita' : 'pepperoni';
      keepScroll(draw); $('[data-pb-half]', d).focus(); return;
    }
    if (e.target.matches('[data-pb-left]')) { st.pid = e.target.value; st.off.clear(); st.sauce = null; keepScroll(draw); $('[data-pb-left]', d).focus(); return; }
    if (e.target.matches('[data-pb-right]')) { st.right = e.target.value; keepScroll(draw); $('[data-pb-right]', d).focus(); }
  };
  d.oninput = (e) => { if (e.target.matches('[data-pb-notes]')) st.notes = e.target.value; };
  const add = () => {
    const p = productNow(); const sel = selections(); const notes = st.notes.trim();
    if (line && line.productId === p.id) {
      Basket.updateLine(line.id, { selections: sel, notes, qty: st.qty, unitPrice: Basket.unitPrice(p, sel), modifiers: Basket.describeSelections(p, sel), sig: lineSig(p, sel, notes) });
      toast('Basket updated');
    } else {
      if (line) Basket.removeLine(line.id);
      Basket.addLine(p, sel, st.qty, notes);
      toast(`${st.qty} × ${st.half ? 'half and half' : p.name} (${inch(sizeOf(st.size))}) added`);
    }
    d.close();
  };
  draw();
  d.showModal();
  $('.pb__scroll', d).scrollTop = 0;
}

/* ---------- meal deals: what the same food costs on its own ---------- */
const SIDE_PRODUCT = { 'garlic-bread': ['garlic-bread'], 'dough-balls': ['dough-balls'], wedges: ['wedges'], 'cheesy-garlic': ['cheesy-garlic'], wings: ['wings'] };
function aLaCarte(deal, sel) {
  let total = 0;
  for (const g of deal.modifierGroups) {
    const chosen = sel[g.id] || {};
    for (const [id, q] of Object.entries(chosen)) {
      if (g.slot === 'pizza') total += pizzaPrice(menu.byId[id], g.size) * q;
      else if (g.slot === 'side') total += menu.byId[SIDE_PRODUCT[id][0]].price * q;
      else if (g.slot === 'dip') total += menu.byId.dip.price * q;
      else if (g.slot === 'drink') total += menu.byId[g.drink].price * q;
    }
  }
  return Math.round(total * 100) / 100;
}
function defaultSel(deal) {
  const sel = {};
  for (const g of deal.modifierGroups) {
    if (g.selectionType === 'quantity') sel[g.id] = { [g.options[0].id]: g.maxSelections };
    else if (g.slot === 'pizza') { // start every deal at its own price: free pizzas, no repeats
      const taken = Object.values(sel).flatMap((v) => Object.keys(v));
      const o = [g.options.find((x) => x.default), ...g.options].find((x) => x && !x.price && !taken.includes(x.id)) || g.options[0];
      sel[g.id] = { [o.id]: 1 };
    } else { const o = g.options.find((x) => x.default) || g.options[0]; sel[g.id] = { [o.id]: 1 }; }
  }
  return sel;
}
/** The smallest saving a deal gives: classic pizzas and the cheapest side, dip and drink. */
function minSaving(deal) {
  const sel = {};
  for (const g of deal.modifierGroups) {
    const cheapest = (ids) => ids.sort((a, b) => a.v - b.v)[0].id;
    if (g.slot === 'pizza') sel[g.id] = { [cheapest(g.options.map((o) => ({ id: o.id, v: pizzaPrice(menu.byId[o.id], g.size) - o.price })))]: 1 };
    else if (g.slot === 'side') { const id = cheapest(g.options.map((o) => ({ id: o.id, v: menu.byId[SIDE_PRODUCT[o.id][0]].price - (o.price || 0) }))); sel[g.id] = { [id]: g.selectionType === 'quantity' ? g.maxSelections : 1 }; }
    else sel[g.id] = { [g.options[0].id]: g.selectionType === 'quantity' ? g.maxSelections : 1 };
  }
  return Math.round((aLaCarte(deal, sel) - Basket.unitPrice(deal, sel)) * 100) / 100;
}
const deals = () => menu.products.filter((p) => p.kind === 'deal');
function dealIncludes(deal) {
  const size = sizeOf(deal.dealSize);
  const bits = [`${deal.pizzas} × ${inch(size)} ${deal.pizzas > 1 ? 'pizzas' : 'pizza'}`];
  for (const g of deal.modifierGroups) {
    const n = g.selectionType === 'quantity' ? g.maxSelections : 1;
    if (g.slot === 'side') bits.push(plural(n, 'side'));
    if (g.slot === 'dip') bits.push(plural(n, 'dip'));
    if (g.slot === 'drink') bits.push(g.drink === 'can' ? 'a can' : 'a 1.25 litre bottle');
  }
  return bits;
}
function ticket(deal) {
  const save = minSaving(deal);
  const off = !deal.available;
  return `<article class="dticket${off ? ' is-off' : ''}">
    <div class="dticket__art">${dealArt(deal)}</div>
    <div class="dticket__body">
      <p class="dticket__feeds">${esc((deal.labels || [])[0] || '')}</p>
      <h3 class="dticket__name">${esc(deal.name)}</h3>
      <p class="dticket__inc">${dealIncludes(deal).map(esc).join(' · ')}</p>
      <p class="dticket__price"><b>${money(deal.price)}</b><span class="burst">Save ${money(save)}+</span></p>
      ${off ? `<p class="dticket__off">${esc(deal.daysLabel)} · back ${esc(nextDay(deal.days))}</p>` : ''}
      <a class="btn ${off ? 'btn--ghost' : 'btn--primary'} btn--block" href="deals.html?deal=${esc(deal.id)}">${off ? 'See the deal' : 'Build this deal'}</a>
    </div>
  </article>`;
}

let selectDeal = () => {};

/* ---------- pages ---------- */
const PAGES = {
  async home() {
    // the size dial
    const picks = ['pepperoni', 'margherita', 'meat-feast', 'veg-supreme'].map((id) => menu.byId[id]);
    const st = { pid: 'pepperoni', size: 's14' };
    $('[data-dial-pizzas]').innerHTML = picks.map((p) => `<button type="button" class="discpick__btn" data-dial-pizza="${p.id}" aria-pressed="${p.id === st.pid}">${disc(p, { sizes: '64px' })}<span>${esc(p.name)}</span></button>`).join('');
    $('[data-dial-sizes]').innerHTML = menu.sizes.map((s) => `<button type="button" role="radio" class="dialsize" data-dial-size="${s.id}" aria-checked="${s.id === st.size}"><b>${s.inches}"</b><span>${esc(s.name.split(' ').slice(1).join(' '))}</span></button>`).join('');
    const paint = () => {
      const p = menu.byId[st.pid]; const s = sizeOf(st.size); const price = pizzaPrice(p, st.size);
      $('[data-dial-disc]').innerHTML = disc(p, { sizes: '(min-width: 900px) 520px, 90vw', cls: 'disc--hero' });
      $('[data-dial-disc]').style.setProperty('--in', s.inches);
      $$('[data-dial-stage] .stage__ring').forEach((r) => r.classList.toggle('is-on', Number(r.style.getPropertyValue('--in')) === s.inches));
      $$('[data-dial-pizza]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.dialPizza === st.pid)));
      $$('[data-dial-size]').forEach((b) => { const on = b.dataset.dialSize === st.size; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; });
      $('[data-dial-price]').textContent = money(price);
      $('[data-dial-name]').textContent = `${s.name} ${lower(p.name)}`;
      const a = area(s.inches); const a10 = area(10);
      $('[data-dial-area]').textContent = `${Math.round(a)} sq in${s.inches > 10 ? ` (${(a / a10).toFixed(2).replace(/0$/, '')} × a 10")` : ''}`;
      $('[data-dial-slices]').textContent = s.slices;
      $('[data-dial-feeds]').textContent = s.feeds;
      const rows = menu.sizes.map((x) => ({ x, v: pizzaPrice(p, x.id) / area(x.inches) }));
      const max = Math.max(...rows.map((r) => r.v));
      $('[data-dial-ppsi]').innerHTML = `<p class="ppsi__h">Price per square inch</p>${rows.map(({ x, v }) => `<div class="ppsi__row${x.id === st.size ? ' is-on' : ''}"><span>${x.inches}"</span><i style="--w:${(v / max * 100).toFixed(1)}%"></i><b>${pence(v)}</b></div>`).join('')}`;
      $('[data-dial-order]').textContent = `Order a ${inch(s)} ${lower(p.name)} · ${money(price)}`;
    };
    $('[data-dial-pizzas]').addEventListener('click', (e) => { const b = e.target.closest('[data-dial-pizza]'); if (b) { st.pid = b.dataset.dialPizza; paint(); } });
    const sizes = $('[data-dial-sizes]');
    sizes.addEventListener('click', (e) => { const b = e.target.closest('[data-dial-size]'); if (b) { st.size = b.dataset.dialSize; paint(); } });
    sizes.addEventListener('keydown', (e) => { // radio group: arrow keys move the choice
      const i = menu.sizes.findIndex((s) => s.id === st.size);
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      st.size = menu.sizes[(i + step + menu.sizes.length) % menu.sizes.length].id;
      paint(); $(`[data-dial-size="${st.size}"]`).focus();
    });
    $('[data-dial-order]').addEventListener('click', () => openBuilder(menu.byId[st.pid], { preset: { size: st.size } }));
    paint();

    // delivery check
    const wf = $('[data-where-form]');
    wf.addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await checkPostcode(wf.postcode.value);
      wf.classList.toggle('is-invalid', !res.ok);
      $('[data-where-result]').innerHTML = res.ok ? `<span class="ok">✓ ${deliveryMessage(res)}</span> <a class="link" href="order.html">Start your order</a>` : postcodeError(res);
    });
    const c = Basket.getContext();
    if (c.mode === 'delivery' && c.postcode) wf.postcode.value = c.postcode;

    $('[data-home-deals]').innerHTML = deals().map(ticket).join('');
    $('[data-home-pizzas]').innerHTML = ['pepperoni', 'margherita', 'meat-feast', 'bbq-chicken', 'veg-supreme', 'hot-honey'].map((id) => {
      const p = menu.byId[id];
      return `<article class="dcard">
        <button type="button" class="dcard__disc" data-order-product="${p.id}" tabindex="-1" aria-hidden="true">${disc(p, { sizes: '(min-width: 900px) 220px, 40vw' })}</button>
        <div class="dcard__body">
          <h3 class="dcard__name">${esc(p.name)} ${dietBadges(p)}</h3>
          <p class="dcard__desc">${esc(p.description)}</p>
          <p class="dcard__foot"><span>10" from <b>${money(p.price)}</b></span><button type="button" class="btn btn--sm btn--primary" data-order-product="${p.id}" aria-label="Choose a size for ${esc(p.name)}">Choose size</button></p>
        </div></article>`;
    }).join('');

    // half and half
    const pairs = [['pepperoni', 'margherita'], ['scorcher', 'veg-supreme'], ['hot-honey', 'four-cheese']];
    let pair = 0;
    const paintHalf = () => {
      const [a, b] = pairs[pair].map((id) => menu.byId[id]);
      $('[data-half-art]').innerHTML = halfDisc(a, b, { sizes: '(min-width: 900px) 440px, 80vw', cls: 'disc--hero' });
      $('[data-half-swap]').innerHTML = `<p class="small muted">Try a pair:</p><div class="chips">${pairs.map((pp, i) => `<button type="button" class="chip" data-pair="${i}" aria-pressed="${i === pair}">${pp.map((id) => esc(menu.byId[id].name)).join(' + ')}</button>`).join('')}</div>`;
    };
    $('[data-half-swap]').addEventListener('click', (e) => { const b = e.target.closest('[data-pair]'); if (b) { pair = Number(b.dataset.pair); paintHalf(); } });
    $('[data-half-order]').addEventListener('click', () => openHalf(pairs[pair]));
    paintHalf();

    paintStats();
    $('[data-home-shops]').innerHTML = locations.map((l) => shopCard(l, { compact: true })).join('');
    $('[data-reviews]').innerHTML = content.reviews.slice(0, 3).map(reviewCard).join('');
  },

  async menu() {
    $('[data-size-key]').innerHTML = menu.sizes.map((s) => `<li><span class="sizekey__dot" style="--in:${s.inches}" aria-hidden="true"></span><b>${inch(s)}</b> ${esc(s.name.split(' ').slice(1).join(' '))}<small>${s.slices} slices · feeds ${esc(s.feeds)}</small></li>`).join('');
    const body = $('[data-board] tbody');
    const row = (p) => `<tr data-row="${p.id}">
      <th scope="row"><span class="brow">${disc(p, { sizes: '72px', cls: 'disc--sm' })}<span><span class="brow__name">${esc(p.name)} ${dietBadges(p)}${(p.labels || []).map((l) => ` <span class="badge badge--brand">${esc(l)}</span>`).join('')}</span><span class="brow__desc">${esc(p.description)}</span></span></span></th>
      ${menu.sizes.map((s) => `<td data-label='${inch(s)}'><button type="button" class="pricebtn" data-order-product="${p.id}" data-size="${s.id}" aria-label="${esc(p.name)}, ${esc(s.name)}, ${money(pizzaPrice(p, s.id))}">${money(pizzaPrice(p, s.id))}</button></td>`).join('')}</tr>`;
    const draw = (filter) => {
      const keep = (p) => filter === 'all' || (filter === 'vegetarian' && p.dietary.includes('vegetarian')) || (filter === 'vegan' && p.dietary.includes('vegan'))
        || (filter === 'spicy' && p.spicy) || (filter === 'meat' && !p.dietary.includes('vegetarian'));
      let html = '';
      for (const t of menu.tiers) {
        const list = pizzas().filter((p) => p.tier === t.id && keep(p));
        if (list.length) html += `<tr class="board__tier"><th colspan="5" scope="rowgroup">${esc(t.name)} <small>10" ${money(t.price)} · 12" ${money(t.price + 3)} · 14" ${money(t.price + 5)} · 16" ${money(t.price + 7.5)}</small></th></tr>${list.map(row).join('')}`;
      }
      if (filter === 'all') {
        const h = menu.byId['half-half'];
        html += `<tr class="board__tier"><th colspan="5" scope="rowgroup">Half and half <small>the classic price, plus half of each half's upgrade</small></th></tr>
          <tr data-row="half-half"><th scope="row"><span class="brow">${halfDisc(menu.byId.margherita, menu.byId.pepperoni, { sizes: '72px', cls: 'disc--sm' })}<span><span class="brow__name">${esc(h.name)}</span><span class="brow__desc">${esc(h.description)}</span></span></span></th>
          ${menu.sizes.map((s) => `<td data-label='${inch(s)}'><button type="button" class="pricebtn" data-order-product="half-half" data-size="${s.id}" aria-label="Half and half, ${esc(s.name)}, from ${money(pizzaPrice(h, s.id))}"><small>from</small> ${money(pizzaPrice(h, s.id))}</button></td>`).join('')}</tr>`;
      }
      body.innerHTML = html;
      $('[data-board-empty]').hidden = Boolean(html);
    };
    $('[data-menu-filters]').addEventListener('click', (e) => {
      const b = e.target.closest('[data-filter]');
      if (!b) return;
      $$('[data-filter]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      draw(b.dataset.filter);
    });
    draw('all');

    const crustG = menu.byId.margherita.modifierGroups.find((g) => g.id === 'crust');
    const head = `<thead><tr><th scope="col"></th>${menu.sizes.map((s) => `<th scope="col">${inch(s)}</th>`).join('')}</tr></thead>`;
    $('[data-crust-table]').insertAdjacentHTML('beforeend', `${head.replace('<th scope="col"></th>', '<th scope="col">Crust</th>')}<tbody>${crustG.options.map((o) => `<tr><th scope="row">${esc(o.name)}</th>${menu.sizes.map((s) => {
      const v = o.prices ? o.prices[s.id] : 0;
      return `<td>${v == null ? '<span class="muted">n/a</span>' : v ? `+${money(v)}` : 'Free'}</td>`;
    }).join('')}</tr>`).join('')}</tbody>`);
    const extrasG = menu.byId.margherita.modifierGroups.find((g) => g.id === 'extras');
    const kinds = [['Toppings', extrasG.options.find((o) => o.id === 'mushrooms')], ['Premium toppings', extrasG.options.find((o) => o.id === 'chicken')], ['Hot honey drizzle', extrasG.options.find((o) => o.id === 'hot-honey')]];
    $('[data-topping-table]').insertAdjacentHTML('beforeend', `${head.replace('<th scope="col"></th>', '<th scope="col">Each extra</th>')}<tbody>${kinds.map(([n, o]) => `<tr><th scope="row">${n}</th>${menu.sizes.map((s) => `<td>+${money(o.prices[s.id])}</td>`).join('')}</tr>`).join('')}</tbody>`);
    const prem = extrasG.options.filter((o) => o.prices.s10 > 1 && o.id !== 'hot-honey');
    $('[data-topping-list]').textContent = `Toppings: ${extrasG.options.filter((o) => !prem.includes(o) && o.id !== 'hot-honey').map((o) => lower(o.name)).join(', ')}. Premium: ${prem.map((o) => lower(o.name)).join(', ')}. Up to eight extras on any pizza.`;

    $('[data-other-menus]').innerHTML = ['sides', 'dips', 'desserts', 'drinks'].map((cid) => {
      const c = menu.categories.find((x) => x.id === cid);
      const items = menu.products.filter((p) => p.categoryId === cid);
      return `<section class="omenu" aria-labelledby="om-${cid}"><h2 class="h3" id="om-${cid}">${esc(c.name)}</h2><p class="muted small">${esc(c.blurb)}</p>
        <ul class="omenu__list" role="list">${items.map((p) => `<li class="oitem">
          <span class="oitem__img">${img(p.photo, { sizes: '96px', alt: '' })}</span>
          <span class="oitem__text"><b>${esc(p.name)}</b> ${dietBadges(p)}<span>${esc(p.description)}</span></span>
          <span class="oitem__price">${money(p.price)}</span>
          <button type="button" class="btn btn--sm btn--ghost" data-order-product="${p.id}" aria-label="Add ${esc(p.name)}">Add</button></li>`).join('')}</ul></section>`;
    }).join('');

    const used = Object.keys(menu.allergenKeys).filter((k) => menu.products.some((p) => p.kind !== 'deal' && (p.allergens || []).includes(k)));
    $('[data-allergen-table]').innerHTML = `<table class="dtable allergen-table"><caption class="sr-only">Allergens in each item (sample data). Allergens that appear in nothing on the menu are left out.</caption>
      <thead><tr><th scope="col">Item</th>${used.map((k) => `<th scope="col"><span>${esc(menu.allergenKeys[k])}</span></th>`).join('')}</tr></thead>
      <tbody>${menu.categories.filter((c) => c.id !== 'deals').map((c) => `<tr class="allergen-table__cat"><th scope="rowgroup" colspan="${used.length + 1}">${esc(c.name)}</th></tr>${menu.products.filter((p) => p.categoryId === c.id).map((p) => `<tr><th scope="row">${esc(p.name)}</th>${used.map((k) => ((p.allergens || []).includes(k) ? `<td class="has"><span aria-hidden="true">●</span><span class="sr-only">Contains ${esc(menu.allergenKeys[k])}</span></td>` : '<td><span class="sr-only">No</span></td>')).join('')}</tr>`).join('')}`).join('')}</tbody></table>
      <p class="small muted" style="margin-top:10px">Not listed because nothing on the menu contains them: ${Object.keys(menu.allergenKeys).filter((k) => !used.includes(k)).map((k) => lower(menu.allergenKeys[k])).join(', ')}.</p>`;
  },

  async order() {
    await initOrderPage(document);
    const first = $('select[name="location"] option[value=""]');
    if (first) first.textContent = 'Choose a shop';
    if (location.hash === '#basket') $('[data-basket-bar]')?.click();
  },

  async deals() {
    const list = deals();
    const q = new URLSearchParams(location.search);
    const st = { id: list.find((d) => d.id === q.get('deal'))?.id || (list.find((d) => d.id === 'deal-two')?.id), sel: {}, qty: 1, line: null };
    const tabs = $('[data-deal-tabs]');
    tabs.innerHTML = list.map((dl) => `<button type="button" role="tab" class="dealtab" id="tab-${dl.id}" data-deal-tab="${dl.id}" aria-controls="deal-panel" aria-selected="false"><b>${esc(dl.name)}</b><span>${money(dl.price)} · ${esc((dl.labels || [])[0] || '')}</span></button>`).join('');
    const builder = $('[data-deal-builder]');
    builder.id = 'deal-panel'; builder.setAttribute('role', 'tabpanel');
    const deal = () => menu.byId[st.id];

    const slotRow = (g) => {
      const chosen = st.sel[g.id] || {};
      if (g.slot === 'pizza') {
        const id = Object.keys(chosen)[0]; const p = menu.byId[id]; const o = g.options.find((x) => x.id === id);
        return `<li class="slot slot--pizza"><span class="slot__disc">${disc(p, { sizes: '64px' })}</span>
          <span class="slot__text"><small>${esc(g.name)} · ${inch(sizeOf(g.size))}</small><b>${esc(p.name)}</b>${o.price ? `<span class="slot__up">+${money(o.price)}</span>` : ''}</span>
          <button type="button" class="btn btn--sm btn--ghost" data-slot-open="${g.id}" aria-label="Change ${esc(g.name.toLowerCase())}, now ${esc(p.name)}">Change</button></li>`;
      }
      if (g.selectionType === 'quantity') {
        const n = Object.values(chosen).reduce((a, b) => a + b, 0);
        return `<li class="slot"><fieldset class="slot__set"><legend><b>${esc(g.name)}</b> <small>${n} of ${g.maxSelections} chosen</small></legend>
          <div class="qtyopts">${g.options.map((o) => `<div class="qtyopt"><span>${esc(o.name)}${o.price ? ` <small>+${money(o.price)}</small>` : ''}</span>
            <div class="stepper stepper--sm" role="group" aria-label="${esc(o.name)}"><button type="button" data-q-group="${g.id}" data-q-opt="${o.id}" data-q="-1" aria-label="Fewer ${esc(o.name)}"${(chosen[o.id] || 0) ? '' : ' disabled'}>−</button><output>${chosen[o.id] || 0}</output><button type="button" data-q-group="${g.id}" data-q-opt="${o.id}" data-q="1" aria-label="More ${esc(o.name)}"${n >= g.maxSelections ? ' disabled' : ''}>+</button></div></div>`).join('')}</div></fieldset></li>`;
      }
      return `<li class="slot"><fieldset class="slot__set"><legend><b>${esc(g.name)}</b></legend><div class="chips">${g.options.map((o) => `<button type="button" class="chip" data-pick-group="${g.id}" data-pick="${o.id}" aria-pressed="${Boolean(chosen[o.id])}">${esc(o.name)}${o.price ? ` <small>+${money(o.price)}</small>` : ''}</button>`).join('')}</div></fieldset></li>`;
    };

    const paint = () => {
      const dl = deal();
      $$('[data-deal-tab]').forEach((t) => { const on = t.dataset.dealTab === st.id; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; });
      builder.setAttribute('aria-labelledby', `tab-${st.id}`);
      const pizzasIn = dl.modifierGroups.filter((g) => g.slot === 'pizza').map((g) => menu.byId[Object.keys(st.sel[g.id])[0]]);
      $('[data-deal-box]').innerHTML = `<span class="box__lid">${esc(dl.name)}</span><span class="box__discs box__discs--${pizzasIn.length}">${pizzasIn.map((p) => disc(p, { sizes: '(min-width: 900px) 260px, 40vw' })).join('')}</span>
        <span class="box__extras">${dealIncludes(dl).slice(1).map((b) => `<span>${esc(b)}</span>`).join('')}</span>`;
      $('[data-deal-when]').textContent = dl.days ? dl.daysLabel : (dl.labels || [])[0] || '';
      $('[data-deal-name]').textContent = dl.name;
      $('[data-deal-desc]').textContent = dl.description;
      const closed = $('[data-deal-closed]');
      closed.hidden = dl.available;
      if (!dl.available) closed.textContent = `${dl.name} runs on Tuesdays only. It's back on ${nextDay(dl.days)}. You can still look at what's in it.`;
      $('[data-deal-slots]').innerHTML = dl.modifierGroups.map(slotRow).join('');
      const v = Basket.validateSelections(dl, st.sel);
      const unit = Basket.unitPrice(dl, st.sel); const alone = aLaCarte(dl, st.sel);
      const save = Math.max(0, alone - unit);
      $('[data-deal-saving]').innerHTML = `<div class="saving__bars" aria-hidden="true"><span class="saving__alone" style="--w:100%"><i>${money(alone)}</i></span><span class="saving__deal" style="--w:${(unit / alone * 100).toFixed(1)}%"><i>${money(unit)}</i></span></div>
        <dl class="saving__dl"><div><dt>On their own</dt><dd>${money(alone)}</dd></div><div><dt>As a deal</dt><dd>${money(unit)}</dd></div><div class="saving__you"><dt>You save</dt><dd>${money(save)}</dd></div></dl>`;
      const add = $('[data-deal-add]');
      add.disabled = !dl.available || !v.ok;
      add.textContent = !dl.available ? `Back ${nextDay(dl.days)}` : !v.ok ? Object.values(v.errors)[0] : `${st.line ? 'Update basket' : `Add ${st.qty} to basket`} · ${money(unit * st.qty)}`;
      $('[data-deal-qty-out]').textContent = st.qty;
      $('[data-deal-qty="-1"]').disabled = st.qty <= 1;
    };
    selectDeal = (id, line = null) => {
      st.id = id; st.line = line || null; st.qty = line?.qty || 1;
      st.sel = line ? structuredClone(line.selections) : defaultSel(menu.byId[id]);
      paint();
      const u = new URL(location.href); u.searchParams.set('deal', id); if (!line) u.searchParams.delete('line'); history.replaceState(null, '', u);
    };
    tabs.addEventListener('click', (e) => { const t = e.target.closest('[data-deal-tab]'); if (t) selectDeal(t.dataset.dealTab); });
    tabs.addEventListener('keydown', (e) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!step) return;
      const i = list.findIndex((dl) => dl.id === st.id);
      const next = list[(i + step + list.length) % list.length].id;
      selectDeal(next); $(`[data-deal-tab="${next}"]`).focus();
    });
    builder.addEventListener('click', (e) => {
      const pk = e.target.closest('[data-pick]');
      if (pk) { st.sel[pk.dataset.pickGroup] = { [pk.dataset.pick]: 1 }; paint(); $(`[data-pick-group="${pk.dataset.pickGroup}"][data-pick="${pk.dataset.pick}"]`)?.focus(); return; }
      const qb = e.target.closest('[data-q]');
      if (qb) {
        const g = qb.dataset.qGroup; const o = qb.dataset.qOpt;
        st.sel[g] = { ...(st.sel[g] || {}) }; st.sel[g][o] = Math.max(0, (st.sel[g][o] || 0) + Number(qb.dataset.q)); if (!st.sel[g][o]) delete st.sel[g][o];
        paint(); $(`[data-q-group="${g}"][data-q-opt="${o}"][data-q="${qb.dataset.q}"]`)?.focus(); return;
      }
      const so = e.target.closest('[data-slot-open]');
      if (so) { openSlot(so.dataset.slotOpen); return; }
      const qq = e.target.closest('[data-deal-qty]');
      if (qq) { st.qty = Math.max(1, Math.min(10, st.qty + Number(qq.dataset.dealQty))); paint(); return; }
      if (e.target.closest('[data-deal-add]')) {
        const dl = deal(); const sel = Object.fromEntries(Object.entries(st.sel).filter(([, v]) => Object.keys(v).length));
        if (st.line && Basket.getLines().some((l) => l.id === st.line.id)) {
          Basket.updateLine(st.line.id, { selections: sel, qty: st.qty, unitPrice: Basket.unitPrice(dl, sel), modifiers: Basket.describeSelections(dl, sel), sig: lineSig(dl, sel, '') });
          toast('Basket updated');
        } else {
          Basket.addLine(dl, sel, st.qty);
          toast(`${dl.name} added. You saved ${money(Math.max(0, aLaCarte(dl, sel) - Basket.unitPrice(dl, sel)) * st.qty)}`);
        }
        selectDeal(dl.id);
      }
    });
    const dlg = $('[data-slot-dialog]');
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg || e.target.closest('[data-close]')) { dlg.close(); return; }
      const b = e.target.closest('[data-slot-pick]');
      if (b) { st.sel[dlg.dataset.group] = { [b.dataset.slotPick]: 1 }; dlg.close(); paint(); $(`[data-slot-open="${dlg.dataset.group}"]`)?.focus(); }
    });
    const openSlot = (gid) => {
      const g = deal().modifierGroups.find((x) => x.id === gid);
      const cur = Object.keys(st.sel[gid] || {})[0];
      dlg.dataset.group = gid;
      $('[data-slot-title]').textContent = `${g.name}: choose a ${inch(sizeOf(g.size))} pizza`;
      $('[data-slot-body]').innerHTML = `<ul class="slotpick" role="list">${g.options.map((o) => { const p = menu.byId[o.id]; return `<li><button type="button" class="slotpick__btn" data-slot-pick="${o.id}" aria-pressed="${o.id === cur}">${disc(p, { sizes: '96px' })}<b>${esc(p.name)} ${dietBadges(p)}</b><span>${o.price ? `+${money(o.price)}` : 'Included'}</span></button></li>`; }).join('')}</ul>`;
      dlg.showModal();
      $('[aria-pressed="true"]', dlg)?.focus();
    };
    const editing = q.get('line') && Basket.getLines().find((l) => l.id === q.get('line'));
    selectDeal(st.id, editing && editing.productId === st.id ? editing : null);
  },

  async offers() {
    const d0 = Data.offerClock().date;
    const days = Array.from({ length: 7 }, (_, n) => new Date(d0.getTime() + n * 864e5));
    const fmt = (d, o) => new Intl.DateTimeFormat('en-GB', { ...o, timeZone: 'Europe/London' }).format(d);
    const offers = content.offers.filter((o) => o.id !== 'christmas');
    $('[data-week]').innerHTML = days.map((d, n) => {
      const iso = Data.isoDate(d); const day = Data.londonNow(d).day;
      const closed = locations.every((l) => Data.closedOn(l, iso));
      const on = closed ? [] : offers.filter((o) => !o.days || o.days.includes(day)).filter((o) => o.id !== 'first');
      return `<li class="day${n === 0 ? ' is-today' : ''}${closed ? ' is-closed' : ''}${on.some((o) => o.days) ? ' is-special' : ''}">
        <p class="day__name">${n === 0 ? 'Today' : fmt(d, { weekday: 'long' })}<small>${fmt(d, { day: 'numeric', month: 'short' })}</small></p>
        ${closed ? '<p class="day__closed">All shops closed</p>' : `<ul role="list">${on.map((o) => `<li class="${o.days ? 'is-big' : ''}">${esc(o.title)}</li>`).join('')}</ul>`}
      </li>`;
    }).join('');
    const tue = menu.byId['deal-tuesday'];
    $('[data-offers-today]').textContent = tue.available ? "It's Tuesday: any two 14\" pizzas for £16.49 today." : `Today is ${DAYS[today()]}. Two for Tuesday is back ${nextDay(tue.days)}.`;
    $('[data-offer-cards]').innerHTML = content.offers.filter((o) => !(o.showUntil && Data.isoDate(d0) > o.showUntil)).map((o) => `<article class="ocard${o.days ? ' ocard--big' : ''}">
      <p class="stamp">${esc(o.kicker)}</p><h3 class="ocard__title">${esc(o.title)}</h3><p>${esc(o.body)}</p>
      ${o.code ? `<p class="ocard__code"><span>Code</span><b>${esc(o.code)}</b></p>` : ''}
      ${o.cta ? `<a class="btn ${o.days ? 'btn--primary' : 'btn--ghost'}" href="${esc(o.href)}">${esc(o.cta)}</a>` : ''}</article>`).join('');
    valueTable($('[data-value-table]'));
  },

  async locations() {
    $('[data-shop-cards]').innerHTML = locations.map((l) => shopCard(l)).join('');
    $('[data-area-table]').insertAdjacentHTML('beforeend', `<thead><tr><th scope="col">Postcodes</th><th scope="col">Areas</th><th scope="col">From</th><th scope="col">Delivery</th><th scope="col">Minimum</th><th scope="col">Time</th></tr></thead>
      <tbody>${locations.flatMap((l) => l.deliveryZones.map((z) => `<tr><th scope="row">${z.postcodes.join(', ')}</th><td>${esc(z.label)}</td><td>${esc(l.name)}</td><td>${money(z.fee)}</td><td>${money(z.minOrder)}</td><td>${z.etaMin}–${z.etaMax} min</td></tr>`)).join('')}</tbody>`);
    const f = $('[data-loc-form]');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await checkPostcode(f.postcode.value);
      f.classList.toggle('is-invalid', !res.ok);
      $('[data-loc-result]').innerHTML = res.ok ? `<span class="ok">✓ ${deliveryMessage(res)}</span> <a class="link" href="order.html">Start your order</a>` : postcodeError(res);
    });
    $('[data-shop-cards]').addEventListener('click', (e) => {
      const b = e.target.closest('[data-collect]');
      if (!b) return;
      Basket.setContext({ ...Basket.deliveryContext(null), mode: 'collection', locationId: b.dataset.collect });
      location.href = 'order.html';
    });
  },

  async about() {
    $('[data-steps]').innerHTML = content.story.steps.map((s) => `<li class="step"><span class="step__photo">${img(mediaById(s.photo), { sizes: '(min-width: 900px) 25vw, 90vw' })}</span><h3 class="h4">${esc(s.title)}</h3><p>${esc(s.body)}</p></li>`).join('');
    paintStats();
  },

  async contact() {
    RULES.orderRef = (v) => v.trim() === '' || /^#?\d{4}$/.test(v.trim()) || 'Order numbers are four digits, for example 1042';
    $('[data-call-list]').innerHTML = locations.map((l) => { const s = Data.getOpenStatus(l); return `<li><b>${esc(l.name)}</b> <span class="muted">${esc(l.area)}</span><a class="calllink" href="tel:${esc(l.telephoneHref)}">${esc(l.telephone)}</a><span class="status ${s.open ? 'is-open' : 'is-closed'}">${esc(s.label)}</span></li>`; }).join('');
    $('[data-shop-select]').insertAdjacentHTML('beforeend', locations.map((l) => `<option value="${esc(l.id)}">${esc(l.name)}</option>`).join(''));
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
          order: 'The shop would call you back within the hour while it\'s open. Demo: nothing was sent.',
          party: `For ${n} people we'd usually suggest ${Math.ceil(n / 3)} large pizzas, and we'd confirm by email within a day. Demo: nothing was sent.`,
          jobs: 'Thanks. We\'d reply within a week. Demo: nothing was sent.'
        };
        $('[data-success-text]').textContent = t[topic()] || 'We\'d reply within a day. Demo: nothing was sent.';
      }
    });
    $('[data-faqs]').innerHTML = content.faqs.map((f) => `<details class="faq"><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('');
  },

  async checkout() { await initCheckout(document, { config, menu }); },

  async confirmation() {
    initTracking(document, { config });
    const ref = new URLSearchParams(location.search).get('ref');
    const o = ref && Data.getOrder(config.templateId, ref);
    const l = shop(o?.locationId) || shop(config.ordering.tracking.sampleOrder.locationId);
    const el = $('[data-shop-phone]');
    if (el && l) el.innerHTML = `${esc(l.name)} on <a class="link" href="tel:${esc(l.telephoneHref)}">${esc(l.telephone)}</a>`;
  }
};

/* half and half from the home page: open the builder with the pair already chosen */
function openHalf([a, b]) {
  const h = menu.byId['half-half'];
  openBuilder(h, { seed: { size: { s14: 1 }, 'half-1': { [a]: 1 }, 'half-2': { [b]: 1 }, crust: { classic: 1 } } });
}

function paintStats() {
  $$('[data-stats]').forEach((ul) => { ul.innerHTML = content.stats.map((s) => `<li><b>${esc(s.n)}<small>${esc(s.u)}</small></b><span>${esc(s.l)}</span></li>`).join(''); });
}
function reviewCard(r) {
  return `<figure class="review"><p class="stars" aria-label="${r.stars} out of 5 stars">${star.repeat(r.stars)}</p><blockquote><p>${esc(r.text)}</p></blockquote><figcaption>${esc(r.name)}, ${esc(r.area)}</figcaption></figure>`;
}
function shopCard(l, { compact = false } = {}) {
  const s = Data.getOpenStatus(l);
  const photo = mediaById(l.photo);
  const hours = l.hours.map((h) => `<div><dt>${esc(h.days)}</dt><dd>${h.open}–${h.close === '00:00' ? 'midnight' : h.close}</dd></div>`).join('');
  return `<article class="shopcard${compact ? ' shopcard--compact' : ''}" id="${esc(l.id)}">
    <div class="shopcard__photo">${img(photo, { sizes: compact ? '(min-width: 900px) 30vw, 90vw' : '(min-width: 900px) 40vw, 90vw' })}</div>
    <div class="shopcard__body">
      <p class="stamp">${esc(l.area)} · since ${l.opened}</p>
      <h3 class="shopcard__name">${esc(l.name)}</h3>
      <p class="status ${s.open ? 'is-open' : 'is-closed'}">${esc(s.label)}</p>
      <p class="shopcard__addr">${l.address.map(esc).join(', ')}<br><a class="link" href="tel:${esc(l.telephoneHref)}">${esc(l.telephone)}</a></p>
      ${compact ? '' : `<p>${esc(l.note)}</p><dl class="hours">${hours}</dl>
        <p class="shopcard__zones"><b>Delivers to</b> ${l.deliveryZones.map((z) => `${z.postcodes.join(', ')} (${money(z.fee)}, ${z.etaMin}–${z.etaMax} min)`).join('; ')}</p>`}
      <p class="shopcard__cta"><button type="button" class="btn btn--primary btn--sm" data-collect="${esc(l.id)}">Collect from here</button>${compact ? `<a class="link" href="locations.html#${esc(l.id)}">Hours and areas</a>` : ''}</p>
    </div></article>`;
}
function valueTable(t) {
  const p = menu.byId.margherita;
  t.insertAdjacentHTML('beforeend', `<thead><tr><th scope="col">Size</th><th scope="col">Price</th><th scope="col">Pizza</th><th scope="col">Per square inch</th><th scope="col">Against a 10"</th></tr></thead>
    <tbody>${menu.sizes.map((s) => { const a = area(s.inches); const pr = pizzaPrice(p, s.id); return `<tr><th scope="row">${esc(s.name)}</th><td>${money(pr)}</td><td>${Math.round(a)} sq in</td><td>${pence(pr / a)}</td><td>${s.inches === 10 ? 'n/a' : `${Math.round((a / area(10) - 1) * 100)}% more pizza for ${money(pr - p.price)} more`}</td></tr>`; }).join('')}</tbody>`);
}

// Home: collection chips on shop cards (compact) choose the shop too.
document.addEventListener('click', (e) => {
  const b = e.target.closest('.shopcard--compact [data-collect]');
  if (!b) return;
  Basket.setContext({ ...Basket.deliveryContext(null), mode: 'collection', locationId: b.dataset.collect });
  location.href = 'order.html';
});

boot();
