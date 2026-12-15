// The Occasion (FOS097) page wiring. Wedding and event caterer: the date check, the quote builder
// that sets your choices on a menu card with a live estimate, the event menus and packages.
// The online shop (boards and platters, two days' notice) runs on the shared FoodOS ordering modules.
import { $, $$, esc, money, moneyShort, setLocale, toast } from '../../../../shared/js/format.js';
import * as Data from '../../../../shared/js/demo-data-service.js';
import * as Basket from '../../../../shared/js/basket.js';
import { initNavigation } from '../../../../shared/js/navigation.js';
import { configureOrdering, initOrderPage, mountProductGrid } from '../../../../shared/js/ordering.js';
import { initCheckout } from '../../../../shared/js/checkout.js';
import { initTracking } from '../../../../shared/js/tracking.js';
import { initForm, RULES } from '../../../../shared/js/forms.js';
import { initOfferBar } from '../../../../shared/js/offer-bar.js';
import { img, initGallery } from '../../../../shared/js/media.js';

const page = document.body.dataset.page;
const S = { config: null, menu: null, content: null, menus: null, locations: [], mediaById: {}, dishById: {} };

/* ---------- small helpers ---------- */
const fmt = (iso, o) => new Intl.DateTimeFormat('en-GB', { ...o, timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
const dateLong = (iso) => fmt(iso, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);
const pounds = (n) => moneyShort(Math.round(n));
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const DIET = { v: 'vegetarian', vg: 'vegan', gf: 'gluten-free' };
const dietTags = (codes = []) => codes.map((c) => `<span class="dtag" title="${DIET[c]}"><span aria-hidden="true">${c.toUpperCase()}</span><span class="sr-only">${DIET[c]}</span></span>`).join('');
const photo = (id, o) => img(S.mediaById[id], o);
const star = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m12 2 3 6.9 7.5.7-5.7 5 1.7 7.4L12 18.3 5.5 22l1.7-7.4-5.7-5 7.5-.7z"/></svg>';

async function boot() {
  const [config, menu, content, menus, locations, media] = await Promise.all([Data.getConfig(), Data.getMenu(), Data.getContent(), Data.getMenus(), Data.getLocations(), Data.getMedia()]);
  Object.assign(S, {
    config, menu, content, menus, locations,
    mediaById: Object.fromEntries(media.map((m) => [m.id, m])),
    dishById: Object.fromEntries(menus.sections.flatMap((s) => s.dishes.map((d) => [d.id, { ...d, section: s.id }])))
  });
  setLocale(config.business.locale, config.business.currency);
  Basket.initBasket(config.templateId);
  Basket.reprice(menu.byId);
  initNavigation();
  initOfferBar(undefined, { href: 'enquiry.html' }).catch(() => {});
  configureOrdering({ renderMedia, menu, config });
  await PAGES[page]?.({ config, menu, content, menus, locations, media });
}

/** Shop product photos: self-hosted WebP sets. Cards hide the photo from screen readers; the product dialog describes it. */
function renderMedia(product, art, { large = false } = {}) {
  const ph = product.photo;
  if (!ph) return `<div class="media-fallback" aria-hidden="true">${esc(product.name.charAt(0))}</div>`;
  const set = ph.widths.map((w) => `${ph.src}-${w}.webp ${w}w`).join(', ');
  const sizes = large ? '(max-width: 719px) 100vw, 520px' : '(max-width: 599px) 50vw, (max-width: 1099px) 33vw, 300px';
  return `<img class="photo" src="${esc(ph.src)}-800.webp" srcset="${esc(set)}" sizes="${sizes}" width="${ph.width}" height="${ph.height}" alt="${large ? esc(ph.alt) : ''}" loading="lazy" decoding="async">`;
}

/* ---------- dates: season, price band and how many of the three teams are free ---------- */
const seasonOf = (iso) => { const m = Number(iso.slice(5, 7)); return m >= 4 && m <= 9 ? 'ss' : 'aw'; };
function bandOf(iso) {
  const m = Number(iso.slice(5, 7)); const d = Data.dayOfWeek(iso);
  const id = (d === 5 || d === 6) && m >= 5 && m <= 9 ? 'peak' : (m === 11 || m <= 3) ? 'quiet' : (d >= 1 && d <= 4) ? 'weekday' : 'standard';
  return S.content.booking.seasons.find((s) => s.id === id);
}
// Demo availability: a steady pseudo-random number per date, weighted by how popular that day is
// and how far ahead it is. The live site reads the FoodOS events calendar instead.
function seeded(str) { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) / 2 ** 32; }
function availability(iso) {
  const B = S.content.booking;
  const lead = daysBetween(Data.isoDate(), iso);
  if (lead < 0) return { state: 'past' };
  if (lead < B.minNoticeDays) return { state: 'short', band: bandOf(iso) };
  if (lead > 365 * B.maxYearsAhead) return { state: 'far' };
  const m = Number(iso.slice(5, 7)); const d = Data.dayOfWeek(iso);
  let demand = [0.3, 0.1, 0.1, 0.12, 0.18, 0.55, 0.85][d];
  if (m >= 5 && m <= 9) demand += 0.18; else if (m === 12) demand += 0.05; else if (m <= 3 || m === 11) demand -= 0.2;
  const fade = Math.max(0.2, 1 - lead / 730);
  const booked = Math.min(B.teamsPerDay, Math.max(0, Math.round(B.teamsPerDay * demand * fade + (seeded(iso) - 0.5) * 1.6)));
  return { state: booked >= B.teamsPerDay ? 'full' : 'open', booked, free: B.teamsPerDay - booked, band: bandOf(iso) };
}
const teamDots = (a) => `<span class="dots" aria-hidden="true">${Array.from({ length: S.content.booking.teamsPerDay }, (_, i) => `<i class="${i < a.booked ? 'is-booked' : ''}"></i>`).join('')}</span>`;
const freeText = (a) => (a.state === 'full' ? 'Fully booked' : `${a.free} of ${S.content.booking.teamsPerDay} teams free`);
function nearbyFree(iso) {
  const out = [];
  for (const n of [-1, 1, -2, 2, -7, 7]) {
    const alt = Data.addDays(iso, n);
    if (availability(alt).state === 'open') out.push(alt);
    if (out.length === 3) break;
  }
  return out;
}

/* ---------- the menu card ---------- */
const KICKER = { wedding: 'The wedding breakfast of', celebration: 'A celebration for', corporate: 'Dinner for' };
/** sel: { type, names, date, venue, courses: [{ label, items: [dish], join: 'or' | null, placeholder }] } */
function menuCardHtml(sel, { label = 'Menu card' } = {}) {
  const meta = [sel.date ? dateLong(sel.date) : '', sel.venue].filter(Boolean).map(esc).join(' · ');
  const course = (c) => `<div class="mcard__course">
      <p class="mcard__ct">${esc(c.label)}</p>
      ${c.items.length ? `<ul class="mcard__dishes">${c.items.map((d, i) => `${i && c.join ? `<li class="mcard__or" aria-hidden="true">${c.join}</li>` : ''}<li><span class="mcard__dish">${esc(d.name)}</span>${d.desc ? `<span class="mcard__desc">${esc(d.desc)}</span>` : ''}</li>`).join('')}</ul>`
        : `<p class="mcard__ph">${esc(c.placeholder || 'To be chosen')}</p>`}
    </div>`;
  return `<article class="mcard" aria-label="${esc(label)}">
    <div class="mcard__inner">
      <p class="mcard__kicker">${esc(KICKER[sel.type] || KICKER.wedding)}</p>
      <p class="mcard__names${sel.names ? '' : ' is-ph'}">${esc(sel.names || 'Your names here')}</p>
      <p class="mcard__meta">${meta || '<span class="mcard__ph">Your date and venue</span>'}</p>
      <svg class="mcard__orn" viewBox="0 0 120 14" aria-hidden="true"><path d="M2 7h44M74 7h44" stroke="currentColor" stroke-width=".8"/><path d="M60 1.5c3 3 3 8 0 11-3-3-3-8 0-11zM53 7c2.6-2.2 5-2.2 7 0-2 2.2-4.4 2.2-7 0zm14 0c-2.6-2.2-5-2.2-7 0 2 2.2 4.4 2.2 7 0z" fill="currentColor"/></svg>
      ${sel.courses.filter(Boolean).map(course).join('')}
      <p class="mcard__foot">${esc(S.config.business.name)} · Bath</p>
    </div>
  </article>`;
}

/* ---------- quotes: choices → menu card courses and an estimate ---------- */
const pkgById = (id) => S.content.packages.find((p) => p.id === id) || S.content.packages[1];
const dishes = (ids = []) => ids.map((id) => S.dishById[id]).filter(Boolean);
function coursesFor(q) {
  const p = q.pkg;
  const sharing = (c) => c?.serve === 'sharing';
  return [
    { label: 'With drinks', items: dishes(q.canapes), placeholder: `${plural(p.canapes, 'canapé')} to choose` },
    p.starter && { label: sharing(p.starter) ? 'To share' : 'To start', items: dishes(q.starters), placeholder: 'A starter to choose' },
    { label: sharing(p.main) ? 'Down the table' : 'Main course', items: dishes(q.mains), join: sharing(p.main) ? null : 'or', placeholder: p.main.choose > 1 ? `${p.main.choose} mains to choose` : 'A main to choose' },
    { label: p.dessert.serve === 'table' ? 'Dessert table' : 'Pudding', items: dishes(q.desserts), placeholder: 'A dessert to choose' },
    (q.cheese || p.cheese) && { label: 'Cheese', items: [{ name: 'Three West Country cheeses', desc: 'Chutney, quince and oatcakes' }] },
    q.children > 0 && { label: 'For the children', items: [{ name: 'Their own menu', desc: 'Fish goujons, roast chicken or pasta' }] },
    q.eveningFood && { label: 'Later', items: dishes([q.eveningFood]) }
  ];
}
function estimate(q) {
  const B = S.content.booking; const E = B.extras; const p = q.pkg; const g = Math.max(0, q.guests || 0);
  const lines = [];
  const add = (label, amount, note) => { if (amount) lines.push({ label, amount, note }); };
  add(`${p.name}, ${g} × ${pounds(p.price)}`, p.price * g);
  const extraCanapes = Math.max(0, (q.canapes?.length || 0) - p.canapes);
  add(`${plural(extraCanapes, 'extra canapé')}`, extraCanapes * E.canape * g);
  // A plated main with a supplement is chosen by about half the room when guests pick from two.
  const sup = dishes(q.mains).reduce((n, d) => n + (d.supplement || 0), 0);
  const share = p.main.serve === 'sharing' ? 1 : 1 / Math.max(1, q.mains?.length || 1);
  add('Main course supplements', sup * g * share);
  if (q.cheese && !p.cheese) add('Cheese course', E.cheese * g);
  const food = lines.reduce((n, l) => n + l.amount, 0);
  const band = q.date ? bandOf(q.date) : null;
  if (band?.adjust) add(`${band.label} (${band.adjust > 0 ? '+' : '−'}${Math.abs(band.adjust * 100)}%)`, food * band.adjust);
  add(`${plural(q.children, 'child', 'children')} × ${pounds(E.child)}`, (q.children || 0) * E.child);
  const ev = q.eveningFood && S.dishById[q.eveningFood];
  if (ev) {
    const who = p.evening ? (q.evening || 0) : g + (q.evening || 0);
    add(`${ev.name.split(' from ')[0]}, ${who} × ${pounds(ev.price)}${p.evening ? ' (day guests included)' : ''}`, who * ev.price);
  }
  if (q.hire && !p.hire) add('China, glassware & linen', E.hire * (g + (q.children || 0)));
  const drink = E.drinks.find((d) => d.id === q.drinks);
  if (drink?.price) add(`${drink.label}, ${g} × ${moneyShort(drink.price)}`, drink.price * g);
  const total = lines.reduce((n, l) => n + l.amount, 0);
  return { lines, total, perHead: g ? total / g : 0, deposit: total * B.deposit, band };
}
const linesHtml = (est) => est.lines.map((l) => `<div><dt>${esc(l.label)}</dt><dd>${l.amount < 0 ? `−${pounds(-l.amount)}` : pounds(l.amount)}</dd></div>`).join('');
function sampleQuote() {
  const s = S.content.sampleProposal;
  return { type: 'wedding', names: s.names, date: s.date, venue: s.venue, guests: s.guests, evening: 0, children: 0, pkg: pkgById(s.package), canapes: s.choices.canapes, starters: s.choices.starters, mains: s.choices.mains, desserts: s.choices.desserts, eveningFood: s.choices.evening, drinks: 'none' };
}

/* ---------- shared blocks ---------- */
function dateResultHtml(iso, a) {
  const when = `<strong>${esc(dateLong(iso))}</strong>`;
  if (a.state === 'past') return `<p class="dres dres--warn">${when} has already passed. Choose a date from three weeks' time.</p>`;
  if (a.state === 'far') return `<p class="dres dres--warn">We take bookings up to three years ahead. ${when} isn't open yet, but <a class="link" href="contact.html">tell us about it</a> and we'll pencil you in.</p>`;
  if (a.state === 'short') return `<p class="dres dres--warn">${when} is less than three weeks away. Call Rosa on <a class="link" href="tel:${S.config.business.telephoneHref}">${S.config.business.telephone}</a> and we'll see what we can do.</p>`;
  if (a.state === 'full') {
    const alts = nearbyFree(iso);
    return `<div class="dres dres--full"><p>${teamDots(a)} ${when} is fully booked: all three teams are out that day.</p>${alts.length ? `<p class="dres__alts">Free nearby: ${alts.map((d) => `<button class="chip" type="button" data-pick="${d}">${esc(fmt(d, { weekday: 'short', day: 'numeric', month: 'short' }))}</button>`).join(' ')}</p>` : ''}</div>`;
  }
  return `<div class="dres dres--ok"><p>${teamDots(a)} ${when}: <strong>${freeText(a)}</strong>. ${esc(a.band.label)} pricing.</p><p><a class="btn btn--primary btn--sm" href="enquiry.html?date=${iso}">Start a quote for this date</a></p></div>`;
}
function faqHtml(list) { return list.map((f) => `<details><summary>${esc(f.q)}</summary><div><p>${esc(f.a)}</p></div></details>`).join(''); }
function venueRows(list, wide) {
  return list.map((v) => wide
    ? `<tr><th scope="row">${esc(v.name)}</th><td>${esc(v.place)}</td><td>${esc(v.kind)}</td><td>${esc(v.guests)}</td></tr>`
    : `<tr><th scope="row">${esc(v.name)}<span>${esc(v.place)}</span></th><td>${esc(v.kind)}</td><td>${esc(v.guests)}</td></tr>`).join('');
}

/* ---------- pages ---------- */
const PAGES = {
  async home({ content, menu }) {
    // Date check
    const form = $('[data-date-check]'); const input = form.date; const out = $('[data-date-result]');
    const today = Data.isoDate();
    input.min = Data.addDays(today, content.booking.minNoticeDays);
    input.max = Data.addDays(today, 365 * content.booking.maxYearsAhead);
    const check = (iso) => { input.value = iso; out.innerHTML = dateResultHtml(iso, availability(iso)); };
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!input.value) { out.innerHTML = '<p class="dres dres--warn">Choose a date first.</p>'; input.focus(); return; }
      check(input.value);
    });
    form.addEventListener('click', (e) => { const b = e.target.closest('[data-pick]'); if (b) check(b.dataset.pick); });
    const sats = []; for (let d = '2027-06-01'; d < '2027-07-01'; d = Data.addDays(d, 1)) if (Data.dayOfWeek(d) === 6) sats.push(d);
    $('[data-saturdays]').innerHTML = sats.map((d) => {
      const a = availability(d);
      return `<li><button class="sat ${a.state === 'full' ? 'is-full' : ''}" type="button" data-pick="${d}"><span class="sat__d">${fmt(d, { day: 'numeric' })}</span>${teamDots(a)}<span class="sat__t">${a.state === 'full' ? 'Full' : `${a.free} free`}</span><span class="sr-only">${esc(dateLong(d))}: ${freeText(a)}</span></button></li>`;
    }).join('');

    // Sample menu card
    const q = sampleQuote(); const est = estimate(q);
    $('[data-menu-card="sample"]').innerHTML = menuCardHtml({ ...q, courses: coursesFor(q) }, { label: `Sample menu card for ${q.names}` });
    $('[data-sample-estimate]').innerHTML = `Their estimate: <strong>${pounds(est.total)}</strong> for ${q.guests} guests, about ${pounds(est.perHead)} each. <span class="sample-tag">Sample</span>`;

    $('[data-services]').innerHTML = content.services.map((s) => `<li class="svc">
      <a class="svc__link" href="${s.href || `services.html#${s.id}`}">
        <span class="svc__photo">${photo(s.photo, { sizes: '(min-width: 900px) 25vw, 50vw', alt: '' })}</span>
        <span class="svc__name">${esc(s.name)}</span>
        <span class="svc__lede">${esc(s.lede)}</span>
      </a></li>`).join('');
    $('[data-packages]').innerHTML = content.packages.map((p) => `<li class="pkgmini${p.featured ? ' is-featured' : ''}">
      ${p.featured ? '<p class="pkgmini__flag">Most booked</p>' : ''}
      <h3 class="pkgmini__name">${esc(p.name)}</h3>
      <p class="pkgmini__price"><strong>${pounds(p.price)}</strong> a guest</p>
      <p class="pkgmini__tag">${esc(p.tagline)}</p>
      <a class="link" href="enquiry.html?package=${p.id}">Quote for ${esc(p.name.replace(/^The /, 'the '))}</a></li>`).join('');
    $('[data-process]').innerHTML = content.process.map((s) => `<li><h3 class="h4">${esc(s.title)}</h3><p>${esc(s.body)}</p></li>`).join('');
    $('[data-reviews]').innerHTML = content.reviews.map((r) => `<li class="review"><blockquote><p>${esc(r.text)}</p></blockquote><p class="review__who"><span class="stars" aria-label="${r.rating} out of 5">${star.repeat(r.rating)}</span><strong>${esc(r.name)}</strong> ${esc(r.event)}</p></li>`).join('');
    $('[data-venues]').innerHTML = venueRows(content.venues.slice(0, 6));
    mountProductGrid($('[data-shop-featured]'), menu.products.filter((p) => p.featured).slice(0, 4));
    $('[data-gallery-strip]').innerHTML = ['garden-table', 'canapes', 'toast', 'dessert-table', 'marquee', 'fizz'].map((id) => `<li><a href="gallery.html">${photo(id, { sizes: '(min-width: 900px) 16vw, 33vw' })}</a></li>`).join('');
  },

  async enquiry({ content, menus }) { quoteBuilder(content, menus); },

  async menus({ menus }) {
    const root = $('[data-menus]');
    const seasonName = { ss: 'Spring & summer', aw: 'Autumn & winter' };
    root.innerHTML = menus.sections.map((s) => `<section class="msec" id="${s.id}" aria-labelledby="ms-${s.id}" data-msec>
      <header class="msec__head"><h2 id="ms-${s.id}">${esc(s.name)}</h2><p>${esc(s.blurb)}</p></header>
      <ul class="dishes" role="list">${s.dishes.map((d) => `<li class="dishrow" data-season="${d.season}" data-diet="${d.diet.join(' ')}">
        <h3 class="dishrow__name">${esc(d.name)} ${dietTags(d.diet)}</h3>
        <p class="dishrow__desc">${esc(d.desc)}</p>
        <p class="dishrow__meta">${d.season !== 'all' ? `<span class="season season--${d.season}">${seasonName[d.season]}</span>` : ''}${d.price ? `<span>${pounds(d.price)} a guest</span>` : ''}${d.supplement ? `<span>Supplement ${pounds(d.supplement)} a guest</span>` : ''}${d.allergens.length ? `<span>Contains ${esc(d.allergens.map((a) => S.menu.allergenKeys[a].toLowerCase()).join(', '))}</span>` : '<span>No major allergens</span>'}</p>
      </li>`).join('')}</ul></section>`).join('');
    $('[data-menu-nav]').innerHTML = menus.sections.map((s) => `<a href="#${s.id}">${esc(s.name)}</a>`).join('');
    const f = { season: 'all', diet: new Set() };
    const apply = () => {
      let shown = 0;
      $$('[data-msec]', root).forEach((sec) => {
        let n = 0;
        $$('.dishrow', sec).forEach((li) => {
          const okS = f.season === 'all' || li.dataset.season === 'all' || li.dataset.season === f.season;
          const tags = li.dataset.diet.split(' ');
          const okD = [...f.diet].every((d) => tags.includes(d) || (d === 'v' && tags.includes('vg')));
          li.hidden = !(okS && okD); if (!li.hidden) n++;
        });
        sec.hidden = !n; shown += n;
      });
      $('[data-menus-empty]').hidden = shown > 0;
    };
    $('[data-season-filter]').addEventListener('click', (e) => {
      const b = e.target.closest('[data-season]'); if (!b) return;
      f.season = b.dataset.season;
      $$('[data-season]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      apply();
    });
    $('[data-diet-filter]').addEventListener('click', (e) => {
      const b = e.target.closest('[data-diet]'); if (!b) return;
      const on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', String(on));
      f.diet[on ? 'add' : 'delete'](b.dataset.diet);
      apply();
    });
    $('[data-menus-clear]').addEventListener('click', () => {
      f.season = 'all'; f.diet.clear();
      $$('[data-season]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.season === 'all')));
      $$('[data-diet]').forEach((x) => x.setAttribute('aria-pressed', 'false'));
      apply();
    });
  },

  async packages({ content, menus }) {
    const E = content.booking.extras;
    $('[data-package-cards]').innerHTML = content.packages.map((p) => `<li class="pkgcard${p.featured ? ' is-featured' : ''}" id="${p.id}">
      ${p.featured ? '<p class="pkgcard__flag">Most booked</p>' : ''}
      <h2 class="pkgcard__name">${esc(p.name)}</h2>
      <p class="pkgcard__price"><strong>${pounds(p.price)}</strong> a guest</p>
      <p class="pkgcard__min">From ${p.minGuests} guests</p>
      <p class="pkgcard__tag">${esc(p.tagline)}</p>
      <ul class="ticks" role="list">${p.includes.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>
      <a class="btn ${p.featured ? 'btn--primary' : 'btn--ghost'} btn--block" href="enquiry.html?package=${p.id}">Quote for this package</a>
    </li>`).join('');
    const yes = '<span class="cmp__yes" aria-hidden="true">✓</span><span class="sr-only">Included</span>';
    const no = '<span class="cmp__no" aria-hidden="true">–</span><span class="sr-only">Not included</span>';
    const serve = (c) => (!c ? no : c.serve === 'sharing' ? 'Sharing' : c.serve === 'table' ? 'Dessert table' : 'Plated');
    const staff = (p) => (p.includes.find((i) => /^Service staff/.test(i)) || '').replace(/^Service staff, /, '');
    const rows = [
      ['Price a guest', (p) => `<strong>${pounds(p.price)}</strong>`],
      ['Minimum guests', (p) => p.minGuests],
      ['Canapés', (p) => p.canapes],
      ['Starter', (p) => serve(p.starter)],
      ['Main course', (p) => `${serve(p.main)}, choice of ${p.main.choose}`],
      ['Dessert', (p) => serve(p.dessert)],
      ['Cheese course', (p) => (p.cheese ? yes : no)],
      ['Evening food for day guests', (p) => (p.evening ? yes : no)],
      ['China, glassware &amp; linen', (p) => (p.hire ? yes : no)],
      ['Event manager on the day', (p) => (p.includes.some((i) => /event manager/i.test(i)) ? yes : no)],
      ['Service staff', (p) => esc(staff(p))]
    ];
    $('[data-compare]').innerHTML = `<caption class="sr-only">Packages compared (sample prices)</caption>
      <thead><tr><th scope="col"><span class="sr-only">Feature</span></th>${content.packages.map((p) => `<th scope="col">${esc(p.name)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(([label, fn]) => `<tr><th scope="row">${label}</th>${content.packages.map((p) => `<td>${fn(p)}</td>`).join('')}</tr>`).join('')}</tbody>`;
    const evening = menus.sections.find((s) => s.id === 'evening').dishes;
    $('[data-extras]').innerHTML = [
      ['Extra canapés', `${money(E.canape)} each, a guest`],
      ['Cheese course', `${money(E.cheese)} a guest`],
      ['China, glassware &amp; linen', `${money(E.hire)} a guest`],
      ['Children under 12', `${pounds(E.child)} each`],
      ...E.drinks.filter((d) => d.price).map((d) => [esc(d.label), `${moneyShort(d.price)} a guest`]),
      ...evening.map((d) => [`Evening: ${esc(d.name)}`, `${pounds(d.price)} an evening guest`])
    ].map(([k, v]) => `<tr><th scope="row">${k}</th><td>${v}</td></tr>`).join('');
    const q = { type: 'wedding', date: '2027-06-19', guests: 100, evening: 30, children: 4, pkg: pkgById('long-table'), canapes: ['crab', 'tartlet', 'arancini', 'kofta', 'cucumber', 'asparagus'], starters: ['board'], mains: ['lamb-shoulder', 'whole-salmon'], desserts: ['pavlova'], eveningFood: 'pizza', drinks: 'bar-staff' };
    const est = estimate(q);
    $('[data-example-intro]').textContent = `The Long Table for 100 guests on Saturday 19 June 2027, with a sixth canapé, four children, 30 extra evening guests, pizza at nine and a staffed bar.`;
    $('[data-example-lines]').innerHTML = linesHtml(est);
    $('[data-example-total]').textContent = pounds(est.total);
    $('[data-example-head]').textContent = pounds(est.perHead);
    $('[data-faqs="price"]').innerHTML = faqHtml(content.faqs.filter((f) => f.t === 'price'));
  },

  async services({ content }) {
    $('[data-service-blocks]').innerHTML = content.services.map((s, i) => `<section class="section svcblock${i % 2 ? ' svcblock--flip' : ''}" id="${s.id}" aria-labelledby="sv-${s.id}">
      <div class="wrap svcblock__grid">
        <figure class="svcblock__photo">${photo(s.photo, { sizes: '(min-width: 900px) 50vw, 100vw' })}<figcaption>${esc(S.mediaById[s.photo].caption)}</figcaption></figure>
        <div class="svcblock__text">
          <h2 id="sv-${s.id}">${esc(s.name)}</h2>
          <p class="lede">${esc(s.lede)}</p>
          <p>${esc(s.body)}</p>
          <ul class="ticks" role="list">${s.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
          <p><a class="btn btn--primary" href="${s.href || `enquiry.html?type=${s.id === 'weddings' ? 'wedding' : s.id === 'celebrations' ? 'celebration' : 'corporate'}`}">${esc(s.cta || 'Request a quote')}</a></p>
        </div>
      </div></section>`).join('');
    $('[data-venues="wide"]').innerHTML = venueRows(content.venues, true);
  },

  async gallery({ media }) { initGallery($('[data-gallery]'), media); },

  async about({ content }) {
    $('[data-story]').innerHTML = content.story.paras.map((p) => `<p>${esc(p)}</p>`).join('');
    $('[data-facts]').innerHTML = content.story.facts.map((f) => `<li><span class="facts__n">${esc(f.n)}</span><span class="facts__l">${esc(f.label)}</span></li>`).join('');
    $('[data-team]').innerHTML = content.team.map((t) => `<li><span class="team__mono" aria-hidden="true">${esc(t.name.split(' ').map((w) => w[0]).join(''))}</span><h3 class="h4">${esc(t.name)}</h3><p class="team__role">${esc(t.role)}</p><p>${esc(t.body)}</p></li>`).join('');
  },

  async contact({ content, locations }) {
    const k = locations[0];
    $('[data-hours]').innerHTML = k.hours.map((h) => `<div><dt>${esc(h.days)}</dt><dd>${h.closed ? 'Closed' : `${h.open}–${h.close}`}</dd></div>`).join('');
    const st = Data.getOpenStatus(k);
    $('[data-open-status]').innerHTML = `<span class="status ${st.open ? 'is-open' : 'is-closed'}">Office: ${esc(st.label)}</span>`;
    const form = $('[data-contact-form]');
    const opts = content.tastings.map((t) => ({ ...t, label: `${fmt(t.date, { weekday: 'long', day: 'numeric', month: 'long' })}, ${t.time}` }));
    $('[data-tasting-select]').innerHTML = `<option value="">Choose an evening</option>${opts.map((t) => `<option value="${t.date}">${esc(t.label)} (${t.places} places left)</option>`).join('')}`;
    $('[data-tastings]').innerHTML = opts.map((t) => `<li class="tasting">
      <p class="tasting__date"><span>${fmt(t.date, { day: 'numeric' })}</span>${fmt(t.date, { month: 'short' })}</p>
      <div><h3 class="h4">${esc(fmt(t.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}</h3><p>${t.time} · ${esc(t.menu)} · <strong>${t.places} places left</strong></p></div>
      <button class="btn btn--ghost btn--sm" type="button" data-book-tasting="${t.date}">Book places<span class="sr-only"> on ${esc(t.label)}</span></button>
    </li>`).join('');
    $('[data-faqs]').innerHTML = faqHtml(content.faqs);

    RULES.orderRef = (v) => v.trim() === '' || /^#?\d{4}$/.test(v.trim()) || 'Order numbers are four digits, for example 1042';
    const topic = () => form.topic.value;
    const paint = () => $$('[data-topic-field]', form).forEach((f) => { f.hidden = f.dataset.topicField !== topic(); });
    form.addEventListener('change', (e) => { if (e.target.name === 'topic') paint(); });
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-book-tasting]'); if (!b) return;
      form.topic.value = 'tasting'; paint();
      form.tasting.value = b.dataset.bookTasting;
      form.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
      form.name.focus({ preventScroll: true });
    });
    const q = new URLSearchParams(location.search);
    if (q.get('topic') && form.querySelector(`input[name="topic"][value="${CSS.escape(q.get('topic'))}"]`)) form.topic.value = q.get('topic');
    if (q.get('date') && /^\d{4}-\d{2}-\d{2}$/.test(q.get('date'))) form.message.value = `We'd like to go on the waiting list for ${dateLong(q.get('date'))}.`;
    paint();
    initForm(form, {
      onSubmit: () => Data.submitEnquiry('contact'),
      onSuccess: () => {
        const t = { tasting: `We'd confirm your places for ${form.tasting.selectedOptions[0]?.textContent.replace(/ \(.*/, '') || 'the evening'} by email. Demo: nothing was sent.`, shop: 'The kitchen would reply the same day if it\'s before noon. Demo: nothing was sent.' };
        $('[data-success-text]').textContent = t[topic()] || 'Rosa would reply within two working days. Demo: nothing was sent.';
      }
    });
  },

  async order() { await initOrderPage(document); },
  async checkout({ config, menu }) { await initCheckout(document, { config, menu }); },
  async confirmation({ config }) { initTracking(document, { config }); },

  async allergens({ menu }) {
    const keys = Object.entries(menu.allergenKeys);
    $('[data-allergen-table]').innerHTML = `<table class="dtable allergen-table"><caption class="sr-only">Allergens in each shop product (sample data)</caption>
      <thead><tr><th scope="col">Product</th>${keys.map(([, v]) => `<th scope="col"><span>${esc(v)}</span></th>`).join('')}</tr></thead>
      <tbody>${menu.categories.map((c) => `<tr class="allergen-table__cat"><th scope="rowgroup" colspan="${keys.length + 1}">${esc(c.name)}</th></tr>${menu.products.filter((p) => p.categoryId === c.id).map((p) => `<tr><th scope="row">${esc(p.name)}</th>${keys.map(([k, v]) => (p.allergens || []).includes(k) ? `<td class="has"><span aria-hidden="true">●</span><span class="sr-only">Contains ${esc(v)}</span></td>` : '<td><span class="sr-only">No</span></td>').join('')}</tr>`).join('')}`).join('')}</tbody></table>`;
  }
};

