// Швидке замовлення: до оплати лише пошта й згода; імена, партнер, місто, дата — після оплати.
// Режим «для нас» (партнеру — лист) і «у подарунок» (партнеру листа немає, покупцю — цифрове запрошення, партнер входить за ним).
import assert from 'node:assert/strict';
import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { makeDb } from './d1.js';
import { handle } from '../src/api.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const db = makeDb(root), raw = db._raw;
const env = { DB: db, DEV: '1', PRICE_UAH: '399', BASE_URL: 'http://x', PAYMENT_MODE: 'stub', EMAIL_MODE: 'stub', NOW_OVERRIDE: '2026-11-28T10:00:00Z' };
const jar = {};
async function call(who, method, url, body, extra = {}) {
  const headers = { 'content-type': 'application/json', ...extra }; if (jar[who]) headers.cookie = 'rs=' + jar[who];
  const res = await handle(new Request('http://x' + url, { method, headers, body: body ? JSON.stringify(body) : undefined }), env);
  const sc = res.headers.get('set-cookie'); if (sc && /rs=/.test(sc)) jar[who] = decodeURIComponent(sc.match(/rs=([^;]*)/)[1]);
  return { status: res.status, j: (res.headers.get('content-type') || '').includes('json') ? await res.json() : null };
}
const outbox = () => raw.prepare('SELECT * FROM outbox ORDER BY id').all();
let ip = 0; const H = () => ({ 'cf-connecting-ip': '10.7.0.' + ++ip });

// ---- до оплати: лише пошта й згоди ----
let r = await call('x', 'POST', '/api/orders', { quick: true, mode: 'us', emailA: 'bad', age18: true, terms: true }, H());
assert.equal(r.status, 400); assert.equal(r.j.error, 'bad_email');
r = await call('x', 'POST', '/api/orders', { quick: true, mode: 'us', emailA: 'buyer@x.ua', age18: true }, H());
assert.equal(r.status, 400); assert.equal(r.j.error, 'consent_required');
r = await call('x', 'POST', '/api/orders', { quick: true, mode: 'us', emailA: 'buyer@x.ua', country: 'UA', age18: true, terms: true }, H());
assert.equal(r.status, 200, JSON.stringify(r.j)); const o1 = r.j.orderId;
const row1 = raw.prepare('SELECT * FROM orders WHERE id = ?').get(o1);
assert.equal(row1.mode, 'us'); assert.ok(row1.setup_hash); assert.equal(row1.name_a, ''); assert.equal(row1.email_b, '');
assert.equal((await call('x', 'GET', `/api/orders/${o1}/status`)).j.status, 'pending');

// ---- оплата: календаря ще немає, покупцю — лист із посиланням на налаштування ----
await call('x', 'GET', '/api/dev/pay/' + o1);
assert.equal(raw.prepare('SELECT COUNT(*) n FROM calendars WHERE order_id = ?').get(o1).n, 0, 'календар створюється після налаштування');
const st = (await call('x', 'GET', `/api/orders/${o1}/status`)).j; assert.equal(st.status, 'paid'); assert.equal(st.setup, true);
const setupMail = outbox().filter(m => m.to_email === 'buyer@x.ua').pop();
const k1 = setupMail.body.match(/setup\.html\?o=[\w-]+&(?:amp;)?k=([\w-]+)/)[1];
assert.equal((await call('x', 'GET', `/api/setup/${o1}?k=wrong-key-wrong-key-123`)).status, 404, 'чужий ключ не відкриває налаштування');
let g = (await call('x', 'GET', `/api/setup/${o1}?k=${k1}`)).j; assert.equal(g.paid, true); assert.equal(g.done, false); assert.equal(g.email, 'buyer@x.ua');

