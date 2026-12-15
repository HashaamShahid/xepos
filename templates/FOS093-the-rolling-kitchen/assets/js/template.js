// The Rolling Kitchen (FOS093) page wiring. A taco truck with a weekly route: each stop is a FoodOS
// location with its own hours (the winter market has a season), so "where's the truck today?",
// the route strip and order-ahead slots all come from the same data. Events and truck hire live in
// content.json. Ordering, checkout and tracking run on the shared FoodOS modules.
import { $, $$, esc, money, moneyShort, setLocale } from '../../../../shared/js/format.js';
import * as Data from '../../../../shared/js/demo-data-service.js';
import * as Basket from '../../../../shared/js/basket.js';
import { initNavigation } from '../../../../shared/js/navigation.js';
import { configureOrdering, initOrderPage, mountProductGrid, DIET_CODES } from '../../../../shared/js/ordering.js';
import { initCheckout } from '../../../../shared/js/checkout.js';
import { initTracking } from '../../../../shared/js/tracking.js';
import { initForm, RULES } from '../../../../shared/js/forms.js';
import { initOfferBar } from '../../../../shared/js/offer-bar.js';
import { img } from '../../../../shared/js/media.js';

const page = document.body.dataset.page;
const S = { config: null, menu: null, content: null, locations: [], mediaById: {} };

/* ---------- small helpers ---------- */
const fmt = (iso, o) => new Intl.DateTimeFormat('en-GB', { ...o, timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
const dayShort = (iso) => fmt(iso, { weekday: 'short' });
const dateShort = (iso) => fmt(iso, { weekday: 'short', day: 'numeric', month: 'short' });
const dateLong = (iso) => fmt(iso, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const dayMonth = (iso) => fmt(iso, { day: 'numeric', month: 'short' });
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);
const photo = (id, o) => img(S.mediaById[id], o);
const mapsHref = (l) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(l.address.join(', '))}`;
const orderHref = (l) => `order.html?mode=collection&location=${encodeURIComponent(l.id)}`;
const star = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m12 2 3 6.9 7.5.7-5.7 5 1.7 7.4L12 18.3 5.5 22l1.7-7.4-5.7-5 7.5-.7z"/></svg>';
const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

async function boot() {
  const [config, menu, content, locations, media] = await Promise.all([Data.getConfig(), Data.getMenu(), Data.getContent(), Data.getLocations(), Data.getMedia()]);
  Object.assign(S, { config, menu, content, locations, mediaById: Object.fromEntries(media.map((m) => [m.id, m])) });
  setLocale(config.business.locale, config.business.currency);
  Basket.initBasket(config.templateId);
  Basket.reprice(menu.byId);
  initNavigation();
  initOfferBar(undefined, { href: 'events.html' }).catch(() => {});
  configureOrdering({ renderMedia, menu, config });
  paintStopPill();
  paintFooterRoute();
  await PAGES[page]?.({ config, menu, content, locations, media });
}

/** Menu photos: self-hosted WebP sets. Cards hide the photo from screen readers; the product dialog describes it. */
function renderMedia(product, art, { large = false } = {}) {
  const ph = product.photo;
  if (!ph) return `<div class="media-fallback" aria-hidden="true">${esc(product.name.charAt(0))}</div>`;
  const set = ph.widths.map((w) => `${ph.src}-${w}.webp ${w}w`).join(', ');
  const sizes = large ? '(max-width: 719px) 100vw, 520px' : '(max-width: 599px) 50vw, (max-width: 1099px) 33vw, 300px';
  return `<img class="photo" src="${esc(ph.src)}-800.webp" srcset="${esc(set)}" sizes="${sizes}" width="${ph.width}" height="${ph.height}" alt="${large ? esc(ph.alt) : ''}" loading="lazy" decoding="async">`;
}

/* ---------- the route: which stop the truck is at on any date ---------- */
function stopOn(iso) {
  const day = Data.dayOfWeek(iso);
  for (const l of S.locations) {
    if (Data.closedOn(l, iso)) continue;
    const h = Data.hoursFor(l, day);
    if (h) return { stop: l, hours: h };
  }
  return null;
}
const isBreak = (iso) => S.locations.every((l) => (l.closedDates || []).some((d) => d === iso || d === iso.slice(5)));
const offLabel = (iso) => (isBreak(iso) ? S.content.truck.offDays.break : S.content.truck.offDays[Data.dayOfWeek(iso)] || 'Off the road');
const dayLabel = (n, iso) => (n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : dateShort(iso));
const hoursText = (h) => `${h.open}–${h.close}`;

/** The days ahead: [{ n, iso, stop, hours }] (stop null on days off). */
function route(days) {
  const today = Data.isoDate();
  return Array.from({ length: days }, (_, n) => { const iso = Data.addDays(today, n); return { n, iso, ...(stopOn(iso) || { stop: null, hours: null }) }; });
}

/** Where the truck is right now, later today, or next. */
function nowState() {
  const now = Data.londonNow();
  const days = route(22);
  const t = days[0];
  let state = 'off';
  if (t.stop) {
    if (now.minutes < toMin(t.hours.open)) state = 'later';
    else if (now.minutes < toMin(t.hours.close)) state = 'open';
    else state = 'done';
  }
  const next = days.find((d) => d.stop && (d.n > 0 || state === 'later' || state === 'open'));
  const after = days.find((d) => d.stop && d.n > 0);
  return { today: t, state, next, after, mins: t.hours ? toMin(t.hours.close) - now.minutes : 0 };
}
const statusChip = (s) => {
  if (s.state === 'open') return `<span class="status is-open">Hatch open · until ${esc(s.today.hours.close)}</span>`;
  if (s.state === 'later') return `<span class="status is-later">Opens at ${esc(s.today.hours.open)}</span>`;
  if (s.state === 'done') return '<span class="status is-closed">Done for today</span>';
  return `<span class="status is-closed">${esc(offLabel(s.today.iso))}</span>`;
};
const nextLine = (d) => (d ? `${d.n === 1 ? 'Tomorrow' : d.n < 7 ? dayShort(d.iso) : dateShort(d.iso)} · ${d.stop.name} · ${d.hours.open}` : 'Check back soon');

function paintStopPill() {
  const pill = $('[data-stop-pill]');
  if (!pill) return;
  const s = nowState();
  const text = $('[data-stop-pill-text]', pill);
  pill.classList.toggle('is-open', s.state === 'open');
  if (s.state === 'open') text.textContent = `Here now: ${s.today.stop.short} · till ${s.today.hours.close}`;
  else if (s.state === 'later') text.textContent = `Today ${s.today.hours.open}: ${s.today.stop.short}`;
  else text.textContent = s.after ? `Next: ${s.after.n === 1 ? 'tomorrow' : s.after.n < 7 ? dayShort(s.after.iso) : dayMonth(s.after.iso)} · ${s.after.stop.short}` : 'Where\'s the truck?';
  pill.setAttribute('aria-label', `${text.textContent}. See this week's stops`);
}

