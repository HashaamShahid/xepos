// Ordering module: product cards, the customisation modal, the order page and the basket panel.
// Brand-neutral. A template passes renderMedia(product, art) to draw product imagery its own way.
import { $, $$, esc, money, signedMoney, slotLabel, toast } from './format.js';
import * as Data from './demo-data-service.js';
import * as Basket from './basket.js';

const MEAT = ['patty', 'plant-patty', 'chicken', 'halloumi'];
let opts = { renderMedia: defaultMedia, menu: null, config: null };

export function configureOrdering(o) { opts = { ...opts, ...o }; }

/* Multi-location chains: when the branch changes, the template loads that branch's local menu
   (Data.getMenu({ locationId })) and hands it here; every product grid on the page redraws. */
const redrawers = new Set();
export function refreshMenu(menu) { opts.menu = menu; redrawers.forEach((fn) => fn()); }
export const currentMenu = () => opts.menu;

function defaultMedia(product) {
  return product.image
    ? `<img src="${esc(product.image)}" alt="${esc(product.imageAlt || product.name)}" loading="lazy" decoding="async">`
    : `<div class="media-fallback" aria-hidden="true">${esc(product.name.charAt(0))}</div>`;
}

/* ---------- art: apply modifier changes to a product's layered artwork ---------- */
export function artFor(product, selections = {}) {
  if (!product.art) return null;
  const art = { ...product.art };
  if (!art.layers) return art;
  let layers = [...art.layers];
  const chosen = [];
  for (const g of product.modifierGroups || []) {
    for (const o of g.options) {
      const q = selections[g.id]?.[o.id] || 0;
      if (q && o.art) chosen.push({ ...o.art, q });
    }
  }
  chosen.filter((a) => a.set).forEach((a) => { layers = [...a.set]; });
  chosen.filter((a) => a.add).forEach((a) => {
    for (let i = 0; i < a.q; i++) {
      if (a.at === 'meat') {
        let idx = -1; layers.forEach((l, j) => { if (MEAT.includes(l)) idx = j; });
        layers.splice(idx + 1, 0, ...a.add);
      } else layers.splice(1, 0, ...a.add);
    }
  });
  chosen.filter((a) => a.remove).forEach((a) => { layers = layers.filter((l) => !a.remove.includes(l)); });
  return { ...art, layers };
}

/* ---------- product card ---------- */
export const DIET_CODES = { vegetarian: 'V', vegan: 'VG', halal: 'H', 'gluten-free': 'GF' };
const dietBadges = (p, menu) => [
  ...(p.dietary || []).map((d) => `<span class="diet diet--${d}" title="${esc(menu.dietaryKeys[d])}">${DIET_CODES[d] || esc(d.slice(0, 2).toUpperCase())}<span class="sr-only"> ${esc(menu.dietaryKeys[d])}</span></span>`),
  p.spicy ? `<span class="chilli" title="Spicy">${'🌶'.repeat(p.spicy)}<span class="sr-only">Spicy level ${p.spicy} of 3</span></span>` : ''
].join('');

export function productCard(p, { variant = 'grid' } = {}) {
  const menu = opts.menu;
  const configurable = (p.modifierGroups || []).length > 0;
  const labels = [p.promoLabel ? `<span class="badge badge--accent">${esc(p.promoLabel)}</span>` : '',
    ...(p.labels || []).map((l) => `<span class="badge ${/sold out/i.test(l) ? 'badge--muted' : /new/i.test(l) ? 'badge--accent' : 'badge--brand'}">${esc(l)}</span>`)].join('');
  const price = p.promoPrice
    ? `<s><span class="sr-only">Was </span>${money(p.price)}</s> <strong><span class="sr-only">now </span>${money(p.promoPrice)}</strong>`
    : `<strong>${money(p.price)}</strong>`;
  const action = !p.available
    ? `<button class="pcard__add" type="button" disabled>${esc(p.unavailableLabel || 'Unavailable')}</button>`
    : configurable
      ? `<button class="pcard__add" type="button" data-open-product="${esc(p.id)}" aria-label="Choose options for ${esc(p.name)}">Add <span aria-hidden="true">+</span></button>`
      : `<div class="pcard__qty" data-quick="${esc(p.id)}"></div>`;
  return `
  <article class="pcard pcard--${variant}${p.available ? '' : ' is-unavailable'}" data-product="${esc(p.id)}">
    <button class="pcard__media" type="button" ${p.available ? `data-open-product="${esc(p.id)}"` : 'disabled'} tabindex="-1" aria-hidden="true">${opts.renderMedia(p, artFor(p))}</button>
    <div class="pcard__body">
      ${labels ? `<div class="pcard__labels">${labels}</div>` : ''}
      <h3 class="pcard__name">${p.number ? `<span class="pcard__num"><span class="sr-only">Menu number </span>${p.number}</span> ` : ''}<button type="button" ${p.available ? `data-open-product="${esc(p.id)}"` : 'disabled'}>${esc(p.name)}</button></h3>
      <p class="pcard__desc">${esc(p.description)}</p>
      <div class="pcard__meta">${dietBadges(p, menu)}${p.calories ? `<span class="pcard__kcal">${p.calories} kcal</span>` : ''}</div>
      <div class="pcard__foot"><span class="pcard__price">${price}</span>${action}</div>
    </div>
  </article>`;
}

