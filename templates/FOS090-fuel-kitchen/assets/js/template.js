// Fuel Kitchen (FOS090) page wiring. A meal-prep kitchen: two drops a week with cut-offs, a five-day week planner
// measured against your own calorie and protein targets, the UK traffic-light label on every meal, a build-your-own
// meal with a live label, meal plans, and a target calculator. The week is the template's own plan of the order;
// it is mirrored into the shared basket, so checkout, totals (with the plan discount) and tracking stay shared.
import { $, $$, esc, money, setLocale, toast, toMinutes } from '../../../../shared/js/format.js';
import * as Data from '../../../../shared/js/demo-data-service.js';
import * as Basket from '../../../../shared/js/basket.js';
import { initNavigation } from '../../../../shared/js/navigation.js';
import { initCheckout } from '../../../../shared/js/checkout.js';
import { initTracking } from '../../../../shared/js/tracking.js';
import { initForm, RULES } from '../../../../shared/js/forms.js';
import { initOfferBar } from '../../../../shared/js/offer-bar.js';
import { img } from '../../../../shared/js/media.js';

const page = document.body.dataset.page;
const S = { config: null, menu: null, content: null, loc: null, byId: {}, mediaById: {} };
const P = () => S.content.prep;
const painters = new Set();

/* ---------- dates and numbers (UK time) ---------- */
const today = () => Data.isoDate();
const daysFrom = (iso) => Math.round((Date.parse(`${iso}T12:00:00Z`) - Date.parse(`${today()}T12:00:00Z`)) / 864e5);
const fmt = (iso, o) => new Intl.DateTimeFormat('en-GB', { ...o, timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
const dayLong = (iso) => fmt(iso, { weekday: 'long', day: 'numeric', month: 'short' });
const dayShort = (iso) => fmt(iso, { weekday: 'short', day: 'numeric', month: 'short' });
const weekday = (iso) => fmt(iso, { weekday: 'long' });
/** 23:59 → 11:59pm, 07:00 → 7am */
const clock = (hhmm) => { const m = toMinutes(hhmm); const h = Math.floor(m / 60) % 24; const mm = m % 60; return `${h % 12 || 12}${mm ? `:${String(mm).padStart(2, '0')}` : ''}${h < 12 ? 'am' : 'pm'}`; };
const range = ([a, b]) => { const x = clock(a); const y = clock(b); return x.slice(-2) === y.slice(-2) ? `${x.slice(0, -2)}–${y}` : `${x}–${y}`; };
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const num = (n) => Math.round(n).toLocaleString('en-GB');
const grams = (v) => (v >= 10 ? String(Math.round(v)) : String(Math.round(v * 10) / 10));
const round10 = (n) => Math.round(n / 10) * 10;
const leftText = (m) => (m >= 2880 ? `${Math.floor(m / 1440)} days` : m >= 1440 ? `${Math.floor(m / 1440)}d ${Math.floor((m % 1440) / 60)}h` : m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m} min`);
const readJSON = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } };

async function boot() {
  const [config, menu, content, locations, media] = await Promise.all([Data.getConfig(), Data.getMenu(), Data.getContent(), Data.getLocations(), Data.getMedia()]);
  Object.assign(S, { config, menu, content, loc: locations[0], byId: menu.byId, mediaById: Object.fromEntries(media.map((m) => [m.id, m])) });
  setLocale(config.business.locale, config.business.currency);
  Basket.initBasket(config.templateId);
  Basket.reprice(menu.byId);
  if (!Basket.getContext().mode) Basket.setContext({ mode: 'delivery', locationId: S.loc.id });
  // The week is the plan; the basket mirrors it. A basket emptied by an order is dealt with on the confirmation page.
  if (page !== 'confirmation' && weekItems().length && !Basket.getLines().length) syncBasket();
  initNavigation();
  initOfferBar(undefined, { href: 'menu.html' }).catch(() => {});
  initCards();
  initSheets();
  painters.add(paintHeader);
  Basket.onChange(() => paintAll());
  setInterval(paintHeader, 30000);
  paintHeader();
  await PAGES[page]?.({ config, menu, content });
}
const paintAll = () => painters.forEach((fn) => fn());

/* =========================================================================
   Nutrition: energy from the macros, large portions, built meals, the label
   ========================================================================= */
const NK = ['weight', 'protein', 'carbs', 'sugars', 'fat', 'saturates', 'fibre', 'salt'];
const zeroN = () => Object.fromEntries(NK.map((k) => [k, 0]));
const addN = (a, b, f = 1) => { for (const k of NK) a[k] += (b[k] || 0) * f; return a; };
/** UK labelling factors: 4 kcal/g protein and carbohydrate, 9 kcal/g fat, 2 kcal/g fibre (17, 17, 37 and 8 kJ). */
const withEnergy = (n) => ({ ...n, kcal: Math.round(4 * n.protein + 4 * n.carbs + 9 * n.fat + 2 * n.fibre), kj: Math.round(17 * n.protein + 17 * n.carbs + 37 * n.fat + 8 * n.fibre) });
const chosen = (grp, sel) => (grp ? grp.options.filter((o) => sel?.[grp.id]?.[o.id]) : []);
const group = (p, id) => p.modifierGroups.find((g) => g.id === id);

function nutritionOf(pid, sel = {}) {
  const p = S.byId[pid];
  if (p.categoryId === 'build') {
    const n = zeroN();
    for (const g of p.modifierGroups) chosen(g, sel).forEach((o) => addN(n, o.n));
    const extras = chosen(group(p, 'extra'), sel);
    if (extras.some((o) => o.double)) chosen(group(p, 'protein'), sel).forEach((o) => addN(n, o.n));
    if (extras.some((o) => o.half)) chosen(group(p, 'carb'), sel).forEach((o) => addN(n, o.n, 0.5));
    return withEnergy(n);
  }
  const n = { ...p.nutrition };
  const big = chosen(group(p, 'size'), sel).find((o) => o.scale);
  if (big) for (const k of NK) n[k] *= big.scale[k] || 1;
  return withEnergy(n);
}
function allergensOf(pid, sel = {}) {
  const p = S.byId[pid];
  if (p.categoryId !== 'build') return p.allergens;
  return [...new Set(p.modifierGroups.flatMap((g) => chosen(g, sel).flatMap((o) => o.allergens || [])))];
}
function dietOf(pid, sel = {}) {
  const p = S.byId[pid];
  if (p.categoryId !== 'build') return p.dietary || [];
  const animal = chosen(group(p, 'protein'), sel).some((o) => !o.vegan) || allergensOf(pid, sel).includes('milk');
  return animal ? [] : ['vegan', 'vegetarian'];
}
/** The UK "high protein" claim: at least 20% of the energy comes from protein. */
const highProtein = (n) => (n.protein * 4) / n.kcal >= 0.2;
const priceOf = (pid, sel) => Basket.unitPrice(S.byId[pid], sel);
const defaultSel = (p) => (p.categoryId === 'mains' ? { size: { regular: 1 } } : p.categoryId === 'build' ? builderDefault() : {});
const sizeSel = (p, size) => (p.categoryId === 'mains' ? { size: { [size]: 1 } } : {});
const sizeOf = (sel) => Object.keys(sel?.size || {})[0] || 'regular';

/** Short name for a planner tile: the part before the comma, and a built meal is named by what's in it. */
function itemName(it, { short = false } = {}) {
  const p = S.byId[it.pid];
  if (p.categoryId !== 'build') return short ? p.name.split(',')[0] : p.name;
  const pr = chosen(group(p, 'protein'), it.sel)[0]; const cb = chosen(group(p, 'carb'), it.sel)[0];
  return `${pr?.name || 'Built meal'}${cb ? ` & ${cb.name.toLowerCase()}` : ''}`;
}

const LV = { low: 'Low', med: 'Med', high: 'High' };
const FOP = [['fat', 'Fat'], ['saturates', 'Saturates'], ['sugars', 'Sugars'], ['salt', 'Salt']];
/** Front-of-pack colour: per 100g against the low/high criteria; a pack over 100g is also red above the per-portion limit. */
function level(key, n) {
  const [low, high, portion] = S.content.labels.thresholds[key];
  if (n.weight > 100 && n[key] > portion) return 'high';
  const per100 = (n[key] / n.weight) * 100;
  return per100 <= low ? 'low' : per100 > high ? 'high' : 'med';
}
function fopHtml(n, { big = false } = {}) {
  const RI = S.menu.referenceIntakes;
  const pct = (k, v) => `${Math.round((v / RI[k]) * 100)}%`;
  const per100 = (v) => (v / n.weight) * 100;
  return `<figure class="fop${big ? ' fop--big' : ''}">
    <figcaption class="fop__head">Each pack (${num(n.weight)}g) contains</figcaption>
    <ul class="fop__cells" role="list">
      <li class="fop__c fop__c--energy"><span class="fop__k">Energy</span><span class="fop__v"><small>${num(n.kj)}kJ</small><b>${num(n.kcal)}kcal</b></span><span class="fop__ri">${pct('kcal', n.kcal)}</span></li>
      ${FOP.map(([k, label]) => { const lv = level(k, n); return `<li class="fop__c is-${lv}"><span class="fop__k">${label}</span><span class="fop__v"><b>${grams(n[k])}g</b></span><span class="fop__lv">${LV[lv]}</span><span class="fop__ri">${pct(k, n[k])}</span></li>`; }).join('')}
    </ul>
    <p class="fop__foot">of an adult's reference intake<br>Typical values per 100g: Energy ${num(per100(n.kj))}kJ / ${num(per100(n.kcal))}kcal</p>
  </figure>`;
}
function fopMini(n) {
  return `<ul class="fopm" role="list" aria-label="Traffic-light label, per pack">${FOP.map(([k, label]) => { const lv = level(k, n); return `<li class="fopm__c is-${lv}"><span>${label === 'Saturates' ? 'Sat fat' : label}</span><b>${grams(n[k])}g</b><span class="sr-only">, ${LV[lv].toLowerCase()}</span></li>`; }).join('')}</ul>`;
}
function macroHtml(n, { big = false } = {}) {
  const e = 4 * n.protein + 4 * n.carbs + 9 * n.fat;
  const w = (v) => `${((v / e) * 100).toFixed(1)}%`;
  return `<div class="mac${big ? ' mac--big' : ''}">
    <p class="mac__p"><b>${Math.round(n.protein)}g</b><span>protein</span></p>
    <p class="mac__rest"><span><b>${num(n.kcal)}</b> kcal</span><span><b>${Math.round(n.carbs)}g</b> carbs</span><span><b>${Math.round(n.fat)}g</b> fat</span></p>
    <span class="mac__bar" aria-hidden="true"><i style="width:${w(4 * n.protein)}"></i><i style="width:${w(4 * n.carbs)}"></i><i style="width:${w(9 * n.fat)}"></i></span>
  </div>`;
}
const ALLERGEN_WORDS = /\b(milk|wheat|eggs?|soya|fish|sesame|celery|mustard|nuts|peanuts?|crustaceans|sulphites|gluten|buckwheat)\b/gi;
const boldAllergens = (text) => esc(text).replace(ALLERGEN_WORDS, '<strong>$1</strong>');

/* =========================================================================
   Drops: two a week, each with a cut-off; meals keep five days
   ========================================================================= */
function drops(limit = 4) {
  const out = []; const now = Data.londonNow();
  for (let k = 0; k <= 42 && out.length < limit; k++) {
    const iso = Data.addDays(today(), k);
    const d = P().drops.find((x) => x.day === Data.dayOfWeek(iso));
    if (!d || P().blackout.includes(iso) || Data.closedOn(S.loc, iso)) continue;
    const cutIso = Data.addDays(iso, -((d.day - d.cutoffDay + 7) % 7));
    const left = daysFrom(cutIso) * 1440 + toMinutes(d.cutoff) - now.minutes;
    if (left <= 0) continue;
    out.push({ iso, k, drop: d, cutIso, left, days: Array.from({ length: d.covers }, (_, i) => Data.addDays(iso, i)) });
  }
  return out;
}
const cutText = (x) => `${weekday(x.cutIso)} ${clock(x.drop.cutoff)}`;
function currentDrop() {
  const list = drops(4);
  return list.find((x) => x.iso === getWeek().drop) || list[0] || null;
}

/* =========================================================================
   The week: slots per day (breakfast, lunch, dinner, snack) plus extras
   ========================================================================= */
const WK = () => `foodos:${S.config.templateId}:week`;
const TK = () => `foodos:${S.config.templateId}:targets`;
let W = null;
const getWeek = () => (W ||= { drop: null, slots: {}, extras: [], repeat: false, ...readJSON(WK(), {}) });
const clone = (w) => JSON.parse(JSON.stringify(w));
const itemKey = (it) => JSON.stringify([it.pid, it.sel]);
const weekItems = (w = getWeek()) => [...Object.values(w.slots), ...w.extras.flatMap((e) => Array(e.qty).fill(e))].filter((it) => S.byId[it.pid]);
const countIn = (pid) => weekItems().filter((it) => it.pid === pid).length;

function saveWeek(next, { sync = true } = {}) {
  W = next;
  localStorage.setItem(WK(), JSON.stringify(W));
  if (sync) syncBasket(); else paintAll();
}
function syncBasket(w = getWeek()) {
  const groups = new Map();
  for (const it of weekItems(w)) { const k = itemKey(it); const g = groups.get(k) || { it, qty: 0 }; g.qty++; groups.set(k, g); }
  const x = currentDrop();
  if (x && Basket.getContext().time !== `+${x.k} day`) Basket.setContext({ time: `+${x.k} day` });
  Basket.replaceLines([...groups.values()].map(({ it, qty }) => ({ product: S.byId[it.pid], selections: it.sel, qty })));
}
const slotsFor = (p) => P().slots.filter((s) => s.cat === (p.categoryId === 'build' ? 'mains' : p.categoryId));

function addToWeek(pid, sel) {
  const p = S.byId[pid]; const w = clone(getWeek()); const x = currentDrop();
  if (x) w.drop = x.iso;
  let where = null;
  outer: for (let i = 0; i < (x?.days.length || 5); i++) {
    for (const s of slotsFor(p)) { const key = `${i}:${s.id}`; if (!w.slots[key]) { w.slots[key] = { pid, sel }; where = { i, s }; break outer; } }
  }
  if (!where) {
    const e = w.extras.find((y) => itemKey(y) === itemKey({ pid, sel }));
    if (e) e.qty++; else w.extras.push({ pid, sel, qty: 1 });
  }
  saveWeek(w);
  toast(where && x ? `Added to ${weekday(x.days[where.i])} ${where.s.label.toLowerCase()}: ${itemName({ pid, sel })}` : `Added to your extras: ${itemName({ pid, sel })}`);
  return where;
}

/* ---------- targets ---------- */
const savedTargets = () => readJSON(TK(), null);
const targets = () => savedTargets() || { ...P().defaultTargets, typical: true };
function dayTotals(w, i, { skip = null } = {}) {
  const n = zeroN();
  for (const s of P().slots) { const key = `${i}:${s.id}`; const it = w.slots[key]; if (it && key !== skip && S.byId[it.pid]) addN(n, nutritionOf(it.pid, it.sel)); }
  return withEnergy(n);
}

/* =========================================================================
   Header: next drop and the week count
   ========================================================================= */
function paintHeader() {
  const x = weekItems().length ? currentDrop() : drops(1)[0];
  if (x) {
    $$('[data-drop-k]').forEach((el) => { el.textContent = `${x.drop.name} drop · ${dayShort(x.iso).replace(/^\w+ /, '')}`; });
    $$('[data-drop-v]').forEach((el) => { el.textContent = `Order in ${leftText(x.left)}`; });
  }
  const n = weekItems().length;
  $$('[data-week-count]').forEach((el) => { el.textContent = String(n); });
  $$('[data-week-link]').forEach((el) => el.classList.toggle('has-items', n > 0));
  const cut = $('[data-cutoff]');
  if (cut && x) {
    $('[data-cutoff-k]', cut).textContent = `Next drop · ${range(x.drop.window)}`;
    $('[data-cutoff-day]', cut).textContent = dayLong(x.iso);
    $('[data-cutoff-left]', cut).textContent = `Order within ${leftText(x.left)}, by ${cutText(x)}`;
  }
}

/* =========================================================================
   Meal cards (menu, home) and the meal sheet
   ========================================================================= */
let uid = 0;
function tags(p, n, sel) {
  const out = [];
  if (highProtein(n)) out.push(['hp', 'High protein']);
  const diet = dietOf(p.id, sel);
  if (diet.includes('vegan')) out.push(['vg', 'Vegan']); else if (diet.includes('vegetarian')) out.push(['v', 'Vegetarian']);
  for (const l of p.labels || []) out.push(['lb', l]);
  if (p.cold) out.push(['cold', 'Eat cold']);
  if (p.spice >= 2) out.push(['hot', 'Hot']);
  return out.slice(0, 3);
}
const cardHtml = (p) => `<article class="meal" data-meal="${esc(p.id)}" data-size="regular" data-uid="${++uid}">
    <button type="button" class="meal__ph" data-open-meal tabindex="-1" aria-hidden="true">${img(p.photo, { sizes: '(max-width: 599px) 100vw, (max-width: 999px) 50vw, 25vw' })}</button>
    <div class="meal__body" data-meal-body></div>
  </article>`;
function paintCard(el) {
  const p = S.byId[el.dataset.meal]; const sel = sizeSel(p, el.dataset.size); const n = nutritionOf(p.id, sel);
  const inWeek = countIn(p.id); const t = tags(p, n, sel);
  const keep = el.contains(document.activeElement) ? (document.activeElement.dataset.add != null ? '[data-add]' : document.activeElement.name ? `input[value="${document.activeElement.value}"]` : null) : null;
  $('[data-meal-body]', el).innerHTML = `
    ${t.length ? `<p class="meal__tags">${t.map(([k, v]) => `<span class="tag tag--${k}">${esc(v)}</span>`).join('')}</p>` : ''}
    <h3 class="meal__name"><button type="button" class="meal__link" data-open-meal>${esc(p.name)}</button></h3>
    ${macroHtml(n)}
    ${fopMini(n)}
    <div class="meal__foot">
      ${p.categoryId === 'mains' ? `<fieldset class="sz"><legend class="sr-only">Portion for ${esc(p.name)}</legend>${group(p, 'size').options.map((o) => `<label><input type="radio" name="sz-${el.dataset.uid}" value="${o.id}" ${o.id === el.dataset.size ? 'checked' : ''}><span>${esc(o.name)}</span></label>`).join('')}</fieldset>` : ''}
      <p class="meal__price">${money(priceOf(p.id, sel))}</p>
      <button type="button" class="btn btn--sm btn--primary meal__add" data-add>Add<span class="sr-only"> ${esc(p.name)} to your week</span></button>
    </div>
    <p class="meal__in"${inWeek ? '' : ' hidden'}>${inWeek} in your week</p>`;
  if (keep) $(keep, el)?.focus();
}
function mountCards(root, products) {
  root.innerHTML = products.map(cardHtml).join('');
  $$('[data-meal]', root).forEach(paintCard);
}
function initCards() {
  painters.add(() => $$('[data-meal]').forEach(paintCard));
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-meal]'); if (!el) return;
    const p = S.byId[el.dataset.meal]; const sel = sizeSel(p, el.dataset.size);
    if (e.target.closest('[data-add]')) addToWeek(p.id, sel);
    else if (e.target.closest('[data-open-meal]')) openMeal(p.id, sel);
  });
  document.addEventListener('change', (e) => {
    const el = e.target.closest('[data-meal]');
    if (el && e.target.name?.startsWith('sz-')) { el.dataset.size = e.target.value; paintCard(el); }
  });
}

function initSheets() {
  $$('dialog.sheet').forEach((d) => {
    d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-sheet-close]')) d.close(); });
  });
}
function nutritionTable(n) {
  const per = (v) => (v / n.weight) * 100;
  const row = (label, v, unit = 'g', sub = false) => `<tr${sub ? ' class="ntab__sub"' : ''}><th scope="row">${label}</th><td>${grams(v)}${unit}</td><td>${grams(per(v))}${unit}</td></tr>`;
  return `<table class="ntab"><caption class="sr-only">Nutrition</caption><thead><tr><th scope="col">Typical values</th><th scope="col">Per pack (${num(n.weight)}g)</th><th scope="col">Per 100g</th></tr></thead><tbody>
    <tr><th scope="row">Energy</th><td>${num(n.kj)}kJ<br>${num(n.kcal)}kcal</td><td>${num(per(n.kj))}kJ<br>${num(per(n.kcal))}kcal</td></tr>
    ${row('Fat', n.fat)}${row('of which saturates', n.saturates, 'g', true)}${row('Carbohydrate', n.carbs)}${row('of which sugars', n.sugars, 'g', true)}${row('Fibre', n.fibre)}${row('Protein', n.protein)}${row('Salt', n.salt)}
  </tbody></table>`;
}
function openMeal(pid, sel = {}) {
  const p = S.byId[pid]; const dlg = $('[data-meal-dialog]');
  let size = sizeOf(sel);
  const paint = () => {
    const s = p.categoryId === 'mains' ? sizeSel(p, size) : sel;
    const n = nutritionOf(pid, s); const al = allergensOf(pid, s);
    $('[data-meal-title]', dlg).textContent = p.name;
    $('[data-meal-body]', dlg).innerHTML = `
      <div class="md">
        <div class="md__media">${img(p.photo, { sizes: '(max-width: 699px) 100vw, 380px' })}</div>
        <div class="md__info">
          <p>${esc(p.description)}</p>
          ${p.categoryId === 'mains' ? `<fieldset class="sz sz--lg"><legend class="sr-only">Portion</legend>${group(p, 'size').options.map((o) => `<label><input type="radio" name="md-size" value="${o.id}" ${o.id === size ? 'checked' : ''}><span>${esc(o.name)}${o.price ? ` +${money(o.price)}` : ''}</span></label>`).join('')}</fieldset>` : ''}
          ${macroHtml(n, { big: true })}
          <p class="md__buy"><b>${money(priceOf(pid, s))}</b><button type="button" class="btn btn--primary" data-md-add>Add to my week</button></p>
        </div>
      </div>
      ${fopHtml(n)}
      <div class="md__more">
        ${nutritionTable(n)}
        <div class="md__text">
          ${p.ingredients ? `<h3 class="h5">Ingredients</h3><p>${boldAllergens(p.ingredients)}</p>` : ''}
          <p><strong>Allergens:</strong> ${al.length ? al.map((a) => `<strong>${esc(S.menu.allergenKeys[a])}</strong>`).join(', ') : 'none of the 14'}. Made in a kitchen that handles all 14.</p>
          <h3 class="h5">Heating</h3><p>${esc(p.reheat || '')}</p>
          <p class="small muted">Keeps ${plural(p.keeps || 5, 'day')} in the fridge from your drop.${p.categoryId === 'mains' ? ' Large: half as much again of the protein and carbs.' : ''}</p>
        </div>
      </div>`;
  };
  paint();
  dlg.onchange = (e) => { if (e.target.name === 'md-size') { size = e.target.value; paint(); $(`input[name="md-size"][value="${size}"]`, dlg)?.focus(); } };
  dlg.onclick = (e) => {
    if (e.target === dlg || e.target.closest('[data-sheet-close]')) { dlg.close(); return; }
    if (e.target.closest('[data-md-add]')) { addToWeek(pid, p.categoryId === 'mains' ? sizeSel(p, size) : sel); dlg.close(); }
  };
  if (!dlg.open) dlg.showModal();
}

/* =========================================================================
   The week planner (order page)
   ========================================================================= */
function tileHtml(key, it, label, dayIso) {
  if (!it) return `<li class="pslot"><button type="button" class="pslot__btn pslot__btn--empty" data-slot="${key}"><span class="pslot__k">${esc(label)}</span><span class="pslot__plus">+ Add<span class="sr-only"> ${esc(label.toLowerCase())} for ${esc(weekday(dayIso))}</span></span></button></li>`;
  const p = S.byId[it.pid]; const n = nutritionOf(it.pid, it.sel); const big = sizeOf(it.sel) === 'large';
  return `<li class="pslot is-filled">
    <button type="button" class="pslot__btn" data-slot="${key}" aria-label="${esc(label)}, ${esc(weekday(dayIso))}: ${esc(itemName(it))}. Change">
      <span class="pslot__k">${esc(label)}${big ? ' · Large' : ''}</span>
      <span class="pslot__img">${img(p.photo, { sizes: '64px' })}</span>
      <span class="pslot__name">${esc(itemName(it, { short: true }))}</span>
      <span class="pslot__n">${num(n.kcal)} kcal · ${Math.round(n.protein)}g P</span>
    </button>
    <button type="button" class="pslot__x" data-unslot="${key}" aria-label="Take ${esc(itemName(it))} off ${esc(weekday(dayIso))} ${esc(label.toLowerCase())}">×</button>
  </li>`;
}
function barHtml(v, target, label, unit) {
  const pct = target ? (v / target) * 100 : 0;
  const state = !v ? '' : pct > 110 ? 'is-over' : pct >= 90 ? 'is-on' : 'is-under';
  return `<div class="pbar ${state}"><p><b>${num(v)}${unit}</b> / ${num(target)}${unit} ${label}</p><span class="pbar__track" aria-hidden="true"><i style="width:${Math.min(100, pct).toFixed(1)}%"></i><em></em></span></div>`;
}
function renderPlanner(root) {
  const x = currentDrop(); const w = getWeek(); const T = targets();
  if (!x) { root.innerHTML = '<p class="basket__note">No drops are open for ordering right now. Please ring us.</p>'; return; }
  root.innerHTML = `<div class="pl-head" aria-hidden="true"><span></span>${P().slots.map((s) => `<span>${esc(s.label)}</span>`).join('')}<span>Day total</span></div>` + x.days.map((iso, i) => {
    const tot = dayTotals(w, i);
    return `<section class="pday" aria-labelledby="pd-${i}">
      <h3 class="pday__h" id="pd-${i}"><span>${fmt(iso, { weekday: 'short' })}</span><b>${fmt(iso, { day: 'numeric' })}</b><small>${fmt(iso, { month: 'short' })}</small><span class="sr-only">, ${esc(weekday(iso))}</span></h3>
      <ul class="pday__slots" role="list">${P().slots.map((s) => tileHtml(`${i}:${s.id}`, w.slots[`${i}:${s.id}`], s.label, iso)).join('')}</ul>
      <div class="pday__tot">${barHtml(tot.kcal, T.kcal, 'kcal', '')}${barHtml(tot.protein, T.protein, 'protein', 'g')}</div>
    </section>`;
  }).join('');
}
function renderExtras(root) {
  const w = getWeek();
  root.innerHTML = w.extras.length ? w.extras.map((e, i) => { const n = nutritionOf(e.pid, e.sel); return `<li class="extra">
      <span class="extra__img">${img(S.byId[e.pid].photo, { sizes: '56px' })}</span>
      <span class="extra__name"><b>${esc(itemName(e))}</b><small>${sizeOf(e.sel) === 'large' ? 'Large · ' : ''}${num(n.kcal)} kcal · ${Math.round(n.protein)}g protein</small></span>
      <span class="stepper"><button type="button" data-extra-dec="${i}" aria-label="One fewer ${esc(itemName(e))}">−</button><b aria-live="polite">${e.qty}</b><button type="button" data-extra-inc="${i}" aria-label="One more ${esc(itemName(e))}">+</button></span>
    </li>`; }).join('') : '<li class="extra extra--none">No extras.</li>';
}
function renderSummary(root) {
  const x = currentDrop(); const lines = Basket.getLines(); const ctx = Basket.getContext();
  const t = Basket.totals(lines, ctx, S.config.ordering); const items = weekItems();
  const by = (cat) => items.filter((it) => (S.byId[it.pid].categoryId === 'build' ? 'mains' : S.byId[it.pid].categoryId) === cat).length;
  const w = getWeek(); const T = targets();
  const days = x ? x.days.map((_, i) => dayTotals(w, i)).filter((d) => d.kcal) : [];
  const avg = days.length ? { kcal: days.reduce((a, d) => a + d.kcal, 0) / days.length, protein: days.reduce((a, d) => a + d.protein, 0) / days.length } : null;
  const tiers = S.config.ordering.multibuy.tiers;
  root.innerHTML = `
    <h2 class="wsum__h">Your week</h2>
    ${x ? `<p class="wsum__drop"><b>${esc(dayLong(x.iso))}</b>${ctx.mode === 'collection' ? `Collect ${range(x.drop.collect)}` : `Delivered ${range(x.drop.window)}`}<span>Order within ${leftText(x.left)}</span></p>` : ''}
    <p class="wsum__count"><b>${plural(by('mains'), 'main')}</b> · ${plural(by('breakfast'), 'breakfast')} · ${plural(by('snacks'), 'snack')}</p>
    <ol class="tiers" role="list" aria-label="Plan discount">${tiers.map((tr) => `<li class="${t.multibuyPercent === tr.percent ? 'is-on' : t.multibuyCount >= tr.min ? 'is-past' : ''}"><b>${tr.percent}%</b><span>${tr.min}+ mains</span></li>`).join('')}</ol>
    <p class="wsum__nudge">${t.toMultibuy ? `Add ${plural(t.toMultibuy.items, 'more main')} for ${t.toMultibuy.percent}% off.` : `You've got the top plan discount: ${t.multibuyPercent}% off.`}</p>
    ${avg ? `<dl class="wsum__avg"><div><dt>Average day</dt><dd>${num(avg.kcal)} kcal · ${Math.round(avg.protein)}g protein</dd></div><div><dt>Your targets${T.typical ? ' (typical)' : ''}</dt><dd>${num(T.kcal)} kcal · ${num(T.protein)}g protein</dd></div></dl>` : ''}
    <dl class="basket__totals">
      <div><dt>Subtotal</dt><dd>${money(t.subtotal)}</dd></div>
      ${t.multibuy ? `<div class="is-saving"><dt>Plan discount (${t.multibuyPercent}%)</dt><dd>−${money(t.multibuy)}</dd></div>` : ''}
      ${ctx.mode === 'delivery' ? `<div><dt>Delivery${ctx.zoneId || !t.delivery ? '' : ' from'}</dt><dd>${t.delivery ? money(t.delivery) : 'Free'}</dd></div>` : '<div><dt>Collection</dt><dd>Free</dd></div>'}
      <div class="basket__total"><dt>Total</dt><dd>${money(items.length ? t.total : 0)}</dd></div>
    </dl>
    ${t.toFreeDelivery > 0 && items.length ? `<p class="small muted">${money(t.toFreeDelivery)} more for free delivery.</p>` : ''}
    ${t.belowMinimum && items.length ? `<p class="basket__note basket__note--warn">Delivery orders start at ${money(t.minimum)}.</p>` : ''}
    ${items.length ? '<a class="btn btn--primary btn--block" href="checkout.html">Checkout</a>' : '<p class="small muted">Add meals to the days, start from a plan, or build your own below.</p>'}`;
}

/* ---------- the meal picker for a slot or an extra ---------- */
function openPick(key) {
  const dlg = $('[data-pick-dialog]'); const isExtra = key === 'extra';
  const [i, sid] = isExtra ? [null, null] : key.split(':');
  const slot = P().slots.find((s) => s.id === sid);
  const cats = isExtra ? ['mains', 'breakfast', 'snacks'] : [slot.cat];
  const x = currentDrop();
  let filter = 'all'; let size = 'regular';
  const current = isExtra ? null : getWeek().slots[key];
  if (current) size = sizeOf(current.sel);
  const T = targets();
  const paint = () => {
    const w = getWeek();
    let share = null;
    if (!isExtra) {
      const used = dayTotals(w, Number(i), { skip: key });
      const empty = P().slots.filter((s) => s.id === sid || !w.slots[`${i}:${s.id}`]).length;
      share = Math.max(0, (T.kcal - used.kcal) / empty);
    }
    let list = S.menu.products.filter((p) => cats.includes(p.categoryId)).map((p) => ({ p, sel: sizeSel(p, size), n: nutritionOf(p.id, sizeSel(p, size)) }));
    if (filter === 'hp') list = list.filter((r) => highProtein(r.n));
    if (filter === 'vegan') list = list.filter((r) => dietOf(r.p.id).includes('vegan'));
    if (filter === 'light') list = list.filter((r) => r.n.kcal < 500);
    if (share != null) list.sort((a, b) => Math.abs(a.n.kcal - share) - Math.abs(b.n.kcal - share));
    const best = share != null ? new Set(list.slice(0, 3).map((r) => r.p.id)) : new Set();
    $('[data-pick-title]', dlg).textContent = isExtra ? 'Add an extra' : `${slot.label} · ${weekday(x.days[i])}`;
    $('[data-pick-body]', dlg).innerHTML = `
      ${current ? `<p class="pick__now">Now: <b>${esc(itemName(current))}</b> <button type="button" class="link-btn" data-pick-remove>Take it off</button></p>` : ''}
      ${share != null ? `<p class="small muted">About ${num(share)} kcal fits what's left of your ${num(T.kcal)} kcal${T.typical ? ' (typical target)' : ''}. Best fits first.</p>` : ''}
      <div class="pick__tools">
        <div class="chips chips--radio" role="radiogroup" aria-label="Show">${[['all', 'All'], ['hp', 'High protein'], ['light', 'Under 500 kcal'], ['vegan', 'Vegan']].map(([v, l]) => `<label><input type="radio" name="pick-f" value="${v}" ${v === filter ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
        ${cats.includes('mains') ? `<div class="sz" role="radiogroup" aria-label="Portion">${['regular', 'large'].map((v) => `<label><input type="radio" name="pick-size" value="${v}" ${v === size ? 'checked' : ''}><span>${v === 'large' ? 'Large +£1.75' : 'Regular'}</span></label>`).join('')}</div>` : ''}
      </div>
      <ul class="pick" role="list">${list.map((r) => `<li><button type="button" class="pick__row" data-pick="${esc(r.p.id)}">
          <span class="pick__img">${img(r.p.photo, { sizes: '72px' })}</span>
          <span class="pick__name"><b>${esc(r.p.name)}</b><small>${num(r.n.kcal)} kcal · ${Math.round(r.n.protein)}g protein · ${money(priceOf(r.p.id, r.sel))}</small></span>
          ${best.has(r.p.id) ? '<span class="tag tag--fit">Fits your day</span>' : ''}
        </button></li>`).join('') || '<li class="muted">Nothing matches. Try another filter.</li>'}</ul>
      ${cats.includes('mains') ? '<p class="small"><a class="link" href="order.html#build" data-pick-build>Or build your own meal →</a></p>' : ''}`;
  };
  paint();
  dlg.onchange = (e) => {
    if (e.target.name === 'pick-f') filter = e.target.value;
    if (e.target.name === 'pick-size') size = e.target.value;
    paint(); $(`input[name="${e.target.name}"][value="${e.target.value}"]`, dlg)?.focus();
  };
  dlg.onclick = (e) => {
    if (e.target === dlg || e.target.closest('[data-sheet-close]') || e.target.closest('[data-pick-build]')) { dlg.close(); return; }
    const w = clone(getWeek());
    if (e.target.closest('[data-pick-remove]')) { delete w.slots[key]; saveWeek(w); dlg.close(); refocus(key); return; }
    const b = e.target.closest('[data-pick]'); if (!b) return;
    const p = S.byId[b.dataset.pick]; const sel = sizeSel(p, size);
    if (x) w.drop = x.iso;
    if (isExtra) { const ex = w.extras.find((y) => itemKey(y) === itemKey({ pid: p.id, sel })); if (ex) ex.qty++; else w.extras.push({ pid: p.id, sel, qty: 1 }); }
    else w.slots[key] = { pid: p.id, sel };
    saveWeek(w); dlg.close(); refocus(isExtra ? null : key);
    toast(isExtra ? `Added to your extras: ${p.name}` : `${weekday(x.days[i])} ${slot.label.toLowerCase()}: ${p.name}`);
  };
  if (!dlg.open) dlg.showModal();
}
const refocus = (key) => requestAnimationFrame(() => (key ? $(`[data-slot="${key}"]`) : $('[data-add-extra]'))?.focus());

/** Fills empty slots for each day with the meals that bring the day closest to the targets (greedy, no repeats in a day). */
function fillWeek() {
  const x = currentDrop(); if (!x) return;
  const w = clone(getWeek()); w.drop = x.iso; const T = targets();
  let filled = 0;
  // Small slots first (breakfast, snack), so the mains can take up what's left, in a large size if that fits better.
  const order = [...P().slots].sort((a, b) => (a.cat === 'mains') - (b.cat === 'mains'));
  x.days.forEach((_, i) => {
    for (const s of order) {
      const key = `${i}:${s.id}`; if (w.slots[key]) continue;
      const used = dayTotals(w, i);
      const empty = P().slots.filter((y) => !w.slots[`${i}:${y.id}`]).length;
      const share = Math.max(0, (T.kcal - used.kcal) / empty);
      const pShare = Math.max(0, (T.protein - used.protein) / empty);
      const taken = new Set(P().slots.map((y) => w.slots[`${i}:${y.id}`]?.pid));
      const usedWeek = weekItems(w).reduce((m, it) => m.set(it.pid, (m.get(it.pid) || 0) + 1), new Map());
      const opts = S.menu.products.filter((p) => p.categoryId === s.cat && !taken.has(p.id)).flatMap((p) => (p.categoryId === 'mains' ? ['regular', 'large'] : ['regular']).map((sz) => ({ p, sel: sizeSel(p, sz), n: nutritionOf(p.id, sizeSel(p, sz)) })));
      const score = (r) => Math.abs(r.n.kcal - share) / Math.max(share, 1) + Math.abs(r.n.protein - pShare) / Math.max(pShare, 1) * 0.6 + (usedWeek.get(r.p.id) || 0) * 0.35;
      const best = opts.sort((a, b) => score(a) - score(b))[0];
      if (best) { w.slots[key] = { pid: best.p.id, sel: best.sel }; filled++; }
    }
  });
  saveWeek(w);
  toast(filled ? `Filled ${plural(filled, 'slot')} to fit ${num(T.kcal)} kcal and ${num(T.protein)}g protein a day` : 'Every slot already has something in it');
}

/* =========================================================================
   Build your own
   ========================================================================= */
function builderDefault() {
  const p = S.byId['build-your-own'];
  return Object.fromEntries(p.modifierGroups.filter((g) => g.options.some((o) => o.default)).map((g) => [g.id, Object.fromEntries(g.options.filter((o) => o.default).map((o) => [o.id, 1]))]));
}
function renderBuilder(root) {
  const p = S.byId['build-your-own'];
  let sel = builderDefault();
  const optNote = (g, o) => {
    const n = withEnergy({ ...zeroN(), ...o.n });
    if (g.id === 'protein') return `${grams(o.n.protein)}g protein`;
    if (g.id === 'carb') return `${grams(o.n.carbs)}g carbs`;
    if (g.id === 'extra') return `+${money(o.price)}`;
    return `${num(n.kcal)} kcal`;
  };
  root.innerHTML = `<form class="builder__form" data-builder-form novalidate>${p.modifierGroups.map((g) => `
      <fieldset class="bgroup">
        <legend class="bgroup__h">${esc(g.name)} <small>${g.maxSelections === 1 ? 'choose one' : g.required ? `choose 1 or ${g.maxSelections}` : `optional, up to ${g.maxSelections}`}</small></legend>
        <div class="bopts">${g.options.map((o) => `<label class="bopt"><input type="${g.maxSelections === 1 ? 'radio' : 'checkbox'}" name="${g.id}" value="${o.id}" ${sel[g.id]?.[o.id] ? 'checked' : ''}><span><b>${esc(o.name)}</b><small>${optNote(g, o)}${o.price && g.id !== 'extra' ? ` · +${money(o.price)}` : ''}</small></span></label>`).join('')}</div>
      </fieldset>`).join('')}</form>
    <div class="builder__card" data-builder-card aria-live="polite"></div>`;
  const form = $('[data-builder-form]', root); const card = $('[data-builder-card]', root);
  const paint = () => {
    const v = Basket.validateSelections(p, sel);
    const n = nutritionOf(p.id, sel); const al = allergensOf(p.id, sel);
    const parts = p.modifierGroups.filter((g) => g.id !== 'extra').flatMap((g) => chosen(g, sel).map((o) => o.name));
    const extras = chosen(group(p, 'extra'), sel).map((o) => o.name);
    card.innerHTML = `
      <p class="eyebrow">Your meal</p>
      <h3 class="builder__name">${esc(parts.join(', ') || 'Choose your meal')}</h3>
      ${extras.length ? `<p class="small">${esc(extras.join(' · '))}</p>` : ''}
      ${macroHtml(n, { big: true })}
      ${fopHtml(n)}
      <p class="small"><strong>Allergens:</strong> ${al.length ? al.map((a) => esc(S.menu.allergenKeys[a])).join(', ') : 'none of the 14'}${dietOf(p.id, sel).includes('vegan') ? ' · Vegan' : ''}</p>
      ${v.ok ? '' : `<p class="field__error">${esc(Object.values(v.errors)[0])} for the veg.</p>`}
      <p class="builder__buy"><b>${money(priceOf(p.id, sel))}</b><button type="button" class="btn btn--primary" data-builder-add ${v.ok ? '' : 'disabled'}>Add to my week</button></p>`;
    // At most two veg: the rest wait until one is unticked.
    const vegMax = group(p, 'veg').maxSelections; const vegOn = Object.keys(sel.veg || {}).length;
    $$('input[name="veg"]', form).forEach((i) => { i.disabled = !i.checked && vegOn >= vegMax; });
    const exMax = group(p, 'extra').maxSelections; const exOn = Object.keys(sel.extra || {}).length;
    $$('input[name="extra"]', form).forEach((i) => { i.disabled = !i.checked && exOn >= exMax; });
  };
  form.addEventListener('change', () => {
    sel = {};
    for (const g of p.modifierGroups) {
      const on = $$(`input[name="${g.id}"]:checked`, form).map((i) => i.value);
      if (on.length) sel[g.id] = Object.fromEntries(g.options.filter((o) => on.includes(o.id)).map((o) => [o.id, 1]));
    }
    paint();
  });
  card.addEventListener('click', (e) => { if (e.target.closest('[data-builder-add]')) addToWeek(p.id, sel); });
  paint();
}

/* =========================================================================
   Plans
   ========================================================================= */
const PER_DAY = { 2: ['lunch', 'dinner'], 3: ['breakfast', 'lunch', 'dinner'], 4: ['breakfast', 'lunch', 'dinner', 'snack'] };
function planSlots(plan, perDay) {
  const slots = {};
  for (let i = 0; i < 5; i++) for (const sid of PER_DAY[perDay]) { const p = S.byId[plan.rotation[sid][i]]; if (p) slots[`${i}:${sid}`] = { pid: p.id, sel: p.categoryId === 'mains' ? sizeSel(p, plan.size) : {} }; }
  return slots;
}
function planStats(slots) {
  const items = Object.values(slots);
  const lines = items.map((it) => ({ productId: it.pid, unitPrice: priceOf(it.pid, it.sel), qty: 1 }));
  const t = Basket.totals(lines, { mode: 'collection' }, S.config.ordering);
  const n = withEnergy(items.reduce((a, it) => addN(a, nutritionOf(it.pid, it.sel)), zeroN()));
  return { count: items.length, kcal: n.kcal / 5, protein: n.protein / 5, total: t.subtotal - t.multibuy, perDay: (t.subtotal - t.multibuy) / 5, percent: t.multibuyPercent, subtotal: t.subtotal };
}
function planCard(plan, { pick = false, checked = false } = {}) {
  const st = planStats(planSlots(plan, plan.perDay));
  const inner = `${plan.popular ? '<span class="plan__flag">Most popular</span>' : ''}
    <span class="plan__name">${esc(plan.name)}</span>
    <span class="plan__goal">${esc(plan.goal)}</span>
    <span class="plan__kcal"><b>${num(round10(st.kcal))}</b> kcal a day</span>
    <span class="plan__p"><b>${Math.round(st.protein)}g</b> protein a day</span>
    <span class="plan__price"><b>${money(st.perDay)}</b> a day, four items</span>`;
  return pick
    ? `<label class="plan plan--pick"><input type="radio" name="plan" value="${esc(plan.id)}" ${checked ? 'checked' : ''}>${inner}</label>`
    : `<a class="plan" href="plans.html?plan=${esc(plan.id)}">${inner}<span class="plan__go">Choose ${esc(plan.name)} →</span></a>`;
}
function weekGridHtml(slots, dropIso) {
  const days = Array.from({ length: 5 }, (_, i) => Data.addDays(dropIso, i));
  return days.map((iso, i) => {
    const items = P().slots.map((s) => [s, slots[`${i}:${s.id}`]]).filter(([, it]) => it && S.byId[it.pid]);
    const n = withEnergy(items.reduce((a, [, it]) => addN(a, nutritionOf(it.pid, it.sel)), zeroN()));
    return `<div class="wgrid__day"><p class="wgrid__h">${esc(fmt(iso, { weekday: 'short', day: 'numeric', month: 'short' }))}</p>
      <ul role="list">${items.map(([s, it]) => `<li><span>${esc(s.label)}${sizeOf(it.sel) === 'large' ? ' · L' : ''}</span>${esc(itemName(it))}</li>`).join('')}</ul>
      <p class="wgrid__t"><b>${num(n.kcal)}</b> kcal · <b>${Math.round(n.protein)}g</b> P</p></div>`;
  }).join('');
}

/* =========================================================================
   Shared page pieces
   ========================================================================= */
function dropCards(root) {
  const list = drops(6);
  const sun = list.find((x) => x.drop.id === 'sun'); const wed = list.find((x) => x.drop.id === 'wed');
  const soon = P().blackout.find((b) => daysFrom(b) >= 0 && daysFrom(b) <= 21);
  root.innerHTML = [sun, wed].filter(Boolean).sort((a, b) => a.k - b.k).map((x) => `<article class="dropc">
      <p class="dropc__k">${esc(x.drop.name)} drop</p>
      <p class="dropc__d">${esc(dayLong(x.iso))}</p>
      <p class="dropc__w">Delivered ${range(x.drop.window)} · collect ${range(x.drop.collect)}</p>
      <p class="dropc__cut">Order by ${esc(cutText(x))}<b>${leftText(x.left)} left</b></p>
    </article>`).join('') + (soon ? `<p class="dropc__note">${esc(P().blackoutNote)}</p>` : '');
}
function initPostcodeForms() {
  $$('[data-pc-form]').forEach((form) => {
    const out = form.parentElement.querySelector('[data-pc-out]');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await Data.checkDeliveryPostcode(form.postcode.value);
      if (res.ok) {
        Basket.setContext({ mode: 'delivery', ...Basket.deliveryContext(res) });
        form.postcode.value = res.postcode;
        out.className = 'pcform__out is-ok';
        out.textContent = `Yes, we deliver to ${res.postcode}: ${res.zone.label}. ${money(res.zone.fee)} a drop, free over ${money(S.config.ordering.freeDeliveryOver)}, minimum order ${money(res.zone.minOrder)}.`;
      } else {
        out.className = 'pcform__out is-no';
        out.textContent = res.reason === 'invalid' ? `Enter a full UK postcode, for example ${S.config.ordering.postcodeExample}.` : `${res.postcode} is outside our van routes for now. ${S.content.delivery.notCovered}`;
      }
    });
  });
}
function weekline(root) {
  root.innerHTML = S.content.week.map((s) => `<li class="wl"><p class="wl__day">${esc(s.day)}</p>${s.time ? `<p class="wl__time">${esc(s.time)}</p>` : '<p class="wl__time">&nbsp;</p>'}<h3 class="wl__t">${esc(s.title)}</h3><p>${esc(s.body)}</p></li>`).join('');
}
const reviewsHtml = (list) => list.map((r) => `<figure class="review"><p class="review__stars" aria-label="${r.stars} out of 5">${'★'.repeat(r.stars)}${'☆'.repeat(5 - r.stars)}</p><blockquote><p>${esc(r.quote)}</p></blockquote><figcaption>${esc(r.name)} · ${esc(r.plan)} plan</figcaption></figure>`).join('');
const factsHtml = (list) => list.map((f) => `<li><strong>${esc(f.title)}</strong><p>${esc(f.body)}</p></li>`).join('');
function targetsCard(root) {
  const T = targets();
  root.innerHTML = `<div><dt>Calories</dt><dd>${num(T.kcal)}<small>kcal a day</small></dd></div><div><dt>Protein</dt><dd>${num(T.protein)}<small>g a day</small></dd></div><div><dt>Carbs</dt><dd>${num(T.carbs)}<small>g a day</small></dd></div><div><dt>Fat</dt><dd>${num(T.fat)}<small>g a day</small></dd></div>
    <p class="targets-card__note">${T.typical ? 'Typical targets for an active adult. Work out yours to plan against your own.' : 'Your saved targets, kept on this device only.'}</p>`;
}

