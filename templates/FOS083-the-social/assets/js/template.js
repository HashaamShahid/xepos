// The Social (FOS083) page wiring. Shared FoodOS modules do the reservations, forms and gallery;
// this file supplies the pub's own pieces: "tonight" in the hero, the week's events, the floor plan
// for choosing where to sit, the menu and drinks lists, event tickets and the private hire estimate.
import { $, $$, esc, money, moneyShort, setLocale, toast, toMinutes } from '../../../../shared/js/format.js';
import * as Data from '../../../../shared/js/demo-data-service.js';
import { initNavigation } from '../../../../shared/js/navigation.js';
import { initOfferBar } from '../../../../shared/js/offer-bar.js';
import { initForm, enhanceForm, validateForm, RULES } from '../../../../shared/js/forms.js';
import { initGallery } from '../../../../shared/js/media.js';
import { initBookingBar, initManageBooking, initReservations } from '../../../../shared/js/reservations.js';
import { photo, pintSvg, srmColor, planSvg, workshopSvg, mapArt } from './art.js';

const page = document.body.dataset.page;
const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dateLong = (iso) => new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
const dateShort = (iso) => new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
const star = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m12 2 3 6.9 7.5.7-5.7 5 1.7 7.4L12 18.3 5.5 22l1.7-7.4-5.7-5 7.5-.7z"/></svg>';
const DIETS = { V: 'Vegetarian', VG: 'Vegan', GF: 'No gluten-containing ingredients' };
const dietTags = (list = []) => list.map((d) => `<abbr class="diet" title="${esc(DIETS[d] || d)}">${esc(d)}</abbr>`).join('');

async function boot() {
  const [config, content, locations, media] = await Promise.all([Data.getConfig(), Data.getContent(), Data.getLocations(), Data.getMedia()]);
  const loc = locations[0];
  setLocale(config.business.locale, config.business.currency);
  initOfferBar().catch(() => {});
  initNavigation();
  initForm($('[data-newsletter]'), { onSubmit: () => Data.submitEnquiry('newsletter') });

  const status = Data.getOpenStatus(loc);
  $$('[data-open-status]').forEach((el) => { el.innerHTML = `<span class="open-dot${status.open ? ' is-open' : ''}">${esc(status.label)}</span>`; });
  const today = Data.londonNow().day;
  $$('[data-hours]').forEach((el) => {
    el.innerHTML = loc.hours.map((h) => `<div${h.dayIndexes.includes(today) ? ' class="is-today"' : ''}><dt>${esc(h.days)}</dt><dd>${esc(h.closed ? 'Closed' : h.label)}</dd></div>`).join('');
  });
  $$('[data-kitchen]').forEach((el) => {
    el.innerHTML = loc.kitchen.map((h) => `<div${h.dayIndexes.includes(today) ? ' class="is-today"' : ''}><dt>${esc(h.days)}</dt><dd>${esc(h.label)}</dd></div>`).join('');
  });
  $$('[data-map]').forEach((el) => { el.innerHTML = mapArt(); });

  await PAGES[page]?.({ config, content, loc, media });
}

