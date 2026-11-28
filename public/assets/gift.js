// Подарункове запрошення (режим «у подарунок»). ?t=ТОКЕН — запрошення; &own=1 — перегляд покупцем (як подарувати).
// Отримувач натискає «Відкрити подарунок», за потреби вводить свою пошту й потрапляє у свою анкету.
(() => {
const $ = s => document.querySelector(s);
const qs = new URLSearchParams(location.search), TOK = qs.get('t') || '', OWN = qs.get('own') === '1';
let LANG = 'uk', STORED = false; try { const s = localStorage.getItem('lang'); STORED = s === 'en' || s === 'uk'; LANG = STORED ? s : (/^uk/i.test(navigator.language || '') ? 'uk' : 'en'); } catch {}
const L = (uk, en) => LANG === 'en' ? en : uk;
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const box = $('#box'), shareUrl = `${location.origin}/gift.html?t=${encodeURIComponent(TOK)}`;
const fail = (t, b) => { box.innerHTML = `<div class="center"><h2>${t}</h2><p class="muted" style="max-width:420px">${b}</p></div>`; };
const fmtDate = d => { const [y, m, dd] = d.split('-').map(Number); return new Date(Date.UTC(y, m - 1, dd)).toLocaleDateString(LANG === 'en' ? 'en-GB' : 'uk-UA', { day: 'numeric', month: 'long', timeZone: 'UTC' }); };

async function load() {
  if (!/^[\w-]{20,80}$/.test(TOK)) return fail(L('Посилання неповне', 'The link is incomplete'), L('Перевірте, що посилання скопійовано повністю.', 'Make sure the whole link was copied.'));
  let j; try { const r = await fetch('/api/gift/' + encodeURIComponent(TOK)); j = await r.json(); } catch { return fail(L('Немає з’єднання', 'No connection'), L('Спробуйте ще раз за хвилину.', 'Try again in a minute.')); }
  if (!j || !j.ok) return fail(L('Запрошення недійсне', 'This invitation is not valid'), L('Можливо, строк його дії минув. Напишіть нам: support@reeadvent.fun.', 'It may have expired. Write to us: support@reeadvent.fun.'));
  if (j.lang && !STORED) LANG = j.lang;
  document.documentElement.lang = LANG; document.title = L(`Подарунок для ${j.to} · ReeAdvent`, `A gift for ${j.to} · ReeAdvent`);
  let qr = ''; try { const q = window.qrcode(0, 'M'); q.addData(shareUrl); q.make(); qr = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true, alt: 'QR' }); } catch {}
  box.innerHTML = `
  <div class="inv" id="inv">
    <div class="bow">🎁</div>
    <div class="eyebrow">${L('Подарунок для', 'A gift for')}</div>
    <div class="to">${esc(j.to)}</div>
    <p class="from">${L('з любов’ю', 'with love')}, ${esc(j.from)} ♥</p>
    <div class="what">${L('Адвент-календар лише для вас двох', 'An advent calendar just for the two of you')}</div>
    <p class="muted" style="margin:0 0 8px;font-size:14px">${L('24 дні маленьких сюрпризів: подарунки, побачення, питання й ігри, складені під вас обох.', '24 days of little surprises: gifts, dates, questions and games made for both of you.')}</p>
    <span class="date">${L('Старт', 'Starts')} ${esc(fmtDate(j.startDate))}</span>
    ${qr ? `<div class="qr">${qr}</div><p class="qrh">${L('Відскануйте камерою телефону', 'Scan with your phone camera')}</p>` : '<div style="height:20px"></div>'}
    ${OWN ? '' : `<button class="btn noprint" id="open" style="width:100%">${L('Відкрити подарунок', 'Open the gift')}</button><div class="claim noprint" id="claim" hidden></div>`}
    <div class="seal">ReeAdvent</div>
  </div>
  ${OWN ? `<div class="own card">
    <div class="eyebrow">${L('Як подарувати', 'How to give it')}</div>
    <ol>
      <li>${L('Покажіть цю сторінку, надішліть посилання в месенджері або роздрукуйте її: QR-код веде на запрошення.', 'Show this page, send the link in a messenger or print it: the QR code opens the invitation.')}</li>
      <li>${L('Не відкривайте подарунок самі: кнопка «Відкрити подарунок» — це особистий вхід вашої половинки.', 'Do not open the gift yourself: the «Open the gift» button is your partner’s personal sign-in.')}</li>
      <li>${L('Подарунок треба відкрити до старту, щоб заповнити свою анкету (3 хвилини).', 'It should be opened before the start to fill in the questionnaire (3 minutes).')}</li>
    </ol>
    <div class="row"><button class="btn" id="share">${L('Надіслати', 'Send')}</button><button class="btn ghost" id="copy">${L('Копіювати посилання', 'Copy the link')}</button></div>
    <div class="row"><button class="btn ghost sm" id="print">${L('Роздрукувати', 'Print')}</button><a class="btn ghost sm" href="/app/" style="text-decoration:none;text-align:center">${L('Моя анкета →', 'My questionnaire →')}</a></div>
    <p class="muted" id="om" style="font-size:13px;min-height:1.2em;margin:0"></p>
  </div>` : ''}`;
  if (OWN) {
    const om = $('#om');
    const copy = async () => { try { await navigator.clipboard.writeText(shareUrl); om.textContent = L('Посилання скопійовано.', 'Link copied.'); } catch { om.textContent = shareUrl; } };
    $('#copy').onclick = copy; $('#print').onclick = () => window.print();
    $('#share').onclick = async () => { if (navigator.share) { try { await navigator.share({ title: L('Подарунок для тебе', 'A gift for you'), text: L(`${j.to}, у мене для тебе подарунок 🎁`, `${j.to}, I have a gift for you 🎁`), url: shareUrl }); } catch {} } else copy(); };
    return;
  }
  window.confetti && setTimeout(() => window.confetti(innerWidth / 2, 160, 90), 400);
  $('#open').onclick = () => claim();
}

