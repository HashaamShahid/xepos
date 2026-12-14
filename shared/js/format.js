// Small formatting and DOM helpers shared by every FoodOS module.
let moneyFmt = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' });

export function setLocale(locale = 'en-GB', currency = 'GBP') {
  moneyFmt = new Intl.NumberFormat(locale, { style: 'currency', currency });
}

export const money = (n) => moneyFmt.format(Math.round(n * 100) / 100);
export const signedMoney = (n) => (n > 0 ? `+${money(n)}` : n < 0 ? `−${money(-n)}` : 'Included');

export const esc = (v) => String(v ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function toast(message, ms = 2600) {
  const el = $('[data-toast]');
  if (!el) return;
  el.textContent = message;
  el.hidden = false;
  el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { el.hidden = true; }, ms);
}

export const pad = (n) => String(n).padStart(2, '0');

/** Label for an order time: 'asap', '14:30' (today) or '+1 07:15' (tomorrow, see getTimeSlots). */
export function slotLabel(value, { asap = 'ASAP' } = {}) {
  if (!value || value === 'asap') return asap;
  const m = /^\+1 (\d{2}:\d{2})$/.exec(value);
  return m ? `Tomorrow at ${m[1]}` : `Today at ${value}`;
}
export const toMinutes = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return (h === 0 && m === 0 ? 24 * 60 : h * 60 + m); };
export const fromMinutes = (mins) => `${pad(Math.floor(mins / 60) % 24)}:${pad(mins % 60)}`;

/** £145 rather than £145.00 for whole-pound prices (set menus, gift cards); pence still shown when present. */
export const moneyShort = (n) => (Number.isInteger(Math.round(n * 100) / 100) ? money(n).replace(/\.00$/, '') : money(n));
