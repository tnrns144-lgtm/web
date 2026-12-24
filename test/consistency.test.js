// 계산기 전체 점검: 서로 일치하는지, 상식에 맞는지, 경계값과 이상한 입력에서 깨지지 않는지
const test = require('node:test');
const assert = require('node:assert');
const { CALC, netPay, RATES } = require('../src/assets/calc.js');
const { calculators } = require('../src/calculators.js');

const n = (s) => Number(String(s).replace(/[^\d.-]/g, ''));
const today = new Date().toISOString().slice(0, 10);
const defaults = (c) => { const v = {}; for (const f of c.fields) v[f.id] = f.type === 'date' ? (/^\d{4}/.test(f.value) ? f.value : today) : f.value; return v; };
const textOf = (r) => JSON.stringify(r);

// 간이세액표 산식은 연 총급여 4,500만·7,000만·1억 2천만 원에서 공제액이 계단식으로 줄어,
// 그 경계를 넘는 순간 세금이 한 번에 늘고 실수령액이 잠깐 줄어든다 (법정 산식의 특성). 그 밖의 구간에서는 줄면 안 된다.
test('실수령액: 급여가 오르면 실수령액도 오른다 (법정 산식의 경계 3곳 제외), 공제는 0 이상·급여 미만', () => {
  const cliffs = [45000000, 70000000, 120000000].map((t) => t / 12);
  for (const year of [2026, 2027]) for (const family of [1, 3]) {
    let prev = 0;
    for (let m = 1000000; m <= 15000000; m += 10000) {
      const p = netPay({ year, monthly: m, nontax: 0, family, kids: 0 });
      for (const k of ['pension', 'health', 'care', 'emp', 'tax', 'local']) assert.ok(p[k] >= 0 && Number.isFinite(p[k]), `${k} ${m}`);
      assert.ok(p.deduct < m, `공제가 급여 이상 ${m}`);
      const nearCliff = cliffs.some((c) => Math.abs(m - c) <= 20000);
      if (nearCliff) assert.ok(p.net > prev - 30000, `경계 ${m}원에서 실수령액이 3만 원 넘게 줄어듦 (${prev} → ${p.net})`);
      else assert.ok(p.net > prev, `급여 ${m}원에서 실수령액이 줄어듦 (${prev} → ${p.net}, ${year}년 가족 ${family})`);
      prev = p.net;
    }
  }
});

test('국민연금 상·하한: 하한 아래는 하한 기준, 상한 위는 더 늘지 않음', () => {
  const r = RATES[2026], of = (m) => netPay({ year: 2026, monthly: m, nontax: 0, family: 1, kids: 0 }).pension;
  assert.strictEqual(of(r.pLow - 100000), of(r.pLow));
  assert.strictEqual(of(r.pHigh), of(r.pHigh + 5000000));
  assert.ok(of(r.pHigh) > of(r.pHigh - 1000000));
  assert.strictEqual(of(r.pHigh), Math.floor(r.pHigh * r.pension / 10) * 10);
});

test('연봉 계산기: 연봉 기준과 월급 기준이 같고, 퇴직금 포함은 13으로 나눈다', () => {
  for (const a of [24000000, 36000000, 60000000, 120000000]) {
    const base = { year: '2027', nontax: 200000, family: 1, kids: 0 };
    const y = CALC.salary({ ...base, basis: 'annual', amount: a, severance: 'separate' });
    const m = CALC.salary({ ...base, basis: 'monthly', amount: a / 12 });
    const inc = CALC.salary({ ...base, basis: 'annual', amount: a, severance: 'included' });
    assert.strictEqual(y.head.value, m.head.value);
    assert.strictEqual(n(inc.head.value), Math.round(netPay({ year: 2027, monthly: a / 13, nontax: 200000, family: 1, kids: 0 }).net));
    assert.strictEqual(n(y.head.value), Math.round(netPay({ year: 2027, monthly: a / 12, nontax: 200000, family: 1, kids: 0 }).net));
  }
});

test('연봉 역산: 나온 연봉을 다시 넣으면 목표 실수령액 이상이고 차이는 1만 원 이내', () => {
  for (const year of ['2026', '2027']) for (let target = 1500000; target <= 9000000; target += 250000) {
    const r = CALC['salary-reverse']({ year, target, nontax: 200000, family: 1, kids: 0 });
    const back = netPay({ year: Number(year), monthly: n(r.head.value) / 12, nontax: 200000, family: 1, kids: 0 }).net;
    assert.ok(back >= target - 1 && back - target < 10000, `목표 ${target} → 연봉 ${r.head.value} → 다시 ${back}`);
  }
});

