/* 계산 로직 모음 — 브라우저(window.CALC)와 Node(require) 양쪽에서 사용 */
(function (root) {
  'use strict';

  // ───────── 연도별 기준값 (매년 갱신) ─────────
  // pension/health/emp: 근로자 부담 요율, care: 건강보험료 대비 장기요양보험료율
  // pLow/pHigh: 국민연금 기준소득월액 하한/상한, ubMax: 구직급여 1일 상한액
  var RATES = {
    2026: { minWage: 10320, pension: 0.0475, pLow: 410000, pHigh: 6590000, health: 0.03595, care: 0.1314, emp: 0.009, ubMax: 68100, matCap: 2200000 },
    2027: { minWage: 10700, pension: 0.05, pLow: 410000, pHigh: 6590000, health: 0.03595, care: 0.1314 /* 2027년 요율 미확인 → 2026년 요율 적용 */, emp: 0.009, ubMax: 68100, matCap: 2200000 }
  };
  var YEARS = Object.keys(RATES).map(Number);

  function rateOf(year) {
    var y = Number(year);
    if (!RATES[y]) {
      y = new Date().getFullYear();
      y = Math.min(Math.max(y, YEARS[0]), YEARS[YEARS.length - 1]);
    }
    return { year: y, r: RATES[y] };
  }

  // ───────── 공통 도우미 ─────────
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function comma(n) { return Math.round(n).toLocaleString('ko-KR'); }
  function won(n) { return comma(n) + '원'; }
  function fix(n, d) {
    return Number(n.toFixed(d)).toLocaleString('ko-KR', { maximumFractionDigits: d });
  }
  function floor10(n) { return Math.floor((n + 1e-6) / 10) * 10; }

  function pd(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    if (!m) return null;
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCMonth() === +m[2] - 1 ? d : null;
  }
  var DAY = 86400000;
  function dayDiff(a, b) { return Math.round((b - a) / DAY); }
  function addDays(d, n) { return new Date(d.getTime() + n * DAY); }
  function addMonths(d, n) {
    var y = d.getUTCFullYear(), m = d.getUTCMonth() + n, day = d.getUTCDate();
    var last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return new Date(Date.UTC(y, m, Math.min(day, last)));
  }
  var WEEK = ['일', '월', '화', '수', '목', '금', '토'];
  function fmtDate(d) {
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return d.getUTCFullYear() + '.' + p(d.getUTCMonth() + 1) + '.' + p(d.getUTCDate()) + ' (' + WEEK[d.getUTCDay()] + ')';
  }
  // a → b 사이의 만 연/월/일
  function ymd(a, b) {
    var months = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
    if (addMonths(a, months) > b) months--;
    var rest = dayDiff(addMonths(a, months), b);
    return { y: Math.floor(months / 12), m: months % 12, d: rest, months: months };
  }
  function span(o) {
    var s = [];
    if (o.y) s.push(o.y + '년');
    if (o.m) s.push(o.m + '개월');
    if (o.d || !s.length) s.push(o.d + '일');
    return s.join(' ');
  }

  // ───────── 근로소득 간이세액 (소득세법 시행령 별표2 산식) ─────────
  var TABLE_PENSION = 0.045; // 간이세액표가 가정하는 연금보험료율

  function annualSimpleTax(monthly, family, r) {
    var total = monthly * 12;
    var ded;
    if (total <= 5000000) ded = total * 0.7;
    else if (total <= 15000000) ded = 3500000 + (total - 5000000) * 0.4;
    else if (total <= 45000000) ded = 7500000 + (total - 15000000) * 0.15;
    else if (total <= 100000000) ded = 12000000 + (total - 45000000) * 0.05;
    else ded = 14750000 + (total - 100000000) * 0.02;
    ded = Math.min(ded, 20000000);
    var income = total - ded;

    var personal = 1500000 * family;
    var pensionBase = Math.floor(Math.min(Math.max(monthly, r.pLow), r.pHigh) / 1000) * 1000;
    var pension = pensionBase * TABLE_PENSION * 12;

    var sp, over3 = Math.max(0, total - 30000000);
    if (family <= 1) {
      if (total <= 30000000) sp = 3100000 + total * 0.04;
      else if (total <= 45000000) sp = 3100000 + total * 0.04 - over3 * 0.05;
      else if (total <= 70000000) sp = 3100000 + total * 0.015;
      else sp = 3100000 + total * 0.005;
    } else if (family === 2) {
      if (total <= 30000000) sp = 3600000 + total * 0.04;
      else if (total <= 45000000) sp = 3600000 + total * 0.04 - over3 * 0.05;
      else if (total <= 70000000) sp = 3600000 + total * 0.02;
      else sp = 3600000 + total * 0.01;
    } else {
      if (total <= 30000000) sp = 5000000 + total * 0.07;
      else if (total <= 45000000) sp = 5000000 + total * 0.07 - over3 * 0.05;
      else if (total <= 70000000) sp = 5000000 + total * 0.05;
      else sp = 5000000 + total * 0.03;
      sp += Math.max(0, total - 40000000) * 0.04;
    }

    var base = Math.max(0, income - personal - pension - sp);
    var tax;
    if (base <= 14000000) tax = base * 0.06;
    else if (base <= 50000000) tax = base * 0.15 - 1260000;
    else if (base <= 88000000) tax = base * 0.24 - 5760000;
    else if (base <= 150000000) tax = base * 0.35 - 15440000;
    else if (base <= 300000000) tax = base * 0.38 - 19940000;
    else if (base <= 500000000) tax = base * 0.4 - 25940000;
    else if (base <= 1000000000) tax = base * 0.42 - 35940000;
    else tax = base * 0.45 - 65940000;

    var credit = tax <= 1300000 ? tax * 0.55 : 715000 + (tax - 1300000) * 0.3;
    var limit;
    if (total <= 33000000) limit = 740000;
    else if (total <= 70000000) limit = Math.max(660000, 740000 - (total - 33000000) * 0.008);
    else if (total <= 120000000) limit = Math.max(500000, 660000 - (total - 70000000) * 0.5);
    else limit = Math.max(200000, 500000 - (total - 120000000) * 0.5);
    return Math.max(0, tax - Math.min(credit, limit));
  }

  // 월 과세급여 → 월 원천징수 소득세
  function simpleTax(monthly, family, kids, r) {
    family = Math.max(1, Math.round(family));
    var tax;
    if (monthly > 10000000) {
      var t10 = floor10(annualSimpleTax(10000000, family, r) / 12);
      var m = monthly;
      if (m <= 14000000) tax = t10 + (m - 10000000) * 0.98 * 0.35 + 25000;
      else if (m <= 28000000) tax = t10 + 1397000 + (m - 14000000) * 0.98 * 0.38;
      else if (m <= 30000000) tax = t10 + 6610600 + (m - 28000000) * 0.98 * 0.4;
      else if (m <= 45000000) tax = t10 + 7394600 + (m - 30000000) * 0.4;
      else if (m <= 87000000) tax = t10 + 13394600 + (m - 45000000) * 0.42;
      else tax = t10 + 31034600 + (m - 87000000) * 0.45;
    } else {
      // 간이세액표는 급여 구간의 중간값으로 세액을 계산한다
      var step = monthly < 1500000 ? 5000 : monthly < 3000000 ? 10000 : 20000;
      var mid = monthly === 10000000 ? monthly : Math.floor(monthly / step) * step + step / 2;
      tax = annualSimpleTax(mid, family, r) / 12;
    }
    kids = Math.max(0, Math.round(kids));
    var kidCut = kids === 0 ? 0 : kids === 1 ? 20830 : 45830 + (kids - 2) * 33330;
    var out = Math.max(0, floor10(tax - kidCut));
    return out < 1000 ? 0 : out; // 소액부징수: 1,000원 미만은 걷지 않음
  }

  function netPay(o) {
    var R = rateOf(o.year), r = R.r;
    var monthly = o.monthly, nontax = Math.min(num(o.nontax), monthly);
    var taxable = monthly - nontax;
    var pBase = Math.floor(Math.min(Math.max(taxable, r.pLow), r.pHigh) / 1000) * 1000;
    var pension = taxable > 0 ? floor10(pBase * r.pension) : 0;
    var health = floor10(taxable * r.health);
    var care = floor10(health * r.care);
    var emp = floor10(taxable * r.emp);
    var tax = simpleTax(taxable, num(o.family) || 1, num(o.kids), r);
    var local = floor10(tax * 0.1);
    var deduct = pension + health + care + emp + tax + local;
    return { year: R.year, monthly: monthly, taxable: taxable, pension: pension, health: health, care: care, emp: emp, tax: tax, local: local, deduct: deduct, net: monthly - deduct };
  }

  // ───────── 계산기 ─────────
  var CALC = {};

  CALC['salary'] = function (v) {
    var amount = num(v.amount);
    if (amount <= 0) return { empty: '급여를 입력하면 실수령액 계산서가 나옵니다.' };
    var monthly = v.basis === 'monthly' ? amount : amount / (v.severance === 'included' ? 13 : 12);
    var p = netPay({ year: v.year, monthly: monthly, nontax: v.nontax, family: v.family, kids: v.kids });
    return {
      head: { label: '월 예상 실수령액', value: won(p.net) },
      rows: [
        { l: '월 급여 (세전)', v: won(p.monthly) },
        { l: '국민연금', v: '-' + won(p.pension), k: 'minus' },
        { l: '건강보험', v: '-' + won(p.health), k: 'minus' },
        { l: '장기요양보험', v: '-' + won(p.care), k: 'minus' },
        { l: '고용보험', v: '-' + won(p.emp), k: 'minus' },
        { l: '소득세', v: '-' + won(p.tax), k: 'minus' },
        { l: '지방소득세', v: '-' + won(p.local), k: 'minus' },
        { l: '공제 합계', v: won(p.deduct), k: 'sep' },
        { l: '연 예상 실수령액', v: won(p.net * 12) }
      ],
      note: p.year + '년 4대보험 요율과 근로소득 간이세액표 산식으로 계산한 추정치입니다. 실제 급여명세서와 몇천 원 차이가 날 수 있습니다.'
    };
  };

  CALC['severance'] = function (v) {
    var s = pd(v.start), e = pd(v.end), pay = num(v.pay3);
    if (!s || !e) return { empty: '입사일과 퇴사일을 입력해 주세요.' };
    if (e < s) return { error: '퇴사일이 입사일보다 빠릅니다. 날짜를 다시 확인해 주세요.' };
    if (pay <= 0) return { empty: '퇴직 전 3개월 급여 합계를 입력해 주세요.' };
    var leaveDay = addDays(e, 1);
    var worked = dayDiff(s, leaveDay);
    var days3 = dayDiff(addMonths(leaveDay, -3), leaveDay);
    var total3 = pay + (num(v.bonus) + num(v.leavePay)) * 3 / 12;
    var avg = total3 / days3;
    var sev = avg * 30 * worked / 365;
    var rows = [
      { l: '재직일수', v: comma(worked) + '일 (' + span(ymd(s, leaveDay)) + ')' },
      { l: '퇴직 전 3개월 일수', v: days3 + '일' },
      { l: '3개월 임금 총액', v: won(total3) },
      { l: '1일 평균임금', v: won(avg) }
    ];
    if (worked < 365) {
      return { head: { label: '예상 퇴직금', value: '대상 아님' }, rows: rows, note: '퇴직금은 계속근로기간이 1년 이상일 때 발생합니다. 현재 입력한 재직기간은 1년 미만입니다.' };
    }
    return { head: { label: '예상 퇴직금 (세전)', value: won(sev) }, rows: rows, note: '1일 평균임금이 통상임금보다 적으면 통상임금으로 계산합니다. 퇴직소득세는 반영하지 않은 세전 금액입니다.' };
  };

  function holidayHours(h) { return h >= 15 ? Math.min(h, 40) / 40 * 8 : 0; }

  CALC['pay-check'] = function (v) {
    var monthly = v.type === 'monthly';
    var h = num(v.hours), pay = monthly ? num(v.monthly) : num(v.wage);
    if (pay <= 0 || h <= 0) return { empty: (monthly ? '월급' : '시급') + '과 1주 근로시간을 입력해 주세요.' };
    var R = rateOf(v.year), min = R.r.minWage, W = 365 / 7 / 12;
    var small = v.size === 'under5';
    var hh = holidayHours(h), paidH = Math.ceil((h + hh) * W);
    var myRate = monthly ? pay / paidH : pay;
    var rate = Math.max(myRate, min), under = myRate < min;
    var base = monthly ? rate * paidH : rate * h * W;
    var hol = monthly ? 0 : rate * paidH - base;
    var ot = num(v.ot), night = num(v.night), hd = num(v.holiday);
    var otPay = rate * ot * (small ? 1 : 1.5);
    var nightPay = small ? 0 : rate * night * 0.5;
    var hdPay = rate * hd * (small ? 1 : 1.5);
    var expected = floor10(base + hol + otPay + nightPay + hdPay);
    var got = num(v.received);
    var rows = [
      { l: monthly ? '통상시급 (월급 ÷ ' + paidH + '시간)' : '내 시급', v: won(myRate) },
      { l: R.year + '년 최저시급', v: won(min) },
      { l: monthly ? '기본급 (주휴수당 포함)' : '기본급 (근로시간분)', v: won(base), k: 'sep' }
    ];
    if (!monthly) rows.push({ l: '주휴수당', v: won(hol) });
    if (ot > 0) rows.push({ l: '연장근로 ' + fix(ot, 1) + '시간 (' + (small ? '1배' : '1.5배') + ')', v: won(otPay) });
    if (night > 0) rows.push({ l: '야간 가산 ' + fix(night, 1) + '시간 (' + (small ? '없음' : '0.5배') + ')', v: won(nightPay) });
    if (hd > 0) rows.push({ l: '휴일근로 ' + fix(hd, 1) + '시간 (' + (small ? '1배' : '1.5배') + ')', v: won(hdPay) });
    rows.push({ l: '받아야 할 세전 급여', v: won(expected), k: 'sep' });

    var ok = function (b, y, n) { return b ? y : n; };
    var table = {
      caption: '항목별 점검',
      head: ['항목', '결과', '설명'],
      body: [
        ['최저임금', under ? '미달' : '충족', under ? '시급이 최저시급보다 ' + won(min - myRate) + ' 적습니다. 최저시급으로 계산했습니다.' : '시급이 최저시급 이상입니다.'],
        ['주휴수당', hh > 0 ? '대상' : '대상 아님', hh > 0 ? (monthly ? '월급에 포함된 것으로 봤습니다.' : '개근한 주마다 ' + fix(hh, 1) + '시간분을 받습니다.') : '1주 15시간 미만이면 발생하지 않습니다.'],
        ['연장·야간·휴일 가산', small ? '의무 없음' : '적용', small ? '5인 미만 사업장은 더 일한 시간만큼만 받습니다.' : '연장·휴일 1.5배, 야간은 0.5배를 더 받습니다.'],
        ['4대보험', h * W >= 60 ? '가입 대상' : '산재보험만', h * W >= 60 ? '월 60시간 이상이면 4대보험 가입 대상입니다.' : '월 60시간 미만은 산재보험만 의무입니다. 3개월 이상 일하면 고용보험도 가입합니다.'],
        ['연차휴가', ok(!small && h >= 15, '대상', '대상 아님'), small ? '5인 미만 사업장은 연차 의무가 없습니다.' : (h >= 15 ? '1개월 개근마다 1일, 1년 뒤 15일이 생깁니다.' : '1주 15시간 미만이면 발생하지 않습니다.')],
        ['퇴직금', h >= 15 ? '1년 이상이면 대상' : '대상 아님', h >= 15 ? '사업장 규모와 상관없이 1년 이상 일하면 받습니다.' : '1주 15시간 미만이면 발생하지 않습니다.']
      ]
    };
    var tail = ' 입력하신 내용 기준 추정이며, 한 달 평균으로 계산해 실제 달과 조금 다를 수 있습니다.';
    if (got <= 0) {
      return { head: { label: '받아야 할 세전 급여 (월)', value: won(expected) }, rows: rows, table: table,
        note: '실제 받은 세전 급여를 입력하면 덜 받은 금액이 있는지 비교해 드립니다.' + tail };
    }
    var diff = expected - got, tol = Math.max(expected * 0.03, 10000);
    rows.push({ l: '실제 받은 세전 급여', v: won(got), k: 'minus' });
    var head, note;
    if (diff > tol) {
      rows.push({ l: '1년이면', v: won(diff * 12) });
      head = { label: '덜 받은 것으로 보이는 금액 (월)', value: won(diff) };
      var why = [];
      if (under) why.push('시급이 최저임금보다 낮습니다.');
      if (!monthly && hol > 0 && Math.abs(diff - hol) <= hol * 0.2) why.push('차이가 주휴수당과 비슷합니다. 주휴수당이 빠졌을 가능성이 큽니다.');
      else if (otPay + nightPay + hdPay > 0 && !small) why.push('연장·야간·휴일 가산이 제대로 붙었는지 급여명세서에서 확인해 보세요.');
      note = (why.length ? why.join(' ') : '급여명세서의 지급 항목과 위 내역을 한 줄씩 비교해 보세요.') + ' 3년 안의 임금은 청구할 수 있습니다.' + tail;
    } else if (diff < -tol) {
      head = { label: '법정 기준보다 더 받는 금액 (월)', value: won(-diff) };
      note = '법으로 정한 최소 금액보다 많이 받고 있습니다.' + tail;
    } else {
      head = { label: '법정 기준과 차이', value: '거의 없음' };
      note = '받아야 할 금액과 실제 받은 금액이 비슷합니다 (차이 ' + won(Math.abs(diff)) + ').' + tail;
    }
    return { head: head, rows: rows, table: table, note: note };
  };

  CALC['weekly-holiday-pay'] = function (v) {
    var wage = num(v.wage), h = num(v.hours);
    if (wage <= 0 || h <= 0) return { empty: '시급과 1주 근로시간을 입력해 주세요.' };
    var R = rateOf(v.year), hh = holidayHours(h);
    var hp = wage * hh, weekly = wage * h + hp;
    var rows = [
      { l: '주휴시간', v: fix(hh, 2) + '시간' },
      { l: '주급 (근로시간분)', v: won(wage * h) },
      { l: '주급 (주휴수당 포함)', v: won(weekly) },
      { l: '월 예상 급여 (4.345주)', v: won(weekly * 365 / 7 / 12) },
      { l: '주휴수당 포함 실질 시급', v: won(weekly / h) },
      { l: R.year + '년 최저시급', v: won(R.r.minWage), k: 'sep' }
    ];
    var note = h < 15 ? '1주 소정근로시간이 15시간 미만이면 주휴수당이 발생하지 않습니다.' : '1주 소정근로일을 개근해야 주휴수당이 발생합니다.';
    if (wage < R.r.minWage) note += ' 입력한 시급이 ' + R.year + '년 최저시급보다 ' + won(R.r.minWage - wage) + ' 적습니다.';
    return { head: { label: '1주 주휴수당', value: won(hp) }, rows: rows, note: note };
  };

  CALC['hourly-wage'] = function (v) {
    var amount = num(v.amount), h = num(v.hours);
    if (amount <= 0 || h <= 0) return { empty: '금액과 1주 근로시간을 입력해 주세요.' };
    var R = rateOf(v.year);
    var hh = v.holiday === 'no' ? 0 : holidayHours(h);
    var mh = Math.ceil((h + hh) * 365 / 7 / 12);
    var wage = v.mode === 'toHourly' ? amount / mh : amount;
    var monthly = wage * mh;
    var rows = [
      { l: '월 환산 근로시간', v: mh + '시간' },
      { l: '시급', v: won(wage) },
      { l: '일급 (8시간)', v: won(wage * 8) },
      { l: '주급', v: won(wage * (h + hh)) },
      { l: '월급', v: won(monthly) },
      { l: '연봉', v: won(monthly * 12) },
      { l: R.year + '년 최저시급', v: won(R.r.minWage), k: 'sep' },
      { l: '최저임금 월 환산액', v: won(R.r.minWage * mh) }
    ];
    var diff = wage - R.r.minWage;
    var note = diff < 0 ? R.year + '년 최저시급보다 시간당 ' + won(-diff) + ' 적습니다.' : R.year + '년 최저시급보다 시간당 ' + won(diff) + ' 많습니다.';
    return v.mode === 'toHourly'
      ? { head: { label: '환산 시급', value: won(wage) }, rows: rows, note: note }
      : { head: { label: '예상 월급 (세전)', value: won(monthly) }, rows: rows, note: note };
  };

  CALC['unemployment-benefit'] = function (v) {
    var pay = num(v.pay), hours = num(v.hours) || 8;
    if (pay <= 0) return { empty: '퇴직 전 3개월 월평균 급여를 입력해 주세요.' };
    var R = rateOf(v.year), r = R.r;
    var table = { y0: [120, 120], y1: [150, 180], y3: [180, 210], y5: [210, 240], y10: [240, 270] };
    var days = (table[v.period] || table.y1)[v.age === 'over50' ? 1 : 0];
    var avg = pay * 12 / 365;
    var raw = avg * 0.6;
    var lower = r.minWage * 0.8 * Math.min(hours, 8);
    var daily = Math.max(Math.min(raw, r.ubMax), lower);
    var applied = daily === lower ? '하한액 적용' : daily === r.ubMax ? '상한액 적용' : '평균임금의 60%';
    return {
      head: { label: '예상 실업급여 총액', value: won(daily * days) },
      rows: [
        { l: '1일 평균임금', v: won(avg) },
        { l: '평균임금의 60%', v: won(raw) },
        { l: R.year + '년 1일 상한액', v: won(r.ubMax) },
        { l: R.year + '년 1일 하한액', v: won(lower) },
        { l: '1일 구직급여', v: won(daily) + ' (' + applied + ')', k: 'sep' },
        { l: '소정급여일수', v: days + '일' },
        { l: '30일 기준 수령액', v: won(daily * 30) }
      ],
      note: '하한액이 상한액보다 높은 해에는 하한액이 지급됩니다. 실제 수급 자격과 금액은 고용센터 심사로 확정됩니다.'
    };
  };

  function leaveOf(year) { return Math.min(25, 15 + Math.floor((year - 1) / 2)); }

  CALC['annual-leave'] = function (v) {
    var s = pd(v.start), ref = pd(v.ref);
    if (!s || !ref) return { empty: '입사일과 기준일을 입력해 주세요.' };
    if (ref < s) return { error: '기준일이 입사일보다 빠릅니다. 날짜를 다시 확인해 주세요.' };
    var t = ymd(s, ref), rows = [{ l: '근속기간', v: span(t) }];
    if (t.y < 1) {
      var got = Math.min(11, t.months);
      rows.push({ l: '1년 미만 월 단위 연차', v: '매월 개근 시 1일 (최대 11일)' });
      rows.push({ l: '다음 연차 발생일', v: fmtDate(addMonths(s, t.months + 1)) });
      rows.push({ l: '입사 1년 되는 날', v: fmtDate(addMonths(s, 12)) + ' · 15일 발생' });
      return { head: { label: '지금까지 발생한 연차', value: got + '일' }, rows: rows, note: '1년간 80% 이상 출근하면 입사 1년이 되는 날 15일이 새로 발생합니다.' };
    }
    var cur = leaveOf(t.y), sum = 11;
    for (var y = 1; y <= t.y; y++) sum += leaveOf(y);
    var next = addMonths(s, (t.y + 1) * 12);
    rows.push({ l: '근속연수', v: '만 ' + t.y + '년 (' + (t.y + 1) + '년 차)' });
    rows.push({ l: '다음 연차 발생일', v: fmtDate(next) });
    rows.push({ l: '다음에 발생할 연차', v: leaveOf(t.y + 1) + '일' });
    rows.push({ l: '입사 후 누적 발생 연차', v: sum + '일', k: 'sep' });
    return { head: { label: '이번 근속연도 연차', value: cur + '일' }, rows: rows, note: '입사일 기준, 매년 80% 이상 출근했다고 가정한 일수입니다. 회계연도 기준으로 관리하는 회사는 일수가 다를 수 있습니다.' };
  };

  CALC['loan'] = function (v) {
    var P = num(v.principal), rate = num(v.rate), n = Math.round(num(v.term) * (v.termUnit === 'month' ? 1 : 12));
    if (P <= 0 || n <= 0) return { empty: '대출 금액과 기간을 입력해 주세요.' };
    if (n > 600) return { error: '대출 기간은 50년(600개월) 이하로 입력해 주세요.' };
    if (rate < 0 || rate > 100) return { error: '금리는 0%에서 100% 사이로 입력해 주세요.' };
    var i = rate / 100 / 12, bal = P, totalInt = 0, body = [], first = 0, last = 0;
    var equal = i === 0 ? P / n : P * i * Math.pow(1 + i, n) / (Math.pow(1 + i, n) - 1);
    for (var k = 1; k <= n; k++) {
      var interest = bal * i, prin;
      if (v.method === 'principal') prin = P / n;
      else if (v.method === 'bullet') prin = k === n ? P : 0;
      else prin = equal - interest;
      if (k === n) prin = bal;
      bal -= prin; totalInt += interest;
      var pay = prin + interest;
      if (k === 1) first = pay;
      last = pay;
      body.push([k + '회', comma(pay), comma(prin), comma(interest), comma(Math.max(0, bal))]);
    }
    var name = { equal: '원리금균등', principal: '원금균등', bullet: '만기일시' }[v.method] || '원리금균등';
    var rows = [
      { l: '상환 방식', v: name + ' · ' + n + '개월' },
      { l: '대출 원금', v: won(P) },
      { l: '총 이자', v: won(totalInt) },
      { l: '총 상환액', v: won(P + totalInt), k: 'sep' }
    ];
    if (v.method !== 'equal' && v.method) rows.splice(1, 0, { l: '마지막 달 상환액', v: won(last) });
    return {
      head: { label: v.method === 'equal' || !v.method ? '매월 상환액' : '첫 달 상환액', value: won(first) },
      rows: rows,
      table: { caption: '회차별 상환 일정', head: ['회차', '상환액', '원금', '이자', '잔액'], body: body },
      note: '금리가 만기까지 변하지 않는다고 가정한 결과입니다. 중도상환수수료와 부대비용은 포함하지 않았습니다.'
    };
  };

  CALC['savings'] = function (v) {
    var A = num(v.amount), n = Math.round(num(v.months)), rate = num(v.rate) / 100;
    if (A <= 0 || n <= 0) return { empty: '금액과 기간을 입력해 주세요.' };
    if (n > 600) return { error: '기간은 600개월 이하로 입력해 주세요.' };
    var principal, interest, m = rate / 12;
    if (v.type === 'deposit') {
      principal = A;
      interest = v.compound === 'compound' ? A * (Math.pow(1 + m, n) - 1) : A * rate * n / 12;
    } else {
      principal = A * n;
      if (v.compound === 'compound') {
        interest = 0;
        for (var k = 1; k <= n; k++) interest += A * (Math.pow(1 + m, k) - 1);
      } else interest = A * m * n * (n + 1) / 2;
    }
    var taxRate = { normal: 0.154, prefer: 0.095, free: 0 }[v.tax];
    if (taxRate === undefined) taxRate = 0.154;
    var tax = floor10(interest * taxRate);
    return {
      head: { label: '만기 수령액 (세후)', value: won(principal + interest - tax) },
      rows: [
        { l: '원금 합계', v: won(principal) },
        { l: '세전 이자', v: won(interest) },
        { l: '이자 과세 (' + fix(taxRate * 100, 1) + '%)', v: '-' + won(tax), k: 'minus' },
        { l: '세후 이자', v: won(interest - tax), k: 'sep' },
        { l: '세후 실질 수익률', v: fix((interest - tax) / principal * 100, 2) + '%' }
      ],
      note: '금융기관의 이자 계산 방식(일할 계산, 우대금리 조건)에 따라 실제 수령액은 조금 다를 수 있습니다.'
    };
  };

  CALC['vat'] = function (v) {
    var a = num(v.amount);
    if (a <= 0) return { empty: '금액을 입력해 주세요.' };
    var supply, vat, total;
    if (v.mode === 'fromTotal') { total = a; supply = Math.round(a / 1.1); vat = total - supply; }
    else { supply = a; vat = Math.round(a * 0.1); total = supply + vat; }
    return {
      head: v.mode === 'fromTotal' ? { label: '부가세', value: won(vat) } : { label: '합계금액 (부가세 포함)', value: won(total) },
      rows: [
        { l: '공급가액', v: won(supply) },
        { l: '부가세 (10%)', v: won(vat) },
        { l: '합계금액', v: won(total), k: 'sep' }
      ],
      note: '원 단위 미만은 반올림했습니다. 거래처와 절사 방식을 따로 정했다면 1원 차이가 날 수 있습니다.'
    };
  };

  var BROKER = {
    sale: [[50000000, 0.6, 250000], [200000000, 0.5, 800000], [900000000, 0.4], [1200000000, 0.5], [1500000000, 0.6], [Infinity, 0.7]],
    rent: [[50000000, 0.5, 200000], [100000000, 0.4, 300000], [600000000, 0.3], [1200000000, 0.4], [1500000000, 0.5], [Infinity, 0.6]]
  };

  CALC['brokerage-fee'] = function (v) {
    var price = num(v.price), monthly = num(v.monthly), deal = v.deal || 'sale';
    if (price <= 0 && !(deal === 'monthly' && monthly > 0)) return { empty: '거래 금액을 입력해 주세요.' };
    var base = price, rows = [];
    if (deal === 'monthly') {
      base = price + monthly * 100;
      if (base < 50000000) base = price + monthly * 70;
      rows.push({ l: '환산 거래금액', v: won(base) });
    } else rows.push({ l: '거래금액', v: won(base) });
    var rate, cap;
    if (v.property === 'officetel') rate = deal === 'sale' ? 0.5 : 0.4;
    else if (v.property === 'other') rate = 0.9;
    else {
      var t = BROKER[deal === 'sale' ? 'sale' : 'rent'];
      for (var i = 0; i < t.length; i++) if (base < t[i][0]) { rate = t[i][1]; cap = t[i][2]; break; }
    }
    var fee = base * rate / 100;
    if (cap) fee = Math.min(fee, cap);
    rows.push({ l: '상한요율', v: fix(rate, 1) + '%' });
    if (cap) rows.push({ l: '한도액', v: won(cap) });
    rows.push({ l: '중개보수 (상한)', v: won(fee), k: 'sep' });
    rows.push({ l: '부가세 10%', v: won(fee * 0.1) });
    rows.push({ l: '부가세 포함 합계', v: won(fee * 1.1) });
    return { head: { label: '최대 중개보수', value: won(fee) }, rows: rows, note: '법정 상한 금액이며 실제 보수는 이 범위 안에서 중개사와 협의해 정합니다. 간이과세 중개사무소는 부가세가 더 적거나 없습니다.' };
  };

  CALC['rent-conversion'] = function (v) {
    var rate = num(v.rate), dep = num(v.deposit);
    if (rate <= 0) return { empty: '전월세 전환율을 입력해 주세요.' };
    if (v.mode === 'toJeonse') {
      var rent = num(v.rent);
      if (rent <= 0) return { empty: '월세를 입력해 주세요.' };
      var conv = rent * 12 / (rate / 100);
      return {
        head: { label: '환산 전세 보증금', value: won(dep + conv) },
        rows: [
          { l: '현재 보증금', v: won(dep) },
          { l: '월세', v: won(rent) },
          { l: '월세의 보증금 환산액', v: won(conv) },
          { l: '적용 전환율', v: fix(rate, 2) + '%' }
        ],
        note: '월세 × 12 ÷ 전환율로 월세를 보증금으로 환산했습니다.'
      };
    }
    var jeonse = num(v.jeonse);
    if (jeonse <= 0) return { empty: '전세 보증금을 입력해 주세요.' };
    if (dep >= jeonse) return { error: '월세 보증금이 전세 보증금보다 작아야 월세가 계산됩니다.' };
    var m = (jeonse - dep) * (rate / 100) / 12;
    return {
      head: { label: '환산 월세', value: won(m) },
      rows: [
        { l: '전세 보증금', v: won(jeonse) },
        { l: '월세 보증금', v: won(dep) },
        { l: '월세로 돌리는 금액', v: won(jeonse - dep) },
        { l: '적용 전환율', v: fix(rate, 2) + '%' },
        { l: '연간 월세 합계', v: won(m * 12), k: 'sep' }
      ],
      note: '(전세 보증금 − 월세 보증금) × 전환율 ÷ 12로 계산했습니다.'
    };
  };

  var PYEONG = 3.305785;
  CALC['pyeong'] = function (v) {
    var a = num(v.area);
    if (a <= 0) return { empty: '면적을 입력해 주세요.' };
    var m2 = v.mode === 'toM2' ? a * PYEONG : a, py = m2 / PYEONG;
    return {
      head: v.mode === 'toM2' ? { label: fix(a, 2) + '평은', value: fix(m2, 2) + '㎡' } : { label: fix(a, 2) + '㎡는', value: fix(py, 2) + '평' },
      rows: [
        { l: '제곱미터', v: fix(m2, 2) + '㎡' },
        { l: '평', v: fix(py, 2) + '평' },
        { l: '제곱피트', v: fix(m2 * 10.7639, 1) + 'ft²' }
      ],
      note: '1평 = 3.305785㎡ (400/121㎡)로 환산했습니다.'
    };
  };

  CALC['percent'] = function (v) {
    if (v.a === '' || v.b === '' || v.a == null || v.b == null) return { empty: '값 A와 값 B를 입력해 주세요.' };
    var a = num(v.a), b = num(v.b);
    switch (v.mode) {
      case 'ratio':
        if (b === 0) return { error: '값 B가 0이면 비율을 계산할 수 없습니다.' };
        return { head: { label: fix(a, 4) + '은(는) ' + fix(b, 4) + '의', value: fix(a / b * 100, 2) + '%' }, rows: [{ l: '계산식', v: fix(a, 4) + ' ÷ ' + fix(b, 4) + ' × 100' }] };
      case 'change':
        if (a === 0) return { error: '값 A가 0이면 증감률을 계산할 수 없습니다.' };
        var c = (b - a) / Math.abs(a) * 100;
        return { head: { label: c >= 0 ? '증가율' : '감소율', value: (c > 0 ? '+' : '') + fix(c, 2) + '%' }, rows: [{ l: '변화량', v: (b - a > 0 ? '+' : '') + fix(b - a, 4) }, { l: '계산식', v: '(' + fix(b, 4) + ' − ' + fix(a, 4) + ') ÷ ' + fix(a, 4) + ' × 100' }] };
      case 'increase':
        return { head: { label: fix(a, 4) + '에서 ' + fix(b, 2) + '% 증가', value: fix(a * (1 + b / 100), 4) }, rows: [{ l: '늘어난 양', v: fix(a * b / 100, 4) }] };
      case 'decrease':
        return { head: { label: fix(a, 4) + '에서 ' + fix(b, 2) + '% 감소', value: fix(a * (1 - b / 100), 4) }, rows: [{ l: '줄어든 양', v: fix(a * b / 100, 4) }] };
      default:
        return { head: { label: fix(a, 4) + '의 ' + fix(b, 2) + '%', value: fix(a * b / 100, 4) }, rows: [{ l: '계산식', v: fix(a, 4) + ' × ' + fix(b, 2) + ' ÷ 100' }] };
    }
  };

  CALC['discount'] = function (v) {
    var p = num(v.price), d1 = num(v.rate), d2 = num(v.extra);
    if (p <= 0) return { empty: '정가를 입력해 주세요.' };
    if (d1 < 0 || d1 > 100 || d2 < 0 || d2 > 100) return { error: '할인율은 0~100% 사이로 입력해 주세요.' };
    var after1 = p * (1 - d1 / 100), fin = after1 * (1 - d2 / 100);
    var rows = [{ l: '정가', v: won(p) }, { l: '할인 (' + fix(d1, 1) + '%)', v: '-' + won(p - after1), k: 'minus' }];
    if (d2 > 0) rows.push({ l: '추가 할인 (' + fix(d2, 1) + '%)', v: '-' + won(after1 - fin), k: 'minus' });
    rows.push({ l: '총 할인 금액', v: won(p - fin), k: 'sep' });
    rows.push({ l: '실제 할인율', v: fix((p - fin) / p * 100, 2) + '%' });
    return { head: { label: '최종 결제 금액', value: won(fin) }, rows: rows, note: d2 > 0 ? '추가 할인은 1차 할인된 가격에 다시 적용되므로 두 할인율을 단순히 더한 것보다 할인 폭이 작습니다.' : '' };
  };

  var ZODIAC = ['쥐', '소', '호랑이', '토끼', '용', '뱀', '말', '양', '원숭이', '닭', '개', '돼지'];
  CALC['age'] = function (v) {
    var b = pd(v.birth), ref = pd(v.ref);
    if (!b || !ref) return { empty: '생년월일을 입력해 주세요.' };
    if (ref < b) return { error: '기준일이 생년월일보다 빠릅니다.' };
    var t = ymd(b, ref), by = b.getUTCFullYear(), ry = ref.getUTCFullYear();
    var next = addMonths(b, (t.y + 1) * 12);
    var toNext = dayDiff(ref, next);
    return {
      head: { label: '만 나이', value: '만 ' + t.y + '세' },
      rows: [
        { l: '정확한 나이', v: '만 ' + t.y + '세 ' + t.m + '개월 ' + t.d + '일' },
        { l: '연 나이 (기준연도 − 출생연도)', v: (ry - by) + '세' },
        { l: '세는 나이 (옛 한국식)', v: (ry - by + 1) + '세' },
        { l: '띠', v: ZODIAC[((by - 4) % 12 + 12) % 12] + '띠' },
        { l: '태어난 요일', v: WEEK[b.getUTCDay()] + '요일' },
        { l: '살아온 날', v: comma(dayDiff(b, ref) + 1) + '일째', k: 'sep' },
        { l: '다음 생일', v: fmtDate(next) + ' · ' + (toNext === 0 ? '오늘' : 'D-' + toNext) }
      ],
      note: '띠는 양력 출생연도 기준입니다. 1~2월생은 음력 설 이전 출생이면 전년도 띠를 쓰기도 합니다.'
    };
  };

  CALC['d-day'] = function (v) {
    var s = pd(v.start), e = pd(v.end), add = v.add === '' || v.add == null ? null : Math.round(num(v.add));
    if (!s) return { empty: '기준일을 입력해 주세요.' };
    if (add != null && Math.abs(add) > 100000) return { error: '더할 일수는 10만 일 이하로 입력해 주세요.' };
    var rows = [], head;
    if (e) {
      var d = dayDiff(s, e), abs = Math.abs(d), lo = d >= 0 ? s : e, hi = d >= 0 ? e : s;
      var weekdays = 0;
      var full = Math.floor(abs / 7);
      weekdays = full * 5;
      for (var x = addDays(lo, full * 7 + 1); x <= hi; x = addDays(x, 1)) { var w = x.getUTCDay(); if (w !== 0 && w !== 6) weekdays++; }
      head = { label: fmtDate(e) + '까지', value: d === 0 ? 'D-Day' : d > 0 ? 'D-' + d : 'D+' + abs };
      rows.push({ l: '두 날짜 사이', v: comma(abs) + '일' });
      rows.push({ l: '기준일 포함 일수', v: comma(abs + 1) + '일' });
      rows.push({ l: '주 단위', v: Math.floor(abs / 7) + '주 ' + (abs % 7) + '일' });
      rows.push({ l: '연·월·일 단위', v: span(ymd(lo, hi)) });
      rows.push({ l: '주말 제외 일수', v: comma(weekdays) + '일' });
    }
    if (add !== null) {
      var r = addDays(s, add);
      rows.push({ l: '기준일 ' + (add >= 0 ? '+' : '−') + comma(Math.abs(add)) + '일', v: fmtDate(r), k: e ? 'sep' : '' });
      rows.push({ l: '기준일을 1일째로 셀 때 ' + comma(Math.abs(add)) + '일째', v: fmtDate(addDays(s, add >= 0 ? add - 1 : add + 1)) });
      if (!head) head = { label: '기준일에서 ' + comma(add) + '일', value: fmtDate(r) };
    }
    if (!head) return { empty: '목표일이나 더할 일수를 입력해 주세요.' };
    return { head: head, rows: rows, note: '주말 제외 일수는 토·일요일만 뺀 값이며 공휴일은 반영하지 않습니다.' };
  };

  CALC['bmi'] = function (v) {
    var h = num(v.height), w = num(v.weight);
    if (h <= 0 || w <= 0) return { empty: '키와 몸무게를 입력해 주세요.' };
    if (h < 50 || h > 250) return { error: '키는 cm 단위로 50~250 사이 값을 입력해 주세요.' };
    var m = h / 100, bmi = w / (m * m);
    var grade = bmi < 18.5 ? '저체중' : bmi < 23 ? '정상' : bmi < 25 ? '비만 전 단계 (과체중)' : bmi < 30 ? '1단계 비만' : bmi < 35 ? '2단계 비만' : '3단계 비만 (고도비만)';
    return {
      head: { label: '체질량지수 (BMI)', value: fix(bmi, 1) },
      rows: [
        { l: '판정', v: grade },
        { l: '정상 체중 범위', v: fix(18.5 * m * m, 1) + ' ~ ' + fix(22.9 * m * m, 1) + 'kg' },
        { l: '표준 체중 (BMI 21 기준)', v: fix(21 * m * m, 1) + 'kg' },
        { l: '표준 체중과의 차이', v: (w - 21 * m * m > 0 ? '+' : '') + fix(w - 21 * m * m, 1) + 'kg' }
      ],
      note: '대한비만학회 성인 기준입니다. 근육량이 많은 사람, 임신부, 성장기 어린이·청소년에게는 맞지 않을 수 있습니다.'
    };
  };

  CALC['bmr'] = function (v) {
    var h = num(v.height), w = num(v.weight), a = num(v.age);
    if (h <= 0 || w <= 0 || a <= 0) return { empty: '나이, 키, 몸무게를 입력해 주세요.' };
    var bmr = 10 * w + 6.25 * h - 5 * a + (v.sex === 'female' ? -161 : 5);
    var tdee = bmr * (num(v.activity) || 1.2);
    return {
      head: { label: '하루 유지 칼로리', value: comma(tdee) + 'kcal' },
      rows: [
        { l: '기초대사량 (BMR)', v: comma(bmr) + 'kcal' },
        { l: '활동 계수', v: '× ' + (num(v.activity) || 1.2) },
        { l: '감량 목표 (−500kcal)', v: comma(Math.max(tdee - 500, bmr * 0.8)) + 'kcal', k: 'sep' },
        { l: '증량 목표 (+300kcal)', v: comma(tdee + 300) + 'kcal' }
      ],
      note: '미플린-세인트 지어(Mifflin-St Jeor) 공식으로 계산한 추정치입니다. 질환이 있거나 식이 조절이 필요하면 전문가와 상담하세요.'
    };
  };

  CALC['character-count'] = function (v) {
    var text = String(v.text || '');
    if (!text) return { empty: '글을 입력하거나 붙여넣으면 바로 글자 수를 셉니다.' };
    var chars = Array.from(text.replace(/\r\n/g, '\n'));
    var noSpace = chars.filter(function (c) { return !/\s/.test(c); });
    var utf8 = 0, euckr = 0;
    chars.forEach(function (c) {
      var cp = c.codePointAt(0);
      utf8 += cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
      euckr += cp < 0x80 ? 1 : 2;
    });
    var words = text.trim() ? text.trim().split(/\s+/).length : 0;
    return {
      head: { label: '공백 포함 글자 수', value: comma(chars.length) + '자' },
      rows: [
        { l: '공백 제외', v: comma(noSpace.length) + '자' },
        { l: '단어 수', v: comma(words) + '개' },
        { l: '줄 수', v: comma(text.split(/\r\n|\n/).length) + '줄' },
        { l: '바이트 (한글 2바이트, EUC-KR)', v: comma(euckr) + 'byte', k: 'sep' },
        { l: '바이트 (한글 3바이트, UTF-8)', v: comma(utf8) + 'byte' },
        { l: '200자 원고지', v: fix(chars.length / 200, 1) + '장' }
      ],
      note: '입력한 글은 서버로 전송되지 않고 이 기기 안에서만 계산됩니다.'
    };
  };

  CALC['dutch-pay'] = function (v) {
    var total = num(v.total), n = Math.round(num(v.people)), unit = num(v.unit) || 1;
    if (total <= 0 || n <= 0) return { empty: '총 금액과 인원수를 입력해 주세요.' };
    var each = Math.floor(total / n / unit) * unit;
    var rest = total - each * n;
    return {
      head: { label: '1인당 금액', value: won(each) },
      rows: [
        { l: '총 금액', v: won(total) },
        { l: '인원', v: n + '명' },
        { l: '정확히 나눈 금액', v: fix(total / n, 2) + '원' },
        { l: '모이는 금액', v: won(each * n), k: 'sep' },
        { l: '남는 차액 (결제한 사람 부담)', v: won(rest) }
      ],
      note: rest > 0 ? '결제한 사람은 ' + won(each + rest) + '을 부담하게 됩니다.' : '차액 없이 딱 나누어떨어집니다.'
    };
  };

  CALC['overtime-pay'] = function (v) {
    var wage = num(v.wage);
    if (wage <= 0) return { empty: '통상시급을 입력해 주세요.' };
    var ot = num(v.overtime), night = num(v.night), hol = num(v.holiday), holOver = num(v.holidayOver);
    if (ot + night + hol + holOver <= 0) return { empty: '연장·야간·휴일근로 시간 중 하나 이상을 입력해 주세요.' };
    var big = v.size !== 'under5';
    var rOt = big ? 1.5 : 1, rNight = big ? 0.5 : 0, rHol = big ? 1.5 : 1, rHolOver = big ? 2 : 1;
    var pOt = wage * ot * rOt, pNight = wage * night * rNight, pHol = wage * hol * rHol, pHolOver = wage * holOver * rHolOver;
    var rows = [{ l: '통상시급', v: won(wage) }];
    if (ot) rows.push({ l: '연장근로 ' + fix(ot, 1) + '시간 × ' + rOt, v: won(pOt) });
    if (night) rows.push({ l: '야간 가산 ' + fix(night, 1) + '시간 × ' + rNight, v: won(pNight) });
    if (hol) rows.push({ l: '휴일근로(8시간 이내) ' + fix(hol, 1) + '시간 × ' + rHol, v: won(pHol) });
    if (holOver) rows.push({ l: '휴일근로(8시간 초과) ' + fix(holOver, 1) + '시간 × ' + rHolOver, v: won(pHolOver) });
    var total = pOt + pNight + pHol + pHolOver;
    var plain = wage * (ot + hol + holOver);
    rows.push({ l: '이 중 가산분 (법정 추가 수당)', v: won(total - plain), k: 'sep' });
    return {
      head: { label: '연장·야간·휴일수당 합계', value: won(total) },
      rows: rows,
      note: big ? '야간 가산은 밤 10시~오전 6시에 일한 시간에 통상시급의 50%를 더하는 금액입니다. 그 시간의 기본 임금이나 연장수당은 따로 계산됩니다.' : '상시 근로자 5인 미만 사업장은 가산수당 규정이 적용되지 않아, 일한 시간만큼의 시급만 계산했습니다.'
    };
  };

  CALC['dismissal-pay'] = function (v) {
    var wage = num(v.wage), hours = num(v.hours);
    if (wage <= 0 || hours <= 0) return { empty: '통상시급과 1일 소정근로시간을 입력해 주세요.' };
    var daily = wage * hours;
    var noticed = Math.min(30, Math.max(0, Math.round(num(v.noticed))));
    var rows = [
      { l: '통상시급', v: won(wage) },
      { l: '1일 통상임금 (' + fix(hours, 1) + '시간)', v: won(daily) },
      { l: '해고 예고를 받은 날', v: '해고 ' + noticed + '일 전' }
    ];
    if (noticed >= 30) return { head: { label: '해고예고수당', value: '대상 아님' }, rows: rows, note: '해고일 30일 전에 예고를 받았다면 해고예고수당은 발생하지 않습니다.' };
    return {
      head: { label: '해고예고수당', value: won(daily * 30) },
      rows: rows,
      note: '30일 전에 예고하지 않으면 예고 기간이 며칠 모자라든 30일분 통상임금 전액을 지급해야 합니다. 근속 3개월 미만 등 예외에 해당하면 받을 수 없습니다.'
    };
  };

  CALC['freelance-tax'] = function (v) {
    var a = num(v.amount);
    if (a <= 0) return { empty: '금액을 입력해 주세요.' };
    var gross = a;
    if (v.mode === 'fromNet') {
      gross = Math.round(a / 0.967);
      // 절사 때문에 생기는 오차 보정
      for (var d = 0; d <= 40; d++) {
        var g = gross + (d % 2 ? (d + 1) / 2 : -d / 2);
        var t = floor10(g * 0.03);
        if (g - t - floor10(t * 0.1) === a) { gross = g; break; }
      }
    }
    var tax = floor10(gross * 0.03), local = floor10(tax * 0.1);
    return {
      head: v.mode === 'fromNet' ? { label: '계약 금액 (세전)', value: won(gross) } : { label: '실제 받는 금액', value: won(gross - tax - local) },
      rows: [
        { l: '계약 금액 (세전)', v: won(gross) },
        { l: '소득세 3%', v: '-' + won(tax), k: 'minus' },
        { l: '지방소득세 0.3%', v: '-' + won(local), k: 'minus' },
        { l: '떼는 세금 합계', v: won(tax + local), k: 'sep' },
        { l: '실제 받는 금액', v: won(gross - tax - local) }
      ],
      note: '미리 뗀 3.3%는 확정된 세금이 아닙니다. 다음 해 5월 종합소득세 신고에서 실제 세금과 비교해 더 냈으면 돌려받습니다.'
    };
  };

  CALC['leave-pay'] = function (v) {
    var wage = num(v.wage), hours = num(v.hours), days = num(v.days);
    if (wage <= 0 || hours <= 0 || days <= 0) return { empty: '통상시급, 1일 소정근로시간, 남은 연차 일수를 입력해 주세요.' };
    var daily = wage * hours;
    return {
      head: { label: '연차수당 (세전)', value: won(daily * days) },
      rows: [
        { l: '통상시급', v: won(wage) },
        { l: '1일 통상임금 (' + fix(hours, 1) + '시간)', v: won(daily) },
        { l: '미사용 연차', v: fix(days, 1) + '일' }
      ],
      note: '회사가 연차 사용 촉진 절차를 법대로 밟았는데도 쓰지 않은 연차는 수당을 받을 수 없습니다. 퇴직 때 남은 연차는 촉진 여부와 관계없이 받습니다.'
    };
  };

  // 목표 실수령액 → 필요한 세전 월급 (이분 탐색)
  function grossFor(target, o) {
    var lo = target, hi = target * 3 + 1000000;
    for (var i = 0; i < 60; i++) {
      var mid = (lo + hi) / 2;
      if (netPay({ year: o.year, monthly: mid, nontax: o.nontax, family: o.family, kids: o.kids }).net >= target) hi = mid; else lo = mid;
    }
    // 간이세액은 급여 구간마다 계단식으로 뛰어, 100원 단위로 올림하다가 목표에 몇십 원 못 미칠 수 있다 → 채워질 때까지 올린다
    var g = Math.ceil(hi / 100) * 100;
    for (var k = 0; k < 2000 && netPay({ year: o.year, monthly: g, nontax: o.nontax, family: o.family, kids: o.kids }).net < target; k++) g += 100;
    return g;
  }

  CALC['salary-reverse'] = function (v) {
    var target = num(v.target);
    if (target <= 0) return { empty: '받고 싶은 월 실수령액을 입력해 주세요.' };
    var monthly = grossFor(target, v);
    var p = netPay({ year: v.year, monthly: monthly, nontax: v.nontax, family: v.family, kids: v.kids });
    return {
      head: { label: '필요한 연봉 (세전)', value: won(monthly * 12) },
      rows: [
        { l: '목표 월 실수령액', v: won(target) },
        { l: '필요한 월 급여 (세전)', v: won(monthly) },
        { l: '4대보험', v: '-' + won(p.pension + p.health + p.care + p.emp), k: 'minus' },
        { l: '소득세·지방소득세', v: '-' + won(p.tax + p.local), k: 'minus' },
        { l: '이 급여의 월 실수령액', v: won(p.net), k: 'sep' },
        { l: '퇴직금 포함 연봉이라면', v: won(monthly * 13) }
      ],
      note: p.year + '년 요율로 계산한 추정치입니다. 연봉 협상에서는 이 금액보다 조금 여유 있게 잡는 것이 안전합니다.'
    };
  };

  CALC['salary-compare'] = function (v) {
    var a = num(v.a), b = num(v.b);
    if (a <= 0 || b <= 0) return { empty: '현재 연봉과 바뀌는 연봉을 입력해 주세요.' };
    var o = function (y) { return netPay({ year: v.year, monthly: y / 12, nontax: v.nontax, family: v.family, kids: v.kids }); };
    var pa = o(a), pb = o(b), dGross = (b - a) / 12, dNet = pb.net - pa.net;
    var sign = function (n) { return (n > 0 ? '+' : n < 0 ? '-' : '') + won(Math.abs(n)); };
    var keep = dGross !== 0 ? dNet / dGross * 100 : 0;
    return {
      head: { label: '월 실수령액 차이', value: sign(dNet) },
      rows: [
        { l: '현재 연봉의 월 실수령액', v: won(pa.net) },
        { l: '바뀌는 연봉의 월 실수령액', v: won(pb.net) },
        { l: '연봉 인상률', v: (b >= a ? '+' : '-') + fix(Math.abs(b - a) / a * 100, 1) + '%', k: 'sep' },
        { l: '월 세전 급여 차이', v: sign(dGross) },
        { l: '늘어나는 4대보험·세금 (월)', v: sign(dGross - dNet) },
        { l: '연 실수령액 차이', v: sign(dNet * 12) }
      ],
      note: dGross !== 0 ? '세전 인상분 가운데 약 ' + fix(keep, 0) + '%가 실제 통장에 들어옵니다. 연봉이 높을수록 이 비율은 낮아집니다.' : '두 연봉이 같습니다.'
    };
  };

  // 육아휴직 급여: 월별 지급률·상한 (2025년 개편 기준, 2027년 변경 발표 없음)
  var MAN = 10000;
  function parentalCap(type, m) {
    if (m > 6) return { rate: 0.8, cap: 160 * MAN };
    if (type === 'both') return { rate: 1, cap: [250, 250, 300, 350, 400, 450][m - 1] * MAN };
    if (m <= 3) return { rate: 1, cap: (type === 'single' ? 300 : 250) * MAN };
    return { rate: 1, cap: 200 * MAN };
  }

  CALC['parental-leave-pay'] = function (v) {
    var wage = num(v.wage), months = Math.round(num(v.months));
    if (wage <= 0 || months <= 0) return { empty: '월 통상임금과 휴직 개월 수를 입력해 주세요.' };
    if (months > 18) return { error: '육아휴직은 자녀 1명당 최대 18개월까지 쓸 수 있습니다.' };
    var total = 0, body = [], first = 0;
    for (var m = 1; m <= months; m++) {
      var c = parentalCap(v.type, m);
      var pay = Math.max(Math.min(wage * c.rate, c.cap), 70 * MAN);
      if (m === 1) first = pay;
      total += pay;
      body.push([m + '개월 차', (c.rate * 100) + '%', won(c.cap), won(pay)]);
    }
    return {
      head: { label: '육아휴직 급여 합계', value: won(total) },
      rows: [
        { l: '월 통상임금', v: won(wage) },
        { l: '휴직 기간', v: months + '개월' },
        { l: '첫 달 급여', v: won(first) },
        { l: '월평균 급여', v: won(total / months), k: 'sep' }
      ],
      note: '육아휴직 급여는 세금을 떼지 않습니다. 2025년 개편 기준이며, 휴직 중 회사가 따로 주는 돈이 있으면 급여가 줄 수 있습니다.',
      table: { caption: '월별 육아휴직 급여', head: ['기간', '지급률', '월 상한', '받는 금액'], body: body }
    };
  };

  CALC['maternity-leave-pay'] = function (v) {
    var wage = num(v.wage);
    if (wage <= 0) return { empty: '월 통상임금을 입력해 주세요.' };
    var R = rateOf(v.year), r = R.r;
    var cap = Math.max(r.matCap, r.minWage * 209);
    var days = v.kind === 'multi' ? 120 : v.kind === 'premature' ? 100 : 90;
    var paidDays = v.kind === 'multi' ? 75 : 60;
    var restDays = days - paidDays;
    var daily = wage / 30, capDaily = Math.min(wage, cap) / 30;
    var insurance, company;
    if (v.size === 'large') { company = daily * paidDays; insurance = capDaily * restDays; }
    else { insurance = capDaily * days; company = (daily - capDaily) * paidDays; }
    return {
      head: { label: '휴가 기간에 받는 금액', value: won(company + insurance) },
      rows: [
        { l: '월 통상임금', v: won(wage) },
        { l: '휴가 일수', v: days + '일' },
        { l: '처음 ' + paidDays + '일 (통상임금 100%)', v: won(daily * paidDays) },
        { l: '나머지 ' + restDays + '일 (월 상한 ' + comma(cap) + '원)', v: won(capDaily * restDays) },
        { l: '고용보험에서 받는 금액', v: won(insurance), k: 'sep' },
        { l: '회사에서 받는 금액', v: won(company) }
      ],
      note: R.year + '년 기준 추정치입니다.' + (R.year >= 2027 ? ' 2027년 상한액은 확정 고시 전이라 최저임금 월 환산액으로 계산했습니다.' : '') + ' 통상임금이 최저임금보다 낮으면 최저임금 기준으로 받습니다.'
    };
  };

  // ───────── 상황별 한 번에 ─────────
  CALC['quit-all'] = function (v) {
    var s = pd(v.start), e = pd(v.end), pay = num(v.pay);
    if (!s || !e) return { empty: '입사일과 퇴사일을 입력해 주세요.' };
    if (e < s) return { error: '퇴사일이 입사일보다 빠릅니다. 날짜를 다시 확인해 주세요.' };
    if (pay <= 0) return { empty: '세전 월급을 입력해 주세요.' };
    var worked = dayDiff(s, addDays(e, 1));
    var sevR = CALC['severance']({ start: v.start, end: v.end, pay3: pay * 3 });
    var sev = worked >= 365 ? Number(String(sevR.head.value).replace(/[^0-9]/g, '')) : 0;
    var dayWage = pay / 209 * 8;
    var leave = dayWage * num(v.leave);
    var fired = v.reason === 'fired', forced = fired || v.reason === 'forced';
    var notice = fired && worked >= 90 && num(v.noticed) < 30 ? dayWage * 30 : 0;
    var ub = 0, ubDays = 0, ubDaily = 0;
    if (forced && worked >= 180) {
      var period = worked < 365 ? 'y0' : worked < 365 * 3 ? 'y1' : worked < 365 * 5 ? 'y3' : worked < 365 * 10 ? 'y5' : 'y10';
      var u = CALC['unemployment-benefit']({ year: v.year, age: v.age, period: period, pay: pay, hours: 8 });
      ub = Number(String(u.head.value).replace(/[^0-9]/g, ''));
      ubDays = parseInt(u.rows[5].v, 10); ubDaily = ub / ubDays;
    }
    var once = sev + leave + notice;
    var rows = [
      { l: '재직일수', v: comma(worked) + '일' },
      { l: '퇴직금', v: worked >= 365 ? won(sev) : '대상 아님 (1년 미만)', k: 'sep' },
      { l: '남은 연차수당 (' + fix(num(v.leave), 1) + '일)', v: won(leave) }
    ];
    if (fired) rows.push({ l: '해고예고수당', v: notice > 0 ? won(notice) : '대상 아님' });
    rows.push({ l: '퇴사 때 받는 돈 (세전)', v: won(once), k: 'sep' });
    rows.push({ l: '실업급여 (' + (ub > 0 ? ubDays + '일' : '대상 아님') + ')', v: ub > 0 ? won(ub) : '0원' });
    var body = [
      ['퇴직금', worked >= 365 ? won(sev) : '없음', '퇴사 후 14일 안에 지급'],
      ['남은 연차수당', won(leave), '퇴사 후 14일 안에 지급'],
    ];
    if (fired) body.push(['해고예고수당', notice > 0 ? won(notice) : '없음', worked < 90 ? '근무 3개월 미만은 대상 아님' : notice > 0 ? '30일 전에 알리지 않았을 때 30일분' : '30일 전에 통보받아 대상 아님']);
    body.push(['실업급여', ub > 0 ? '하루 ' + won(ubDaily) + ' × ' + ubDays + '일' : '없음', ub > 0 ? '고용센터에 신청, 4주마다 지급' : (forced ? '고용보험 가입 180일 이상이어야 받습니다.' : '자발적 퇴사는 원칙적으로 받지 못합니다.')]);
    var note = '주 40시간(월 209시간) 근무, 월급이 일정한 경우로 계산한 세전 추정치입니다.';
    if (!forced) note += ' 자발적 퇴사라도 임금체불, 통근 곤란, 괴롭힘 같은 정당한 사유가 있으면 실업급여를 받을 수 있습니다.';
    return { head: { label: '퇴사하면 받을 돈 합계', value: won(once + ub) }, rows: rows, note: note,
      table: { caption: '항목별 금액과 받는 시기', head: ['항목', '금액', '언제·어떻게'], body: body } };
  };

  CALC['baby-all'] = function (v) {
    var wage = num(v.wage), months = Math.round(num(v.months));
    if (wage <= 0) return { empty: '월 통상임금을 입력해 주세요.' };
    if (months > 18) return { error: '육아휴직은 자녀 1명당 최대 18개월까지 쓸 수 있습니다.' };
    var n = function (r) { return Number(String(r.head.value).replace(/[^0-9]/g, '')); };
    var mat = CALC['maternity-leave-pay']({ year: v.year, wage: wage, kind: v.kind, size: v.size });
    var matPay = n(mat), matDays = v.kind === 'multi' ? 120 : v.kind === 'premature' ? 100 : 90;
    var par = months > 0 ? CALC['parental-leave-pay']({ wage: wage, months: months, type: v.type }) : null;
    var parPay = par ? n(par) : 0;
    var total = matPay + parPay, span = matDays / 30 + months;
    var usual = wage * span;
    var body = [['출산전후휴가 ' + matDays + '일', '통상임금 100% (일부 상한)', won(matPay)]];
    if (par) par.table.body.forEach(function (b) { body.push(['육아휴직 ' + b[0], b[1] + ' (상한 ' + b[2] + ')', b[3]]); });
    return {
      head: { label: '출산휴가 + 육아휴직 받을 돈', value: won(total) },
      rows: [
        { l: '월 통상임금', v: won(wage) },
        { l: '쉬는 기간', v: '약 ' + fix(span, 1) + '개월' },
        { l: '출산전후휴가 급여 (' + matDays + '일)', v: won(matPay), k: 'sep' },
        { l: '육아휴직 급여 (' + months + '개월)', v: won(parPay) },
        { l: '월평균 받는 돈', v: won(total / span), k: 'sep' },
        { l: '평소 급여 대비', v: fix(total / usual * 100, 0) + '%' }
      ],
      note: '출산휴가에 이어 육아휴직을 쓰는 경우의 추정치입니다. 육아휴직 급여는 세금을 떼지 않습니다. 배우자가 따로 받는 급여는 포함하지 않았습니다.',
      table: { caption: '기간별 받는 돈', head: ['기간', '기준', '받는 금액'], body: body }
    };
  };

  var api = { CALC: CALC, RATES: RATES, simpleTax: simpleTax, netPay: netPay, rateOf: rateOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.CALC = CALC; root.CALC_RATES = RATES; root.CALC_NET = netPay; }
})(typeof window !== 'undefined' ? window : this);
