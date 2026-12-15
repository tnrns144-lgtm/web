// 알바 달력 계산 로직 테스트 (화면과 같은 코드: src/assets/worklog-core.js)
const test = require('node:test');
const assert = require('node:assert');
const C = require('../src/assets/worklog-core.js');
const { RATES, netPay } = require('../src/assets/calc.js');
const demo = require('../src/assets/demo.js');

const W = 10320;
const st = (days, extra = {}) => Object.assign({ v: 1, wage: W, days, got: {}, hol: {}, night: {}, ot: {}, tax: 'none' }, extra);
const pay = (s, y, m) => C.pay(s, y, m, RATES, netPay);
const n = (s) => Number(String(s).replace(/[^\d.-]/g, ''));

test('주휴: 한 주 15시간 이상·결근 없으면 (시간÷40×8), 40시간 넘으면 8시간까지', () => {
  const wk = (hours) => C.weekInfo(st(hours), new Date(2026, 11, 6)).holidayHours; // 12/6(일)~12/12(토)
  assert.strictEqual(wk({ '2026-12-07': 7, '2026-12-08': 7.9 }), 0);            // 14.9시간
  assert.strictEqual(wk({ '2026-12-07': 7, '2026-12-08': 8 }), 3);              // 15시간
  assert.strictEqual(wk({ '2026-12-07': 4, '2026-12-08': 4, '2026-12-09': 4, '2026-12-10': 4, '2026-12-11': 4 }), 4);
  assert.strictEqual(wk({ '2026-12-07': 10, '2026-12-08': 10, '2026-12-09': 10, '2026-12-10': 10, '2026-12-11': 10 }), 8); // 50시간
  assert.strictEqual(wk({ '2026-12-07': 8, '2026-12-08': 8, '2026-12-09': 'x' }), 0); // 결근 있는 주
});

test('주휴는 그 주 토요일이 속한 달에 들어간다 (월·연도 경계)', () => {
  // 2026-12-27(일)~2027-01-02(토): 12월에 일했어도 주휴는 2027년 1월 몫
  const s = st({ '2026-12-28': 5, '2026-12-29': 5, '2026-12-30': 5, '2026-12-31': 5 });
  assert.strictEqual(C.monthInfo(s, 2026, 11).holidayHours, 0);
  assert.strictEqual(C.monthInfo(s, 2027, 0).holidayHours, 4);
  assert.strictEqual(C.monthInfo(s, 2026, 11).hours, 20);
  assert.strictEqual(C.monthInfo(s, 2027, 0).hours, 0);
  // 주가 걸친 두 달의 근무시간을 합쳐 15시간을 따진다
  const t = st({ '2026-11-30': 8, '2026-12-01': 8 });
  assert.strictEqual(C.monthInfo(t, 2026, 11).holidayHours, 3.2);
});

test('휴일·야간·연장 수당 (손으로 계산한 값)', () => {
  // 성탄절 10시간 휴일근로: 8시간×0.5 + 2시간×1.0 = 6시간분
  let p = pay(st({ '2026-12-25': 10 }, { hol: { '2026-12-25': 1 } }), 2026, 11);
  assert.strictEqual(p.hwPay, 61920);
  assert.strictEqual(p.base, 103200);
  // 야간 3시간: 3×0.5
  p = pay(st({ '2026-12-22': 8 }, { night: { '2026-12-22': 3 } }), 2026, 11);
  assert.strictEqual(p.ngPay, 15480);
  assert.strictEqual(p.total, 82560 + 15480);
  // 연장 2.5시간: 2.5×1.5, 주휴 판단 시간에는 넣지 않음
  p = pay(st({ '2026-12-22': 8 }, { ot: { '2026-12-22': 2.5 } }), 2026, 11);
  assert.strictEqual(p.otPay, 38700);
  assert.strictEqual(p.mi.hours, 8);
  const edge = st({ '2026-12-07': 7, '2026-12-08': 7 }, { ot: { '2026-12-07': 3 } }); // 소정 14시간 + 연장 3시간
  assert.strictEqual(C.monthInfo(edge, 2026, 11).holidayHours, 0);
});