test('연봉 인상: 차이 = 두 연봉의 실수령액 차', () => {
  const v = { year: '2027', a: 40000000, b: 44000000, nontax: 200000, family: 1, kids: 0 };
  const of = (a) => netPay({ year: 2027, monthly: a / 12, nontax: 200000, family: 1, kids: 0 }).net;
  assert.strictEqual(n(CALC['salary-compare'](v).head.value), Math.round(of(v.b) - of(v.a)));
});

test('시급 ↔ 월급: 주 40시간이면 209시간, 되돌리면 원래 시급', () => {
  for (const w of [10320, 10700, 12000, 15000, 25000]) {
    const m = CALC['hourly-wage']({ year: '2027', mode: 'toMonthly', amount: w, hours: 40, holiday: 'yes' });
    assert.strictEqual(n(m.head.value), w * 209);
    const h = CALC['hourly-wage']({ year: '2027', mode: 'toHourly', amount: w * 209, hours: 40, holiday: 'yes' });
    assert.strictEqual(n(h.head.value), w);
  }
});

test('주휴수당 경계: 14.9시간 0원, 15시간부터, 40시간 넘어도 8시간분', () => {
  const of = (hours) => CALC['weekly-holiday-pay']({ year: '2027', wage: 10000, hours });
  assert.strictEqual(n(of(14.9).head.value), 0);
  assert.strictEqual(n(of(15).head.value), 30000);
  assert.strictEqual(n(of(20).head.value), 40000);
  assert.strictEqual(n(of(40).head.value), 80000);
  assert.strictEqual(n(of(52).head.value), 80000);
});

test('퇴직금 경계: 1년에 하루 모자라면 없음, 1년이면 있음', () => {
  const of = (end) => CALC.severance({ start: '2025-03-01', end, pay3: 9000000, bonus: 0, leavePay: 0 });
  const short = of('2026-02-27'), ok = of('2026-03-01');
  assert.ok(!short.head || n(short.head.value) === 0, '1년 미만인데 퇴직금이 나옴: ' + textOf(short).slice(0, 120));
  assert.ok(ok.head && n(ok.head.value) > 2500000 && n(ok.head.value) < 3500000, textOf(ok).slice(0, 160));
});

test('퇴직금: 근속이 길수록 늘고, 급여에 비례', () => {
  const of = (end, pay3) => n(CALC.severance({ start: '2020-01-01', end, pay3, bonus: 0, leavePay: 0 }).head.value);
  assert.ok(of('2025-01-01', 9000000) > of('2023-01-01', 9000000));
  const a = of('2025-01-01', 9000000), b = of('2025-01-01', 18000000);
  assert.ok(Math.abs(b - a * 2) <= 2);
});

test('실업급여: 하루 금액은 하한과 상한 사이, 가입기간이 길수록 받는 날이 늘어남', () => {
  let prevDays = 0;
  for (const period of ['u1', 'y1', 'y3', 'y5', 'y10']) {
    const r = CALC['unemployment-benefit']({ year: '2026', age: 'under50', period, pay: 3000000, hours: 8 });
    if (r.empty) continue;
    const t = textOf(r), days = Number((t.match(/(\d{3})일/) || [])[1]);
    assert.ok(days >= prevDays, `${period}: ${days} < ${prevDays}`); prevDays = days;
  }
  for (const pay of [1000000, 2000000, 3000000, 6000000, 20000000]) {
    const r = CALC['unemployment-benefit']({ year: '2026', age: 'under50', period: 'y3', pay, hours: 8 });
    const total = n(r.head.value);
    assert.ok(total >= RATES[2026].minWage * 0.8 * 8 * 120 && total <= 68100 * 270 * 1.05, `${pay}: ${total}`);
  }
});

test('연장·야간·휴일수당: 5인 미만은 가산 없음, 5인 이상은 1.5배', () => {
  const v = { wage: 10000, overtime: 10, night: 0, holiday: 0, holidayOver: 0 };
  assert.strictEqual(n(CALC['overtime-pay']({ ...v, size: 'over5' }).head.value), 150000);
  const small = CALC['overtime-pay']({ ...v, size: 'under5' });
  assert.ok(n(small.head.value) <= 100000, textOf(small).slice(0, 120));
});