/** Quick add / quantity controls for products with no options. */
function paintQuick(root = document) {
  const lines = Basket.getLines();
  $$('[data-quick]', root).forEach((el) => {
    const id = el.dataset.quick;
    const line = lines.find((l) => l.productId === id && !Object.keys(l.selections).length && !l.notes);
    const p = opts.menu.byId[id];
    el.innerHTML = line
      ? `<div class="stepper" role="group" aria-label="Quantity of ${esc(p.name)}"><button type="button" data-step="-1" aria-label="Remove one">−</button><output aria-live="polite">${line.qty}</output><button type="button" data-step="1" aria-label="Add one">+</button></div>`
      : `<button class="pcard__add" type="button" data-step="1" aria-label="Add ${esc(p.name)} to basket">Add <span aria-hidden="true">+</span></button>`;
    el.dataset.line = line?.id || '';
  });
}

function bindCardEvents(root) {
  root.addEventListener('click', (e) => {
    const open = e.target.closest('[data-open-product]');
    if (open) { openProductModal(opts.menu.byId[open.dataset.openProduct]); return; } // opts.menu: current branch
    const step = e.target.closest('[data-quick] [data-step]');
    if (step) {
      const wrap = step.closest('[data-quick]');
      const p = opts.menu.byId[wrap.dataset.quick];
      const d = Number(step.dataset.step);
      const line = Basket.getLines().find((l) => l.id === wrap.dataset.line);
      if (!line) { Basket.addLine(p, {}, 1); toast(`${p.name} added to your basket`); }
      else Basket.updateLine(line.id, { qty: line.qty + d });
    }
  });
}

/* ---------- product modal ---------- */
let dialog;
function ensureDialog() {
  if (dialog) return dialog;
  dialog = document.createElement('dialog');
  dialog.className = 'modal pmodal';
  dialog.setAttribute('aria-labelledby', 'pmodal-title');
  document.body.append(dialog);
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  return dialog;
}

