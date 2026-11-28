// Налаштування календаря після оплати (швидке замовлення): імена, пошта партнера, країна/область/місто, дата старту.
// Режим «для нас» — партнер отримує запрошення поштою; «у подарунок» — покупець отримує цифрове запрошення й дарує сам.
(() => {
const $ = s => document.querySelector(s);
const qs = new URLSearchParams(location.search), OID = qs.get('o') || '', KEY = qs.get('k') || '';
let LANG = 'uk', STORED = false; try { const s = localStorage.getItem('lang'); STORED = s === 'en' || s === 'uk'; LANG = s === 'en' || s === 'uk' ? s : (/^uk/i.test(navigator.language || '') ? 'uk' : 'en'); } catch {}
const L = (uk, en) => LANG === 'en' ? en : uk;
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’'‘`ʼ]/g, '').trim();
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function hilite(label, q) { const i = norm(label).indexOf(q); return q && i >= 0 ? esc(label.slice(0, i)) + '<mark>' + esc(label.slice(i, i + q.length)) + '</mark>' + esc(label.slice(i + q.length)) : esc(label); }

/** Поле з підказками (як у формі на головній). */
function combo(input, list, getItems, { minChars = 0, max = 60, onPick, onFree } = {}) {
  let shown = [], active = -1, picked = null;
  const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); active = -1; };
  function open() {
    const q = norm(input.value), items = getItems() || [];
    if (q.length < minChars) { close(); return; }
    const starts = [], contains = [];
    for (const it of items) { const ks = it.keys || [it.label]; let best = -1; for (const k of ks) { const i = norm(k).indexOf(q); if (i >= 0 && (best < 0 || i < best)) best = i; } if (best === 0 || !q) starts.push(it); else if (best > 0) contains.push(it); }
    const byLen = (x, y) => norm(x.label).length - norm(y.label).length || x.label.localeCompare(y.label);
    if (q) { starts.sort(byLen); contains.sort(byLen); }
    shown = [...starts, ...contains].slice(0, max); active = shown.length && q ? 0 : -1;
    list.innerHTML = shown.length ? shown.map((it, i) => `<li role="option" data-i="${i}" class="${i === active ? 'on' : ''}"><span>${hilite(it.label, q)}</span>${it.hint ? `<small>${esc(it.hint)}</small>` : ''}</li>`).join('') : (q && items.length ? `<li class="none">${L('Нічого не знайдено: можна ввести вручну', 'Nothing found: you can type it in')}</li>` : '');
    list.hidden = !list.innerHTML; input.setAttribute('aria-expanded', String(!list.hidden));
  }
  function pick(i) { const it = shown[i]; if (!it) return; picked = it; input.value = it.label; close(); onPick && onPick(it); }
  input.addEventListener('input', () => { picked = null; open(); onFree && onFree(input.value); });
  input.addEventListener('focus', open);
  input.addEventListener('blur', () => setTimeout(() => {
    close(); const q = norm(input.value);
    if (!picked && q) { const exact = (getItems() || []).find(it => (it.keys || [it.label]).some(k => norm(k) === q)); if (exact) { picked = exact; input.value = exact.label; onPick && onPick(exact); } }
  }, 150));
  input.addEventListener('keydown', e => {
    if (list.hidden && e.key === 'ArrowDown') { open(); return; }
    if (list.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); active = (active + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length; [...list.children].forEach((li, i) => li.classList.toggle('on', i === active)); list.children[active]?.scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); pick(active); }
    else if (e.key === 'Escape') close();
  });
  list.addEventListener('mousedown', e => { const li = e.target.closest('li[data-i]'); if (li) { e.preventDefault(); pick(+li.dataset.i); } });
  return { reset(v = '') { input.value = v; picked = null; }, getPicked: () => picked, set(it) { picked = it; input.value = it ? it.label : ''; } };
}

