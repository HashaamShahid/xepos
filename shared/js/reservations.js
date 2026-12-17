// Table reservations: the quick booking bar, the two-step booking journey (table, then details),
// and the manage-booking page (confirmation, add to calendar, amend, cancel).
// Rules come from config.reservations; availability and storage go through the data service.
import { $, $$, esc, toast } from './format.js';
import * as Data from './demo-data-service.js';
import { enhanceForm, validateForm } from './forms.js';

const WORDS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
const fmt = (iso, opts = { weekday: 'long', day: 'numeric', month: 'long' }) =>
  new Intl.DateTimeFormat('en-GB', { ...opts, timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
export const longDate = (iso) => fmt(iso, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const guests = (n) => `${n} ${n === 1 ? 'guest' : 'guests'}`;
const duration = (mins) => `${Math.floor(mins / 60)} h${mins % 60 ? ` ${mins % 60} min` : ''}`;
const sittingRule = (rules, id) => rules.sittings.find((s) => s.id === id);
// Optional seating areas (config.reservations.areas): the bar, the snug, the garden…
const areaRule = (rules, id) => (rules.areas || []).find((a) => a.id === id);
const areaName = (rules, id) => areaRule(rules, id)?.name || 'Anywhere';

/** Next bookable dates (not closed), for the booking bar. */
function nextDates(rules, count = 21) {
  const out = []; let d = Data.isoDate();
  for (let i = 0; i <= rules.bookingWindowDays && out.length < count; i++, d = Data.addDays(d, 1)) {
    const st = Data.getDateStatus(rules, d, 2).state;
    if (st !== 'closed' && st !== 'outside') out.push(d);
  }
  return out;
}

/* ---------- booking bar: "A table for two on Saturday 20 December for dinner" ---------- */
export function initBookingBar(form, rules) {
  if (!form) return;
  const { party, date, sitting, area } = form.elements;
  party.innerHTML = WORDS.slice(1, rules.maxPartyOnline + 1).map((w, i) => `<option value="${i + 1}"${i === 1 ? ' selected' : ''}>${w}</option>`).join('')
    + `<option value="large">${rules.maxPartyOnline + 1} or more</option>`;
  const today = Data.isoDate();
  date.innerHTML = nextDates(rules).map((d) => `<option value="${d}">${d === today ? 'tonight' : d === Data.addDays(today, 1) ? 'tomorrow' : fmt(d)}</option>`).join('')
    + '<option value="later">a later date</option>';
  const paintSittings = () => {
    const iso = date.value === 'later' ? null : date.value;
    const list = iso ? Data.getAvailability(rules, iso, Number(party.value) || 2, area?.value).sittings : rules.sittings;
    const keep = sitting.value;
    sitting.innerHTML = list.map((s) => `<option value="${s.id}">${s.label.toLowerCase()}</option>`).join('');
    if (list.some((s) => s.id === keep)) sitting.value = keep;
    else sitting.value = list.at(-1)?.id || '';
    sitting.disabled = !list.length;
  };
  // An area select is optional: "…for dinner in the snug". Areas too small for the party are left out.
  const paintAreas = () => {
    if (!area || !rules.areas) return;
    const n = Number(party.value) || rules.maxPartyOnline + 1;
    const keep = area.value;
    area.innerHTML = '<option value="any">anywhere</option>' + rules.areas.filter((a) => n <= a.maxParty)
      .map((a) => `<option value="${esc(a.id)}">${esc(a.phrase || `in ${a.name.toLowerCase()}`)}</option>`).join('');
    area.value = [...area.options].some((o) => o.value === keep) ? keep : 'any';
  };
  date.addEventListener('change', paintSittings);
  party.addEventListener('change', () => { paintAreas(); paintSittings(); });
  area?.addEventListener('change', paintSittings);
  paintAreas();
  paintSittings();
  // Selects size themselves to their chosen text so the sentence reads naturally.
  // Size each select to its chosen words, measured in the select's own font, so the sentence reads naturally.
  const probe = document.createElement('span');
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;left:-9999px;top:0';
  form.append(probe);
  const fit = () => $$('select', form).forEach((s) => {
    const cs = getComputedStyle(s);
    probe.style.font = cs.font;
    probe.style.letterSpacing = cs.letterSpacing;
    probe.textContent = s.selectedOptions[0]?.text || '';
    s.style.setProperty('--chars', String(probe.textContent.length || 4));
    s.style.width = `calc(${Math.ceil(probe.getBoundingClientRect().width)}px + 1.25em)`;
  });
  document.fonts?.ready.then(fit);
  form.addEventListener('change', fit); fit();
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (party.value === 'large') { location.href = `${rules.largePartyHref}#enquire`; return; }
    const q = new URLSearchParams({ party: party.value, sitting: sitting.value });
    if (area && area.value !== 'any') q.set('area', area.value);
    if (date.value !== 'later') q.set('date', date.value);
    location.href = `reservations.html?${q}`;
  });
}

/* ---------- booking journey ---------- */
export async function initReservations(root, { config }) {
  const rules = config.reservations;
  const id = config.templateId;
  const params = new URLSearchParams(location.search);
  const amending = params.get('amend') ? Data.getBooking(id, params.get('amend')) : null;
  const state = {
    party: Number(amending?.party || params.get('party')) || 2,
    date: amending?.date || params.get('date') || null,
    sitting: amending?.sitting || params.get('sitting') || null,
    area: amending?.area || params.get('area') || 'any',
    time: amending?.time || null,
    month: null
  };
  if (state.party > rules.maxPartyOnline) state.party = rules.maxPartyOnline;
  if (!areaRule(rules, state.area) || state.party > areaRule(rules, state.area).maxParty) state.area = 'any';
  const form = $('[data-booking-form]', root);
  enhanceForm(form);
  if (amending) {
    $('[data-amend-note]', root).hidden = false;
    $('[data-amend-ref]', root).textContent = amending.ref;
    form.fullname.value = amending.firstName;
  }

  // ---- step switching
  const steps = $$('[data-step]', root);
  const go = (n) => {
    steps.forEach((s) => { s.hidden = s.dataset.step !== String(n); });
    $$('[data-progress] li', root).forEach((li, i) => {
      li.classList.toggle('is-done', i + 1 < n);
      if (i + 1 === n) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
    });
    const h = $(`[data-step="${n}"] h2`, root); h.tabIndex = -1; h.focus({ preventScroll: true });
    root.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  };

  // ---- party size
  const partyEl = $('[data-party]', root);
  partyEl.innerHTML = Array.from({ length: rules.maxPartyOnline }, (_, i) => `<button type="button" data-n="${i + 1}" aria-pressed="false">${i + 1}</button>`).join('')
    + `<a class="party__more" href="${esc(rules.largePartyHref)}#enquire">${rules.maxPartyOnline + 1}+</a>`;
  partyEl.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-n]'); if (!b) return;
    state.party = Number(b.dataset.n); state.time = null;
    if (state.area !== 'any' && state.party > areaRule(rules, state.area).maxParty) state.area = 'any';
    paint();
  });

  // ---- seating area (optional): a list of buttons; templates may also draw a plan that picks them
  const areasEl = $('[data-areas]', root);
  if (areasEl && rules.areas?.length) {
    areasEl.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-area]');
      if (!b || b.getAttribute('aria-disabled') === 'true') return;
      state.area = b.dataset.area; state.time = null; paint();
    });
  }
  const paintAreas = () => {
    if (!areasEl || !rules.areas?.length) return;
    areasEl.innerHTML = [{ id: 'any', name: 'Anywhere', short: 'The first good table we have' }, ...rules.areas].map((a) => {
      const tooSmall = a.maxParty && state.party > a.maxParty;
      return `<button type="button" class="area" data-area="${esc(a.id)}" aria-pressed="${a.id === state.area}"${tooSmall ? ' aria-disabled="true"' : ''}>
        <b class="area__name">${esc(a.name)}</b><span class="area__short">${esc(a.short || '')}</span>
        ${a.maxParty ? `<span class="area__max">${tooSmall ? `Up to ${a.maxParty} guests` : `Tables for up to ${a.maxParty}`}</span>` : ''}</button>`;
    }).join('');
    root.dispatchEvent(new CustomEvent('areachange', { detail: { area: state.area, party: state.party } }));
  };

  // ---- calendar
  const cal = $('[data-cal]', root);
  const today = Data.isoDate();
  const last = Data.addDays(today, rules.bookingWindowDays);
  if (!state.date || Data.getDateStatus(rules, state.date, state.party, state.area).state === 'outside') state.date = null;
  state.month = (state.date || today).slice(0, 7);
  if (!state.date) {
    for (let d = today; d <= last; d = Data.addDays(d, 1)) {
      if (['available', 'limited'].includes(Data.getDateStatus(rules, d, state.party, state.area).state)) { state.date = d; break; }
    }
  }

  const paintCal = () => {
    const [y, m] = state.month.split('-').map(Number);
    const first = `${state.month}-01`;
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const lead = (Data.dayOfWeek(first) + 6) % 7; // Monday first
    const cells = [];
    for (let i = 0; i < lead; i++) cells.push('<span class="cal__pad" aria-hidden="true"></span>');
    for (let d = 1; d <= days; d++) {
      const iso = `${state.month}-${String(d).padStart(2, '0')}`;
      const st = Data.getDateStatus(rules, iso, state.party, state.area);
      const off = st.state === 'outside' || st.state === 'closed';
      const sel = iso === state.date;
      cells.push(`<button type="button" class="cal__day is-${st.state}${sel ? ' is-selected' : ''}${iso === today ? ' is-today' : ''}" data-date="${iso}" tabindex="${sel ? 0 : -1}" ${off ? 'aria-disabled="true"' : ''} aria-pressed="${sel}" aria-label="${esc(fmt(iso))}${st.label ? `, ${st.label}` : ''}">${d}</button>`);
    }
    const prevOk = state.month > today.slice(0, 7);
    const nextOk = state.month < last.slice(0, 7);
    cal.innerHTML = `<div class="cal__head">
        <button type="button" class="cal__nav" data-month="-1" ${prevOk ? '' : 'disabled'} aria-label="Previous month">‹</button>
        <h3 class="cal__title" aria-live="polite">${esc(new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${first}T12:00:00Z`)))}</h3>
        <button type="button" class="cal__nav" data-month="1" ${nextOk ? '' : 'disabled'} aria-label="Next month">›</button></div>
      <div class="cal__dow" aria-hidden="true">${['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => `<span>${d}</span>`).join('')}</div>
      <div class="cal__grid" role="group" aria-label="Choose a date">${cells.join('')}</div>
      <p class="cal__key small"><span class="is-available">Available</span><span class="is-limited">Few tables left</span><span class="is-full">Fully booked</span><span class="is-closed">Closed</span></p>`;
    if (!$('.cal__day[tabindex="0"]', cal)) $('.cal__day:not([aria-disabled])', cal)?.setAttribute('tabindex', '0');
  };
  cal.addEventListener('click', (e) => {
    const nav = e.target.closest('[data-month]');
    if (nav) {
      const [y, m] = state.month.split('-').map(Number);
      const d = new Date(Date.UTC(y, m - 1 + Number(nav.dataset.month), 1));
      state.month = d.toISOString().slice(0, 7); paintCal(); return;
    }
    const b = e.target.closest('[data-date]');
    if (!b || b.getAttribute('aria-disabled')) return;
    state.date = b.dataset.date; state.time = null; paint();
    $(`[data-date="${state.date}"]`, cal)?.focus();
  });
  cal.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7 }[e.key];
    const b = e.target.closest('[data-date]'); if (!step || !b) return;
    e.preventDefault();
    const next = Data.addDays(b.dataset.date, step);
    if (next < today || next > last) return;
    if (next.slice(0, 7) !== state.month) { state.month = next.slice(0, 7); paintCal(); }
    $$('.cal__day', cal).forEach((x) => x.setAttribute('tabindex', '-1'));
    const t = $(`[data-date="${next}"]`, cal); t.setAttribute('tabindex', '0'); t.focus();
  });

  // ---- times
  const timesEl = $('[data-times]', root);
  const waitEl = $('[data-waitlist]', root);
  const paintTimes = () => {
    waitEl.hidden = true;
    if (!state.date) { timesEl.innerHTML = '<p class="muted">Choose a date to see times.</p>'; return; }
    const day = Data.getAvailability(rules, state.date, state.party, state.area);
    if (!day.sittings.length) { timesEl.innerHTML = `<p class="muted">We're closed on ${esc(fmt(state.date))}. Choose another date.</p>`; return; }
    timesEl.innerHTML = day.sittings.map((s) => `<div class="times__group">
        <h4>${esc(s.label)} <span class="muted small">· ${esc(duration(sittingRule(rules, s.id).durationMinutes))} at the table</span></h4>
        <div class="times__list">${s.slots.map((t) => {
          const sel = t.time === state.time && s.id === state.sitting;
          return `<button type="button" class="slot is-${t.status}${sel ? ' is-selected' : ''}" data-time="${t.time}" data-sitting="${s.id}" aria-pressed="${sel}"${t.status === 'full' ? ' data-full' : ''}>
            <span>${t.time}</span>${t.status === 'limited' ? '<small>Few left</small>' : t.status === 'full' ? '<small>Full</small>' : ''}<span class="sr-only">${t.status === 'full' ? ', fully booked, join the waitlist' : t.status === 'limited' ? ', few tables left' : ''}</span></button>`;
        }).join('')}</div></div>`).join('');
    if (!day.sittings.some((s) => s.slots.some((t) => t.status !== 'full'))) {
      timesEl.insertAdjacentHTML('afterbegin', '<p class="times__full">Every table is taken on this date. Choose a full time to join the waitlist, or try another date.</p>');
    }
  };
  timesEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-time]'); if (!b) return;
    if (b.hasAttribute('data-full')) {
      waitEl.hidden = false;
      $('[data-waitlist-text]', waitEl).textContent = `${b.dataset.time} on ${fmt(state.date)} is fully booked for ${guests(state.party)}.`;
      waitEl.dataset.time = b.dataset.time;
      $('button', waitEl).focus();
      return;
    }
    state.time = b.dataset.time; state.sitting = b.dataset.sitting; paint();
    $('[data-next]', root).scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
  $('button', waitEl).addEventListener('click', async (e) => {
    const btn = e.currentTarget; btn.classList.add('is-loading');
    await Data.joinWaitlist();
    btn.classList.remove('is-loading'); waitEl.hidden = true;
    toast(`You're on the waitlist for ${waitEl.dataset.time}. We'll email you if a table opens (demo).`, 4200);
  });

  // ---- summary
  const summary = $('[data-summary]', root);
  const paintSummary = () => {
    const s = state.sitting && sittingRule(rules, state.sitting);
    summary.innerHTML = `<dl>
      <div><dt>Guests</dt><dd>${guests(state.party)}</dd></div>
      ${rules.areas?.length ? `<div><dt>Where</dt><dd>${esc(areaName(rules, state.area))}</dd></div>` : ''}
      <div><dt>Date</dt><dd>${state.date ? esc(longDate(state.date)) : '<span class="muted">Choose a date</span>'}</dd></div>
      <div><dt>Time</dt><dd>${state.time ? `${state.time} · ${esc(s.label)}` : '<span class="muted">Choose a time</span>'}</dd></div>
      ${s ? `<div><dt>Table for</dt><dd>About ${esc(duration(s.durationMinutes))}</dd></div>` : ''}</dl>
      ${state.party >= rules.guaranteeFromParty ? `<p class="summary__note">Tables of ${rules.guaranteeFromParty} or more are secured with a card. No charge unless you cancel within ${rules.cancellationHours} hours.</p>` : `<p class="summary__note">Free to cancel up to ${rules.cancellationHours} hours before.</p>`}`;
  };

  const paint = () => {
    $$('button[data-n]', partyEl).forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.n) === state.party)));
    paintAreas(); paintCal(); paintTimes(); paintSummary();
    $('[data-next]', root).disabled = !(state.date && state.time);
    $('[data-guarantee]', root).hidden = state.party < rules.guaranteeFromParty;
  };
  paint();

  $('[data-next]', root).addEventListener('click', () => go(2));
  $('[data-back]', root).addEventListener('click', () => go(1));
  $$('[data-edit-step]', root).forEach((b) => b.addEventListener('click', () => go(1)));

  // ---- confirm
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errors = validateForm(form);
    if (errors.length) { const sm = $('[data-error-summary]', form); sm.tabIndex = -1; sm.focus(); return; }
    const btn = $('button[type="submit"]', form);
    btn.classList.add('is-loading'); btn.disabled = true;
    // Only what the confirmation page needs is kept: first name and the table details.
    // Contact details, dietary needs and requests would go to the FoodOS API, never to storage.
    const payload = {
      firstName: form.fullname.value.trim().split(/\s+/)[0],
      party: state.party, date: state.date, time: state.time, sitting: state.sitting,
      ...(rules.areas?.length ? { area: state.area } : {}),
      occasion: form.occasion.value || null,
      guarantee: state.party >= rules.guaranteeFromParty
    };
    const booking = amending
      ? await Data.updateBooking(id, amending.ref, { ...payload, status: 'confirmed' })
      : await Data.createBooking(id, payload, rules.refPrefix);
    location.href = `booking.html?ref=${encodeURIComponent(booking.ref)}&${amending ? 'amended' : 'new'}=1`;
  });
}

