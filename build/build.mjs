// FoodOS static build: wraps each template's page sources in a shared layout,
// injects config values and writes plain HTML/CSS/JS to dist/.
// Zero dependencies. Usage: node build/build.mjs [--watch]
import { readFile, writeFile, mkdir, rm, cp, readdir, stat } from 'node:fs/promises';
import { watch } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const SHARED = path.join(ROOT, 'shared');
const TEMPLATES = path.join(ROOT, 'templates');
const COMPONENTS = path.join(SHARED, 'components');

const esc = (v) => String(v ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const get = (obj, key) => key.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);

function render(str, ctx) {
  // {{{raw}}} first, then {{escaped}}. Unknown keys fail loudly so typos never ship.
  return str
    .replace(/\{\{\{\s*([\w.:-]+)\s*\}\}\}/g, (_, k) => {
      const v = get(ctx, k);
      if (v === undefined) throw new Error(`Unknown raw token {{{${k}}}}`);
      return String(v);
    })
    .replace(/\{\{\s*([\w.:-]+)\s*\}\}/g, (_, k) => {
      const v = get(ctx, k);
      if (v === undefined) throw new Error(`Unknown token {{${k}}}`);
      return esc(v);
    });
}

const ICONS = {
  home: '<path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  bag: '<path d="M5 8h14l-1 13H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  phone: '<path d="M5 3.5h3.5l1.8 4.6-2.3 1.5a11 11 0 0 0 6.4 6.4l1.5-2.3 4.6 1.8V19a1.5 1.5 0 0 1-1.6 1.5C10.8 20 4 13.2 3.5 5.1A1.5 1.5 0 0 1 5 3.5z"/>',
  ticket: '<path d="M3.5 7.5A1.5 1.5 0 0 1 5 6h14a1.5 1.5 0 0 1 1.5 1.5v2.5a2 2 0 0 0 0 4v2.5A1.5 1.5 0 0 1 19 18H5a1.5 1.5 0 0 1-1.5-1.5V14a2 2 0 0 0 0-4z"/><path d="M14 6v12" stroke-dasharray="2 2"/>',
  beer: '<path d="M6 7h10v12.5a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 6 19.5z"/><path d="M16 10h2a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-2"/><path d="M6 7a3 3 0 0 1 3-3c.8-1 3.5-1 4.3.3A2.6 2.6 0 0 1 16 7"/>',
  gift: '<rect x="3.5" y="8" width="17" height="4" rx="1"/><path d="M5 12v8.5h14V12M12 8v12.5M12 8C10 4 6.5 4.5 7 6.5S12 8 12 8zm0 0c2-4 5.5-3.5 5 -1.5S12 8 12 8z"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  bolt: '<path d="M13 2.5 4.5 13.5H11l-1 8 8.5-11H12z"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m20 20-4.8-4.8"/>',
  van: '<path d="M2.5 6.5h11v10h-11zM13.5 10h4l3 3.2v3.3h-7z"/><circle cx="6.5" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
  chart: '<path d="M4 20.5h16M7 17V11M12 17V5M17 17v-8"/>'
};
const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${ICONS[name] || ''}</svg>`;

function navHtml(config, active, group) {
  return config.navigation.filter((n) => !group || (n.group || 'left') === group).map((n) =>
    `<li${n.cta ? ' class="nav-cta"' : ''}><a href="${esc(n.href)}"${n.cta ? ' class="btn btn--primary btn--sm"' : ''}${n.id === active ? ' aria-current="page"' : ''}>${esc(n.label)}</a></li>`).join('');
}

function mobileBarHtml(config, active) {
  return config.mobileBar.map((n) =>
    `<a class="mbar__item${n.primary ? ' mbar__item--primary' : ''}" href="${esc(n.href)}"${n.id === active ? ' aria-current="page"' : ''}>${icon(n.icon)}<span>${esc(n.label)}</span>${n.count ? '<b class="mbar__count" data-basket-count hidden>0</b>' : ''}</a>`).join('');
}

function themeCss(theme) {
  return `:root{--color-primary:${theme.primaryColor};--color-secondary:${theme.secondaryColor};--color-accent:${theme.accentColor};--color-background:${theme.backgroundColor};--font-heading:'${theme.headingFont}',system-ui,sans-serif;--font-body:'${theme.bodyFont}',system-ui,sans-serif;--button-radius:${theme.buttonRadius};--card-radius:${theme.cardRadius}}`;
}

function restaurantJsonLd(config, locations) {
  const data = locations.map((l) => ({
    '@context': 'https://schema.org',
    '@type': config.business.schemaType || 'Restaurant',
    name: `${config.business.name} ${l.name}`,
    servesCuisine: config.business.cuisine || config.category,
    telephone: l.telephone,
    priceRange: config.business.priceRange || '££',
    ...(config.features?.reservations ? { acceptsReservations: 'True' } : {}),
    address: { '@type': 'PostalAddress', streetAddress: l.address.slice(0, -2).join(', '), addressLocality: l.city, postalCode: l.address.at(-1), addressCountry: 'GB' },
    openingHoursSpecification: l.hours.filter((h) => !h.closed).map((h) => ({
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: h.dayIndexes.map((d) => ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d]),
      opens: h.open, closes: h.close
    })),
    hasMenu: config.business.menuHref || 'menu.html'
  }));
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
}

// [[img media-id sizes="50vw" eager class="x"]] → responsive <img> from data/media.json.
// Mirrors shared/js/media.js so photos are in the HTML (no JavaScript needed to see them).
const MEDIA_WIDTHS = [480, 800, 1200, 1600, 2200];
// Three kinds of src: a self-hosted set (src + widths → src-480.webp …), an Unsplash photo id, or one plain file.
function mediaSources(item, amp = '&amp;') {
  if (Array.isArray(item.widths) && item.widths.length) {
    const ws = [...item.widths].sort((a, b) => a - b);
    const file = (w) => `${item.src}-${w}.webp`;
    return { src: file(ws.find((w) => w >= 1200) ?? ws.at(-1)), srcset: ws.map((w) => `${file(w)} ${w}w`).join(', ') };
  }
  if (/^photo-/.test(item.src)) {
    const url = (w) => `https://images.unsplash.com/${item.src}?auto=format${amp}fit=crop${amp}w=${w}${amp}q=72`;
    return { src: url(1200), srcset: MEDIA_WIDTHS.map((w) => `${url(w)} ${w}w`).join(', ') };
  }
  return { src: item.src, srcset: '' };
}
function mediaImg(item, { sizes = '100vw', eager = false, cls = '', alt } = {}) {
  const a = esc(alt ?? item.alt);
  const pos = item.focus ? ` style="object-position:${esc(item.focus)}"` : '';
  const load = eager ? 'fetchpriority="high"' : 'loading="lazy"';
  const c = cls ? ` class="${esc(cls)}"` : '';
  const dim = item.width && item.height ? ` width="${item.width}" height="${item.height}"` : '';
  const { src, srcset } = mediaSources(item);
  const set = srcset ? ` srcset="${srcset}" sizes="${esc(sizes)}"` : '';
  return `<img${c} src="${esc(src)}"${set}${dim} alt="${a}" ${load} decoding="async"${pos}>`;
}
function renderMedia(str, media, file) {
  return str.replace(/\[\[img\s+([\w-]+)([^\]]*)\]\]/g, (_, id, rest) => {
    const item = media[id];
    if (!item) throw new Error(`${file}: unknown media "${id}"`);
    const opts = {};
    for (const m of rest.matchAll(/(\w+)="([^"]*)"|(\w+)/g)) {
      if (m[1]) opts[m[1] === 'class' ? 'cls' : m[1]] = m[2]; else opts[m[3]] = true;
    }
    return mediaImg(item, opts);
  });
}