test('3.3%: 세전 → 세후 → 세전 되돌리기', () => {
  for (const g of [300000, 1000000, 3333330, 10000000]) {
    const net = n(CALC['freelance-tax']({ mode: 'fromGross', amount: g }).head.value);
    const back = n(CALC['freelance-tax']({ mode: 'fromNet', amount: net }).head.value);
    assert.ok(Math.abs(back - g) <= 20, `${g} → ${net} → ${back}`);
    assert.ok(net < g && net > g * 0.96);
  }
});

test('금액별 페이지의 숫자는 계산기와 같다', () => {
  const sal = require('../src/salarypages.js'), wage = require('../src/wagepages.js');
  const ctx = { calc: require('../src/assets/calc.js'), url: (p) => p };
  for (const p of sal) {
    const net = Math.round(netPay({ year: 2027, monthly: p.salaryMan * 10000 / 12, nontax: 200000, family: 1, kids: 0 }).net).toLocaleString('ko-KR');
    assert.ok(p.title(ctx).includes(net) && p.html(ctx).includes(net), p.slug);
    assert.strictEqual(net + '원', CALC.salary({ year: '2027', basis: 'annual', amount: p.salaryMan * 10000, severance: 'separate', nontax: 200000, family: 1, kids: 0 }).head.value);
  }
  for (const x of wage.WAGES) {
    const p = wage.find((q) => q.slug === wage.wageSlug(x));
    assert.ok(p.title(ctx).includes((x * 209).toLocaleString('ko-KR')), p.slug);
    assert.strictEqual(n(CALC['hourly-wage']({ year: '2027', mode: 'toMonthly', amount: x, hours: 40, holiday: 'yes' }).head.value), x * 209);
    const m20 = n(CALC['hourly-wage']({ year: '2027', mode: 'toMonthly', amount: x, hours: 20, holiday: 'yes' }).head.value);
    assert.ok(p.html(ctx).includes(m20.toLocaleString('ko-KR')), `${p.slug} 주 20시간 ${m20}`);
  }
  for (const m of wage.MONTHS) {
    const p = wage.find((q) => q.slug === wage.monSlug(m));
    const net = Math.round(netPay({ year: 2027, monthly: m * 10000, nontax: 200000, family: 1, kids: 0 }).net).toLocaleString('ko-KR');
    assert.ok(p.title(ctx).includes(net), p.slug);
  }
});

