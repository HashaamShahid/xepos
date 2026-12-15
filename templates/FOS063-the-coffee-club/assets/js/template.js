// The Coffee Club (FOS063) page wiring. Shared FoodOS modules do the ordering, checkout, tracking,
// forms and gallery; this file supplies the café's own pieces (the named-cup hero, the day line,
// price lists by cup size, the coffee-ring stamp card) and decides what each page mounts.
import { $, $$, esc, money, setLocale, toast, toMinutes, fromMinutes, slotLabel } from '../../../../shared/js/format.js';
import * as Data from '../../../../shared/js/demo-data-service.js';
import * as Basket from '../../../../shared/js/basket.js';
import { initNavigation } from '../../../../shared/js/navigation.js';
import { artFor, configureOrdering, initOrderPage, mountProductGrid, openProductModal, DIET_CODES } from '../../../../shared/js/ordering.js';
import { initCheckout } from '../../../../shared/js/checkout.js';
import { initTracking } from '../../../../shared/js/tracking.js';
import { initOfferBar } from '../../../../shared/js/offer-bar.js';
import { initForm } from '../../../../shared/js/forms.js';
import { initGallery } from '../../../../shared/js/media.js';
import { cupPhoto, cupCode, renderMedia, setCupName, getCupName } from './art.js';

const page = document.body.dataset.page;
const NAME_KEY = 'foodos:FOS063:cup-name';
const star = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m12 2 3 6.9 7.5.7-5.7 5 1.7 7.4L12 18.3 5.5 22l1.7-7.4-5.7-5 7.5-.7z"/></svg>';
const hhmm = (t) => t.replace(/^0/, ''); // 07:00 → 7:00
const article = (s) => (/^[aeiou]/i.test(s) ? 'an' : 'a');
const readName = () => { try { return sessionStorage.getItem(NAME_KEY) || ''; } catch { return ''; } };
const saveName = (n) => { try { n ? sessionStorage.setItem(NAME_KEY, n) : sessionStorage.removeItem(NAME_KEY); } catch { /* storage blocked */ } setCupName(n); };

async function boot() {
  const [config, menu, content, locations] = await Promise.all([Data.getConfig(), Data.getMenu(), Data.getContent(), Data.getLocations()]);
  const loc = locations[0];
  setLocale(config.business.locale, config.business.currency);
  setCupName(readName());
  Basket.initBasket(config.templateId);
  applyServingTimes(menu, loc);
  Basket.reprice(menu.byId);
  initOfferBar().catch(() => {});
  initNavigation();
  configureOrdering({ renderMedia, menu, config });
  initForm($('[data-newsletter]'), { onSubmit: () => Data.submitEnquiry('newsletter') });

  const status = Data.getOpenStatus(loc);
  $$('[data-open-status]').forEach((el) => { el.innerHTML = `<span class="open-dot${status.open ? ' is-open' : ''}">${esc(status.label)}</span>`; });
  const today = Data.londonNow().day;
  $$('[data-hours]').forEach((el) => {
    el.innerHTML = loc.hours.map((h) => `<div${h.dayIndexes.includes(today) ? ' class="is-today"' : ''}><dt>${esc(h.days)}</dt><dd>${esc(h.label)}</dd></div>`).join('');
  });
  $$('[data-map]').forEach((el) => { el.innerHTML = mapArt(loc); });

  // Any element with data-order-product opens that item; data-preset="milk:oat,extras:shot" pre-selects options.
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-order-product]');
    if (!b) return;
    e.preventDefault();
    const preset = b.dataset.preset ? Object.fromEntries(b.dataset.preset.split(',').map((kv) => kv.split(':'))) : null;
    openProductModal(menu.byId[b.dataset.orderProduct], { preset });
  });

  await PAGES[page]?.({ config, menu, content, loc });
}