// ---- налаштування «для нас» ----
const base = { k: k1, mode: 'us', nameA: 'Микола', nameB: 'Рита', city: 'Львів', region: 'Львівська', startDate: '2026-12-01', country: 'UA', tz: 'Europe/Kyiv' };
r = await call('x', 'POST', `/api/setup/${o1}`, { ...base, emailB: '' }); assert.equal(r.j.error, 'bad_email', 'для нас: пошта партнера обов’язкова');
r = await call('x', 'POST', `/api/setup/${o1}`, { ...base, emailB: 'buyer@x.ua' }); assert.equal(r.j.error, 'same_email');
r = await call('x', 'POST', `/api/setup/${o1}`, { ...base, region: 'Донецька', emailB: 'rita@x.ua' }); assert.equal(r.j.error, 'region_occupied');
r = await call('buyer', 'POST', `/api/setup/${o1}`, { ...base, emailB: 'rita@x.ua' });
assert.equal(r.status, 200, JSON.stringify(r.j)); assert.equal(r.j.mode, 'us'); assert.equal(r.j.giftUrl, null);
assert.ok(outbox().some(m => m.to_email === 'rita@x.ua' && /#login=/.test(m.body)), 'партнеру — запрошення');
assert.equal((await call('buyer', 'GET', '/api/state')).status, 200, 'покупець одразу в календарі');
assert.equal((await call('x', 'POST', `/api/setup/${o1}`, { ...base, emailB: 'rita@x.ua' })).j.error, 'already_done', 'вдруге не можна');
assert.equal((await call('x', 'GET', `/api/orders/${o1}/status`)).j.setup, undefined);

// ---- «у подарунок» з промокодом 100%: без оплати, ключ із посилання подяки ----
raw.prepare("INSERT INTO promo_codes (id, code, type, value, max_uses, used_count, active, label, created_at) VALUES ('p1','GIFT-TEST-0001','percent',100,1,0,1,'t',0)").run();
r = await call('x', 'POST', '/api/orders', { quick: true, mode: 'gift', emailA: 'giver@x.ua', country: 'UA', age18: true, terms: true, promo: 'gift-test-0001' }, H());
assert.equal(r.j.free, true); const o2 = r.j.orderId, k2 = r.j.payUrl.match(/[?&]k=([\w-]+)/)[1];
assert.equal(raw.prepare('SELECT status FROM orders WHERE id = ?').get(o2).status, 'paid');
assert.equal((await call('x', 'GET', `/api/setup/${o2}?k=${k2}`)).j.mode, 'gift', 'ключ із посилання подяки теж працює');
const before = outbox().length;
r = await call('giver', 'POST', `/api/setup/${o2}`, { k: k2, mode: 'gift', nameA: 'Олег', nameB: 'Ольга', emailB: '', city: 'Київ', region: 'Київська', startDate: '2026-12-05', country: 'UA', tz: 'Europe/Kyiv' });
assert.equal(r.status, 200, JSON.stringify(r.j)); assert.match(r.j.giftUrl, /^\/gift\.html\?t=[\w-]+&own=1$/);
const newMail = outbox().slice(before); assert.ok(newMail.every(m => m.to_email === 'giver@x.ua'), 'у подарунок: партнеру жодного листа');
assert.ok(newMail.some(m => /gift\.html\?t=/.test(m.body)), 'покупцю — лист із запрошенням');
const tok = r.j.giftUrl.match(/t=([\w-]+)/)[1];
const info = (await call('x', 'GET', '/api/gift/' + tok)).j; assert.equal(info.from, 'Олег'); assert.equal(info.to, 'Ольга'); assert.equal(info.needsEmail, true);
assert.equal((await call('x', 'GET', '/api/gift/' + 'z'.repeat(40))).status, 404);
// партнер відкриває подарунок: спершу без пошти, потім із поштою
r = await call('olga', 'POST', '/api/auth/invite', { token: tok }); assert.equal(r.j.needsEmail, true);
r = await call('olga', 'POST', '/api/auth/invite', { token: tok, email: 'giver@x.ua' }); assert.equal(r.j.error, 'same_email');
r = await call('olga', 'POST', '/api/auth/invite', { token: tok, email: 'olga@x.ua' }); assert.equal(r.j.ok, true);
assert.equal((await call('olga', 'GET', '/api/state')).status, 200);
assert.equal(raw.prepare("SELECT email FROM members WHERE suggested_name = 'Ольга'").get().email, 'olga@x.ua');
// посилання працює повторно (наприклад, з іншого пристрою), пошту вже не питає
r = await call('olga2', 'POST', '/api/auth/invite', { token: tok }); assert.equal(r.j.ok, true);
assert.equal((await call('x', 'POST', '/api/auth/invite', { token: 'z'.repeat(40) })).status, 401);

// ---- старе повне замовлення працює як раніше ----
r = await call('x', 'POST', '/api/orders', { nameA: 'А', nameB: 'Б', emailA: 'a@old.ua', emailB: 'b@old.ua', city: 'Львів', region: 'Львівська', startDate: '2026-12-01', age18: true, terms: true }, H());
await call('x', 'GET', '/api/dev/pay/' + r.j.orderId);
assert.equal(raw.prepare('SELECT COUNT(*) n FROM calendars WHERE order_id = ?').get(r.j.orderId).n, 1);
assert.ok(outbox().some(m => m.to_email === 'b@old.ua'));
console.log('OK quick');