function parsePage(src, file) {
  const m = src.match(/^\s*<!--page\s+([\s\S]*?)-->/);
  if (!m) throw new Error(`${file}: missing <!--page {...}--> front matter`);
  return { meta: JSON.parse(m[1]), body: src.slice(m[0].length).trim() };
}

async function readJson(p) { return JSON.parse(await readFile(p, 'utf8')); }
async function exists(p) { try { await stat(p); return true; } catch { return false; } }

async function buildTemplate(dir) {
  const src = path.join(TEMPLATES, dir);
  const out = path.join(DIST, 'templates', dir);
  const config = await readJson(path.join(src, 'config.json'));
  const locations = (await exists(path.join(src, 'data/locations.json')))
    ? (await readJson(path.join(src, 'data/locations.json'))).locations : [];

  await mkdir(out, { recursive: true });
  for (const sub of ['assets', 'data']) {
    if (await exists(path.join(src, sub))) await cp(path.join(src, sub), path.join(out, sub), { recursive: true });
  }
  await cp(path.join(src, 'config.json'), path.join(out, 'config.json'));

  const hs = config.homepage;
  const partials = {
    header: await readFile(path.join(COMPONENTS, 'headers', `${hs.headerStyle}.html`), 'utf8'),
    footer: await readFile(path.join(COMPONENTS, 'footers', `${hs.footerStyle}.html`), 'utf8'),
    bar: await readFile(path.join(COMPONENTS, 'bars', `${hs.mobileBarStyle}.html`), 'utf8'),
    // Strip above the header: "demo" (sample-content notice, the default) or "offers" (rotating deals).
    topBar: await readFile(path.join(COMPONENTS, 'topbars', `${hs.topBarStyle || 'demo'}.html`), 'utf8')
  };
  const flagship = locations.find((l) => l.flagship) || locations[0] || {};
  const media = (await exists(path.join(src, 'data/media.json')))
    ? Object.fromEntries((await readJson(path.join(src, 'data/media.json'))).media.map((m) => [m.id, m])) : {};

  const pages = (await readdir(path.join(src, 'pages'))).filter((f) => f.endsWith('.html'));
  for (const file of pages) {
    const { meta, body } = parsePage(await readFile(path.join(src, 'pages', file), 'utf8'), file);
    const layout = await readFile(path.join(COMPONENTS, 'layouts', `${meta.layout || 'default'}.html`), 'utf8');
    const ctx = {
      config, page: { bodyClass: '', ...meta, file }, year: new Date().getFullYear(), flagship,
      shared: '../../shared',
      robots: config.seo.noindex ? 'noindex, nofollow' : 'index, follow',
      canonical: config.seo.canonicalBase ? `${config.seo.canonicalBase}/${file}` : file,
      themeCss: themeCss(config.theme),
      jsonld: meta.jsonld ? restaurantJsonLd(config, locations) : '',
      nav: navHtml(config, meta.active),
      navLeft: navHtml(config, meta.active, 'left'),
      navRight: navHtml(config, meta.active, 'right'),
      // Shared stylesheets this template needs, e.g. ["ordering"] or ["reservations"].
      sharedCss: (config.sharedCss || ['ordering']).map((n) => `<link rel="stylesheet" href="../../shared/css/${esc(n)}.css">`).join('\n  '),
      mobileBar: mobileBarHtml(config, meta.active)
    };
    ctx.content = render(renderMedia(body, media, file), ctx);
    ctx.header = render(partials.header, ctx);
    ctx.footer = render(partials.footer, ctx);
    ctx.bar = meta.hideBar ? '' : render(partials.bar, ctx);
    ctx.topBar = render(partials.topBar, ctx);
    await writeFile(path.join(out, file), render(layout, ctx));
  }
  return { dir, config, pages: pages.length };
}