/* ---------- serving times: breakfast until 11:30, lunch from 12:00 ---------- */
// While the café is open, dishes whose serving window has ended for the day can't be ordered.
// Before opening and after closing nothing changes: orders then are for later today or tomorrow.
function servingState(cat, loc, now = Data.londonNow()) {
  if (!cat.serving) return null;
  const hours = Data.hoursFor(loc, now.day);
  const open = Data.getOpenStatus(loc, now).open;
  const from = Math.max(toMinutes(cat.serving.from), hours ? toMinutes(hours.open) : 0);
  const to = toMinutes(cat.serving.to);
  if (!open) return { state: 'later', label: `Served ${hhmm(fromMinutes(from))}–${hhmm(cat.serving.to)}` };
  if (now.minutes >= to) return { state: 'done', label: 'Finished for today' };
  if (now.minutes < from) return { state: 'later', label: `From ${hhmm(cat.serving.from)}` };
  return { state: 'now', label: `Serving now until ${hhmm(cat.serving.to)}` };
}
function applyServingTimes(menu, loc) {
  for (const cat of menu.categories) {
    const s = servingState(cat, loc);
    if (!s || s.state === 'now') continue;
    for (const p of menu.products.filter((x) => x.categoryId === cat.id)) {
      if (s.state === 'done') { p.available = false; p.labels = ['Finished for today']; }
      else if (Data.getOpenStatus(loc).open) p.labels = [...(p.labels || []), s.label];
    }
  }
}

/* ---------- template markup ---------- */
const dietCodes = (p, menu) => ((p.dietary || []).length
  ? `<span class="fitem__codes">${p.dietary.map((d) => `<abbr title="${esc(menu.dietaryKeys[d])}">${DIET_CODES[d] || ''}</abbr>`).join('')}</span>` : '');
const priceHtml = (p) => (p.promoPrice != null ? `<s>${money(p.price)}</s> ${money(p.promoPrice)}` : money(p.price));
const addBtn = (p) => (p.available ? `<button type="button" class="add-btn" data-order-product="${esc(p.id)}">Add<span class="sr-only"> ${esc(p.name)}</span></button>` : '<span class="small muted">Sold out</span>');

function sizeNote(p) {
  const kind = p.art?.kind;
  if (kind === 'bottle') return '275ml bottle';
  if (kind === 'juice') return 'Glass';
  if (kind === 'iced') return '12oz cup';
  const size = (p.art?.layers || []).find((l) => l.startsWith('size:'))?.slice(5);
  return size === '4' ? 'One size · 4oz' : `One size · ${size}oz`;
}

function priceTable(menu, catId, { caption = true } = {}) {
  const cat = menu.categories.find((c) => c.id === catId);
  const items = menu.products.filter((p) => p.categoryId === catId);
  return `<table class="prices">${caption ? `<caption class="sr-only">${esc(cat.name)} prices by cup size (sample)</caption>` : ''}
    <thead><tr><th scope="col">Drink</th><th scope="col" class="num">Small 8oz</th><th scope="col" class="num">Regular 12oz</th><th scope="col" class="act"><span class="sr-only">Order</span></th></tr></thead>
    <tbody>${items.map((p) => {
      const sized = p.modifierGroups.find((g) => g.id === 'size');
      const base = p.promoPrice ?? p.price;
      const large = sized?.options.find((o) => o.id === '12oz');
      const cells = sized ? `<td class="num" data-label="8oz">${money(base)}</td><td class="num" data-label="12oz">${money(base + (large?.price || 0))}</td>`
        : `<td class="span" colspan="2">${money(base)} · ${esc(sizeNote(p))}</td>`;
      return `<tr${p.available ? '' : ' class="is-unavailable"'}><th scope="row">${esc(p.name)}${dietCodes(p, menu)}<small>${esc(p.description)}</small></th>${cells}<td class="act">${addBtn(p)}</td></tr>`;
    }).join('')}</tbody></table>`;
}

