// 연봉별 실수령액 페이지 (계산기와 같은 로직으로 빌드 때 생성)
const LIST = [2400, 2600, 2800, 3000, 3200, 3400, 3500, 3600, 3800, 4000, 4200, 4500, 4800, 5000, 5500, 6000, 6500, 7000, 8000, 9000, 10000];
const w = (n) => Math.round(n).toLocaleString('ko-KR');
const slugOf = (man) => `salary-${man}`;
const nameOf = (man) => (man >= 10000 ? (man % 10000 === 0 ? `${man / 10000}억` : `${Math.floor(man / 10000)}억 ${w(man % 10000)}만`) : `${w(man)}만`);
const YEAR = 2027;
const net = (calc, year, man, o = {}) => calc.netPay({ year, monthly: man * 10000 / (o.div || 12), nontax: o.nontax == null ? 200000 : o.nontax, family: o.family || 1, kids: 0 });

function detail(man) {
  return ({ url, calc }) => {
    const p = net(calc, YEAR, man), q = net(calc, 2026, man), nm = nameOf(man);
    const i = LIST.indexOf(man), near = [LIST[i - 2], LIST[i - 1], man, LIST[i + 1], LIST[i + 2]].filter(Boolean);
    const ins = (x) => x.pension + x.health + x.care + x.emp;
    const row = (l, a, b) => `<tr><th scope="row">${l}</th><td>${a}</td><td>${b}</td></tr>`;
    const up = net(calc, YEAR, man + 100), inc = net(calc, YEAR, man, { div: 13 }), noNon = net(calc, YEAR, man, { nontax: 0 });
    const hourly = man * 10000 / 12 / 209, min = calc.RATES[YEAR].minWage;
    const calcLink = url('/salary/') + `?basis=annual&amount=${man * 10000}&year=${YEAR}`;
    return `
<ul class="key">
<li>연봉 ${nm} 원의 ${YEAR}년 월 실수령액은 약 <strong>${w(p.net)}원</strong>입니다.</li>
<li>세전 월급 ${w(p.monthly)}원에서 4대보험 ${w(ins(p))}원, 소득세·지방소득세 ${w(p.tax + p.local)}원이 빠집니다.</li>
<li>1년 동안 실제 받는 돈은 약 ${w(p.net * 12)}원입니다.</li>
</ul>
<p>부양가족 1명(본인), 비과세 식대 월 20만 원, 퇴직금 별도 기준입니다. 조건이 다르면 <a href="${calcLink}">연봉 실수령액 계산기</a>에서 바로 바꿔 볼 수 있습니다.</p>
<h2 id="table">연봉 ${nm} 원 공제 내역</h2>
<table class="num-table fit"><thead><tr><th>항목</th><th>2026년</th><th>${YEAR}년</th></tr></thead><tbody>
${row('월 급여 (세전)', w(q.monthly), w(p.monthly))}
${row('국민연금', w(q.pension), w(p.pension))}
${row('건강보험', w(q.health), w(p.health))}
${row('장기요양보험', w(q.care), w(p.care))}
${row('고용보험', w(q.emp), w(p.emp))}
${row('소득세', w(q.tax), w(p.tax))}
${row('지방소득세', w(q.local), w(p.local))}
${row('공제 합계', w(q.deduct), w(p.deduct))}
${row('월 실수령액', w(q.net), `<strong>${w(p.net)}</strong>`)}
</tbody></table>
<p>${YEAR}년에는 국민연금 보험료율이 4.75%에서 5.0%로 오르고 장기요양보험료율도 건강보험료의 13.14%에서 13.90%로 올라, 같은 연봉이라도 실수령액이 월 ${w(q.net - p.net)}원 줄어듭니다.</p>
<h2>부양가족 수에 따른 실수령액</h2>
<p>부양가족이 많을수록 소득세가 줄어 실수령액이 늘어납니다. 본인을 포함한 수입니다.</p>
<table class="num-table fit"><thead><tr><th>부양가족</th><th>소득세·지방세</th><th>월 실수령액</th></tr></thead><tbody>
${[1, 2, 3, 4].map((f) => { const x = net(calc, YEAR, man, { family: f }); return `<tr><th scope="row">${f}명</th><td>${w(x.tax + x.local)}</td><td><strong>${w(x.net)}</strong></td></tr>`; }).join('\n')}
</tbody></table>
<h2>조건이 다를 때</h2>
<table class="num-table fit"><thead><tr><th>조건</th><th>월 급여(세전)</th><th>월 실수령액</th></tr></thead><tbody>
<tr><th scope="row">기본</th><td>${w(p.monthly)}</td><td><strong>${w(p.net)}</strong></td></tr>
<tr><th scope="row">비과세 없음</th><td>${w(noNon.monthly)}</td><td><strong>${w(noNon.net)}</strong></td></tr>
<tr><th scope="row">퇴직금 포함</th><td>${w(inc.monthly)}</td><td><strong>${w(inc.net)}</strong></td></tr>
</tbody></table>
<p>기본은 식대 20만 원 비과세, 퇴직금 별도 기준입니다. 계약서에 "퇴직금 포함 연봉"이라고 적혀 있으면 연봉을 13으로 나눈 금액이 월급이라, 실수령액이 월 ${w(p.net - inc.net)}원 적습니다.</p>
<h2>시급으로 바꾸면</h2>
<p>주 40시간(월 209시간) 기준으로 연봉 ${nm} 원은 시급 약 ${w(hourly)}원입니다. ${YEAR}년 최저시급 ${w(min)}원의 ${(hourly / min).toFixed(2)}배입니다. 다른 근무시간은 <a href="${url('/hourly-wage/')}">시급 계산기</a>로 환산해 보세요.</p>
<h2>연봉이 100만 원 오르면</h2>
<p>연봉이 ${nameOf(man + 100)} 원이 되면 월 실수령액은 ${w(up.net)}원으로, 지금보다 월 ${w(up.net - p.net)}원 늘어납니다. 인상분 100만 원 가운데 실제로 손에 들어오는 돈은 1년에 약 ${w((up.net - p.net) * 12)}원입니다. 인상 폭을 바꿔 보려면 <a href="${url('/salary-compare/')}">연봉 인상 계산기</a>를 이용하세요.</p>
<h2>비슷한 연봉과 비교</h2>
<table class="num-table fit"><thead><tr><th>연봉</th><th>월 급여(세전)</th><th>월 실수령액</th></tr></thead><tbody>
${near.map((m) => { const x = net(calc, YEAR, m); return `<tr><th scope="row">${m === man ? `${nameOf(m)}` : `<a href="${url('/' + slugOf(m) + '/')}">${nameOf(m)}</a>`}</th><td>${w(x.monthly)}</td><td><strong>${w(x.net)}</strong></td></tr>`; }).join('\n')}
</tbody></table>
<p>전체 구간은 <a href="${url('/salary-table/')}">연봉 실수령액표</a>에서 한 번에 볼 수 있습니다.</p>
<h2>자주 묻는 질문</h2>
${faqOf(man, p, calc).map(([q2, a]) => `<h3>${q2}</h3>\n<p>${a}</p>`).join('\n')}
<ul class="hours-links">${LIST.map((m) => m === man ? '' : `<li><a href="${url('/' + slugOf(m) + '/')}">연봉 ${nameOf(m)}</a></li>`).join('')}</ul>
<p class="note">4대보험 요율과 근로소득 간이세액표(2026년 3월 시행) 금액을 적용했습니다. 보험료 신고 기준이나 원천징수 비율(80%·120%) 선택에 따라 실제 급여명세서와 다를 수 있습니다.</p>`;
  };
}