function paintFooterRoute() {
  const el = $('[data-footer-route]');
  if (!el) return;
  el.innerHTML = route(7).map((d) => `<li class="${d.n === 0 ? 'is-today' : ''}${d.stop ? '' : ' is-off'}"><span class="ftr__day">${esc(d.n === 0 ? 'Today' : dayShort(d.iso))}</span>
    <span class="ftr__stop">${d.stop ? esc(d.stop.short) : esc(isBreak(d.iso) ? 'Winter break' : 'Prep day')}</span>${d.stop ? `<span class="ftr__hrs">${esc(hoursText(d.hours))}</span>` : ''}</li>`).join('');
}

/** The marigold ticket (home hero) and the "right now" bar (find us). */
function ticketHtml(s, { compact = false } = {}) {
  const t = s.today;
  const lead = t.stop
    ? `<p class="ticket__where">${esc(t.stop.name)}</p><p class="ticket__area">${esc(t.stop.area)}</p>
       <p class="ticket__hours"><span class="sr-only">Hatch open </span>${esc(hoursText(t.hours))}</p>${statusChip(s)}`
    : `<p class="ticket__where">${esc(offLabel(t.iso))}</p>${statusChip(s)}`;
  const target = s.state === 'open' || s.state === 'later' ? t : s.next;
  const cta = target ? `<a class="btn btn--primary ticket__cta" href="${orderHref(target.stop)}">${target === t ? 'Order ahead for here' : `Order ahead for ${esc(dayShort(target.iso))}`}</a>` : '';
  const next = s.state === 'open' || s.state === 'later' ? s.after : s.next;
  return `<h2 class="ticket__kicker"${compact ? '' : ' id="ticket-h"'}>Today <span>${esc(dateShort(t.iso))}</span></h2>${lead}
    <div class="ticket__foot">${cta}${t.stop ? `<a class="link ticket__dir" href="${mapsHref(t.stop)}" target="_blank" rel="noopener">Directions<span class="sr-only"> to ${esc(t.stop.name)} (opens in a new tab)</span></a>` : ''}</div>
    <p class="ticket__next"><span>Next stop</span> ${esc(nextLine(next))}</p>`;
}