/* ---------- events: weekly, monthly ("first Friday") and yearly ("12-31") dates ---------- */
function occursOn(ev, iso) {
  const r = ev.repeat;
  const dow = Data.dayOfWeek(iso);
  const dom = Number(iso.slice(8, 10));
  if (r.skip?.includes(iso.slice(5))) return false; // e.g. no brewer's night on New Year's Day
  if (r.weekly) return r.weekly.includes(dow);
  if (r.monthly) {
    if (dow !== r.monthly.day) return false;
    if (r.monthly.nth > 0) return Math.ceil(dom / 7) === r.monthly.nth;
    return Data.addDays(iso, 7).slice(5, 7) !== iso.slice(5, 7); // last one in the month
  }
  if (r.yearly) return iso.slice(5) === r.yearly;
  return false;
}
/** Has an event on `iso` finished? Ends after midnight ("01:00") count as the next morning. */
function isOver(ev, iso) {
  if (iso !== Data.isoDate()) return iso < Data.isoDate();
  const start = toMinutes(ev.start); let end = toMinutes(ev.end);
  if (end <= start) end += 24 * 60;
  return Data.londonNow().minutes >= end;
}
/** Every (event, date) pair in `days` days from `from`, in date and start order. */
function occurrences(events, from, days) {
  const out = [];
  for (let i = 0; i < days; i++) {
    const iso = Data.addDays(from, i);
    for (const ev of events) if (occursOn(ev, iso) && !isOver(ev, iso)) out.push({ ev, iso });
  }
  return out.sort((a, b) => a.iso.localeCompare(b.iso) || a.ev.start.localeCompare(b.ev.start));
}
function seeded(str) {
  let h = 2166136261;
  for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 1000) / 1000;
}
/** Sample ticket numbers: events sell up as the date gets closer. */
function ticketsLeft(ev, iso) {
  if (!ev.capacity) return 0;
  const away = Math.max(0, (Date.parse(iso) - Date.parse(Data.isoDate())) / 864e5);
  const sold = Math.min(1, 0.25 + seeded(`${ev.id}${iso}`) * 0.35 + Math.max(0, 0.45 * (1 - away / 45)));
  return Math.max(0, Math.round(ev.capacity * (1 - sold)));
}
const bookHref = (ev, iso) => {
  const q = new URLSearchParams({ date: iso, party: String(ev.book?.party || 2) });
  if (ev.book?.sitting) q.set('sitting', ev.book.sitting);
  if (ev.book?.area) q.set('area', ev.book.area);
  return `reservations.html?${q}`;
};
const priceText = (ev) => (ev.priceLabel ? ev.priceLabel : ev.price === 0 ? 'Free' : ev.price == null ? 'Menu prices' : `${moneyShort(ev.price)} a ticket`);
function eventAction(ev, iso, { small = false } = {}) {
  const cls = `btn ${small ? 'btn--sm ' : ''}`;
  if (ev.booking === 'table') return `<a class="${cls}btn--primary" href="${bookHref(ev, iso)}">Book a table</a>`;
  if (ev.booking === 'tickets') {
    const left = ticketsLeft(ev, iso);
    if (!left) return '<span class="ev__soldout">Sold out</span>';
    return `<button type="button" class="${cls}btn--primary" data-tickets="${esc(ev.id)}" data-date="${iso}">Get tickets</button>${left <= 10 ? `<span class="ev__left">${left} left</span>` : ''}`;
  }
  return '<span class="ev__walkin">Just turn up</span>';
}

/* ---------- "tonight" in the hero ---------- */
function tonight(config, content, loc) {
  const rules = config.reservations;
  const now = Data.londonNow();
  const slotsFor = (iso) => Data.getAvailability(rules, iso, 2).sittings
    .flatMap((s) => s.slots.filter((t) => t.status !== 'full').map((t) => ({ ...t, sitting: s.id })));
  let iso = Data.isoDate();
  let slots = slotsFor(iso);
  const evs = occurrences(content.events, iso, 1);
  const late = !Data.hoursFor(loc, now.day) || now.minutes >= toMinutes(Data.hoursFor(loc, now.day).close) - 60;
  let label = now.minutes < 17 * 60 ? 'Today' : 'Tonight';
  if (late) { iso = Data.addDays(iso, 1); slots = slotsFor(iso); label = 'Tomorrow'; }
  const list = late ? occurrences(content.events, iso, 1) : evs;
  const kitchen = loc.kitchen.find((k) => k.dayIndexes.includes(Data.dayOfWeek(iso)));
  const pick = slots.filter((_, i) => i % Math.max(1, Math.floor(slots.length / 4)) === 0).slice(0, 4);
  $('[data-tonight] .tonight__kicker').textContent = label;
  $('[data-tonight-date]').textContent = dateLong(iso);
  $('[data-tonight-body]').innerHTML = `
    ${list.length ? `<ul class="tonight__list" role="list">${list.map(({ ev }) => `<li><span class="tonight__time">${esc(ev.start)}</span><a href="events.html#${esc(ev.id)}">${esc(ev.title)}</a><span class="tonight__price">${esc(priceText(ev))}</span></li>`).join('')}</ul>`
      : '<p class="tonight__quiet">No events, just the pub. A good night for the snug.</p>'}
    ${kitchen ? `<p class="tonight__kitchen"><span>Kitchen</span> ${esc(kitchen.label)}</p>` : ''}
    ${pick.length ? `<p class="tonight__label">Tables for two</p><div class="tonight__slots">${pick.map((t) => `<a href="reservations.html?${new URLSearchParams({ date: iso, party: '2', sitting: t.sitting })}">${esc(t.time)}</a>`).join('')}<a class="tonight__more" href="reservations.html?date=${iso}">More times</a></div>`
      : `<p class="tonight__label">Booked up for food. The bar always has room for walk-ins.</p>`}`;
}

/* ---------- the week, Monday-to-Sunday or today plus six ---------- */
function week(content) {
  const from = Data.isoDate();
  const byDay = Array.from({ length: 7 }, (_, i) => Data.addDays(from, i));
  const occ = occurrences(content.events, from, 7);
  $('[data-week]').innerHTML = byDay.map((iso, i) => {
    const day = occ.filter((o) => o.iso === iso);
    return `<li class="wday${i === 0 ? ' is-today' : ''}">
      <p class="wday__head"><span class="wday__name">${i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : DAY[Data.dayOfWeek(iso)]}</span><span class="wday__date">${esc(dateShort(iso).replace(/^\w+ /, ''))}</span></p>
      ${day.length ? `<ul role="list">${day.map(({ ev }) => `<li class="wday__ev"><span class="wday__time">${esc(ev.start)}</span><a href="events.html#${esc(ev.id)}">${esc(ev.title)}</a><span class="wday__price">${esc(priceText(ev))}</span></li>`).join('')}</ul>`
        : '<p class="wday__none">Just the pub</p>'}
    </li>`;
  }).join('');
}

