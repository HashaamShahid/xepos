// Smash District (FOS026) page wiring. Shared FoodOS modules do the work;
// this file supplies the template's artwork and decides what each page mounts.
import { $, $$, esc, money, setLocale, toast } from '../../../../shared/js/format.js';
import * as Data from '../../../../shared/js/demo-data-service.js';
import * as Basket from '../../../../shared/js/basket.js';
import { initNavigation, initTabs } from '../../../../shared/js/navigation.js';
import { configureOrdering, initOrderPage, mountProductGrid, openProductModal } from '../../../../shared/js/ordering.js';
import { initCheckout } from '../../../../shared/js/checkout.js';
import { initTracking } from '../../../../shared/js/tracking.js';
import { initOfferBar } from '../../../../shared/js/offer-bar.js';
import { burgerSvg, renderMedia } from './art.js';

const page = document.body.dataset.page;
const star = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m12 2 3 6.9 7.5.7-5.7 5 1.7 7.4L12 18.3 5.5 22l1.7-7.4-5.7-5 7.5-.7z"/></svg>';

async function boot() {
  const [config, menu] = await Promise.all([Data.getConfig(), Data.getMenu()]);
  setLocale(config.business.locale, config.business.currency);
  Basket.initBasket(config.templateId);
  Basket.reprice(menu.byId); // offers that started or ended since the basket was filled
  initOfferBar().catch(() => {});
  initNavigation();
  initTabs();
  configureOrdering({ renderMedia, menu, config });

  const run = PAGES[page];
  if (run) await run({ config, menu });

  // Any element with data-order-product opens that product's options anywhere on the site.
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-order-product]');
    if (!b) return;
    e.preventDefault();
    openProductModal(menu.byId[b.dataset.orderProduct]);
  });
}

/* ---------- shared bits ---------- */
function startOrderForm(form) {
  if (!form) return;
  const paint = () => {
    const mode = form.querySelector('input[name="mode"]:checked')?.value;
    $('[data-pc]', form).hidden = mode !== 'delivery';
    $('[data-go]', form).textContent = mode === 'delivery' ? 'Check postcode' : 'Choose a restaurant';
  };
  form.addEventListener('change', paint);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const mode = form.querySelector('input[name="mode"]:checked').value;
    const msg = $('[data-msg]', form);
    if (mode === 'collection') { Basket.setContext({ mode }); location.href = 'order.html#order-setup'; return; }
    const res = await Data.checkDeliveryPostcode(form.postcode.value);
    if (!res.ok) {
      msg.hidden = false;
      msg.textContent = res.reason === 'invalid' ? 'Enter a full UK postcode, for example M4 5JD.' : `We don't deliver to ${res.postcode} yet. Collection is available from all three sites.`;
      form.postcode.focus();
      return;
    }
    Basket.setContext({ mode, postcode: res.postcode, locationId: res.location.id });
    location.href = 'order.html';
  });
  paint();
}

function reviewCards(reviews) {
  return reviews.map((r) => `<figure class="review">
    <div class="stars" role="img" aria-label="${r.rating} out of 5 stars">${star.repeat(r.rating)}</div>
    <blockquote>“${esc(r.text)}”</blockquote>
    <figcaption><strong>${esc(r.name)}</strong> · ${esc(r.location)} <span class="muted">via ${esc(r.source)} (sample)</span></figcaption></figure>`).join('');
}