function routeCard(d) {
  if (!d.stop) {
    return `<li class="rday is-off"><figure class="rday__ph">${photo('maggie', { sizes: '(min-width: 1100px) 14vw, (min-width: 700px) 30vw, 70vw', className: 'rday__img', alt: '' })}</figure>
      <div class="rday__body"><p class="rday__day">${esc(dayLabel(d.n, d.iso))}</p><p class="rday__name">${esc(isBreak(d.iso) ? 'Winter break' : 'Prep day')}</p><p class="rday__meta">${esc(isBreak(d.iso) ? 'Back 5 January' : 'Pressing tortillas')}</p></div></li>`;
  }
  const s = d.n === 0 ? nowState() : null;
  return `<li class="rday${d.n === 0 ? ' is-today' : ''}"><figure class="rday__ph">${photo(d.stop.photo, { sizes: '(min-width: 1100px) 14vw, (min-width: 700px) 30vw, 70vw', className: 'rday__img', alt: '' })}<span class="rday__kind">${esc(d.stop.kind)}</span></figure>
    <div class="rday__body"><p class="rday__day">${esc(dayLabel(d.n, d.iso))}</p><p class="rday__name">${esc(d.stop.name)}</p>
    <p class="rday__meta">${esc(hoursText(d.hours))}</p>${s ? statusChip(s) : ''}
    <a class="rday__go" href="${orderHref(d.stop)}">Order ahead<span class="sr-only"> for ${esc(d.stop.name)}, ${esc(dayLabel(d.n, d.iso))}</span></a></div></li>`;
}

/* ---------- events and hire ---------- */
const evEnd = (e) => e.to || e.from;
const upcoming = () => S.content.events.filter((e) => evEnd(e) >= Data.isoDate());
const evDates = (e) => (e.to ? `${dayMonth(e.from)} – ${dayMonth(e.to)} ${e.to.slice(0, 4)}` : dateLong(e.from));
const EV_TYPE = { market: 'Market', special: 'Night market', ticketed: 'Tickets', festival: 'Festival', break: 'Day off' };
function evCard(e, { big = false } = {}) {
  const today = Data.isoDate();
  const on = e.from <= today && evEnd(e) >= today;
  const stop = e.order && S.locations.find((l) => l.id === e.order);
  const actions = [
    stop && !isBreak(today) ? `<a class="btn btn--primary btn--sm" href="${orderHref(stop)}">Order ahead</a>` : '',
    e.type === 'ticketed' ? `<a class="btn btn--primary btn--sm" href="contact.html?topic=tickets&amp;event=${esc(e.id)}">Book tickets<span class="sr-only"> for ${esc(e.title)}</span></a>` : ''
  ].join('');
  return `<li class="ev ev--${esc(e.type)}" id="${esc(e.id)}"><figure class="ev__ph">${photo(e.photo, { sizes: big ? '(min-width: 900px) 30vw, 100vw' : '(min-width: 900px) 25vw, 100vw', className: 'ev__img', alt: '' })}
      <span class="ev__date" aria-hidden="true"><b>${esc(fmt(e.from, { day: 'numeric' }))}</b>${esc(fmt(e.from, { month: 'short' }))}</span></figure>
    <div class="ev__body"><p class="ev__type">${esc(EV_TYPE[e.type])}${on ? ' · <strong>On now</strong>' : ''}</p>
      <h3 class="ev__title">${esc(e.title)}</h3>
      <p class="ev__when">${esc(evDates(e))}${e.days ? ` · ${esc(e.days)}` : ''}</p>
      <p class="ev__where">${esc(e.where)}</p>
      ${big ? `<p class="ev__blurb">${esc(e.blurb)}</p>` : ''}
      <p class="ev__price">${esc(e.price || '')}${e.left ? ` · <strong>${e.left} of ${e.capacity} places left</strong>` : ''}</p>
      ${actions ? `<p class="ev__actions">${actions}</p>` : ''}</div></li>`;
}

