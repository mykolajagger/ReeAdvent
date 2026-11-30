// Анонімна воронка лендингу без cookies: скільки сесій прийшло з кожного джерела, скільки почали заповнювати форму,
// скільки перейшли до оплати й скільки оплатили. Зберігаються лише денні лічильники (день, сторінка, джерело, кампанія, подія):
// жодних IP, cookies, ідентифікаторів чи адрес. Тому згода на cookies для цього не потрібна, і видно всіх відвідувачів.
// t10 — понад 10 с на сторінці, s50 — прогорнули половину, order — побачили форму замовлення, cta — натиснули кнопку «Замовити»
const EVENTS = ['view', 't10', 's50', 'order', 'cta', 'form', 'checkout'];
const PAGES = { '/': 'landing', '/index.html': 'landing', '/thanks.html': 'thanks' };
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|pingdom|monitor/i;
const tag = (v, d) => { const s = String(v || '').toLowerCase().trim().replace(/[^a-z0-9_.-]+/g, '_').slice(0, 40); return s || d; };

export async function recordVisit(env, request, b = {}) {
  if (BOT.test(request.headers.get('user-agent') || '')) return { ok: true, skipped: 'bot' };
  const ev = EVENTS.includes(b.e) ? b.e : null; if (!ev) return { ok: false };
  const page = PAGES[String(b.p || '/')] || 'other', src = tag(b.s, 'direct'), camp = tag(b.c, '-');
  const day = new Date(Date.now() + 2 * 36e5).toISOString().slice(0, 10);   // день за Києвом (приблизно, без літнього часу)
  await env.DB.prepare('INSERT INTO visit_daily (day, page, source, campaign, ev, n) VALUES (?,?,?,?,?,1) ON CONFLICT(day, page, source, campaign, ev) DO UPDATE SET n = n + 1').bind(day, page, src, camp, ev).run();
  return { ok: true };
}

const EVK = ['view', 't10', 's50', 'order', 'cta', 'form', 'checkout'];
const kyivDay = ms => new Date(ms + 2 * 36e5).toISOString().slice(0, 10);   // день за Києвом (приблизно, без літнього часу)
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Період воронки: { days } — останні N днів включно з сьогодні, або { from, to } — дні YYYY-MM-DD за Києвом (включно). */
export function funnelRange(opt = {}, now = Date.now()) {
  const today = kyivDay(now);
  let from = DAY_RE.test(opt.from || '') ? opt.from : null, to = DAY_RE.test(opt.to || '') ? opt.to : null;
  if (!from) { const days = Math.min(366, Math.max(1, Number(opt.days) || 7)); from = kyivDay(now - (days - 1) * 864e5); to = today; }
  if (!to || to > today) to = today;
  if (from > to) [from, to] = [to, from];
  const fromMs = Date.parse(from + 'T00:00:00+02:00'), toMs = Date.parse(to + 'T00:00:00+02:00') + 864e5;
  return { from, to, fromMs, toMs, days: Math.round((toMs - fromMs) / 864e5) };
}
/** Воронка за період по джерелах і кампаніях: сесії на лендингу → 10+ с → пів сторінки → побачили форму → клік «Замовити» → почали форму → до оплати → оплатили. */
export async function funnel(env, opt = 7, now = Date.now()) {
  const rg = funnelRange(typeof opt === 'object' ? opt : { days: opt }, now), { from, to, fromMs, toMs, days } = rg;
  let rows = []; try { rows = (await env.DB.prepare("SELECT source, campaign, ev, SUM(n) n FROM visit_daily WHERE day >= ? AND day <= ? AND page = 'landing' GROUP BY source, campaign, ev").bind(from, to).all()).results || []; } catch {}
  let paid = []; try { paid = (await env.DB.prepare("SELECT COALESCE(utm_source, 'direct') source, COALESCE(utm_campaign, '-') campaign, COUNT(*) n, SUM(amount_kop) kop FROM orders WHERE status = 'paid' AND paid_at >= ? AND paid_at < ? AND archived_at IS NULL GROUP BY 1, 2").bind(fromMs, toMs).all()).results || []; } catch {}
  const blank = () => Object.fromEntries([...EVK, 'paid', 'revenue'].map(k => [k, 0]));
  const map = new Map(), get = (s, c) => { const k = s + '|' + c; if (!map.has(k)) map.set(k, { source: s, campaign: c, ...blank() }); return map.get(k); };
  for (const r of rows) { const x = get(r.source, r.campaign); if (r.ev in x) x[r.ev] += Number(r.n) || 0; }
  for (const r of paid) { const x = get(tag(r.source, 'direct'), tag(r.campaign, '-')); x.paid += Number(r.n) || 0; x.revenue += Math.round((Number(r.kop) || 0) / 100); }
  const list = [...map.values()].sort((a, b) => b.view - a.view || b.paid - a.paid);
  const total = list.reduce((t, x) => { for (const k of [...EVK, 'paid', 'revenue']) t[k] += x[k]; return t; }, { source: 'Усього', campaign: '', ...blank() });
  let drows = []; try { drows = (await env.DB.prepare("SELECT day, ev, SUM(n) n FROM visit_daily WHERE day >= ? AND day <= ? AND page = 'landing' GROUP BY day, ev ORDER BY day").bind(from, to).all()).results || []; } catch {}
  const dm = new Map(); for (const r of drows) { if (!dm.has(r.day)) dm.set(r.day, { day: r.day, ...Object.fromEntries(EVK.map(k => [k, 0])) }); const x = dm.get(r.day); if (r.ev in x) x[r.ev] += Number(r.n) || 0; }
  // перший день із подіями глибини (лічильники 10 с / прокрутки / форми з'явились 29.11.2026): до нього ці колонки порожні не тому, що ніхто не читав
  let depthSince = null; try { depthSince = (await env.DB.prepare("SELECT MIN(day) d FROM visit_daily WHERE ev IN ('t10','s50','order','cta')").first())?.d || null; } catch {}
  return { days, from, to, rows: list, total, daily: [...dm.values()], depthSince };
}