test('세금 방식 4가지: 주 20시간 한 달 (88시간)', () => {
  const days = {};
  for (let d = 1; d <= 31; d++) { const dow = new Date(2026, 11, d).getDay(); if (dow >= 1 && dow <= 5 && d <= 30) days[`2026-12-${String(d).padStart(2, '0')}`] = 4; }
  assert.strictEqual(Object.keys(days).length, 22);
  const of = (tax) => pay(st(days, { tax }), 2026, 11);
  // 주휴: 12/1~4 주 3.2시간 + 4시간×3주 = 15.2시간 (마지막 주 토요일은 1월)
  const total = (88 + 15.2) * W;
  assert.strictEqual(Math.round(of('none').total), Math.round(total));
  assert.strictEqual(of('none').net, of('none').total);
  assert.strictEqual(of('ins').net, netPay({ year: 2026, monthly: of('ins').total, nontax: 0, family: 1, kids: 0 }).net);
  assert.strictEqual(of('f33').net, of('f33').total - Math.floor(of('f33').total * 0.03 / 10) * 10 - Math.floor(Math.floor(of('f33').total * 0.03 / 10) * 10 * 0.1 / 10) * 10);
  assert.ok(of('ins').net < of('f33').net && of('f33').net < of('emp').net && of('emp').net < of('none').net);
  const emp = of('emp');
  assert.strictEqual(emp.pension + emp.health + emp.care, 0);
  assert.strictEqual(emp.net, emp.total - emp.emp - emp.tax);
  assert.strictEqual(emp.emp, Math.floor(emp.total * 0.009 / 10) * 10);
});

test('며칠만 기록한 달: 국민연금은 하한이 아니라 급여에 비례', () => {
  const p = pay(st({ '2026-12-22': 8 }, { night: { '2026-12-22': 3 }, tax: 'ins' }), 2026, 11);
  assert.strictEqual(p.total, 98040);
  assert.strictEqual(p.pension, 4650);
  assert.ok(p.net > p.total * 0.88);
});

test('알바 달력 4대보험 금액은 실수령액 계산기와 같다 (하한 위 구간)', () => {
  const days = {};
  for (let d = 1; d <= 31; d++) { const dow = new Date(2026, 11, d).getDay(); if (dow >= 1 && dow <= 5) days[`2026-12-${String(d).padStart(2, '0')}`] = 8; }
  const p = pay(st(days, { tax: 'ins' }), 2026, 11), q = netPay({ year: 2026, monthly: p.total, nontax: 0, family: 1, kids: 0 });
  assert.strictEqual(p.net, q.net);
  assert.strictEqual(p.pension, q.pension);
});

test('홈 예시 달력과 알바 달력의 금액이 같다 (12개월)', () => {
  for (const [y, m] of [[2026, 11], [2027, 0], [2027, 1], [2027, 2], [2027, 4], [2027, 6], [2027, 7], [2027, 9], [2027, 11]]) {
    const days = {}, last = new Date(y, m + 1, 0).getDate();
    for (let d = 1; d <= last; d++) { const dow = new Date(y, m, d).getDay(); if (dow >= 1 && dow <= 5) days[C.iso(new Date(y, m, d))] = 4; }
    const wage = RATES[y].minWage, p = pay(st(days, { wage }), y, m);
    const dm = demo(y, m, { 2026: RATES[2026].minWage, 2027: RATES[2027].minWage });
    assert.strictEqual(n(dm.total), Math.round(p.total), `${y}-${m + 1}`);
  }
});