const isPeak = (iso) => { const m = Number(iso.slice(5, 7)); const d = Data.dayOfWeek(iso); return (d === 5 || d === 6) && m >= 5 && m <= 9; };
function hireEstimate({ pkg, guests, miles, date }) {
  const H = S.content.hire;
  const p = H.packages.find((x) => x.id === pkg) || H.packages[0];
  const food = p.perHead * guests;
  const peak = date ? isPeak(date) : false;
  const min = peak ? H.minimumSpend.peak : H.minimumSpend.standard;
  const topUp = Math.max(0, min - food);
  const extraMiles = Math.max(0, miles - H.freeMiles);
  const travel = extraMiles * H.perMile * 2;
  const total = food + topUp + travel;
  return { p, food, peak, min, topUp, extraMiles, travel, total, deposit: Math.round(total * H.deposit), perGuest: total / guests };
}
function saturdaysLeft(year, month) {
  const booked = new Set(S.content.hire.booked);
  let free = 0;
  for (let d = 1; d <= 31; d++) {
    const iso = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (Number(iso.slice(5, 7)) !== month || Number.isNaN(Date.parse(iso))) continue;
    if (Data.dayOfWeek(iso) === 6 && !booked.has(iso)) free++;
  }
  return free;
}

/* ---------- pages ---------- */
const PAGES = {
  async home({ menu, content }) {
    $('[data-today-ticket]').innerHTML = ticketHtml(nowState());
    $('[data-route]').innerHTML = route(7).map(routeCard).join('');
    mountProductGrid($('[data-faves]'), menu.products.filter((p) => p.featured).slice(0, 8));
    $('[data-next-events]').innerHTML = `<ol class="evrow" role="list">${upcoming().filter((e) => e.type !== 'break').slice(0, 3).map((e) => evCard(e)).join('')}</ol>`;
    $('[data-reviews]').innerHTML = content.reviews.map((r) => `<li class="review"><p class="review__stars" role="img" aria-label="${r.rating} out of 5 stars">${star.repeat(r.rating)}</p>
      <blockquote><p>${esc(r.text)}</p></blockquote><p class="review__who"><strong>${esc(r.name)}</strong> · ${esc(r.where)}</p></li>`).join('');
    const left = saturdaysLeft(2027, 6);
    $('[data-hire-left]').textContent = `${left} ${left === 1 ? 'Saturday' : 'Saturdays'} left in June 2027`;
  },

  async menu({ menu }) {
    const nav = $('[data-menu-nav]');
    nav.innerHTML = menu.categories.map((c) => `<a href="#m-${esc(c.id)}">${esc(c.short)}</a>`).join('');
    const list = $('[data-menu]');
    const row = (p) => `<li class="mrow" data-diet="${esc((p.dietary || []).join(' '))}">
      <figure class="mrow__ph">${renderMedia(p)}</figure>
      <div class="mrow__body"><h3 class="mrow__name">${esc(p.name)} ${dietBadges(p)}</h3><p class="mrow__desc">${esc(p.description)}</p>
        <p class="mrow__meta">${p.calories ? `${p.calories} kcal · ` : ''}${p.allergens.length ? `Contains ${esc(p.allergens.map((a) => menu.allergenKeys[a].toLowerCase()).join(', '))}` : 'No major allergens'}</p></div>
      <div class="mrow__side"><p class="mrow__price">${money(p.price)}</p><a class="btn btn--sm btn--ghost" href="order.html?add=${esc(p.id)}">Order<span class="sr-only"> ${esc(p.name)}</span></a></div></li>`;
    list.innerHTML = menu.categories.map((c) => `<section class="mcat" id="m-${esc(c.id)}" aria-labelledby="m-${esc(c.id)}-h">
      <header class="mcat__head"><h2 id="m-${esc(c.id)}-h">${esc(c.name)}</h2><p class="muted">${esc(c.blurb)}</p></header>
      <ul class="mcat__list" role="list">${menu.products.filter((p) => p.categoryId === c.id).map(row).join('')}</ul></section>`).join('');
    const live = $('[data-menu-live]');
    $('[data-menu-diet]').addEventListener('click', (e) => {
      const b = e.target.closest('[data-diet]'); if (!b) return;
      const on = b.getAttribute('aria-pressed') !== 'true';
      $$('[data-diet]', b.parentElement).forEach((x) => x.setAttribute('aria-pressed', String(x === b && on)));
      const want = on ? b.dataset.diet : null;
      let shown = 0;
      $$('.mrow', list).forEach((r) => {
        const d = r.dataset.diet.split(' ');
        const ok = !want || d.includes(want) || (want === 'vegetarian' && d.includes('vegan'));
        r.hidden = !ok; if (ok) shown++;
      });
      $$('.mcat', list).forEach((s) => { s.hidden = !$$('.mrow:not([hidden])', s).length; });
      live.textContent = want ? `Showing ${shown} ${want} dishes` : 'Showing the whole menu';
    });
  },

  async order() {
    // Start on the stop the truck is at today, or its next one.
    const c = Basket.getContext();
    const p = new URLSearchParams(location.search);
    if (!p.get('location') && !(c.mode === 'collection' && S.locations.some((l) => l.id === c.locationId))) {
      const s = nowState(); const target = s.state === 'open' || s.state === 'later' ? s.today : s.next;
      if (target) Basket.setContext({ mode: 'collection', locationId: target.stop.id, postcode: null });
    }
    await initOrderPage(document);
    // Each stop says which day it's on: easier than reading hours.
    $$('.locopt').forEach((opt) => {
      const id = $('input', opt).value; const d = route(14).find((x) => x.stop?.id === id);
      const meta = $('.small', opt);
      if (meta) meta.textContent = d ? `${d.n === 0 ? 'Today' : d.n === 1 ? 'Tomorrow' : dateShort(d.iso)} · ${hoursText(d.hours)}` : 'Not on the route for the next two weeks';
    });
  },

  async checkout({ config, menu }) {
    await initCheckout(document, { config, menu });
    const note = $('[data-pickup-note]');
    const paint = () => {
      const l = S.locations.find((x) => x.id === Basket.getContext().locationId);
      note.textContent = l ? `${l.look} ${l.address.join(', ')}.` : '';
    };
    paint(); Basket.onChange(paint);
  },

  async confirmation({ config }) {
    initTracking(document, { config });
    const ref = new URLSearchParams(location.search).get('ref');
    const order = Data.getOrder(config.templateId, ref) || config.ordering.tracking.sampleOrder;
    const l = S.locations.find((x) => x.id === order.locationId) || S.locations[0];
    const n = /^\+(\d+) /.exec(order.time || '')?.[1];
    const iso = Data.addDays(Data.isoDate(), Number(n || 0));
    const h = Data.hoursFor(l, Data.dayOfWeek(iso));
    $('[data-pickup]').insertAdjacentHTML('beforeend', `<figure class="pickup__ph">${photo(l.photo, { sizes: '(min-width: 1000px) 400px, 100vw', className: 'pickup__img', alt: '' })}</figure>
      <p class="pickup__name">${esc(l.name)}</p><address>${l.address.map(esc).join('<br>')}</address>
      ${h ? `<p class="small">Hatch open ${esc(hoursText(h))} on ${esc(fmt(iso, { weekday: 'long', day: 'numeric', month: 'long' }))}</p>` : ''}
      <p class="pickup__look">${esc(l.look)}</p>
      <p><a class="link" href="${mapsHref(l)}" target="_blank" rel="noopener">Directions<span class="sr-only"> to ${esc(l.name)} (opens in a new tab)</span></a></p>`);
  },

  async locations({ content }) {
    const s = nowState();
    $('[data-now]').insertAdjacentHTML('beforeend', `<div class="ticket ticket--wide">${ticketHtml(s, { compact: true })}</div>`);
    $('[data-calendar]').innerHTML = route(14).map((d) => `<tr class="${d.n === 0 ? 'is-today' : ''}${d.stop ? '' : ' is-off'}">
      <th scope="row">${esc(d.n === 0 ? `Today, ${dateShort(d.iso)}` : d.n === 1 ? `Tomorrow, ${dateShort(d.iso)}` : dateShort(d.iso))}</th>
      <td>${d.stop ? `<a class="link" href="#${esc(d.stop.id)}">${esc(d.stop.name)}</a> <span class="muted small">${esc(d.stop.kind)}</span><span class="cal__m">${esc(hoursText(d.hours))}</span>` : `<span class="muted">${esc(offLabel(d.iso))}</span>`}</td>
      <td class="cal__hrs">${d.stop ? esc(hoursText(d.hours)) : '–'}</td>
      <td>${d.stop && d.n <= 7 ? `<a class="btn btn--sm btn--ghost" href="${orderHref(d.stop)}">Order ahead<span class="sr-only"> for ${esc(dateShort(d.iso))}</span></a>` : ''}</td></tr>`).join('');
    $('[data-stops]').innerHTML = S.locations.map((l) => {
      const st = Data.getOpenStatus(l);
      const season = l.openFrom ? `<p class="stop__season">${esc(`${dayMonth(l.openFrom)} to ${dayMonth(l.openUntil)} ${l.openUntil.slice(0, 4)}`)}</p>` : '';
      return `<article class="stop" id="${esc(l.id)}" aria-labelledby="${esc(l.id)}-h"><figure class="stop__ph">${photo(l.photo, { sizes: '(min-width: 1000px) 30vw, (min-width: 640px) 45vw, 100vw', className: 'stop__img', alt: '' })}<span class="rday__kind">${esc(l.kind)}</span></figure>
        <div class="stop__body"><h3 id="${esc(l.id)}-h" class="stop__name">${esc(l.name)}</h3>${season}
          <dl class="stop__hours">${l.hours.map((h) => `<div><dt>${esc(h.days)}</dt><dd>${esc(hoursText(h))}</dd></div>`).join('')}</dl>
          <span class="status ${st.open ? 'is-open' : 'is-closed'}">${esc(st.label)}</span>
          <p>${esc(l.note)}</p><p class="stop__look"><strong>Finding us:</strong> ${esc(l.look)}</p>
          <address>${l.address.map(esc).join(', ')}</address>
          <p class="stop__actions"><a class="btn btn--primary btn--sm" href="${orderHref(l)}">Order ahead</a><a class="link" href="${mapsHref(l)}" target="_blank" rel="noopener">Directions<span class="sr-only"> to ${esc(l.name)} (opens in a new tab)</span></a></p></div></article>`;
    }).join('');
    $('[data-summer]').innerHTML = content.summerRoute.map((r) => `<div><dt>${esc(r.day)}</dt><dd><strong>${esc(r.stop)}</strong><span class="muted"> · ${esc(r.note)}</span></dd></div>`).join('');

    // Follow the truck
    const form = $('[data-alerts-form]');
    $('[data-alert-stops]').innerHTML = S.locations.map((l, i) => `<label class="check"><input type="checkbox" name="stops" value="${esc(l.id)}" id="alert-stop-${esc(l.id)}"${i === 0 ? ' data-rules="stopsChosen"' : ''}><span>${esc(l.name)} <small class="muted">${esc(l.hours.map((h) => h.days).join(', '))}</small></span></label>`).join('');
    RULES.stopsChosen = () => $$('input[name="stops"]:checked', form).length > 0 || 'Choose at least one stop';
    form.addEventListener('change', (e) => {
      if (e.target.name === 'channel') {
        $('[data-channel-email]', form).hidden = e.target.value !== 'email';
        $('[data-channel-sms]', form).hidden = e.target.value !== 'sms';
      }
    });
    initForm(form, {
      onSubmit: () => Data.submitEnquiry('alerts'),
      onSuccess: (res, panel) => {
        const names = $$('input[name="stops"]:checked', form).map((c) => S.locations.find((l) => l.id === c.value).name);
        const by = form.channel.value === 'sms' ? 'a text' : 'an email';
        panel.innerHTML = `<h3>You're following ${esc(names.join(', ').replace(/, ([^,]*)$/, ' and $1'))}</h3><p>The route arrives by ${by} every Monday at 8am. Demo: nothing was sent and nothing was saved.</p>`;
      }
    });
  },

  async events({ content }) {
    const list = $('[data-events]');
    const paint = (type) => {
      const evs = upcoming().filter((e) => type === 'all' || e.type === type || (type === 'market' && e.type === 'special'));
      list.innerHTML = evs.map((e) => evCard(e, { big: true })).join('');
      $('[data-ev-live]').textContent = `${evs.length} ${evs.length === 1 ? 'event' : 'events'}`;
    };
    paint('all');
    $('[data-ev-filter]').addEventListener('click', (e) => {
      const b = e.target.closest('[data-type]'); if (!b) return;
      $$('[data-type]', b.parentElement).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      paint(b.dataset.type);
    });
    hire(content.hire);
  },

  async about({ content }) {
    $('[data-story-lede]').textContent = content.story.lede;
    $('[data-story]').innerHTML = content.story.paras.map((p) => `<p>${esc(p)}</p>`).join('');
    $('[data-facts]').innerHTML = content.story.facts.map((f) => `<div><dt>${esc(f.k)}</dt><dd>${esc(f.v)}</dd></div>`).join('');
    $('[data-crew]').innerHTML = content.crew.map((c) => `<li><strong>${esc(c.name)}</strong> <span class="muted">${esc(c.role)}</span></li>`).join('');
  },

  async contact({ content }) {
    const form = $('[data-contact-form]');
    const ticketed = content.events.filter((e) => e.type === 'ticketed' && e.from >= Data.isoDate());
    $('[data-ticket-events]').innerHTML = ticketed.map((e) => `<option value="${esc(e.id)}">${esc(e.title)} · ${esc(dateShort(e.from))}</option>`).join('');
    const ticketNote = () => {
      const e = ticketed.find((x) => x.id === form.event.value); if (!e) return;
      const each = Number((e.price.match(/£(\d+)/) || [])[1] || 0);
      const qty = Number(form.qty.value);
      $('[data-ticket-note]').textContent = `${e.left} of ${e.capacity} places left. ${qty} × £${each} = £${qty * each}, paid when we confirm by email.`;
    };
    const showTopic = (t) => $$('[data-topic-panel]', form).forEach((p) => { p.hidden = p.dataset.topicPanel !== t; });
    form.addEventListener('change', (e) => {
      if (e.target.name === 'topic') showTopic(e.target.value);
      if (e.target.name === 'event' || e.target.name === 'qty') ticketNote();
    });
    const q = new URLSearchParams(location.search);
    const topic = q.get('topic');
    if (topic && form.querySelector(`input[name="topic"][value="${CSS.escape(topic)}"]`)) {
      form.querySelector(`input[name="topic"][value="${CSS.escape(topic)}"]`).checked = true;
      showTopic(topic);
    }
    if (q.get('event') && ticketed.some((e) => e.id === q.get('event'))) form.event.value = q.get('event');
    ticketNote();
    const s = nowState();
    $('[data-contact-now]').innerHTML = s.state === 'open' ? `<span class="status is-open">Trading now at ${esc(s.today.stop.name)}</span>` : `<span class="status is-closed">Next trading ${esc(nextLine(s.next))}</span>`;
    $('[data-faqs]').innerHTML = content.faqs.map((f) => `<details class="faq__item"><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('');
    initForm(form, {
      onSubmit: () => Data.submitEnquiry(form.topic.value === 'tickets' ? 'tickets' : 'contact'),
      onSuccess: (res, panel) => {
        const t = form.topic.value;
        const msg = t === 'tickets' ? `We'll hold ${esc(form.qty.value)} places and email you to pay.` : t === 'stop' ? 'We read every suggestion on Monday mornings.' : 'We reply within two working days.';
        panel.innerHTML = `<h3>Thanks, ${esc(form.name.value.split(' ')[0])}. Message sent.</h3><p>${msg} Your reference is <strong>${esc(res.ref)}</strong>. Demo: nothing was sent.</p>`;
      }
    });
  },

  async allergens({ menu }) {
    const keys = Object.entries(menu.allergenKeys);
    $('[data-allergen-table]').innerHTML = `<table class="dtable allergen-table"><caption class="sr-only">Allergens in each dish (sample data)</caption>
      <thead><tr><th scope="col">Dish</th>${keys.map(([, v]) => `<th scope="col"><span>${esc(v)}</span></th>`).join('')}</tr></thead>
      <tbody>${menu.categories.map((c) => `<tr class="allergen-table__cat"><th scope="rowgroup" colspan="${keys.length + 1}">${esc(c.name)}</th></tr>${menu.products.filter((p) => p.categoryId === c.id).map((p) => `<tr><th scope="row">${esc(p.name)}</th>${keys.map(([k, v]) => (p.allergens || []).includes(k) ? `<td class="has"><span aria-hidden="true">●</span><span class="sr-only">Contains ${esc(v)}</span></td>` : '<td><span class="sr-only">No</span></td>').join('')}</tr>`).join('')}`).join('')}</tbody></table>`;
  }
};

