// The Artisan (FOS069) page wiring. Shared FoodOS modules do the ordering, checkout, tracking,
// forms and gallery; this file supplies the bakery's own pieces (the live "today's bake" board,
// the bread week, product detail pages, bake-day checks and the celebration cake builder).
import { $, $$, esc, money, setLocale, toast, toMinutes, fromMinutes, dayName } from '../../../../shared/js/format.js';
import * as Data from '../../../../shared/js/demo-data-service.js';
import * as Basket from '../../../../shared/js/basket.js';
import { initNavigation } from '../../../../shared/js/navigation.js';
import { configureOrdering, initOrderPage, openProductModal, DIET_CODES } from '../../../../shared/js/ordering.js';
import { initCheckout } from '../../../../shared/js/checkout.js';
import { initTracking } from '../../../../shared/js/tracking.js';
import { initOfferBar } from '../../../../shared/js/offer-bar.js';
import { initForm, RULES } from '../../../../shared/js/forms.js';
import { initGallery } from '../../../../shared/js/media.js';
import { renderMedia, strikeSvg, cakeSvg, mapArt } from './art.js';

const page = document.body.dataset.page;
let LOC; // the shop, set in boot()
const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEK = [2, 3, 4, 5, 6, 0, 1]; // the bakery's week starts on Tuesday
const hhmm = (t) => t.replace(/^0/, ''); // 07:30 → 7:30
const star = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m12 2 3 6.9 7.5.7-5.7 5 1.7 7.4L12 18.3 5.5 22l1.7-7.4-5.7-5 7.5-.7z"/></svg>';
const listJoin = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
const longDate = (iso) => new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));

async function boot() {
  const [config, menu, content, locations] = await Promise.all([Data.getConfig(), Data.getMenu(), Data.getContent(), Data.getLocations()]);
  const loc = locations[0];
  LOC = loc;
  setLocale(config.business.locale, config.business.currency);
  Basket.initBasket(config.templateId);
  seasonal(menu);
  Basket.reprice(menu.byId);
  initOfferBar().catch(() => {});
  initNavigation();
  configureOrdering({ renderMedia, menu, config });
  initForm($('[data-newsletter]'), { onSubmit: () => Data.submitEnquiry('newsletter') });

  const status = Data.getOpenStatus(loc);
  $$('[data-open-status]').forEach((el) => { el.innerHTML = `<span class="open-dot${status.open ? ' is-open' : ''}">${esc(status.label)}</span>`; });
  const today = Data.londonNow().day;
  $$('[data-hours]').forEach((el) => {
    el.innerHTML = loc.hours.map((h) => `<div class="${h.dayIndexes.includes(today) ? 'is-today' : ''}${h.closed ? ' is-closed' : ''}"><dt>${esc(h.days)}</dt><dd>${esc(h.closed ? 'Closed' : h.label)}</dd></div>`).join('');
  });
  $$('[data-map]').forEach((el) => { el.innerHTML = mapArt(loc); });

  // Any element with data-order-product opens that bake; data-preset="size:small,slice:sliced" pre-selects options.
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-order-product]');
    if (!b) return;
    e.preventDefault();
    const preset = b.dataset.preset ? Object.fromEntries(b.dataset.preset.split(',').map((kv) => kv.split(':'))) : null;
    openProductModal(menu.byId[b.dataset.orderProduct], { preset });
  });

  bakeDayChecks(menu);
  await PAGES[page]?.({ config, menu, content, loc });
}

/* ---------- Christmas: its collection shows until its showUntil date, then leaves the menu ---------- */
function seasonal(menu) {
  const iso = Data.isoDate();
  const gone = new Set(menu.categories.filter((c) => c.showUntil && iso > c.showUntil).map((c) => c.id));
  if (!gone.size) return;
  menu.categories = menu.categories.filter((c) => !gone.has(c.id));
  menu.products = menu.products.filter((p) => !gone.has(p.categoryId));
}

