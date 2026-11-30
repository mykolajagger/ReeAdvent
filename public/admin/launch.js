/* ---------- Запуск: воронка лендингу за обраний період, поведінка на сайті (Clarity) і готовність сервісів до реклами ---------- */
(() => {
'use strict';
const { $, esc, api, toast, errText } = window.ADM;
const ICON = { true: ['✓', 'var(--ok)'], false: ['✕', 'var(--bad)'], warn: ['!', 'var(--warn)'], opt: ['○', 'var(--muted)'] };
const pct = (a, b) => b ? Math.round(a / b * 1000) / 10 + '%' : '—';
const SRC = { direct: 'Прямі (без джерела)', meta: 'Meta (реклама)', instagram: 'Instagram', facebook: 'Facebook', google: 'Google', telegram: 'Telegram', tiktok: 'TikTok', influencer: 'Блогери', youtube: 'YouTube', threads: 'Threads', pinterest: 'Pinterest' };
// ---- Воронка лендингу за обраний період ----
const COLS = [['view', 'Перегляди'], ['t10', '10+ с'], ['s50', 'Пів сторінки'], ['order', 'Побачили форму'], ['cta', 'Клік «Замовити»'], ['form', 'Почали форму'], ['checkout', 'До оплати'], ['paid', 'Оплати']];
const TH = 'style="white-space:normal;line-height:1.2;min-width:62px;letter-spacing:.04em"';
const PERIODS = [['today', 'Сьогодні'], ['yesterday', 'Вчора'], ['7', '7 днів'], ['14', '14 днів'], ['30', '30 днів'], ['custom', 'Свій період']];
const kyivToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv' }).format(new Date());
const shift = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const fmtDay = iso => `${iso.slice(8)}.${iso.slice(5, 7)}`;
let fState = (() => { try { return JSON.parse(localStorage.getItem('adm_funnel') || 'null') || { p: '7' }; } catch { return { p: '7' }; } })();
function fQuery() {
  const t = kyivToday(), p = fState.p;
  if (p === 'today') return { from: t, to: t };
  if (p === 'yesterday') return { from: shift(t, -1), to: shift(t, -1) };
  if (p === 'custom' && fState.from && fState.to) return { from: fState.from, to: fState.to };
  const n = Number(p) || 7; return { from: shift(t, -(n - 1)), to: t };
}
function funnelBody(f) {
  const t = f.total, rows = f.rows.slice(0, 20);
  const cell = (x, k) => k === 'view' ? `<td class="num">${x.view}</td>` : `<td class="num" style="line-height:1.2">${x[k]}<div class="muted" style="font-size:11px">${x[k] ? pct(x[k], x.view) : ''}</div></td>`;
  const row = (x, b) => `<tr${b ? ' style="font-weight:600"' : ''}><td>${esc(SRC[x.source] || x.source)}${x.campaign && x.campaign !== '-' ? ` <span class="muted">· ${esc(x.campaign)}</span>` : ''}</td>${COLS.map(([k]) => cell(x, k)).join('')}<td class="num">${x.revenue ? x.revenue.toLocaleString('uk-UA') + ' ₴' : '—'}</td></tr>`;
  const max = Math.max(1, ...f.daily.map(d => d.view));
  const bars = f.daily.length > 1 ? `<div style="display:flex;gap:4px;align-items:flex-end;height:74px;margin:6px 0 2px">${f.daily.map(d => `<div title="${esc(d.day)}: ${d.view} переглядів · 10+ с ${d.t10} · форма ${d.order} · почали ${d.form} · до оплати ${d.checkout}" style="flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:3px;height:100%"><div style="width:100%;max-width:46px;height:${Math.max(3, d.view / max * 54)}px;background:var(--gold, #d6b46a);border-radius:4px 4px 0 0;opacity:.85;position:relative"><div style="position:absolute;left:0;right:0;bottom:0;height:${d.view ? Math.max(0, d.t10 / d.view * 100) : 0}%;background:#7fc79a;border-radius:0 0 0 0"></div></div><span class="muted" style="font-size:10px">${esc(fmtDay(d.day))}</span></div>`).join('')}</div><div class="muted" style="font-size:11px">Стовпчик — перегляди за день, зелена частина — ті, хто пробув 10+ секунд.</div>` : '';
  const big = (k, label) => `<div><div class="muted" style="font-size:12px">${label}</div><b style="font-size:24px">${t[k]}</b>${k === 'view' ? '' : ` <span class="muted">${pct(t[k], t.view)}</span>`}</div>`;
  const depthNote = f.depthSince && f.from < f.depthSince ? `<div class="muted" style="font-size:12px;margin-top:6px">Колонки «10+ с», «Пів сторінки», «Побачили форму» й «Клік «Замовити»» рахуються з ${esc(fmtDay(f.depthSince))}: за попередні дні вони порожні.</div>` : '';
  return `<div class="row" style="gap:18px;flex-wrap:wrap;margin:12px 0">${big('view', 'Перегляди')}${big('t10', 'Пробули 10+ с')}${big('order', 'Побачили форму')}${big('form', 'Почали форму')}${big('checkout', 'До оплати')}${big('paid', 'Оплатили')}</div>
    ${bars}${depthNote}
    ${rows.length ? `<div class="tw" style="margin-top:10px"><table><thead><tr><th>Джерело · кампанія</th>${COLS.map(([, l]) => `<th class="num" ${TH}>${l}</th>`).join('')}<th class="num" ${TH}>Виручка</th></tr></thead><tbody>${rows.map(x => row(x)).join('')}${row(t, 1)}</tbody></table></div>` : '<div class="empty" style="margin-top:8px">За цей період даних немає.</div>'}`;
}
function funnelCard() {
  return `<div class="card" id="fcard"><div class="row" style="justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:8px"><h3 style="margin:0">Воронка лендингу</h3><span class="muted" style="font-size:13px">без cookies, видно всіх відвідувачів · одна сесія = один перегляд</span></div>
    <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:10px" id="fper">${PERIODS.map(([v, l]) => `<button type="button" class="btn ${fState.p === v ? '' : 'ghost'} sm" data-per="${v}">${l}</button>`).join('')}</div>
    <div class="row" id="fcustom" style="gap:8px;flex-wrap:wrap;margin-top:8px;align-items:flex-end" ${fState.p === 'custom' ? '' : 'hidden'}><label class="f" style="margin:0">З<input type="date" id="ffrom" value="${esc(fState.from || shift(kyivToday(), -6))}" max="${kyivToday()}"></label><label class="f" style="margin:0">По<input type="date" id="fto" value="${esc(fState.to || kyivToday())}" max="${kyivToday()}"></label><button type="button" class="btn sm" id="fgo">Показати</button></div>
    <div class="muted" id="frange" style="font-size:13px;margin-top:8px"></div>
    <div id="fbody"><div class="muted" style="margin:12px 0">Завантаження…</div></div>
    <div class="muted" style="font-size:12px;margin-top:8px">Джерело береться з UTM-мітки посилання, а без неї з сайту, звідки людина прийшла (Instagram, Google…). Відсотки — від переглядів у тому ж рядку. Посилання з мітками: Соцмережі й реклама → Реклама.</div></div>`;
}
async function loadFunnel() {
  const q = fQuery(), body = $('#fbody'); if (!body) return;
  try { localStorage.setItem('adm_funnel', JSON.stringify(fState)); } catch {}
  body.innerHTML = '<div class="muted" style="margin:12px 0">Завантаження…</div>';
  try {
    const f = await api('GET', `/api/admin/funnel?from=${q.from}&to=${q.to}`);
    $('#frange').textContent = f.from === f.to ? `За ${fmtDay(f.from)}.${f.from.slice(0, 4)}` : `З ${fmtDay(f.from)} по ${fmtDay(f.to)}.${f.to.slice(0, 4)} (${f.days} дн.)`;
    body.innerHTML = funnelBody(f);
  } catch (e) { body.innerHTML = `<div class="muted" style="margin:12px 0">Не вдалося завантажити: ${esc(errText(e))}</div>`; }
}
function bindFunnel() {
  $('#fper').onclick = e => { const b = e.target.closest('[data-per]'); if (!b) return; fState.p = b.dataset.per; $('#fper').querySelectorAll('[data-per]').forEach(x => x.classList.toggle('ghost', x !== b)); $('#fcustom').hidden = fState.p !== 'custom'; if (fState.p !== 'custom' || (fState.from && fState.to)) loadFunnel(); };
  $('#fgo').onclick = () => { const a = $('#ffrom').value, b = $('#fto').value; if (!a || !b) return toast('Оберіть обидві дати'); fState = { p: 'custom', from: a <= b ? a : b, to: a <= b ? b : a }; loadFunnel(); };
  loadFunnel();
}

// ---- Clarity: поведінка на сайті (Data Export API, 1–3 дні) ----
const CL_NAMES = { Traffic: 'Трафік', ScrollDepth: 'Глибина прокрутки', EngagementTime: 'Час на сайті', DeadClickCount: 'Кліки «в нікуди»', RageClickCount: 'Роздратовані кліки', QuickbackClick: 'Швидкі повернення назад', ExcessiveScroll: 'Хаотична прокрутка', ScriptErrorCount: 'Помилки JavaScript', ErrorClickCount: 'Кліки з помилкою', PopularPages: 'Популярні сторінки', ReferrerUrl: 'Звідки прийшли', PageTitle: 'Сторінки', Browser: 'Браузери', Device: 'Пристрої', OS: 'Системи', Country: 'Країни' };
const CL_KEYS = { totalSessionCount: 'Сесій', totalBotSessionCount: 'Бот-сесій', distinctUserCount: 'Користувачів', pagesPerSessionPercentage: 'Сторінок за сесію', averageScrollDepth: 'Середня глибина, %', totalTime: 'Загальний час, с', activeTime: 'Активний час, с', sessionsCount: 'Сесій', sessionsWithMetricPercentage: '% сесій із цим', sessionsWithoutMetricPercentage: '% без цього', pagesViews: 'Переглядів', subTotal: 'Разом', url: 'Адреса', visitsCount: 'Відвідувань', name: 'Назва' };
const CL_DIMS = { '': 'Без розрізу', Device: 'Пристрій', Source: 'Джерело (utm_source)', Campaign: 'Кампанія (utm_campaign)', Channel: 'Канал', Browser: 'Браузер', OS: 'Система', URL: 'Сторінка' };
let cState = (() => { try { return JSON.parse(localStorage.getItem('adm_clarity') || 'null') || { days: 1, dim: '' }; } catch { return { days: 1, dim: '' }; } })();
const fmtVal = v => { const n = Number(v); return v !== '' && v != null && isFinite(n) ? (Math.round(n * 100) / 100).toLocaleString('uk-UA') : esc(String(v ?? '—')); };
function clarityMetric(m) {
  const info = m.info || []; if (!info.length) return '';
  const keys = [...new Set(info.flatMap(o => Object.keys(o)))];
  if (info.length === 1) return `<div style="min-width:170px;flex:1"><div class="muted" style="font-size:12px">${esc(CL_NAMES[m.name] || m.name)}</div>${keys.map(k => `<div style="font-size:14px"><b>${fmtVal(info[0][k])}</b> <span class="muted" style="font-size:12px">${esc(CL_KEYS[k] || k)}</span></div>`).join('')}</div>`;
  return `<div style="flex-basis:100%;min-width:0;max-width:100%"><h4 style="margin:12px 0 4px">${esc(CL_NAMES[m.name] || m.name)}</h4><div class="tw"><table><thead><tr>${keys.map(k => `<th${typeof info[0][k] === 'number' || isFinite(Number(info[0][k])) ? ' class="num"' : ''}>${esc(CL_KEYS[k] || k)}</th>`).join('')}</tr></thead><tbody>${info.slice(0, 15).map(o => `<tr>${keys.map(k => `<td${isFinite(Number(o[k])) && o[k] !== '' ? ' class="num"' : ''}>${fmtVal(o[k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`;
}
async function loadClarity(force) {
  const box = $('#clbody'); if (!box) return;
  try { localStorage.setItem('adm_clarity', JSON.stringify(cState)); } catch {}
  box.innerHTML = '<div class="muted" style="margin:12px 0">Завантаження…</div>';
  let c; try { c = await api('GET', `/api/admin/clarity?days=${cState.days}&dim=${encodeURIComponent(cState.dim)}${force ? '&force=1' : ''}`); } catch (e) { box.innerHTML = `<div class="muted">Не вдалося: ${esc(errText(e))}</div>`; return; }
  if (window.ADM_CLARITY_ID === undefined) { try { window.ADM_CLARITY_ID = (await (await fetch('/api/track-config')).json()).clarity || ''; } catch { window.ADM_CLARITY_ID = ''; } }
  const pid = window.ADM_CLARITY_ID;
  const link = pid ? `<a href="https://clarity.microsoft.com/projects/view/${encodeURIComponent(pid)}/dashboard" target="_blank" rel="noopener">Відкрити Clarity (записи сесій, теплові карти) ↗</a>` : '';
  if (!c.configured) {
    box.innerHTML = `<div class="muted" style="margin:10px 0">Щоб бачити тут дані Clarity, потрібен токен експорту: Clarity → <b>Settings → Data export → Generate new API token</b> (назва будь-яка). Скопіюйте токен і вставте нижче. Він зберігається на сервері й більше ніде не показується.</div>
      <div class="row" style="gap:8px;flex-wrap:wrap"><input id="cltok" type="password" autocomplete="off" placeholder="Токен Clarity Data Export" style="flex:1;min-width:240px"><button class="btn" id="clsave" type="button">Зберегти токен</button></div>${link ? `<div style="margin-top:8px">${link}</div>` : ''}`;
    $('#clsave').onclick = async () => { try { await api('POST', '/api/admin/clarity/token', { token: $('#cltok').value }); toast('Токен збережено'); loadClarity(); } catch (e) { toast(errText(e)); } };
    return;
  }
  const when = c.at ? new Date(c.at).toLocaleString('uk-UA', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
  box.innerHTML = `<div class="row" style="gap:8px;flex-wrap:wrap;align-items:flex-end;margin-top:10px">
      <label class="f" style="margin:0">Період<select id="cldays">${[1, 2, 3].map(n => `<option value="${n}" ${cState.days == n ? 'selected' : ''}>${n === 1 ? 'Останні 24 год' : `Останні ${n} дні`}</option>`).join('')}</select></label>
      <label class="f" style="margin:0">Розріз<select id="cldim">${Object.entries(CL_DIMS).map(([v, l]) => `<option value="${v}" ${cState.dim === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <button class="btn ghost sm" id="clref" type="button">Оновити зараз</button></div>
    <div class="muted" style="font-size:12px;margin-top:6px">Дані на ${esc(when)}${c.cached ? ' (збережені)' : ''} · запитів до Clarity сьогодні ${c.callsToday || 0} з ${c.limit}. Clarity віддає лише останні 1–3 дні й до 10 запитів на добу, тому дані оновлюються раз на 3 години.</div>
    ${c.warn ? `<div class="muted" style="color:var(--warn);margin-top:6px">${esc(c.warn)}</div>` : ''}
    ${(c.metrics || []).length ? `<div class="row" style="gap:16px;flex-wrap:wrap;margin-top:12px;align-items:flex-start">${c.metrics.map(clarityMetric).join('')}</div>` : '<div class="empty" style="margin-top:8px">Даних поки немає: Clarity бачить лише відвідувачів, які погодились на cookies, і показує їх із затримкою до кількох годин.</div>'}
    <div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px;margin-top:10px">${link}<a href="#" id="cldel" class="muted" style="font-size:12px">${c.fromEnv ? '' : 'Змінити токен'}</a></div>`;
  $('#cldays').onchange = () => { cState.days = Number($('#cldays').value); loadClarity(); };
  $('#cldim').onchange = () => { cState.dim = $('#cldim').value; loadClarity(); };
  $('#clref').onclick = () => loadClarity(true);
  const del = $('#cldel'); if (del) del.onclick = async e => { e.preventDefault(); if (c.fromEnv || !confirm('Прибрати збережений токен Clarity?')) return; try { await api('POST', '/api/admin/clarity/token', { token: '' }); loadClarity(); } catch (er) { toast(errText(er)); } };
}
function clarityCard() {
  return `<div class="card" style="margin-top:14px"><div class="row" style="justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:8px"><h3 style="margin:0">Поведінка на сайті · Microsoft Clarity</h3><span class="muted" style="font-size:13px">лише відвідувачі, що погодились на cookies</span></div><div id="clbody"><div class="muted" style="margin:12px 0">Завантаження…</div></div></div>`;
}
async function launch() {
  const r = await api('GET', '/api/admin/launch'), sc = r.score;
  const groups = [...new Set(r.checks.map(c => c.group))], mg = [...new Set(r.manual.map(m => m.group))];
  $('#main').innerHTML = `<div class="top"><div><h2>Реклама</h2><h1>Запуск</h1></div><div class="muted">${r.daysToLaunch > 0 ? `До старту календарів ${r.daysToLaunch} дн. (${esc(r.launch)})` : `Старт ${esc(r.launch)}`}</div></div>
  ${funnelCard()}
  ${clarityCard()}
  <div class="card" style="margin-top:14px"><div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px"><h3 style="margin:0">Підключення</h3><span class="muted">Готово ${sc.auto} з ${sc.autoTotal}${sc.blockers ? ` · <b style="color:var(--bad)">критичних: ${sc.blockers}</b>` : ''} · ○ необов’язкове</span></div>
  ${groups.map(g => `<h4 style="margin:16px 0 6px">${esc(g)}</h4>${r.checks.filter(c => c.group === g).map(c => { const [i, col] = ICON[String(c.ok)]; return `<div class="row" style="gap:10px;align-items:flex-start;padding:7px 0;border-top:1px solid var(--line)"><b style="color:${col};width:18px;text-align:center;flex:none">${i}</b><div style="flex:1;min-width:0"><div>${esc(c.label)}</div><div class="muted" style="font-size:13px">${esc(c.hint || '')}${c.where && c.ok !== true ? ` · <i>${esc(c.where)}</i>` : ''}</div></div>${c.action === 'auto_on' ? '<button type="button" class="btn sm" data-auto="1" style="flex:none">Увімкнути</button>' : ''}</div>`; }).join('')}`).join('')}</div>
  <div class="card" style="margin-top:14px"><div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px"><h3 style="margin:0">Кроки в рекламних кабінетах</h3><span class="muted">Відмічено ${sc.manual} з ${sc.manualTotal} · сайт їх не бачить, відмічайте самі</span></div>
  ${mg.map(g => `<h4 style="margin:16px 0 6px">${esc(g)}</h4>${r.manual.filter(m => m.group === g).map(m => `<label class="row" style="gap:10px;align-items:flex-start;padding:7px 0;border-top:1px solid var(--line);cursor:pointer"><input type="checkbox" data-m="${esc(m.id)}" ${m.done ? 'checked' : ''} style="margin-top:3px;flex:none"><div style="flex:1;min-width:0"><div${m.done ? ' style="color:var(--muted);text-decoration:line-through"' : ''}>${esc(m.label)}</div><div class="muted" style="font-size:13px">${esc(m.hint)}</div></div></label>`).join('')}`).join('')}
  <div class="muted" style="font-size:13px;margin-top:10px">Покрокові інструкції: marketing/ads/setup.md у репозиторії.</div></div>`;
  bindFunnel(); loadClarity();
  $('#main').onclick = async e => { const b = e.target.closest('[data-auto]'); if (!b) return; b.disabled = true; try { await api('POST', '/api/admin/instagram/auto', { on: true }); toast('Автопублікацію ввімкнено'); launch(); } catch (er) { b.disabled = false; toast(errText(er)); } };
  $('#main').onchange = async e => { const cb = e.target.closest('input[data-m]'); if (!cb) return; try { await api('POST', '/api/admin/launch', { id: cb.dataset.m, done: cb.checked }); toast(cb.checked ? 'Відмічено' : 'Знято'); launch(); } catch (er) { cb.checked = !cb.checked; toast(errText(er)); } };
}
window.ADM.views.launch = launch;
})();
