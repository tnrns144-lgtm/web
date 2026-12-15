// 근무시간별 급여표 (계산기와 같은 로직으로 빌드 때 생성)
const W = 365 / 7 / 12;
const w = (n) => Math.round(n).toLocaleString('ko-KR');
const HOURS = [10, 15, 20, 25, 30, 35, 40];
const HUB_HOURS = [10, 12, 15, 16, 18, 20, 24, 25, 30, 32, 35, 40];
const DAYS = { 10: '하루 5시간씩 주 2일', 15: '하루 5시간씩 주 3일', 20: '하루 4시간씩 주 5일', 25: '하루 5시간씩 주 5일', 30: '하루 6시간씩 주 5일', 35: '하루 7시간씩 주 5일', 40: '하루 8시간씩 주 5일' };
const slugOf = (h) => `pay-table-${h}`;
const hh = (h) => (h >= 15 ? Math.min(h, 40) / 40 * 8 : 0);
const mhOf = (h) => Math.ceil((h + hh(h)) * W); // 월 유급시간 (주 40시간 = 209시간)
const fx = (n) => String(Math.round(n * 10) / 10);

function pay(calc, year, wage, h) {
  const holiday = wage * hh(h), weekly = wage * h + holiday, monthly = wage * mhOf(h);
  const insured = h * W >= 60;
  const net = insured ? calc.netPay({ year, monthly, nontax: 0, family: 1, kids: 0 }).net : monthly;
  return { holiday, weekly, monthly, net, insured };
}

function hub({ url, calc }) {
  const table = (year) => {
    const min = calc.RATES[year].minWage;
    return `<table class="num-table"><thead><tr><th>1주 근로시간</th><th>주휴시간</th><th>주급</th><th>월급(세전)</th><th>월 실수령액(추정)</th></tr></thead><tbody>${HUB_HOURS.map((h) => {
      const p = pay(calc, year, min, h);
      const label = HOURS.includes(h) ? `<a href="${url('/' + slugOf(h) + '/')}">주 ${h}시간</a>` : `주 ${h}시간`;
      return `<tr><th scope="row">${label}</th><td>${fx(hh(h))}시간</td><td>${w(p.weekly)}</td><td>${w(p.monthly)}</td><td><strong>${w(p.net)}</strong></td></tr>`;
    }).join('')}</tbody></table>`;
  };
  const r27 = calc.RATES[2027].minWage, r26 = calc.RATES[2026].minWage;
  return `
<ul class="key">
<li>2027년 최저시급 ${w(r27)}원 기준, 주 20시간이면 월 ${w(pay(calc, 2027, r27, 20).monthly)}원, 주 40시간이면 월 ${w(pay(calc, 2027, r27, 40).monthly)}원입니다.</li>
<li>주 15시간 이상이면 주휴수당이 붙어 월급이 한 단계 뜁니다.</li>
<li>주 근로시간을 누르면 시급별 급여표를 볼 수 있습니다.</li>
</ul>
<h2 id="table">2027년 근무시간별 급여표</h2>
<p>최저시급 ${w(r27)}원, 주휴수당 포함, 금액 단위는 원입니다.</p>
${table(2027)}
<h2>2026년 근무시간별 급여표</h2>
<p>최저시급 ${w(r26)}원 기준입니다.</p>
${table(2026)}
<h2>계산 기준</h2>
<ul>
<li>월급 = 월 유급시간 × 시급. 월 유급시간은 (1주 근로시간 + 주휴시간) × 4.345주를 올림한 값으로, 주 40시간이면 209시간입니다.</li>
<li>주휴시간 = 1주 근로시간 ÷ 40 × 8. 주 15시간 미만은 0입니다.</li>
<li>실수령액은 월 60시간 이상이면 4대보험과 소득세를 뺀 추정치, 미만이면 세전과 같게 표시했습니다.</li>
</ul>
<h2>시급이 다르다면</h2>
<p>시급별 금액은 아래 표에서, 내 조건 그대로는 <a href="${url('/weekly-holiday-pay/')}">주휴수당 계산기</a>와 <a href="${url('/hourly-wage/')}">시급 계산기</a>에서 확인하세요. 실제 받은 돈과 비교하려면 <a href="${url('/pay-check/')}">내 급여 점검</a>을 쓰면 됩니다.</p>
<ul class="hours-links">${HOURS.map((h) => `<li><a href="${url('/' + slugOf(h) + '/')}">주 ${h}시간 급여표</a></li>`).join('')}</ul>
<h2>시급별 월급</h2>
<p>내 시급으로 근무시간별 월급을 보려면 아래에서 고르세요.</p>
<ul class="hours-links">${require('./wagepages.js').WAGES.map((x) => `<li><a href="${url('/wage-' + x + '/')}">시급 ${w(x)}원</a></li>`).join('')}</ul>
<p class="note">확인 기준일: ${'2026-12-14'} · 최저임금: 고용노동부 고시</p>`;
}

