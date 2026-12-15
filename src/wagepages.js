// 시급별 월급 · 월급별 실수령액 페이지 (계산기와 같은 로직으로 빌드 때 생성)
const SAL = require('./salarypages.js');
const W = 365 / 7 / 12, YEAR = 2027;
const w = (n) => Math.round(n).toLocaleString('ko-KR');
const fx = (n) => String(Math.round(n * 10) / 10);
const hh = (h) => (h >= 15 ? Math.min(h, 40) / 40 * 8 : 0);
const mhOf = (h) => Math.ceil((h + hh(h)) * W);
function pay(calc, wage, h) {
  const holiday = wage * hh(h), weekly = wage * h + holiday, monthly = wage * mhOf(h), insured = h * W >= 60;
  return { holiday, weekly, monthly, insured, net: insured ? calc.netPay({ year: YEAR, monthly, nontax: 0, family: 1, kids: 0 }).net : monthly };
}
const faqHtml = (faq) => `<h2>자주 묻는 질문</h2>\n${faq.map(([q, a]) => `<h3>${q}</h3>\n<p>${a}</p>`).join('\n')}`;

// ───────── 시급별 월급 ─────────
const WAGES = [10320, 10700, 11000, 11500, 12000, 12500, 13000, 14000, 15000, 16000, 17000, 18000, 20000, 25000, 30000];
const wageSlug = (x) => `wage-${x}`;
function wageFaq(x, calc) {
  const full = pay(calc, x, 40), half = pay(calc, x, 20), min = calc.RATES[YEAR].minWage;
  return [
    [`시급 ${w(x)}원이면 월급은 얼마인가요?`, `주 40시간(하루 8시간, 주 5일) 일하면 주휴수당을 포함해 세전 ${w(full.monthly)}원입니다. 월 유급시간 209시간에 시급을 곱한 금액이고, 4대보험과 세금을 떼면 약 ${w(full.net)}원입니다.`],
    [`시급 ${w(x)}원으로 주 20시간 일하면 얼마 받나요?`, `주휴수당 4시간분을 포함해 한 주에 ${w(half.weekly)}원, 한 달에 세전 ${w(half.monthly)}원입니다. 4대보험에 가입하면 실수령액은 약 ${w(half.net)}원입니다.`],
    [`시급 ${w(x)}원은 최저임금보다 높은가요?`, x >= min ? `${YEAR}년 최저시급 ${w(min)}원${x === min ? '과 같습니다' : `보다 ${w(x - min)}원 높습니다`}. 수습 3개월 감액(90%)은 1년 이상 계약한 경우에만 가능합니다.` : `${YEAR}년 최저시급은 ${w(min)}원이라 ${w(min - x)}원 모자랍니다. ${YEAR}년 1월 1일 이후 일한 시간에는 최저시급 이상을 받아야 합니다.`]
  ];
}
function wageDetail(x) {
  return ({ url, calc }) => {
    const min = calc.RATES[YEAR].minWage, min26 = calc.RATES[2026].minWage, full = pay(calc, x, 40);
    const i = WAGES.indexOf(x), near = [WAGES[i - 2], WAGES[i - 1], x, WAGES[i + 1], WAGES[i + 2]].filter(Boolean);
    const under = x < min;
    return `
<ul class="key">
<li>시급 ${w(x)}원으로 주 40시간 일하면 월급은 세전 <strong>${w(full.monthly)}원</strong>입니다.</li>
<li>4대보험과 세금을 떼면 실수령액은 약 ${w(full.net)}원, 연봉으로는 ${w(full.monthly * 12)}원입니다.</li>
<li>${under ? `${YEAR}년 최저시급 ${w(min)}원보다 낮아 ${YEAR}년에는 이 시급으로 일할 수 없습니다.` : x === min ? `${YEAR}년 최저시급과 같은 금액입니다.` : `${YEAR}년 최저시급 ${w(min)}원보다 ${w(x - min)}원(${((x / min - 1) * 100).toFixed(1)}%) 높습니다.`}</li>
</ul>
<p>주휴수당을 포함한 금액입니다. 내 근무시간으로 바로 계산하려면 <a href="${url('/hourly-wage/')}?mode=toMonthly&amp;amount=${x}&amp;hours=40">시급 계산기</a>를 이용하세요.</p>
${x === min26 ? `<p>시급 ${w(x)}원은 2026년 최저시급입니다. 2027년 1월 1일부터는 최저시급이 ${w(min)}원으로 올라, 같은 시간 일해도 주 40시간 기준 월 ${w((min - x) * 209)}원을 더 받아야 합니다.</p>` : ''}
<h2 id="table">시급 ${w(x)}원 근무시간별 월급</h2>
<p>금액 단위는 원이고, 주 15시간 이상이면 주휴수당이 포함됩니다.</p>
<table class="num-table fit"><thead><tr><th>1주 근로</th><th>월급(세전)</th><th>실수령액</th></tr></thead><tbody>
${[10, 15, 20, 25, 30, 35, 40].map((h) => { const p = pay(calc, x, h); return `<tr><th scope="row"><a href="${url('/pay-table-' + h + '/')}">${h}시간</a></th><td>${w(p.monthly)}</td><td><strong>${w(p.net)}</strong></td></tr>`; }).join('\n')}
</tbody></table>
<p>실수령액은 월 60시간 이상이면 4대보험과 소득세를 뺀 추정치(부양가족 1명), 미만이면 세전과 같게 표시했습니다.</p>
<h2>하루 일당과 주급</h2>
<table class="num-table fit"><thead><tr><th>하루 근무</th><th>일당</th><th>주급(주휴 포함)</th></tr></thead><tbody>
${[4, 5, 6, 8].map((d) => { const p = pay(calc, x, d * 5); return `<tr><th scope="row">${d}시간</th><td>${w(x * d)}</td><td><strong>${w(p.weekly)}</strong></td></tr>`; }).join('\n')}
</tbody></table>
<p>주휴수당은 한 주에 15시간 이상 일하고 그 주를 개근하면 하루치 임금을 더 받는 돈입니다. 표의 주급은 주 5일 일한 임금에 주휴수당을 더한 금액입니다.</p>
<h2>연장·야간·휴일에 일하면</h2>
<table class="num-table fit"><thead><tr><th>구분</th><th>가산</th><th>시간당 금액</th></tr></thead><tbody>
<tr><th scope="row">연장근로</th><td>1.5배</td><td><strong>${w(x * 1.5)}</strong></td></tr>
<tr><th scope="row">야간근로</th><td>0.5배 가산</td><td><strong>${w(x * 1.5)}</strong></td></tr>
<tr><th scope="row">휴일근로</th><td>1.5배</td><td><strong>${w(x * 1.5)}</strong></td></tr>
<tr><th scope="row">연장이면서 야간</th><td>2배</td><td><strong>${w(x * 2)}</strong></td></tr>
</tbody></table>
<p>야간은 밤 10시~오전 6시, 휴일근로는 8시간 이내 기준입니다. 가산수당은 상시 5인 이상 사업장에만 적용됩니다. 자세한 계산은 <a href="${url('/overtime-pay/')}?wage=${x}">연장·야간·휴일수당 계산기</a>에서 할 수 있습니다.</p>
<h2>비슷한 시급과 비교</h2>
<table class="num-table fit"><thead><tr><th>시급</th><th>주 20시간 월급</th><th>주 40시간 월급</th></tr></thead><tbody>
${near.map((m) => `<tr><th scope="row">${m === x ? w(m) : `<a href="${url('/' + wageSlug(m) + '/')}">${w(m)}</a>`}</th><td>${w(pay(calc, m, 20).monthly)}</td><td><strong>${w(pay(calc, m, 40).monthly)}</strong></td></tr>`).join('\n')}
</tbody></table>
<p>일한 날이 들쭉날쭉하다면 <a href="${url('/work-log/')}">알바 달력</a>에 근무시간을 기록해 두세요. 주휴수당과 이번 달 급여가 자동으로 계산됩니다.</p>
${faqHtml(wageFaq(x, calc))}
<ul class="hours-links">${WAGES.map((m) => m === x ? '' : `<li><a href="${url('/' + wageSlug(m) + '/')}">시급 ${w(m)}원</a></li>`).join('')}<li><a href="${url('/pay-table/')}">근무시간별 급여표</a></li></ul>
<p class="note">월급 = 월 유급시간 × 시급 (주 40시간이면 209시간). 달마다 날짜 수가 달라 실제 월급은 조금 다를 수 있습니다. 최저임금: 고용노동부 고시</p>`;
  };
}

