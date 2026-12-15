/* 알바 달력: 달력에 근무시간을 기록하고 주휴수당·예상 급여를 계산. 기록은 이 브라우저에만 저장. */
(function () {
  'use strict';
  var root = document.getElementById('wl');
  if (!root) return;
  var KEY = 'ilhan:worklog';
  var RATES = window.CALC_RATES || {};
  var DOW = ['일', '월', '화', '수', '목', '금', '토'];
  var $ = function (id) { return document.getElementById(id); };

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function weekStart(d) { return addDays(d, -d.getDay()); } // 한 주는 달력 한 줄(일~토)
  function won(n) { return Math.round(n).toLocaleString('ko-KR') + '원'; }
  function hrs(n) { return (Math.round(n * 100) / 100) + '시간'; }
  function minWage(y) { var r = RATES[y] || RATES[2027] || RATES[2026]; return r ? r.minWage : 0; }
  function validDay(k) { return /^\d{4}-\d{2}-\d{2}$/.test(k) && iso(parse(k)) === k; }
  function validVal(v) { return v === 'x' || (typeof v === 'number' && v > 0 && v <= 24); }

  // 공휴일 (관공서 공휴일·대체공휴일, 2026~2027년)
  var HOL = {};
  (function (list) { list.split(',').forEach(function (e) { var p = e.split(':'); HOL[p[0].slice(0, 4) + '-' + p[0].slice(4, 6) + '-' + p[0].slice(6)] = p[1]; }); })(
    '20260101:신정,20260216:설날 연휴,20260217:설날,20260218:설날 연휴,20260301:삼일절,20260302:대체공휴일,20260501:노동절,20260505:어린이날,20260524:부처님오신날,20260525:대체공휴일,20260603:지방선거일,20260606:현충일,20260717:제헌절,20260815:광복절,20260817:대체공휴일,20260924:추석 연휴,20260925:추석,20260926:추석 연휴,20261003:개천절,20261005:대체공휴일,20261009:한글날,20261225:성탄절,' +
    '20270101:신정,20270206:설날 연휴,20270207:설날,20270208:설날 연휴,20270209:대체공휴일,20270301:삼일절,20270501:노동절,20270503:대체공휴일,20270505:어린이날,20270513:부처님오신날,20270606:현충일,20270717:제헌절,20270719:대체공휴일,20270815:광복절,20270816:대체공휴일,20270914:추석 연휴,20270915:추석,20270916:추석 연휴,20271003:개천절,20271004:대체공휴일,20271009:한글날,20271011:대체공휴일,20271225:성탄절,20271227:대체공휴일');

  // ── 저장 ──
  var today = new Date();
  var state = { v: 1, wage: minWage(today.getFullYear()), days: {}, got: {}, hol: {}, night: {}, ot: {}, tax: 'ins' };
  function clean(raw) {
    var out = { v: 1, wage: 0, days: {}, got: {}, hol: {}, night: {}, ot: {}, tax: 'ins' };
    if (!raw || typeof raw !== 'object') return null;
    var w = Number(raw.wage);
    out.wage = w > 0 && w < 10000000 ? Math.round(w) : minWage(today.getFullYear());
    Object.keys(raw.days || {}).forEach(function (k) { if (validDay(k) && validVal(raw.days[k])) out.days[k] = raw.days[k]; });
    Object.keys(raw.got || {}).forEach(function (k) { var g = Number(raw.got[k]); if (/^\d{4}-\d{2}$/.test(k) && g > 0) out.got[k] = Math.round(g); });
    Object.keys(raw.hol || {}).forEach(function (k) { if (typeof out.days[k] === 'number') out.hol[k] = 1; });
    Object.keys(raw.night || {}).forEach(function (k) { var n = Number(raw.night[k]); if (typeof out.days[k] === 'number' && n > 0) out.night[k] = Math.min(n, out.days[k] + (Number((raw.ot || {})[k]) || 0)); });
    Object.keys(raw.ot || {}).forEach(function (k) { var n = Number(raw.ot[k]); if (typeof out.days[k] === 'number' && n > 0 && n <= 24) out.ot[k] = n; });
    if (raw.tax === 'f33' || raw.tax === 'none' || raw.tax === 'emp') out.tax = raw.tax;
    return out;
  }
  var storageOk = true;
  function load() {
    try { var s = clean(JSON.parse(localStorage.getItem(KEY))); if (s) state = s; } catch (e) { /* 저장된 값 없음 */ }
  }
  var askedPersist = false;
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); storageOk = true; } catch (e) { storageOk = false; }
    $('wl-storage').hidden = storageOk;
    // 브라우저가 기록을 임의로 지우지 않도록 요청 (거절될 수 있음)
    if (!askedPersist && navigator.storage && navigator.storage.persist) { askedPersist = true; navigator.storage.persist().catch(function () {}); }
  }

  // ── 계산 ──
  function weekInfo(mon) {
    var h = 0, absent = false, any = false;
    for (var i = 0; i < 7; i++) {
      var v = state.days[iso(addDays(mon, i))];
      if (v === 'x') { absent = true; any = true; } else if (v) { h += v; any = true; }
    }
    var hh = !absent && h >= 15 ? Math.min(h, 40) / 40 * 8 : 0;
    return { hours: h, absent: absent, any: any, holidayHours: hh };
  }
  function monthInfo(y, m) {
    var first = new Date(y, m, 1), last = new Date(y, m + 1, 0);
    var hours = 0, workDays = 0, hw = 0, hwOver = 0, night = 0, ot = 0;
    for (var d = 1; d <= last.getDate(); d++) {
      var v = state.days[iso(new Date(y, m, d))];
      if (typeof v === 'number') { hours += v; workDays++; if (state.hol[iso(new Date(y, m, d))]) { hw += Math.min(v, 8); hwOver += Math.max(v - 8, 0); } night += Math.min(state.night[iso(new Date(y, m, d))] || 0, v + (state.ot[iso(new Date(y, m, d))] || 0)); ot += state.ot[iso(new Date(y, m, d))] || 0; }
    }
    // 주휴수당은 그 주가 끝나는 토요일이 속한 달에 넣는다
    var weeks = [], holidayHours = 0;
    for (var mon = weekStart(first); mon <= last; mon = addDays(mon, 7)) {
      var sun = addDays(mon, 6), w = weekInfo(mon);
      var mine = sun.getMonth() === m && sun.getFullYear() === y;
      if (mine) holidayHours += w.holidayHours;
      weeks.push({ mon: mon, sun: sun, info: w, mine: mine });
    }
    return { hours: hours, workDays: workDays, weeks: weeks, holidayHours: holidayHours, hw: hw, hwOver: hwOver, night: night, ot: ot };
  }

  // ── 화면 ──
  var view = new Date(today.getFullYear(), today.getMonth(), 1);
  var selected = iso(today);

  function row(l, v, k) { return '<div class="r-row' + (k ? ' is-' + k : '') + '"><dt>' + l + '</dt><dd>' + v + '</dd></div>'; }

  function renderCalendar() {
    var y = view.getFullYear(), m = view.getMonth();
    $('wl-month').textContent = y + '년 ' + (m + 1) + '월';
    var html = DOW.map(function (d, i) { return '<div class="wl-dow' + (i === 0 ? ' is-sun' : i === 6 ? ' is-sat' : '') + '">' + d + '</div>'; }).join('');
    var first = new Date(y, m, 1), last = new Date(y, m + 1, 0);
    for (var d = weekStart(first); d <= last || d.getDay() !== 0; d = addDays(d, 1)) {
      var k = iso(d), v = state.days[k], out = d.getMonth() !== m, hn = HOL[k], hwk = typeof v === 'number' && state.hol[k], ngt = typeof v === 'number' && state.night[k], otk = typeof v === 'number' && state.ot[k];
      var cls = 'wl-day' + (out ? ' is-out' : '') + (k === selected ? ' is-sel' : '') + (k === iso(today) ? ' is-today' : '') + (v === 'x' ? ' is-absent' : v ? ' is-work' : '') + (hn || d.getDay() === 0 ? ' is-red' : d.getDay() === 6 ? ' is-sat' : '') + (hwk ? ' is-holwork' : '');
      var badge = v === 'x' ? '결근' : v ? (Math.round(v * 100) / 100) + (otk ? '+' + (Math.round(otk * 100) / 100) : '') + 'h' : '';
      var flags = (hwk ? '휴' : '') + (hwk && ngt ? '·' : '') + (ngt ? '야' : '');
      var label = (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + DOW[d.getDay()] + '요일' + (hn ? ', ' + hn : '') + (v === 'x' ? ', 결근' : v ? ', ' + hrs(v) + ' 근무' + (hwk ? ', 휴일근로' : '') + (ngt ? ', 야간 ' + hrs(ngt) : '') + (otk ? ', 연장 ' + hrs(otk) : '') : ', 기록 없음');
      html += '<button type="button" class="' + cls + '" data-day="' + k + '" aria-label="' + label + '"' + (k === selected ? ' aria-pressed="true"' : '') + '><span class="wl-num">' + d.getDate() + '</span>' + (hn ? '<span class="wl-hname">' + hn + '</span>' : '') + '<span class="wl-badge">' + badge + '</span>' + (flags ? '<span class="wl-flags">' + flags + '</span>' : '') + '</button>';
    }
    $('wl-grid').innerHTML = html;
  }

  function renderEditor() {
    var d = parse(selected), v = state.days[selected];
    $('wl-sel').textContent = (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + DOW[d.getDay()] + ')' + (HOL[selected] ? ' ' + HOL[selected] : '');
    $('wl-hours').value = typeof v === 'number' ? v : '';
    $('wl-state').textContent = v === 'x' ? '결근으로 표시됨' : v ? hrs(v) + ' 근무로 저장됨' : '기록 없음';
    var hn = HOL[selected];
    $('wl-holwork').checked = !!state.hol[selected];
    var o = state.ot[selected];
    $('wl-otwork').checked = !!o; $('wl-otbox').hidden = !o;
    if (document.activeElement !== $('wl-othours')) $('wl-othours').value = o || '';
    var ng = state.night[selected];
    $('wl-nightwork').checked = !!ng; $('wl-nightbox').hidden = !ng;
    if (document.activeElement !== $('wl-nighthours')) $('wl-nighthours').value = ng || '';
    $('wl-holhint').textContent = hn ? hn + '입니다. 5인 이상 사업장에서 이날 일했다면 체크하세요.' : d.getDay() === 0 ? '일요일이 회사의 주휴일인데 일했다면 체크하세요.' : '';
  }

  function renderSummary() {
    var y = view.getFullYear(), m = view.getMonth(), mi = monthInfo(y, m);
    var wage = state.wage, min = minWage(y), ym = y + '-' + pad(m + 1);
    var base = wage * mi.hours, hol = wage * mi.holidayHours, hwPay = wage * (mi.hw * 0.5 + mi.hwOver), ngPay = wage * mi.night * 0.5, otPay = wage * mi.ot * 1.5, total = base + hol + hwPay + ngPay + otPay;
    var got = state.got[ym] || 0;
    $('wl-r-month').textContent = y + '년 ' + (m + 1) + '월';
    var rows = row('근무일수', mi.workDays + '일') + row('근무시간', hrs(mi.hours)) + row('시급', won(wage)) +
      row('기본급 (근무시간분)', won(base), 'sep') + row('주휴수당 (' + hrs(mi.holidayHours) + ')', won(hol)) +
      (hwPay > 0 ? row('휴일근로 가산 (' + hrs(mi.hw + mi.hwOver) + ')', won(hwPay)) : '') +
      (otPay > 0 ? row('연장근로 수당 (' + hrs(mi.ot) + ', 1.5배)', won(otPay)) : '') +
      (ngPay > 0 ? row('야간근로 가산 (' + hrs(mi.night) + ')', won(ngPay)) : '');
    // 세후 추정: 4대보험 가입 / 3.3% / 떼지 않음
    var net = total, taxRows = '';
    if ((state.tax === 'ins' || state.tax === 'emp') && window.CALC_NET && total > 0) {
      var np = window.CALC_NET({ year: RATES[y] ? y : 'auto', monthly: total, nontax: 0, family: 1, kids: 0 });
      // 며칠만 기록한 달에 국민연금 최저 기준(하한)이 그대로 빠져 어색하지 않게, 기록한 급여에 비례해 계산한다
      var rr = RATES[y] || RATES[np.year];
      if (rr && rr.pension) np.pension = Math.min(np.pension, Math.floor(total * rr.pension / 10) * 10);
      var tx = np.tax + np.local, ins = state.tax === 'ins' ? np.pension + np.health + np.care + np.emp : np.emp;
      net = total - ins - tx;
      taxRows = (state.tax === 'ins' ? row('국민연금', '-' + won(np.pension), 'minus') + row('건강·장기요양보험', '-' + won(np.health + np.care), 'minus') : '') +
        row('고용보험', '-' + won(np.emp), 'minus') + row('소득세·지방소득세', (tx > 0 ? '-' : '') + won(tx), 'minus');
    } else if (state.tax === 'f33') {
      var t33 = Math.floor(total * 0.03 / 10) * 10, l33 = Math.floor(t33 * 0.1 / 10) * 10;
      net = total - t33 - l33;
      taxRows = row('3.3% 세금', '-' + won(t33 + l33), 'minus');
    }
    rows += row('예상 세전 급여', won(total), 'sep') + taxRows;
    var label = '예상 실수령액 (세후)', value = won(net), note = '';
    if (got > 0) {
      var diff = net - got, tol = Math.max(net * 0.02, 3000);
      rows += row('예상 실수령액 (세후)', won(net)) + row('실제 통장에 들어온 돈', won(got), 'sep');
      if (diff > tol) { label = '덜 받은 것으로 보이는 금액'; value = won(diff); note = '기록한 시간 기준으로 예상보다 적게 들어왔습니다. 급여명세서의 지급·공제 항목과 비교해 보세요. '; }
      else if (diff < -tol) { label = '예상보다 더 받은 금액'; value = won(-diff); note = '다른 수당이 포함됐거나 세금·보험 떼는 방식이 다를 수 있습니다. '; }
      else { label = '예상과 차이'; value = '거의 없음'; }
    }
    if (!(wage > 0)) note += '시급을 입력하면 급여가 계산됩니다. ';
    if (wage > 0 && wage < min) note += '시급이 ' + y + '년 최저시급(' + won(min) + ')보다 낮습니다. ';
    if (state.tax === 'ins') note += '4대보험과 소득세는 부양가족 1명 기준 추정치입니다. 실제로는 신고한 월급 기준으로 떼거나 지원금(두루누리)으로 덜 뗄 수 있습니다. ' + (mi.hours > 0 && mi.hours < 60 ? '월 60시간 미만이면 보통 국민연금·건강보험에 가입하지 않으니 "고용보험만"이나 "떼지 않음"도 확인해 보세요. ' : '');
    if (state.tax === 'emp') note += '고용보험(0.9%)과 소득세만 뺀 추정치입니다. 국민연금·건강보험에 가입하지 않은 경우에 맞습니다. ';
    note += '휴일·야간·연장 수당은 체크한 날만 반영합니다.';
    $('wl-r-body').innerHTML = mi.workDays === 0 && mi.holidayHours === 0
      ? '<p class="r-empty">달력에서 날짜를 눌러 근무시간을 기록해 보세요.</p>'
      : '<dl class="r-rows">' + rows + '</dl><div class="r-total"><span class="r-total-label">' + label + '</span><strong class="r-total-value">' + value + '</strong></div><p class="r-note">' + note + '</p>';

    $('wl-weeks').innerHTML = mi.weeks.map(function (w) {
      var i = w.info, range = (w.mon.getMonth() + 1) + '/' + w.mon.getDate() + ' ~ ' + (w.sun.getMonth() + 1) + '/' + w.sun.getDate();
      var st = !i.any ? '기록 없음' : i.absent ? '결근이 있어 없음' : i.hours < 15 ? '15시간 미만이라 없음' : won(state.wage * i.holidayHours) + (w.mine ? '' : ' (다음 달에 포함)');
      return '<tr><th scope="row">' + range + '</th><td>' + hrs(i.hours) + '</td><td>' + st + '</td></tr>';
    }).join('');
    // 계산기 연동: 이 달 기록으로 입력값을 채운 링크
    var recWeeks = mi.weeks.filter(function (w) { return w.info.hours > 0; });
    var avg = recWeeks.length ? Math.round(recWeeks.reduce(function (t, w) { return t + w.info.hours; }, 0) / recWeeks.length * 2) / 2 : 0;
    var yr = RATES[y] ? '&year=' + y : '';
    var q = {
      'pay-check': 'type=hourly&wage=' + wage + '&hours=' + avg + '&received=',
      'salary': 'basis=monthly&amount=' + Math.round(total) + '&nontax=0',
      'weekly-holiday-pay': 'wage=' + wage + '&hours=' + avg,
      'hourly-wage': 'mode=toMonthly&amount=' + wage + '&hours=' + avg,
      'overtime-pay': 'wage=' + wage + '&overtime=' + mi.ot + '&night=' + mi.night + '&holiday=' + mi.hw + '&holidayOver=' + mi.hwOver,
      'freelance-tax': 'mode=fromGross&amount=' + Math.round(total)
    };
    var ready = wage > 0 && avg > 0;
    Array.prototype.forEach.call(document.querySelectorAll('#wl-links a'), function (a) {
      var base = a.getAttribute('href').split('?')[0];
      a.setAttribute('href', ready ? base + '?' + q[a.dataset.calc] + yr : base);
    });
    $('wl-links-note').textContent = ready
      ? (m + 1) + '월 기록 기준: 시급 ' + won(wage) + ', 주 평균 ' + hrs(avg) + ' (기록이 있는 ' + recWeeks.length + '주 평균), 예상 급여 ' + won(total)
      : '달력에 근무시간을 기록하면 그 값으로 계산기가 채워집니다.';
    var g = $('wl-got');
    if (document.activeElement !== g) g.value = got ? got.toLocaleString('ko-KR') : '';
  }

  function render() { renderCalendar(); renderEditor(); renderSummary(); }
  function setDay(v) {
    if (v === null) delete state.days[selected]; else state.days[selected] = v;
    if (typeof v === 'number' && $('wl-holwork').checked) state.hol[selected] = 1; else delete state.hol[selected];
    if (typeof v === 'number' && $('wl-nightwork').checked) { var n = Number($('wl-nighthours').value); state.night[selected] = n > 0 ? Math.min(n, v + (state.ot[selected] || 0)) : v; } else delete state.night[selected];
    if (typeof v === 'number' && $('wl-otwork').checked) { var o = Number($('wl-othours').value); state.ot[selected] = o > 0 && o <= 24 ? o : 1; } else delete state.ot[selected];
    save(); render();
  }
  function msg(text) { var el = $('wl-msg'); el.textContent = text; clearTimeout(msg.t); msg.t = setTimeout(function () { el.textContent = ''; }, 6000); }

  // ── 백업: 한 줄 텍스트로 묶기 (파일·링크 공용) ──
  function packSafe() {
    // 근무시간의 소수점(.)이 구분자와 겹치지 않게 p 로 바꾼다
    var days = Object.keys(state.days).sort().map(function (k) { return k.replace(/-/g, '') + '-' + String(state.days[k]).replace('.', 'p') + (state.hol[k] ? 'h' : '') + (state.night[k] ? 'n' + String(state.night[k]).replace('.', 'p') : '') + (state.ot[k] ? 'o' + String(state.ot[k]).replace('.', 'p') : ''); }).join('_');
    var got = Object.keys(state.got).sort().map(function (k) { return k.replace('-', '') + '-' + state.got[k]; }).join('_');
    return ['1', state.wage, days, got, state.tax].join('.');
  }
  function unpack(text) {
    var p = String(text).trim().split('.');
    if (p[0] !== '1' || p.length < 3) return null;
    var raw = { wage: Number(p[1]), days: {}, got: {}, hol: {}, night: {}, ot: {} };
    (p[2] ? p[2].split('_') : []).forEach(function (e) {
      var m = /^(\d{4})(\d{2})(\d{2})-(x|[\dp]+)(h?)(?:n([\dp]+))?(?:o([\dp]+))?$/.exec(e); if (!m) return;
      raw.days[m[1] + '-' + m[2] + '-' + m[3]] = m[4] === 'x' ? 'x' : Number(m[4].replace('p', '.'));
      if (m[5]) raw.hol[m[1] + '-' + m[2] + '-' + m[3]] = 1;
      if (m[7]) raw.ot[m[1] + '-' + m[2] + '-' + m[3]] = Number(m[7].replace('p', '.'));
      if (m[6]) raw.night[m[1] + '-' + m[2] + '-' + m[3]] = Number(m[6].replace('p', '.'));
    });
    (p[3] ? p[3].split('_') : []).forEach(function (e) {
      var m = /^(\d{4})(\d{2})-(\d+)$/.exec(e); if (m) raw.got[m[1] + '-' + m[2]] = Number(m[3]);
    });
    if (p[4]) raw.tax = p[4];
    return clean(raw);
  }
  function count(s) { return Object.keys(s.days).length; }
  function importState(s, source) {
    if (!s) { msg('불러올 수 없는 ' + source + '입니다. 일한만큼에서 만든 백업인지 확인해 주세요.'); return; }
    var n = count(s), mine = count(state);
    if (n === 0) { msg(source + '에 기록이 없습니다.'); return; }
    if (mine > 0 && !window.confirm('이 기기에 기록 ' + mine + '일치가 있습니다.\n' + source + '의 기록 ' + n + '일치로 합칠까요?\n같은 날짜는 ' + source + ' 내용으로 바뀝니다.')) return;
    Object.keys(s.days).forEach(function (k) { state.days[k] = s.days[k]; if (s.hol[k]) state.hol[k] = 1; else delete state.hol[k]; if (s.night[k]) state.night[k] = s.night[k]; else delete state.night[k]; if (s.ot[k]) state.ot[k] = s.ot[k]; else delete state.ot[k]; });
    Object.keys(s.got).forEach(function (k) { state.got[k] = s.got[k]; });
    state.tax = s.tax; syncTax();
    state.wage = s.wage; $('wl-wage').value = state.wage.toLocaleString('ko-KR');
    save(); render(); msg('기록 ' + n + '일치를 불러왔습니다.');
  }

  function syncTax() { Array.prototype.forEach.call(root.querySelectorAll('input[name="wl-tax"]'), function (r) { r.checked = r.value === state.tax; }); }
  // ── 이벤트 ──
  Array.prototype.forEach.call(root.querySelectorAll('input[name="wl-tax"]'), function (r) {
    r.addEventListener('change', function () { if (r.checked) { state.tax = r.value; save(); renderSummary(); } });
  });
  $('wl-grid').addEventListener('click', function (e) {
    var b = e.target.closest('[data-day]'); if (!b) return;
    commitPending();
    selected = b.dataset.day;
    var d = parse(selected);
    if (d.getMonth() !== view.getMonth()) view = new Date(d.getFullYear(), d.getMonth(), 1);
    render();
    // 터치 화면에서는 키보드가 달력을 가리지 않게 자동으로 입력칸을 열지 않는다
    if (touch) $('wl-edit').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    else $('wl-hours').focus({ preventScroll: true });
  });
  $('wl-prev').addEventListener('click', function () { commitPending(); view = new Date(view.getFullYear(), view.getMonth() - 1, 1); selected = iso(view); render(); });
  $('wl-next').addEventListener('click', function () { commitPending(); view = new Date(view.getFullYear(), view.getMonth() + 1, 1); selected = iso(view); render(); });
  $('wl-today').addEventListener('click', function () { view = new Date(today.getFullYear(), today.getMonth(), 1); selected = iso(today); render(); });
  var touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  // 저장을 누르지 않고 다른 날짜로 넘어가도 입력해 둔 시간은 저장한다
  function commitPending() {
    var raw = $('wl-hours').value, h = Number(raw);
    if (raw === '' || !(h > 0 && h <= 24) || state.days[selected] === Math.round(h * 100) / 100) return;
    setDay(Math.round(h * 100) / 100);
  }
  function saveHours() {
    var h = Number($('wl-hours').value);
    if (!(h > 0 && h <= 24)) { msg('근무시간을 0보다 크고 24 이하로 입력해 주세요.'); return; }
    setDay(Math.round(h * 100) / 100);
  }
  // 저장 버튼, 키보드의 완료·엔터 모두 같은 동작 (폼 제출)
  $('wl-form').addEventListener('submit', function (e) {
    e.preventDefault(); saveHours();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  });
  ['wl-othours', 'wl-nighthours'].forEach(function (id) {
    $(id).addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); this.blur(); } });
  });
  $('wl-holwork').addEventListener('change', function () {
    if (typeof state.days[selected] !== 'number') { if (this.checked) msg('근무시간을 먼저 저장하면 휴일근로 수당이 계산됩니다.'); return; }
    if (this.checked) state.hol[selected] = 1; else delete state.hol[selected];
    save(); render();
  });
  $('wl-otwork').addEventListener('change', function () {
    var v = state.days[selected];
    if (typeof v !== 'number') { $('wl-otbox').hidden = !this.checked; if (this.checked) msg('근무시간을 먼저 저장하면 연장근로 수당이 계산됩니다.'); return; }
    if (this.checked) state.ot[selected] = 1; else delete state.ot[selected];
    save(); render(); if (this.checked) { $('wl-othours').focus({ preventScroll: true }); $('wl-othours').select(); }
  });
  $('wl-othours').addEventListener('input', function () {
    var n = Number(this.value);
    if (typeof state.days[selected] !== 'number' || !$('wl-otwork').checked || !(n > 0 && n <= 24)) return;
    state.ot[selected] = Math.round(n * 100) / 100;
    save(); renderCalendar(); renderSummary();
  });
  $('wl-nightwork').addEventListener('change', function () {
    var v = state.days[selected];
    if (typeof v !== 'number') { $('wl-nightbox').hidden = !this.checked; if (this.checked) msg('근무시간을 먼저 저장하면 야간근로 수당이 계산됩니다.'); return; }
    if (this.checked) state.night[selected] = v; else delete state.night[selected];
    if (typeof v === 'number' && $('wl-otwork').checked) { var o = Number($('wl-othours').value); state.ot[selected] = o > 0 && o <= 24 ? o : 1; } else delete state.ot[selected];
    save(); render(); if (this.checked) $('wl-nighthours').focus({ preventScroll: true });
  });
  $('wl-nighthours').addEventListener('input', function () {
    var v = state.days[selected], n = Number(this.value);
    if (typeof v !== 'number' || !$('wl-nightwork').checked) return;
    if (n > 0) state.night[selected] = Math.min(n, v + (state.ot[selected] || 0)); else return;
    save(); renderCalendar(); renderSummary();
  });
  $('wl-absent').addEventListener('click', function () { setDay('x'); });
  $('wl-clear').addEventListener('click', function () { setDay(null); });
  Array.prototype.forEach.call(root.querySelectorAll('[data-quick]'), function (b) {
    b.addEventListener('click', function () { setDay(Number(b.dataset.quick)); });
  });
  function moneyInput(el, apply) {
    el.addEventListener('input', function () {
      var n = Number(el.value.replace(/[^0-9]/g, '')) || 0;
      el.value = n ? n.toLocaleString('ko-KR') : '';
      apply(n); save(); renderSummary();
    });
  }
  moneyInput($('wl-wage'), function (n) { state.wage = n; });
  moneyInput($('wl-got'), function (n) {
    var ym = view.getFullYear() + '-' + pad(view.getMonth() + 1);
    if (n > 0) state.got[ym] = n; else delete state.got[ym];
  });

  $('wl-export').addEventListener('click', function () {
    if (!count(state)) { msg('아직 저장할 기록이 없습니다.'); return; }
    var blob = new Blob([packSafe()], { type: 'text/plain' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'ilhanmankeum-worklog-' + iso(today) + '.txt';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    msg('백업 파일을 저장했습니다. 다른 기기에서는 "백업 파일 불러오기"로 여세요.');
  });
  $('wl-import').addEventListener('click', function () { $('wl-file').click(); });
  $('wl-file').addEventListener('change', function () {
    var f = this.files && this.files[0]; if (!f) return;
    var r = new FileReader();
    r.onload = function () { importState(unpack(r.result), '백업 파일'); };
    r.onerror = function () { msg('파일을 읽지 못했습니다. 다시 시도해 주세요.'); };
    r.readAsText(f); this.value = '';
  });
  $('wl-link').addEventListener('click', function () {
    if (!count(state)) { msg('아직 옮길 기록이 없습니다.'); return; }
    var link = location.origin + location.pathname + '#d=' + packSafe();
    var done = function () { msg('링크를 복사했습니다. 카카오톡 "나에게 보내기" 등으로 보내 다른 기기에서 여세요.'); };
    if (navigator.share && /Mobi|Android/i.test(navigator.userAgent)) {
      navigator.share({ title: '일한만큼 근무 기록', url: link }).catch(function () {});
    } else if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(link).then(done, function () { window.prompt('아래 링크를 복사해 주세요.', link); });
    } else { window.prompt('아래 링크를 복사해 주세요.', link); }
  });
  $('wl-wipe').addEventListener('click', function () {
    if (!count(state)) { msg('지울 기록이 없습니다.'); return; }
    if (!window.confirm('이 기기에 저장된 근무 기록 ' + count(state) + '일치를 모두 지울까요?\n되돌릴 수 없습니다. 필요하면 먼저 백업 파일을 저장하세요.')) return;
    state.days = {}; state.got = {}; state.hol = {}; state.night = {}; state.ot = {}; save(); render(); msg('기록을 모두 지웠습니다.');
  });

  // ── 시작 ──
  load();
  syncTax();
  $('wl-wage').value = state.wage ? state.wage.toLocaleString('ko-KR') : '';
  try { localStorage.setItem(KEY + ':t', '1'); localStorage.removeItem(KEY + ':t'); } catch (e) { storageOk = false; }
  $('wl-storage').hidden = storageOk;
  render();
  // 링크로 옮겨 온 기록
  var m = /^#d=(.+)$/.exec(location.hash);
  if (m) {
    var incoming = null;
    try { incoming = unpack(decodeURIComponent(m[1])); } catch (e) { /* 깨진 링크 */ }
    history.replaceState(null, '', location.pathname);
    importState(incoming, '링크');
  }
})();