async function build({ clean = true } = {}) {
  const t = Date.now();
  if (clean) await rm(DIST, { recursive: true, force: true });
  await mkdir(DIST, { recursive: true });
  await cp(path.join(SHARED, 'css'), path.join(DIST, 'shared/css'), { recursive: true });
  await cp(path.join(SHARED, 'js'), path.join(DIST, 'shared/js'), { recursive: true });

  const dirs = (await readdir(TEMPLATES, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name);
  const built = [];
  for (const d of dirs) built.push(await buildTemplate(d));

  // Temporary index until the gallery is built in Phase 1.
  const list = built.map((b) => `<li><a href="templates/${b.dir}/index.html">${esc(b.config.templateId)} · ${esc(b.config.templateName)}</a> <small>${esc(b.config.layoutFamily)} · ${b.pages} pages</small></li>`).join('');
  await writeFile(path.join(DIST, 'index.html'), `<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>FoodOS templates</title><style>body{font:16px/1.5 system-ui,sans-serif;max-width:640px;margin:64px auto;padding:0 20px}small{color:#666}</style></head><body><h1>FoodOS website templates</h1><p>Work in progress. Demo sites use sample content only.</p><ul>${list}</ul></body></html>`);
  console.log(`Built ${built.length} template(s) in ${Date.now() - t}ms → dist/`);
}

export { build };

// CLI: node build/build.mjs [--watch]
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await build();
  if (process.argv.includes('--watch')) watchAndBuild();
}

export function watchAndBuild(onBuild = () => {}) {
  let timer;
  const rebuild = () => {
    clearTimeout(timer);
    timer = setTimeout(() => onBuild(build({ clean: false }).catch((e) => console.error(e.message))), 120);
  };
  watch(SHARED, { recursive: true }, rebuild);
  watch(TEMPLATES, { recursive: true }, rebuild);
  console.log('Watching shared/ and templates/ …');
}
