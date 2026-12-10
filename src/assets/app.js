/* 계산기 페이지: 입력 수집 → CALC[slug] 호출 → 계산서 렌더링 */
(function () {
  'use strict';
  var form = document.getElementById('calc-form');
  if (!form || !window.CALC) return;
  var slug = form.dataset.slug;
  var body = document.getElementById('r-body');
  var tableBox = document.getElementById('r-table');
  var copied = document.getElementById('copied');
  var lastText = '';

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }

  // 'today', 'today-3y', 'today+100d' 같은 기본값 토큰을 실제 날짜로
  function resolveDate(token) {
    var m = /^today(?:([+-]\d+)([dmy]))?$/.exec(token);
    if (!m) return token;
    var d = new Date();
    if (m[1]) {
      var n = parseInt(m[1], 10);
      if (m[2] === 'd') d.setDate(d.getDate() + n);
      else if (m[2] === 'm') d.setMonth(d.getMonth() + n);
      else d.setFullYear(d.getFullYear() + n);
    }
    return iso(d);
  }

  function korMoney(n) {
    if (!n || n < 10000) return '';
    var eok = Math.floor(n / 100000000), man = Math.floor(n % 100000000 / 10000), rest = n % 10000;
    var s = [];
    if (eok) s.push(eok.toLocaleString('ko-KR') + '억');
    if (man) s.push(man.toLocaleString('ko-KR') + '만');
    if (rest) s.push(rest.toLocaleString('ko-KR'));
    return s.join(' ') + '원';
  }

  function moneyValue(el) { return Number(el.value.replace(/[^\d]/g, '')) || 0; }

  function formatMoney(el) {
    var digits = el.value.replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '').slice(0, 15);
    el.value = digits ? Number(digits).toLocaleString('ko-KR') : '';
    var kor = form.querySelector('[data-kor-for="' + el.name + '"]');
    if (kor) kor.textContent = korMoney(Number(digits));
  }

  function values() {
    var v = {};
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name) return;
      if (el.type === 'radio') { if (el.checked) v[el.name] = el.value; }
      else if (el.dataset.type === 'money') v[el.name] = moneyValue(el);
      else v[el.name] = el.value;
    });
    return v;
  }

  function applyVisibility(v) {
    Array.prototype.forEach.call(form.querySelectorAll('[data-show-field]'), function (el) {
      el.hidden = v[el.dataset.showField] !== el.dataset.showValue;
    });
  }

  // ── 입력값 기억(브라우저에만 저장)과 링크 공유 ──
  var KEY = 'ilhan:' + slug;
  function fieldsToSave() {
    var v = {};
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name || el.tagName === 'TEXTAREA') return;
      if (el.type === 'radio') { if (el.checked) v[el.name] = el.value; }
      else if (el.dataset.type === 'money') v[el.name] = String(moneyValue(el));
      else v[el.name] = el.value;
    });
    return v;
  }
  function applySaved(v) {
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name || el.tagName === 'TEXTAREA' || !Object.prototype.hasOwnProperty.call(v, el.name)) return;
      var val = String(v[el.name]).slice(0, 40);
      if (el.type === 'radio') { if (el.value === val) el.checked = true; }
      else if (el.tagName === 'SELECT') { if (Array.prototype.some.call(el.options, function (o) { return o.value === val; })) el.value = val; }
      else if (el.type === 'date') { if (/^\d{4}-\d{2}-\d{2}$/.test(val)) el.value = val; }
      else if (el.dataset.type === 'money') { el.value = val.replace(/[^\d]/g, ''); formatMoney(el); }
      else if (/^-?\d*\.?\d*$/.test(val)) el.value = val;
    });
  }
  function fromUrl() {
    if (!location.search || location.search.length < 2) return null;
    var v = {}, has = false;
    location.search.slice(1).split('&').forEach(function (kv) {
      var i = kv.indexOf('=');
      if (i < 1) return;
      try { v[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1)); has = true; } catch (e) { /* 잘못된 값은 무시 */ }
    });
    return has ? v : null;
  }
  function fromStore() {
    try { var raw = localStorage.getItem(KEY); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(fieldsToSave())); } catch (e) { /* 저장을 막아 둔 브라우저 */ }
  }
  function shareUrl() {
    var v = fieldsToSave();
    var q = Object.keys(v).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(v[k]); }).join('&');
    return location.origin + location.pathname + (q ? '?' + q : '');
  }
  function copyText(text, okMsg) {
    var done = function () { copied.textContent = okMsg; setTimeout(function () { copied.textContent = ''; }, 2500); };
    var fail = function () { copied.textContent = '복사하지 못했습니다. 직접 선택해 복사해 주세요.'; };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fail);
    else {
      var ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (err) { fail(); }
      document.body.removeChild(ta);
    }
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function render() {
    var v = values();
    applyVisibility(v);
    var r;
    try { r = window.CALC[slug](v); } catch (e) { r = { error: '계산하지 못했습니다. 입력값을 다시 확인해 주세요.' }; }
    body.textContent = '';
    tableBox.textContent = '';
    lastText = '';
    if (r.empty || r.error) {
      body.appendChild(el('p', r.error ? 'r-error' : 'r-empty', r.error || r.empty));
      return;
    }
    var lines = [];
    var dl = el('dl', 'r-rows');
    (r.rows || []).forEach(function (row) {
      var div = el('div', 'r-row' + (row.k ? ' is-' + row.k : ''));
      div.appendChild(el('dt', '', row.l));
      div.appendChild(el('dd', '', row.v));
      dl.appendChild(div);
      lines.push(row.l + ': ' + row.v);
    });
    body.appendChild(dl);
    var total = el('div', 'r-total');
    total.appendChild(el('span', 'r-total-label', r.head.label));
    total.appendChild(el('strong', 'r-total-value', r.head.value));
    body.appendChild(total);
    if (r.note) body.appendChild(el('p', 'r-note', r.note));
    lastText = '[' + document.querySelector('h1').textContent + ']\n' + r.head.label + ': ' + r.head.value + '\n' + lines.join('\n') + '\n' + shareUrl();

    if (r.table) {
      var wrap = el('div', 'schedule');
      wrap.appendChild(el('h2', '', r.table.caption));
      var scroller = el('div', 'schedule-scroll');
      scroller.tabIndex = 0;
      var t = el('table');
      var tr = el('tr');
      r.table.head.forEach(function (h) { tr.appendChild(el('th', '', h)); });
      var thead = el('thead'); thead.appendChild(tr); t.appendChild(thead);
      var tb = el('tbody');
      r.table.body.forEach(function (cells) {
        var row = el('tr');
        cells.forEach(function (c) { row.appendChild(el('td', '', c)); });
        tb.appendChild(row);
      });
      t.appendChild(tb); scroller.appendChild(t); wrap.appendChild(scroller);
      tableBox.appendChild(wrap);
    }
  }

  function setDefaults() {
    Array.prototype.forEach.call(form.querySelectorAll('input[type="date"]'), function (d) {
      d.value = resolveDate(d.dataset.default || '');
    });
    Array.prototype.forEach.call(form.querySelectorAll('[data-type="money"]'), formatMoney);
  }

  form.addEventListener('input', function (e) {
    if (e.target.dataset && e.target.dataset.type === 'money') formatMoney(e.target);
    render(); save();
  });
  form.addEventListener('change', function () { render(); save(); });
  form.addEventListener('submit', function (e) { e.preventDefault(); });

  document.getElementById('reset').addEventListener('click', function () {
    HTMLFormElement.prototype.reset.call(form); // 버튼 id가 reset이라 form.reset은 버튼을 가리킨다
    setDefaults();
    try { localStorage.removeItem(KEY); } catch (e) { /* 무시 */ }
    if (location.search && history.replaceState) history.replaceState(null, '', location.pathname);
    render();
  });

  document.getElementById('copy').addEventListener('click', function () {
    if (!lastText) { copied.textContent = '복사할 결과가 없습니다.'; return; }
    copyText(lastText, '결과를 복사했습니다.');
  });
  var shareBtn = document.getElementById('share');
  if (shareBtn) shareBtn.addEventListener('click', function () {
    var link = shareUrl();
    if (navigator.share && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
      navigator.share({ title: document.title, url: link }).catch(function () { /* 취소 */ });
    } else copyText(link, '이 입력값이 담긴 링크를 복사했습니다.');
  });

  var now = new Date();
  document.getElementById('r-date').textContent = now.getFullYear() + '.' + pad(now.getMonth() + 1) + '.' + pad(now.getDate());
  setDefaults();
  var initial = fromUrl() || fromStore();
  if (initial) applySaved(initial);
  render();
})();