/* ---------- bake days ---------- */
// "Every day we're open", "Friday and Saturday", "Tuesday to Saturday".
function daysText(days, { short = false } = {}) {
  const sorted = WEEK.filter((d) => days.includes(d));
  if (sorted.length === 6 && !days.includes(1)) return short ? 'Tue–Sun' : "every day we're open";
  const name = (d) => (short ? DAY[d].slice(0, 3) : DAY[d]);
  const idx = sorted.map((d) => WEEK.indexOf(d));
  const run = idx.every((v, i) => i === 0 || v === idx[i - 1] + 1);
  if (run && sorted.length >= 3) return `${name(sorted[0])}${short ? '–' : ' to '}${name(sorted.at(-1))}`;
  return listJoin(sorted.map(name));
}
const bakedOn = (p, day) => !p.bakeDays || p.bakeDays.includes(day);

/** The weekday an order is collected on, from the visible time picker (or the basket): 'asap', '10:30', '+2 08:00'. */
function collectionDay() {
  const time = $('select[name="time"]')?.value ?? Basket.getContext().time ?? '';
  const m = /^\+(\d) /.exec(time);
  return (Data.londonNow().day + (m ? Number(m[1]) : 0)) % 7;
}

// The order page and checkout warn when a basket bake isn't made on the chosen day, and checkout won't place it.
function bakeDayChecks(menu) {
  const box = $('[data-bake-warning]');
  if (!box) return;
  const conflicts = () => {
    const day = collectionDay();
    const ids = [...new Set(Basket.getLines().map((l) => l.productId))];
    return ids.map((id) => menu.byId[id]).filter((p) => p && !bakedOn(p, day));
  };
  const paint = () => {
    const list = conflicts();
    box.hidden = !list.length;
    if (!list.length) { box.innerHTML = ''; return; }
    const day = DAY[collectionDay()];
    box.innerHTML = `<p><strong>${esc(listJoin(list.map((p) => p.name)))} ${list.length === 1 ? "isn't" : "aren't"} baked on ${esc(day)}s.</strong></p>
      <ul>${list.map((p) => `<li>${esc(p.name)}: baked ${esc(daysText(p.bakeDays))}</li>`).join('')}</ul>
      <p>Choose another collection day, or remove ${list.length === 1 ? 'it' : 'them'} from your order.</p>`;
  };
  Basket.onChange(() => requestAnimationFrame(paint));
  document.addEventListener('change', (e) => { if (e.target.name === 'time') requestAnimationFrame(paint); });
  requestAnimationFrame(paint);
  // Runs before the shared checkout's own submit handler.
  document.addEventListener('submit', (e) => {
    if (!e.target.matches('[data-checkout]') || !conflicts().length) return;
    e.preventDefault(); e.stopImmediatePropagation();
    paint(); box.tabIndex = -1; box.focus();
    toast('Some bakes in your order aren\'t made on that day');
  }, true);
}

/* ---------- today's bake board ---------- */
// Deterministic sample stock: every bake sells at its own pace, seeded by its id and the date,
// so the board is the same for everyone at the same minute and moves on through the day.
function seeded(str) {
  let h = 2166136261;
  for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}

function boardDay(loc, now = Data.londonNow()) {
  for (let n = 0; n <= 7; n++) {
    const day = (now.day + n) % 7;
    const hours = Data.hoursFor(loc, day);
    if (!hours) continue;
    if (n === 0 && now.minutes >= toMinutes(hours.close)) continue;
    return { n, day, hours, live: n === 0 && now.minutes >= toMinutes(hours.open) - 60 };
  }
  return null;
}

function boardRows(menu, content, loc, now = Data.londonNow()) {
  const bd = boardDay(loc, now);
  if (!bd) return { bd, rows: [] };
  const iso = Data.addDays(Data.isoDate(), bd.n);
  const close = toMinutes(bd.hours.close);
  const rows = content.board.map((b) => ({ ...b, p: menu.byId[b.id] }))
    .filter((r) => r.p && bakedOn(r.p, bd.day))
    .map((r) => {
      const times = (r.p.outAt.match(/\d{2}:\d{2}/g) || ['07:30']);
      const out = toMinutes(times[0]);
      if (out >= close) return null;
      const rnd = seeded(`${r.id}:${iso}`);
      const frac = r.sellsOut ?? (0.5 + rnd() * 0.75); // > 1 means it lasts until closing
      const sellAt = Math.round(out + (close - out) * frac);
      const row = { id: r.id, name: r.p.name, out: times.map(hhmm).join(' & '), batch: r.batch };
      if (!bd.live || now.minutes < out) return { ...row, state: 'oven' };
      const progress = Math.min(1, (now.minutes - out) / Math.max(1, sellAt - out));
      const left = r.batch - Math.round(r.batch * progress ** 0.85);
      if (left <= 0) return { ...row, state: 'gone', at: hhmm(fromMinutes(Math.min(sellAt, close))) };
      return { ...row, state: left <= Math.max(3, Math.round(r.batch * 0.15)) ? 'low' : 'out', left };
    }).filter(Boolean);
  return { bd, rows };
}

