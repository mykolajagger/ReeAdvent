// Microsoft Clarity: зведена аналітика поведінки на сайті (Data Export API) для адмінки.
// Обмеження Clarity: дані лише за останні 1–3 дні й не більше 10 запитів на проєкт за добу. Тому відповіді кешуються в settings на 3 години,
// а лічильник запитів за добу не дає вичерпати ліміт. Токен (Clarity → Settings → Data export → Generate new API token) — у змінній
// середовища CLARITY_API_TOKEN або в адмінці (зберігається в базі, назад у браузер не віддається).
const API = 'https://www.clarity.ms/export-data/api/v1/project-live-insights';
export const CLARITY_DIMS = ['Device', 'Source', 'Campaign', 'Channel', 'Browser', 'OS', 'URL'];
const TTL = 3 * 36e5, LIMIT = 10;
const getS = async (env, k) => { const r = await env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind(k).first(); return r ? r.value : null; };
const setS = (env, k, v) => env.DB.prepare('INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at').bind(k, v, Date.now()).run();
const delS = (env, k) => env.DB.prepare('DELETE FROM settings WHERE key = ?').bind(k).run();

async function token(env) { return env.CLARITY_API_TOKEN || (await getS(env, 'clarity_api_token')) || ''; }

export async function saveClarityToken(env, t) {
  const v = String(t || '').trim();
  if (!v) { await delS(env, 'clarity_api_token'); return { ok: true, set: false }; }
  if (v.length < 20 || v.length > 4000 || /\s/.test(v)) return { ok: false, error: 'Схоже, це не токен Clarity: скопіюйте його повністю з Settings → Data export' };
  await setS(env, 'clarity_api_token', v);
  return { ok: true, set: true };
}

/** Аналітика за 1–3 дні, за бажанням у розрізі (пристрій, джерело, кампанія…). fetchImpl — для тестів. */
export async function clarityInsights(env, { days = 1, dim = '', force = false, fetchImpl = fetch, now = Date.now() } = {}) {
  const tok = await token(env), n = Math.min(3, Math.max(1, Number(days) || 1)), d = CLARITY_DIMS.includes(dim) ? dim : '';
  const base = { ok: true, configured: !!tok, fromEnv: !!env.CLARITY_API_TOKEN, days: n, dim: d, dims: CLARITY_DIMS, limit: LIMIT };
  if (!tok) return base;
  const ck = `clarity_cache:${n}:${d}`, uk = 'clarity_calls:' + new Date(now).toISOString().slice(0, 10);
  let cached = null; try { const v = await getS(env, ck); cached = v ? JSON.parse(v) : null; } catch { cached = null; }
  const calls = Number(await getS(env, uk)) || 0;
  if (cached && !force && now - cached.at < TTL) return { ...base, ...cached, cached: true, callsToday: calls };
  if (calls >= LIMIT) return { ...base, ...(cached || {}), cached: !!cached, callsToday: calls, warn: 'Ліміт Clarity — 10 запитів на добу — вичерпано. Показано останні збережені дані; нові будуть завтра.' };
  const q = new URLSearchParams({ numOfDays: String(n) }); if (d) q.set('dimension1', d);
  let res;
  try { res = await fetchImpl(`${API}?${q}`, { headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' } }); }
  catch (e) { return { ...base, ...(cached || {}), cached: !!cached, callsToday: calls, warn: 'Clarity не відповідає: ' + String(e && e.message || e).slice(0, 120) }; }
  await setS(env, uk, String(calls + 1));
  if (!res.ok) {
    const why = res.status === 401 || res.status === 403 ? 'Clarity не приймає токен: згенеруйте новий у Settings → Data export і збережіть тут' : res.status === 429 ? 'Clarity тимчасово обмежив запити (ліміт 10 на добу)' : `Clarity відповів помилкою ${res.status}`;
    return { ...base, ...(cached || {}), cached: !!cached, callsToday: calls + 1, warn: why };
  }
  let data; try { data = await res.json(); } catch { data = null; }
  const metrics = Array.isArray(data) ? data.filter(m => m && m.metricName).map(m => ({ name: String(m.metricName), info: Array.isArray(m.information) ? m.information.slice(0, 50) : [] })) : [];
  const out = { at: now, metrics };
  await setS(env, ck, JSON.stringify(out));
  return { ...base, ...out, cached: false, callsToday: calls + 1 };
}