test('모든 계산기: 기본값으로 결과가 나오고 깨진 글자가 없다', () => {
  for (const c of calculators) {
    const r = CALC[c.slug](defaults(c));
    assert.ok(r && (r.head || r.empty), c.slug);
    if (c.slug !== 'character-count') assert.ok(r.head, `${c.slug}: 기본값에서 결과 없음 (${r.empty})`);
    assert.ok(!/NaN|undefined|Infinity|\[object/.test(textOf(r)), `${c.slug}: ${textOf(r).slice(0, 200)}`);
  }
});

test('모든 계산기: 0·빈칸·음수·아주 큰 수·글자·이상한 날짜를 넣어도 오류나 깨진 글자가 없다', () => {
  const junkNum = [0, '', -1, -1000000, 0.0001, 999999999999, 1e15, 'abc', null, undefined, '1,000', ' '];
  const junkDate = ['', 'abc', '2026-13-45', '0001-01-01', '9999-12-31', '2026-02-30', null];
  for (const c of calculators) {
    const base = defaults(c);
    for (const f of c.fields) {
      const junk = f.type === 'date' ? junkDate : (f.type === 'money' || f.type === 'number') ? junkNum : f.type === 'textarea' ? ['', 'a'.repeat(50000), '😀한글\n\t', null] : ['', 'zzz', null];
      for (const j of junk) {
        let r;
        try { r = CALC[c.slug]({ ...base, [f.id]: j }); } catch (e) { assert.fail(`${c.slug}.${f.id}=${JSON.stringify(j)} 에서 오류: ${e.message}`); }
        assert.ok(r && (r.head || r.empty || r.error), `${c.slug}.${f.id}=${JSON.stringify(j)}: 결과 형식`);
        assert.ok(!/NaN|undefined|Infinity|\[object/.test(textOf(r)), `${c.slug}.${f.id}=${JSON.stringify(j)}: ${textOf(r).slice(0, 220)}`);
      }
    }
  }
});

test('모든 계산기: 금액 입력이 음수일 때 결과 금액이 음수로 나오지 않는다', () => {
  for (const c of calculators) {
    const base = defaults(c);
    for (const f of c.fields.filter((x) => x.type === 'money')) {
      const r = CALC[c.slug]({ ...base, [f.id]: -5000000 });
      if (r.head && c.slug !== 'salary-compare') assert.ok(!/^-/.test(String(r.head.value).trim()), `${c.slug}.${f.id}=-5,000,000 → ${r.head.value}`);
    }
  }
});

// 핵심 계산기 설명 글의 "상황별 예시" 숫자가 실제 계산 결과와 같은지 확인 (요율이 바뀌면 글도 고치도록)
test('핵심 계산기 설명 글의 예시 금액이 계산 결과와 일치한다', () => {
  const S = { year: '2027', basis: 'annual', severance: 'separate', nontax: 200000, family: 1, kids: 0 };
  const cases = [
    ['weekly-holiday-pay', { year: '2027', wage: 10700, hours: 15 }, ['32,100원', '192,600원', '12,840원']],
    ['weekly-holiday-pay', { year: '2027', wage: 10700, hours: 24 }, ['51,360원']],
    ['hourly-wage', { year: '2027', mode: 'toHourly', amount: 2300000, hours: 40, holiday: 'yes' }, ['11,005원', '305원', '2,236,300원']],
    ['hourly-wage', { year: '2027', mode: 'toHourly', amount: 2200000, hours: 40, holiday: 'yes' }, ['10,526원', '174원']],
    ['hourly-wage', { year: '2027', mode: 'toMonthly', amount: 10700, hours: 20, holiday: 'yes' }, ['1,123,500원']],
    ['salary', { ...S, amount: 30000000 }, ['2,500,000원', '261,940원', '2,238,060원']],
    ['salary', { ...S, amount: 30000000, severance: 'included' }, ['2,307,692원', '235,620원', '2,072,072원']],
    ['salary', { ...S, amount: 40000000 }, ['406,220원', '2,927,113원', '84,620원']],
    ['salary', { ...S, amount: 40000000, family: 3, kids: 1 }, ['329,710원', '3,003,623원', '15,070원']],
    ['severance', { start: '2024-03-04', end: '2027-03-03', pay3: 9000000, bonus: 0, leavePay: 0 }, ['1,095일', '100,000원', '9,000,000원']],
    ['severance', { start: '2024-03-04', end: '2027-03-03', pay3: 9000000, bonus: 3000000, leavePay: 0 }, ['108,333원', '9,750,000원']],
    ['severance', { start: '2026-01-05', end: '2027-01-03', pay3: 7500000, bonus: 0, leavePay: 0 }, ['364일', '대상 아님']],
    ['severance', { start: '2026-01-05', end: '2027-01-04', pay3: 7500000, bonus: 0, leavePay: 0 }, ['365일', '81,522원', '2,445,652원']],
    ['unemployment-benefit', { year: '2026', age: 'under50', period: 'y3', pay: 3000000, hours: 8, end: '2026-12-31' }, ['97,826원', '58,696원', '66,048원', '11,888,640원']],
    ['unemployment-benefit', { year: '2026', age: 'under50', period: 'y3', pay: 3500000, hours: 8, end: '2026-12-31' }, ['114,130원', '68,100원', '180일', '12,258,000원']],
    ['unemployment-benefit', { year: '2026', age: 'over50', period: 'y10', pay: 4500000, hours: 8 }, ['68,100원', '18,387,000원']],
    ['unemployment-benefit', { year: '2026', age: 'under50', period: 'y1', pay: 1200000, hours: 4 }, ['33,024원', '4,953,600원']]
  ];
  const W = { size: 'over5', overtime: 0, night: 0, holiday: 0, holidayOver: 0 };
  cases.push(
    ['overtime-pay', { ...W, wage: 12000, overtime: 10 }, ['180,000원', '60,000원']],
    ['overtime-pay', { ...W, size: 'under5', wage: 12000, overtime: 10 }, ['120,000원']],
    ['overtime-pay', { ...W, wage: 10700, night: 16 }, ['85,600원']],
    ['overtime-pay', { ...W, wage: 12000, holiday: 8, holidayOver: 2 }, ['192,000원']],
    ['overtime-pay', { ...W, wage: 12000, overtime: 2, night: 2 }, ['48,000원']],
    ['annual-leave', { start: '2026-03-02', ref: '2026-12-24' }, ['9일']],
    ['annual-leave', { start: '2025-03-03', ref: '2026-12-24' }, ['15일', '26일']],
    ['annual-leave', { start: '2023-03-02', ref: '2026-12-24' }, ['16일', '57일']],
    ['annual-leave', { start: '2005-03-02', ref: '2026-12-24' }, ['25일', '426일']],
    ['leave-pay', { wage: 14354, hours: 8, days: 7 }, ['114,832원', '803,824원']],
    ['leave-pay', { wage: 14354, hours: 8, days: 2.5 }, ['287,080원']],
    ['leave-pay', { wage: 10700, hours: 4, days: 5 }, ['42,800원', '214,000원']],
    ['dismissal-pay', { wage: 10700, hours: 8, noticed: 0 }, ['85,600원', '2,568,000원']],
    ['dismissal-pay', { wage: 10700, hours: 5, noticed: 0 }, ['53,500원', '1,605,000원']],
    ['dismissal-pay', { wage: 10700, hours: 8, noticed: 20 }, ['2,568,000원']],
    ['dismissal-pay', { wage: 10700, hours: 8, noticed: 30 }, ['대상 아님']],
    ['freelance-tax', { mode: 'fromGross', amount: 500000 }, ['15,000원', '1,500원', '483,500원']],
    ['freelance-tax', { mode: 'fromGross', amount: 1234567 }, ['37,030원', '3,700원', '1,193,837원']],
    ['freelance-tax', { mode: 'fromNet', amount: 870300 }, ['900,000원', '27,000원', '2,700원']],
    ['parental-leave-pay', { wage: 3000000, months: 12, type: 'normal' }, ['2,500,000원', '1,925,000원', '23,100,000원']],
    ['parental-leave-pay', { wage: 2000000, months: 12, type: 'normal' }, ['1,800,000원', '21,600,000원']],
    ['parental-leave-pay', { wage: 5000000, months: 6, type: 'normal' }, ['2,250,000원', '13,500,000원']],
    ['parental-leave-pay', { wage: 5000000, months: 6, type: 'both' }, ['3,333,333원', '20,000,000원']],
    ['maternity-leave-pay', { year: '2026', wage: 3000000, kind: 'single', size: 'sme' }, ['8,200,000원', '6,600,000원', '1,600,000원']],
    ['maternity-leave-pay', { year: '2026', wage: 3000000, kind: 'single', size: 'large' }, ['2,200,000원', '6,000,000원']],
    ['maternity-leave-pay', { year: '2026', wage: 2000000, kind: 'single', size: 'sme' }, ['6,000,000원']],
    ['maternity-leave-pay', { year: '2026', wage: 3000000, kind: 'multi', size: 'sme' }, ['10,800,000원', '8,800,000원', '2,000,000원']]
  );
  const PC = { year: '2027', type: 'hourly', size: '5plus', ot: 0, night: 0, holiday: 0 };
  const QA = { year: '2026', start: '2024-01-02', end: '2026-12-31', pay: 3000000, leave: 5, noticed: 0, age: 'under50' };
  const BA = { year: '2026', kind: 'single', size: 'sme', type: 'normal' };
  const SV = { year: '2027', nontax: 200000, family: 1, kids: 0 };
  cases.push(
    ['pay-check', { ...PC, wage: 10700, hours: 20, received: 930000 }, ['1,123,500원', '193,500원', '2,322,000원', '193,619원']],
    ['pay-check', { ...PC, wage: 11000, hours: 15, received: 720000 }, ['869,000원', '149,000원']],
    ['pay-check', { ...PC, wage: 12000, hours: 40, ot: 20, received: 2508000 }, ['2,868,000원', '360,000원']],
    ['pay-check', { ...PC, type: 'monthly', monthly: 2200000, hours: 40, received: 2200000 }, ['2,236,300원', '174원', '거의 없음']],
    ['quit-all', { ...QA, reason: 'forced' }, ['9,378,511원', '11,888,640원', '21,267,151원', '8,804,348원', '574,163원']],
    ['quit-all', { ...QA, reason: 'self' }, ['9,378,511원']],
    ['quit-all', { ...QA, reason: 'fired' }, ['12,823,487원', '24,712,127원']],
    ['quit-all', { ...QA, start: '2026-04-01', leave: 3, reason: 'fired' }, ['3,789,474원', '7,925,760원', '11,715,234원']],
    ['baby-all', { ...BA, wage: 3000000, months: 12 }, ['8,200,000원', '23,100,000원', '31,300,000원', '70%']],
    ['baby-all', { ...BA, wage: 3000000, months: 0 }, ['91%']],
    ['baby-all', { ...BA, wage: 2000000, months: 12 }, ['6,000,000원', '21,600,000원', '27,600,000원', '92%']],
    ['salary-2027', { basis: 'monthly', nontax: 200000, family: 1, kids: 0, amount: 2500000, raise: 0 }, ['2,244,440원', '2,238,060원', '6,380원', '76,560원']],
    ['salary-2027', { basis: 'monthly', nontax: 200000, family: 1, kids: 0, amount: 3000000, raise: 0 }, ['2,665,440원', '2,657,670원', '7,770원', '93,240원', '133,000원', '140,000원', '13,220원', '13,990원']],
    ['salary-2027', { basis: 'monthly', nontax: 200000, family: 1, kids: 0, amount: 5000000, raise: 0 }, ['4,195,410원', '4,182,100원', '13,310원', '159,720원']],
    ['salary-2027', { basis: 'monthly', nontax: 200000, family: 1, kids: 0, amount: 3000000, raise: 3 }, ['2,730,200원', '64,760원', '777,120원']],
    ['salary-reverse', { ...SV, target: 2500000 }, ['2,803,900원', '33,646,800원', '36,450,700원']],
    ['salary-reverse', { ...SV, target: 3000000 }, ['3,424,800원', '41,097,600원', '44,522,400원']],
    ['salary-reverse', { ...SV, target: 3000000, family: 3, kids: 1 }, ['3,329,300원', '39,951,600원', '43,280,900원']],
    ['salary-reverse', { ...SV, target: 4000000 }, ['4,750,100원', '57,001,200원', '61,751,300원']],
    ['salary-reverse', { ...SV, target: 5000000 }, ['6,129,200원', '73,550,400원', '79,679,600원']],
    ['salary-compare', { ...SV, a: 30000000, b: 33000000 }, ['250,000원', '216,040원', '86%']],
    ['salary-compare', { ...SV, a: 40000000, b: 44000000 }, ['333,333원', '258,553원', '78%', '3,102,640원']],
    ['salary-compare', { ...SV, a: 80000000, b: 88000000 }, ['666,667원', '462,507원', '69%', '5,550,080원']]
  );
  // 차이가 연장수당과 비슷하면 주휴수당이 아니라 연장수당 누락으로 안내
  assert.ok(CALC['pay-check']({ ...PC, wage: 12000, hours: 40, ot: 20, received: 2508000 }).note.includes('연장·야간·휴일수당과 비슷'));
  // 월급이 최저임금보다 조금 낮으면 '거의 없음'이어도 미달을 알림
  assert.ok(CALC['pay-check']({ ...PC, type: 'monthly', monthly: 2200000, hours: 40, received: 2200000 }).note.includes('최저임금보다 174원 낮습니다'));
  const SI = { nontax: 200000, size: 'u150', accident: 0 };
  cases.push(
    ['social-insurance', { ...SI, year: '2026', monthly: 3000000 }, ['272,080원', '279,080원', '551,160원', '133,000원', '13,220원']],
    ['social-insurance', { ...SI, year: '2027', monthly: 3000000 }, ['279,850원', '286,850원', '566,700원', '140,000원', '13,990원']],
    ['social-insurance', { ...SI, year: '2027', monthly: 8000000 }, ['719,080원', '738,580원', '1,457,660원', '329,500원']],
    ['social-insurance', { ...SI, year: '2027', monthly: 2236300, nontax: 0 }, ['223,480원', '229,070원', '452,550원']]
  );
  for (const [slug, v, nums] of cases) {
    const out = textOf(CALC[slug](v)), article = calculators.find((c) => c.slug === slug).article;
    for (const x of nums) {
      assert.ok(out.includes(x), `${slug} 계산 결과에 ${x} 없음: ${out}`);
      assert.ok(article.includes(x), `${slug} 설명 글에 ${x} 없음`);
    }
  }
});
