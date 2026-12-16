// Chicken Express (FOS035) page wiring: a multi-location chain.
// The branch you choose (saved in the basket context) decides prices, the menu and which
// deals run. Changing it anywhere reloads that branch's local menu and redraws the page.
import { $, $$, esc, money, setLocale, toast, pad } from '../../../../shared/js/format.js';
import * as Data from '../../../../shared/js/demo-data-service.js';
import * as Basket from '../../../../shared/js/basket.js';
import { initNavigation, initTabs } from '../../../../shared/js/navigation.js';
import { configureOrdering, initOrderPage, mountProductGrid, openProductModal, refreshMenu, currentMenu } from '../../../../shared/js/ordering.js';
import { initCheckout } from '../../../../shared/js/checkout.js';
import { initTracking } from '../../../../shared/js/tracking.js';
import { initOfferBar } from '../../../../shared/js/offer-bar.js';
import { renderMedia, priceSticker } from './art.js';

const page = document.body.dataset.page;
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const star = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m12 2 3 6.9 7.5.7-5.7 5 1.7 7.4L12 18.3 5.5 22l1.7-7.4-5.7-5 7.5-.7z"/></svg>';

let locations = [];
let content = {};
let menu;
const branchHooks = new Set(); // page redraws to run after the branch changes
const onBranch = (fn) => branchHooks.add(fn);
const branchId = () => Basket.getContext().locationId || null;
const branch = (id = branchId()) => locations.find((l) => l.id === id) || null;
const priceOf = (p) => (p.promoPrice != null ? p.promoPrice : p.price);

async function boot() {
  const config = await Data.getConfig();
  setLocale(config.business.locale, config.business.currency);
  Basket.initBasket(config.templateId);
  [locations, content] = await Promise.all([Data.getLocations(), Data.getContent()]);
  // Links such as order.html?location=leeds-harehills pick the branch before anything draws.
  const q = new URLSearchParams(location.search);
  if (q.get('location') && branch(q.get('location'))) Basket.setContext({ locationId: q.get('location') });
  menu = await Data.getMenu({ locationId: branchId() });
  Basket.reprice(menu.byId); // deals that started or ended since the basket was filled
  pruneBasket(false);
  initOfferBar().catch(() => {});
  initNavigation();
  initTabs();
  configureOrdering({ renderMedia, menu, config });
  paintBranch();
  paintFooter();
  watchBranch();
  $$('[data-branch-open]').forEach((b) => b.addEventListener('click', () => openBranchPicker()));

  const run = PAGES[page];
  if (run) await run({ config });

  // Any element with data-order-product opens that product's options anywhere on the site.
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-order-product]');
    if (!b) return;
    e.preventDefault();
    const p = currentMenu().byId[b.dataset.orderProduct];
    if (p && !p.available) { toast(`${p.name} isn't on the menu at ${branch()?.name || 'this branch'}`); return; }
    if (p) openProductModal(p);
  });
}

/* ---------- branch state ---------- */
function watchBranch() {
  let loading = null;
  Basket.onChange(async () => {
    const id = branchId();
    if (id === menu.locationId || id === loading) return;
    loading = id;
    const next = await Data.getMenu({ locationId: id });
    if (branchId() !== id) return; // changed again while loading
    loading = null;
    menu = next;
    refreshMenu(menu);
    Basket.reprice(menu.byId);
    pruneBasket(true);
    paintBranch();
    branchHooks.forEach((fn) => fn());
  });
}

/** Removes basket lines the new branch doesn't sell, and says which. */
function pruneBasket(tell) {
  const gone = Basket.getLines().filter((l) => menu.byId[l.productId] && !menu.byId[l.productId].available);
  gone.forEach((l) => Basket.removeLine(l.id));
  if (tell && gone.length) toast(`Removed ${gone.map((l) => l.name).join(', ')}: not sold at ${branch()?.name}`, 4200);
}

function paintBranch() {
  const l = branch();
  const s = l && Data.getOpenStatus(l);
  $$('[data-branch-name]').forEach((el) => { el.textContent = l ? l.name : 'Choose a branch'; });
  $$('[data-branch-label]').forEach((el) => { el.textContent = l ? l.city : 'Your branch'; });
  $$('[data-branch-dot]').forEach((el) => { el.className = `branchchip__dot${l ? (s.open ? ' is-open' : ' is-closed') : ''}`; });
  const bar = $('[data-branchbar]');
  if (bar) bar.innerHTML = l
    ? `Ordering from <strong>${esc(l.name)}, ${esc(l.city)}</strong> <span class="status ${s.open ? 'is-open' : 'is-closed'}">${esc(s.label)}</span>${menu.priceBand === 'city' ? ' <span class="badge">City-centre prices</span>' : ''}`
    : 'Choose your branch for local prices, menu and opening times.';
}

function paintFooter() {
  const list = $('[data-footer-branches]');
  if (!list) return;
  list.innerHTML = locations.map((l) => `<li><a href="branch.html?b=${esc(l.id)}">${esc(l.city)}, ${esc(l.name.replace(' drive-thru', ''))}</a></li>`).join('');
}

/** Picks a branch. In delivery mode it keeps delivery only if the branch covers the saved postcode. */
function chooseBranch(id, { go = false, quiet = false } = {}) {
  const l = branch(id); const c = Basket.getContext();
  const district = (c.postcode || '').split(' ')[0];
  const keepDelivery = c.mode === 'delivery' && l.deliveryPostcodes.includes(district);
  Basket.setContext({ locationId: id, mode: keepDelivery ? 'delivery' : (c.mode === 'delivery' ? 'collection' : c.mode || 'collection'), ...(keepDelivery ? {} : { postcode: null, zoneId: null, eta: null }) });
  if (!quiet) toast(c.mode === 'delivery' && !keepDelivery ? `${l.name} doesn't deliver to ${district}. Switched to collection.` : `Ordering from ${l.name}. Prices and menu updated.`, 3200);
  if (go) location.href = 'order.html';
}