export function openProductModal(product, { line = null, preset = null } = {}) {
  if (!product) return;
  // A template can take over for some products with its own builder (a pizza with half and half,
  // a meal deal with slots): customModal returns true when it has handled the product.
  if (opts.customModal?.(product, { line, preset })) return;
  const d = ensureDialog();
  const menu = opts.menu;
  // initial selections: existing line, else defaults
  const sel = line ? structuredClone(line.selections) : {};
  if (!line) for (const g of product.modifierGroups) {
    // preset: { groupId: optionId } pre-selects an option, e.g. lamb from a menu price grid.
    const pick = g.options.find((o) => o.id === preset?.[g.id]) || g.options.find((o) => o.default);
    if (pick) sel[g.id] = { [pick.id]: 1 };
  }
  let qty = line?.qty || 1;
  let showErrors = false;

  const ruleText = (g) => {
    const req = g.required ? 'Required' : 'Optional';
    if (g.selectionType === 'quantity') return `${req} · ${g.minSelections === g.maxSelections ? `choose ${g.maxSelections}` : `up to ${g.maxSelections}`}`;
    return `${req} · ${g.maxSelections === 1 ? 'choose 1' : `up to ${g.maxSelections}`}`;
  };

  const groupHtml = (g) => {
    const name = `g-${g.id}`;
    const body = g.options.map((o) => {
      const op = Basket.optionPrice(g, o, sel);
      const priceTxt = op ? `<span class="opt__price">${signedMoney(op)}</span>` : (g.maxSelections === 1 && g.required ? '<span class="opt__price">Included</span>' : '');
      if (g.selectionType === 'quantity') {
        return `<div class="opt opt--qty" data-opt="${esc(o.id)}"><span class="opt__name">${esc(o.name)}</span>${priceTxt}
          <div class="stepper stepper--sm" role="group" aria-label="${esc(o.name)} quantity"><button type="button" data-q="-1" aria-label="Fewer ${esc(o.name)}">−</button><output>0</output><button type="button" data-q="1" aria-label="More ${esc(o.name)}">+</button></div></div>`;
      }
      const type = g.maxSelections === 1 ? 'radio' : 'checkbox';
      return `<label class="opt"><input type="${type}" name="${name}" value="${esc(o.id)}"><span class="opt__tick" aria-hidden="true"></span><span class="opt__name">${esc(o.name)}</span>${priceTxt}</label>`;
    }).join('');
    return `<fieldset class="mgroup" data-group="${esc(g.id)}"><legend><span class="mgroup__name">${esc(g.name)}</span><span class="mgroup__rule">${ruleText(g)}</span></legend><p class="mgroup__err" id="err-${esc(g.id)}" hidden></p><div class="mgroup__opts">${body}</div></fieldset>`;
  };

  const allergens = product.allergens?.length ? product.allergens.map((a) => menu.allergenKeys[a]).join(', ') : 'None of the 14 major allergens';
  d.innerHTML = `
    <button class="modal__close" type="button" aria-label="Close" data-close>×</button>
    <div class="pmodal__scroll">
      <div class="pmodal__media" data-media>${opts.renderMedia(product, artFor(product, sel), { large: true })}</div>
      <div class="pmodal__body">
        <h2 class="pmodal__title" id="pmodal-title">${esc(product.name)}</h2>
        <p class="pmodal__desc">${esc(product.description)}</p>
        <p class="pmodal__meta">${dietBadges(product, menu)}${product.calories ? `<span>${product.calories} kcal</span>` : ''}<span>${product.promoPrice != null ? `<s>${money(product.price)}</s> ${money(product.promoPrice)} · ${esc(product.promoLabel || 'Offer price')}` : `From ${money(product.price)}`}</span></p>
        <details class="pmodal__allergens"><summary>Allergens</summary><p>Contains: ${esc(allergens)}. Extras may add allergens. Sample data: always check with the team.</p></details>
        <form class="pmodal__form" novalidate>
          ${product.modifierGroups.map(groupHtml).join('')}
          <label class="field pmodal__notes"><span>Special instructions <small class="muted">(optional)</small></span>
            <textarea class="textarea" name="notes" maxlength="140" rows="2" placeholder="E.g. cut in half, sauce on the side">${esc(line?.notes || '')}</textarea>
            <small class="field__hint">We can't cater for allergies through this box. Please call the restaurant.</small></label>
        </form>
      </div>
    </div>
    <div class="pmodal__foot">
      <div class="stepper" role="group" aria-label="Quantity"><button type="button" data-qty="-1" aria-label="Decrease quantity">−</button><output data-qty-out aria-live="polite">1</output><button type="button" data-qty="1" aria-label="Increase quantity">+</button></div>
      <button class="btn btn--primary pmodal__add" type="button" data-add><span data-add-label></span><span data-add-price></span></button>
    </div>`;

  const form = $('form', d);
  const paint = () => {
    const v = Basket.validateSelections(product, sel);
    for (const g of product.modifierGroups) {
      const fs = $(`[data-group="${g.id}"]`, d);
      const chosen = sel[g.id] || {};
      const n = Object.values(chosen).reduce((a, b) => a + b, 0);
      if (g.selectionType === 'quantity') {
        $$('[data-opt]', fs).forEach((row) => {
          const o = g.options.find((x) => x.id === row.dataset.opt);
          const q = chosen[o.id] || 0;
          $('output', row).textContent = q;
          $('[data-q="-1"]', row).disabled = q === 0;
          $('[data-q="1"]', row).disabled = n >= g.maxSelections || q >= (o.maxQuantity || g.maxSelections);
          row.classList.toggle('is-on', q > 0);
        });
      } else {
        if (g.priceBy) $$('input', fs).forEach((inp) => { // prices that follow another choice (toppings by size)
          const el = $('.opt__price', inp.closest('.opt'));
          if (el) el.textContent = signedMoney(Basket.optionPrice(g, g.options.find((o) => o.id === inp.value), sel));
        });
        $$('input', fs).forEach((inp) => {
          inp.checked = Boolean(chosen[inp.value]);
          if (inp.type === 'checkbox') inp.disabled = !inp.checked && n >= g.maxSelections;
        });
      }
      const err = $('.mgroup__err', fs);
      const msg = v.errors[g.id];
      err.hidden = !(showErrors && msg);
      err.textContent = msg || '';
      fs.classList.toggle('is-invalid', Boolean(showErrors && msg));
      fs.setAttribute('aria-describedby', `err-${g.id}`);
    }
    const unit = Basket.unitPrice(product, sel);
    $('[data-qty-out]', d).textContent = qty;
    $('[data-qty="-1"]', d).disabled = qty <= 1;
    $('[data-add-label]', d).textContent = line ? 'Update basket' : `Add ${qty} to basket`;
    $('[data-add-price]', d).textContent = money(unit * qty);
    $('[data-media]', d).innerHTML = opts.renderMedia(product, artFor(product, sel), { large: true });
    return v;
  };

  form.addEventListener('change', (e) => {
    const inp = e.target;
    const fs = inp.closest('[data-group]');
    if (!fs) return;
    const gid = fs.dataset.group;
    if (inp.type === 'radio') sel[gid] = { [inp.value]: 1 };
    if (inp.type === 'checkbox') {
      sel[gid] = { ...(sel[gid] || {}) };
      if (inp.checked) sel[gid][inp.value] = 1; else delete sel[gid][inp.value];
    }
    paint();
  });
  form.addEventListener('click', (e) => {
    const b = e.target.closest('[data-q]');
    if (!b) return;
    const gid = b.closest('[data-group]').dataset.group;
    const oid = b.closest('[data-opt]').dataset.opt;
    sel[gid] = { ...(sel[gid] || {}) };
    sel[gid][oid] = Math.max(0, (sel[gid][oid] || 0) + Number(b.dataset.q));
    if (!sel[gid][oid]) delete sel[gid][oid];
    paint();
  });
  d.onclick = (e) => {
    if (e.target === d || e.target.closest('[data-close]')) { d.close(); return; }
    const q = e.target.closest('[data-qty]');
    if (q) { qty = Math.max(1, Math.min(20, qty + Number(q.dataset.qty))); paint(); return; }
    if (e.target.closest('[data-add]')) {
      showErrors = true;
      const v = paint();
      if (!v.ok) {
        const first = $('.mgroup.is-invalid', d);
        first?.scrollIntoView({ block: 'center', behavior: 'smooth' });
        $('input,button', first)?.focus({ preventScroll: true });
        return;
      }
      const clean = Object.fromEntries(Object.entries(sel).filter(([, v]) => Object.keys(v).length));
      const notes = form.notes.value.trim();
      if (line) {
        Basket.updateLine(line.id, { selections: clean, notes, qty, unitPrice: Basket.unitPrice(product, clean), modifiers: Basket.describeSelections(product, clean), sig: JSON.stringify([product.id, clean, notes]) });
        toast('Basket updated');
      } else {
        Basket.addLine(product, clean, qty, notes);
        toast(`${qty} × ${product.name} added to your basket`);
      }
      d.close();
    }
  };
  paint();
  d.showModal();
  $('.pmodal__scroll', d).scrollTop = 0;
  $('.pmodal__body', d).scrollTop = 0;
}