function detail(h) {
  return ({ url, calc }) => {
    const year = 2027, min = calc.RATES[year].minWage, min26 = calc.RATES[2026].minWage;
    const wages = [min, 11000, 11500, 12000, 12500, 13000, 14000, 15000, 17000, 20000];
    const base = pay(calc, year, min, h), prev = pay(calc, 2026, min26, h);
    const mh = h * W, has = h >= 15;
    const rows = wages.map((x, i) => {
      const p = pay(calc, year, x, h);
      return `<tr><th scope="row">${w(x)}${i === 0 ? ' (최저)' : ''}</th><td>${w(p.holiday)}</td><td>${w(p.weekly)}</td><td>${w(p.monthly)}</td><td>${w(p.monthly * 12)}</td><td><strong>${w(p.net)}</strong></td></tr>`;
    }).join('');
    const others = HOURS.filter((x) => x !== h).map((x) => `<li><a href="${url('/' + slugOf(x) + '/')}">주 ${x}시간</a></li>`).join('');
    return `
<ul class="key">
<li>${year}년 최저시급 ${w(min)}원으로 주 ${h}시간 일하면 월급은 세전 <strong>${w(base.monthly)}원</strong>입니다.</li>
<li>${has ? `주휴수당이 매주 ${fx(hh(h))}시간분(${w(base.holiday)}원) 포함됩니다.` : '주 15시간 미만이라 주휴수당은 없습니다.'}</li>
<li>${base.insured ? `4대보험과 세금을 떼면 실수령액은 약 ${w(base.net)}원입니다.` : '월 60시간 미만이라 4대보험은 산재보험만 의무입니다.'}</li>
</ul>
<p>주 ${h}시간은 ${DAYS[h]} 일하는 정도입니다. 한 달로는 약 ${fx(mh)}시간${has ? `, 주휴시간을 더한 유급시간은 ${mhOf(h)}시간` : ''}입니다.</p>
<h2 id="table">시급별 주 ${h}시간 급여표 (${year}년)</h2>
<p>금액 단위는 원이고 주휴수당 포함입니다.</p>
<table class="num-table"><thead><tr><th>시급</th><th>주휴수당(1주)</th><th>주급</th><th>월급(세전)</th><th>연봉 환산</th><th>월 실수령액(추정)</th></tr></thead><tbody>${rows}</tbody></table>
<h2>2026년과 비교</h2>
<table><thead><tr><th>구분</th><th>2026년</th><th>2027년</th></tr></thead><tbody>
<tr><td>최저시급</td><td>${w(min26)}원</td><td>${w(min)}원</td></tr>
<tr><td>주 ${h}시간 월급(세전)</td><td>${w(prev.monthly)}원</td><td>${w(base.monthly)}원</td></tr>
<tr><td>차이</td><td colspan="2">월 ${w(base.monthly - prev.monthly)}원 인상</td></tr>
</tbody></table>
<h2>주 ${h}시간이면 적용되는 것</h2>
<table><thead><tr><th>항목</th><th>적용</th><th>기준</th></tr></thead><tbody>
<tr><td>주휴수당</td><td>${has ? '받음' : '없음'}</td><td>1주 15시간 이상, 그 주 개근</td></tr>
<tr><td>4대보험</td><td>${base.insured ? '가입 대상' : '산재보험만'}</td><td>월 60시간 이상 (주 15시간 이상)</td></tr>
<tr><td>연차휴가</td><td>${has ? '5인 이상 사업장이면 발생' : '없음'}</td><td>1주 15시간 이상, 5인 이상 사업장</td></tr>
<tr><td>퇴직금</td><td>${has ? '1년 이상 일하면 받음' : '없음'}</td><td>1주 15시간 이상, 1년 이상 근무</td></tr>
</tbody></table>
<h2>계산 기준</h2>
<ul>
<li>월급 = 월 유급시간 ${mhOf(h)}시간 × 시급. (${h}시간 + 주휴 ${fx(hh(h))}시간) × 4.345주를 올림한 값입니다.</li>
<li>실수령액은 ${base.insured ? '부양가족 1명, 비과세 없음 기준으로 4대보험과 소득세를 뺀 추정치입니다.' : '4대보험에 가입하지 않는 경우로 보고 세전과 같게 표시했습니다. 3.3%를 떼는 계약이면 그만큼 줄어듭니다.'}</li>
<li>달마다 날짜 수가 달라 실제 월급은 조금씩 다를 수 있습니다.</li>
</ul>
<p>내 시급으로 바로 계산하려면 <a href="${url('/weekly-holiday-pay/')}?wage=${min}&amp;hours=${h}">주휴수당 계산기</a>, 받은 돈이 맞는지 보려면 <a href="${url('/pay-check/')}?type=hourly&amp;wage=${min}&amp;hours=${h}&amp;received=">내 급여 점검</a>을 이용하세요.</p>
<h2>다른 근무시간 급여표</h2>
<ul class="hours-links">${others}<li><a href="${url('/pay-table/')}">전체 보기</a></li></ul>
<p class="note">확인 기준일: 2026-12-14 · 최저임금: 고용노동부 고시</p>`;
  };
}

module.exports = [
  {
    slug: 'pay-table', guide: true, title: '근무시간별 급여표 2027년 - 주 15·20·30·40시간 월급',
    short: '근무시간별 급여표 2027', intro: '주 10시간부터 40시간까지 최저시급 기준 주급·월급·실수령액을 표로 정리했습니다.',
    desc: '2027년 최저시급 10,700원 기준 근무시간별 급여표. 주 15시간, 20시간, 30시간, 40시간 일하면 주휴수당 포함 월급과 실수령액이 얼마인지 한눈에 확인하세요.',
    html: hub
  },
  ...HOURS.map((h) => ({
    slug: slugOf(h), parent: ['근무시간별 급여표', 'pay-table'], title: `주 ${h}시간 ${h < 40 ? '알바 ' : ''}월급 - 2027년 시급별 급여표`,
    short: `주 ${h}시간 급여표`, intro: `주 ${h}시간 일할 때 시급별 주급·월급·실수령액을 정리했습니다.`,
    desc: `2027년 최저시급 10,700원으로 주 ${h}시간 일하면 월급이 얼마인지, 시급별 주휴수당·주급·월급·실수령액을 표로 정리했습니다. 4대보험·연차·퇴직금 적용 여부도 확인하세요.`,
    html: detail(h)
  }))
];
