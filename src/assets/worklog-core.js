/* 알바 달력 계산 로직 — 화면(worklog.js)과 자동 테스트가 같은 코드를 쓴다. DOM·저장소를 건드리지 않는다. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WL_CORE = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function weekStart(d) { return addDays(d, -d.getDay()); } // 한 주는 달력 한 줄(일~토)
  function validDay(k) { return /^\d{4}-\d{2}-\d{2}$/.test(k) && iso(parse(k)) === k; }
  function validVal(v) { return v === 'x' || (typeof v === 'number' && v > 0 && v <= 24); }
  function clean(raw, defaultWage) {
    var out = { v: 1, wage: 0, days: {}, got: {}, hol: {}, night: {}, ot: {}, tax: 'ins' };
    if (!raw || typeof raw !== 'object') return null;
    var w = Number(raw.wage);
    out.wage = w > 0 && w < 10000000 ? Math.round(w) : (defaultWage || 0);
    Object.keys(raw.days || {}).forEach(function (k) { if (validDay(k) && validVal(raw.days[k])) out.days[k] = raw.days[k]; });
    Object.keys(raw.got || {}).forEach(function (k) { var g = Number(raw.got[k]); if (/^\d{4}-\d{2}$/.test(k) && g > 0) out.got[k] = Math.round(g); });
    Object.keys(raw.hol || {}).forEach(function (k) { if (typeof out.days[k] === 'number') out.hol[k] = 1; });
    // 연장시간을 먼저 정리한 뒤, 야간시간은 (근무+연장)을 넘지 않게 자른다
    Object.keys(raw.ot || {}).forEach(function (k) { var n = Number(raw.ot[k]); if (typeof out.days[k] === 'number' && n > 0 && n <= 24) out.ot[k] = n; });
    Object.keys(raw.night || {}).forEach(function (k) { var n = Number(raw.night[k]); if (typeof out.days[k] === 'number' && n > 0) out.night[k] = Math.min(n, out.days[k] + (out.ot[k] || 0)); });
    if (raw.tax === 'f33' || raw.tax === 'none' || raw.tax === 'emp') out.tax = raw.tax;
    return out;
  }

  function weekInfo(state, mon) {
    var h = 0, absent = false, any = false;
    for (var i = 0; i < 7; i++) {
      var v = state.days[iso(addDays(mon, i))];
      if (v === 'x') { absent = true; any = true; } else if (v) { h += v; any = true; }
    }
    var hh = !absent && h >= 15 ? Math.min(h, 40) / 40 * 8 : 0;
    return { hours: h, absent: absent, any: any, holidayHours: hh };
  }
  function monthInfo(state, y, m) {
    var first = new Date(y, m, 1), last = new Date(y, m + 1, 0);
    var hours = 0, workDays = 0, hw = 0, hwOver = 0, night = 0, ot = 0;
    for (var d = 1; d <= last.getDate(); d++) {
      var v = state.days[iso(new Date(y, m, d))];
      if (typeof v === 'number') { hours += v; workDays++; if (state.hol[iso(new Date(y, m, d))]) { hw += Math.min(v, 8); hwOver += Math.max(v - 8, 0); } night += Math.min(state.night[iso(new Date(y, m, d))] || 0, v + (state.ot[iso(new Date(y, m, d))] || 0)); ot += state.ot[iso(new Date(y, m, d))] || 0; }
    }
    // 주휴수당은 그 주가 끝나는 토요일이 속한 달에 넣는다
    var weeks = [], holidayHours = 0;
    for (var mon = weekStart(first); mon <= last; mon = addDays(mon, 7)) {
      var sun = addDays(mon, 6), w = weekInfo(state, mon);
      var mine = sun.getMonth() === m && sun.getFullYear() === y;
      if (mine) holidayHours += w.holidayHours;
      weeks.push({ mon: mon, sun: sun, info: w, mine: mine });
    }
    return { hours: hours, workDays: workDays, weeks: weeks, holidayHours: holidayHours, hw: hw, hwOver: hwOver, night: night, ot: ot };
  }


  // 한 달 급여 계산. rates: 연도별 요율(CALC_RATES), netPay: 4대보험·소득세 계산 함수(CALC_NET)
  function pay(state, y, m, rates, netPay) {
    var mi = monthInfo(state, y, m), wage = state.wage;
    var base = wage * mi.hours, hol = wage * mi.holidayHours, hwPay = wage * (mi.hw * 0.5 + mi.hwOver), ngPay = wage * mi.night * 0.5, otPay = wage * mi.ot * 1.5;
    var total = base + hol + hwPay + ngPay + otPay;
    var out = { mi: mi, base: base, hol: hol, hwPay: hwPay, ngPay: ngPay, otPay: otPay, total: total, net: total, pension: 0, health: 0, care: 0, emp: 0, tax: 0, t33: 0 };
    if ((state.tax === 'ins' || state.tax === 'emp') && netPay && total > 0) {
      var np = netPay({ year: rates && rates[y] ? y : 'auto', monthly: total, nontax: 0, family: 1, kids: 0 });
      // 며칠만 기록한 달에 국민연금 최저 기준(하한)이 그대로 빠져 어색하지 않게, 기록한 급여에 비례해 계산한다
      var rr = (rates && rates[y]) || (rates && rates[np.year]);
      var pension = rr && rr.pension ? Math.min(np.pension, Math.floor(total * rr.pension / 10) * 10) : np.pension;
      out.emp = np.emp; out.tax = np.tax + np.local;
      if (state.tax === 'ins') { out.pension = pension; out.health = np.health; out.care = np.care; }
      out.net = total - out.pension - out.health - out.care - out.emp - out.tax;
    } else if (state.tax === 'f33') {
      var t33 = Math.floor(total * 0.03 / 10) * 10, l33 = Math.floor(t33 * 0.1 / 10) * 10;
      out.t33 = t33 + l33; out.net = total - out.t33;
    }
    return out;
  }

  function pack(state) {
    // 근무시간의 소수점(.)이 구분자와 겹치지 않게 p 로 바꾼다
    var days = Object.keys(state.days).sort().map(function (k) { return k.replace(/-/g, '') + '-' + String(state.days[k]).replace('.', 'p') + (state.hol[k] ? 'h' : '') + (state.night[k] ? 'n' + String(state.night[k]).replace('.', 'p') : '') + (state.ot[k] ? 'o' + String(state.ot[k]).replace('.', 'p') : ''); }).join('_');
    var got = Object.keys(state.got).sort().map(function (k) { return k.replace('-', '') + '-' + state.got[k]; }).join('_');
    return ['1', state.wage, days, got, state.tax].join('.');
  }
  function unpack(text, defaultWage) {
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
    return clean(raw, defaultWage);
  }

  return { pad: pad, iso: iso, parse: parse, addDays: addDays, weekStart: weekStart, validDay: validDay, validVal: validVal, clean: clean, weekInfo: weekInfo, monthInfo: monthInfo, pay: pay, pack: pack, unpack: unpack };
});