function locationCards(locations, { detailed = false } = {}) {
  return locations.map((l) => {
    const s = Data.getOpenStatus(l);
    const services = [l.collection && 'Collection', l.delivery && 'Delivery', l.seats && `${l.seats} seats`].filter(Boolean);
    return `<article class="loc${l.flagship ? ' loc--flagship' : ''}">
      <div class="loc__map" aria-hidden="true">${mapArt(l.id)}</div>
      <div class="loc__body">
        <p class="eyebrow">${esc(l.city)}${l.flagship ? ' · The original' : ''}</p>
        <h3 class="loc__name">${esc(l.name)}</h3>
        <p class="status ${s.open ? 'is-open' : 'is-closed'}">${esc(s.label)}</p>
        <address>${l.address.map(esc).join('<br>')}</address>
        <p><a class="link" href="tel:${esc(l.telephoneHref)}">${esc(l.telephone)}</a></p>
        <ul class="loc__tags" role="list">${services.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        ${detailed ? `<p class="loc__note">${esc(l.note)}</p>
        <table class="hours"><caption class="sr-only">Opening hours, ${esc(l.name)}</caption><tbody>${l.hours.map((h) => `<tr><th scope="row">${esc(h.days)}</th><td>${esc(h.open)}–${h.close === '00:00' ? 'midnight' : esc(h.close)}</td></tr>`).join('')}</tbody></table>
        ${!l.delivery ? '<p class="small muted">Collection only. No delivery from this site.</p>' : `<p class="small muted">Delivers to ${l.deliveryPostcodes.join(', ')}</p>`}` : ''}
        <a class="btn btn--primary btn--sm" href="order.html?mode=collection&amp;location=${esc(l.id)}">Order for collection</a>
      </div></article>`;
  }).join('');
}

// Stylised street grid: a recognisable "map" without loading a third-party map.
function mapArt(seed) {
  let h = 0; for (const c of seed) h = (h * 31 + c.charCodeAt(0)) % 997;
  const r = (n) => { h = (h * 73 + 41) % 997; return h % n; };
  const roads = Array.from({ length: 6 }, (_, i) => i % 2
    ? `<path d="M0 ${20 + r(140)} L320 ${20 + r(140)}" />`
    : `<path d="M${20 + r(280)} 0 L${20 + r(280)} 180" />`).join('');
  return `<svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice"><rect width="320" height="180" fill="#1E1E1E"/><g stroke="#2F2F2F" stroke-width="14" fill="none">${roads}</g><g stroke="#3A3A3A" stroke-width="3" fill="none">${roads}</g><g transform="translate(160 84)"><circle r="26" fill="rgba(255,198,26,.18)"/><path d="M0 12 C-14 -2 -14 -18 0 -22 C14 -18 14 -2 0 12Z" fill="#FFC61A" stroke="#121212" stroke-width="3"/><circle cy="-9" r="4.5" fill="#121212"/></g></svg>`;
}