function paintBoard(root, { menu, content, loc }, { first = false } = {}) {
  const now = Data.londonNow();
  const { bd, rows } = boardRows(menu, content, loc, now);
  if (!bd) return;
  const iso = Data.addDays(Data.isoDate(), bd.n);
  $('[data-board-title]', root).textContent = bd.n === 0 ? "Today's bake" : `${bd.n === 1 ? "Tomorrow's" : `${DAY[bd.day]}'s`} bake`;
  $('[data-board-date]', root).textContent = longDate(iso);
  $('[data-board-updated]', root).textContent = bd.live ? `Updated ${hhmm(fromMinutes(now.minutes))}.` : `The shop opens at ${hhmm(bd.hours.open)}${bd.n === 0 ? '' : ` on ${DAY[bd.day]}`}.`;
  const state = (r) => ({
    oven: bd.live ? '<span class="brow__state">In the oven</span>' : `<span class="brow__state">Batch of ${r.batch}</span>`,
    out: `<span class="brow__state"><b>${r.left}</b> left</span>`,
    low: `<span class="brow__state"><b>${r.left}</b> left</span>`,
    gone: `<span class="brow__state">Sold out ${esc(r.at)}</span>`
  })[r.state];
  const sr = (r) => ({ oven: bd.live ? `in the oven, out at ${r.out}` : `out of the oven at ${r.out}, batch of ${r.batch}`, out: `out at ${r.out}, ${r.left} left`, low: `out at ${r.out}, only ${r.left} left`, gone: `sold out at ${r.at}` })[r.state];
  $('[data-board-list]', root).innerHTML = rows.map((r, i) => `<li class="brow is-${r.state}" style="--i:${i}">
    <span class="brow__time" aria-hidden="true">${esc(r.out.split(' & ')[0])}</span>
    <span class="brow__name"><a href="product.html?id=${esc(r.id)}">${esc(r.name)}</a><span class="sr-only">: ${esc(sr(r))}</span>${r.state === 'gone' ? strikeSvg(r.id) : ''}</span>
    <span class="brow__dots" aria-hidden="true"></span>
    <span aria-hidden="true">${state(r)}</span></li>`).join('');
  if (first) root.classList.add('is-arriving');
}

function cutoffText(config, loc) {
  const now = Data.londonNow();
  const slots = Data.getTimeSlots(loc, 'collection', { slotMinutes: config.ordering.slotMinutes, orderAhead: true, aheadDays: config.ordering.aheadDays, cutoff: config.ordering.cutoff });
  const ahead = slots.find((s) => s.startsWith('+'));
  if (!ahead) return '';
  const n = Number(ahead[1]); const t = hhmm(ahead.slice(3));
  const when = n === 1 ? 'tomorrow' : dayName(n);
  const cut = toMinutes(config.ordering.cutoff);
  if (n === 1 && now.minutes < cut) {
    const left = cut - now.minutes; const h = Math.floor(left / 60); const m = left % 60;
    return `<span class="cutoff__clock">${h ? `${h} h ` : ''}${m} min</span> left to order for ${esc(when)}. Collect from ${esc(t)}.`;
  }
  const tomorrowOpen = Data.hoursFor(loc, (now.day + 1) % 7);
  return `${now.minutes >= cut && tomorrowOpen ? `Orders for tomorrow closed at ${hhmm(config.ordering.cutoff)}. ` : ''}Order now to collect <strong>${esc(when)}</strong> from ${esc(t)}.`;
}

/* ---------- shared markup ---------- */
const dietCodes = (p, menu) => ((p.dietary || []).length
  ? `<span class="codes">${p.dietary.map((d) => `<abbr title="${esc(menu.dietaryKeys[d])}">${DIET_CODES[d] || ''}</abbr>`).join('')}</span>` : '');