// ───────── 월급별 실수령액 ─────────
const MONTHS = [200, 210, 220, 230, 240, 250, 260, 270, 280, 290, 300, 320, 350, 380, 400, 450, 500, 600, 700];
const monSlug = (m) => `monthly-${m}`;
const netM = (calc, year, man, o = {}) => calc.netPay({ year, monthly: man * 10000, nontax: o.nontax == null ? 200000 : o.nontax, family: o.family || 1, kids: 0 });
function monFaq(m, calc) {
  const p = netM(calc, YEAR, m);
  return [
    [`월급 ${m}만 원이면 실수령액은 얼마인가요?`, `${YEAR}년 기준 약 ${w(p.net)}원입니다. 4대보험 ${w(p.pension + p.health + p.care + p.emp)}원과 소득세·지방소득세 ${w(p.tax + p.local)}원을 뺀 금액이며, 부양가족 1명·비과세 식대 20만 원 기준입니다.`],
    [`월급 ${m}만 원은 연봉으로 얼마인가요?`, `12개월을 곱하면 ${w(m * 12)}만 원입니다. 퇴직금은 1년 이상 일하면 연봉과 별도로 약 한 달 치 월급이 쌓입니다.`],
    [`월급 ${m}만 원이면 세금은 몇 퍼센트 떼나요?`, `공제 합계는 ${w(p.deduct)}원으로 세전 월급의 약 ${(p.deduct / p.monthly * 100).toFixed(1)}%입니다. 급여가 오를수록 소득세율이 높아져 이 비율도 올라갑니다.`]
  ];
}
function monDetail(m) {
  return ({ url, calc }) => {
    const p = netM(calc, YEAR, m), q = netM(calc, 2026, m), noNon = netM(calc, YEAR, m, { nontax: 0 }), up = netM(calc, YEAR, m + 10);
    const i = MONTHS.indexOf(m), near = [MONTHS[i - 2], MONTHS[i - 1], m, MONTHS[i + 1], MONTHS[i + 2]].filter(Boolean);
    const min = calc.RATES[YEAR].minWage, hourly = m * 10000 / 209, ins = (x) => x.pension + x.health + x.care + x.emp;
    const row = (l, a, b) => `<tr><th scope="row">${l}</th><td>${a}</td><td>${b}</td></tr>`;
    return `
<ul class="key">
<li>월급 ${m}만 원의 ${YEAR}년 실수령액은 약 <strong>${w(p.net)}원</strong>입니다.</li>
<li>4대보험 ${w(ins(p))}원, 소득세·지방소득세 ${w(p.tax + p.local)}원으로 모두 ${w(p.deduct)}원이 빠집니다.</li>
<li>연봉으로는 ${w(m * 12)}만 원, 주 40시간 기준 시급으로는 약 ${w(hourly)}원입니다.</li>
</ul>
<p>부양가족 1명(본인), 비과세 식대 월 20만 원 기준입니다. 조건이 다르면 <a href="${url('/salary/')}?basis=monthly&amp;amount=${m * 10000}&amp;year=${YEAR}">실수령액 계산기</a>에서 바로 바꿔 볼 수 있습니다.</p>
<h2 id="table">월급 ${m}만 원 공제 내역</h2>
<table class="num-table fit"><thead><tr><th>항목</th><th>2026년</th><th>${YEAR}년</th></tr></thead><tbody>
${row('월 급여 (세전)', w(q.monthly), w(p.monthly))}
${row('국민연금', w(q.pension), w(p.pension))}
${row('건강보험', w(q.health), w(p.health))}
${row('장기요양보험', w(q.care), w(p.care))}
${row('고용보험', w(q.emp), w(p.emp))}
${row('소득세', w(q.tax), w(p.tax))}
${row('지방소득세', w(q.local), w(p.local))}
${row('공제 합계', w(q.deduct), w(p.deduct))}
${row('실수령액', w(q.net), `<strong>${w(p.net)}</strong>`)}
</tbody></table>
<p>${YEAR}년에는 국민연금 보험료율이 4.75%에서 5.0%로 오르고 장기요양보험료율도 건강보험료의 13.14%에서 13.90%로 올라, 같은 월급이라도 실수령액이 ${w(q.net - p.net)}원 줄어듭니다.</p>
<h2>부양가족 수와 비과세에 따른 차이</h2>
<table class="num-table fit"><thead><tr><th>조건</th><th>소득세·지방세</th><th>실수령액</th></tr></thead><tbody>
${[1, 2, 3, 4].map((f) => { const x = netM(calc, YEAR, m, { family: f }); return `<tr><th scope="row">가족 ${f}명</th><td>${w(x.tax + x.local)}</td><td><strong>${w(x.net)}</strong></td></tr>`; }).join('\n')}
<tr><th scope="row">비과세 없음</th><td>${w(noNon.tax + noNon.local)}</td><td><strong>${w(noNon.net)}</strong></td></tr>
</tbody></table>
<p>가족 수는 본인을 포함한 부양가족 수입니다. 식대처럼 비과세로 처리되는 수당이 없으면 보험료와 세금이 월급 전체에 붙어 실수령액이 ${w(p.net - noNon.net)}원 적어집니다.</p>
<h2>시급으로 바꾸면</h2>
<p>주 40시간(월 209시간) 기준으로 월급 ${m}만 원은 시급 약 ${w(hourly)}원입니다. ${hourly >= min ? `${YEAR}년 최저시급 ${w(min)}원의 ${(hourly / min).toFixed(2)}배입니다.` : `${YEAR}년 최저시급 ${w(min)}원보다 낮습니다. 주 40시간을 일한다면 ${YEAR}년 최저 월급은 ${w(min * 209)}원입니다.`} 근무시간이 다르면 <a href="${url('/hourly-wage/')}?mode=toHourly&amp;amount=${m * 10000}&amp;hours=40">시급 계산기</a>로 환산해 보세요.</p>
<h2>월급이 10만 원 오르면</h2>
<p>월급이 ${m + 10}만 원이 되면 실수령액은 ${w(up.net)}원으로, 지금보다 ${w(up.net - p.net)}원 늘어납니다. 오른 10만 원 가운데 ${w(100000 - (up.net - p.net))}원은 보험료와 세금으로 빠집니다.</p>
<h2>비슷한 월급과 비교</h2>
<table class="num-table fit"><thead><tr><th>월급</th><th>공제 합계</th><th>실수령액</th></tr></thead><tbody>
${near.map((x) => { const y = netM(calc, YEAR, x); return `<tr><th scope="row">${x === m ? `${x}만` : `<a href="${url('/' + monSlug(x) + '/')}">${x}만</a>`}</th><td>${w(y.deduct)}</td><td><strong>${w(y.net)}</strong></td></tr>`; }).join('\n')}
</tbody></table>
<p>${SAL.LIST.includes(m * 12) ? `연봉으로는 ${w(m * 12)}만 원입니다. <a href="${url('/' + SAL.slugOf(m * 12) + '/')}">연봉 ${SAL.nameOf(m * 12)} 원 실수령액</a>에서 퇴직금 포함 여부에 따른 차이도 볼 수 있습니다. ` : ''}전체 구간은 <a href="${url('/salary-table/')}">연봉 실수령액표</a>를 확인하세요.</p>
${faqHtml(monFaq(m, calc))}
<ul class="hours-links">${MONTHS.map((x) => x === m ? '' : `<li><a href="${url('/' + monSlug(x) + '/')}">월급 ${x}만</a></li>`).join('')}</ul>
<p class="note">4대보험 요율과 근로소득 간이세액표(2026년 3월 시행) 금액을 적용했습니다. 보험료 신고 기준이나 원천징수 비율(80%·120%) 선택에 따라 실제 급여명세서와 다를 수 있습니다.</p>`;
  };
}

