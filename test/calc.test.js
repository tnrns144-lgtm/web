const test = require('node:test');
const assert = require('node:assert');
const { CALC, simpleTax, netPay, RATES } = require('../src/assets/calc.js');

const n = (s) => Number(String(s).replace(/[^\d.-]/g, ''));

test('간이세액: 월 400만 원·1인 = 195,960원 (간이세액표 값)', () => {
  assert.strictEqual(simpleTax(4000000, 1, 0, RATES[2026]), 195960);
});
test('간이세액: 저소득 구간은 0원, 가족이 많을수록 줄어듦', () => {
  assert.strictEqual(simpleTax(1000000, 1, 0, RATES[2026]), 0);
  assert.ok(simpleTax(5000000, 4, 0, RATES[2026]) < simpleTax(5000000, 1, 0, RATES[2026]));
  assert.ok(simpleTax(12000000, 1, 0, RATES[2026]) > simpleTax(10000000, 1, 0, RATES[2026]));
});
test('실수령액: 4대보험 요율', () => {
  const p = netPay({ year: 2026, monthly: 3000000, nontax: 0, family: 1, kids: 0 });
  assert.strictEqual(p.pension, 142500);
  assert.strictEqual(p.health, 107850);
  assert.strictEqual(p.care, 14170);
  assert.strictEqual(p.emp, 27000);
  assert.strictEqual(netPay({ year: 2027, monthly: 3000000, family: 1 }).pension, 150000);
  // 연금 상한
  assert.strictEqual(netPay({ year: 2026, monthly: 10000000, family: 1 }).pension, 313020);
});
test('퇴직금: 3년 근무, 3개월 900만 원', () => {
  const r = CALC.severance({ start: '2023-01-01', end: '2025-12-31', pay3: 9000000 });
  // 1096일, 3개월 92일 → 9,000,000/92*30*1096/365
  assert.strictEqual(n(r.head.value), Math.round(9000000 / 92 * 30 * 1096 / 365));
  assert.match(CALC.severance({ start: '2025-06-01', end: '2025-12-31', pay3: 9000000 }).head.value, /대상 아님/);
});
test('주휴수당', () => {
  assert.strictEqual(n(CALC['weekly-holiday-pay']({ year: 2026, wage: 10320, hours: 20 }).head.value), 41280);
  assert.strictEqual(n(CALC['weekly-holiday-pay']({ year: 2026, wage: 10320, hours: 40 }).head.value), 82560);
  assert.strictEqual(n(CALC['weekly-holiday-pay']({ year: 2026, wage: 10320, hours: 14 }).head.value), 0);
});
test('시급 → 월급 209시간', () => {
  assert.strictEqual(n(CALC['hourly-wage']({ year: 2026, mode: 'toMonthly', amount: 10320, hours: 40, holiday: 'yes' }).head.value), 2156880);
  assert.strictEqual(n(CALC['hourly-wage']({ year: 2027, mode: 'toHourly', amount: 2236300, hours: 40, holiday: 'yes' }).head.value), 10700);
});
test('실업급여 상·하한', () => {
  const r = CALC['unemployment-benefit']({ year: 2026, age: 'under50', period: 'y3', pay: 3000000, hours: 8 });
  assert.strictEqual(n(r.head.value), 66048 * 180); // 60% = 59,178 → 하한
  const hi = CALC['unemployment-benefit']({ year: 2026, age: 'over50', period: 'y10', pay: 6000000, hours: 8 });
  assert.strictEqual(n(hi.head.value), 68100 * 270);
  const y27 = CALC['unemployment-benefit']({ year: 2027, age: 'under50', period: 'y0', pay: 6000000, hours: 8 });
  assert.strictEqual(n(y27.head.value), 68480 * 120);
});
test('연차', () => {
  assert.strictEqual(CALC['annual-leave']({ start: '2026-01-01', ref: '2026-06-15' }).head.value, '5일');
  assert.strictEqual(CALC['annual-leave']({ start: '2024-01-01', ref: '2026-06-15' }).head.value, '15일');
  assert.strictEqual(CALC['annual-leave']({ start: '2023-01-01', ref: '2026-06-15' }).head.value, '16일');
  assert.strictEqual(CALC['annual-leave']({ start: '1990-01-01', ref: '2026-06-15' }).head.value, '25일');
});
test('대출', () => {
  const eq = CALC.loan({ principal: 100000000, rate: 4.5, term: 10, termUnit: 'year', method: 'equal' });
  assert.strictEqual(n(eq.head.value), 1036384);
  assert.strictEqual(eq.table.body.length, 120);
  assert.strictEqual(eq.table.body[119][4], '0');
  const pr = CALC.loan({ principal: 100000000, rate: 4.5, term: 10, termUnit: 'year', method: 'principal' });
  assert.strictEqual(n(pr.rows.find((x) => x.l === '총 이자').v), 22687500);
  const bu = CALC.loan({ principal: 100000000, rate: 4.5, term: 10, termUnit: 'year', method: 'bullet' });
  assert.strictEqual(n(bu.rows.find((x) => x.l === '총 이자').v), 45000000);
  assert.strictEqual(n(CALC.loan({ principal: 1200000, rate: 0, term: 12, termUnit: 'month', method: 'equal' }).head.value), 100000);
});
test('예적금', () => {
  const s = CALC.savings({ type: 'saving', amount: 500000, months: 12, rate: 3.5, compound: 'simple', tax: 'normal' });
  assert.strictEqual(n(s.rows[1].v), 113750);
  assert.strictEqual(n(s.head.value), 6000000 + 113750 - 17510);
  const d = CALC.savings({ type: 'deposit', amount: 10000000, months: 12, rate: 3, compound: 'simple', tax: 'free' });
  assert.strictEqual(n(d.head.value), 10300000);
});
test('부가세', () => {
  assert.strictEqual(n(CALC.vat({ mode: 'fromSupply', amount: 1000000 }).head.value), 1100000);
  assert.strictEqual(n(CALC.vat({ mode: 'fromTotal', amount: 1100000 }).head.value), 100000);
});
test('중개수수료', () => {
  const f = (o) => n(CALC['brokerage-fee'](Object.assign({ property: 'house' }, o)).head.value);
  assert.strictEqual(f({ deal: 'sale', price: 500000000 }), 2000000);
  assert.strictEqual(f({ deal: 'sale', price: 190000000 }), 800000); // 한도
  assert.strictEqual(f({ deal: 'sale', price: 1000000000 }), 5000000);
  assert.strictEqual(f({ deal: 'jeonse', price: 300000000 }), 900000);
  assert.strictEqual(f({ deal: 'monthly', price: 10000000, monthly: 500000 }), 240000); // 6천만 × 0.4%
  assert.strictEqual(f({ deal: 'monthly', price: 5000000, monthly: 300000 }), 130000); // 5백+30×70=2,600만 × 0.5%
});
test('전월세 전환', () => {
  assert.strictEqual(n(CALC['rent-conversion']({ mode: 'toMonthly', jeonse: 300000000, deposit: 100000000, rate: 4.5 }).head.value), 750000);
  assert.strictEqual(n(CALC['rent-conversion']({ mode: 'toJeonse', deposit: 100000000, rent: 750000, rate: 4.5 }).head.value), 300000000);
});
test('평수·퍼센트·할인·더치페이', () => {
  assert.strictEqual(CALC.pyeong({ mode: 'toPyeong', area: 84 }).head.value, '25.41평');
  assert.strictEqual(CALC.percent({ mode: 'of', a: '50000', b: '15' }).head.value, '7,500');
  assert.strictEqual(CALC.percent({ mode: 'change', a: '200', b: '250' }).head.value, '+25%');
  assert.strictEqual(n(CALC.discount({ price: 89000, rate: 30, extra: 0 }).head.value), 62300);
  assert.strictEqual(n(CALC.discount({ price: 100000, rate: 30, extra: 10 }).head.value), 63000);
  const d = CALC['dutch-pay']({ total: 137500, people: 4, unit: '100' });
  assert.strictEqual(n(d.head.value), 34300);
  assert.strictEqual(n(d.rows[4].v), 300);
});
test('만 나이·디데이', () => {
  assert.strictEqual(CALC.age({ birth: '1990-05-15', ref: '2026-05-14' }).head.value, '만 35세');
  assert.strictEqual(CALC.age({ birth: '1990-05-15', ref: '2026-05-15' }).head.value, '만 36세');
  assert.match(CALC.age({ birth: '1990-05-15', ref: '2026-05-15' }).rows[3].v, /말띠/);
  const d = CALC['d-day']({ start: '2026-01-01', end: '2026-04-11', add: '100' });
  assert.strictEqual(d.head.value, 'D-100');
  assert.match(d.rows.find((x) => /\+100일/.test(x.l)).v, /2026\.04\.11/);
  assert.match(d.rows.find((x) => /100일째/.test(x.l)).v, /2026\.04\.10/);
  // 2026-01-01(목) ~ 01-08(목): 사이 평일 = 2,5,6,7,8 → 5일
  assert.strictEqual(CALC['d-day']({ start: '2026-01-01', end: '2026-01-08', add: '' }).rows[4].v, '5일');
  assert.strictEqual(CALC['d-day']({ start: '2026-01-08', end: '2026-01-01', add: '' }).head.value, 'D+7');
});
test('BMI·기초대사량·글자수', () => {
  const b = CALC.bmi({ height: 170, weight: 65 });
  assert.strictEqual(b.head.value, '22.5');
  assert.strictEqual(b.rows[0].v, '정상');
  assert.strictEqual(CALC.bmr({ sex: 'male', age: 30, height: 170, weight: 65, activity: '1.2' }).rows[0].v, '1,568kcal');
  const c = CALC['character-count']({ text: '안녕 하세요\nab' });
  assert.strictEqual(c.head.value, '9자');
  assert.strictEqual(c.rows[0].v, '7자');
  assert.strictEqual(c.rows[3].v, '14byte');
  assert.strictEqual(c.rows[4].v, '19byte');
});
test('연장·야간·휴일수당', () => {
  const r = CALC['overtime-pay']({ size: 'over5', wage: 10000, overtime: 10, night: 4, holiday: 8, holidayOver: 2 });
  assert.strictEqual(n(r.head.value), 150000 + 20000 + 120000 + 40000);
  assert.strictEqual(n(CALC['overtime-pay']({ size: 'under5', wage: 10000, overtime: 10, night: 4, holiday: 0, holidayOver: 0 }).head.value), 100000);
});
test('해고예고수당·연차수당', () => {
  assert.strictEqual(n(CALC['dismissal-pay']({ wage: 10320, hours: 8, noticed: 0 }).head.value), 2476800);
  assert.strictEqual(n(CALC['dismissal-pay']({ wage: 10320, hours: 8, noticed: 20 }).head.value), 2476800);
  assert.match(CALC['dismissal-pay']({ wage: 10320, hours: 8, noticed: 30 }).head.value, /대상 아님/);
  assert.strictEqual(n(CALC['leave-pay']({ wage: 11962, hours: 8, days: 5 }).head.value), 478480);
});
test('3.3% 세금', () => {
  assert.strictEqual(n(CALC['freelance-tax']({ mode: 'fromGross', amount: 1000000 }).head.value), 967000);
  assert.strictEqual(n(CALC['freelance-tax']({ mode: 'fromNet', amount: 967000 }).head.value), 1000000);
  assert.strictEqual(n(CALC['freelance-tax']({ mode: 'fromGross', amount: 123450 }).head.value), 123450 - 3700 - 370);
});

