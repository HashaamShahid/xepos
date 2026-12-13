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
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'
};
const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${ICONS[name] || ''}</svg>`;

function navHtml(config, active) {
  return config.navigation.map((n) =>
    `<li><a href="${esc(n.href)}"${n.id === active ? ' aria-current="page"' : ''}>${esc(n.label)}</a></li>`).join('');
}

function mobileBarHtml(config, active) {
  return config.mobileBar.map((n) =>
    `<a class="mbar__item${n.primary ? ' mbar__item--primary' : ''}" href="${esc(n.href)}"${n.id === active ? ' aria-current="page"' : ''}>${icon(n.icon)}<span>${esc(n.label)}</span>${n.primary ? '<b class="mbar__count" data-basket-count hidden>0</b>' : ''}</a>`).join('');
}

function themeCss(theme) {
  return `:root{--color-primary:${theme.primaryColor};--color-secondary:${theme.secondaryColor};--color-accent:${theme.accentColor};--color-background:${theme.backgroundColor};--font-heading:'${theme.headingFont}',system-ui,sans-serif;--font-body:'${theme.bodyFont}',system-ui,sans-serif;--button-radius:${theme.buttonRadius};--card-radius:${theme.cardRadius}}`;
}

function restaurantJsonLd(config, locations) {
  const data = locations.map((l) => ({
    '@context': 'https://schema.org',
    '@type': 'Restaurant',
    name: `${config.business.name} ${l.name}`,
    servesCuisine: config.category,
    telephone: l.telephone,
    priceRange: '££',
    address: { '@type': 'PostalAddress', streetAddress: l.address.slice(0, -2).join(', '), addressLocality: l.city, postalCode: l.address.at(-1), addressCountry: 'GB' },
    openingHoursSpecification: l.hours.map((h) => ({
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: h.dayIndexes.map((d) => ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d]),
      opens: h.open, closes: h.close
    })),
    hasMenu: 'menu.html'
  }));
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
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
    bar: await readFile(path.join(COMPONENTS, 'bars', `${hs.mobileBarStyle}.html`), 'utf8')
  };
  const flagship = locations.find((l) => l.flagship) || locations[0] || {};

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
      mobileBar: mobileBarHtml(config, meta.active)
    };
    ctx.content = render(body, ctx);
    ctx.header = render(partials.header, ctx);
    ctx.footer = render(partials.footer, ctx);
    ctx.bar = meta.hideBar ? '' : render(partials.bar, ctx);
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