module.exports = [
  ...WAGES.map((x) => ({
    slug: wageSlug(x), parent: ['근무시간별 급여표', 'pay-table'],
    title: (c) => `시급 ${x}원 월급 - 주 40시간 ${w(pay(c.calc, x, 40).monthly)}원${x < c.calc.RATES[YEAR].minWage ? ' (2026년 최저시급)' : x === c.calc.RATES[YEAR].minWage ? ` (${YEAR}년 최저시급)` : ` (${YEAR}년)`}`,
    h1: `시급 ${w(x)}원 월급`, short: `시급 ${w(x)}원 월급`,
    desc: (c) => `시급 ${w(x)}원으로 주 40시간 일하면 월급은 세전 ${w(pay(c.calc, x, 40).monthly)}원, 주 20시간이면 ${w(pay(c.calc, x, 20).monthly)}원입니다. 근무시간별 주급·월급·실수령액과 일당, 주휴수당, 연장·야간수당을 표로 정리했습니다.`,
    faq: (c) => wageFaq(x, c.calc), html: wageDetail(x)
  })),
  ...MONTHS.map((m) => ({
    slug: monSlug(m), parent: ['연봉 실수령액표', 'salary-table'],
    title: (c) => `월급 ${m}만원 실수령액 - ${w(netM(c.calc, YEAR, m).net)}원 (${YEAR}년)`,
    h1: `월급 ${m}만 원 실수령액`, short: `월급 ${m}만 실수령액`,
    desc: (c) => { const p = netM(c.calc, YEAR, m); return `월급 ${m}만 원의 ${YEAR}년 실수령액은 약 ${w(p.net)}원입니다. 4대보험과 소득세 공제 내역, 부양가족 수별 금액, 연봉·시급 환산, 2026년과의 차이를 표로 정리했습니다.`; },
    faq: (c) => monFaq(m, c.calc), html: monDetail(m)
  }))
];
module.exports.WAGES = WAGES; module.exports.MONTHS = MONTHS; module.exports.wageSlug = wageSlug; module.exports.monSlug = monSlug;