test('연봉 역산: 구한 급여의 실수령액이 목표 이상이고 100원 낮추면 목표 미만', () => {
  const o = { target: 3000000, nontax: 200000, family: 1, kids: 0, year: 2027 };
  const r = CALC['salary-reverse'](o);
  const monthly = n(r.rows[1].v);
  assert.ok(netPay({ ...o, monthly }).net >= 3000000);
  assert.ok(netPay({ ...o, monthly: monthly - 20000 }).net < 3000000);
  assert.strictEqual(n(r.head.value), monthly * 12);
});
test('연봉 비교: 차이는 두 실수령액의 차', () => {
  const o = { nontax: 200000, family: 1, kids: 0, year: 2027 };
  const r = CALC['salary-compare']({ ...o, a: 40000000, b: 46000000 });
  const a = netPay({ ...o, monthly: 40000000 / 12 }).net, b = netPay({ ...o, monthly: 46000000 / 12 }).net;
  assert.strictEqual(n(r.head.value), Math.round(b - a));
  assert.match(CALC['salary-compare']({ ...o, a: 46000000, b: 40000000 }).head.value, /^-/);
});
test('육아휴직 급여: 일반 12개월, 6+6, 하한', () => {
  // 통상임금 300만: 250×3 + 200×3 + 160×6 = 2,310만
  assert.strictEqual(n(CALC['parental-leave-pay']({ wage: 3000000, months: 12, type: 'normal' }).head.value), 23100000);
  // 6+6, 통상임금 500만: 250+250+300+350+400+450 = 2,000만
  assert.strictEqual(n(CALC['parental-leave-pay']({ wage: 5000000, months: 6, type: 'both' }).head.value), 20000000);
  // 한부모 첫 3개월 상한 300만
  assert.strictEqual(n(CALC['parental-leave-pay']({ wage: 5000000, months: 3, type: 'single' }).head.value), 9000000);
  // 하한 70만, 7개월 차부터 80%
  assert.strictEqual(n(CALC['parental-leave-pay']({ wage: 500000, months: 1, type: 'normal' }).head.value), 700000);
  assert.strictEqual(n(CALC['parental-leave-pay']({ wage: 1500000, months: 7, type: 'normal' }).head.value), 1500000 * 6 + 1200000);
  assert.ok(CALC['parental-leave-pay']({ wage: 3000000, months: 19, type: 'normal' }).error);
});
test('출산전후휴가 급여: 90일, 기업 규모별 부담 주체', () => {
  const sme = CALC['maternity-leave-pay']({ wage: 3000000, kind: 'single', size: 'sme', year: 2026 });
  assert.strictEqual(n(sme.head.value), 8200000); // 60일 600만 + 30일 220만
  assert.strictEqual(n(sme.rows[4].v), 6600000); // 고용보험 90일분
  assert.strictEqual(n(sme.rows[5].v), 1600000); // 회사 차액
  const large = CALC['maternity-leave-pay']({ wage: 3000000, kind: 'single', size: 'large', year: 2026 });
  assert.strictEqual(n(large.head.value), 8200000);
  assert.strictEqual(n(large.rows[5].v), 6000000);
  // 다태아 120일(유급 75일), 통상임금이 상한보다 낮으면 전액
  assert.strictEqual(n(CALC['maternity-leave-pay']({ wage: 2100000, kind: 'multi', size: 'sme', year: 2026 }).head.value), 8400000);
});