function dietBadges(p) {
  return (p.dietary || []).map((d) => `<abbr class="diet diet--${d}" title="${esc(S.menu.dietaryKeys[d])}">${DIET_CODES[d] || ''}</abbr>`).join('')
    + (p.spicy ? `<span class="heat" role="img" aria-label="Spice level ${p.spicy} of 3">${'<i></i>'.repeat(p.spicy)}</span>` : '');
}

/* ---------- book the truck: packages, date check and a live price ---------- */
function hire(H) {
  $('[data-hire-packages]').innerHTML = H.packages.map((p) => `<article class="hpk${p.featured ? ' is-featured' : ''}">
    ${p.featured ? '<p class="hpk__flag">Most booked</p>' : ''}<h3>${esc(p.name)}</h3><p class="hpk__price"><b>${moneyShort(p.perHead)}</b> a guest</p>
    <p class="muted">${esc(p.blurb)}</p><ul>${p.includes.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></article>`).join('');
  const form = $('[data-hire-form]');
  $('[data-occasions]').innerHTML = H.occasions.map((o) => `<option>${esc(o)}</option>`).join('');
  $('[data-hire-options]').innerHTML = H.packages.map((p) => `<label class="pkopt"><input type="radio" name="pkg" value="${esc(p.id)}"${p.featured ? ' checked' : ''}>
    <span class="pkopt__body"><strong>${esc(p.name)}</strong> <span class="pkopt__price">${moneyShort(p.perHead)} a guest</span><small>${esc(p.blurb)}</small></span></label>`).join('');
  const today = Data.isoDate();
  const minIso = Data.addDays(today, 14);
  form.date.min = minIso;
  form.date.max = Data.addDays(today, 730);
  const booked = new Set(H.booked);
  RULES.hireDate = (v) => {
    if (!v) return true;
    if (v < minIso) return 'We need at least two weeks\' notice. Text the truck for anything sooner.';
    if (v > form.date.max) return 'We take bookings up to two years ahead.';
    if (booked.has(v)) return `Maggie's already booked on ${dateShort(v)}. Try the day before or after.`;
    return true;
  };
  RULES.guests = (v) => (v === '' || (Number(v) >= H.minGuests && Number(v) <= H.maxGuests)) || `Enter a number of guests from ${H.minGuests} to ${H.maxGuests}`;
  // Late-night tacos default for weddings in the evening is a choice, not a rule: leave it to the customer.
  const note = $('[data-date-note]');
  const box = $('[data-quote]');
  const paint = () => {
    const date = form.date.value;
    const guests = Math.min(H.maxGuests, Math.max(H.minGuests, Number(form.guests.value) || H.minGuests));
    const e = hireEstimate({ pkg: form.pkg.value, guests, miles: Number(form.miles.value), date });
    if (date) {
      const bad = RULES.hireDate(date);
      note.textContent = bad === true ? `${dateShort(date)} is free. ${e.peak ? `Peak date: minimum spend ${moneyShort(H.minimumSpend.peak)}.` : `Minimum spend ${moneyShort(H.minimumSpend.standard)}.`}` : bad;
      note.classList.toggle('is-ok', bad === true);
    } else note.textContent = 'We\'ll tell you straight away if it\'s free.';
    box.innerHTML = `<h3 class="quote__title" id="quote-h">Your price</h3>
      <dl class="quote__lines">
        <div><dt>${esc(e.p.name)} · ${guests} × ${moneyShort(e.p.perHead)}</dt><dd>${moneyShort(e.food)}</dd></div>
        ${e.topUp ? `<div><dt>Top-up to the ${e.peak ? 'peak ' : ''}minimum spend of ${moneyShort(e.min)}</dt><dd>${moneyShort(e.topUp)}</dd></div>` : ''}
        <div><dt>Travel${e.extraMiles ? ` · ${e.extraMiles} miles past the free ${H.freeMiles}, there and back` : ` · within ${H.freeMiles} miles, free`}</dt><dd>${e.travel ? money(e.travel) : 'Free'}</dd></div>
      </dl>
      <p class="quote__total"><span>Estimate</span> <b>${moneyShort(Math.round(e.total))}</b></p>
      <p class="quote__per">${money(e.perGuest)} a guest · ${moneyShort(e.deposit)} deposit secures the date</p>
      <p class="small muted">An estimate for a demo website. We confirm the price in writing within two working days.</p>`;
  };
  form.addEventListener('input', paint);
  form.addEventListener('change', paint);
  paint();
  initForm(form, {
    onSubmit: () => Data.submitEnquiry('hire'),
    onSuccess: (res) => {
      const done = $('[data-hire-done]');
      const guests = Number(form.guests.value);
      const e = hireEstimate({ pkg: form.pkg.value, guests, miles: Number(form.miles.value), date: form.date.value });
      $('.hireform').hidden = true;
      done.hidden = false;
      done.innerHTML = `<p class="eyebrow">Enquiry sent</p><h3>Thanks, ${esc(form.name.value.split(' ')[0])}. We've pencilled you in.</h3>
        <p>${esc(e.p.name)} for ${guests} guests on ${esc(dateLong(form.date.value))}, estimate ${moneyShort(Math.round(e.total))}. We'll hold the date for seven days and email a written quote within two working days. Reference <strong>${esc(res.ref)}</strong>.</p>
        <p class="small muted">Demo website: nothing was sent and the date isn't really held.</p>
        <p><a class="btn btn--ghost" href="events.html">Back to events</a></p>`;
      done.focus();
    }
  });
}

boot();