/* ---------- manage booking ---------- */
function icsFile(booking, config, location) {
  const s = sittingRule(config.reservations, booking.sitting);
  const start = `${booking.date.replace(/-/g, '')}T${booking.time.replace(':', '')}00`;
  const endMins = Number(booking.time.slice(0, 2)) * 60 + Number(booking.time.slice(3)) + s.durationMinutes;
  const end = `${booking.date.replace(/-/g, '')}T${String(Math.floor(endMins / 60)).padStart(2, '0')}${String(endMins % 60).padStart(2, '0')}00`;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//FoodOS//Reservations//EN', 'BEGIN:VEVENT',
    `UID:${booking.ref}@foodos.example`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    `DTSTART;TZID=Europe/London:${start}`, `DTEND;TZID=Europe/London:${end}`,
    `SUMMARY:${s.label} at ${config.business.name}`,
    `DESCRIPTION:Table for ${booking.party}${booking.area && booking.area !== 'any' ? ` in ${areaName(config.reservations, booking.area).replace(/^The /, 'the ')}` : ''}. Booking reference ${booking.ref}.`,
    `LOCATION:${location.address.join(', ').replace(/,/g, '\\,')}`, 'END:VEVENT', 'END:VCALENDAR'];
  return URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar' }));
}

export async function initManageBooking(root, { config }) {
  const rules = config.reservations;
  const params = new URLSearchParams(location.search);
  const [loc] = await Data.getLocations();
  const out = $('[data-booking-view]', root);
  const lookup = $('[data-booking-lookup]', root);
  const ref = params.get('ref');
  let booking = ref ? Data.getBooking(config.templateId, ref) : null;

  if (!booking) {
    lookup.hidden = false;
    if (ref) $('[data-lookup-msg]', lookup).hidden = false;
    lookup.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = lookup.ref.value.trim().toUpperCase();
      if (!v) { lookup.ref.focus(); return; }
      location.href = `booking.html?ref=${encodeURIComponent(v)}`;
    });
    const recent = Data.getBookings(config.templateId).filter((b) => b.status === 'confirmed').slice(0, 3);
    if (recent.length) {
      $('[data-recent]', lookup).innerHTML = `<p class="small muted">Bookings made on this device:</p><ul class="recent">${recent.map((b) => `<li><a href="booking.html?ref=${esc(b.ref)}">${esc(b.ref)} · ${esc(fmt(b.date))} at ${esc(b.time)}</a></li>`).join('')}</ul>`;
    }
    return;
  }

  const render = () => {
    const s = sittingRule(rules, booking.sitting);
    const cancelled = booking.status === 'cancelled';
    const past = booking.date < Data.isoDate();
    const title = cancelled ? 'Your booking is cancelled'
      : params.has('new') ? `Your table is booked, ${booking.firstName}` : params.has('amended') ? 'Your booking is updated' : `Your booking, ${booking.firstName}`;
    out.innerHTML = `<div class="ticket${cancelled ? ' is-cancelled' : ''}">
      <p class="eyebrow">${cancelled ? 'Cancelled' : 'Confirmed'} · Reference <strong>${esc(booking.ref)}</strong></p>
      <h1 class="ticket__title" tabindex="-1">${esc(title)}</h1>
      <dl class="ticket__grid">
        <div><dt>Date</dt><dd>${esc(longDate(booking.date))}</dd></div>
        <div><dt>Time</dt><dd>${esc(booking.time)} · ${esc(s.label)}</dd></div>
        <div><dt>Guests</dt><dd>${esc(guests(booking.party))}</dd></div>
        ${booking.area ? `<div><dt>Seating</dt><dd>${esc(areaName(rules, booking.area))}</dd></div>` : ''}
        <div><dt>Table for</dt><dd>About ${esc(duration(s.durationMinutes))}</dd></div>
        ${booking.occasion ? `<div><dt>Occasion</dt><dd>${esc(booking.occasion)}</dd></div>` : ''}
        <div><dt>Where</dt><dd>${loc.address.map(esc).join(', ')}</dd></div>
      </dl>
      ${cancelled ? `<p>We've released your table. Nothing has been charged.</p><a class="btn btn--primary" href="reservations.html?party=${booking.party}${booking.area && booking.area !== 'any' ? `&area=${esc(booking.area)}` : ''}">Book another table</a>`
        : `<p class="ticket__note">${booking.guarantee ? `Your table is secured with a card. If you cancel within ${rules.cancellationHours} hours we charge £${rules.noShowFeePerGuest} per guest.` : `Free to cancel up to ${rules.cancellationHours} hours before.`} A confirmation email would be sent to you on the live site.</p>
        <div class="ticket__actions">
          ${booking.time && booking.date ? `<a class="btn btn--primary" href="${icsFile(booking, config, loc)}" download="${esc(config.business.name.replace(/\s+/g, '-'))}-${esc(booking.ref)}.ics">Add to calendar</a>` : ''}
          ${past ? '' : `<a class="btn btn--ghost" href="reservations.html?amend=${esc(booking.ref)}">Change booking</a>
          <button type="button" class="btn btn--ghost" data-cancel>Cancel booking</button>`}
        </div>`}
    </div>`;
    $('[data-cancel]', out)?.addEventListener('click', () => dlg.showModal());
  };

  const dlg = $('[data-cancel-dialog]', root);
  $('[data-cancel-keep]', dlg).addEventListener('click', () => dlg.close());
  $('[data-cancel-confirm]', dlg).addEventListener('click', async (e) => {
    const btn = e.currentTarget; btn.classList.add('is-loading'); btn.disabled = true;
    booking = await Data.updateBooking(config.templateId, booking.ref, { status: 'cancelled' });
    btn.classList.remove('is-loading'); btn.disabled = false;
    dlg.close(); params.delete('new'); params.delete('amended'); render();
    $('.ticket__title', out).focus();
    toast('Booking cancelled');
  });
  render();
  $('.ticket__title', out).focus();
}
