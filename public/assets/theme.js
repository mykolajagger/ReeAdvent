/* Світла / темна тема для всього сервісу. Підключається в <head> (до стилів), щоб сторінка одразу малювалась у потрібній темі.
   За замовчуванням — як на пристрої (prefers-color-scheme); якщо пристрій тему не повідомляє — світла. Вибір кнопкою зберігається (localStorage ra_theme).
   Кнопка: у місця з атрибутом data-theme-btn або, якщо на <body> є data-theme-float, — у правий верхній кут смуги з логотипом. */
(function () {
  var d = document.documentElement, KEY = 'ra_theme';
  var saved = function () { try { var v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' ? v : null; } catch (e) { return null; } };
  function apply(t) {
    d.dataset.theme = t;
    var m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', t === 'dark' ? '#0a0908' : '#14120f');
    var bs = document.querySelectorAll('.tt'); for (var i = 0; i < bs.length; i++) bs[i].setAttribute('aria-pressed', String(t === 'dark'));
  }
  // Без вибору людини — як на пристрої (світла/темна тема телефона); якщо пристрій не повідомляє тему — світла
  var mq = null; try { mq = matchMedia('(prefers-color-scheme: dark)'); } catch (e) {}
  var sys = function () { return mq && mq.matches ? 'dark' : 'light'; };
  apply(saved() || sys());
  // поки людина сама не обрала тему, сайт іде за пристроєм і змінюється разом із ним
  if (mq) { var onSys = function () { if (!saved()) { apply(sys()); dispatchEvent(new Event('themechange')); } }; if (mq.addEventListener) mq.addEventListener('change', onSys); else if (mq.addListener) mq.addListener(onSys); }
  window.raTheme = {
    get: function () { return d.dataset.theme; },
    set: function (t) { try { localStorage.setItem(KEY, t); } catch (e) {} apply(t); dispatchEvent(new Event('themechange')); },
    toggle: function () { this.set(d.dataset.theme === 'dark' ? 'light' : 'dark'); }
  };
  var en = function () { return d.lang === 'en'; };
  var SVG = '<svg class="moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg><svg class="sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></svg>';
  function make(cls) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'tt' + (cls ? ' ' + cls : '');
    b.setAttribute('aria-label', en() ? 'Light or dark theme' : 'Світла або темна тема'); b.title = en() ? 'Light / dark theme' : 'Світла / темна тема';
    b.setAttribute('aria-pressed', String(d.dataset.theme === 'dark')); b.innerHTML = SVG;
    b.addEventListener('click', function () { window.raTheme.toggle(); });
    return b;
  }
  function mount() {
    var slots = document.querySelectorAll('[data-theme-btn]');
    for (var i = 0; i < slots.length; i++) if (!slots[i].querySelector('.tt')) slots[i].appendChild(make());
    if (document.body && document.body.hasAttribute('data-theme-float') && !document.querySelector('.tt-float')) document.body.appendChild(make('tt-float'));
  }
  window.raTheme.mount = mount;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
