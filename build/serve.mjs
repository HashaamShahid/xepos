// Dev server: rebuilds on change and serves dist/ on http://localhost:5175
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { build, watchAndBuild } from './build.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const PORT = Number(process.env.PORT) || 5175;
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.avif': 'image/avif', '.ico': 'image/x-icon' };

let building = build();
watchAndBuild((p) => { building = p; });

createServer(async (req, res) => {
  await building; // never serve a half-written dist/
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  let file = path.join(DIST, path.normalize(p));
  if (!file.startsWith(DIST)) { res.writeHead(403).end(); return; }
  try {
    if (!(await stat(file)).isFile()) throw new Error();
  } catch {
    if (!path.extname(file) && await stat(`${file}.html`).then(() => true, () => false)) file = `${file}.html`;
    else { res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found'); return; }
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(body);
  } catch {
    res.writeHead(503, { 'content-type': 'text/plain', 'retry-after': '1' }).end('Rebuilding, refresh in a moment');
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Serving dist/ on http://localhost:${PORT}`));