test('백업 묶기·풀기: 소수점·결근·휴일·야간·연장·받은 돈·세금 방식 보존', () => {
  const s = st({ '2026-12-07': 4, '2026-12-08': 7.5, '2026-12-09': 'x', '2026-12-25': 10 },
    { hol: { '2026-12-25': 1 }, night: { '2026-12-08': 2.5 }, ot: { '2026-12-25': 1.5 }, got: { '2026-12': 400000 }, tax: 'emp', wage: 12000 });
  const text = C.pack(s);
  assert.ok(!/[^0-9A-Za-z._-]/.test(text), '링크에 넣어도 안전한 글자만');
  assert.deepStrictEqual(C.unpack(text, W), s);
  // 세금 방식이 없던 옛 형식
  const old = C.unpack('1.10320.20261207-4_20261221-7p5.202612-400000', W);
  assert.strictEqual(old.tax, 'ins');
  assert.strictEqual(old.days['2026-12-21'], 7.5);
});

test('잘못된 백업·저장값은 거르거나 거절한다', () => {
  assert.strictEqual(C.unpack('hello', W), null);
  assert.strictEqual(C.unpack('', W), null);
  assert.strictEqual(C.unpack('2.10320.20261207-4', W), null);
  assert.strictEqual(C.clean(null, W), null);
  assert.strictEqual(C.clean('x', W), null);
  const s = C.unpack('1.10320.20269999-4_20261332-4_20260230-4_20261207-30_20261208-0_20261209-4', W);
  assert.deepStrictEqual(Object.keys(s.days), ['2026-12-09']);
  const c = C.clean({ wage: -5, days: { '2026-12-07': 4, '2026-12-08': 'abc', bad: 3 }, night: { '2026-12-07': 99 }, ot: { '2026-12-07': 30 }, hol: { '2026-12-08': 1 }, got: { '2026-12': -1, 'x': 5 }, tax: 'zzz' }, W);
  assert.strictEqual(c.wage, W);
  assert.deepStrictEqual(c.days, { '2026-12-07': 4 });
  assert.strictEqual(c.night['2026-12-07'], 4);
  assert.deepStrictEqual(c.ot, {});
  assert.deepStrictEqual(c.hol, {});
  assert.deepStrictEqual(c.got, {});
  assert.strictEqual(c.tax, 'ins');
});

test('무작위 기록 300개: 음수·NaN 없음, 세후 ≤ 세전, 주휴는 주당 8시간 이하', () => {
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = 0; i < 300; i++) {
    const y = rnd() < 0.5 ? 2026 : 2027, m = Math.floor(rnd() * 12), last = new Date(y, m + 1, 0).getDate();
    const s = st({}, { wage: 9000 + Math.floor(rnd() * 20000), tax: ['ins', 'emp', 'f33', 'none'][Math.floor(rnd() * 4)] });
    for (let d = 1; d <= last; d++) {
      const k = C.iso(new Date(y, m, d)), r = rnd();
      if (r < 0.1) s.days[k] = 'x'; else if (r < 0.7) { s.days[k] = Math.round(rnd() * 24 * 2) / 2 || 1; if (rnd() < 0.2) s.hol[k] = 1; if (rnd() < 0.2) s.ot[k] = Math.ceil(rnd() * 4); if (rnd() < 0.2) s.night[k] = Math.min(s.days[k], Math.ceil(rnd() * 8)); }
    }
    const p = pay(C.clean(s, W), y, m);
    for (const k of ['base', 'hol', 'hwPay', 'ngPay', 'otPay', 'total', 'net', 'pension', 'health', 'care', 'emp', 'tax', 't33']) assert.ok(Number.isFinite(p[k]) && p[k] >= 0, `${k}=${p[k]} (#${i})`);
    assert.ok(p.net <= p.total, `세후>세전 (#${i})`);
    assert.ok(Math.abs(p.total - (p.base + p.hol + p.hwPay + p.ngPay + p.otPay)) < 1e-6);
    for (const w of p.mi.weeks) assert.ok(w.info.holidayHours >= 0 && w.info.holidayHours <= 8);
  }
});