function guestCard(g, { heading = 'h2' } = {}) {
  return `<p class="eyebrow">Guest coffee · ${esc(g.until)}</p>
    <${heading} class="h3" id="guest-h">${esc(g.name)}</${heading}>
    <p>${esc(g.body)}</p>
    <ul class="guest__notes" role="list" aria-label="Tasting notes">${g.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>
    <dl><dt>Producer</dt><dd>${esc(g.producer)}</dd><dt>Region</dt><dd>${esc(g.region)}, ${esc(g.altitude)}</dd><dt>Variety</dt><dd>${esc(g.variety)}</dd><dt>Process</dt><dd>${esc(g.process)}</dd></dl>
    <div class="guest__actions"><button type="button" class="btn btn--primary btn--sm" data-order-product="pour-over">Order a V60</button><button type="button" class="btn btn--ghost btn--sm" data-order-product="guest-filter">Buy the beans</button></div>`;
}

// A coffee-cup ring for each stamp: an uneven stain, a drip, a slightly different angle every time.
function ringSvg(i, stamped) {
  if (!stamped) return '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="38" fill="none" stroke="#B9B3AA" stroke-width="2" stroke-dasharray="4 6"/></svg>';
  const r = 36 + (i % 3) * 1.5;
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><g transform="rotate(${(i * 67) % 360} 50 50)">
    <circle cx="50" cy="50" r="${r}" fill="#B9732F" fill-opacity=".07" stroke="#B9732F" stroke-opacity=".75" stroke-width="${4 + (i % 2)}" stroke-dasharray="${150 + (i % 4) * 20} 9 40 6"/>
    <circle cx="50" cy="50" r="${r - 5}" fill="none" stroke="#B9732F" stroke-opacity=".3" stroke-width="1.5"/>
    <circle cx="${50 + r + 4}" cy="54" r="${2.5 + (i % 3)}" fill="#B9732F" fill-opacity=".6"/></g></svg>`;
}

function ringCard(loyalty, { name } = {}) {
  const m = loyalty.demoMember;
  const left = loyalty.stampsRequired - m.stamps;
  return `<article class="ringcard" aria-labelledby="ring-h">
    <div class="ringcard__top"><div><p class="ringcard__name" id="ring-h">${esc(loyalty.programmeName)}</p><p class="ringcard__sub">Your digital loyalty card · ${esc(name || m.firstName)} · member since ${esc(m.memberSince)}</p></div><img src="assets/images/mark.svg" alt="" width="44" height="44"></div>
    <ol class="ringcard__grid" aria-label="Stamps">${Array.from({ length: loyalty.stampsRequired }, (_, i) => `<li class="ringcard__slot${i < m.stamps ? ' is-stamped' : ''}">${ringSvg(i, i < m.stamps)}<b aria-hidden="true">${i + 1}</b><span class="sr-only">Stamp ${i + 1}: ${i < m.stamps ? 'collected' : 'not yet'}</span></li>`).join('')}</ol>
    <p class="ringcard__count">${m.stamps} of ${loyalty.stampsRequired} stamps collected</p>
    <p class="ringcard__left">Collect ${left} more stamp${left === 1 ? '' : 's'} to unlock your free coffee.</p>
  </article>`;
}

// A stand-in QR code drawn from the member number (finder squares plus seeded modules). It encodes nothing.
function qrSvg(seed) {
  const n = 25; let h = 0; for (const c of seed) h = (h * 131 + c.charCodeAt(0)) >>> 0;
  const rnd = () => { h = (h * 1103515245 + 12345) >>> 0; return (h >>> 16) & 1; };
  const finder = (x, y) => `<rect x="${x}" y="${y}" width="7" height="7" fill="#231A15"/><rect x="${x + 1}" y="${y + 1}" width="5" height="5" fill="#FAFAF7"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3" fill="#231A15"/>`;
  let cells = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const inFinder = (x < 8 && y < 8) || (x > n - 9 && y < 8) || (x < 8 && y > n - 9);
    if (!inFinder && rnd()) cells += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
  }
  return `<svg viewBox="-2 -2 ${n + 4} ${n + 4}" role="img" aria-label="Sample member code"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#FAFAF7"/><g fill="#231A15">${cells}</g>${finder(0, 0)}${finder(n - 7, 0)}${finder(0, n - 7)}</svg>`;
}