const box = $('#box');
const msg = (eyebrow, title, body, extra = '') => { box.innerHTML = `<div class="center">${eyebrow ? `<div class="eyebrow">${eyebrow}</div>` : ''}<h2>${title}</h2>${body ? `<p class="muted" style="max-width:440px">${body}</p>` : ''}${extra}</div>`; };
const ERR = {
  bad_names: L('Вкажіть обидва імені.', 'Enter both names.'), bad_email: L('Перевірте пошту партнера(ки).', 'Check your partner’s email.'),
  same_email: L('Пошти мають бути різні: у кожного своя.', 'The emails must differ: one each.'), bad_city: L('Вкажіть місто.', 'Enter the city.'),
  bad_region: L('Оберіть область зі списку.', 'Choose a region from the list.'), region_occupied: L('На жаль, ми не обслуговуємо тимчасово окуповані території України.', 'Unfortunately, we do not serve the temporarily occupied territories of Ukraine.'),
  country_blocked: L('На жаль, ми не можемо працювати з цією країною.', 'Unfortunately, we cannot serve this country.'), bad_date: L('Оберіть дату старту: від завтра і не пізніше ніж за 90 днів.', 'Choose a start date from tomorrow and within 90 days.'),
  already_done: L('Календар уже налаштовано.', 'The calendar is already set up.'), too_many: L('Забагато спроб. Спробуйте за годину.', 'Too many attempts. Try again in an hour.'),
  not_paid: L('Оплату ще не підтверджено. Зачекайте хвилину.', 'The payment is not confirmed yet. Please wait a minute.'), e_country: L('Оберіть країну зі списку.', 'Choose a country from the list.')
};

async function load() {
  if (!OID || !KEY) return msg('', L('Посилання неповне', 'The link is incomplete'), L('Відкрийте налаштування з листа, який ми надіслали після оплати.', 'Open the setup from the email we sent after payment.'));
  for (let i = 0; i < 40; i++) {
    let r, j;
    try { r = await fetch(`/api/setup/${encodeURIComponent(OID)}?k=${encodeURIComponent(KEY)}`); j = await r.json(); } catch { j = null; }
    if (r && r.status === 404) return msg('', L('Посилання недійсне', 'This link is not valid'), L('Відкрийте налаштування з листа після оплати або напишіть нам на support@reeadvent.fun.', 'Open the setup from the email sent after payment, or write to support@reeadvent.fun.'));
    if (j && j.ok) {
      if (j.lang && !STORED) LANG = j.lang;
      if (j.done) return msg(L('Готово', 'Done'), L('Календар уже налаштовано', 'The calendar is already set up'), L('Увійти можна за посиланням чи кодом із листа.', 'Sign in with the link or code from the email.'), `<a class="btn" href="/app/" style="text-decoration:none">${L('Перейти до календаря', 'Go to the calendar')}</a>`);
      if (j.paid) return form(j);
      msg('', L('Чекаємо на підтвердження оплати…', 'Waiting for the payment confirmation…'), L('Зазвичай це кілька секунд.', 'Usually this takes a few seconds.'), '<div class="spinner"></div>');
    }
    await new Promise(r => setTimeout(r, 3000));
  }
  msg('', L('Оплату ще не підтверджено', 'The payment is not confirmed yet'), L('Коли банк підтвердить оплату, ми надішлемо лист із посиланням на налаштування.', 'Once the bank confirms the payment, we will email you the setup link.'));
}

