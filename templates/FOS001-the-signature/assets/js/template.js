// The Signature (FOS001) page wiring. Shared FoodOS modules do the work; this file decides
// what each page mounts and supplies the template's own markup for menus, rooms and lists.
import { $, $$, esc, moneyShort as money, setLocale } from '../../../../shared/js/format.js';
import * as Data from '../../../../shared/js/demo-data-service.js';
import { initNavigation, initTabs } from '../../../../shared/js/navigation.js';
import { initForm } from '../../../../shared/js/forms.js';
import { img, initGallery } from '../../../../shared/js/media.js';
import { initBookingBar, initManageBooking, initReservations } from '../../../../shared/js/reservations.js';
import { initGiftCards } from '../../../../shared/js/gift-cards.js';
import { initOfferBar } from '../../../../shared/js/offer-bar.js';

const page = document.body.dataset.page;
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

async function boot() {
  const [config, content] = await Promise.all([Data.getConfig(), Data.getContent()]);
  setLocale(config.business.locale, config.business.currency);
  initNavigation();
  initOfferBar().catch(() => {});
  headerOnScroll();
  initForm($('[data-newsletter]'), { onSubmit: () => Data.submitEnquiry('newsletter') });
  const [loc] = await Data.getLocations();
  $$('[data-hours]').forEach((el) => { el.innerHTML = loc.hours.map((h) => `<div><dt>${esc(h.days)}</dt><dd>${esc(h.label)}</dd></div>`).join(''); });
  $$('[data-map]').forEach((el) => { el.innerHTML = mapArt(loc); });
  await PAGES[page]?.({ config, content, loc });
}

// The header sits transparent over full-bleed photos and turns solid once you scroll.
function headerOnScroll() {
  const hdr = $('[data-header]');
  const set = () => hdr.classList.toggle('is-scrolled', scrollY > 24);
  addEventListener('scroll', set, { passive: true }); set();
}

/* ---------- template markup ---------- */
const codes = (list, key) => (list?.length
  ? `<p class="codes"><span class="sr-only">Contains: ${list.map((c) => esc(key[c])).join(', ')}</span><span aria-hidden="true">${list.join(' · ')}</span></p>` : '');

function courseList(menu, key, { full = true } = {}) {
  return `<ol class="courses${full ? ' courses--full' : ''}" role="list">${menu.courses.map((c, i) => `<li>
    <span class="courses__no" aria-hidden="true">${ROMAN[i]}</span>
    <div><h3 class="courses__name">${esc(c.name)}</h3><p class="courses__dish">${esc(c.dish)}</p>${full ? codes(c.allergens, key) : ''}</div></li>`).join('')}</ol>`;
}

function priceLine(m) {
  if (m.price == null) return '';
  const pairs = m.pairing ? ` · ${esc(m.pairing.label)} ${money(m.pairing.price)}${m.pairing.alt ? ` · ${esc(m.pairing.alt.label)} ${money(m.pairing.alt.price)}` : ''}` : '';
  return `${money(m.price)} ${esc(m.priceNote)}${pairs}`;
}

function menuSheet(m, data, i) {
  const body = m.courses ? courseList(m, data.allergenKey)
    : m.sections.map((s) => `<div class="sheet__section"><h3>${esc(s.name)}</h3><ul class="dishes" role="list">${s.items.map((d) => `<li>
        <div><h4>${esc(d.name)}${d.v ? ' <abbr class="v" title="Vegetarian">V</abbr>' : ''}</h4><p>${esc(d.dish)}</p>${codes(d.allergens, data.allergenKey)}</div>
        ${d.price ? `<span class="dishes__price">${money(d.price)}</span>` : d.supplement ? `<span class="dishes__price">+${money(d.supplement)}</span>` : ''}</li>`).join('')}</ul></div>`).join('');
  return `<section role="tabpanel" id="panel-${m.id}" aria-labelledby="tab-${m.id}" class="sheet"${i ? ' hidden' : ''}>
    <header class="sheet__head"><p class="eyebrow">${esc(data.season)} · Sample menu</p><h2>${esc(m.name)}</h2><p class="sheet__intro">${esc(m.intro)}</p></header>
    ${body}
    <footer class="sheet__foot">${m.price != null ? `<p class="sheet__price">${priceLine(m)}</p>` : ''}<p>${esc(m.served)}</p><p class="muted">${esc(m.footnote)}</p></footer>
  </section>`;
}

function reviewList(reviews) {
  return reviews.map((r) => `<figure class="quote"><blockquote>“${esc(r.text)}”</blockquote><figcaption>${esc(r.name)} · ${esc(r.source)}</figcaption></figure>`).join('');
}

const valuesHtml = (values) => values.map((v, i) => `<article class="value"><span class="value__no" aria-hidden="true">${ROMAN[i]}</span><h3>${esc(v.title)}</h3><p>${esc(v.body)}</p></article>`).join('');