/* ---------- basket panel ---------- */
export function renderBasket(el, { config, locations, compact = false } = {}) {
  const draw = () => {
    const { lines, context } = Basket.getState();
    const t = Basket.totals(lines, context, config.ordering);
    const loc = locations.find((l) => l.id === context.locationId);
    const modeTxt = context.mode
      ? (context.mode === 'delivery' && !context.postcode ? 'Delivery · add your postcode'
        : `${context.mode === 'delivery' ? `Delivery to ${esc(context.postcode)}` : `Collection from ${esc(loc?.name || '')}`} · ${esc(slotLabel(context.time, context.eta ? { asap: `${context.eta[0]}–${context.eta[1]} min` } : undefined))}`)
      : 'Choose collection or delivery';
    if (!lines.length) {
      el.innerHTML = `<div class="basket__head"><h2 class="basket__title">Your order</h2></div>
        <div class="basket__empty"><p><strong>Your basket is empty.</strong></p><p class="muted">${esc(config.ordering.emptyBasketText || 'Add something from the menu to get started. Everything is made to order.')}</p></div>`;
      return;
    }
    el.innerHTML = `
      <div class="basket__head"><h2 class="basket__title">Your order</h2><span class="basket__mode">${modeTxt}</span></div>
      <ul class="basket__lines" role="list">
        ${lines.map((l) => `<li class="bline" data-line="${esc(l.id)}">
          <div class="bline__main"><p class="bline__name">${esc(l.name)}</p>
            ${l.modifiers.length ? `<p class="bline__mods">${l.modifiers.map((m) => esc(m.name)).join(' · ')}</p>` : ''}
            ${l.notes ? `<p class="bline__mods">“${esc(l.notes)}”</p>` : ''}
            ${l.offer ? `<p class="bline__offer">${esc(l.offer)}</p>` : ''}
            <div class="bline__actions">${compact ? '' : `<button type="button" class="link-btn" data-edit>Edit</button>`}<button type="button" class="link-btn" data-remove>Remove<span class="sr-only"> ${esc(l.name)}</span></button></div></div>
          <div class="bline__side"><span class="bline__price">${money(l.unitPrice * l.qty)}</span>
            <div class="stepper stepper--sm" role="group" aria-label="Quantity of ${esc(l.name)}"><button type="button" data-d="-1" aria-label="Remove one">−</button><output>${l.qty}</output><button type="button" data-d="1" aria-label="Add one">+</button></div></div>
        </li>`).join('')}
      </ul>
      <dl class="basket__totals">
        <div><dt>Subtotal</dt><dd>${money(t.subtotal)}</dd></div>
        ${context.mode === 'delivery' ? `<div><dt>Delivery</dt><dd>${t.delivery ? money(t.delivery) : 'Free'}</dd></div>` : ''}
        ${t.service ? `<div><dt>Service fee</dt><dd>${money(t.service)}</dd></div>` : ''}
        ${t.collection ? `<div class="is-saving"><dt>${esc(config.ordering.collectionDiscount.label)}</dt><dd>−${money(t.collection)}</dd></div>` : ''}
        ${t.gift ? `<div class="is-saving"><dt>Free: ${esc(t.gift)}</dt><dd>£0.00</dd></div>` : ''}
        <div class="basket__total"><dt>Total</dt><dd>${money(t.total)}</dd></div>
      </dl>
      ${t.toFreeDelivery ? `<p class="basket__note">Spend ${money(t.toFreeDelivery)} more for free delivery.</p>` : ''}
      ${t.toGift > 0 ? `<p class="basket__note">Spend ${money(t.toGift)} more to get ${esc(config.ordering.freeGift.label.toLowerCase())} free.</p>` : ''}
      ${t.toCollectionDiscount > 0 ? `<p class="basket__note">Spend ${money(t.toCollectionDiscount)} more to get ${esc(config.ordering.collectionDiscount.label.toLowerCase())}.</p>` : ''}
      ${t.belowMinimum ? `<p class="basket__note basket__note--warn">Delivery orders${context.zoneId ? ' to this area' : ''} start at ${money(t.minimum)}.</p>` : ''}
      ${context.mode ? '' : `<p class="basket__note basket__note--warn">Choose collection or delivery before checkout.</p>`}
      <a class="btn btn--primary btn--block basket__go" href="checkout.html" ${!context.mode || t.belowMinimum ? 'aria-disabled="true" data-blocked' : ''}>Go to checkout · ${money(t.total)}</a>`;
  };
  el.addEventListener('click', (e) => {
    const li = e.target.closest('[data-line]');
    if (e.target.closest('[data-blocked]')) {
      e.preventDefault();
      const setup = document.getElementById('order-setup');
      if (setup) { setup.scrollIntoView({ behavior: 'smooth', block: 'start' }); el.closest('.basket')?.classList.remove('is-open'); }
      toast(Basket.getContext().mode ? 'Add a little more to reach the delivery minimum' : 'Choose collection or delivery first');
      return;
    }
    if (!li) return;
    const line = Basket.getLines().find((l) => l.id === li.dataset.line);
    if (e.target.closest('[data-remove]')) { Basket.removeLine(line.id); toast(`${line.name} removed`); }
    const d = e.target.closest('[data-d]');
    if (d) Basket.updateLine(line.id, { qty: line.qty + Number(d.dataset.d) });
    if (e.target.closest('[data-edit]')) openProductModal(opts.menu.byId[line.productId], { line });
  });
  draw();
  Basket.onChange(draw);
}