test('내 급여 점검', () => {
  const f = CALC['pay-check'];
  // 시급 10,320 × 주 20시간, 주휴 빠짐 → 차이가 주휴수당
  const a = f({ year: 2026, type: 'hourly', wage: 10320, hours: 20, size: '5plus', received: Math.round(10320 * 20 * 365 / 7 / 12) });
  assert.strictEqual(n(a.head.value), 10320 * 105 - Math.round(10320 * 20 * 365 / 7 / 12)); // 월 105시간 기준
  assert.strictEqual(n(f({ year: 2027, type: 'hourly', wage: 10700, hours: 40, size: '5plus' }).head.value), 2236300);
  assert.ok(a.note.includes('주휴수당'));
  // 월급제 최저임금 정확히 → 차이 없음
  const b = f({ year: 2027, type: 'monthly', monthly: 2236300, hours: 40, size: '5plus', received: 2236300 });
  assert.strictEqual(b.head.value, '거의 없음');
  // 최저임금 미달
  const c = f({ year: 2027, type: 'hourly', wage: 9000, hours: 40, size: '5plus', received: 1881000 });
  assert.strictEqual(c.table.body[0][1], '미달');
  assert.ok(n(c.head.value) > 300000);
  // 5인 미만: 연장 1배, 야간 가산 없음
  const d5 = f({ year: 2027, type: 'hourly', wage: 10700, hours: 40, size: '5plus', ot: 10, night: 10 });
  const d4 = f({ year: 2027, type: 'hourly', wage: 10700, hours: 40, size: 'under5', ot: 10, night: 10 });
  assert.strictEqual(n(d5.head.value) - n(d4.head.value), 10700 * 10);
  assert.ok(f({ type: 'hourly', wage: 0, hours: 20 }).empty);
});

