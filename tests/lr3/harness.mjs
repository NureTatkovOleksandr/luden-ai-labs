import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { join, resolve } from 'node:path';
import { mkdirSync } from 'node:fs';

const root = resolve(import.meta.dirname, '../..');
const backendRoot = process.env.LR3_BACKEND_ROOT
  ? resolve(process.env.LR3_BACKEND_ROOT)
  : join(root, 'Luden-Back-End-main');
const apiDll = join(backendRoot, 'LudenWebAPI/bin/Debug/net9.0/LudenWebAPI.dll');
let database;
let apiProcess;
let apiBase;
let startupOutput = '';
let records = new Map();
let failNextPatchStatus = null;
let failNextProductsRead = false;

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

async function freePort() {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const port = server.address().port;
  await new Promise(done => server.close(done));
  return port;
}

export async function start() {
  database = createServer(async (request, response) => {
    const path = new URL(request.url, 'http://localhost').pathname;
    let body = '';
    for await (const chunk of request) body += chunk;
    const name = key(path);
    if (request.method === 'GET' && name === 'products' && failNextProductsRead) {
      failNextProductsRead = false;
      response.statusCode = 500;
      response.setHeader('content-type', 'application/json');
      response.end(JSON.stringify({ error: 'Injected catalog read failure' }));
      return;
    }
    if (request.method === 'PATCH') {
      if (failNextPatchStatus) {
        response.statusCode = failNextPatchStatus;
        failNextPatchStatus = null;
        response.setHeader('content-type', 'application/json');
        response.end(JSON.stringify({ error: 'Injected Firebase failure' }));
        return;
      }
      // The fake applies the complete multi-path update in one step.
      for (const [childPath, value] of Object.entries(JSON.parse(body))) {
        if (value === null) records.delete(childPath);
        else records.set(childPath, value);
      }
    }
    if (request.method === 'PUT') records.set(name, JSON.parse(body));
    if (request.method === 'DELETE') records.delete(name);
    response.setHeader('content-type', 'application/json');
    response.end(JSON.stringify(request.method === 'GET' ? getRecord(path) : getRecord(path)));
  });
  database.listen(0, '127.0.0.1');
  await once(database, 'listening');
  const apiPort = await freePort();
  apiBase = `http://127.0.0.1:${apiPort}`;
  const localAppData = join(root, '.local/lr3-appdata');
  mkdirSync(localAppData, { recursive: true });
  apiProcess = spawn('dotnet', [apiDll], {
    cwd: join(backendRoot, 'LudenWebAPI'),
    env: {
      ...process.env,
      ASPNETCORE_URLS: apiBase,
      ASPNETCORE_ENVIRONMENT: 'Development',
      LOCALAPPDATA: localAppData,
      Jwt__Key: 'lr3-test-key-32-bytes-long-000000000000',
      Jwt__Issuer: 'luden-lr3',
      Jwt__Audience: 'luden-lr3-tests',
      Jwt__TokenExpiresHours: '2',
      Firebase__DatabaseUrl: `http://127.0.0.1:${database.address().port}`,
      Firebase__Namespace: 'lr3-isolated',
      Firebase__SecretToken: 'test-only',
      SeedDemoProducts: 'false',
      UseLocalFileStorage: 'true',
      Payment__Mode: process.env.LR3_PAYMENT_MODE || 'Demo',
      Payment__DemoDelayMs: '200',
    },
    windowsHide: true,
  });
  apiProcess.stdout.on('data', x => { startupOutput += x; });
  apiProcess.stderr.on('data', x => { startupOutput += x; });
  for (let n = 0; n < 100; n++) {
    if (apiProcess.exitCode !== null) throw new Error(`API exited: ${startupOutput}`);
    try {
      const response = await fetch(`${apiBase}/api/Product`);
      if (response.ok) return;
    } catch { /* startup */ }
    await new Promise(done => setTimeout(done, 100));
  }
  throw new Error(`API did not start: ${startupOutput}`);
}

export async function stop() {
  if (apiProcess && apiProcess.exitCode === null) {
    apiProcess.kill();
    await Promise.race([once(apiProcess, 'exit'), new Promise(done => setTimeout(done, 2000))]);
  }
  if (database) await new Promise(done => database.close(done));
}

export function reset() { records = new Map(); failNextPatchStatus = null; failNextProductsRead = false; }
export function failNextPatch(status = 500) { failNextPatchStatus = status; }
export function failNextProductRead() { failNextProductsRead = true; }
export function count(collection) { return [...records.keys()].filter(x => x.startsWith(`${collection}/`)).length; }
export function values(collection) { return [...records].filter(([x]) => x.startsWith(`${collection}/`)).map(([, x]) => x); }
export function seedProduct({ id = 1, name = 'O\'Brien', price = 19.99, stock = 10 } = {}) {
  const product = { Id: id, Name: name, Description: 'LR3 test game', Price: price, Stock: stock, RegionId: 1, DiscountPercentage: 0, Category: 'Adventure', CreatedAt: new Date().toISOString() };
  records.set(`products/${id}`, product);
  return product;
}

export function seedFile({ id = 44, userId, productId } = {}) {
  const file = { Id: id, UserId: userId ?? null, ProductId: productId ?? null, Path: 'uploads/test.png', FileName: 'test.png', MimeType: 'image/png', CreatedAt: new Date().toISOString() };
  records.set(`files/${id}`, file);
  return file;
}

export function setBillStatus(id, status) {
  const bill = records.get(`bills/${id}`);
  if (!bill) throw new Error(`Bill ${id} not found in fixture`);
  records.set(`bills/${id}`, { ...bill, Status: status });
}

export async function api(path, { method = 'GET', token, body } = {}) {
  const isForm = body instanceof FormData;
  const response = await fetch(`${apiBase}/api${path}`, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body !== undefined && !isForm ? { 'Content-Type': 'application/json' } : {}) },
    ...(body !== undefined ? { body: isForm ? body : JSON.stringify(body) } : {}),
  });
  const text = await response.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: response.status, data };
}

export async function register(email = 'buyer@example.test', password = 'correct-password') {
  const result = await api('/Authorization/register', { method: 'POST', body: { name: 'Buyer', email, password } });
  assert.equal(result.status, 200, JSON.stringify(result));
  return values('users').find(user => user.Email === email);
}

export async function login(email = 'buyer@example.test', password = 'correct-password') {
  const result = await api('/Authorization/login', { method: 'POST', body: { email, password } });
  assert.equal(result.status, 200, JSON.stringify(result));
  return result.data.token;
}

export async function buyer() {
  const user = await register();
  return { user, token: await login() };
}

export async function admin() {
  const email = 'admin@example.test';
  const user = await register(email);
  const record = records.get(`users/${user.Id}`);
  record.Role = 'Admin';
  records.set(`users/${user.Id}`, record);
  return { user: record, token: await login(email) };
}