/* ---------- the floor plan: buttons pick an area, the drawing follows ---------- */
function mountPlan(root, rules, { onPick, workshop = false } = {}) {
  const labels = Object.fromEntries(rules.areas.map((a) => [a.id, a.name]));
  root.innerHTML = planSvg({ labels, workshop });
  const svg = $('svg', root);
  svg.addEventListener('click', (e) => {
    const g = e.target.closest('[data-plan-area]');
    if (g?.dataset.planArea) onPick?.(g.dataset.planArea);
  });
  return (ids) => {
    const set = new Set([].concat(ids));
    svg.classList.toggle('is-any', set.has('any') || set.has('whole'));
    $$('[data-plan-area]', svg).forEach((g) => g.classList.toggle('is-active', set.has(g.dataset.planArea) || set.has('whole')));
  };
}

const PAGES = {
  async home({ config, content, loc, media }) {
    const rules = config.reservations;
    const form = $('[data-booking-bar]');
    initBookingBar(form, rules);
    const on = $('[data-bb-on]');
    const paintOn = () => { on.hidden = ['later', Data.isoDate(), Data.addDays(Data.isoDate(), 1)].includes(form.date.value); };
    form.date.addEventListener('change', paintOn); paintOn();
    tonight(config, content, loc);
    week(content);

    // Where to sit
    const card = $('[data-seat-card]');
    const btns = $('[data-seat-buttons]');
    btns.innerHTML = rules.areas.map((a) => `<button type="button" data-area="${esc(a.id)}" aria-pressed="false">${esc(a.name)}</button>`).join('');
    const light = mountPlan($('[data-plan]'), rules, { onPick: (id) => pick(id) });
    const pick = (id) => {
      const a = rules.areas.find((x) => x.id === id); if (!a) return;
      $$('button', btns).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.area === id)));
      light(id);
      card.innerHTML = `<div class="seats__photo">${photo(media, a.photo, { sizes: '(min-width: 960px) 22vw, 90vw' })}</div>
        <div class="seats__text"><h3>${esc(a.name)}</h3><p>${esc(a.short)}</p><p class="seats__meta">${a.tables} tables · up to ${a.maxParty} at a table</p>
        <a class="btn btn--accent btn--sm" href="reservations.html?area=${esc(a.id)}">Book ${esc(a.phrase.replace(/^in /, ''))}</a></div>`;
    };
    btns.addEventListener('click', (e) => { const b = e.target.closest('[data-area]'); if (b) pick(b.dataset.area); });
    pick('snug');

    // Food and drink
    const menu = await Data.getMenu();
    $('[data-dishes]').innerHTML = ['roast-beef', 'pie', 'fish', 'sticky-toffee'].map((id) => menu.byId[id]).map((p) => `<li class="dish">
      <div class="dish__photo">${photo(media, p.photo, { sizes: '(min-width: 960px) 23vw, (min-width: 600px) 45vw, 90vw' })}</div>
      <h3 class="dish__name">${esc(p.name)} ${dietTags(p.dietary)}</h3><p class="dish__desc">${esc(p.description)}</p><p class="dish__price">${money(p.price)}${p.categoryId === 'roasts' ? ' <span>Sundays</span>' : ''}</p></li>`).join('');
    const sunday = Data.londonNow().day === 0;
    $('[data-roast-note]').innerHTML = sunday ? 'It’s Sunday: roasts until 17:30, or until they run out. <a class="link" href="reservations.html?sitting=roast">Book a table</a>'
      : 'Roasts every Sunday, 12:00 to 17:30. <a class="link" href="menu.html#roasts">See the roasts</a>';
    const drinks = await (await fetch('data/drinks.json')).json();
    $('[data-pumps]').innerHTML = drinks.cask.on.map((b) => `<li class="pump">${pintSvg(b.srm)}<div><p class="pump__name">${esc(b.name)}</p><p class="pump__meta">${esc(b.style)} · ${b.abv.toFixed(1)}%</p></div><p class="pump__price">${money(b.pint)}</p></li>`).join('');
    reviews(content);
  },

  async menu({ content, loc, media }) {
    const menu = await Data.getMenu();
    const now = Data.londonNow();
    const k = loc.kitchen.find((x) => x.dayIndexes.includes(now.day));
    $('[data-kitchen-today]').innerHTML = k ? `<span class="open-dot is-open">Kitchen today: ${esc(k.label)}</span>` : '';
    const xm = content.christmasMenu;
    const showXmas = xm && Data.isoDate() <= xm.showUntil;
    const cats = menu.categories;
    $('[data-menu-nav]').innerHTML = (showXmas ? [{ id: 'christmas', name: 'Christmas' }] : []).concat(cats).map((c) => `<li><a href="#${esc(c.id)}">${esc(c.name)}</a></li>`).join('');
    if (showXmas) {
      $('[data-xmas-menu]').innerHTML = `<section class="xmenu" id="christmas" aria-labelledby="xm-h">
        <p class="eyebrow">Until ${esc(dateLong(xm.showUntil).replace(/^\w+ /, ''))}</p><h2 id="xm-h" class="h3">${esc(xm.title)}</h2><p class="muted">${esc(xm.note)}</p>
        <div class="xmenu__courses">${xm.courses.map((c) => `<div><h3 class="h4">${esc(c.name)}</h3><ul role="list">${c.dishes.map((d) => `<li class="drow" data-diets="${esc(d.dietary.concat(d.dietary.includes('VG') ? ['V'] : []).join(' '))}"><p class="drow__name">${esc(d.name)} ${dietTags(d.dietary)}</p><p class="drow__desc">${esc(d.desc)}</p></li>`).join('')}</ul></div>`).join('')}</div></section>`;
    }
    $('[data-menu]').innerHTML = cats.map((c) => {
      const items = menu.products.filter((p) => p.categoryId === c.id);
      const notToday = c.days && !c.days.includes(now.day);
      return `<section class="msec" id="${esc(c.id)}" aria-labelledby="h-${esc(c.id)}">
        <div class="msec__head"><h2 id="h-${esc(c.id)}" class="h3">${esc(c.name)}</h2>${notToday ? '<span class="tag">Sundays only</span>' : ''}</div>
        ${c.note ? `<p class="msec__note">${esc(c.note)}</p>` : ''}
        <ul class="drows" role="list">${items.map((p) => `<li class="drow${p.photo ? ' has-photo' : ''}" data-diets="${esc(p.dietary.concat(p.dietary.includes('VG') ? ['V'] : []).join(' '))}">
          ${p.photo ? `<div class="drow__photo">${photo(media, p.photo, { sizes: '96px' })}</div>` : ''}
          <div class="drow__text"><h3 class="drow__name">${esc(p.name)} ${dietTags(p.dietary)}${(p.labels || []).map((l) => `<span class="tag tag--ale">${esc(l)}</span>`).join('')}</h3>${p.description ? `<p class="drow__desc">${esc(p.description)}</p>` : ''}</div>
          <p class="drow__price">${money(p.price)}${p.priceMain ? `<span>main ${money(p.priceMain)}</span>` : ''}</p></li>`).join('')}</ul>
        <p class="msec__empty" hidden>Nothing in this section matches. Ask us: the kitchen can often adapt a dish.</p></section>`;
    }).join('');
    const filters = $('[data-diet-filter]');
    filters.addEventListener('click', (e) => {
      const b = e.target.closest('[data-diet]'); if (!b) return;
      const on = b.getAttribute('aria-pressed') !== 'true';
      $$('button', filters).forEach((x) => x.setAttribute('aria-pressed', String(x === b && on)));
      const want = on ? b.dataset.diet : null;
      $$('.drow').forEach((r) => { r.hidden = Boolean(want) && !r.dataset.diets.split(' ').includes(want); });
      $$('.msec').forEach((s) => { $('.msec__empty', s).hidden = $$('.drow:not([hidden])', s).length > 0; });
      toast(want ? `Showing ${b.textContent.toLowerCase()} dishes` : 'Showing every dish');
    });
  },

  async drinks() {
    const d = await (await fetch('data/drinks.json')).json();
    const ago = (n) => (n === 0 ? 'Tapped today' : n === 1 ? 'Tapped yesterday' : `Tapped ${n} days ago`);
    $('[data-cask-intro]').textContent = d.cask.intro;
    $('[data-cask-updated]').innerHTML = `<span class="open-dot is-open">Updated today by the cellar (sample)</span>`;
    $('[data-srm-scale]').style.background = `linear-gradient(90deg, ${[2, 5, 9, 14, 20, 28, 36].map(srmColor).join(',')})`;
    $('[data-casks]').innerHTML = d.cask.on.map((b) => `<li class="cask">
      <div class="cask__glass">${pintSvg(b.srm)}</div>
      <div class="cask__body"><h3 class="cask__name">${esc(b.name)}</h3><p class="cask__meta">${esc(b.style)} · <b>${b.abv.toFixed(1)}%</b></p><p class="cask__brew">${esc(b.brewery)}</p><p class="cask__note">${esc(b.note)}</p></div>
      <dl class="cask__prices"><div><dt>Pint</dt><dd>${money(b.pint)}</dd></div><div><dt>Half</dt><dd>${money(b.half)}</dd></div></dl>
      <p class="cask__since">${ago(b.since)}</p></li>`).join('');
    $('[data-next]').innerHTML = d.cask.next.map((b) => `<li><span class="swatch" style="background:${srmColor(b.srm)}" aria-hidden="true"></span><b>${esc(b.name)}</b> · ${esc(b.style)}, ${b.abv.toFixed(1)}% · ${esc(b.brewery)}. <span class="muted">${esc(b.when)}</span></li>`).join('');
    $('[data-drink-sections]').innerHTML = d.sections.map((s) => `<section class="section section--tight dsec" id="${esc(s.id)}" aria-labelledby="ds-${esc(s.id)}"><div class="wrap">
      <h2 id="ds-${esc(s.id)}" class="h3">${esc(s.name)}</h2>
      <div class="table-scroll"><table class="ptable"><caption class="sr-only">${esc(s.name)} prices (sample)</caption>
        <thead><tr><th scope="col"><span class="sr-only">Drink</span></th>${s.cols.map((c) => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead>
        <tbody>${s.items.map((it) => (it.group ? `<tr class="ptable__group"><th scope="rowgroup" colspan="${s.cols.length + 1}">${esc(it.group)}</th></tr>`
          : `<tr><th scope="row">${it.srm ? `<span class="swatch" style="background:${srmColor(it.srm)}" aria-hidden="true"></span>` : ''}<span class="ptable__name">${esc(it.name)}</span>${it.detail ? `<span class="ptable__detail">${esc(it.detail)}</span>` : ''}</th>
            ${it.prices.map((p) => `<td>${p == null ? '<span aria-hidden="true">–</span><span class="sr-only">Not served</span>' : money(p)}</td>`).join('')}</tr>`)).join('')}</tbody>
      </table></div></div></section>`).join('');
  },

  async reservations({ config }) {
    const rules = config.reservations;
    $('[data-occasions]').insertAdjacentHTML('beforeend', rules.occasions.map((o) => `<option>${esc(o)}</option>`).join(''));
    const root = $('[data-reservations]');
    const light = mountPlan($('[data-plan]', root), rules, {
      onPick: (id) => { const b = $(`[data-areas] [data-area="${id}"]`, root); if (b && b.getAttribute('aria-disabled') !== 'true') b.click(); else toast('That room has smaller tables. Choose fewer guests or another room.'); }
    });
    root.addEventListener('areachange', (e) => light(e.detail.area));
    await initReservations(root, { config });
  },

  async booking({ config }) { await initManageBooking($('[data-manage]'), { config }); },

  async events({ content, media }) {
    const root = $('[data-events]');
    const list = $('[data-event-list]');
    const types = content.eventTypes;
    const today = Data.isoDate();
    const weekly = content.events.filter((e) => e.repeat.weekly);
    const dated = occurrences(content.events.filter((e) => !e.repeat.weekly), today, 75);
    const firstOf = new Set();
    const nextWeekly = (ev) => occurrences([ev], today, 8)[0]?.iso;
    const card = (ev, iso, { dated: isDated }) => {
      const anchor = !firstOf.has(ev.id) ? (firstOf.add(ev.id), ` id="${esc(ev.id)}"`) : '';
      const d = new Date(`${iso}T12:00:00Z`);
      const when = isDated ? `${esc(ev.start)}–${esc(ev.end)}` : `Every ${ev.repeat.weekly.map((n) => DAY[n]).join(' and ')}, ${esc(ev.start)}–${esc(ev.end)}`;
      return `<article class="ev" data-type="${esc(ev.type)}"${anchor} tabindex="-1">
        <p class="ev__date" aria-hidden="true"><span>${DAY[d.getUTCDay()].slice(0, 3)}</span><b>${d.getUTCDate()}</b><span>${MON[d.getUTCMonth()]}</span></p>
        <div class="ev__photo">${photo(media, ev.photo, { sizes: '(min-width: 960px) 180px, 30vw' })}</div>
        <div class="ev__body">
          <p class="ev__meta"><span class="tag">${esc(types.find((t) => t.id === ev.type)?.label || ev.type)}</span> ${when} · ${esc(ev.where)}</p>
          <h3 class="ev__title">${esc(ev.title)}</h3>
          <p class="ev__when sr-only">${isDated ? esc(dateLong(iso)) : `Next: ${esc(dateLong(iso))}`}</p>
          <p class="ev__blurb">${esc(ev.blurb)}</p>
          ${isDated ? '' : `<p class="ev__next">Next: ${esc(dateLong(iso))}</p>`}
        </div>
        <div class="ev__act"><p class="ev__price">${esc(priceText(ev))}</p>${eventAction(ev, iso)}</div>
      </article>`;
    };
    const months = [...new Set(dated.map((o) => o.iso.slice(0, 7)))];
    list.innerHTML = `<section class="evgroup" aria-labelledby="evg-up"><h2 id="evg-up" class="h3">Coming up</h2>
        ${months.map((m) => `<div class="evmonth"><h3 class="evmonth__name">${esc(new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${m}-15T12:00:00Z`)))}</h3>
          ${dated.filter((o) => o.iso.startsWith(m)).map(({ ev, iso }) => card(ev, iso, { dated: true })).join('')}</div>`).join('')}</section>
      <section class="evgroup" aria-labelledby="evg-wk"><h2 id="evg-wk" class="h3">Every week</h2>
        ${weekly.map((ev) => card(ev, nextWeekly(ev), { dated: false })).join('')}</section>`;

    // filters
    const present = types.filter((t) => content.events.some((e) => e.type === t.id));
    const filters = $('[data-event-filters]');
    filters.innerHTML = [{ id: 'all', label: 'Everything' }, ...present].map((t, i) => `<button type="button" data-type="${esc(t.id)}" aria-pressed="${i === 0}">${esc(t.label)}</button>`).join('');
    const count = () => {
      const n = $$('.ev:not([hidden])', list).length;
      $('[data-event-count]').textContent = `${n} ${n === 1 ? 'event' : 'events'}`;
      $$('.evmonth', list).forEach((m) => { m.hidden = !$$('.ev:not([hidden])', m).length; });
    };
    filters.addEventListener('click', (e) => {
      const b = e.target.closest('[data-type]'); if (!b) return;
      $$('button', filters).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      $$('.ev', list).forEach((a) => { a.hidden = b.dataset.type !== 'all' && a.dataset.type !== b.dataset.type; });
      count();
    });
    count();
    if (location.hash) { const t = document.getElementById(location.hash.slice(1)); if (t) { t.scrollIntoView({ block: 'center' }); t.focus({ preventScroll: true }); t.classList.add('is-target'); } }

    // tickets
    const dlg = $('[data-ticket-dialog]');
    const form = $('[data-ticket-form]', dlg);
    const done = $('[data-ticket-done]', dlg);
    enhanceForm(form);
    let current = null;
    const total = () => { $('[data-tk-total]', dlg).textContent = money(current.ev.price * Number(form.qty.value)); };
    root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-tickets]'); if (!b) return;
      const ev = content.events.find((x) => x.id === b.dataset.tickets);
      const iso = b.dataset.date; const left = ticketsLeft(ev, iso);
      current = { ev, iso, left };
      form.hidden = false; done.hidden = true; form.reset();
      $('[data-tk-date]', dlg).textContent = dateLong(iso);
      $('[data-tk-title]', dlg).textContent = ev.title;
      $('[data-tk-meta]', dlg).textContent = `${ev.start}–${ev.end} · ${ev.where} · ${moneyShort(ev.price)} a ticket · ${left} left (sample)`;
      form.qty.innerHTML = Array.from({ length: Math.min(6, left) }, (_, i) => `<option value="${i + 1}"${i === 1 && left > 1 ? ' selected' : ''}>${i + 1}</option>`).join('');
      total();
      dlg.showModal();
    });
    form.qty.addEventListener('change', total);
    $$('[data-tk-close]', dlg).forEach((b) => b.addEventListener('click', () => dlg.close()));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const errors = validateForm(form);
      if (errors.length) { const sm = $('[data-error-summary]', form); sm.tabIndex = -1; sm.focus(); return; }
      const btn = $('[data-tk-submit]', form); btn.classList.add('is-loading'); btn.disabled = true;
      const res = await Data.submitEnquiry('tickets');
      btn.classList.remove('is-loading'); btn.disabled = false;
      const q = Number(form.qty.value);
      $('[data-tk-done-title]', dlg).textContent = `${q} ${q === 1 ? 'ticket' : 'tickets'} held, ${form.fullname.value.trim().split(/\s+/)[0]}`;
      $('[data-tk-done-body]', dlg).textContent = `${current.ev.title}, ${dateLong(current.iso)} at ${current.ev.start}. Reference ${res.ref}, total ${money(current.ev.price * q)}. On the live site you'd pay now and your tickets would arrive by email.`;
      form.hidden = true; done.hidden = false; done.focus();
    });
  },

  async 'private-hire'({ config, content, media }) {
    const ph = content.privateHire;
    const rules = config.reservations;
    const DAYN = (d) => DAY[d].slice(0, 3);
    const minRange = (s) => { const v = Object.values(s.minSpend); return `${moneyShort(Math.min(...v))}–${moneyShort(Math.max(...v))}`; };
    $('[data-spaces]').innerHTML = ph.spaces.map((s) => `<article class="space">
      <div class="space__photo">${photo(media, s.photo, { sizes: '(min-width: 960px) 30vw, 90vw' })}</div>
      <div class="space__body"><p class="space__floor">${esc(s.floor)}</p><h3>${esc(s.name)}</h3><p>${esc(s.body)}</p>
        <dl class="facts facts--sm"><div><dt>Seated</dt><dd>${s.seated}</dd></div><div><dt>Standing</dt><dd>${s.standing}</dd></div><div><dt>Min. spend</dt><dd>${minRange(s)}</dd></div></dl>
        <ul class="space__features">${s.features.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
        <button type="button" class="btn btn--ghost btn--sm" data-choose-space="${esc(s.id)}">Check a date for ${esc(s.name.replace(/^The /, 'the '))}</button></div></article>`).join('');
    $('[data-plan-upstairs]').innerHTML = workshopSvg();
    const light = mountPlan($('[data-plan]'), rules, { workshop: true });
    $$('[data-plan] [data-plan-area="bar"], [data-plan] [data-plan-area="dining"]').forEach((g) => g.classList.add('is-muted'));
    $('[data-packages]').innerHTML = ph.packages.map((p) => `<li class="pkg"><h3 class="h4">${esc(p.name)}</h3><p class="pkg__price">${p.price ? `${money(p.price)}<span> a head</span>` : 'Pay as you go'}</p><p>${esc(p.body)}</p>${p.months ? '<p class="tag">November and December</p>' : ''}${p.seated ? '<p class="small muted">Seated only</p>' : ''}</li>`).join('');

    const form = $('[data-hire-form]');
    $('[data-hire-spaces]', form).innerHTML = ph.spaces.map((s, i) => `<label class="ropt"><input type="radio" name="space" value="${esc(s.id)}"${i === 0 ? ' checked' : ''}><span class="ropt__name">${esc(s.name)}</span><span class="ropt__meta">${s.seated} seated · ${s.standing} standing</span></label>`).join('');
    $('[data-hire-packages]', form).innerHTML = ph.packages.map((p, i) => `<label class="ropt"><input type="radio" name="package" value="${esc(p.id)}"${i === 3 ? ' checked' : ''}><span class="ropt__name">${esc(p.name)}</span><span class="ropt__meta">${p.price ? `${money(p.price)} a head` : 'Pay at the bar'}</span></label>`).join('');
    const today = Data.isoDate();
    form.date.min = Data.addDays(today, 3);
    form.date.max = Data.addDays(today, 365);
    const space = () => ph.spaces.find((s) => s.id === form.space.value);
    const pack = () => ph.packages.find((p) => p.id === form.package.value);
    const cap = () => (pack().seated ? space().seated : space().standing);
    RULES.hireDate = (v) => {
      if (!v) return true;
      if (v < form.date.min) return `Choose ${dateLong(form.date.min)} or later. We need three days to plan.`;
      if (v > form.date.max) return 'We take private hire bookings up to a year ahead';
      const s = space(); const dow = Data.dayOfWeek(v);
      if (s.days && !s.days.includes(dow)) return `${s.name} is available Sunday to Wednesday only`;
      if ((rules.closedDates || []).includes(v)) return 'We’re closed for private hire on Christmas Day';
      const p = pack(); if (p.months && !p.months.includes(Number(v.slice(5, 7)))) return `The ${p.name} runs in November and December only`;
      return true;
    };
    RULES.hireGuests = (v) => {
      if (v === '') return true;
      const n = Number(v); const c = cap();
      if (!Number.isInteger(n) || n < 2) return 'Enter the number of guests, 2 or more';
      if (n > c) return `${space().name} takes up to ${c} ${pack().seated ? 'seated' : 'standing'}. Choose a bigger room or fewer guests`;
      return true;
    };
    const paint = () => {
      const s = space(); const p = pack(); const n = Number(form.guests.value) || 0;
      light(s.id === 'whole' ? 'whole' : s.id);
      $('[data-hire-guests-hint]').textContent = `Up to ${cap()} ${p.seated ? 'seated' : 'standing'} in ${s.name.replace(/^The /, 'the ')}`;
      $('[data-hire-date-hint]').textContent = s.days ? 'Sunday to Wednesday only' : 'At least three days ahead';
      const v = form.date.value; const dow = v ? Data.dayOfWeek(v) : null;
      const min = dow != null ? s.minSpend[dow] : null;
      const food = n * p.price;
      const est = min != null ? Math.max(min, food) : food;
      $('[data-estimate]').innerHTML = `<dl class="est">
        <div><dt>Room</dt><dd>${esc(s.name)}</dd></div>
        <div><dt>Date</dt><dd>${v ? esc(dateLong(v)) : '<span class="muted">Choose a date</span>'}</dd></div>
        <div><dt>Guests</dt><dd>${n || '<span class="muted">–</span>'}</dd></div>
        <div><dt>${esc(p.name)}</dt><dd>${p.price ? `${n} × ${money(p.price)} = ${money(food)}` : 'Pay at the bar'}</dd></div>
        <div><dt>Minimum spend</dt><dd>${min != null ? `${money(min)} on a ${DAY[dow]}` : `From ${moneyShort(Math.min(...Object.values(s.minSpend)))}, depends on the day`}</dd></div>
      </dl>
      <p class="est__total"><span>Estimate</span><b>${min != null || food ? money(est) : '–'}</b></p>
      <p class="small">${min != null && p.price && food < min ? `Food comes to less than the minimum spend, so drinks at the bar make up the other ${money(min - food)}.` : min != null && p.price ? 'Food alone covers the minimum spend. Drinks are on top.' : 'Drinks at the bar count towards the minimum spend.'}</p>`;
      $('[data-deposit]').textContent = `${ph.depositNote} Sample prices.`;
    };
    form.addEventListener('change', (e) => {
      paint();
      // a different room or menu changes what counts as a valid date and guest number
      if (e.target.type === 'radio') [form.date, form.guests].forEach((el) => { if (el.value) el.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); });
    });
    form.addEventListener('input', paint); paint();
    $('[data-spaces]').addEventListener('click', (e) => {
      const b = e.target.closest('[data-choose-space]'); if (!b) return;
      const r = $(`input[name="space"][value="${b.dataset.chooseSpace}"]`, form); r.checked = true; paint();
      document.getElementById('enquire').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      r.focus({ preventScroll: true });
    });
    initForm(form, {
      onSubmit: () => Data.submitEnquiry('private-hire'),
      onSuccess: (res) => {
        $('[data-hire-success-text]').textContent = `Enquiry ${res.ref}: ${space().name}, ${dateLong(form.date.value)}, ${form.guests.value} guests, ${pack().name.toLowerCase()}. On the live site our events team would reply within a working day to confirm the date and take the £100 deposit. Demo: nothing was sent.`;
      }
    });
  },

  async gallery({ media }) { initGallery($('[data-gallery]'), media); },

  async about({ content }) {
    $('[data-story]').innerHTML = content.story.map((s) => `<li><b>${esc(s.year)}</b><p>${esc(s.text)}</p></li>`).join('');
    $('[data-values]').innerHTML = content.values.map((v) => `<article class="value"><h3>${esc(v.title)}</h3><p>${esc(v.body)}</p></article>`).join('');
    $('[data-team]').innerHTML = content.team.map((t) => `<article class="person"><div class="person__mono" aria-hidden="true">${esc(t.name.split(' ').map((w) => w[0]).join(''))}</div><h3>${esc(t.name)}</h3><p class="person__role">${esc(t.role)}</p><p>${esc(t.body)}</p></article>`).join('');
  },

  async contact({ content }) {
    $('[data-faqs]').innerHTML = content.faqs.map((f) => `<details><summary>${esc(f.q)}</summary><div><p>${esc(f.a)}</p></div></details>`).join('');
    initForm($('[data-contact-form]'), { onSubmit: () => Data.submitEnquiry('contact') });
  },

  async allergens() {
    const menu = await Data.getMenu();
    const keys = Object.entries(menu.allergenKeys);
    $('[data-allergen-table]').innerHTML = `<table class="dtable allergen-table"><caption class="sr-only">Allergens in each dish (sample data)</caption>
      <thead><tr><th scope="col">Dish</th>${keys.map(([, v]) => `<th scope="col"><span>${esc(v)}</span></th>`).join('')}</tr></thead>
      <tbody>${menu.categories.map((c) => `<tr class="allergen-table__cat"><th scope="rowgroup" colspan="${keys.length + 1}">${esc(c.name)}</th></tr>${menu.products.filter((p) => p.categoryId === c.id).map((p) => `<tr><th scope="row">${esc(p.name)}</th>${keys.map(([k, v]) => ((p.allergens || []).includes(k) ? `<td class="has"><span aria-hidden="true">●</span><span class="sr-only">Contains ${esc(v)}</span></td>` : '<td><span class="sr-only">No</span></td>')).join('')}</tr>`).join('')}`).join('')}</tbody></table>`;
  }
};

function reviews(content) {
  $('[data-reviews]').innerHTML = content.reviews.map((r) => `<li class="rev"><p class="rev__stars" aria-label="${r.rating} out of 5 stars">${star.repeat(r.rating)}</p><blockquote><p>${esc(r.text)}</p></blockquote><p class="rev__by">${esc(r.name)} · ${esc(r.source)}</p></li>`).join('');
}

boot().catch((err) => {
  console.error(err);
  document.getElementById('main')?.insertAdjacentHTML('afterbegin', '<p class="wrap" role="alert" style="padding:24px 0">Something went wrong loading this page. Please refresh.</p>');
});