test('퇴사 정산 한 번에', () => {
  const f = CALC['quit-all'];
  const base = { year: 2026, start: '2023-01-01', end: '2025-12-31', pay: 3000000, leave: 5, age: 'under50' };
  const sev = n(CALC['severance']({ start: base.start, end: base.end, pay3: 9000000 }).head.value);
  const leave = 3000000 / 209 * 8 * 5;
  const self = f({ ...base, reason: 'self' });
  assert.ok(Math.abs(n(self.head.value) - (sev + leave)) < 5);
  const forced = f({ ...base, reason: 'forced' });
  const ub = n(CALC['unemployment-benefit']({ year: 2026, age: 'under50', period: 'y3', pay: 3000000, hours: 8 }).head.value);
  assert.ok(Math.abs(n(forced.head.value) - (sev + leave + ub)) < 5);
  const fired = f({ ...base, reason: 'fired', noticed: 0 });
  assert.ok(Math.abs(n(fired.head.value) - n(forced.head.value) - 3000000 / 209 * 240) < 5);
  // 1년 미만: 퇴직금 없음
  assert.ok(f({ ...base, start: '2025-08-01', reason: 'self' }).rows[1].v.includes('대상 아님'));
});
test('출산·육아휴직 한 번에', () => {
  const f = CALC['baby-all'];
  const m = n(CALC['maternity-leave-pay']({ year: 2026, wage: 3000000, kind: 'single', size: 'sme' }).head.value);
  const p = n(CALC['parental-leave-pay']({ wage: 3000000, months: 12, type: 'normal' }).head.value);
  const r = f({ year: 2026, wage: 3000000, kind: 'single', size: 'sme', months: 12, type: 'normal' });
  assert.strictEqual(n(r.head.value), m + p);
  assert.strictEqual(r.table.body.length, 13);
  assert.strictEqual(n(f({ year: 2026, wage: 3000000, kind: 'single', size: 'sme', months: 0 }).head.value), m);
});