function reviewCards(reviews) {
  return reviews.map((r) => `<figure class="review">
    <div class="stars" role="img" aria-label="${r.rating} out of 5 stars">${star.repeat(r.rating)}</div>
    <blockquote>“${esc(r.text)}”</blockquote>
    <figcaption><strong>${esc(r.name)}</strong> · ${esc(r.location)} <span class="muted">via ${esc(r.source)} (sample)</span></figcaption></figure>`).join('');
}

const valueCards = (values) => values.map((v) => `<article class="value" id="value-${esc(v.id)}"><p class="value__tag" aria-hidden="true">${esc(v.id)}</p><h3>${esc(v.title)}</h3><p>${esc(v.body)}</p></article>`).join('');

// Drawn street plan: Gloucester Road running up the page, side streets, the common and a pin.
function mapArt(loc) {
  return `<svg viewBox="0 0 600 450" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Street plan showing ${esc(loc.address[0])}">
    <rect width="600" height="450" fill="#E1E5D8"/>
    <path d="M430 -10 C470 60 520 90 610 110 L610 -10Z" fill="#C9D3B6"/>
    <g fill="none" stroke="#FAFAF7" stroke-linecap="round">
      <path d="M150 470 C210 330 260 250 330 170 S420 40 450 -20" stroke-width="30"/>
      <path d="M-20 160 L620 260" stroke-width="16"/><path d="M-20 330 L620 410" stroke-width="16"/>
      <path d="M40 -20 L120 470" stroke-width="12"/><path d="M500 140 L560 470" stroke-width="12"/>
      <path d="M330 170 L610 200" stroke-width="10"/>
    </g>
    <g font-family="Figtree, sans-serif" font-weight="700" font-size="12" letter-spacing="2.4" fill="#5A554F">
      <text transform="translate(205 372) rotate(-58)">GLOUCESTER ROAD</text>
      <text x="380" y="248" transform="rotate(9 380 248)">BERKELEY ROAD</text>
      <text x="470" y="40">THE COMMON</text>
    </g>
    <g transform="translate(300 214)">
      <circle r="30" fill="#B9732F" fill-opacity=".15"/>
      <path d="M0 14 C-16 -2 -16 -22 0 -26 C16 -22 16 -2 0 14Z" fill="#33402C" stroke="#231A15" stroke-width="2.5"/>
      <circle cy="-11" r="5" fill="#FAFAF7"/>
      <rect x="14" y="-40" width="132" height="28" rx="14" fill="#FAFAF7" stroke="#231A15" stroke-width="1.5"/>
      <text x="80" y="-21" text-anchor="middle" font-family="'Young Serif', Georgia, serif" font-size="14" fill="#231A15">The Coffee Club</text>
    </g></svg>`;
}

function readyText(loc, config) {
  const status = Data.getOpenStatus(loc);
  if (status.open) return `<strong>Ready in about ${loc.prepMinutes.collection} minutes.</strong> ${esc(loc.name)}: ${esc(status.label.toLowerCase())}.`;
  const slots = Data.getTimeSlots(loc, 'collection', { slotMinutes: config.ordering.slotMinutes, orderAhead: true });
  return slots.length ? `<strong>We're closed right now.</strong> Order now and collect from ${esc(slotLabel(slots[0]).replace('Today at', 'today at').replace('Tomorrow at', 'tomorrow at'))}.` : `<strong>We're closed right now.</strong> ${esc(status.label)}.`;
}

