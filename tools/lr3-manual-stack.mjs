// Reproducible local LR3 browser stand: real API + fake Firebase + Vite.
// No cloud credentials, Stripe charges, or production data are used.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { join, resolve } from 'node:path';
import { mkdirSync } from 'node:fs';

const root = resolve(import.meta.dirname, '..');
const backend = join(root, 'Luden-Back-End-main');
const frontend = join(root, 'Luden-Front-End-main');
const apiUrl = 'http://127.0.0.1:5195';
const dbUrl = 'http://127.0.0.1:5196';
const uiUrl = 'http://127.0.0.1:5174/Luden-Front-End/';
const records = new Map();
let failProductsRemaining = 0;
let productsDelayMs = 0;

for (const [id, name, price, category] of [
  [1, 'Atlas Drift', 19.99, 'Adventure'],
  [2, 'Moon Relay', 9.50, 'Adventure'],
  [3, "O'Brien", 2.50, 'Puzzle'],
  [4, 'Circuit Garden', 14.25, 'Puzzle'],
]) {
  records.set(`products/${id}`, {
    Id: id, Name: name, Description: 'LR3 local test game', Price: price,
    Stock: 20, RegionId: 1, DiscountPercentage: 0, Category: category,
    Developer: 'LR3', Publisher: 'LR3', CreatedAt: new Date().toISOString(),
  });
}

const key = path => decodeURIComponent(path.replace(/^\/+|\/+$/g, '').replace(/\.json$/, ''));
function getRecord(path) {
  const parts = key(path).split('/').filter(Boolean);
  if (!parts.length) return Object.fromEntries(records);
  if (parts.length === 1) {
    const result = Object.fromEntries([...records].filter(([name]) => name.startsWith(`${parts[0]}/`)).map(([name, value]) => [name.slice(parts[0].length + 1), value]));
    return Object.keys(result).length ? result : null;
  }
  return records.get(parts.join('/')) ?? null;
}

const database = createServer(async (request, response) => {
  const pathname = new URL(request.url, dbUrl).pathname;
  let body = '';
  for await (const chunk of request) body += chunk;
  response.setHeader('content-type', 'application/json');
  if (pathname === '/__control' && request.method === 'POST') {
    const control = JSON.parse(body);
    if (typeof control.failProductsOnce === 'boolean') failProductsRemaining = control.failProductsOnce ? 1 : 0;
    if (Number.isInteger(control.failProductsRemaining)) failProductsRemaining = Math.max(0, Math.min(20, control.failProductsRemaining));
    if (Number.isFinite(control.productsDelayMs)) productsDelayMs = Math.max(0, Math.min(5000, control.productsDelayMs));
    response.end(JSON.stringify({ failProductsRemaining, productsDelayMs }));
    return;
  }
  if (request.method === 'GET' && key(pathname) === 'products') {
    if (productsDelayMs) await new Promise(done => setTimeout(done, productsDelayMs));
    if (failProductsRemaining > 0) {
      failProductsRemaining--;
      response.statusCode = 500;
      response.end(JSON.stringify({ error: 'Injected catalog failure' }));
      return;
    }
  }
  if (request.method === 'PATCH') {
    for (const [child, value] of Object.entries(JSON.parse(body))) {
      if (value === null) records.delete(child);
      else records.set(child, value);
    }
  }
  if (request.method === 'PUT') records.set(key(pathname), JSON.parse(body));
  if (request.method === 'DELETE') records.delete(key(pathname));
  response.end(JSON.stringify(getRecord(pathname)));
});
database.listen(5196, '127.0.0.1');
await once(database, 'listening');

const localAppData = join(root, '.local/lr3-manual-appdata');
mkdirSync(localAppData, { recursive: true });
const api = spawn('dotnet', [join(backend, 'LudenWebAPI/bin/Debug/net9.0/LudenWebAPI.dll')], {
  cwd: join(backend, 'LudenWebAPI'), windowsHide: true,
  env: {
    ...process.env, ASPNETCORE_URLS: apiUrl, ASPNETCORE_ENVIRONMENT: 'Development',
    LOCALAPPDATA: localAppData,
    Jwt__Key: 'lr3-manual-key-32-bytes-long-000000000000',
    Jwt__Issuer: 'luden-lr3', Jwt__Audience: 'luden-lr3-tests', Jwt__TokenExpiresHours: '2',
    Firebase__DatabaseUrl: dbUrl, Firebase__Namespace: 'lr3-manual', Firebase__SecretToken: 'local-only',
    SeedDemoProducts: 'false', UseLocalFileStorage: 'true',
    Payment__Mode: 'Demo', Payment__DemoDelayMs: '800',
  },
});
const vite = spawn(process.execPath, [join(frontend, 'node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', '5174'], {
  cwd: frontend, windowsHide: true,
  env: { ...process.env, VITE_API_BASE_URL: `${apiUrl}/api`, VITE_PAYMENT_MODE: 'demo' },
});
for (const [name, child] of [['API', api], ['Vite', vite]]) {
  child.stdout.on('data', data => process.stdout.write(`[${name}] ${data}`));
  child.stderr.on('data', data => process.stderr.write(`[${name}] ${data}`));
}
async function waitFor(url) {
  for (let attempt = 0; attempt < 100; attempt++) {
    try { if ((await fetch(url)).ok) return; } catch { /* startup */ }
    await new Promise(done => setTimeout(done, 100));
  }
  throw new Error(`Server did not start: ${url}`);
}
try {
  await waitFor(`${apiUrl}/api/Product`);
  await waitFor(uiUrl);
  console.log(`LR3_MANUAL_READY ui=${uiUrl} api=${apiUrl} db=${dbUrl}`);
} catch (error) {
  console.error(error);
  api.kill(); vite.kill(); database.close();
  process.exitCode = 1;
}
const shutdown = () => { api.kill(); vite.kill(); database.close(); };
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