// 소득세법 시행령 별표 2 (2026. 2. 27. 개정) 근로소득 간이세액표에서 그대로 옮긴 값
test('간이세액표 원문 값과 일치 (월급여·가족 수별 표본)', () => {
  const official = [ // [월급여, 가족 수, 세액]
    [1000000, 1, 0], [2000000, 1, 19520], [2000000, 2, 14750], [2500000, 1, 35600], [2500000, 3, 16530],
    [3000000, 1, 74350], [3000000, 2, 56850], [3000000, 4, 26690], [4000000, 1, 195960], [4000000, 3, 109590],
    [5820000, 1, 450470], [5840000, 1, 470380], [5840000, 3, 372100], [9980000, 1, 1503990], [9980000, 11, 958650],
    [10000000, 1, 1507400], [10000000, 4, 1170840]
  ];
  for (const [m, f, t] of official) assert.strictEqual(simpleTax(m, f, 0, RATES[2026]), t, `월 ${m} 가족 ${f}`);
  // 같은 구간 안에서는 같은 세액, 10,000천원 초과는 표의 산식
  assert.strictEqual(simpleTax(3019999, 1, 0, RATES[2026]), 74350);
  assert.strictEqual(simpleTax(12000000, 1, 0, RATES[2026]), Math.floor((1507400 + 2000000 * 0.98 * 0.35 + 25000) / 10) * 10);
  // 8~20세 자녀 공제
  assert.strictEqual(simpleTax(4000000, 3, 1, RATES[2026]), 109590 - 20830);
  assert.strictEqual(simpleTax(4000000, 4, 2, RATES[2026]), 91670 - 45830);
});

test('2027년 예상 실수령액: 연도별 계산과 같고, 인상률을 반영한다', () => {
  const o = { basis: 'monthly', amount: 3000000, raise: 0, nontax: 200000, family: 1, kids: 0 };
  const n = (s) => Number(String(s).replace(/[^0-9-]/g, ''));
  const a = netPay({ year: 2026, monthly: 3000000, nontax: 200000, family: 1, kids: 0 });
  const b = netPay({ year: 2027, monthly: 3000000, nontax: 200000, family: 1, kids: 0 });
  const r = CALC['salary-2027'](o);
  assert.strictEqual(n(r.head.value), b.net);
  assert.strictEqual(n(r.rows[0].v), a.net);
  assert.ok(b.net < a.net);
  const up = CALC['salary-2027']({ ...o, raise: 5 });
  assert.strictEqual(n(up.head.value), netPay({ year: 2027, monthly: 3150000, nontax: 200000, family: 1, kids: 0 }).net);
  assert.strictEqual(n(CALC['salary-2027']({ ...o, basis: 'annual', amount: 36000000 }).head.value), b.net);
  assert.ok(CALC['salary-2027']({ ...o, raise: 999 }).error);
  assert.ok(CALC['salary-2027']({ ...o, amount: 0 }).empty);
});

