// Checkout: customer access, details, order type, address, time, tips, promotions,
// payment placeholder, consent, validation and order submission (demo).
import { $, $$, esc, money, slotLabel, toast } from './format.js';
import * as Data from './demo-data-service.js';
import * as Basket from './basket.js';

const RULES = {
  fullname: (v) => v.trim().length >= 2 || 'Enter your full name',
  phone: (v) => /^(?:\+44\s?7\d{3}|07\d{3}|\+44\s?\d{3,4}|0\d{3,4})\s?\d{3}\s?\d{3,4}$/.test(v.trim()) || 'Enter a UK phone number, for example 07700 900123',
  email: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) || 'Enter an email address, for example name@example.com',
  address1: (v, f) => f.dataset.mode !== 'delivery' || v.trim().length > 3 || 'Enter the first line of your address',
  city: (v, f) => f.dataset.mode !== 'delivery' || v.trim().length > 1 || 'Enter your town or city',
  postcode: (v, f) => f.dataset.mode !== 'delivery' || Boolean(Data.normalisePostcode(v)) || 'Enter a full UK postcode',
  terms: (_, f) => f.terms.checked || 'Accept the terms to place your order',
  // Optional: shops selling alcohol add an "I'm 18 or over" box, shown only when the basket needs it.
  age18: (_, f) => Boolean(f.age18.closest('[hidden]')) || f.age18.checked || 'Confirm you are 18 or over to buy alcohol'
};

/** slotOptions (optional): a template's own time choices, ({ context, location, lines }) => [{ value, label }] or null for
 *  the standard slots. The Food Market uses it for courier delivery days and Christmas collection dates. */