/* ---------- distance ---------- */
function locate(query) {
  const s = query.trim(); if (!s) return null;
  const up = s.toUpperCase().replace(/\s+/g, ' ');
  const pc = up.match(/^([A-Z]{1,2}\d[A-Z\d]?)(\s*\d[A-Z]{2})?$/);
  const geo = content.geo;
  if (pc) {
    if (geo.postcodes[pc[1]]) return { at: geo.postcodes[pc[1]], label: pc[1] };
    const area = pc[1].match(/^[A-Z]+/)[0];
    const near = Object.keys(geo.postcodes).find((k) => k.match(/^[A-Z]+/)[0] === area);
    return near ? { at: geo.postcodes[near], label: pc[1], approx: true } : null;
  }
  const low = s.toLowerCase();
  const town = Object.keys(geo.towns).find((k) => k.toLowerCase() === low) || Object.keys(geo.towns).find((k) => k.toLowerCase().startsWith(low));
  if (town) return { at: geo.towns[town], label: town };
  const b = locations.find((l) => [l.name, l.city, l.area].some((x) => x.toLowerCase().includes(low)));
  return b ? { at: b.geo, label: b.name } : null;
}
function miles([la1, lo1], [la2, lo2]) {
  const r = Math.PI / 180; const a = Math.sin(((la2 - la1) * r) / 2) ** 2 + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin(((lo2 - lo1) * r) / 2) ** 2;
  return 3959 * 2 * Math.asin(Math.sqrt(a));
}
const fmtMiles = (m) => (m < 0.95 ? `${(m * 10 | 0) / 10 || 0.1} mi` : `${m.toFixed(1)} mi`);

/* ---------- the region map: drawn, so no third-party map loads ---------- */
// Equirectangular, scaled for 53.6°N so distances look right (1° of longitude ≈ 0.59° of latitude).
const P = ([lat, lon]) => [(lon + 2.45) * 448 + 20, (53.95 - lat) * 755 + 20];
const line = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${P(p).map((n) => n.toFixed(1)).join(' ')}`).join(' ');
const M62 = [[53.515, -2.33], [53.555, -2.18], [53.6, -2.03], [53.66, -1.93], [53.7, -1.84], [53.735, -1.72], [53.745, -1.62], [53.735, -1.5], [53.72, -1.38], [53.71, -1.27]];
const M1 = [[53.775, -1.52], [53.72, -1.48], [53.66, -1.49], [53.6, -1.47], [53.53, -1.46], [53.45, -1.4], [53.4, -1.38], [53.33, -1.33], [53.29, -1.3]];
const CITIES = [['Leeds', [53.8, -1.55], 66, 4], ['Bradford', [53.795, -1.75], 0, 30], ['Halifax', [53.722, -1.87], -6, 30], ['Huddersfield', [53.646, -1.78], 0, 30], ['Wakefield', [53.683, -1.5], 52, 6], ['Manchester', [53.48, -2.24], 0, 34], ['Sheffield', [53.38, -1.47], 0, 32]];
function regionMap(list, { active = null, you = null, label = 'Map of Chicken Express branches' } = {}) {
  const [mx, my] = P([53.476, -2.24]);
  const pins = list.map((l) => {
    const [x, y] = P(l.geo); const on = l.id === active;
    return `<a href="branch.html?b=${esc(l.id)}" class="pin${on ? ' is-active' : ''}" data-pin="${esc(l.id)}" aria-label="${esc(l.name)}, ${esc(l.city)}">
      <g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><path d="M0 0 C-11 -12 -12 -18 -12 -22 A12 12 0 0 1 12 -22 C12 -18 11 -12 0 0Z" class="pin__body"/><circle cy="-22" r="4.5" class="pin__dot"/></g></a>`;
  }).join('');
  const youPin = you ? (() => { const [x, y] = P(you); return `<g transform="translate(${x} ${y})" class="youpin"><circle r="14" opacity=".25"/><circle r="6"/></g>`; })() : '';
  return `<svg class="regionmap" viewBox="0 0 600 570" role="group" aria-label="${esc(label)}">
    <rect width="600" height="570" rx="18" class="regionmap__bg"/>
    <path d="${line([[53.62, -2.05], [53.58, -1.86], [53.48, -1.74], [53.36, -1.72], [53.3, -1.84], [53.38, -2.0], [53.52, -2.08]])}Z" class="regionmap__peak"/>
    <text x="${P([53.47, -1.92])[0]}" y="${P([53.47, -1.92])[1]}" class="regionmap__area">PEAK DISTRICT</text>
    <ellipse cx="${mx}" cy="${my}" rx="44" ry="44" class="regionmap__road"/>
    <path d="${line(M62)}" class="regionmap__road"/><path d="${line(M1)}" class="regionmap__road"/>
    <ellipse cx="${mx}" cy="${my}" rx="44" ry="44" class="regionmap__roadline"/>
    <path d="${line(M62)}" class="regionmap__roadline"/><path d="${line(M1)}" class="regionmap__roadline"/>
    <g class="regionmap__shield"><rect x="${P([53.62, -2.0])[0] - 18}" y="${P([53.62, -2.0])[1] - 22}" width="36" height="18" rx="4"/><text x="${P([53.62, -2.0])[0]}" y="${P([53.62, -2.0])[1] - 9}">M62</text></g>
    <g class="regionmap__shield"><rect x="${P([53.55, -1.46])[0] + 6}" y="${P([53.55, -1.46])[1] - 9}" width="28" height="18" rx="4"/><text x="${P([53.55, -1.46])[0] + 20}" y="${P([53.55, -1.46])[1] + 4}">M1</text></g>
    ${CITIES.map(([n, at, dx, dy]) => { const [x, y] = P(at); return `<text class="regionmap__city" x="${(x + dx).toFixed(1)}" y="${(y + dy).toFixed(1)}">${n}</text>`; }).join('')}
    ${youPin}${pins}</svg>`;
}

function tagsFor(l) {
  return [l.driveThru && 'Drive-thru', l.lateNight && 'Open till 3am', l.grill && 'Peri grill', l.seats ? `${l.seats} seats` : 'Takeaway only', l.localMenu?.band === 'city' && 'City-centre prices'].filter(Boolean);
}
function branchCard(l, { dist = null, compact = false } = {}) {
  const s = Data.getOpenStatus(l); const mine = l.id === branchId();
  return `<li class="bcard${mine ? ' is-mine' : ''}" id="b-${esc(l.id)}">
    <div class="bcard__top"><h3 class="bcard__name"><a href="branch.html?b=${esc(l.id)}">${esc(l.name)}</a></h3>${dist != null ? `<span class="bcard__dist">${fmtMiles(dist)}</span>` : ''}</div>
    <p class="bcard__city">${esc(l.city)}${mine ? ' · <strong>Your branch</strong>' : ''}</p>
    <p class="status ${s.open ? 'is-open' : 'is-closed'}">${esc(s.label)}</p>
    ${compact ? '' : `<address>${l.address.map(esc).join(', ')}</address><ul class="tags" role="list">${tagsFor(l).map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`}
    <p class="bcard__cta"><button class="btn btn--primary btn--sm" type="button" data-pick="${esc(l.id)}" data-go="1">Order from here</button>${compact ? '' : `<a class="btn btn--ghost btn--sm" href="tel:${esc(l.telephoneHref)}">${esc(l.telephone)}</a>`}</p></li>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-pick]');
  if (!b) return;
  chooseBranch(b.dataset.pick, { go: b.dataset.go === '1' });
});