// A drawn street plan (no third-party map): two main roads, the mews and a gilt pin.
function mapArt(loc) {
  return `<svg viewBox="0 0 600 420" preserveAspectRatio="xMidYMid slice">
    <rect width="600" height="420" fill="#14120E"/>
    <g fill="none" stroke="#2A261E" stroke-linecap="round">
      <path d="M-20 120 L620 90" stroke-width="22"/><path d="M-20 330 L620 300" stroke-width="22"/>
      <path d="M140 -20 L170 440" stroke-width="16"/><path d="M460 -20 L440 440" stroke-width="16"/>
      <path d="M170 215 L440 205" stroke-width="10"/><path d="M300 110 L305 320" stroke-width="7"/>
    </g>
    <g fill="none" stroke="#C6A15B" stroke-opacity=".35"><path d="M170 215 L440 205" stroke-width="1.2" stroke-dasharray="3 6"/></g>
    <g font-family="Jost, sans-serif" font-size="12" letter-spacing="2" fill="#7D7465">
      <text x="200" y="196">${esc(loc.address[0].replace(/^\d+\s*/, '').toUpperCase())}</text>
      <text x="30" y="148" transform="rotate(-2.6 30 148)">STATION →</text>
    </g>
    <g transform="translate(372 207)"><circle r="34" fill="#C6A15B" fill-opacity=".12"/><circle r="9" fill="#C6A15B"/><circle r="3" fill="#14120E"/></g>
  </svg>`;
}

/* ---------- pages ---------- */
const PAGES = {
  async home({ config, content }) {
    initBookingBar($('[data-booking-bar]'), config.reservations);
    const data = await Data.getMenus();
    const tasting = data.menus.find((m) => m.id === 'tasting');
    $('[data-courses]').outerHTML = courseList(tasting, data.allergenKey, { full: false });
    $('[data-menu-price]').textContent = `${money(tasting.price)} ${tasting.priceNote} · ${tasting.pairing.label} ${money(tasting.pairing.price)}`;
    $('[data-reviews]').innerHTML = reviewList(content.reviews);
  },

  async menus() {
    const data = await Data.getMenus();
    $('[data-menu-tabs]').innerHTML = data.menus.map((m, i) => `<button type="button" role="tab" id="tab-${m.id}" aria-controls="panel-${m.id}" aria-selected="${i === 0}" tabindex="${i ? -1 : 0}">${esc(m.short)}</button>`).join('');
    $('[data-menu-panels]').innerHTML = data.menus.map((m, i) => menuSheet(m, data, i)).join('');
    $('[data-allergen-key]').innerHTML = Object.entries(data.allergenKey).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('');
    initTabs(document);
    const want = location.hash.slice(1);
    if (data.menus.some((m) => m.id === want)) $(`#tab-${want}`).click();
    $('[data-print]').addEventListener('click', () => print());
  },

  async reservations({ config }) {
    $('[data-occasions]').insertAdjacentHTML('beforeend', config.reservations.occasions.map((o) => `<option>${esc(o)}</option>`).join(''));
    await initReservations($('[data-reservations]'), { config });
  },

  async booking({ config }) { await initManageBooking($('[data-manage]'), { config }); },

  async chef({ content }) {
    $('[data-chef-bio]').innerHTML = content.chef.bio.map((p, i) => `<p${i ? '' : ' class="intro__lead"'}>${esc(p)}</p>`).join('');
    $('[data-timeline]').innerHTML = content.chef.timeline.map((t) => `<li><span class="timeline__year">${esc(t.year)}</span><p>${esc(t.text)}</p></li>`).join('');
    $('[data-values]').innerHTML = valuesHtml(content.values);
  },

  async about({ content }) {
    $('[data-suppliers]').innerHTML = content.suppliers.map((s) => `<li><h3>${esc(s.name)}</h3><p>${esc(s.what)}</p><p class="muted">${esc(s.where)}</p></li>`).join('');
    $('[data-values]').innerHTML = valuesHtml(content.values);
    $('[data-accolades]').innerHTML = content.accolades.map((a) => `<li>${esc(a.text)}</li>`).join('');
  },

  async 'private-dining'({ content }) {
    const media = Object.fromEntries((await Data.getMedia()).map((m) => [m.id, m]));
    $('[data-rooms]').innerHTML = content.rooms.map((r) => `<article class="room">
      <figure class="room__photo">${img(media[r.media], { sizes: '(min-width:900px) 33vw, 100vw' })}</figure>
      <div class="room__body"><h3>${esc(r.name)}</h3><p class="room__cap">Up to ${r.seated} seated${r.standing ? ` · ${r.standing} standing` : ''}</p><p>${esc(r.body)}</p><p class="room__spend">${esc(r.minSpend)} minimum spend</p></div></article>`).join('');
    $('[data-private-menus]').innerHTML = content.privateMenus.map((m) => `<li><span>${esc(m.name)}</span><span>${esc(m.price)}</span></li>`).join('');
    $('[data-room-select]').insertAdjacentHTML('beforeend', content.rooms.map((r) => `<option>${esc(r.name)}</option>`).join(''));
    initForm($('[data-enquiry-form]'), { onSubmit: () => Data.submitEnquiry('private-dining') });
  },

  async gallery() {
    const tall = new Set(['chef-hands', 'wine-candle', 'dessert-chocolate', 'chef-pass']);
    const items = (await Data.getMedia()).map((m) => ({ ...m, shape: tall.has(m.id) ? 'tall' : 'land' }));
    initGallery($('[data-gallery]'), items);
  },

  async 'gift-cards'({ config }) { initGiftCards($('[data-gifts]'), { config }); },

  async contact({ content, loc }) {
    $('[data-stations]').innerHTML = loc.stations.map((s) => `<li><strong>${esc(s.name)}</strong> · ${esc(s.walk)} walk<br><span class="small muted">${esc(s.lines)}</span></li>`).join('');
    $('[data-faqs]').innerHTML = content.faqs.map((f) => `<details><summary>${esc(f.q)}</summary><div><p>${esc(f.a)}</p></div></details>`).join('');
    initForm($('[data-contact-form]'), { onSubmit: () => Data.submitEnquiry('contact') });
  }
};

boot().catch((e) => { console.error(e); });