/* ---------- day line: what's on at the bar, hour by hour ---------- */
function dayLine(root, { menu, content, loc, config }) {
  const now = Data.londonNow();
  let day = now.day; let hours = Data.hoursFor(loc, day);
  const open = Data.getOpenStatus(loc, now).open;
  const afterClose = !hours || now.minutes >= toMinutes(hours.close);
  if (afterClose) { day = (day + 1) % 7; hours = Data.hoursFor(loc, day); }
  const start = toMinutes(hours.open); const end = toMinutes(hours.close);
  const pct = (m) => ((Math.min(Math.max(m, start), end) - start) / (end - start)) * 100;
  const rows = [{ name: 'Coffee and bakes', from: start, to: end }, ...menu.categories.filter((c) => c.serving).map((c) => ({ name: c.name, from: Math.max(start, toMinutes(c.serving.from)), to: toMinutes(c.serving.to) }))];
  const isToday = !afterClose;
  $('[data-day-title]', root).textContent = isToday ? 'Today at the bar' : 'Tomorrow at the bar';
  $('[data-day-status]', root).innerHTML = open ? `<span class="open-dot is-open">Open now · until ${hhmm(hours.close)}</span>`
    : isToday ? `<span class="open-dot">Opens today at ${hhmm(hours.open)}</span>` : `<span class="open-dot">Closed now · opens tomorrow at ${hhmm(hours.open)}</span>`;
  const ticks = []; for (let m = Math.ceil(start / 60) * 60; m < end; m += 60) ticks.push(m);
  const chart = $('[data-dayline]', root);
  chart.innerHTML = `<div class="dayline__ticks" aria-hidden="true" style="grid-template-columns:${ticks.map((m, i) => `${((ticks[i + 1] ?? end) - m) / (end - start)}fr`).join(' ')};padding-left:${pct(ticks[0])}%">${ticks.map((m) => `<span>${hhmm(fromMinutes(m))}</span>`).join('')}</div>
    ${rows.map((r) => {
      const state = isToday && open ? (now.minutes >= r.to ? 'is-done' : now.minutes >= r.from ? 'is-now' : '') : '';
      return `<div class="dayline__row"><span class="dayline__label">${esc(r.name)}</span><div class="dayline__track"><span class="dayline__bar ${state}" style="left:${pct(r.from)}%;width:${pct(r.to) - pct(r.from)}%">${hhmm(fromMinutes(r.from))}–${hhmm(fromMinutes(r.to))}</span></div></div>`;
    }).join('')}
    ${isToday && open ? `<div class="dayline__now" style="left:calc(var(--label) + (100% - var(--label)) * ${pct(now.minutes) / 100})"><span>Now ${hhmm(fromMinutes(now.minutes))}</span></div>` : ''}`;
  chart.setAttribute('role', 'img');
  chart.setAttribute('aria-label', rows.map((r) => `${r.name} ${fromMinutes(r.from)} to ${fromMinutes(r.to)}`).join(', '));
  const servingNow = rows.filter((r) => open && now.minutes >= r.from && now.minutes < r.to).map((r) => r.name.toLowerCase());
  const g = content.guestCoffee;
  $('[data-day-facts]', root).innerHTML = `
    <div><dt>Serving</dt><dd>${servingNow.length ? esc(servingNow.join(', ').replace(/^./, (c) => c.toUpperCase())) : `From ${hhmm(hours.open)}: ${esc(rows.slice(0, 3).map((r) => r.name.toLowerCase()).join(', '))}`}</dd></div>
    <div><dt>On filter</dt><dd><a class="link" href="drinks.html#guest">${esc(g.name)}</a>: ${esc(g.notes.join(', ').toLowerCase())}</dd></div>
    <div><dt>Pick-up</dt><dd>${readyText(loc, config)}</dd></div>`;
}