/* =========================================================================
   Pages
   ========================================================================= */
const PAGES = {
  index({ menu, content }) {
    // The hero label: pick a meal, see its front-of-pack label.
    const heroIds = ['chicken-katsu', 'beef-chilli', 'red-lentil-dahl'];
    const heroShort = { 'chicken-katsu': 'Katsu', 'beef-chilli': 'Beef chilli', 'red-lentil-dahl': 'Lentil dahl' };
    const hero = $('[data-hero-label]'); let cur = heroIds[0];
    const paintHero = () => {
      const p = S.byId[cur]; const n = nutritionOf(cur, defaultSel(p));
      hero.innerHTML = `<div class="fopc">
        <div class="fopc__top"><p class="fopc__meal">${esc(p.name)}</p><p class="fopc__p"><b>${Math.round(n.protein)}g</b> protein</p></div>
        ${fopHtml(n, { big: true })}
        <div class="fopc__pick" role="group" aria-label="Show the label for">${heroIds.map((id) => `<button type="button" aria-pressed="${id === cur}" data-hero="${id}">${esc(heroShort[id])}</button>`).join('')}</div>
      </div>`;
    };
    hero.addEventListener('click', (e) => { const b = e.target.closest('[data-hero]'); if (!b) return; cur = b.dataset.hero; paintHero(); $(`[data-hero="${cur}"]`, hero).focus(); });
    paintHero();
    const list = drops(3);
    const sun = list[0]; const next = list[1];
    $('[data-menu-week]').textContent = sun ? `For the ${dayShort(sun.iso).replace(/^\w+ /, '')}${next ? ` and ${dayShort(next.iso).replace(/^\w+ /, '')}` : ''} drops` : 'This week';
    const mains = menu.products.filter((p) => p.categoryId !== 'build');
    $('[data-menu-count]').textContent = `All ${mains.length} on the menu →`;
    const featured = [...mains.filter((p) => p.featured), ...mains.filter((p) => !p.featured)].slice(0, 8);
    mountCards($('[data-featured]'), featured);
    weekline($('[data-weekline]'));
    $('[data-plans-mini]').innerHTML = content.plans.map((pl) => planCard(pl)).join('');
    $('[data-plans-foot]').textContent = 'Calories and protein are averages from our meals only, before anything else you eat. Prices include the plan discount; delivery is extra.';
    const tc = $('[data-targets-card]'); targetsCard(tc); painters.add(() => targetsCard(tc));
    $('[data-reviews]').innerHTML = reviewsHtml(content.reviews.slice(0, 3));
    const dc = $('[data-drop-cards]'); dropCards(dc); setInterval(() => dropCards(dc), 30000);
    initPostcodeForms();
  },

  menu({ menu }) {
    const url = new URL(location.href);
    const state = { type: url.searchParams.get('type') || 'all', f: new Set((url.searchParams.get('f') || '').split(',').filter(Boolean)), sort: url.searchParams.get('sort') || 'default' };
    const TYPES = [['all', 'Everything'], ['mains', 'Mains'], ['breakfast', 'Breakfasts'], ['snacks', 'Snacks']];
    const FILTERS = [['hp', 'High protein'], ['light', 'Under 500 kcal'], ['vegan', 'Vegan'], ['veg', 'Vegetarian'], ['nogluten', 'No gluten'], ['nomilk', 'No milk']];
    const all = menu.products.filter((p) => p.categoryId !== 'build').map((p) => ({ p, n: nutritionOf(p.id, defaultSel(p)) }));
    const tabs = $('[data-menu-tabs]'); const filters = $('[data-menu-filters]');
    filters.insertAdjacentHTML('beforeend', FILTERS.map(([v, l]) => `<label><input type="checkbox" value="${v}" ${state.f.has(v) ? 'checked' : ''}><span>${l}</span></label>`).join(''));
    const grid = $('[data-menu-grid]');
    const pass = ({ p, n }) => [...state.f].every((f) => ({ hp: highProtein(n), light: n.kcal < 500, vegan: p.dietary.includes('vegan'), veg: p.dietary.includes('vegetarian'), nogluten: !p.allergens.includes('gluten'), nomilk: !p.allergens.includes('milk') })[f]);
    const paint = () => {
      tabs.innerHTML = TYPES.map(([v, l]) => `<button type="button" aria-pressed="${state.type === v}" data-type="${v}">${l} <small>${all.filter((r) => v === 'all' || r.p.categoryId === v).length}</small></button>`).join('');
      let rows = all.filter((r) => (state.type === 'all' || r.p.categoryId === state.type) && pass(r));
      const sorts = { protein: (a, b) => b.n.protein - a.n.protein, kcal: (a, b) => a.n.kcal - b.n.kcal, ppp: (a, b) => b.n.protein / b.p.price - a.n.protein / a.p.price, price: (a, b) => a.p.price - b.p.price };
      if (sorts[state.sort]) rows = [...rows].sort(sorts[state.sort]);
      mountCards(grid, rows.map((r) => r.p));
      $('[data-menu-empty]').hidden = rows.length > 0;
      $('[data-menu-count]').textContent = `${plural(rows.length, 'item')}`;
      $('[data-menu-sort]').value = state.sort;
      const q = new URLSearchParams();
      if (state.type !== 'all') q.set('type', state.type);
      if (state.f.size) q.set('f', [...state.f].join(','));
      if (state.sort !== 'default') q.set('sort', state.sort);
      history.replaceState(null, '', `${location.pathname}${q.size ? `?${q}` : ''}`);
    };
    tabs.addEventListener('click', (e) => { const b = e.target.closest('[data-type]'); if (!b) return; state.type = b.dataset.type; paint(); $(`[data-type="${state.type}"]`, tabs).focus(); });
    filters.addEventListener('change', (e) => { e.target.checked ? state.f.add(e.target.value) : state.f.delete(e.target.value); paint(); });
    $('[data-menu-sort]').addEventListener('change', (e) => { state.sort = e.target.value; paint(); });
    $('[data-menu-clear]').addEventListener('click', () => { state.f.clear(); state.type = 'all'; $$('input', filters).forEach((i) => { i.checked = false; }); paint(); });
    const x = drops(2);
    $('[data-menu-lede]').textContent = `${plural(all.filter((r) => r.p.categoryId === 'mains').length, 'main')}, ${plural(all.filter((r) => r.p.categoryId === 'breakfast').length, 'breakfast')} and ${plural(all.filter((r) => r.p.categoryId === 'snacks').length, 'snack')}${x.length ? ` for the ${x.map((d) => dayShort(d.iso)).join(' and ')} drops` : ''}. Every label is per pack.`;
    paint();
  },

  order() {
    const list = $('[data-drop-list]');
    const paintDrops = () => {
      const all = drops(4); const cur = currentDrop();
      list.innerHTML = all.map((x) => `<label class="dropopt"><input type="radio" name="drop" value="${x.iso}" ${cur && x.iso === cur.iso ? 'checked' : ''}>
        <span><b>${esc(dayLong(x.iso))}</b><small>${esc(x.drop.name === 'Sunday' ? 'Morning' : 'Evening')}, ${range(x.drop.window)}</small><small class="dropopt__cut">Order within ${leftText(x.left)}</small></span></label>`).join('');
      const soon = P().blackout.find((b) => daysFrom(b) >= 0 && daysFrom(b) <= 21);
      $('[data-drop-note]').textContent = `Meals keep five days, so each drop covers the five days from when it arrives.${soon ? ` ${P().blackoutNote}` : ''}`;
    };
    list.addEventListener('change', (e) => {
      if (e.target.name !== 'drop') return;
      const w = clone(getWeek()); w.drop = e.target.value; saveWeek(w);
      $(`input[name="drop"][value="${e.target.value}"]`, list)?.focus();
    });
    const planner = $('[data-planner]'); const extras = $('[data-extras]'); const sum = $('[data-week-summary]');
    const line = $('[data-target-line]');
    const paintLine = () => { const T = targets(); line.innerHTML = `Daily targets: <b>${num(T.kcal)} kcal</b> · <b>${num(T.protein)}g protein</b>${T.typical ? ' <span class="muted">(typical)</span>' : ''} · <a class="link" href="nutrition.html#calculator">${T.typical ? 'Work out yours' : 'Change'}</a>`; };
    const paint = () => { paintDrops(); renderPlanner(planner); renderExtras(extras); renderSummary(sum); paintLine(); };
    painters.add(paint); paint();
    setInterval(() => { paintDrops(); renderSummary(sum); }, 60000);
    planner.addEventListener('click', (e) => {
      const x = e.target.closest('[data-unslot]');
      if (x) { const w = clone(getWeek()); const key = x.dataset.unslot; delete w.slots[key]; saveWeek(w); refocus(key); return; }
      const s = e.target.closest('[data-slot]'); if (s) openPick(s.dataset.slot);
    });
    extras.addEventListener('click', (e) => {
      const inc = e.target.closest('[data-extra-inc]'); const dec = e.target.closest('[data-extra-dec]');
      if (!inc && !dec) return;
      const w = clone(getWeek()); const i = Number((inc || dec).dataset[inc ? 'extraInc' : 'extraDec']);
      w.extras[i].qty += inc ? 1 : -1;
      if (w.extras[i].qty <= 0) w.extras.splice(i, 1);
      saveWeek(w);
      requestAnimationFrame(() => $(`[data-extra-${inc ? 'inc' : 'dec'}="${i}"]`)?.focus());
    });
    $('[data-add-extra]').addEventListener('click', () => openPick('extra'));
    $('[data-fill]').addEventListener('click', fillWeek);
    $('[data-clear-week]').addEventListener('click', () => {
      if (!weekItems().length) return;
      const w = clone(getWeek()); const before = clone(w); w.slots = {}; w.extras = []; saveWeek(w);
      toast('Week cleared');
      const t = $('[data-toast]'); t.insertAdjacentHTML('beforeend', ' <button type="button" class="link-btn" data-undo>Undo</button>');
      $('[data-undo]', t)?.addEventListener('click', () => { saveWeek(before); t.hidden = true; }, { once: true });
    });
    renderBuilder($('[data-builder]'));
    if (location.hash === '#build') requestAnimationFrame(() => $('#build').scrollIntoView());
  },

  plans({ content }) {
    const url = new URL(location.href);
    let plan = content.plans.find((p) => p.id === url.searchParams.get('plan')) || content.plans.find((p) => p.popular);
    let perDay = plan.perDay; let dropIso = (currentDrop() || {}).iso;
    const cards = $('[data-plan-cards]');
    const paintCards = () => { cards.innerHTML = content.plans.map((p) => planCard(p, { pick: true, checked: p.id === plan.id })).join(''); };
    const cfg = $('[data-plan-config]');
    const paint = () => {
      const all = drops(3);
      if (!all.some((x) => x.iso === dropIso)) dropIso = all[0]?.iso;
      $('[data-cfg-title]', cfg).textContent = `${plan.name}: ${plan.goal.toLowerCase()}`;
      $('[data-cfg-goal]', cfg).textContent = plan.blurb;
      $('[data-cfg-per]', cfg).innerHTML = [[2, 'Lunch & dinner'], [3, '+ breakfast'], [4, '+ breakfast & snack']].map(([v, l]) => `<label><input type="radio" name="per" value="${v}" ${v === perDay ? 'checked' : ''}><span>${l}</span></label>`).join('');
      $('[data-cfg-drop]', cfg).innerHTML = all.map((x) => `<label><input type="radio" name="cdrop" value="${x.iso}" ${x.iso === dropIso ? 'checked' : ''}><span>${esc(dayShort(x.iso))}</span></label>`).join('');
      const slots = planSlots(plan, perDay); const st = planStats(slots);
      $('[data-cfg-total]', cfg).innerHTML = `<dl class="basket__totals">
          <div><dt>${plural(st.count, 'item')} over five days</dt><dd>${money(st.subtotal)}</dd></div>
          ${st.percent ? `<div class="is-saving"><dt>Plan discount (${st.percent}%)</dt><dd>−${money(st.subtotal - st.total)}</dd></div>` : ''}
          <div class="basket__total"><dt>Five days</dt><dd>${money(st.total)}</dd></div>
        </dl>
        <p class="pcfg__per"><b>${money(st.perDay)}</b> a day · about <b>${num(round10(st.kcal))} kcal</b> and <b>${Math.round(st.protein)}g protein</b> a day from us. Delivery from ${money(S.config.ordering.deliveryFee)}, free over ${money(S.config.ordering.freeDeliveryOver)}.</p>`;
      $('[data-cfg-grid]', cfg).innerHTML = dropIso ? weekGridHtml(slots, dropIso) : '';
      const rep = $('input[name="repeat"]:checked', cfg).value;
      const x = all.find((d) => d.iso === dropIso);
      $('[data-cfg-repeat-note]', cfg).textContent = rep === 'weekly' && x ? `Every ${x.drop.name}, refilled from that week's menu. Skip or pause before any cut-off.` : 'One drop. Nothing repeats.';
    };
    cards.addEventListener('change', (e) => { plan = content.plans.find((p) => p.id === e.target.value); perDay = plan.perDay; paint(); history.replaceState(null, '', `?plan=${plan.id}`); });
    cfg.addEventListener('change', (e) => {
      if (e.target.name === 'per') perDay = Number(e.target.value);
      if (e.target.name === 'cdrop') dropIso = e.target.value;
      const keep = `input[name="${e.target.name}"][value="${e.target.value}"]`;
      paint(); $(keep, cfg)?.focus();
    });
    $('[data-cfg-start]', cfg).addEventListener('click', () => {
      const hadItems = weekItems().length;
      saveWeek({ drop: dropIso, slots: planSlots(plan, perDay), extras: [], repeat: $('input[name="repeat"]:checked', cfg).value === 'weekly' });
      sessionStorage.setItem('fk:flash', `${plan.name} plan is in your week${hadItems ? ', replacing what was there' : ''}. Swap anything you like.`);
      location.href = 'order.html';
    });
    paintCards(); paint();
  },

  nutrition({ menu, content }) {
    // ---- the target calculator (Mifflin-St Jeor); only the resulting numbers are ever saved
    const form = $('[data-calc]'); const out = $('[data-calc-out]'); const C = content.calculator;
    let goal = (savedTargets()?.goal) || 'maintain';
    $('[data-calc-goals]').innerHTML = C.goals.map((g) => `<label><input type="radio" name="goal" value="${g.id}" ${g.id === goal ? 'checked' : ''}><span>${esc(g.label)}</span></label>`).join('');
    const act = $('[data-calc-activity]');
    act.innerHTML = C.activity.map((a) => `<option value="${a.id}" ${a.id === 'moderate' ? 'selected' : ''}>${esc(a.label)}</option>`).join('');
    let result = null;
    const calc = () => {
      const age = Number(form.age.value); const h = Number(form.height.value); const kg = Number(form.weight.value);
      const a = C.activity.find((x) => x.id === act.value); const g = C.goals.find((x) => x.id === form.goal.value);
      $('[data-calc-hint]').textContent = a.hint;
      const bad = [[age, 18, 90, 'an age from 18 to 90'], [h, 130, 220, 'a height from 130 to 220cm'], [kg, 35, 200, 'a weight from 35 to 200kg']].find(([v, lo, hi]) => !(v >= lo && v <= hi));
      if (bad) { result = null; out.innerHTML = `<p class="basket__note">Enter ${bad[3]} to see your targets.</p>`; return; }
      const bmr = 10 * kg + 6.25 * h - 5 * age + (form.sex.value === 'm' ? 5 : -161);
      const kcal = round10(bmr * a.factor * (1 + g.adjust));
      const protein = Math.round(kg * g.proteinPerKg); const fat = Math.round((kcal * g.fatShare) / 9);
      const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
      result = { kcal, protein, carbs, fat, goal: g.id };
      const plan = content.plans.find((p) => p.id === g.plan); const st = planStats(planSlots(plan, plan.perDay));
      const share = (v, f) => `${Math.round(((v * f) / kcal) * 100)}%`;
      const saved = savedTargets();
      out.innerHTML = `<p class="calc__k">Your daily target</p>
        <p class="calc__kcal"><b>${num(kcal)}</b> kcal</p>
        <ul class="calc__macros" role="list">
          <li><span>Protein</span><b>${protein}g</b><small>${share(protein, 4)} · ${g.proteinPerKg}g per kg</small></li>
          <li><span>Carbs</span><b>${carbs}g</b><small>${share(carbs, 4)}</small></li>
          <li><span>Fat</span><b>${fat}g</b><small>${share(fat, 9)}</small></li>
        </ul>
        <p class="calc__plan">The <a class="link" href="plans.html?plan=${plan.id}">${esc(plan.name)} plan</a> gives you about ${num(round10(st.kcal))} kcal and ${Math.round(st.protein)}g protein a day from four items, leaving ${num(Math.max(0, kcal - st.kcal))} kcal for everything else.</p>
        <p class="calc__save"><button type="button" class="btn btn--primary" data-calc-save>${saved && saved.kcal === kcal && saved.protein === protein ? 'Saved as my targets' : 'Use these in my week'}</button>${saved ? ' <button type="button" class="link-btn" data-calc-clear>Forget my targets</button>' : ''}</p>
        <p class="small muted">Only these four numbers are kept, on this device. Your age, height and weight are never saved or sent.</p>`;
    };
    form.addEventListener('input', calc); form.addEventListener('change', calc);
    out.addEventListener('click', (e) => {
      if (e.target.closest('[data-calc-save]') && result) { localStorage.setItem(TK(), JSON.stringify(result)); toast(`Targets saved: ${num(result.kcal)} kcal and ${result.protein}g protein a day`); calc(); paintAll(); }
      if (e.target.closest('[data-calc-clear]')) { localStorage.removeItem(TK()); toast('Targets forgotten'); calc(); paintAll(); }
    });
    calc();

    // ---- reading the label
    const L = content.labels;
    $('[data-label-intro]').textContent = L.intro;
    const rows = [['fat', 'Fat'], ['saturates', 'Saturates'], ['sugars', 'Sugars'], ['salt', 'Salt']];
    $('[data-thresholds]').innerHTML = `<table class="ttable"><caption class="sr-only">Traffic-light thresholds per 100g</caption><thead><tr><th scope="col">Per 100g</th><th scope="col" class="is-low">Low</th><th scope="col" class="is-med">Medium</th><th scope="col" class="is-high">High</th></tr></thead><tbody>${rows.map(([k, l]) => { const [lo, hi, por] = L.thresholds[k]; return `<tr><th scope="row">${l}</th><td>${lo}g or less</td><td>${lo}–${hi}g</td><td>over ${hi}g, or ${por}g a pack</td></tr>`; }).join('')}</tbody></table>`;
    $('[data-threshold-note]').textContent = L.thresholdNote;
    const demo = S.byId['chicken-katsu']; const dn = nutritionOf(demo.id, defaultSel(demo));
    $('[data-label-demo]').innerHTML = `<p class="labels__meal">${esc(demo.name)}</p>${fopHtml(dn, { big: true })}
      <ol class="anno" role="list">
        <li><b>Per pack.</b> Everything is for the whole tray, so there's no maths.</li>
        <li><b>Energy</b> in kilojoules and kilocalories. No colour: it's there to compare.</li>
        <li><b>Colours</b> say whether that nutrient is low, medium or high per 100g.</li>
        <li><b>The percentage</b> is the share of an adult's reference intake for a day: 2,000kcal, 70g fat, 20g saturates, 90g sugars and 6g salt.</li>
      </ol>`;

    // ---- every meal, sortable
    const COLS = [['name', 'Meal'], ['kcal', 'kcal'], ['protein', 'Protein'], ['carbs', 'Carbs'], ['sugars', 'Sugars'], ['fat', 'Fat'], ['saturates', 'Sat fat'], ['fibre', 'Fibre'], ['salt', 'Salt'], ['price', 'Price']];
    const all = menu.products.filter((p) => p.categoryId !== 'build').map((p) => ({ p, n: nutritionOf(p.id, defaultSel(p)) }));
    const st = { type: 'mains', key: 'protein', dir: -1 };
    const tabs = $('[data-ntable-tabs]'); const holder = $('[data-ntable]');
    const paintTable = () => {
      tabs.innerHTML = menu.categories.filter((c) => c.id !== 'build').map((c) => `<button type="button" aria-pressed="${st.type === c.id}" data-nt="${c.id}">${esc(c.name)}</button>`).join('');
      const val = (r, k) => (k === 'name' ? r.p.name : k === 'price' ? r.p.price : r.n[k]);
      const rows = all.filter((r) => r.p.categoryId === st.type).sort((a, b) => { const x = val(a, st.key); const y = val(b, st.key); return (typeof x === 'string' ? x.localeCompare(y) : x - y) * st.dir; });
      holder.innerHTML = `<table class="dtable dtable--n"><caption class="sr-only">Nutrition per pack, ${esc(st.type)}</caption><thead><tr>${COLS.map(([k, l]) => `<th scope="col" aria-sort="${st.key === k ? (st.dir > 0 ? 'ascending' : 'descending') : 'none'}"><button type="button" data-sort="${k}">${l}${st.key === k ? (st.dir > 0 ? ' ↑' : ' ↓') : ''}</button></th>`).join('')}</tr></thead>
        <tbody>${rows.map(({ p, n }) => `<tr><th scope="row"><button type="button" class="link-btn" data-open="${esc(p.id)}">${esc(p.name)}</button></th><td>${num(n.kcal)}</td><td><b>${grams(n.protein)}g</b></td><td>${grams(n.carbs)}g</td><td class="is-${level('sugars', n)}">${grams(n.sugars)}g</td><td class="is-${level('fat', n)}">${grams(n.fat)}g</td><td class="is-${level('saturates', n)}">${grams(n.saturates)}g</td><td>${grams(n.fibre)}g</td><td class="is-${level('salt', n)}">${grams(n.salt)}g</td><td>${money(p.price)}</td></tr>`).join('')}</tbody></table>`;
    };
    tabs.addEventListener('click', (e) => { const b = e.target.closest('[data-nt]'); if (!b) return; st.type = b.dataset.nt; paintTable(); $(`[data-nt="${st.type}"]`, tabs).focus(); });
    holder.addEventListener('click', (e) => {
      const s = e.target.closest('[data-sort]');
      if (s) { const k = s.dataset.sort; st.dir = st.key === k ? -st.dir : (k === 'name' || k === 'kcal' || k === 'price' ? 1 : -1); st.key = k; paintTable(); $(`[data-sort="${k}"]`, holder).focus(); return; }
      const o = e.target.closest('[data-open]'); if (o) openMeal(o.dataset.open, defaultSel(S.byId[o.dataset.open]));
    });
    paintTable();

    // ---- allergens
    const keys = Object.keys(menu.allergenKeys);
    $('[data-allergen-table]').innerHTML = `<table class="dtable"><caption class="sr-only">Allergens in each meal</caption><thead><tr><th scope="col">Meal</th>${keys.map((k) => `<th scope="col"><span class="vhead">${esc(menu.allergenKeys[k])}</span></th>`).join('')}</tr></thead><tbody>${menu.categories.filter((c) => c.id !== 'build').map((c) => `<tr class="dtable__sec"><th scope="rowgroup" colspan="${keys.length + 1}">${esc(c.name)}</th></tr>${menu.products.filter((p) => p.categoryId === c.id).map((p) => `<tr><th scope="row">${esc(p.name)}</th>${keys.map((k) => `<td>${p.allergens.includes(k) ? '<span aria-hidden="true">●</span><span class="sr-only">Contains</span>' : ''}</td>`).join('')}</tr>`).join('')}`).join('')}</tbody></table>
      <p class="small muted" style="margin-top:12px">Build your own: the allergens depend on what you choose and are shown as you build it.</p>`;
    $('[data-method]').innerHTML = factsHtml(content.method);
    if (location.hash) requestAnimationFrame(() => document.getElementById(location.hash.slice(1))?.scrollIntoView());
  },

  about({ content }) {
    $('[data-story-title]').textContent = content.story.title;
    $('[data-story]').innerHTML = content.story.body.map((p) => `<p>${esc(p)}</p>`).join('');
    weekline($('[data-weekline]'));
    $('[data-team]').innerHTML = content.team.map((t) => `<li class="person"><p class="person__role">${esc(t.role)}</p><h3 class="person__name">${esc(t.name)}</h3><p>${esc(t.body)}</p></li>`).join('');
    $('[data-packaging]').innerHTML = factsHtml(content.packaging);
    $('[data-partner-title]').textContent = content.partners.title;
    $('[data-partner-body]').textContent = content.partners.body;
  },

  contact({ content }) {
    const form = $('[data-contact]');
    const PH = { order: 'Your order number, the drop, and what needs changing.', plan: 'Which plan, and what you want to change: skip a drop, pause, or swap meals.', allergy: 'The allergy or diet, and which meals you want to check.', partner: 'Where your gym or office is and roughly how many members or staff.', other: '' };
    const topic = new URLSearchParams(location.search).get('topic');
    if (topic && form.topic) { const r = $(`input[name="topic"][value="${topic}"]`, form); if (r) r.checked = true; }
    const sync = () => {
      const t = form.topic.value;
      $$('[data-topic-field]', form).forEach((el) => { el.hidden = !el.dataset.topicField.split(' ').includes(t); });
      form.message.placeholder = PH[t] || '';
    };
    form.addEventListener('change', (e) => { if (e.target.name === 'topic') sync(); });
    sync();
    RULES.orderRef = (v) => v.trim() === '' || /^#?\d{4,6}$/.test(v.trim()) || 'Order numbers are four to six digits, for example 1042';
    initForm(form, {
      onSubmit: () => Data.submitEnquiry('contact'),
      onSuccess: (_, el) => { el.innerHTML = `<h2 class="h3">Message sent</h2><p>Thanks. On the live site the office would reply within one working day${form.topic.value === 'allergy' ? ', and Priya, our nutritionist, would answer the allergy question herself' : ''}. Demo: nothing was sent.</p>`; }
    });
    $('[data-kitchen-note]').textContent = S.loc.note;
    $('[data-zones]').innerHTML = `<caption class="sr-only">Delivery charges by area</caption><thead><tr><th scope="col">Area</th><th scope="col">Postcodes</th><th scope="col">Delivery</th><th scope="col">Minimum</th></tr></thead><tbody>${content.delivery.zones.map((z) => `<tr><th scope="row">${esc(z.label)}</th><td>${esc(z.areas)}</td><td>${money(z.fee)}<small> · free over ${money(content.delivery.free)}</small></td><td>${money(z.min)}</td></tr>`).join('')}</tbody>`;
    dropCards($('[data-drop-cards]'));
    initPostcodeForms();
    $('[data-faqs]').innerHTML = content.faqs.map((f) => `<details class="faq"><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('');
  },

  checkout({ config, menu }) {
    if (weekItems().length) syncBasket();
    const brief = $('[data-week-brief]');
    const paintBrief = () => {
      const x = currentDrop(); const n = weekItems().length;
      brief.textContent = x && n ? `${plural(n, 'item')} for ${dayShort(x.days[0])} to ${dayShort(x.days[x.days.length - 1])}.` : '';
    };
    painters.add(paintBrief); paintBrief();
    const hint = () => {
      const x = currentDrop(); const el = $('[data-time-hint]'); if (!el || !x) return;
      el.textContent = `Order by ${cutText(x)} for this drop (${leftText(x.left)} left). ${Basket.getContext().mode === 'collection' ? `Collect from ${S.loc.address[0]}, ${S.loc.address[1]}.` : 'We text a one-hour window that morning.'}`;
    };
    const slotOptions = ({ context }) => {
      const list = drops(4);
      requestAnimationFrame(hint);
      return list.length ? list.map((x) => ({ value: `+${x.k} day`, label: `${dayLong(x.iso)}, ${range(context.mode === 'collection' ? x.drop.collect : x.drop.window)}` }))
        : [{ value: '', label: 'No drops open for ordering. Please ring us' }];
    };
    const form = $('form[data-checkout]');
    form.addEventListener('change', (e) => {
      if (e.target.name === 'time' && e.target.value) {
        const k = Number(/^\+(\d+)/.exec(e.target.value)?.[1]);
        const w = clone(getWeek()); w.drop = Data.addDays(today(), k); saveWeek(w, { sync: false }); hint();
      }
      if (e.target.name === 'repeat') { const w = clone(getWeek()); w.repeat = e.target.checked; saveWeek(w, { sync: false }); }
    });
    if (form.repeat) form.repeat.checked = Boolean(getWeek().repeat);
    return initCheckout(document.querySelector('main'), { config, menu, slotOptions });
  },

  confirmation({ config }) {
    initTracking(document.querySelector('main'), { config });
    const ref = new URLSearchParams(location.search).get('ref');
    const order = ref && Data.getOrder(config.templateId, ref);
    // The order has just emptied the basket: keep the week it came from for this page, then start a fresh one.
    if (order && !Basket.getLines().length && weekItems().length) {
      sessionStorage.setItem(`fk:week:${ref}`, JSON.stringify(getWeek()));
      localStorage.removeItem(WK()); W = null; paintAll();
    }
    const snap = order ? readJSONs(`fk:week:${ref}`) : null;
    if (snap && Object.keys(snap.slots).length) {
      $('[data-week-snap]').hidden = false;
      $('[data-week-grid]').innerHTML = weekGridHtml(snap.slots, snap.drop);
    }
    if (snap?.repeat) {
      const n = $('[data-repeat-note]'); n.hidden = false;
      n.textContent = `Repeats every ${weekday(snap.drop)}. Next week's meals are picked from the new menu; you can swap, skip or pause before the cut-off. Demo: nothing repeats.`;
    }
  }
};
const readJSONs = (k) => { try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } };

boot().then(() => {
  const flash = sessionStorage.getItem('fk:flash');
  if (flash) { sessionStorage.removeItem('fk:flash'); toast(flash, 4200); }
}).catch((err) => { console.error(err); });
