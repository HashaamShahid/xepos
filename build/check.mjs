// Static checks for built templates: internal links, assets, titles, descriptions, one <h1>, image alt text, noindex.
// Usage: node build/check.mjs  (run after build)
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');
const exists = (p) => stat(p).then(() => true, () => false);
let problems = 0;
const report = (file, msg) => { problems++; console.log(`✗ ${path.relative(DIST, file)}: ${msg}`); };

for (const dir of await readdir(path.join(DIST, 'templates'))) {
  const base = path.join(DIST, 'templates', dir);
  const pages = (await readdir(base)).filter((f) => f.endsWith('.html'));
  for (const f of pages) {
    const file = path.join(base, f);
    const html = await readFile(file, 'utf8');
    if (!/<title>[^<]{5,}<\/title>/.test(html)) report(file, 'missing <title>');
    if (!/<meta name="description" content="[^"]{20,}">/.test(html)) report(file, 'missing meta description');
    if (!/<meta name="robots" content="noindex, nofollow">/.test(html)) report(file, 'demo page is not noindex');
    const h1 = (html.match(/<h1[\s>]/g) || []).length;
    if (h1 !== 1) report(file, `expected one <h1>, found ${h1}`);
    for (const m of html.matchAll(/<img\b(?![^>]*\balt=)[^>]*>/g)) report(file, `img without alt: ${m[0].slice(0, 60)}`);
    for (const m of html.matchAll(/\b(?:href|src)="([^"#?]+)(?:[?#][^"]*)?"/g)) {
      const url = m[1];
      if (/^(https?:|mailto:|tel:|data:|\/\/)/.test(url) || url === '') continue;
      if (!(await exists(path.resolve(base, url)))) report(file, `broken link → ${url}`);
    }
  }
  console.log(`${dir}: checked ${pages.length} pages`);
}
console.log(problems ? `\n${problems} problem(s) found` : '\nAll checks passed');
process.exit(problems ? 1 : 0);