/* ---------- pages ---------- */
const PAGES = {
  async home({ config, menu, content, loc }) {
    // Hero: a name, a usual, and the cup that goes with them.
    const form = $('[data-usual]');
    const usuals = content.usuals.filter((u) => menu.byId[u.productId]);
    let current = 0;
    const input = form.name;
    input.value = getCupName();
    $('[data-usuals]').innerHTML = usuals.map((u, i) => `<button type="button" class="usual__chip" aria-pressed="${i === 0}" data-usual="${i}">${esc(u.label)}</button>`).join('');
    const selectionsFor = (product, preset = {}) => {
      const sel = {};
      for (const g of product.modifierGroups) {
        const o = g.options.find((x) => x.id === preset[g.id]) || g.options.find((x) => x.default);
        if (o) sel[g.id] = { [o.id]: 1 };
      }
      return sel;
    };
    const paint = () => {
      const u = usuals[current]; const p = menu.byId[u.productId]; const name = getCupName();
      const code = cupCode(artFor(p, selectionsFor(p, u.preset)));
      const ink = $('[data-hero-cup] .cup-photo__ink');
      const html = cupPhoto(content.cupPhoto, { name, code, eager: true, label: `${u.label} in a takeaway cup${name ? `, with ${name} written on it` : ''}` });
      // after the first paint only the writing changes, so the photo never reloads or flickers
      if (ink) { const tmp = document.createElement('div'); tmp.innerHTML = html; ink.replaceWith($('.cup-photo__ink', tmp)); $('[data-hero-cup] .cup-photo').setAttribute('aria-label', $('.cup-photo', tmp).getAttribute('aria-label')); }
      else $('[data-hero-cup]').innerHTML = html;
      $('[data-usual-go]').textContent = `Order ${article(u.label)} ${u.label.toLowerCase()}`;
    };
    $('[data-usuals]').addEventListener('click', (e) => {
      const b = e.target.closest('[data-usual]'); if (!b) return;
      current = Number(b.dataset.usual);
      $$('[data-usual]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      paint();
    });
    input.addEventListener('input', () => { saveName(input.value.replace(/[^\p{L}\p{M}' -]/gu, '')); paint(); });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const u = usuals[current];
      openProductModal(menu.byId[u.productId], { preset: u.preset });
    });
    $('[data-ready]').innerHTML = readyText(loc, config);
    paint();

    dayLine($('.dayline'), { menu, content, loc, config });
    $('[data-price-table="coffee"]').innerHTML = priceTable(menu, 'coffee');
    $('[data-guest]').innerHTML = guestCard(content.guestCoffee);
    mountProductGrid($('[data-featured]'), ['avocado-toast', 'big-plate', 'cardamom-bun', 'ham-toastie'].map((id) => menu.byId[id]).filter(Boolean));
    $('[data-ringcard]').innerHTML = ringCard(content.loyalty);
    $('[data-values]').innerHTML = valueCards(content.values);
    $('[data-reviews]').innerHTML = reviewCards(content.reviews);
  },

  async menu({ menu, loc }) {
    const cats = menu.categories.filter((c) => c.group === 'food');
    $('[data-jump]').innerHTML = cats.map((c) => `<a href="#cat-${esc(c.id)}">${esc(c.short)}</a>`).join('');
    $('[data-food-menu]').innerHTML = cats.map((c) => {
      const s = servingState(c, loc);
      const items = menu.products.filter((p) => p.categoryId === c.id);
      return `<section class="fmenu" id="cat-${esc(c.id)}" aria-labelledby="cat-${esc(c.id)}-h">
        <header class="fmenu__head"><h2 id="cat-${esc(c.id)}-h">${esc(c.name)}</h2>${s ? `<span class="serving is-${s.state}">${esc(s.label)}</span>` : ''}<p>${esc(c.blurb)}</p></header>
        <ul class="fitems" role="list">${items.map((p) => `<li class="fitem${p.available ? '' : ' is-unavailable'}">
          <div class="fitem__art" aria-hidden="true">${renderMedia(p)}</div>
          <div><h3>${esc(p.name)}${dietCodes(p, menu)}</h3><p>${esc(p.description)}</p>${(p.labels || []).length ? `<p>${p.labels.map((l) => `<span class="badge${/sold|finished/i.test(l) ? ' badge--muted' : ''}">${esc(l)}</span>`).join(' ')}</p>` : ''}</div>
          <div class="fitem__side"><span>${priceHtml(p)}</span>${addBtn(p)}</div></li>`).join('')}</ul></section>`;
    }).join('');
  },

  async drinks({ menu, content }) {
    const cats = menu.categories.filter((c) => c.group === 'drinks');
    $('[data-jump]').innerHTML = [...cats.map((c) => `<a href="#cat-${esc(c.id)}">${esc(c.short)}</a>`), '<a href="#guest">Guest coffee</a>', '<a href="#beans">Beans</a>'].join('');
    $('[data-drinks]').innerHTML = cats.map((c) => `<section id="cat-${esc(c.id)}" aria-labelledby="cat-${esc(c.id)}-h"><h2 class="h3" id="cat-${esc(c.id)}-h">${esc(c.name)}</h2><p class="muted">${esc(c.blurb)}</p><div class="table-scroll">${priceTable(menu, c.id)}</div></section>`).join('');
    $('[data-guest]').innerHTML = guestCard(content.guestCoffee);
    mountProductGrid($('[data-beans]'), menu.products.filter((p) => p.categoryId === 'beans'));
    const target = location.hash && document.getElementById(location.hash.slice(1));
    if (target) target.scrollIntoView({ block: 'start' });
  },

  async order() { await initOrderPage(document); },

  async checkout({ config, menu }) {
    await initCheckout(document, { config, menu });
    const form = $('form[data-checkout]');
    if (form && !form.fullname.value && getCupName()) form.fullname.value = getCupName();
  },

  async confirmation({ config }) { initTracking(document, { config }); },

  async loyalty({ content }) {
    const { loyalty } = content;
    $('[data-ringcard]').innerHTML = ringCard(loyalty);
    $('[data-qr]').innerHTML = qrSvg(loyalty.demoMember.memberNo);
    $('[data-rewards]').innerHTML = loyalty.rewards.map((r) => `<li class="reward${r.available ? '' : ' is-locked'}"><strong>${esc(r.title)}</strong><span>${esc(r.cost)}</span><span class="badge ${r.available ? 'badge--brand' : 'badge--muted'}">${r.available ? 'Yours' : `${loyalty.stampsRequired - loyalty.demoMember.stamps} stamps to go`}</span></li>`).join('');
    $('[data-rules]').innerHTML = loyalty.rules.map((r) => `<article><h3>${esc(r.title)}</h3><p class="muted">${esc(r.body)}</p></article>`).join('');
  },

  async login() {
    const form = $('[data-login]');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const errs = [];
      const set = (input, msg) => { const f = input.closest('.field'); f.classList.toggle('is-invalid', !!msg); $('.field__error', f).textContent = msg; $('.field__error', f).hidden = !msg; input.setAttribute('aria-invalid', String(!!msg)); if (msg) errs.push(input); };
      set(form.email, /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.value.trim()) ? '' : 'Enter your email address');
      set(form.password, form.password.value.length >= 8 ? '' : 'Passwords are at least 8 characters');
      if (errs.length) { errs[0].focus(); return; }
      form.password.value = ''; // never kept, even in the demo
      sessionStorage.setItem('foodos:demo-signed-in', '1');
      location.href = 'account.html';
    });
  },

  async account({ config, menu, content }) {
    const signedIn = sessionStorage.getItem('foodos:demo-signed-in') === '1';
    $('[data-account-out]').hidden = signedIn;
    $('[data-account-in]').hidden = !signedIn;
    if (!signedIn) return;
    const { loyalty } = content;
    const name = getCupName() || loyalty.demoMember.firstName;
    $('[data-member]').textContent = name;
    $('[data-ringcard]').innerHTML = ringCard(loyalty, { name });
    const fw = menu.byId['flat-white'];
    $('[data-usual-card]').innerHTML = `<div class="usual-card__art" aria-hidden="true">${cupPhoto(content.cupPhoto, { name, code: cupCode(artFor(fw, { milk: { oat: 1 }, extras: { shot: 1 } })), sizes: '120px' })}</div>
      <p>Flat white<small>Oat · extra shot</small></p><button type="button" class="btn btn--primary btn--sm" data-order-product="flat-white" data-preset="milk:oat,extras:shot">Order it again</button>`;
    $('[data-favs]').innerHTML = ['cardamom-bun', 'avocado-toast', 'batch-brew'].map((id) => menu.byId[id]).map((p) => `<li>${renderMedia(p)}<span><strong>${esc(p.name)}</strong><br><span class="small muted">${money(p.price)}</span></span>${addBtn(p)}</li>`).join('');
    const orders = Data.getOrders(config.templateId);
    $('[data-orders]').innerHTML = orders.length
      ? orders.map((o) => `<li class="ohist"><div><strong>Order #${esc(o.ref)}</strong><span class="muted small">${new Date(o.createdAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })} · pick-up ${esc(slotLabel(o.time).toLowerCase())}</span><span class="small">${o.lines.map((l) => `${l.qty}× ${esc(l.name)}`).join(', ')}</span></div><div class="ohist__side"><strong>${money(o.totals.total)}</strong><a class="link small" href="order-confirmation.html?ref=${esc(o.ref)}">Track</a></div></li>`).join('')
      : '<li class="muted">No orders yet. Orders you place on this demo website appear here.</li>';
    const prefs = $('[data-prefs]');
    prefs.cupName.value = getCupName();
    $('[data-logout]').addEventListener('click', () => { sessionStorage.removeItem('foodos:demo-signed-in'); location.reload(); });
    prefs.addEventListener('submit', (e) => { e.preventDefault(); saveName(prefs.cupName.value.trim()); toast('Preferences saved (demo: nothing was sent)'); });
  },

  async gallery() { initGallery($('[data-gallery]'), await Data.getMedia()); },

  async about({ content }) {
    $('[data-story]').innerHTML = content.story.map((s) => `<li><b>${esc(s.year)}</b><p>${esc(s.text)}</p></li>`).join('');
    $('[data-values]').innerHTML = valueCards(content.values);
    $('[data-team]').innerHTML = content.team.map((t) => `<article class="person"><div class="person__mono" aria-hidden="true">${esc(t.name.split(' ').map((w) => w[0]).join(''))}</div><h3>${esc(t.name)}</h3><p class="person__role">${esc(t.role)}</p><p>${esc(t.body)}</p></article>`).join('');
    if (location.hash === '#cups') document.getElementById('value-cups')?.scrollIntoView({ block: 'center' });
  },

  async contact({ content }) {
    $('[data-faqs]').innerHTML = content.faqs.map((f) => `<details><summary>${esc(f.q)}</summary><div><p>${esc(f.a)}</p></div></details>`).join('');
    initForm($('[data-contact-form]'), { onSubmit: () => Data.submitEnquiry('contact') });
  },

  async allergens({ menu }) {
    const keys = Object.entries(menu.allergenKeys);
    $('[data-allergen-table]').innerHTML = `<table class="dtable allergen-table"><caption class="sr-only">Allergens in each menu item (sample data)</caption>
      <thead><tr><th scope="col">Item</th>${keys.map(([, v]) => `<th scope="col"><span>${esc(v)}</span></th>`).join('')}</tr></thead>
      <tbody>${menu.categories.map((c) => `<tr class="allergen-table__cat"><th scope="rowgroup" colspan="${keys.length + 1}">${esc(c.name)}</th></tr>${menu.products.filter((p) => p.categoryId === c.id).map((p) => `<tr><th scope="row">${esc(p.name)}</th>${keys.map(([k, v]) => ((p.allergens || []).includes(k) ? `<td class="has"><span aria-hidden="true">●</span><span class="sr-only">Contains ${esc(v)}</span></td>` : '<td><span class="sr-only">No</span></td>')).join('')}</tr>`).join('')}`).join('')}</tbody></table>`;
  }
};

boot().catch((err) => {
  console.error(err);
  document.getElementById('main')?.insertAdjacentHTML('afterbegin', '<p class="wrap" role="alert" style="padding:24px 0">Something went wrong loading this page. Please refresh.</p>');
});