function form(info) {
  document.documentElement.lang = LANG;
  box.innerHTML = `
  <div class="eyebrow">${L('Оплату отримано ✓', 'Payment received ✓')}</div>
  <h2 style="margin:8px 0 6px">${L('Налаштуймо ваш календар', 'Let’s set up your calendar')}</h2>
  <p class="muted" style="margin:0 0 18px">${L('Хвилина — і готово. Усе можна буде побачити в листі.', 'One minute and you are done. Everything will also be in your email.')}</p>
  <form id="sf" class="card sf" novalidate>
    <div class="modes" role="radiogroup">
      <label class="mode"><input type="radio" name="mode" value="us"><span><b>${L('Для нас двох', 'For the two of us')}</b><small>${L('Партнер(ка) отримає запрошення на пошту', 'Your partner gets an invitation by email')}</small></span></label>
      <label class="mode"><input type="radio" name="mode" value="gift"><span><b>${L('🎁 У подарунок', '🎁 As a gift')}</b><small>${L('Ви отримаєте цифрове запрошення з QR-кодом і подаруєте самі', 'You get a digital invitation with a QR code and give it yourself')}</small></span></label>
    </div>
    <div class="f2">
      <div class="fld"><label for="nameA">${L('Ваше ім’я', 'Your name')}</label><input id="nameA" maxlength="30" autocomplete="given-name" required></div>
      <div class="fld"><label for="nameB">${L('Ім’я партнера(ки)', 'Partner’s name')}</label><input id="nameB" maxlength="30" autocomplete="off" required></div>
    </div>
    <div class="fld" id="ebw"><label for="emailB">${L('Пошта партнера(ки)', 'Partner’s email')}</label><input id="emailB" type="email" inputmode="email" autocomplete="off"><small>${L('Надішлемо запрошення заповнити свою анкету. Ваша пошта:', 'We will send an invitation to fill in their questionnaire. Your email:')} ${esc(info.email)}</small></div>
    <p class="gnote" id="gnote" hidden>${L('Партнер(ка) нічого від нас не отримає. Свою пошту він(вона) вкаже сам(а), коли відкриє подарунок.', 'Your partner will get nothing from us. They will enter their own email when opening the gift.')}</p>
    <div class="fld combo"><label for="country">${L('Країна', 'Country')}</label><input id="country" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false"><ul class="cbx" id="country-list" role="listbox" hidden></ul></div>
    <div class="f2">
      <div class="fld combo"><label for="region" id="rlabel">${L('Область', 'Region')}</label><input id="region" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false" placeholder="${L('Почніть вводити…', 'Start typing…')}"><ul class="cbx" id="region-list" role="listbox" hidden></ul></div>
      <div class="fld combo"><label for="city">${L('Місто', 'City')}</label><input id="city" maxlength="60" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false" placeholder="${L('Почніть вводити…', 'Start typing…')}"><ul class="cbx" id="city-list" role="listbox" hidden></ul><small>${L('Для подарунків і місць поруч із вами', 'For gifts and places near you')}</small></div>
    </div>
    <div class="fld"><label for="startDate">${L('Дата старту', 'Start date')}</label><input id="startDate" type="date" required><small>${L('Перше вікно відкриється цього дня о 07:00, далі щодня 24 дні.', 'The first window opens that day at 07:00, then daily for 24 days.')}</small></div>
    <p class="err" id="serr"></p>
    <button class="btn" id="sb" style="width:100%"></button>
  </form>`;
  const modeSel = () => document.querySelector('input[name=mode]:checked').value;
  const syncMode = () => { const g = modeSel() === 'gift'; $('#ebw').hidden = g; $('#gnote').hidden = !g; $('#sb').textContent = g ? L('Створити подарунок', 'Create the gift') : L('Створити календар', 'Create the calendar'); };
  document.querySelector(`input[name=mode][value=${info.mode === 'gift' ? 'gift' : 'us'}]`).checked = true;
  document.querySelectorAll('input[name=mode]').forEach(r => r.addEventListener('change', syncMode)); syncMode();
  const sd = $('#startDate'); sd.min = info.minStart; sd.max = info.maxStart;
  sd.value = info.minStart <= '2026-12-01' && '2026-12-01' <= info.maxStart ? '2026-12-01' : info.minStart;

  // країна → область → місто
  const cIn = $('#country'), rIn = $('#region'), yIn = $('#city');
  let countryCode = null, geo = null, regionItem = null, geoReq = 0;
  const dn = new Intl.DisplayNames([LANG], { type: 'region' }), dnEn = new Intl.DisplayNames(['en'], { type: 'region' }), dnUk = new Intl.DisplayNames(['uk'], { type: 'region' });
  const isUA = () => countryCode === 'UA', OCC = ['43', '14', '09'];
  const regionLabel = r => (isUA() && LANG === 'uk' && r[2]) ? r[2] : r[1];
  const countryItems = () => (window.COUNTRIES || ['UA']).map(c => ({ code: c, label: dn.of(c) || c, keys: [dnUk.of(c), dnEn.of(c), c] })).sort((a, b) => (a.code === 'UA' ? -1 : b.code === 'UA' ? 1 : a.label.localeCompare(b.label, LANG)));
  const regionItems = () => geo ? geo.r.filter(r => !(isUA() && OCC.includes(r[0]))).map(r => ({ code: r[0], label: regionLabel(r), value: isUA() ? (r[2] || r[1]) : r[1], keys: [r[1], r[2]].filter(Boolean) })) : [];
  const cityItems = () => {
    if (!geo) return [];
    const rows = (regionItem ? geo.c.filter(c => c[1] === regionItem.code) : geo.c).filter(c => !(isUA() && OCC.includes(c[1])));
    return rows.map(c => ({ label: (isUA() && LANG === 'uk' && c[4]) ? c[4] : c[0], region: c[1], keys: [c[0], c[4]].filter(Boolean), hint: regionItem ? '' : (geo.r.find(r => r[0] === c[1]) ? regionLabel(geo.r.find(r => r[0] === c[1])) : '') }));
  };
  const rCombo = combo(rIn, $('#region-list'), regionItems, { onPick: it => { regionItem = it; if (yIn.value && !cityItems().some(c => norm(c.label) === norm(yIn.value))) yCombo.reset(); }, onFree: v => { if (!v) regionItem = null; } });
  const yCombo = combo(yIn, $('#city-list'), cityItems, { minChars: 1, onPick: it => { if (!regionItem && it.region && geo) { const r = geo.r.find(x => x[0] === it.region); if (r) { regionItem = { code: r[0], label: regionLabel(r), value: isUA() ? (r[2] || r[1]) : r[1] }; rCombo.set(regionItem); } } } });
  async function selectCountry(code) {
    countryCode = code; regionItem = null; geo = null; rCombo.reset(); yCombo.reset();
    $('#rlabel').textContent = code === 'UA' ? L('Область', 'Region') : L('Регіон / штат', 'Region / state');
    const my = ++geoReq; try { const r = await fetch(`/geo/${code}.json`); if (r.ok && my === geoReq) geo = await r.json(); } catch {}
  }
  const cCombo = combo(cIn, $('#country-list'), countryItems, { onPick: it => selectCountry(it.code) });
  const cc = /^[A-Z]{2}$/.test(info.country) ? info.country : 'UA';
  cCombo.set({ code: cc, label: dn.of(cc) || cc }); selectCountry(cc);
  setTimeout(() => $('#nameA').focus({ preventScroll: true }), 50);

  $('#sf').addEventListener('submit', async e => {
    e.preventDefault();
    const v = id => $('#' + id).value.trim(), err = $('#serr'), mode = modeSel(); err.textContent = '';
    if (!countryCode) return void (err.textContent = ERR.e_country);
    if (!v('nameA') || !v('nameB')) return void (err.textContent = ERR.bad_names);
    if (mode === 'us' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v('emailB'))) { err.textContent = ERR.bad_email; $('#emailB').focus(); return; }
    let region = regionItem && norm(regionItem.label) === norm(rIn.value) ? regionItem.value : v('region');
    if (isUA()) { const m = regionItems().find(x => norm(x.label) === norm(rIn.value) || x.keys.some(k => norm(k) === norm(rIn.value))); if (!m) { err.textContent = ERR.bad_region; rIn.focus(); return; } region = m.value; }
    const cp = yCombo.getPicked(), city = cp && norm(cp.label) === norm(yIn.value) ? cp.label : v('city');
    if (!city) { err.textContent = ERR.bad_city; yIn.focus(); return; }
    const body = { k: KEY, mode, nameA: v('nameA'), nameB: v('nameB'), emailB: mode === 'us' ? v('emailB') : '', country: countryCode, region, city, startDate: sd.value, lang: LANG, tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Kyiv' };
    const b = $('#sb'); b.disabled = true;
    try {
      const r = await fetch(`/api/setup/${encodeURIComponent(OID)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json();
      if (!j.ok) throw new Error(j.error);
      window.raTrack && window.raTrack('setup', { mode });
      if (j.giftUrl) { location.href = j.giftUrl; return; }
      window.scrollTo(0, 0);
      msg(L('Готово 🎉', 'Done 🎉'), L('Календар створено', 'Your calendar is ready'),
        L(`Запрошення для <b>${esc(body.nameB)}</b> вже летить на ${esc(body.emailB)}. Тепер ваша анкета: 3 хвилини, і календар знатиме, що вам подобається.`, `An invitation for <b>${esc(body.nameB)}</b> is on its way to ${esc(body.emailB)}. Now your questionnaire: 3 minutes, and the calendar will know what you like.`),
        `<a class="btn" href="/app/" style="text-decoration:none">${L('Заповнити анкету', 'Fill in the questionnaire')}</a>`);
      window.confetti && window.confetti(innerWidth / 2, 200, 120);
    } catch (er) { err.textContent = ERR[er.message] || L('Не вдалося зберегти. Спробуйте ще раз.', 'Could not save. Please try again.'); b.disabled = false; }
  });
}
load();
})();