/* ---------- branch picker dialog (header chip) ---------- */
let picker;
function openBranchPicker() {
  if (!picker) {
    picker = document.createElement('dialog');
    picker.className = 'branchdlg';
    picker.setAttribute('aria-labelledby', 'branchdlg-h');
    picker.innerHTML = `<div class="branchdlg__head"><h2 id="branchdlg-h" class="h3">Choose your branch</h2><button type="button" class="branchdlg__close" data-close aria-label="Close">×</button></div>
      <form class="branchdlg__search" data-dsearch><label class="sr-only" for="dlg-q">Postcode or town</label><input class="input" id="dlg-q" placeholder="Postcode or town" autocomplete="postal-code"><button class="btn btn--sm" type="submit">Sort</button></form>
      <p class="small muted branchdlg__msg" data-dmsg aria-live="polite">Prices, menu and opening hours follow the branch you pick.</p>
      <ul class="branchdlg__list" data-dlist></ul>`;
    document.body.append(picker);
    picker.addEventListener('click', (e) => {
      if (e.target === picker || e.target.closest('[data-close]')) picker.close();
      const opt = e.target.closest('[data-dpick]');
      if (opt) { chooseBranch(opt.dataset.dpick); picker.close(); }
    });
    $('[data-dsearch]', picker).addEventListener('submit', (e) => {
      e.preventDefault();
      const where = locate($('#dlg-q', picker).value);
      $('[data-dmsg]', picker).textContent = where ? `Nearest to ${where.label} first.` : "We couldn't place that. Try a postcode like LS8 or a town like Halifax.";
      drawPicker(where?.at);
    });
  }
  drawPicker();
  picker.showModal();
}
function drawPicker(at = null) {
  const list = at ? [...locations].sort((a, b) => miles(at, a.geo) - miles(at, b.geo)) : locations;
  $('[data-dlist]', picker).innerHTML = list.map((l) => {
    const s = Data.getOpenStatus(l); const mine = l.id === branchId();
    return `<li><button type="button" class="dopt${mine ? ' is-mine' : ''}" data-dpick="${esc(l.id)}" aria-pressed="${mine}">
      <span class="dopt__name">${esc(l.name)} <small>${esc(l.city)}</small></span>
      <span class="status ${s.open ? 'is-open' : 'is-closed'}">${esc(s.label)}</span>
      <span class="dopt__meta">${at ? `${fmtMiles(miles(at, l.geo))} · ` : ''}${tagsFor(l).slice(0, 2).map(esc).join(' · ')}</span></button></li>`;
  }).join('');
}

