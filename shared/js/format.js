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

/** Label for an order time: 'asap', '14:30' (today), '+1 07:15' (tomorrow) or '+3 07:30' (that weekday; see getTimeSlots). */
export function slotLabel(value, { asap = 'ASAP' } = {}) {
  if (!value || value === 'asap') return asap;
  // '+2 day': a whole day with no time, as a courier delivers ("Thursday", "Tue 29 Dec").
  const d = /^\+(\d+) day$/.exec(value);
  if (d) { const n = Number(d[1]); return n === 1 ? 'Tomorrow' : n < 7 ? dayName(n) : shortDate(n); }
  const m = /^\+(\d+) (\d{2}:\d{2})$/.exec(value);
  if (!m) return `Today at ${value}`;
  const n = Number(m[1]);
  // A week or more ahead a weekday name would repeat, so give the date instead.
  return `${n === 1 ? 'Tomorrow' : n < 7 ? dayName(n) : shortDate(n)} at ${m[2]}`;
}
/** 'Tue 29 Dec', n days from today, in UK time. */
export const shortDate = (n = 0) => new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Europe/London' }).format(new Date(Date.now() + n * 864e5));
/** Weekday name n days from today, in UK time. */
export const dayName = (n = 0) => new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'Europe/London' }).format(new Date(Date.now() + n * 864e5));
export const toMinutes = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return (h === 0 && m === 0 ? 24 * 60 : h * 60 + m); };
export const fromMinutes = (mins) => `${pad(Math.floor(mins / 60) % 24)}:${pad(mins % 60)}`;

/** £145 rather than £145.00 for whole-pound prices (set menus, gift cards); pence still shown when present. */
export const moneyShort = (n) => (Number.isInteger(Math.round(n * 100) / 100) ? money(n).replace(/\.00$/, '') : money(n));