function faqOf(man, p, calc) {
  const nm = nameOf(man);
  return [
    [`연봉 ${nm} 원이면 월급은 얼마인가요?`, `세전 월급은 ${w(p.monthly)}원이고, 4대보험과 세금을 뺀 실수령액은 ${YEAR}년 기준 약 ${w(p.net)}원입니다. 부양가족 1명, 비과세 식대 20만 원, 퇴직금 별도 기준입니다.`],
    [`연봉 ${nm} 원에서 세금과 4대보험은 얼마나 떼나요?`, `한 달에 국민연금 ${w(p.pension)}원, 건강보험 ${w(p.health)}원, 장기요양보험 ${w(p.care)}원, 고용보험 ${w(p.emp)}원, 소득세와 지방소득세 ${w(p.tax + p.local)}원으로 모두 ${w(p.deduct)}원입니다. 세전 월급의 약 ${(p.deduct / p.monthly * 100).toFixed(1)}%입니다.`],
    ['실제 급여명세서와 금액이 다른 이유는 무엇인가요?', '소득세는 근로소득 간이세액표 금액 그대로이지만, 비과세 수당·부양가족 수·회사의 보험료 신고 금액에 따라 달라집니다. 연말정산에서 더 내거나 돌려받는 금액도 반영되지 않습니다.']
  ];
}

module.exports = LIST.map((man) => ({
  slug: slugOf(man), salaryMan: man, parent: ['연봉 실수령액표', 'salary-table'],
  title: (ctx) => `연봉 ${man >= 10000 ? nameOf(man) : man} 실수령액 - 월 ${w(net(ctx.calc, YEAR, man).net)}원 (${YEAR}년)`,
  h1: `연봉 ${nameOf(man)} 원 실수령액`,
  short: `연봉 ${nameOf(man)} 실수령액`,
  desc: (ctx) => { const p = net(ctx.calc, YEAR, man); return `연봉 ${nameOf(man)} 원의 ${YEAR}년 월 실수령액은 약 ${w(p.net)}원입니다. 국민연금·건강보험·고용보험·소득세 공제 내역과 부양가족 수별 금액, 2026년과의 차이를 표로 정리했습니다.`; },
  faq: (ctx) => faqOf(man, net(ctx.calc, YEAR, man), ctx.calc),
  html: detail(man)
}));
module.exports.LIST = LIST; module.exports.slugOf = slugOf; module.exports.nameOf = nameOf;