test('퇴직금: 고용노동부 퇴직금 계산기 계산 예제와 일치', () => {
  // 입사 2014.10.2., 퇴직일 2017.9.16.(마지막 근무 9.15.), 3개월 임금 708만, 연간 상여금 400만, 연차수당 30만
  const r = CALC['severance']({ start: '2014-10-02', end: '2017-09-15', pay3: 7080000, bonus: 4000000, leavePay: 300000 });
  const row = (l) => r.rows.find((x) => x.l === l).v;
  assert.ok(row('재직일수').startsWith('1,080일'));
  assert.strictEqual(row('퇴직 전 3개월 일수'), '92일');
  assert.strictEqual(row('3개월 임금 총액'), '8,155,000원');
  assert.strictEqual(row('1일 평균임금'), '88,641원'); // 공식: 88,641원 31전
  // 퇴직일이 9.24.~12.23. 3개월이면 91일 (고용노동부 계산기 화면과 같음)
  const r2 = CALC['severance']({ start: '2025-12-24', end: '2026-12-23', pay3: 9000000 });
  assert.ok(r2.rows[0].v.startsWith('365일'));
  assert.strictEqual(r2.rows[1].v, '91일');
});

test('실업급여: 고용24 실업급여 모의계산 결과와 일치', () => {
  // 가입 2023.7.10.~2026.12.31., 하루 8시간, 최근 3개월 월 350만 원 → 1일 평균 114,130원, 구직급여 68,100원 × 180일 = 12,258,000원
  const r = CALC['unemployment-benefit']({ year: 2026, age: 'under50', period: 'y3', pay: 3500000, hours: 8, end: '2026-12-31' });
  assert.strictEqual(r.rows[0].l, '1일 평균임금 (3개월 92일)');
  assert.strictEqual(r.rows[0].v, '114,130원');
  assert.ok(r.rows[4].v.startsWith('68,100원'));
  assert.strictEqual(r.rows[5].v, '180일');
  assert.strictEqual(n(r.head.value), 12258000);
});

test('4대보험: 근로자 부담은 실수령액 계산과 같고, 사업주는 고용안정·산재를 더 낸다', () => {
  for (const year of [2026, 2027]) for (const monthly of [1500000, 3000000, 9000000]) {
    const p = netPay({ year, monthly, nontax: 200000, family: 1, kids: 0 });
    const r = CALC['social-insurance']({ year, monthly, nontax: 200000, size: 'u150', accident: 0 });
    assert.strictEqual(n(r.head.value), p.pension + p.health + p.care + p.emp, `${year} ${monthly}`);
    const base = monthly - 200000, boss = n(r.rows[5].v);
    assert.strictEqual(boss, p.pension + p.health + p.care + Math.floor((base * 0.009 + 1e-6) / 10) * 10 + Math.floor((base * 0.0025 + 1e-6) / 10) * 10);
  }
  const big = CALC['social-insurance']({ year: 2027, monthly: 3000000, nontax: 200000, size: 'big', accident: 1.47 });
  assert.strictEqual(n(big.rows[5].v), 140000 + 100660 + 13990 + 25200 + 23800 + 41160);
  const t = JSON.stringify(big.table);
  assert.ok(t.includes('"10% (반반)"') && t.includes('"7.19% (반반)"') && t.includes('사업주 1.75%'));
});

test('4대보험: 4대사회보험 정보연계센터 모의계산(2026년, 월급 350만 원)과 일치', () => {
  const run = (size) => CALC['social-insurance']({ year: 2026, monthly: 3500000, nontax: 0, size, accident: 0 });
  const a = run('u150'), b = run('prio');
  assert.deepStrictEqual(a.table.body.slice(0, 4).map((x) => [x[2], x[3]]), [['166,250원', '166,250원'], ['125,820원', '125,820원'], ['16,530원', '16,530원'], ['31,500원', '40,250원']]);
  assert.strictEqual(a.head.value, '340,100원');
  assert.strictEqual(a.rows[5].v, '348,850원');
  assert.strictEqual(b.table.body[3][3], '47,250원');
  assert.strictEqual(b.rows[5].v, '355,850원');
  const c = run('big');
  assert.strictEqual(c.table.body[3][3], '61,250원');
  assert.strictEqual(c.rows[5].v, '369,850원');
});
