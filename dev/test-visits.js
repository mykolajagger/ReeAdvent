// Анонімна воронка лендингу: запис подій, відсів ботів, санітизація, зведення з оплатами; готовність до запуску.
import assert from 'node:assert/strict';
import { makeDb } from './d1.js';
import { ensureSchema } from '../src/schema.js';
import { recordVisit, funnel, funnelRange } from '../src/visits.js';
import { clarityInsights, saveClarityToken } from '../src/clarity.js';
import { readiness, setManual } from '../src/readiness.js';
const db = makeDb(new URL('..', import.meta.url).pathname), env = { DB: db, PAYMENT_MODE: 'stub', EMAIL_MODE: 'stub' };
await ensureSchema(env);
const req = ua => new Request('https://x/api/v', { method: 'POST', headers: { 'user-agent': ua || 'Mozilla/5.0' } });
for (let i = 0; i < 4; i++) await recordVisit(env, req(), { e: 'view', p: '/', s: 'meta', c: 'ua_cold' });
await recordVisit(env, req(), { e: 'form', p: '/', s: 'meta', c: 'ua_cold' });
await recordVisit(env, req(), { e: 'checkout', p: '/', s: 'meta', c: 'ua_cold' });
await recordVisit(env, req(), { e: 'view', p: '/', s: 'Insta Gram<script>', c: '' });
assert.equal((await recordVisit(env, req('facebookexternalhit/1.1'), { e: 'view', p: '/' })).skipped, 'bot');
assert.equal((await recordVisit(env, req(), { e: 'drop table', p: '/' })).ok, false);
await recordVisit(env, req(), { e: 'view', p: '/thanks.html' });
db._raw.exec(`INSERT INTO orders (id, created_at, status, amount_kop, paid_at, utm_source, utm_campaign, name_a, email_a, name_b, email_b, city, region, start_date, consent_at) VALUES ('o1', ${Date.now()}, 'paid', 39900, ${Date.now()}, 'meta', 'ua_cold', 'A', 'a@x', 'B', 'b@x', 'Kyiv', 'Kyiv', '2026-12-01', ${Date.now()})`);
const f = await funnel(env, 7);
const meta = f.rows.find(r => r.source === 'meta');
assert.deepEqual([meta.view, meta.form, meta.checkout, meta.paid, meta.revenue], [4, 1, 1, 1, 399]);
assert.ok(f.rows.some(r => r.source === 'insta_gram_script_'), 'джерело очищене');
assert.equal(f.total.view, 5, 'сторінка «дякуємо» не входить у перегляди лендингу');
const r = await readiness(env, { fetchImpl: async () => new Response('[]') });
assert.equal(r.checks.find(c => c.id === 'pay').ok, false); assert.equal(r.checks.find(c => c.id === 'utm').ok, true);
assert.equal(r.funnel.total.view, 5);
assert.equal((await setManual(env, 'meta_card', true)).ok, true); assert.equal((await setManual(env, 'nope', true)).ok, false);
assert.ok((await readiness(env, { fetchImpl: async () => new Response('[]') })).manual.find(m => m.id === 'meta_card').done);

// ---- період: from/to за Києвом, нові події глибини ----
await recordVisit(env, req(), { e: 't10', p: '/', s: 'meta', c: 'ua_cold' }); await recordVisit(env, req(), { e: 'order', p: '/', s: 'meta', c: 'ua_cold' });
db._raw.exec("INSERT INTO visit_daily (day, page, source, campaign, ev, n) VALUES ('2026-01-10','landing','meta','old','view',7)");
const rg = funnelRange({ from: '2026-11-30', to: '2026-11-28' }, Date.parse('2026-11-30T10:00:00Z')); assert.deepEqual([rg.from, rg.to, rg.days], ['2026-11-28', '2026-11-30', 3], 'дати міняються місцями');
assert.equal(funnelRange({ days: 1 }, Date.parse('2026-11-30T23:30:00Z')).from, '2026-12-01', 'сьогодні — за Києвом');
const f2 = await funnel(env, { days: 7 }); const m2 = f2.rows.find(r => r.source === 'meta' && r.campaign === 'ua_cold');
assert.equal(m2.t10, 1); assert.equal(m2.order, 1); assert.ok(!f2.rows.some(r => r.campaign === 'old'), 'старий день поза періодом');
const f3 = await funnel(env, { from: '2026-01-10', to: '2026-01-10' }); assert.equal(f3.total.view, 7); assert.equal(f3.total.paid, 0, 'оплата не в цей день');
assert.ok(f2.daily.length >= 1 && 't10' in f2.daily[0]); assert.ok(f2.depthSince);

// ---- Clarity: без токена, збереження, кеш, ліміт, помилка токена ----
assert.equal((await clarityInsights(env)).configured, false);
assert.equal((await saveClarityToken(env, 'short')).ok, false);
assert.equal((await saveClarityToken(env, 'x'.repeat(60))).ok, true);
let calls = 0; const fake = async (u, o) => { calls++; assert.match(u, /numOfDays=2/); assert.equal(o.headers.Authorization, 'Bearer ' + 'x'.repeat(60)); return new Response(JSON.stringify([{ metricName: 'Traffic', information: [{ totalSessionCount: '12', distinctUserCount: '10' }] }, { metricName: 'ScrollDepth', information: [{ averageScrollDepth: 31.5 }] }])); };
let c = await clarityInsights(env, { days: 2, fetchImpl: fake }); assert.equal(c.configured, true); assert.equal(c.metrics[0].name, 'Traffic'); assert.equal(c.cached, false); assert.equal(calls, 1);
c = await clarityInsights(env, { days: 2, fetchImpl: fake }); assert.equal(c.cached, true); assert.equal(calls, 1, 'повторно — з кешу');
c = await clarityInsights(env, { days: 2, force: true, fetchImpl: fake }); assert.equal(calls, 2);
db._raw.exec(`UPDATE settings SET value = '10' WHERE key LIKE 'clarity_calls:%'`);
c = await clarityInsights(env, { days: 2, force: true, fetchImpl: fake }); assert.equal(calls, 2, 'ліміт 10 на добу'); assert.match(c.warn, /10 запитів/); assert.equal(c.metrics.length, 2, 'показуємо збережене');
db._raw.exec(`DELETE FROM settings WHERE key LIKE 'clarity_calls:%'`);
c = await clarityInsights(env, { days: 3, dim: 'Device', fetchImpl: async () => new Response('no', { status: 401 }) }); assert.match(c.warn, /токен/);
assert.equal((await clarityInsights(env, { dim: 'evil' })).dim, '', 'лише дозволені розрізи');
assert.equal((await saveClarityToken(env, '')).set, false); assert.equal((await clarityInsights(env)).configured, false);
console.log('OK visits');
