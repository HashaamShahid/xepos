// Gift cards and experience vouchers: choose a value or experience, delivery by email or post,
// personal message, live card preview, buyer details and a payment placeholder (demo).
import { $, $$, esc, moneyShort as money } from './format.js';
import * as Data from './demo-data-service.js';
import { enhanceForm, validateForm } from './forms.js';

export function initGiftCards(root, { config }) {
  const g = config.giftCards;
  const form = $('[data-gift-form]', root);
  const preview = $('[data-gift-preview]', root);
  enhanceForm(form);

  $('[data-amounts]', form).innerHTML = g.amounts.map((a, i) => `<label class="tile"><input type="radio" name="amount" value="${a}"${i === 1 ? ' checked' : ''}><span><strong>${money(a)}</strong></span></label>`).join('')
    + '<label class="tile"><input type="radio" name="amount" value="custom"><span><strong>Other</strong></span></label>';
  $('[data-experiences]', form).innerHTML = g.experiences.map((x, i) => `<label class="tile tile--wide"><input type="radio" name="experience" value="${esc(x.id)}"${i === 0 ? ' checked' : ''}>
    <span><strong>${esc(x.name)}</strong><small>${esc(x.description)}</small><b>${money(x.price)}</b></span></label>`).join('');
  form.custom.min = g.min; form.custom.max = g.max;
  $('[data-custom-hint]', form).textContent = `Any amount from ${money(g.min)} to ${money(g.max)}.`;
  $('[data-postage]', form).textContent = money(g.postage);

  const val = (n) => form.querySelector(`input[name="${n}"]:checked`)?.value;
  const read = () => {
    const kind = val('kind');
    const exp = g.experiences.find((x) => x.id === val('experience'));
    const amt = val('amount') === 'custom' ? Number(form.custom.value) || 0 : Number(val('amount'));
    const value = kind === 'experience' ? exp.price : amt;
    const delivery = val('delivery');
    return { kind, exp, value, delivery, postage: delivery === 'post' ? g.postage : 0 };
  };

  const paint = () => {
    const s = read();
    $$('[data-kind-panel]', form).forEach((p) => { p.hidden = p.dataset.kindPanel !== s.kind; });
    $('[data-custom-field]', form).hidden = !(s.kind === 'amount' && val('amount') === 'custom');
    $$('[data-delivery-panel]', form).forEach((p) => { p.hidden = p.dataset.deliveryPanel !== s.delivery; });
    const total = s.value + s.postage;
    $('[data-gift-total]', form).innerHTML = `<dl><div><dt>${s.kind === 'experience' ? esc(s.exp.name) : 'Gift card'}</dt><dd>${s.value ? money(s.value) : '—'}</dd></div>
      <div><dt>${s.delivery === 'post' ? 'Printed card, first class post' : 'E-gift card by email'}</dt><dd>${s.postage ? money(s.postage) : 'Free'}</dd></div>
      <div class="is-total"><dt>Total</dt><dd>${s.value ? money(total) : '—'}</dd></div></dl>`;
    $('[data-buy-label]', form).textContent = s.value ? `Buy gift card · ${money(total)}` : 'Buy gift card';
    const to = form.recipientName.value.trim(); const from = form.fromName.value.trim(); const msg = form.message.value.trim();
    preview.innerHTML = `<div class="gcard${s.kind === 'experience' ? ' gcard--exp' : ''}">
      <p class="gcard__brand">${esc(config.business.name)}</p>
      <p class="gcard__value">${s.kind === 'experience' ? esc(s.exp.name) : s.value ? money(s.value) : '£—'}</p>
      ${msg ? `<p class="gcard__msg">“${esc(msg)}”</p>` : ''}
      <p class="gcard__names"><span>For ${esc(to || 'someone special')}</span><span>From ${esc(from || 'you')}</span></p>
      <p class="gcard__foot">Valid for ${esc(g.validity)} · Sample card</p></div>`;
  };
  form.addEventListener('input', paint);
  form.addEventListener('change', paint);
  paint();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const s = read();
    const errors = validateForm(form);
    if (errors.length) { const sm = $('[data-error-summary]', form); sm.tabIndex = -1; sm.focus(); return; }
    const btn = $('button[type="submit"]', form);
    btn.classList.add('is-loading'); btn.disabled = true;
    const res = await Data.submitEnquiry('gift-card');
    btn.classList.remove('is-loading'); btn.disabled = false;
    const done = $('[data-success]', root);
    $('[data-gift-done]', done).innerHTML = `${s.kind === 'experience' ? esc(s.exp.name) : `A ${money(s.value)} gift card`} for ${esc(form.recipientName.value.trim())}, ${s.delivery === 'post' ? `posted to ${esc(form.postcode.value.toUpperCase())}` : `emailed ${form.sendDate.value ? `on ${esc(new Date(`${form.sendDate.value}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }))}` : 'today'}`}. Order reference ${esc(res.ref)} (sample).`;
    form.hidden = true; done.hidden = false; done.focus();
  });
}