const wholePrice = (p) => {
  const g = (p.modifierGroups || []).find((x) => x.id === 'size' && x.options.some((o) => o.id === 'whole'));
  return g ? p.price + g.options.find((o) => o.id === 'whole').price : null;
};
const priceHtml = (p) => {
  const whole = wholePrice(p);
  return whole ? `${money(p.price)} <small>a slice · ${money(whole)} whole</small>` : money(p.price);
};

// Cards talk about the next day the shop bakes: today while it's open, otherwise the next opening day.
function bakeCard(p, menu, { heading = 'h3' } = {}) {
  const day = boardDay(LOC)?.day ?? Data.londonNow().day;
  const labels = (p.labels || []).filter((l) => l !== 'Christmas' || p.categoryId !== 'christmas');
  return `<article class="bcard${p.available ? '' : ' is-unavailable'}">
    <a class="bcard__media" href="product.html?id=${esc(p.id)}" tabindex="-1" aria-hidden="true">${renderMedia(p)}</a>
    <div class="bcard__body">
      <p class="bcard__meta"><span class="bcard__out${bakedOn(p, day) ? '' : ' is-off'}">${bakedOn(p, day) ? `Out ${esc(hhmm(p.outAt.split(' and ')[0]))}` : `${boardDay(LOC)?.n ? '' : 'Not today · '}${esc(daysText(p.bakeDays, { short: true }))}`}</span>${labels.map((l) => `<span class="badge">${esc(l)}</span>`).join('')}</p>
      <${heading} class="bcard__name"><a href="product.html?id=${esc(p.id)}">${esc(p.name)}</a>${dietCodes(p, menu)}</${heading}>
      <p class="bcard__desc">${esc(p.description)}</p>
      <div class="bcard__foot"><span class="bcard__price">${priceHtml(p)}</span>${p.available ? `<button type="button" class="add-btn" data-order-product="${esc(p.id)}">Add<span class="sr-only"> ${esc(p.name)}</span></button>` : '<span class="small muted">Unavailable</span>'}</div>
    </div></article>`;
}