/* ---------- order page ---------- */
export async function initOrderPage(root) {
  const [config, menu, locations] = [opts.config, opts.menu, await Data.getLocations()];
  const setup = $('#order-setup', root);
  const ctx = () => Basket.getContext();

  // --- setup panel: collection or delivery, location / postcode, time
  const paintSetup = () => {
    const c = ctx();
    $$('[data-mode]', setup).forEach((b) => b.setAttribute('aria-pressed', String(c.mode === b.dataset.mode)));
    const collectionPane = $('[data-pane="collection"]', setup); // absent on delivery-only sites
    if (collectionPane) collectionPane.hidden = c.mode !== 'collection';
    const deliveryPane = $('[data-pane="delivery"]', setup); // absent on collection-only sites
    if (deliveryPane) deliveryPane.hidden = c.mode !== 'delivery';
    $$('input[name="location"]', setup).forEach((r) => { r.checked = r.value === c.locationId; });
    const locSelect = $('select[name="location"]', setup); // chains with many branches use a dropdown
    if (locSelect && c.locationId) locSelect.value = c.locationId;
    const loc = locations.find((l) => l.id === c.locationId);
    const timeBox = $('[data-time]', setup);
    timeBox.hidden = !(c.mode && loc && (c.mode === 'collection' || c.postcode));
    if (!timeBox.hidden) {
      const status = Data.getOpenStatus(loc);
      const slots = Data.getTimeSlots(loc, c.mode, { slotMinutes: config.ordering.slotMinutes, orderAhead: config.ordering.orderAhead, aheadDays: config.ordering.aheadDays, cutoff: config.ordering.cutoff, noticeDays: config.ordering.noticeDays });
      const prep = loc.prepMinutes[c.mode];
      const select = $('select', timeBox);
      const eta = c.mode === 'delivery' && c.eta ? `${c.eta[0]}–${c.eta[1]} min` : `about ${prep} min`;
      select.innerHTML = (status.open && !config.ordering.noticeDays ? `<option value="asap">ASAP · ${eta}</option>` : '')
        + slots.map((s) => `<option value="${s}">${slotLabel(s)}</option>`).join('');
      if (!select.options.length) select.innerHTML = '<option value="">No more slots today</option>';
      const wanted = [...select.options].some((o) => o.value === c.time) ? c.time : select.options[0].value;
      select.value = wanted;
      if (wanted !== c.time) Basket.setContext({ time: wanted });
      $('[data-time-status]', timeBox).innerHTML = `<span class="status ${status.open ? 'is-open' : 'is-closed'}">${esc(loc.name)}: ${esc(status.label)}</span>`;
    }
    $('[data-setup-summary]', setup).textContent = c.mode
      ? (c.mode === 'delivery' ? (c.postcode ? `Delivering to ${c.postcode}` : 'Enter your postcode') : (loc ? `Collecting from ${loc.name}, ${loc.city}` : 'Choose a restaurant'))
      : 'How are you getting your food?';
  };

  const locSel = $('select[name="location"]', setup);
  if (locSel) locSel.innerHTML = '<option value="" disabled selected>Choose a branch</option>' + locations.map((l) => `<option value="${esc(l.id)}">${esc(l.name)}, ${esc(l.city)} · ${esc(Data.getOpenStatus(l).label)}</option>`).join('');
  const locList = $('[data-locations]', setup);
  if (locList) locList.innerHTML = locations.map((l) => {
    const s = Data.getOpenStatus(l);
    return `<label class="locopt"><input type="radio" name="location" value="${esc(l.id)}">
      <span class="locopt__body"><strong>${esc(l.name)}</strong> <span class="muted">${esc(l.city)}</span>
      <span class="status ${s.open ? 'is-open' : 'is-closed'}">${esc(s.label)}</span>
      <span class="small muted">Ready in about ${l.prepMinutes.collection} min</span></span></label>`;
  }).join('');

  setup.addEventListener('click', (e) => {
    const m = e.target.closest('[data-mode]');
    if (m) {
      const patch = { mode: m.dataset.mode };
      if (m.dataset.mode === 'delivery' && !ctx().postcode) patch.locationId = null;
      if (m.dataset.mode === 'collection' && locations.length === 1) patch.locationId = locations[0].id; // one restaurant: nothing to choose
      Basket.setContext(patch);
    }
  });
  setup.addEventListener('change', (e) => {
    if (e.target.name === 'location') Basket.setContext({ locationId: e.target.value, postcode: null });
    if (e.target.name === 'time') Basket.setContext({ time: e.target.value });
  });
  const pcForm = $('[data-postcode-form]', setup);
  pcForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const out = $('[data-postcode-result]', setup);
    const field = pcForm.closest('.field') || pcForm;
    // ordering.acceptDistrict lets "B12" stand in for a full postcode until checkout.
    const res = await Data.checkDeliveryPostcode(pcForm.postcode.value, { partial: Boolean(config.ordering.acceptDistrict) });
    field.classList.toggle('is-invalid', !res.ok);
    if (res.ok) {
      Basket.setContext(Basket.deliveryContext(res));
      const z = res.zone;
      out.innerHTML = `<span class="ok">✓ We deliver to ${esc(res.postcode)} from ${esc(res.location.name)}, ${esc(res.location.city)}${z ? ` in ${z.etaMin}–${z.etaMax} min, ${z.fee ? `${money(z.fee)} delivery` : 'free delivery'}` : ''}.</span>`;
    } else if (res.reason === 'invalid') {
      out.textContent = config.ordering.acceptDistrict
        ? `Enter a UK postcode, for example ${config.ordering.postcodeExample || 'M4 5JD'}, or just its first half.`
        : `Enter a full UK postcode, for example ${config.ordering.postcodeExample || 'M4 5JD'}.`;
    } else {
      Basket.setContext(Basket.deliveryContext(res));
      // Delivery-only sites (features.collection false) point to their delivery map instead.
      const alt = config.features?.collection === false
        ? (config.ordering.outOfArea ? `<a class="link" href="${esc(config.ordering.outOfArea.href)}">${esc(config.ordering.outOfArea.label)}</a>` : '')
        : '<button type="button" class="link-btn" data-mode="collection">Switch to collection</button>';
      out.innerHTML = `We don't deliver to ${esc(res.postcode)} yet. ${alt}`;
    }
  });
  if (ctx().postcode && pcForm) pcForm.postcode.value = ctx().postcode;
  // Collection-only sites (features.delivery false): there is nothing to choose.
  if (config.features?.delivery === false && ctx().mode !== 'collection') Basket.setContext({ mode: 'collection', postcode: null, ...(locations.length === 1 ? { locationId: locations[0].id } : {}) });
  // Delivery-only sites (dark kitchens, features.collection false): always delivery.
  if (config.features?.collection === false && ctx().mode !== 'delivery') Basket.setContext({ mode: 'delivery', locationId: ctx().postcode ? ctx().locationId : null });
  if (ctx().mode === 'collection' && !ctx().locationId && locations.length === 1) Basket.setContext({ locationId: locations[0].id });
  Basket.onChange(paintSetup);
  paintSetup();

  // --- menu: category nav, search, dietary filters
  const list = $('#order-menu', root);
  const nav = $('[data-catnav]', root);
  const filters = { q: '', diet: new Set() };
  nav.innerHTML = menu.categories.map((c) => `<a href="#cat-${esc(c.id)}" data-cat="${esc(c.id)}">${esc(c.short || c.name)}</a>`).join('');
  $('[data-diet-filters]', root).innerHTML = Object.entries(menu.dietaryKeys)
    .map(([k, v]) => `<button type="button" class="chip" aria-pressed="false" data-diet="${esc(k)}">${esc(v)}</button>`).join('');

  const drawMenu = () => {
    const menu = opts.menu; // the current branch's menu (see refreshMenu)
    const q = filters.q.toLowerCase();
    // A number on its own finds that dish (takeaway menus are ordered by number over the phone).
    const num = /^\d+$/.test(q) && menu.products.some((p) => p.number) ? Number(q) : null;
    const match = (p) => (num != null ? p.number === num : (!q || `${p.name} ${p.description}`.toLowerCase().includes(q)))
      && [...filters.diet].every((d) => (p.dietary || []).includes(d));
    let shown = 0;
    list.innerHTML = menu.categories.map((c) => {
      const items = menu.products.filter((p) => p.categoryId === c.id && match(p));
      shown += items.length;
      if (!items.length) return '';
      return `<section class="mcat" id="cat-${esc(c.id)}" aria-labelledby="cat-${esc(c.id)}-h">
        <header class="mcat__head"><h2 id="cat-${esc(c.id)}-h">${esc(c.name)}</h2><p class="muted">${esc(c.blurb || '')}</p></header>
        <div class="pgrid">${items.map((p) => productCard(p)).join('')}</div></section>`;
    }).join('') || '';
    $('[data-empty]', root).hidden = shown > 0;
    $$('a', nav).forEach((a) => { a.hidden = !document.getElementById(a.getAttribute('href').slice(1)); });
    paintQuick(list);
  };
  $('[data-search]', root).addEventListener('input', (e) => { filters.q = e.target.value.trim(); drawMenu(); });
  $('[data-diet-filters]', root).addEventListener('click', (e) => {
    const b = e.target.closest('[data-diet]');
    if (!b) return;
    const on = b.getAttribute('aria-pressed') !== 'true';
    b.setAttribute('aria-pressed', String(on));
    filters.diet[on ? 'add' : 'delete'](b.dataset.diet);
    drawMenu();
  });
  $('[data-clear-filters]', root)?.addEventListener('click', () => {
    filters.q = ''; filters.diet.clear(); $('[data-search]', root).value = '';
    $$('[data-diet]', root).forEach((b) => b.setAttribute('aria-pressed', 'false')); drawMenu();
  });
  bindCardEvents(list);
  Basket.onChange(() => paintQuick(list));
  redrawers.add(drawMenu);
  drawMenu();

  // scroll-spy for the category bar
  const spy = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      $$('a', nav).forEach((a) => a.classList.toggle('is-active', a.dataset.cat === en.target.id.slice(4)));
      $(`a[data-cat="${en.target.id.slice(4)}"]`, nav)?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  const observe = () => { spy.disconnect(); $$('.mcat', list).forEach((s) => spy.observe(s)); };
  new MutationObserver(observe).observe(list, { childList: true });
  observe();

  // --- basket: sidebar on desktop, bottom sheet on mobile
  const basket = $('[data-basket]', root);
  renderBasket($('[data-basket-body]', basket), { config, locations });
  const bar = $('[data-basket-bar]', root);
  const paintBar = () => {
    const lines = Basket.getLines();
    const t = Basket.totals(lines, ctx(), config.ordering);
    bar.hidden = !lines.length;
    $('[data-bar-count]', bar).textContent = `${Basket.count(lines)} item${Basket.count(lines) === 1 ? '' : 's'}`;
    $('[data-bar-total]', bar).textContent = money(t.total);
  };
  const toggleSheet = (open) => {
    basket.classList.toggle('is-open', open);
    bar.setAttribute('aria-expanded', String(open));
    document.body.classList.toggle('sheet-open', open);
  };
  bar.addEventListener('click', () => toggleSheet(!basket.classList.contains('is-open')));
  $('[data-basket-close]', basket).addEventListener('click', () => toggleSheet(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && basket.classList.contains('is-open')) toggleSheet(false); });
  Basket.onChange(paintBar);
  paintBar();
  if (location.hash === '#basket' && matchMedia('(max-width:1023px)').matches && Basket.getLines().length) toggleSheet(true);

  // deep links: order.html?add=product-id&mode=collection&location=id
  const params = new URLSearchParams(location.search);
  if (params.get('mode') && !(config.features?.collection === false && params.get('mode') === 'collection')) Basket.setContext({ mode: params.get('mode'), ...(params.get('location') ? { locationId: params.get('location') } : params.get('mode') === 'collection' && locations.length === 1 ? { locationId: locations[0].id } : {}) });
  if (params.get('add') && menu.byId[params.get('add')]) openProductModal(menu.byId[params.get('add')]);
}

/** Featured products / menu grids outside the order page. */
export function mountProductGrid(el, products, { variant = 'grid' } = {}) {
  const ids = products.map((p) => p.id);
  const draw = () => { el.innerHTML = ids.map((id) => opts.menu.byId[id]).filter(Boolean).map((p) => productCard(p, { variant })).join(''); paintQuick(el); };
  draw();
  bindCardEvents(el);
  Basket.onChange(() => paintQuick(el));
  redrawers.add(draw);
}