export async function initCheckout(root, { config, menu, slotOptions = null }) {
  const form = $('form[data-checkout]', root);
  const locations = await Data.getLocations();
  const content = await Data.getContent();
  const state = { tip: 0, discount: null, discountCode: '', reward: null, signedIn: sessionStorage.getItem('foodos:demo-signed-in') === '1' };
  const ctx = () => Basket.getContext();
  const DEMO_MEMBER = () => content.loyalty?.demoMember || { firstName: 'Sam' };

  if (!Basket.getLines().length) {
    $('[data-checkout-empty]', root).hidden = false;
    form.hidden = true;
    return;
  }

  // ---- customer access tabs (guest / log in / register)
  const access = $('[data-access]', root);
  const paintAccess = () => {
    access.dataset.state = state.signedIn ? 'in' : 'out';
    $('[data-signed-in]', root).hidden = !state.signedIn;
    $('[data-access-tabs]', root).hidden = state.signedIn;
    const box = $('[data-reward-box]', root); if (box) box.hidden = !state.signedIn;
    const signin = $('[data-reward-signin]', root); if (signin) signin.hidden = state.signedIn;
  };
  // Demo account details are fictional and live only in this script, never in storage.
  const fillDemo = () => {
    const m = DEMO_MEMBER();
    form.fullname.value ||= `${m.firstName} Taylor`;
    form.email.value ||= 'sam.taylor@example.com';
    form.phone.value ||= '07700 900123';
    $('[data-member-name]', root).textContent = m.firstName;
  };
  $$('[data-demo-login]', root).forEach((b) => b.addEventListener('click', (e) => {
    e.preventDefault();
    state.signedIn = true;
    sessionStorage.setItem('foodos:demo-signed-in', '1');
    fillDemo();
    ['fullname', 'email', 'phone'].forEach((n) => recheck(form[n]));
    toast(e.currentTarget.dataset.demoToast || `Signed in as ${DEMO_MEMBER().firstName} (demo account)`);
    paintAccess(); paint();
  }));
  if (state.signedIn) fillDemo();
  $('[data-demo-logout]', root)?.addEventListener('click', () => {
    state.signedIn = false; state.reward = null; sessionStorage.removeItem('foodos:demo-signed-in');
    form.useReward && (form.useReward.checked = false); paintAccess(); paint();
  });

  // ---- order type, location, time
  const deliveryOnly = config.features?.collection === false; // dark kitchens: no collection at all
  const locSelect = form.location; // absent on delivery-only sites
  if (locSelect) locSelect.innerHTML = locations.map((l) => `<option value="${esc(l.id)}">${esc(l.name)}, ${esc(l.city)}</option>`).join('');
  if (deliveryOnly && ctx().mode !== 'delivery') Basket.setContext({ mode: 'delivery' });
  else if (!ctx().mode || (config.features?.delivery === false && ctx().mode !== 'collection')) Basket.setContext({ mode: 'collection', locationId: locations[0].id });
  form.postcode.value = ctx().postcode || '';

  const paintType = () => {
    const c = ctx();
    form.dataset.mode = c.mode;
    $$('input[name="mode"]', form).forEach((r) => { r.checked = r.value === c.mode; });
    const collectionFields = $('[data-collection-fields]', form);
    if (collectionFields) collectionFields.hidden = c.mode !== 'collection';
    $('[data-delivery-fields]', form).hidden = c.mode !== 'delivery';
    const tipBox = $('[data-tip-box]', form); // absent where there's no one to tip (catering vans)
    if (tipBox) tipBox.hidden = c.mode !== 'delivery';
    if (c.mode === 'collection') {
      if (!locations.some((l) => l.id === c.locationId)) Basket.setContext({ locationId: locations[0].id });
      if (locSelect) locSelect.value = ctx().locationId;
    }
    const loc = locations.find((l) => l.id === ctx().locationId) || locations[0];
    const status = Data.getOpenStatus(loc);
    const slots = Data.getTimeSlots(loc, c.mode, { slotMinutes: config.ordering.slotMinutes, orderAhead: config.ordering.orderAhead, aheadDays: config.ordering.aheadDays, cutoff: config.ordering.cutoff, noticeDays: config.ordering.noticeDays });
    const sel = form.time;
    const eta = c.mode === 'delivery' && c.eta && c.locationId === loc.id ? `${c.eta[0]}–${c.eta[1]} min` : `about ${loc.prepMinutes[c.mode] || 30} min`;
    const own = slotOptions?.({ context: ctx(), location: loc, lines: Basket.getLines() });
    sel.innerHTML = own
      ? own.map((o) => `<option value="${esc(o.value)}">${esc(o.label)}</option>`).join('')
      : (status.open && !config.ordering.noticeDays ? `<option value="asap">As soon as possible (${eta})</option>` : '')
        + slots.map((s) => `<option value="${s}">${slotLabel(s)}</option>`).join('');
    if (!sel.options.length) sel.innerHTML = '<option value="">No slots left today. Please try tomorrow.</option>';
    sel.value = [...sel.options].some((o) => o.value === c.time) ? c.time : sel.options[0].value;
    if (sel.value && sel.value !== c.time) Basket.setContext({ time: sel.value }); // keep the order's time in step with what's shown
    $('[data-loc-status]', form).innerHTML = `<span class="status ${status.open ? 'is-open' : 'is-closed'}">${esc(loc.name)}: ${esc(status.label)}</span>`;
  };
  form.addEventListener('change', async (e) => {
    const t = e.target;
    if (t.name === 'mode') Basket.setContext({ mode: t.value });
    if (t.name === 'location') Basket.setContext({ locationId: t.value });
    if (t.name === 'time') Basket.setContext({ time: t.value });
    if (t.name === 'useReward') { state.reward = t.checked ? config.ordering.loyaltyReward : null; paint(); }
    if (t.name === 'tip') { state.tip = Number(t.value); paint(); }
    if (t.name === 'postcode' && ctx().mode === 'delivery') {
      const res = await Data.checkDeliveryPostcode(t.value);
      const err = res.ok ? '' : res.reason === 'invalid' ? 'Enter a full UK postcode' : `Sorry, we don't deliver to ${res.postcode} yet.${deliveryOnly ? '' : ' Choose collection instead.'}`;
      setError(t, err);
      if (res.ok) { t.value = res.postcode; Basket.setContext(Basket.deliveryContext(res)); }
      else if (deliveryOnly && res.reason === 'out-of-area') Basket.setContext(Basket.deliveryContext(res));
    }
  });

  // ---- tips
  const tipList = $('[data-tips]', form);
  if (tipList) tipList.innerHTML = config.ordering.tips.map((v, i) =>
    `<label><input type="radio" name="tip" value="${v}" ${i === 0 ? 'checked' : ''}><span>${v ? money(v) : 'No tip'}</span></label>`).join('');

  // ---- discount code
  $('[data-apply-code]', form).addEventListener('click', () => {
    const input = form.discount;
    const code = input.value.trim().toUpperCase();
    const found = config.ordering.demoDiscountCodes[code];
    state.discount = found || null; state.discountCode = found ? code : '';
    setError(input, code && !found ? `${code} isn't a valid code. Try ${Object.keys(config.ordering.demoDiscountCodes)[0]} (demo).` : '');
    $('[data-code-ok]', form).hidden = !found;
    if (found) $('[data-code-ok]', form).textContent = `✓ ${code} applied: ${found.label}`;
    paint();
  });

  // ---- summary
  const summary = $('[data-summary]', root);
  function paint() {
    const lines = Basket.getLines();
    const c = ctx();
    const t = Basket.totals(lines, c, config.ordering, state);
    summary.innerHTML = `
      <ul class="sum__lines" role="list">${lines.map((l) => `<li><span class="sum__qty">${l.qty}×</span><span><strong>${esc(l.name)}</strong>${l.modifiers.length ? `<small>${l.modifiers.map((m) => esc(m.name)).join(' · ')}</small>` : ''}${l.offer ? `<small class="sum__offer">${esc(l.offer)}</small>` : ''}</span><span>${money(l.unitPrice * l.qty)}</span></li>`).join('')}</ul>
      <dl class="basket__totals">
        <div><dt>Subtotal</dt><dd>${money(t.subtotal)}</dd></div>
        ${t.multibuy ? `<div class="is-saving"><dt>${esc(config.ordering.multibuy.label || 'Multibuy')} (${t.multibuyPercent}% off ${t.multibuyCount})</dt><dd>−${money(t.multibuy)}</dd></div>` : ''}
        ${t.discount ? `<div class="is-saving"><dt>Discount (${esc(state.discountCode)})</dt><dd>−${money(t.discount)}</dd></div>` : ''}
        ${t.reward ? `<div class="is-saving"><dt>${esc(config.ordering.loyaltyReward?.rewardName || 'Reward')}</dt><dd>−${money(t.reward)}</dd></div>` : ''}
        ${t.collection ? `<div class="is-saving"><dt>${esc(config.ordering.collectionDiscount.label)}</dt><dd>−${money(t.collection)}</dd></div>` : ''}
        ${t.gift ? `<div class="is-saving"><dt>Free: ${esc(t.gift)}</dt><dd>£0.00</dd></div>` : ''}
        ${c.mode === 'delivery' ? `<div><dt>Delivery</dt><dd>${t.delivery ? money(t.delivery) : 'Free'}</dd></div>` : ''}
        ${t.service ? `<div><dt>Service fee</dt><dd>${money(t.service)}</dd></div>` : ''}
        ${t.tip ? `<div><dt>Rider tip</dt><dd>${money(t.tip)}</dd></div>` : ''}
        <div class="basket__total"><dt>Total to pay</dt><dd>${money(t.total)}</dd></div>
      </dl>
      ${t.belowMinimum ? `<p class="basket__note basket__note--warn">Delivery orders${c.zoneId ? ' to your area' : ''} start at ${money(t.minimum)}. <a href="${esc(config.ordering.shopHref || 'order.html')}">Add more</a>${deliveryOnly ? '.' : ' or switch to collection.'}</p>` : ''}`;
    $('[data-place-total]', root).textContent = money(t.total);
    return t;
  }
  Basket.onChange(() => { paintType(); paint(); });

  // ---- validation
  function setError(input, msg) {
    const field = input.closest('.field') || input.closest('.check');
    let el = field.querySelector('.field__error');
    if (!el) { el = document.createElement('p'); el.className = 'field__error'; el.id = `${input.name}-err`; field.append(el); }
    el.textContent = msg; el.hidden = !msg;
    field.classList.toggle('is-invalid', Boolean(msg));
    input.setAttribute('aria-invalid', String(Boolean(msg)));
    if (msg) input.setAttribute('aria-describedby', el.id); else input.removeAttribute('aria-describedby');
  }
  const validate = () => {
    const errors = [];
    for (const [name, rule] of Object.entries(RULES)) {
      const input = form[name];
      if (!input) continue; // optional fields (age18) a template leaves out
      const res = rule(input.type === 'checkbox' ? '' : input.value, form);
      setError(input, res === true ? '' : res);
      if (res !== true) errors.push({ input, msg: res });
    }
    return errors;
  };
  const recheck = (input) => {
    const rule = RULES[input.name];
    if (!rule || input.getAttribute('aria-invalid') !== 'true') return;
    const r = rule(input.type === 'checkbox' ? '' : input.value, form);
    if (r === true) setError(input, '');
  };
  form.addEventListener('input', (e) => recheck(e.target));
  form.addEventListener('change', (e) => recheck(e.target));
  form.addEventListener('focusout', (e) => {
    const rule = RULES[e.target.name];
    if (rule && e.target.value && e.target.name !== 'postcode') { const r = rule(e.target.value, form); setError(e.target, r === true ? '' : r); }
  });

  // ---- submit
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const box = $('[data-error-summary]', root);
    const errors = validate();
    const t = paint();
    if (ctx().mode === 'delivery' && !ctx().postcode && !errors.some((x) => x.input.name === 'postcode')) {
      const res = await Data.checkDeliveryPostcode(form.postcode.value);
      if (!res.ok) { setError(form.postcode, `Sorry, we don't deliver to ${res.postcode || 'that postcode'} yet.`); errors.push({ input: form.postcode, msg: 'Delivery postcode not covered' }); }
      else Basket.setContext(Basket.deliveryContext(res));
    }
    if (t.belowMinimum) errors.push({ input: form.mode?.[0] || form.postcode, msg: `Delivery orders start at ${money(t.minimum)}` });
    if (errors.length) {
      box.hidden = false;
      box.innerHTML = `<h2>Check ${errors.length === 1 ? 'one thing' : `${errors.length} things`} before ordering</h2><ul>${errors.map((x) => `<li><a href="#${x.input.id}">${esc(x.msg)}</a></li>`).join('')}</ul>`;
      box.focus();
      return;
    }
    box.hidden = true;
    const btn = $('[data-place]', root);
    btn.classList.add('is-loading'); btn.disabled = true; btn.setAttribute('aria-busy', 'true');
    const c = ctx();
    const loc = locations.find((l) => l.id === c.locationId);
    // Only what tracking needs is kept. No payment data exists in this demo.
    const order = await Data.createOrder(config.templateId, {
      mode: c.mode, time: c.time, timeLabel: form.time.selectedOptions[0]?.textContent || null, eta: c.mode === 'delivery' ? c.eta || null : null, locationId: c.locationId, locationName: loc ? `${loc.name}, ${loc.city}` : '',
      postcode: c.mode === 'delivery' ? c.postcode : null, firstName: form.fullname.value.trim().split(' ')[0],
      lines: Basket.getLines().map(({ name, qty, unitPrice, modifiers }) => ({ name, qty, unitPrice, modifiers })), totals: { ...t, discountCode: state.discountCode || null, multibuyLabel: config.ordering.multibuy?.label || null },
      payment: form.payment.value
    });
    Basket.clearBasket();
    location.href = `order-confirmation.html?ref=${encodeURIComponent(order.ref)}`;
  });

  $('[data-error-summary]', root).addEventListener('click', (e) => {
    const a = e.target.closest('a'); if (!a) return;
    e.preventDefault(); const el = document.getElementById(a.getAttribute('href').slice(1));
    el?.focus(); el?.scrollIntoView({ block: 'center' });
  });

  paintAccess(); paintType(); paint();
}