function timetable(menu) {
  const day = Data.londonNow().day;
  const breads = menu.products.filter((p) => p.categoryId === 'bread');
  const days = WEEK.slice(0, 6);
  return `<table class="ttable"><caption class="sr-only">Which breads are baked on which days (sample). Closed on Mondays.</caption>
    <thead><tr><th scope="col">Loaf</th>${days.map((d) => `<th scope="col"${d === day ? ' class="is-today"' : ''}><abbr title="${DAY[d]}">${DAY[d].slice(0, 3)}</abbr>${d === day ? '<span class="sr-only"> (today)</span>' : ''}</th>`).join('')}</tr></thead>
    <tbody>${breads.map((p) => `<tr><th scope="row"><a href="product.html?id=${esc(p.id)}">${esc(p.name)}</a></th>${days.map((d) => `<td${d === day ? ' class="is-today"' : ''}>${bakedOn(p, d) ? '<span class="loaf" aria-hidden="true"></span><span class="sr-only">Baked</span>' : '<span class="sr-only">Not baked</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table>
    <p class="small muted ttable__note">Closed on Mondays. Sample bake days.</p>`;
}

const gapLabel = (h) => (h >= 24 ? (h === 24 ? 'a day' : `${+(h / 24).toFixed(1)} days`) : `${h} h`);
// Each wait drawn to scale on one line, then the steps written out in order.
function processFig(proc) {
  const total = proc.steps.at(-1).at;
  const pct = (h) => (h / total) * 100;
  const gaps = proc.steps.slice(1).map((s, i) => ({ from: proc.steps[i].at, to: s.at })).filter((g) => g.to - g.from >= 3);
  return `<figure class="process__fig">
    <figcaption class="process__cap"><h3>${esc(proc.title)}</h3><span>${esc(proc.total)}, start to shelf</span></figcaption>
    <div class="prail" aria-hidden="true">
      <span class="prail__line"></span>
      ${gaps.map((g) => `<span class="prail__gap" style="left:${pct(g.from)}%;width:${pct(g.to - g.from)}%">${gapLabel(g.to - g.from)}</span>`).join('')}
      ${proc.steps.map((s) => `<span class="prail__mark" style="left:${pct(s.at)}%"></span>`).join('')}
    </div>
    <ol class="psteps" role="list">${proc.steps.map((s) => `<li><span class="psteps__time">${esc(s.time)}</span><strong>${esc(s.title)}</strong><p>${esc(s.body)}</p></li>`).join('')}</ol>
  </figure>`;
}

const reviewCards = (reviews) => reviews.map((r) => `<figure class="review">
  <div class="stars" role="img" aria-label="${r.rating} out of 5 stars">${star.repeat(r.rating)}</div>
  <blockquote>“${esc(r.text)}”</blockquote>
  <figcaption><strong>${esc(r.name)}</strong> · ${esc(r.location)} <span class="muted">via ${esc(r.source)} (sample)</span></figcaption></figure>`).join('');

/* ---------- celebration cake builder ---------- */
function cakeBuilder(content) {
  const cake = content.cake;
  const form = $('[data-cake-form]');
  const radio = (name, o, i, body) => `<label class="ropt"><input type="radio" name="${name}" value="${esc(o.id)}"${i === 0 ? ' checked' : ''}><span class="ropt__body">${body}</span></label>`;
  const plus = (n) => (n ? `<span class="ropt__price">+${money(n)}</span>` : '');
  $('[data-opts="sizes"]', form).innerHTML = cake.sizes.map((o, i) => radio('size', o, i, `<strong>${esc(o.label)}</strong><span>${esc(o.serves)}</span><span class="ropt__price">${money(o.price)}</span>`)).join('');
  $('[data-opts="tiers"]', form).innerHTML = cake.tiers.map((o, i) => radio('tiers', o, i, `<strong>${esc(o.label)}</strong>${o.note ? `<span>${esc(o.note)}</span>` : ''}${plus(o.price)}`)).join('');
  const swatch = (name) => (o, i) => `<label class="swatch"><input type="radio" name="${name}" value="${esc(o.id)}"${i === 0 ? ' checked' : ''}><span class="swatch__chip" style="--c:${o.color}" aria-hidden="true"></span><span>${esc(o.label)}${o.price ? ` <small>+${money(o.price)}</small>` : ''}</span></label>`;
  $('[data-opts="sponges"]', form).innerHTML = cake.sponges.map(swatch('sponge')).join('');
  $('[data-opts="fillings"]', form).innerHTML = cake.fillings.map(swatch('filling')).join('');
  $('[data-opts="finishes"]', form).innerHTML = cake.finishes.map((o, i) => radio('finish', o, i, `<strong>${esc(o.label)}</strong><span>${esc(o.note)}</span>${plus(o.price)}`)).join('');
  $('[data-opts="toppings"]', form).innerHTML = cake.toppings.map((o) => `<label class="check"><input type="checkbox" name="toppings" value="${esc(o.id)}"><span>${esc(o.label)}${o.price ? ` <small class="muted">+${money(o.price)}</small>` : ''}</span></label>`).join('');
  $('[data-opts="dietary"]', form).innerHTML = cake.dietary.map((d) => `<label class="check"><input type="checkbox" name="dietary" value="${esc(d)}"><span>${esc(d)}</span></label>`).join('');

  const pick = (list, name) => list.find((o) => o.id === form.elements[name].value) || list[0];
  const read = () => ({
    size: pick(cake.sizes, 'size'), tierOpt: pick(cake.tiers, 'tiers'), sponge: pick(cake.sponges, 'sponge'), filling: pick(cake.fillings, 'filling'), finishOpt: pick(cake.finishes, 'finish'),
    toppings: $$('[name="toppings"]:checked', form).map((x) => cake.toppings.find((t) => t.id === x.value)),
    dietary: $$('[name="dietary"]:checked', form).map((x) => x.value),
    message: form.message.value.trim(), date: form.date.value
  });
  const total = (s) => s.size.price + s.tierOpt.price + s.sponge.price + s.filling.price + s.finishOpt.price + s.toppings.reduce((a, t) => a + t.price, 0);

  // Earliest date: four days' notice (two weeks for two tiers), never a Monday or the Christmas closure.
  const isClosed = (iso) => Data.dayOfWeek(iso) === 1 || (iso.slice(5) >= '12-25' || iso.slice(5) <= '01-05');
  const earliest = () => {
    let iso = Data.addDays(Data.isoDate(), form.elements.tiers.value === '2' ? 14 : cake.noticeDays);
    while (isClosed(iso)) iso = Data.addDays(iso, 1);
    return iso;
  };
  RULES.cakeDate = (v) => {
    if (!v) return true;
    if (v < earliest()) return `Choose ${longDate(earliest())} or later. We need ${form.elements.tiers.value === '2' ? 'two weeks' : `${cake.noticeDays} days`} to make it.`;
    if (Data.dayOfWeek(v) === 1) return "We're closed on Mondays. Choose another day.";
    if (isClosed(v)) return "We're closed from 25 December to 5 January. Choose another day.";
    return true;
  };

  const paint = () => {
    const s = read();
    const twoTier = $('[name="tiers"][value="2"]', form);
    twoTier.disabled = s.size.id === '6';
    twoTier.closest('.ropt').classList.toggle('is-disabled', twoTier.disabled);
    if (twoTier.disabled && twoTier.checked) { $('[name="tiers"][value="1"]', form).checked = true; return paint(); }
    form.date.min = earliest();
    $('[data-date-hint]').textContent = `Earliest: ${longDate(earliest())}. Closed on Mondays.`;
    $('[data-cake-preview]').innerHTML = cakeSvg({ size: s.size, tiers: s.tierOpt.id, sponge: s.sponge, filling: s.filling, finish: s.finishOpt.id, toppings: s.toppings.map((t) => t.id), message: s.message });
    const rows = [
      ['Size', `${s.size.label}${s.tierOpt.id === '2' ? ', two tiers' : ''} · ${s.size.serves.toLowerCase()}`],
      ['Sponge', s.sponge.label], ['Filling', s.filling.label], ['Finish', s.finishOpt.label],
      ['Toppings', s.toppings.length ? listJoin(s.toppings.map((t) => t.label.toLowerCase())) : 'None'],
      ...(s.message ? [['Message', `“${s.message}”`]] : []),
      ...(s.dietary.length ? [['Dietary', s.dietary.map((d) => d.split(' (')[0]).join(', ')]] : []),
      ['Collection', s.date ? longDate(s.date) : 'Choose a date']
    ];
    $('[data-cake-summary]').innerHTML = rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('');
    const t = total(s);
    $('[data-cake-total]').textContent = money(t);
    $('[data-cake-deposit]').textContent = `${Math.round(cake.deposit * 100)}% deposit when we confirm: ${money(t * cake.deposit)}.`;
  };
  form.addEventListener('input', paint);
  form.addEventListener('change', paint);
  paint();

  initForm(form, {
    onSubmit: () => Data.submitEnquiry('cake'),
    onSuccess: (res) => {
      const s = read();
      $('[data-success-detail]').textContent = `Request ${res.ref}: ${s.size.label} ${s.sponge.label.toLowerCase()} cake, collecting ${longDate(s.date)}. Estimate ${money(total(s))}. On the live website Priya would reply within a working day to confirm the design and take the ${money(total(s) * cake.deposit)} deposit. Demo: nothing was sent.`;
    }
  });
}

/* ---------- pages ---------- */
const PAGES = {
  async home({ config, menu, content, loc }) {
    const board = $('[data-board]');
    paintBoard(board, { menu, content, loc }, { first: true });
    $('[data-cutoff]').innerHTML = cutoffText(config, loc);
    setInterval(() => { paintBoard(board, { menu, content, loc }); $('[data-cutoff]').innerHTML = cutoffText(config, loc); }, 60000);

    $('[data-collections]').innerHTML = menu.categories.map((c) => {
      const cover = menu.byId[c.cover] || menu.products.find((p) => p.categoryId === c.id);
      const n = menu.products.filter((p) => p.categoryId === c.id).length;
      return `<li><a class="coltile" href="products.html#cat-${esc(c.id)}">${renderMedia(cover, null, { sizes: '(max-width: 599px) 50vw, 25vw' })}<span class="coltile__text"><strong>${esc(c.name)}</strong><span>${n} ${n === 1 ? 'bake' : 'bakes'}</span></span></a></li>`;
    }).join('');
    const featured = menu.products.filter((p) => p.featured && p.categoryId !== 'boxes').slice(0, 8);
    $('[data-featured]').innerHTML = featured.map((p) => bakeCard(p, menu)).join('');
    $('[data-boxes]').innerHTML = menu.products.filter((p) => p.categoryId === 'boxes').map((p) => bakeCard(p, menu)).join('');
    $('[data-timetable]').innerHTML = timetable(menu);
    $$('[data-process]').forEach((el) => { el.innerHTML = processFig(content.process[el.dataset.process]); });
    $('[data-reviews]').innerHTML = reviewCards(content.reviews);
  },

  async products({ menu, loc }) {
    const root = $('[data-shop]');
    const filters = $('[data-shop-filters]');
    const todayOnly = $('[data-today-only]');
    const bd = boardDay(loc);
    const day = bd?.day ?? Data.londonNow().day;
    const when = !bd || bd.n === 0 ? 'today' : bd.n === 1 ? 'tomorrow' : `on ${DAY[bd.day]}`;
    todayOnly.nextElementSibling.textContent = `Baked ${when} only`;
    let current = 'all';
    filters.innerHTML = [['all', 'Everything'], ...menu.categories.map((c) => [c.id, c.short])].map(([id, label], i) => `<button type="button" aria-pressed="${i === 0}" data-cat="${esc(id)}">${esc(label)}</button>`).join('');
    const paint = () => {
      const cats = menu.categories.filter((c) => current === 'all' || c.id === current);
      const html = cats.map((c) => {
        const items = menu.products.filter((p) => p.categoryId === c.id && (!todayOnly.checked || bakedOn(p, day)));
        if (!items.length) return '';
        return `<section class="shopcat" id="cat-${esc(c.id)}" aria-labelledby="cat-${esc(c.id)}-h">
          <header class="shopcat__head"><h2 id="cat-${esc(c.id)}-h">${esc(c.name)}</h2><p>${esc(c.blurb)}</p></header>
          <div class="pgrid">${items.map((p) => bakeCard(p, menu)).join('')}</div></section>`;
      }).join('');
      root.innerHTML = html || `<div class="empty"><p class="h3">Nothing from that collection ${esc(when)}.</p><p class="muted">Untick "Baked ${esc(when)} only" to see what you can order for later in the week.</p></div>`;
    };
    filters.addEventListener('click', (e) => {
      const b = e.target.closest('[data-cat]'); if (!b) return;
      current = b.dataset.cat;
      $$('[data-cat]', filters).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      paint();
    });
    todayOnly.addEventListener('change', paint);
    paint();
    $('[data-timetable]').innerHTML = timetable(menu);
    const target = location.hash && document.getElementById(location.hash.slice(1));
    if (target) target.scrollIntoView({ block: 'start' });
  },

  async product({ config, menu, loc }) {
    const id = new URLSearchParams(location.search).get('id');
    const p = menu.byId[id];
    if (!p) { $('[data-pdp]').hidden = true; $('[data-pdp-missing]').hidden = false; return; }
    const cat = menu.categories.find((c) => c.id === p.categoryId);
    const day = Data.londonNow().day;
    document.title = `${p.name} | ${config.seo.titleSuffix}`;
    $('[data-crumb-cat]').innerHTML = cat ? `<a href="products.html#cat-${esc(cat.id)}">${esc(cat.name)}</a>` : '';
    $('[data-crumb-name]').textContent = p.name;
    $('[data-pdp-photo]').innerHTML = renderMedia(p, null, { large: true }).replace('loading="lazy"', 'fetchpriority="high"');
    $('[data-pdp-labels]').innerHTML = (p.labels || []).map((l) => `<span class="badge">${esc(l)}</span>`).join(' ') + dietCodes(p, menu);
    $('[data-pdp-name]').textContent = p.name;
    $('[data-pdp-price]').innerHTML = priceHtml(p);
    $('[data-pdp-desc]').textContent = p.description;
    const next = WEEK.map((_, n) => (day + n) % 7).find((d, n) => n > 0 && bakedOn(p, d) && d !== 1);
    $('[data-pdp-today]').innerHTML = bakedOn(p, day) && Data.hoursFor(loc, day)
      ? `<span class="open-dot is-open">Baked today · out of the oven at ${esc(p.outAt.split(' and ').map(hhmm).join(' and '))}</span>`
      : `<span class="open-dot">Not baked today · next on ${esc(DAY[next])}</span>`;
    $('[data-pdp-actions]').innerHTML = p.available
      ? `<button type="button" class="btn btn--primary btn--lg" data-order-product="${esc(p.id)}">Add to order</button><a class="btn btn--ghost btn--lg" href="order.html">See the whole order page</a>`
      : '<p class="muted">Unavailable at the moment.</p>';
    const facts = [
      ['Baked', daysText(p.bakeDays).replace(/^./, (c) => c.toUpperCase())],
      ['Out of the oven', p.outAt.split(' and ').map(hhmm).join(' and ')],
      ['Size', p.weight], ['Keeps', p.keeps],
      ['Suitable for', (p.dietary || []).map((d) => menu.dietaryKeys[d]).join(', ') || 'Contains meat']
    ].filter(([, v]) => v);
    $('[data-pdp-facts]').innerHTML = facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('');
    $('[data-pdp-more]').hidden = false;
    $('[data-pdp-story]').textContent = p.story || p.description;
    $('[data-pdp-ing]').innerHTML = `<strong>Ingredients:</strong> ${esc(p.ingredients || 'See the allergen chart.')}`;
    $('[data-pdp-allergens]').innerHTML = (p.allergens || []).length
      ? `<strong>Contains:</strong> ${esc(listJoin(p.allergens.map((a) => menu.allergenKeys[a].toLowerCase())))}.`
      : '<strong>Contains:</strong> none of the 14 major allergens.';
    const related = menu.products.filter((x) => x.categoryId === p.categoryId && x.id !== p.id).slice(0, 4);
    if (related.length) {
      $('[data-pdp-related-wrap]').hidden = false;
      $('[data-pdp-related]').innerHTML = related.map((x) => bakeCard(x, menu)).join('');
    }
  },

  async order() { await initOrderPage(document); },
  async checkout({ config, menu }) { await initCheckout(document, { config, menu }); },
  async confirmation({ config }) { initTracking(document, { config }); },
  async custom({ content }) { cakeBuilder(content); },
  async gallery() { initGallery($('[data-gallery]'), await Data.getMedia()); },

  async about({ content }) {
    $$('[data-process]').forEach((el) => { el.innerHTML = processFig(content.process[el.dataset.process]); });
    $('[data-values]').innerHTML = content.values.map((v) => `<article class="value"><h3>${esc(v.title)}</h3><p>${esc(v.body)}</p></article>`).join('');
    $('[data-story]').innerHTML = content.story.map((s) => `<li><b>${esc(s.year)}</b><p>${esc(s.text)}</p></li>`).join('');
    $('[data-team]').innerHTML = content.team.map((t) => `<article class="person"><div class="person__mono" aria-hidden="true">${esc(t.name.split(' ').map((w) => w[0]).join(''))}</div><h3>${esc(t.name)}</h3><p class="person__role">${esc(t.role)}</p><p>${esc(t.body)}</p></article>`).join('');
    if (location.hash === '#process') document.getElementById('process')?.scrollIntoView({ block: 'start' });
  },

  async contact({ content }) {
    $('[data-faqs]').innerHTML = content.faqs.map((f) => `<details><summary>${esc(f.q)}</summary><div><p>${esc(f.a)}</p></div></details>`).join('');
    initForm($('[data-contact-form]'), { onSubmit: () => Data.submitEnquiry('contact') });
  },

  async allergens({ menu }) {
    const keys = Object.entries(menu.allergenKeys);
    $('[data-allergen-table]').innerHTML = `<table class="dtable allergen-table"><caption class="sr-only">Allergens in each bake (sample data)</caption>
      <thead><tr><th scope="col">Bake</th>${keys.map(([, v]) => `<th scope="col"><span>${esc(v)}</span></th>`).join('')}</tr></thead>
      <tbody>${menu.categories.map((c) => `<tr class="allergen-table__cat"><th scope="rowgroup" colspan="${keys.length + 1}">${esc(c.name)}</th></tr>${menu.products.filter((p) => p.categoryId === c.id).map((p) => `<tr><th scope="row"><a href="product.html?id=${esc(p.id)}">${esc(p.name)}</a></th>${keys.map(([k, v]) => ((p.allergens || []).includes(k) ? `<td class="has"><span aria-hidden="true">●</span><span class="sr-only">Contains ${esc(v)}</span></td>` : '<td><span class="sr-only">No</span></td>')).join('')}</tr>`).join('')}`).join('')}</tbody></table>`;
  }
};

boot().catch((err) => {
  console.error(err);
  document.getElementById('main')?.insertAdjacentHTML('afterbegin', '<p class="wrap" role="alert" style="padding:24px 0">Something went wrong loading this page. Please refresh.</p>');
});