/* ---------- pages ---------- */
const PAGES = {
  async home({ config, menu }) {
    const hero = $('[data-hero-burger]');
    const district = menu.byId['burger-district'];
    hero.innerHTML = burgerSvg(district.art.layers, { title: `${district.name} smash burger`, animate: true });
    // Build the burger when it's actually on screen (it sits below the headline on phones).
    hero.classList.add('is-waiting');
    new IntersectionObserver((entries, io) => {
      if (entries.some((e) => e.isIntersecting)) { hero.classList.remove('is-waiting'); io.disconnect(); }
    }, { threshold: 0.35 }).observe(hero);
    startOrderForm($('[data-start-order]'));
    mountProductGrid($('[data-featured]'), menu.products.filter((p) => p.featured && p.categoryId !== 'meals').slice(0, 6));
    const content = await Data.getContent();
    $('[data-reviews]').innerHTML = reviewCards(content.reviews.slice(0, 3));
    $('[data-locations]').innerHTML = locationCards(await Data.getLocations());
    $('[data-process]').innerHTML = content.process.map((s, i) => `<li class="step"><span class="step__n" aria-hidden="true">${i + 1}</span><h3>${esc(s.title)}</h3><p>${esc(s.body)}</p></li>`).join('');
  },

  async order() { await initOrderPage(document); },

  async menu({ menu }) {
    const tabs = $('[data-menu-tabs]');
    const panels = $('[data-menu-panels]');
    tabs.innerHTML = menu.categories.map((c, i) => `<button role="tab" id="tab-${c.id}" aria-controls="panel-${c.id}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}">${esc(c.short || c.name)}</button>`).join('');
    panels.innerHTML = menu.categories.map((c, i) => {
      const items = menu.products.filter((p) => p.categoryId === c.id);
      return `<section role="tabpanel" id="panel-${c.id}" aria-labelledby="tab-${c.id}" ${i ? 'hidden' : ''} class="board">
        <header class="board__head"><h2>${esc(c.name)}</h2><p>${esc(c.blurb || '')}</p></header>
        <ul class="board__list" role="list">${items.map((p) => `<li class="board__item${p.available ? '' : ' is-unavailable'}">
          <div class="board__art" aria-hidden="true">${renderMedia(p)}</div>
          <div class="board__text"><h3>${esc(p.name)} ${p.promoLabel ? `<span class="badge badge--accent">${esc(p.promoLabel)}</span> ` : ''}${(p.labels || []).map((l) => `<span class="badge badge--brand">${esc(l)}</span>`).join(' ')}</h3>
            <p>${esc(p.description)}</p>
            <p class="board__meta">${(p.dietary || []).map((d) => `<span class="diet diet--${d}">${d === 'vegetarian' ? 'V' : d === 'vegan' ? 'VG' : 'H'}<span class="sr-only"> ${menu.dietaryKeys[d]}</span></span>`).join('')}${p.calories ? ` ${p.calories} kcal` : ''}</p></div>
          <span class="board__dots" aria-hidden="true"></span>
          <div class="board__price">${p.promoPrice != null ? `<s><span class="sr-only">Was </span>${money(p.price)}</s> <strong><span class="sr-only">now </span>${money(p.promoPrice)}</strong>` : `<strong>${money(p.price)}</strong>`}${p.available ? `<button type="button" class="btn btn--sm" data-order-product="${esc(p.id)}">Add<span class="sr-only"> ${esc(p.name)}</span></button>` : '<span class="small muted">Sold out</span>'}</div>
        </li>`).join('')}</ul></section>`;
    }).join('');
    initTabs(document);
  },

  async checkout({ config, menu }) { await initCheckout(document, { config, menu }); },
  async confirmation({ config }) { initTracking(document, { config }); },

  async offers({ menu }) {
    const content = await Data.getContent();
    const { date } = Data.offerClock();
    $('[data-offers]').innerHTML = content.offers.map((o) => `<article class="deal deal--${o.style}" id="offer-${esc(o.id)}">
      ${o.schedule && Data.offerStatus(o, date).active ? '<span class="deal__live">On now</span>' : ''}
      <p class="deal__kicker">${esc(o.kicker)}</p><h2 class="deal__title">${esc(o.title)}</h2><p>${esc(o.body)}</p>
      ${o.productId ? `<button type="button" class="btn ${o.style === 'yellow' ? '' : 'btn--primary'}" data-order-product="${esc(o.productId)}">${esc(o.cta)}</button>` : `<a class="btn ${o.style === 'yellow' ? '' : 'btn--primary'}" href="${esc(o.href)}">${esc(o.cta)}</a>`}
    </article>`).join('');
    mountProductGrid($('[data-meals]'), menu.products.filter((p) => p.categoryId === 'meals'));
    // Links from the offers bar (#offer-id) land on cards drawn after load.
    const target = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (target) target.scrollIntoView({ block: 'start' });
  },

  async loyalty() {
    const { loyalty } = await Data.getContent();
    const m = loyalty.demoMember;
    $('[data-stamps]').innerHTML = Array.from({ length: loyalty.stampsRequired }, (_, i) =>
      `<li class="stampcard__slot${i < m.stamps ? ' is-stamped' : ''}" style="--r:${(i * 37) % 24 - 12}deg"><span class="sr-only">${i < m.stamps ? 'Stamp collected' : 'Empty'}</span></li>`).join('');
    $('[data-stamp-count]').textContent = `${m.stamps} of ${loyalty.stampsRequired} stamps`;
    $('[data-stamp-left]').textContent = `${loyalty.stampsRequired - m.stamps} more burgers until one's on us.`;
    $('[data-rewards]').innerHTML = loyalty.rewards.map((r) => `<li class="reward${r.available ? '' : ' is-locked'}"><strong>${esc(r.title)}</strong><span>${esc(r.cost)}</span><span class="badge ${r.available ? 'badge--brand' : 'badge--muted'}">${r.available ? 'Unlocked' : 'Keep going'}</span></li>`).join('');
  },

  async locations() {
    $('[data-locations]').innerHTML = locationCards(await Data.getLocations(), { detailed: true });
  },

  async allergens({ menu }) {
    const keys = Object.entries(menu.allergenKeys);
    $('[data-allergen-table]').innerHTML = `<table class="dtable allergen-table"><caption class="sr-only">Allergens in each menu item (sample data)</caption>
      <thead><tr><th scope="col">Item</th>${keys.map(([, v]) => `<th scope="col"><span>${esc(v)}</span></th>`).join('')}</tr></thead>
      <tbody>${menu.categories.map((c) => `<tr class="allergen-table__cat"><th scope="rowgroup" colspan="${keys.length + 1}">${esc(c.name)}</th></tr>${menu.products.filter((p) => p.categoryId === c.id).map((p) => `<tr><th scope="row">${esc(p.name)}</th>${keys.map(([k, v]) => (p.allergens || []).includes(k) ? `<td class="has"><span aria-hidden="true">●</span><span class="sr-only">Contains ${esc(v)}</span></td>` : '<td><span class="sr-only">No</span></td>').join('')}</tr>`).join('')}`).join('')}</tbody></table>`;
  },

  async account({ config }) {
    const signedIn = sessionStorage.getItem('foodos:demo-signed-in') === '1';
    const { loyalty } = await Data.getContent();
    $('[data-account-out]').hidden = signedIn;
    $('[data-account-in]').hidden = !signedIn;
    if (!signedIn) return;
    const m = loyalty.demoMember;
    $('[data-member]').textContent = m.firstName;
    $('[data-member-stamps]').textContent = `${m.stamps}/${loyalty.stampsRequired}`;
    const orders = Data.getOrders(config.templateId);
    $('[data-orders]').innerHTML = orders.length
      ? orders.map((o) => `<li class="ohist"><div><strong>Order #${esc(o.ref)}</strong><span class="muted small">${new Date(o.createdAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })} · ${o.mode === 'delivery' ? 'Delivery' : 'Collection'}</span><span class="small">${o.lines.map((l) => `${l.qty}× ${esc(l.name)}`).join(', ')}</span></div><div class="ohist__side"><strong>${money(o.totals.total)}</strong><a class="link small" href="order-confirmation.html?ref=${esc(o.ref)}">Track</a></div></li>`).join('')
      : '<li class="muted">No orders yet. Orders you place in this demo appear here.</li>';
    $('[data-logout]').addEventListener('click', () => { sessionStorage.removeItem('foodos:demo-signed-in'); location.reload(); });
    $('[data-prefs]').addEventListener('submit', (e) => { e.preventDefault(); toast('Preferences saved (demo: nothing was sent)'); });
  },

  async login() {
    const form = $('[data-login]');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const email = form.email; const pass = form.password;
      const errs = [];
      const set = (input, msg) => { const f = input.closest('.field'); f.classList.toggle('is-invalid', !!msg); $('.field__error', f).textContent = msg; $('.field__error', f).hidden = !msg; input.setAttribute('aria-invalid', String(!!msg)); if (msg) errs.push(input); };
      set(email, /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.value.trim()) ? '' : 'Enter your email address');
      set(pass, pass.value.length >= 8 ? '' : 'Passwords are at least 8 characters');
      if (errs.length) { errs[0].focus(); return; }
      pass.value = ''; // never kept, even in the demo
      sessionStorage.setItem('foodos:demo-signed-in', '1');
      location.href = 'account.html';
    });
  },

  async contact() {
    const form = $('[data-contact]');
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