/* ---------- the quote builder ---------- */
function quoteBuilder(content, menus) {
  const form = $('[data-quote-form]');
  const B = content.booking; const E = B.extras;
  const section = (id) => menus.sections.find((s) => s.id === id);
  const today = Data.isoDate();
  form.date.min = Data.addDays(today, B.minNoticeDays);
  form.date.max = Data.addDays(today, 365 * B.maxYearsAhead);
  $('[data-venue-list]').innerHTML = content.venues.map((v) => `<option value="${esc(v.name)}">`).join('');

  // Package options
  $('[data-package-options]').innerHTML = content.packages.map((p) => `<label class="pkgopt">
    <input type="radio" name="package" value="${p.id}" ${p.featured ? 'checked' : ''}>
    <span class="pkgopt__body"><span class="pkgopt__name">${esc(p.name)}</span><span class="pkgopt__price">${pounds(p.price)} a guest</span><span class="pkgopt__tag">${esc(p.tagline)}</span><span class="pkgopt__meta">${plural(p.canapes, 'canapé')} · ${p.starter ? 'starter · ' : ''}${p.main.serve === 'sharing' ? 'sharing mains' : 'plated mains'} · from ${p.minGuests} guests</span></span>
  </label>`).join('');
  $('[data-drinks]').innerHTML = E.drinks.map((d, i) => `<label class="opt"><input type="radio" name="drinks" value="${d.id}" ${i === 0 ? 'checked' : ''}><span class="opt__body"><span class="opt__name">${esc(d.label)}</span>${d.price ? `<span class="opt__meta">${moneyShort(d.price)} a guest</span>` : ''}${d.note ? `<span class="opt__desc">${esc(d.note)}</span>` : ''}</span></label>`).join('');

  // URL prefill: from the date check, a package card or a service page
  const qs = new URLSearchParams(location.search);
  if (/^\d{4}-\d{2}-\d{2}$/.test(qs.get('date') || '')) form.date.value = qs.get('date');
  if (content.packages.some((p) => p.id === qs.get('package'))) form.package.value = qs.get('package');
  if (['wedding', 'celebration', 'corporate'].includes(qs.get('type'))) form.type.value = qs.get('type');
  if (Number(qs.get('guests')) > 0) form.guests.value = Math.min(400, Number(qs.get('guests')));

  const pkg = () => pkgById(form.package.value);
  const minGuests = () => Math.max(pkg().minGuests, B.minGuests[form.type.value] || 0);
  RULES.guestsMin = (v) => v === '' || Number(v) >= minGuests() || `${pkg().name} is for ${minGuests()} guests or more. For fewer, try the shop's boards and platters.`;
  RULES.eventDate = (v) => {
    if (!v) return true;
    const a = availability(v);
    return a.state === 'past' ? 'Choose a date in the future'
      : a.state === 'short' ? `We need three weeks' notice. For anything sooner, call us on ${S.config.business.telephone}`
      : a.state === 'far' ? 'We take bookings up to three years ahead'
      : a.state === 'full' ? 'All three teams are booked that day. Choose another date' : true;
  };

  // Menu choices: rebuilt when the package or the season changes; choices still on offer are kept.
  const fits = (d, serve, season) => (!serve || !d.serve || d.serve === 'both' || d.serve === serve) && (!season || d.season === 'all' || d.season === season);
  const groups = () => {
    const p = pkg(); const season = form.date.value ? seasonOf(form.date.value) : null;
    return [
      { id: 'canapes', name: 'Canapés', type: 'checkbox', max: 8, included: p.canapes, list: section('canapes').dishes.filter((d) => fits(d, null, season)),
        rule: `${p.canapes} included. Add up to ${8 - p.canapes} more at ${money(E.canape)} a guest each.` },
      p.starter && { id: 'starters', name: p.starter.serve === 'sharing' ? 'Sharing starter' : 'Starter', type: 'radio', max: 1, list: section('starters').dishes.filter((d) => fits(d, p.starter.serve, season)), rule: 'Choose one.' },
      { id: 'mains', name: p.main.serve === 'sharing' ? 'Sharing mains' : 'Mains', type: 'checkbox', max: p.main.choose, list: section('mains').dishes.filter((d) => fits(d, p.main.serve, season)),
        rule: p.main.serve === 'sharing' ? `Choose ${p.main.choose}. They go down the table with sides.` : `Choose ${p.main.choose}. Guests pre-order one; we add a vegetarian main for anyone who needs it.` },
      { id: 'desserts', name: p.dessert.serve === 'table' ? 'Dessert' : 'Pudding', type: 'radio', max: 1, list: section('desserts').dishes.filter((d) => fits(d, p.dessert.serve, season)), rule: 'Choose one.' },
      { id: 'eveningFood', name: 'Evening food', type: 'radio', max: 1, optional: true, list: section('evening').dishes,
        rule: p.evening ? 'Included for day guests. Extra evening guests are charged per head.' : 'Optional. Priced per guest, day and evening.' }
    ].filter(Boolean);
  };
  const picked = () => Object.fromEntries(['canapes', 'starters', 'mains', 'desserts', 'eveningFood'].map((n) => [n, $$(`[name="${n}"]:checked`, form).map((i) => i.value)]));
  const paintChoices = () => {
    const keep = picked();
    $('[data-menu-choices]').innerHTML = groups().map((g) => `<fieldset class="mchoice" data-group="${g.id}" data-max="${g.max}">
      <legend class="mchoice__title">${esc(g.name)}</legend>
      <p class="mchoice__rule"><span>${esc(g.rule)}</span> <span class="mchoice__count" data-count></span></p>
      <div class="mchoice__opts">
        ${g.optional ? `<label class="dish dish--none"><input type="radio" name="${g.id}" value="" ${keep[g.id]?.length ? '' : 'checked'}><span class="dish__body"><span class="dish__name">No evening food</span></span></label>` : ''}
        ${g.list.map((d) => `<label class="dish"><input type="${g.type}" name="${g.id}" value="${d.id}" ${keep[g.id]?.includes(d.id) ? 'checked' : ''}><span class="dish__body"><span class="dish__name">${esc(d.name)}</span><span class="dish__desc">${esc(d.desc)}</span><span class="dish__tags">${dietTags(d.diet)}${d.supplement ? `<span class="dish__sup">+${pounds(d.supplement)} a guest</span>` : ''}${d.price ? `<span class="dish__sup">${pounds(d.price)} a guest</span>` : ''}</span></span></label>`).join('')}
      </div></fieldset>`).join('');
    // A radio group that lost its choice falls back to nothing chosen; trim checkbox groups to their limit.
    $$('.mchoice', form).forEach((fs) => {
      const max = Number(fs.dataset.max);
      $$('input[type="checkbox"]:checked', fs).slice(max).forEach((i) => { i.checked = false; });
    });
    const season = form.date.value ? seasonOf(form.date.value) : null;
    $('[data-season-note]').textContent = season
      ? `Showing ${season === 'ss' ? 'spring and summer' : 'autumn and winter'} dishes for ${dateLong(form.date.value)}. V vegetarian, VG vegan, GF gluten-free.`
      : 'Choose a date to see that season\'s dishes. V vegetarian, VG vegan, GF gluten-free.';
    limitChecks();
  };
  const limitChecks = () => $$('.mchoice', form).forEach((fs) => {
    const boxes = $$('input[type="checkbox"]', fs); if (!boxes.length) return;
    const max = Number(fs.dataset.max); const n = boxes.filter((b) => b.checked).length;
    boxes.forEach((b) => { b.disabled = !b.checked && n >= max; b.closest('.dish').classList.toggle('is-off', b.disabled); });
    const inc = fs.dataset.group === 'canapes' ? pkg().canapes : max;
    $('[data-count]', fs).textContent = fs.dataset.group === 'canapes' && n > inc ? `${n} chosen (${n - inc} extra)` : `${n} of ${inc} chosen`;
  });

  // Read the form into a quote
  const num = (v) => Math.max(0, Math.floor(Number(v) || 0));
  const read = () => {
    const p = picked();
    return {
      type: form.type.value, names: form.names.value.trim(), date: form.date.value, venue: [form.venue.value.trim(), form.town.value.trim()].filter(Boolean).join(', '),
      guests: num(form.guests.value), evening: num(form.evening.value), children: num(form.children.value), pkg: pkg(),
      canapes: p.canapes, starters: p.starters, mains: p.mains, desserts: p.desserts, eveningFood: p.eveningFood[0] || '',
      drinks: form.drinks.value, cheese: form.cheese.checked, hire: form.hire.checked
    };
  };

  const paintDate = () => {
    const out = $('[data-date-status]'); const v = form.date.value;
    if (!v) { out.innerHTML = ''; return; }
    const a = availability(v);
    out.innerHTML = a.state === 'open' ? `${teamDots(a)} <strong>${freeText(a)}</strong> on this date. ${esc(a.band.label)} pricing.` : a.state === 'full' ? `${teamDots(a)} Fully booked.` : '';
  };
  const paintExtras = () => {
    const p = pkg();
    [['cheese', p.cheese, E.cheese], ['hire', p.hire, E.hire]].forEach(([n, inc, price]) => {
      const box = form[n];
      if (inc) { box.checked = true; box.disabled = true; } else if (box.disabled) { box.disabled = false; box.checked = false; }
      $(`[data-extra-price="${n}"]`).textContent = inc ? `Included in ${p.name}` : `${money(price)} a guest`;
    });
    $('[data-guests-hint]').textContent = `Adults at the meal. ${p.name} is for ${minGuests()} guests or more.`;
  };
  let lastTotal = '';
  const paint = () => {
    const q = read(); const est = estimate(q);
    $('[data-menu-card="live"]').innerHTML = menuCardHtml({ ...q, courses: coursesFor(q) }, { label: 'Your menu card' });
    $('[data-est-lines]').innerHTML = linesHtml(est);
    $('[data-est-total]').textContent = pounds(est.total);
    $('[data-est-head]').textContent = pounds(est.perHead);
    $('[data-est-season]').textContent = est.band ? `${est.band.label}: ${est.band.note.toLowerCase()}` : 'Choose a date for seasonal pricing';
    $('[data-est-note]').textContent = `Sample prices including VAT. Your proposal confirms the final price. A ${B.deposit * 100}% deposit (${pounds(est.deposit)}) holds the date.`;
    $('[data-qbar-total]').textContent = pounds(est.total);
    $('[data-qbar-head]').textContent = `${pounds(est.perHead)} a guest`;
    // Announce the new total politely, once it settles, rather than on every keystroke.
    const t = `Estimate ${pounds(est.total)}, ${pounds(est.perHead)} a guest`;
    if (t !== lastTotal) { clearTimeout(paint.t); paint.t = setTimeout(() => { $('[data-est-live]').textContent = t; }, 900); lastTotal = t; }
  };

  form.addEventListener('change', (e) => {
    const n = e.target.name;
    if (n === 'package' || n === 'date' || n === 'type') { paintExtras(); paintChoices(); paintDate(); }
    if (['canapes', 'mains'].includes(n)) limitChecks();
    paint();
  });
  form.addEventListener('input', (e) => { if (['names', 'venue', 'town', 'guests', 'evening', 'children'].includes(e.target.name)) paint(); });

  paintExtras(); paintChoices(); paintDate(); paint();

  // Hide the mobile estimate bar while the card itself is on screen.
  const bar = $('[data-qbar]');
  new IntersectionObserver(([en]) => bar.classList.toggle('is-hidden', en.isIntersecting), { threshold: 0.15 }).observe($('#quote-card'));

  initForm(form, {
    onSubmit: () => Data.submitEnquiry('quote'),
    onSuccess: (res) => {
      const q = read(); const est = estimate(q);
      bar.hidden = true;
      const first = form.name.value.trim().split(/\s+/)[0];
      $('[data-done-title]').textContent = `Thank you, ${first}.`;
      $('[data-done-text]').textContent = `We've pencilled in ${dateLong(q.date)} for fourteen days while Rosa writes your proposal. On a live site she'd reply within two working days. Demo: nothing was sent or stored.`;
      $('[data-done-facts]').innerHTML = [
        ['Reference', res.ref], ['Date', dateLong(q.date)], ['Guests', `${q.guests}${q.evening ? ` + ${q.evening} evening` : ''}${q.children ? ` + ${plural(q.children, 'child', 'children')}` : ''}`],
        ['Package', q.pkg.name], ['Estimate', `${pounds(est.total)} (${pounds(est.perHead)} a guest)`]
      ].map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('');
      document.body.classList.add('quote-sent');
    }
  });
  $('[data-print]').addEventListener('click', () => window.print());
  $('[data-restart]').addEventListener('click', () => { location.href = 'enquiry.html'; });
}

boot().catch((e) => { console.error(e); toast('Something went wrong loading this page. Please refresh.'); });