async function claim(email) {
  const b = $('#open'), c = $('#claim'); b.disabled = true;
  let j; try { const r = await fetch('/api/auth/invite', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(email ? { token: TOK, email } : { token: TOK }) }); j = await r.json(); } catch { j = { error: 'net' }; }
  if (j.ok) { try { localStorage.setItem('lang', LANG); } catch {} location.href = '/app/'; return; }
  if (j.needsEmail || j.error === 'same_email') {
    b.hidden = true; c.hidden = false;
    if (!c.innerHTML) {
      c.innerHTML = `<div class="fld"><label for="em">${L('Ваша пошта', 'Your email')}</label><input id="em" type="email" inputmode="email" autocomplete="email"><small>${L('Для входу з іншого пристрою й нагадувань про нові вікна.', 'For signing in from another device and reminders about new windows.')}</small></div><p class="err" id="ce"></p><button class="btn" id="go" style="width:100%">${L('Відкрити', 'Open')}</button>`;
      $('#go').onclick = () => { const v = $('#em').value.trim(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { $('#ce').textContent = L('Перевірте пошту.', 'Check the email.'); return; } $('#go').disabled = true; claim(v); };
      $('#em').focus();
    }
    $('#ce').textContent = j.error === 'same_email' ? L('Це пошта того, хто дарує. Вкажіть свою.', 'This is the giver’s email. Enter your own.') : '';
    if ($('#go')) $('#go').disabled = false;
    return;
  }
  b.disabled = false; if ($('#go')) $('#go').disabled = false;
  const msg = j.error === 'bad_token' ? L('Запрошення недійсне.', 'This invitation is not valid.') : L('Не вдалося відкрити. Спробуйте ще раз.', 'Could not open it. Please try again.');
  if ($('#ce')) $('#ce').textContent = msg; else alert(msg);
}
load();
})();