/* ---------- deals ---------- */
function clockNow() { const { date } = Data.offerClock(); const base = date.getTime(); const t0 = Date.now(); return () => new Date(base + (Date.now() - t0)); }
const now = clockNow();
const todayIdx = () => Data.londonNow(now()).day;
function todaysDeal() {
  const d = now();
  return content.offers.find((o) => o.schedule?.dates && Data.offerStatus(o, d).active)
    || content.offers.find((o) => o.day === todayIdx());
}
/** Seconds until the deal starts (if it hasn't) or ends. */
function dealTimer(o) {
  const d = now(); const t = Data.londonNow(d); const secs = t.minutes * 60 + d.getUTCSeconds();
  const toMin = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
  const from = o.schedule?.from ? toMin(o.schedule.from) * 60 : 0;
  const to = (o.schedule?.to ? toMin(o.schedule.to) : 1440) * 60;
  if (secs < from) return { starts: true, left: from - secs };
  return { starts: false, left: Math.max(0, to - secs) };
}
const hms = (s) => `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
function tick(el, labelEl, o) {
  const step = () => {
    const t = dealTimer(o);
    el.textContent = hms(t.left);
    if (labelEl) labelEl.textContent = t.starts ? 'Starts in' : 'Ends in';
  };
  step(); setInterval(step, 1000);
}
const offerProduct = (o) => (o.productId ? currentMenu().byId[o.productId] : null);
const appliesHere = (o) => !o.locationIds || o.locationIds.includes(branchId());

/* ---------- shared bits ---------- */
function reviewCards(reviews) {
  return reviews.map((r) => `<figure class="review">
    <div class="stars" role="img" aria-label="${r.rating} out of 5 stars">${star.repeat(r.rating)}</div>
    <blockquote>“${esc(r.text)}”</blockquote>
    <figcaption><strong>${esc(r.name)}</strong> · ${esc(r.location)} <span class="muted">via ${esc(r.source)} (sample)</span></figcaption></figure>`).join('');
}
function startOrderForm(form) {
  const paint = () => {
    const mode = form.querySelector('input[name="mode"]:checked')?.value;
    $('[data-pc]', form).hidden = mode !== 'delivery';
    $('[data-go]', form).textContent = mode === 'delivery' ? 'Check postcode' : branch() ? `Collect from ${branch().name}` : 'Choose a branch';
  };
  form.addEventListener('change', paint);
  onBranch(paint);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const mode = form.querySelector('input[name="mode"]:checked').value;
    const msg = $('[data-msg]', form);
    if (mode === 'collection') {
      Basket.setContext({ mode });
      if (branch()) location.href = 'order.html';
      else openBranchPicker();
      return;
    }
    const res = await Data.checkDeliveryPostcode(form.postcode.value);
    if (!res.ok) {
      msg.hidden = false;
      msg.textContent = res.reason === 'invalid' ? 'Enter a full UK postcode, for example LS6 3PX.' : `None of our branches deliver to ${res.postcode} yet. Try collection from your nearest branch.`;
      form.postcode.focus();
      return;
    }
    Basket.setContext(Basket.deliveryContext(res));
    location.href = 'order.html';
  });
  paint();
}

/* ---------- family meals ---------- */
const BUCKETS = { any: ['bucket-8', 'bucket-12', 'bucket-16', 'family-feast'], nobones: ['bucket-strips'], wings: ['bucket-wings'] };
function recommend(need, style) {
  const ps = BUCKETS[style].map((id) => currentMenu().byId[id]).filter((p) => p && p.available);
  let best = null;
  const consider = (combo) => {
    const cap = combo.reduce((a, p) => a + p.serves[1], 0);
    if (cap < need) return;
    const cost = combo.reduce((a, p) => a + priceOf(p), 0);
    if (!best || cost < best.cost - 0.001 || (Math.abs(cost - best.cost) < 0.001 && cap < best.cap)) best = { combo, cost, cap };
  };
  // Up to four buckets, any mix (repeats allowed): cheapest that feeds everyone wins.
  const walk = (combo, from) => { if (combo.length) consider(combo); if (combo.length < 4) ps.slice(from).forEach((p, k) => walk([...combo, p], from + k)); };
  walk([], 0);
  return best;
}
function worthHere(p, base) { return Math.round(p.worth * (p.price / base.byId[p.id].price) * 100) / 100; }
function bucketCard(p, base, { big = false } = {}) {
  const w = worthHere(p, base); const pay = priceOf(p); const save = w - pay;
  return `<article class="bucket${big ? ' bucket--big' : ''}${p.available ? '' : ' is-off'}">
    <div class="bucket__art">${renderMedia(p)}</div>
    <div class="bucket__body">
      <p class="bucket__feeds">Feeds ${esc(p.feeds)}</p>
      <h3 class="bucket__name">${esc(p.name)}</h3>
      <p class="bucket__desc">${esc(p.description)}</p>
      <p class="bucket__price"><strong>${money(pay)}</strong>${p.promoPrice != null ? ` <span class="badge badge--accent">${esc(p.promoLabel)}</span>` : ''}</p>
      <p class="bucket__save"><span class="savebar" style="--save:${Math.round((save / w) * 100)}%"></span>Worth ${money(w)} bought separately. You save <strong>${money(save)}</strong>.</p>
      ${p.available ? `<button class="btn btn--primary btn--sm" type="button" data-order-product="${esc(p.id)}">Add to order<span class="sr-only"> ${esc(p.name)}</span></button>` : `<p class="small muted">${esc(p.unavailableLabel || 'Unavailable')}</p>`}
    </div></article>`;
}

/* ---------- pages ---------- */
const PAGES = {
  async home() {
    // Deal clock hero
    const o = todaysDeal();
    if (o) {
      const p = offerProduct(o);
      const t = dealTimer(o);
      $('[data-deal-day]').textContent = o.schedule?.dates ? 'Christmas Eve' : DAYS[todayIdx()];
      $('[data-deal-title]').textContent = o.title;
      $('[data-deal-body]').textContent = o.body;
      if (p) {
        $('[data-deal-art]').innerHTML = renderMedia(p, null, { eager: true, sizes: '(min-width: 820px) 40vw, 80vw' });
        $('[data-deal-sticker]').innerHTML = priceSticker(money(o.promo.price).replace('.00', ''), { was: money(p.price), note: t.starts ? `FROM ${o.schedule.from.replace(':00', '')}` : 'TODAY ONLY' });
        const cta = $('[data-deal-cta]');
        cta.hidden = false; cta.dataset.orderProduct = p.id; cta.textContent = o.cta;
        $('[data-deal-link]').hidden = true;
      }
      $('[data-clock]').hidden = false;
      tick($('[data-clock-digits]'), $('[data-clock-label]'), o);
    }
    startOrderForm($('[data-start-order]'));
    const featured = currentMenu().products.filter((p) => p.featured && p.categoryId !== 'buckets').slice(0, 8);
    mountProductGrid($('[data-featured]'), featured);
    const base = await Data.getMenu();
    const famTeaser = () => {
      $('[data-family-teaser]').innerHTML = ['bucket-8', 'bucket-12', 'family-feast'].map((id) => bucketCard(currentMenu().byId[id], base)).join('');
      $('[data-pop-where]').textContent = branch() ? `Most ordered at ${branch().name}` : 'Most ordered';
    };
    famTeaser(); onBranch(famTeaser);
    const today = todayIdx();
    $('[data-weekstrip]').innerHTML = WEEK.map((d) => {
      const w = content.offers.find((x) => x.day === d);
      return `<li class="wday${d === today ? ' is-today' : ''}"><a href="offers.html#day-${d}"><span class="wday__d">${DAYS[d].slice(0, 3)}</span><span class="wday__t">${esc(w.promo.label)}</span><span class="wday__p">${money(w.promo.price)}</span>${d === today ? '<span class="wday__now">Today</span>' : ''}</a></li>`;
    }).join('');
    $('[data-mini-map]').innerHTML = regionMap(locations, { active: branchId() });
    onBranch(() => { $('[data-mini-map]').innerHTML = regionMap(locations, { active: branchId() }); });
    $('[data-reviews]').innerHTML = reviewCards(content.reviews.slice(0, 3));
  },

  async order() {
    await initOrderPage(document);
    const note = () => {
      const l = branch(); const el = $('[data-localnote]');
      const off = currentMenu().products.filter((p) => !p.available).length;
      el.hidden = !l;
      if (l) el.innerHTML = `Menu and prices for <strong>${esc(l.name)}</strong>${menu.priceBand === 'city' ? ' (city-centre prices)' : ''}.${off ? ` ${off} items aren't sold here.` : ''} <button type="button" class="link-btn" data-branch-open>Change branch</button>`;
      $('[data-branch-open]', el)?.addEventListener('click', () => openBranchPicker());
    };
    note(); onBranch(note);
  },

  async menu() {
    const sel = $('[data-menu-branch]');
    sel.insertAdjacentHTML('beforeend', locations.map((l) => `<option value="${esc(l.id)}">${esc(l.name)}, ${esc(l.city)}</option>`).join(''));
    sel.addEventListener('change', () => { if (sel.value) chooseBranch(sel.value, { quiet: true }); else Basket.setContext({ locationId: null }); });
    const nav = $('[data-menu-nav]'); const board = $('[data-menu-board]');
    const where = (p) => (p.onlyAt ? p.onlyAt.map((id) => branch(id)?.name).filter(Boolean).join(', ') : '');
    const draw = () => {
      const m = currentMenu(); const l = branch();
      sel.value = l?.id || '';
      $('[data-menu-note]').innerHTML = l
        ? `${esc(Data.getOpenStatus(l).label)} · ${m.priceBand === 'city' ? '<strong>City-centre prices</strong>: most items are 30p more.' : 'Standard prices.'}`
        : 'Items marked with a branch name are only sold there.';
      nav.innerHTML = m.categories.map((c) => `<li><a href="#cat-${esc(c.id)}">${esc(c.short || c.name)}</a></li>`).join('');
      board.innerHTML = m.categories.map((c) => {
        const items = m.products.filter((p) => p.categoryId === c.id);
        return `<section class="mboard" id="cat-${esc(c.id)}" aria-labelledby="h-${esc(c.id)}">
          <header class="mboard__head"><h2 id="h-${esc(c.id)}">${esc(c.name)}</h2><p>${esc(c.blurb || '')}</p></header>
          <ul class="mboard__list" role="list">${items.map((p) => `<li class="mitem${p.available ? '' : ' is-off'}">
            <div class="mitem__art" aria-hidden="true">${renderMedia(p)}</div>
            <div class="mitem__text">
              <h3>${esc(p.name)}</h3>
              <p>${esc(p.description)}</p>
              <p class="mitem__meta">${(p.labels || []).map((x) => `<span class="badge badge--brand">${esc(x)}</span>`).join(' ')}${p.promoLabel ? ` <span class="badge badge--accent">${esc(p.promoLabel)}</span>` : ''}${(p.dietary || []).map((d) => ` <span class="diet diet--${d}">${d === 'vegetarian' ? 'V' : d === 'vegan' ? 'VG' : 'H'}<span class="sr-only"> ${esc(m.dietaryKeys[d])}</span></span>`).join('')}${p.calories ? ` <span class="muted">${p.calories} kcal</span>` : ''}</p>
              ${!p.available ? `<p class="mitem__off">${esc(p.unavailableLabel)}${where(p) ? `. Sold at ${esc(where(p))}.` : '.'}</p>` : ''}
            </div>
            <div class="mitem__price">${p.promoPrice != null ? `<s><span class="sr-only">Was </span>${money(p.price)}</s><strong><span class="sr-only">now </span>${money(p.promoPrice)}</strong>` : `<strong>${money(p.price)}</strong>`}
              ${p.available ? `<button type="button" class="btn btn--sm" data-order-product="${esc(p.id)}">Add<span class="sr-only"> ${esc(p.name)}</span></button>` : ''}</div>
          </li>`).join('')}</ul></section>`;
      }).join('');
    };
    draw(); onBranch(draw);
  },

  async family() {
    const base = await Data.getMenu();
    const form = $('[data-famcalc]');
    const n = { adults: 3, kids: 2 };
    const max = { adults: 20, kids: 15 };
    const draw = () => {
      $$('[data-count]', form).forEach((o) => { o.textContent = n[o.dataset.count]; });
      const appetite = Number(form.elements.appetite.value); const style = form.elements.bones.value;
      const need = Math.max(1, (n.adults + n.kids * 0.5) * appetite);
      const best = recommend(need, style);
      const res = $('[data-famresult]');
      if (!n.adults && !n.kids) { res.innerHTML = '<p class="famresult__empty">Add at least one person.</p>'; return; }
      if (!best) { res.innerHTML = `<div class="famresult"><p class="famresult__kicker">That's a party</p><h2 class="h3">${n.adults + n.kids} people is a party order.</h2><p>Call your branch at least 24 hours ahead and we'll have it ready at your time.</p><p><a class="btn btn--primary" href="contact.html?topic=party">Ask about a party order</a></p></div>`; return; }
      const w = best.combo.reduce((a, p) => a + worthHere(p, base), 0);
      const groups = [...new Set(best.combo)].map((p) => ({ p, n: best.combo.filter((x) => x === p).length }));
      const named = (g) => `${g.n > 1 ? `${g.n} × ` : ''}${esc(g.p.name)}`;
      res.innerHTML = `<div class="famresult"><p class="famresult__kicker">We'd get</p>
        <h2 class="h3">${groups.map(named).join(' + ')}</h2>
        <p class="famresult__line">For ${n.adults} adult${n.adults === 1 ? '' : 's'}${n.kids ? ` and ${n.kids} kid${n.kids === 1 ? '' : 's'}` : ''}: <strong>${money(best.cost)}</strong>, about ${money(best.cost / (n.adults + n.kids))} a head. You save ${money(w - best.cost)}.</p>
        <div class="famresult__items">${groups.map((g) => `<div class="famresult__item"><div class="famresult__art">${renderMedia(g.p)}</div><button class="btn btn--primary btn--sm" type="button" data-order-product="${esc(g.p.id)}">Add ${esc(g.p.name)}</button>${g.n > 1 ? `<p class="small">Set the quantity to ${g.n} in the next step.</p>` : ''}</div>`).join('')}</div>
        ${n.kids ? `<p class="small">Little ones fussy? A <button type="button" class="link-btn" data-order-product="box-kids">kids' box</button> is ${money(priceOf(currentMenu().byId['box-kids']))}.</p>` : ''}</div>`;
    };
    form.addEventListener('click', (e) => {
      const b = e.target.closest('[data-step]'); if (!b) return;
      const k = b.dataset.step; n[k] = Math.min(max[k], Math.max(0, n[k] + Number(b.dataset.by)));
      draw();
    });
    form.addEventListener('change', draw);
    const list = () => {
      $('[data-fam-branch]').textContent = branch() ? branch().name : 'standard prices';
      $('[data-buckets]').innerHTML = currentMenu().products.filter((p) => p.categoryId === 'buckets').map((p) => bucketCard(p, base, { big: true })).join('');
    };
    draw(); list(); onBranch(() => { draw(); list(); });
  },

  async offers() {
    const draw = () => {
      const today = todayIdx(); const l = branch();
      $('[data-dealweek]').innerHTML = WEEK.map((d) => {
        const o = content.offers.find((x) => x.day === d);
        const p = offerProduct(o); const isToday = d === today;
        return `<li class="dday${isToday ? ' is-today' : ''}" id="day-${d}">
          <p class="dday__d">${DAYS[d]}${isToday ? ' <span class="dday__now">Today</span>' : ''}</p>
          <div class="dday__art">${p ? renderMedia(p) : ''}</div>
          <h2 class="dday__t">${esc(o.title)}</h2><p class="dday__b">${esc(o.body)}</p>
          ${isToday ? `<p class="clock clock--sm"><span class="clock__label" data-dclock-label>Ends in</span> <span class="clock__digits" data-dclock>--:--:--</span></p>
            <button class="btn btn--primary" type="button" data-order-product="${esc(o.productId)}">${esc(o.cta)}</button>` : `<p class="dday__next">Back ${esc(o.when.replace(/s$/, ''))}${o.schedule.from ? ` from ${o.schedule.from}` : ''}</p>`}
        </li>`;
      }).join('');
      const t = content.offers.find((x) => x.day === today);
      tick($('[data-dclock]'), $('[data-dclock-label]'), t);
      $('[data-branchdeal-note]').textContent = l ? `Your branch is ${l.name}. Deals that don't run there say which branches they're at.` : 'These run at the branches named on each card.';
      const card = (o) => {
        const on = !o.schedule || Data.offerStatus(o, now()).active; const here = appliesHere(o);
        return `<article class="deal deal--${o.style}" id="offer-${esc(o.id)}">
          ${o.schedule && on ? '<span class="deal__live">On now</span>' : ''}
          <p class="deal__kicker">${esc(o.kicker)}</p><h3 class="deal__title">${esc(o.title)}</h3><p>${esc(o.body)}</p>
          ${o.locationIds && !here ? `<p class="deal__where">Not at ${esc(l?.name || 'your branch')}.</p><button class="btn btn--light" type="button" data-pick="${esc(o.locationIds[0])}">Switch to ${esc(branch(o.locationIds[0]).name)}</button>`
            : o.productId ? `<button type="button" class="btn btn--primary" data-order-product="${esc(o.productId)}">${esc(o.cta)}</button>` : `<a class="btn btn--primary" href="${esc(o.href)}">${esc(o.cta)}</a>`}
        </article>`;
      };
      $('[data-branch-deals]').innerHTML = content.offers.filter((o) => o.locationIds).map(card).join('');
      $('[data-everyday]').innerHTML = content.offers.filter((o) => o.day == null && !o.locationIds).map(card).join('');
    };
    draw(); onBranch(draw);
    const target = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (target) target.scrollIntoView({ block: 'start' });
  },

  async loyalty() {
    const L = content.loyalty; const m = L.demoMember;
    $('[data-points]').textContent = m.points.toLocaleString('en-GB');
    $('[data-member-line]').textContent = `${m.firstName} · member since ${m.memberSince} · ${m.visits} visits`;
    const top = L.rewards[L.rewards.length - 1].points;
    $('[data-ladder]').innerHTML = L.rewards.map((r) => {
      const ok = m.points >= r.points;
      return `<li class="rung${ok ? ' is-ok' : ''}"><span class="rung__pts">${r.points.toLocaleString('en-GB')}</span><span class="rung__t">${esc(r.title)}</span><span class="rung__s">${ok ? 'Ready to use' : `${(r.points - m.points).toLocaleString('en-GB')} to go`}</span><span class="rung__bar" style="--fill:${Math.min(100, (m.points / r.points) * 100)}%"></span></li>`;
    }).join('');
    $('[data-ladder]').style.setProperty('--top', top);
    $('[data-perks]').innerHTML = L.perks.map((p) => `<li><strong>${esc(p.title)}</strong><p>${esc(p.body)}</p></li>`).join('');
    const spend = $('[data-spend]'); const out = $('[data-spend-out]');
    const calc = () => {
      const perMonth = Math.round(Number(spend.value) * L.pointsPerPound * 4.33);
      const r = [...L.rewards].reverse().find((x) => x.points <= perMonth) || L.rewards[0];
      const weeks = Math.max(1, Math.round(r.points / (Number(spend.value) * L.pointsPerPound)));
      out.innerHTML = `£${spend.value} a week earns about <strong>${perMonth.toLocaleString('en-GB')} points a month</strong>: a free ${esc(r.title.toLowerCase())} every ${weeks} week${weeks === 1 ? '' : 's'}.`;
    };
    spend.addEventListener('input', calc); calc();
  },

  async locations() {
    const form = $('[data-finder]'); const msg = $('[data-finder-msg]');
    const filters = new Set(); let at = null;
    const draw = () => {
      let list = locations.filter((l) => [...filters].every((f) => (f === 'open' ? Data.getOpenStatus(l).open : f === 'seats' ? l.seats > 0 : l[f])));
      if (at) list = list.sort((a, b) => miles(at, a.geo) - miles(at, b.geo));
      $('[data-branches]').innerHTML = list.length ? list.map((l) => branchCard(l, { dist: at ? miles(at, l.geo) : null })).join('')
        : '<li class="finder__none">No branches match those filters. <button type="button" class="link-btn" data-clear>Clear filters</button></li>';
      $('[data-map]').innerHTML = regionMap(list, { active: list[0] && at ? list[0].id : branchId(), you: at });
    };
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = form.q.value; const where = locate(q);
      at = where?.at || null;
      msg.textContent = !q.trim() ? 'Showing every branch.' : where ? `Nearest to ${where.label} first${where.approx ? ' (approximate)' : ''}.` : `We couldn't find "${q}". Try a postcode district like LS8 or a town like Halifax.`;
      draw();
    });
    $('[data-geo]').addEventListener('click', () => {
      if (!navigator.geolocation) { msg.textContent = "Your browser can't share your location. Type a postcode instead."; return; }
      msg.textContent = 'Finding you…';
      navigator.geolocation.getCurrentPosition((pos) => { at = [pos.coords.latitude, pos.coords.longitude]; msg.textContent = 'Nearest to you first.'; draw(); },
        () => { msg.textContent = "We couldn't get your location. Type a postcode or town instead."; }, { timeout: 8000 });
    });
    $('[data-filters]').addEventListener('click', (e) => {
      const b = e.target.closest('[data-filter]'); if (!b) return;
      const f = b.dataset.filter; filters.has(f) ? filters.delete(f) : filters.add(f);
      b.setAttribute('aria-pressed', String(filters.has(f)));
      draw();
    });
    $('[data-branches]').addEventListener('click', (e) => {
      if (!e.target.closest('[data-clear]')) return;
      filters.clear(); $$('[data-filter]').forEach((b) => b.setAttribute('aria-pressed', 'false')); draw();
    });
    const q = new URLSearchParams(location.search).get('q');
    if (q) { form.q.value = q; form.requestSubmit(); } else draw();
    onBranch(draw);
  },

  async branch() {
    const id = new URLSearchParams(location.search).get('b');
    const l = branch(id) || locations.find((x) => x.flagship);
    if (!branch(id)) toast('Showing our first branch. Choose another from the list.');
    document.title = document.title.replace(/^Branch/, `${l.name}, ${l.city}`);
    const s = Data.getOpenStatus(l);
    const local = await Data.getMenu({ locationId: l.id });
    $('[data-b-city]').textContent = l.city;
    $('[data-b-name]').textContent = `${l.name}, ${l.city}`;
    $('[data-b-status]').className = `status ${s.open ? 'is-open' : 'is-closed'}`;
    $('[data-b-status]').textContent = s.label;
    $('[data-b-tags]').innerHTML = [...tagsFor(l), 'HMC halal', `Opened ${l.opened}`].map((t) => `<li>${esc(t)}</li>`).join('');
    $('[data-b-order]').addEventListener('click', () => chooseBranch(l.id, { go: true }));
    const call = $('[data-b-call]'); call.href = `tel:${l.telephoneHref}`; call.textContent = `Call ${l.telephone}`;
    $('[data-b-map]').innerHTML = regionMap(locations, { active: l.id, label: `Map showing ${l.name}` });
    $('[data-b-address]').innerHTML = l.address.map(esc).join('<br>');
    $('[data-b-delivery]').textContent = `Delivers to ${l.deliveryPostcodes.join(', ')}. Collection ready in about ${l.prepMinutes.collection} minutes.`;
    $('[data-b-hours]').innerHTML = `<caption class="sr-only">Opening hours, ${esc(l.name)}</caption><tbody>${l.hours.map((h) => `<tr><th scope="row">${esc(h.days)}</th><td>${esc(h.open)}–${h.close === '00:00' ? 'midnight' : esc(h.close)}${h.close < h.open && h.close !== '00:00' ? ' <small>(next day)</small>' : ''}</td></tr>`).join('')}</tbody>`;
    $('[data-b-closed]').textContent = 'Closed on Christmas Day.';
    $('[data-b-note]').textContent = `${l.note} Branch manager: ${l.manager}.`;
    const only = local.products.filter((p) => p.onlyAt?.includes(l.id));
    $('[data-b-only]').innerHTML = only.map((p) => `<div class="mini"><div class="mini__art">${renderMedia(p)}</div><p><strong>${esc(p.name)}</strong><br>${money(priceOf(p))}</p></div>`).join('');
    $('[data-b-only-empty]').hidden = only.length > 0;
    const off = local.products.filter((p) => !p.available);
    $('[data-b-notsold]').innerHTML = off.length ? off.map((p) => `<li>${esc(p.name)}</li>`).join('') : '<li>Everything on the standard menu is sold here.</li>';
    $('[data-b-band]').textContent = l.localMenu.band === 'city' ? 'City-centre prices: most items cost 30p more than at our other branches.' : 'Standard prices.';
    const deals = content.offers.filter((o) => o.locationIds?.includes(l.id));
    $('[data-b-deals-wrap]').hidden = !deals.length;
    $('[data-b-deals]').innerHTML = deals.map((o) => `<article class="deal deal--${o.style}"><p class="deal__kicker">${esc(o.kicker)}</p><h3 class="deal__title">${esc(o.title)}</h3><p>${esc(o.body)}</p><button class="btn btn--primary" type="button" data-pick="${esc(l.id)}" data-go="1">Order from ${esc(l.name)}</button></article>`).join('');
    $('[data-b-nearby]').innerHTML = locations.filter((x) => x.id !== l.id).sort((a, b) => miles(l.geo, a.geo) - miles(l.geo, b.geo)).slice(0, 3).map((x) => branchCard(x, { dist: miles(l.geo, x.geo), compact: true })).join('');
  },

  async checkout({ config }) { await initCheckout(document, { config, menu: currentMenu() }); },
  async confirmation({ config }) { initTracking(document, { config }); },

  async allergens() {
    const all = await Data.getMenu();
    const keys = Object.entries(all.allergenKeys);
    $('[data-allergen-table]').innerHTML = `<table class="dtable allergen-table"><caption class="sr-only">Allergens in each menu item (sample data)</caption>
      <thead><tr><th scope="col">Item</th>${keys.map(([, v]) => `<th scope="col"><span>${esc(v)}</span></th>`).join('')}</tr></thead>
      <tbody>${all.categories.map((c) => `<tr class="allergen-table__cat"><th scope="rowgroup" colspan="${keys.length + 1}">${esc(c.name)}</th></tr>${all.products.filter((p) => p.categoryId === c.id).map((p) => `<tr><th scope="row">${esc(p.name)}</th>${keys.map(([k, v]) => (p.allergens || []).includes(k) ? `<td class="has"><span aria-hidden="true">●</span><span class="sr-only">Contains ${esc(v)}</span></td>` : '<td><span class="sr-only">No</span></td>').join('')}</tr>`).join('')}`).join('')}</tbody></table>`;
  },

  async contact() {
    const form = $('[data-contact]');
    const sel = $('[data-contact-branch]');
    sel.insertAdjacentHTML('beforeend', locations.map((l) => `<option value="${esc(l.id)}">${esc(l.name)}, ${esc(l.city)}</option>`).join(''));
    if (branchId()) sel.value = branchId();
    const topic = $('[data-topic]');
    const t = new URLSearchParams(location.search).get('topic');
    if (t && [...topic.options].some((x) => x.value === t)) topic.value = t;
    const paint = () => { $('[data-order-ref]').hidden = topic.value !== 'order'; };
    topic.addEventListener('change', paint); paint();
    $('[data-faqs]').innerHTML = content.faqs.map((f) => `<details><summary>${esc(f.q)}</summary><div><p>${esc(f.a)}</p></div></details>`).join('');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      let first = null;
      $$('[required]', form).forEach((input) => {
        const f = input.closest('.field');
        const ok = input.type === 'email' ? /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(input.value.trim()) : input.value.trim().length > 1;
        f.classList.toggle('is-invalid', !ok); $('.field__error', f).hidden = ok; input.setAttribute('aria-invalid', String(!ok));
        if (!ok && !first) first = input;
      });
      if (first) { first.focus(); return; }
      const l = branch(sel.value);
      $('[data-contact-done-text]').textContent = l
        ? `Thanks. Your message has gone to ${l.manager}, who manages ${l.name}. Expect a reply within one working day. (Demo: nothing was sent.)`
        : 'Thanks. Someone from head office will reply within one working day. (Demo: nothing was sent.)';
      form.hidden = true;
      $('[data-contact-done]').hidden = false;
      $('[data-contact-done]').focus();
    });
  }
};

boot().catch((err) => {
  console.error(err);
  const main = document.getElementById('main');
  main?.insertAdjacentHTML('afterbegin', '<p class="wrap" role="alert" style="padding:24px 0">Something went wrong loading this page. Please refresh.</p>');
});
