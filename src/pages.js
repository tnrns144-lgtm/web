// 안내 페이지 (애드센스 심사에 필요한 소개·개인정보처리방침·약관·문의)

// 연봉별 실수령액표 (계산기와 같은 로직으로 빌드 때 생성)
const SAL = require('./salarypages.js');
function salaryRows(netPay, year, url) {
  const list = [];
  for (let a = 2400; a <= 10000; a += 200) list.push(a);
  for (let a = 11000; a <= 15000; a += 1000) list.push(a);
  list.push(20000);
  const w = (n) => Math.round(n).toLocaleString('ko-KR');
  return list.map((man) => {
    const p = netPay({ year, monthly: man * 10000 / 12, nontax: 200000, family: 1, kids: 0 });
    const ins = p.pension + p.health + p.care + p.emp;
    const label = url && SAL.LIST.includes(man) ? `<a href="${url('/' + SAL.slugOf(man) + '/')}">${w(man)}만</a>` : `${w(man)}만`;
    return `<tr><th scope="row">${label}</th><td>${w(p.monthly)}</td><td>${w(ins)}</td><td>${w(p.tax + p.local)}</td><td>${w(p.deduct)}</td><td><strong>${w(p.net)}</strong></td></tr>`;
  }).join('');
}
function salaryTable(netPay, year, url) {
  return `<table class="num-table"><thead><tr><th>연봉</th><th>월 급여(세전)</th><th>4대보험</th><th>소득세·지방세</th><th>공제 합계</th><th>월 실수령액</th></tr></thead><tbody>${salaryRows(netPay, year, url)}</tbody></table>`;
}

module.exports = [
  {
    slug: 'salary-table', title: '연봉 실수령액표 2027년·2026년', guide: true,
    short: '연봉 실수령액표 2027', intro: '연봉 2,400만 원부터 2억 원까지 월 실수령액을 표로 정리했습니다.',
    desc: '2027년·2026년 연봉별 월 실수령액표. 연봉 2,400만 원부터 2억 원까지 4대보험과 소득세를 뺀 세후 월급을 한눈에 확인하세요.',
    html: ({ url, calc }) => `
<p>연봉별로 한 달에 실제 받는 금액을 표로 정리했습니다. 내 조건에 맞춰 정확히 계산하려면 <a href="${url('/salary/')}">연봉 실수령액 계산기</a>를 이용하세요.</p>
<h2>계산 기준</h2>
<ul>
<li>부양가족 1명(본인), 8~20세 자녀 없음</li>
<li>비과세 식대 월 20만 원, 퇴직금은 연봉과 별도</li>
<li>소득세는 근로소득 간이세액표(2026년 3월 시행) 금액을 적용했고, 금액 단위는 원입니다.</li>
</ul>
<h2 id="table">연도별 실수령액표</h2>
<div class="year-tabs" role="tablist" aria-label="기준 연도 선택">
  <button type="button" role="tab" id="tab-2027" aria-controls="panel-2027" aria-selected="true" data-year="2027">2027년</button>
  <button type="button" role="tab" id="tab-2026" aria-controls="panel-2026" aria-selected="false" data-year="2026">2026년</button>
</div>
<div class="year-panel" role="tabpanel" id="panel-2027" aria-labelledby="tab-2027" data-year="2027">
<h3>2027년 연봉 실수령액표</h3>
<p>2027년은 국민연금 보험료율이 5.0%(근로자 부담)로, 장기요양보험료율이 건강보험료의 13.90%로 오릅니다. 건강보험(3.595%)·고용보험(0.9%)은 2026년과 같습니다.</p>
${salaryTable(calc.netPay, 2027, url)}
</div>
<div class="year-panel" role="tabpanel" id="panel-2026" aria-labelledby="tab-2026" data-year="2026">
<h3>2026년 연봉 실수령액표</h3>
<p>2026년 기준 요율은 국민연금 4.75%, 건강보험 3.595%, 장기요양보험 건강보험료의 13.14%, 고용보험 0.9%입니다.</p>
${salaryTable(calc.netPay, 2026, url)}
</div>
<script>
(function () {
  var tabs = document.querySelectorAll('.year-tabs [role="tab"]');
  var panels = document.querySelectorAll('.year-panel');
  function show(year) {
    tabs.forEach(function (t) { t.setAttribute('aria-selected', t.dataset.year === year ? 'true' : 'false'); });
    panels.forEach(function (p) { p.hidden = p.dataset.year !== year; });
  }
  tabs.forEach(function (t) { t.addEventListener('click', function () { show(t.dataset.year); }); });
  show('2027');
})();
</script>
<h2>월급으로 찾기</h2>
<p>연봉이 아니라 월급을 알고 있다면 아래에서 바로 확인하세요.</p>
<ul class="hours-links">${require('./wagepages.js').MONTHS.map((m) => `<li><a href="${url('/monthly-' + m + '/')}">월급 ${m}만</a></li>`).join('')}</ul>
<h2>표를 볼 때 알아둘 점</h2>
<ul>
<li>같은 연봉이라도 2027년 실수령액이 2026년보다 조금 적습니다. 국민연금 보험료율이 해마다 0.5%포인트씩 올라 2033년에 13%(근로자 6.5%)가 되기 때문입니다.</li>
<li>국민연금은 기준소득월액 상한(659만 원)까지만 부과되어, 월 급여가 그보다 많으면 연금 보험료가 더 늘지 않습니다.</li>
<li>부양가족이 많으면 매달 떼는 소득세가 줄어 실수령액이 늘어납니다. 비과세 수당이 더 있어도 마찬가지입니다.</li>
<li>매달 뗀 소득세는 임시 금액이고, 실제 세금은 다음 해 연말정산에서 확정됩니다.</li>
</ul>
<h2>자주 묻는 질문</h2>
<dl class="faq">
<div><dt>연봉 3,000만 원이면 월급이 얼마인가요?</dt><dd>세전 월급은 250만 원이고, 위 기준으로 4대보험과 세금을 빼면 2027년에는 약 ${Math.round(calc.netPay({ year: 2027, monthly: 2500000, nontax: 200000, family: 1 }).net / 10000)}만 원을 받습니다.</dd></div>
<div><dt>연봉 5,000만 원의 실수령액은 얼마인가요?</dt><dd>세전 월급 약 417만 원에서 공제 후 2027년 기준 약 ${Math.round(calc.netPay({ year: 2027, monthly: 50000000 / 12, nontax: 200000, family: 1 }).net / 10000)}만 원입니다.</dd></div>
<div><dt>연봉 1억 원이면 한 달에 얼마를 받나요?</dt><dd>세전 월급 약 833만 원에서 공제 후 2027년 기준 약 ${Math.round(calc.netPay({ year: 2027, monthly: 100000000 / 12, nontax: 200000, family: 1 }).net / 10000)}만 원입니다. 소득세 누진세율 때문에 연봉이 오를수록 실수령 비율은 낮아집니다.</dd></div>
</dl>`
  },
  {
    slug: 'about', title: '사이트 소개',
    desc: '일한만큼은 연봉 실수령액, 주휴수당, 퇴직금, 실업급여 등 급여·근로 계산기와 제도 안내 글을 제공하는 무료 사이트입니다.',
    html: ({ config, calculators, categories, url, esc }) => `
<p>${esc(config.name)}은 일하는 사람이 자기 급여를 스스로 따져볼 수 있도록 만든 무료 계산기와 안내 글 모음입니다. 월급에서 세금이 얼마나 빠지는지, 주휴수당은 받을 수 있는지, 퇴직금과 실업급여는 얼마인지처럼 검색해도 답이 제각각인 문제를 한 화면에서 확인할 수 있게 했습니다. 직장인, 아르바이트생, 프리랜서 누구나 쓸 수 있습니다.</p>
<h2>이렇게 만들었습니다</h2>
<ul>
<li><strong>계산 과정을 보여줍니다.</strong> 결과 숫자 하나만 던지지 않고, 무엇을 더하고 뺐는지 영수증처럼 항목별로 보여줍니다.</li>
<li><strong>기준을 밝힙니다.</strong> 최저임금, 4대보험 요율, 중개보수 요율처럼 해마다 바뀌는 값은 어느 해 기준인지 표시하고 제도가 바뀌면 갱신합니다.</li>
<li><strong>입력한 값을 서버로 보내지 않습니다.</strong> 모든 계산은 방문자의 브라우저 안에서 이루어집니다. 다음에 다시 쓰기 편하도록 마지막 입력값만 방문자의 브라우저에 저장합니다.</li>
<li><strong>가입 없이 무료입니다.</strong> 사이트는 광고 수익으로 운영합니다.</li>
</ul>
<h2>제공하는 계산기</h2>
${categories.map((c) => `<h3>${esc(c.name)}</h3><ul>${calculators.filter((k) => k.cat === c.id).map((k) => `<li><a href="${url('/' + k.slug + '/')}">${esc(k.name)}</a> – ${esc(k.intro)}</li>`).join('')}</ul>`).join('')}
<h2 id="basis">계산 기준과 확인 방법</h2>
<p>급여·근로 계산기는 아래 공개 자료를 기준으로 계산합니다. 해마다 바뀌는 값은 연도별로 따로 넣어 두고, 계산기에서 기준 연도를 고를 수 있습니다.</p>
<table class="cases">
<thead><tr><th>항목</th><th>2026년</th><th>2027년</th><th>자료</th></tr></thead>
<tbody>
<tr><td data-label="항목">최저시급</td><td data-label="2026년">10,320원</td><td data-label="2027년">10,700원</td><td data-label="자료">고용노동부 최저임금 고시</td></tr>
<tr><td data-label="항목">국민연금 (근로자 부담)</td><td data-label="2026년">4.75%</td><td data-label="2027년">5.0%</td><td data-label="자료">국민연금법</td></tr>
<tr><td data-label="항목">건강보험 (근로자 부담)</td><td data-label="2026년">3.595%</td><td data-label="2027년">3.595%</td><td data-label="자료">보건복지부 고시</td></tr>
<tr><td data-label="항목">장기요양보험</td><td data-label="2026년">건강보험료의 13.14%</td><td data-label="2027년">건강보험료의 13.90%</td><td data-label="자료">장기요양위원회 의결</td></tr>
<tr><td data-label="항목">고용보험 (근로자 부담)</td><td data-label="2026년">0.9%</td><td data-label="2027년">0.9%</td><td data-label="자료">고용보험료징수법 시행령</td></tr>
<tr><td data-label="항목">소득세</td><td data-label="2026년">간이세액표 (2026.3.1. 시행)</td><td data-label="2027년">같은 표 사용</td><td data-label="자료">소득세법 시행령 별표 2</td></tr>
<tr><td data-label="항목">실업급여 1일 상한</td><td data-label="2026년">68,100원</td><td data-label="2027년">확정 고시 전 (2026년 값 사용)</td><td data-label="자료">고용보험법 시행령</td></tr>
<tr><td data-label="항목">출산휴가 급여 월 상한</td><td data-label="2026년">220만 원</td><td data-label="2027년">확정 고시 전 (2026년 기준만 제공)</td><td data-label="자료">고용노동부 고시</td></tr>
</tbody>
</table>
<p>틀린 숫자를 줄이려고 이렇게 확인합니다.</p>
<ul>
<li><strong>소득세는 공식 표 그대로</strong>: 산식으로 어림하지 않고 근로소득 간이세액표의 금액 7,106칸을 그대로 넣었습니다. 사이트를 고칠 때마다 원문 표의 값과 같은지 자동으로 검사합니다.</li>
<li><strong>확정되지 않은 값은 쓰지 않습니다</strong>: 고시를 확인하지 못한 값은 넣지 않고, 위 표처럼 직전 해 값을 쓴다고 계산기에 적어 둡니다.</li>
<li><strong>설명 글의 예시도 계산기로 검사합니다</strong>: 계산기 설명에 나오는 예시 금액은 실제 계산 결과와 같은지 자동으로 확인합니다. 요율이 바뀌면 글 속 숫자도 함께 고칩니다.</li>
<li><strong>공식 계산기 결과와 대조합니다</strong>: 퇴직금 계산기는 고용노동부 퇴직금 계산기의 계산 예제(재직 1,080일, 1일 평균임금 88,641원)와, 실업급여 계산기는 고용24 실업급여 모의계산 결과(1일 평균임금 114,130원, 총 12,258,000원)와, 4대보험 계산기는 4대사회보험 정보연계센터 모의계산 결과(월급 350만 원, 근로자 340,100원)와 같은 값이 나오는지 자동으로 확인합니다. 다른 계산기도 공식 자료를 구하는 대로 대조를 늘립니다.</li>
<li><strong>경계값을 점검합니다</strong>: 급여가 오르면 실수령액도 오르는지, 국민연금 상·하한, 1년에서 하루 모자란 퇴직금처럼 틀리기 쉬운 경우를 자동 검사 60여 개로 확인합니다.</li>
</ul>
<h2>최근 바뀐 내용</h2>
<ul>
<li><strong>2026년 12월 24일</strong>: 4대보험 계산기를 추가했습니다(근로자·사업주 부담). 실업급여 계산기의 1일 평균임금을 고용24 모의계산과 같은 방식(최근 3개월 실제 일수)으로 바꾸고, 퇴직금·실업급여 계산기를 고용노동부·고용24 계산 결과와 대조했습니다.</li>
<li><strong>2026년 12월 24일</strong>: 급여·퇴직 계산기 18개에 상황별 예시, 자주 틀리는 계산, 근거 법령을 넣었습니다. 내 급여 점검에서 연장수당이 빠진 경우를 주휴수당이 빠졌다고 안내하던 문제를 고쳤습니다.</li>
<li><strong>2026년 12월 15일</strong>: 소득세를 공식 간이세액표 금액으로 바꿨습니다. 이전 산식은 일부 급여 구간에서 소득세를 표보다 낮게 계산했습니다. 2027년 장기요양보험료율(13.90%)을 반영하고 2027년 예상 실수령액 계산기를 추가했습니다.</li>
<li><strong>2026년 12월 14일</strong>: 알바 달력을 추가했습니다. 근무한 날을 기록하면 주휴수당과 월급, 세후 금액을 계산합니다.</li>
</ul>
<h2>계산 결과를 이용할 때</h2>
<p>모든 결과는 공개된 법령과 요율을 바탕으로 한 추정치입니다. 실제 급여, 세금, 수수료는 개인 사정과 기관의 처리 방식에 따라 달라질 수 있으니 중요한 결정을 내리기 전에는 국세청, 고용노동부, 금융기관 등 해당 기관에 확인해 주세요.</p>
<p>틀린 계산이나 바뀐 제도를 발견하면 <a href="${url('/contact/')}">문의 페이지</a>로 알려 주세요. 확인하고 고치겠습니다.</p>`
  },
  {
    slug: 'privacy', title: '개인정보처리방침',
    desc: '일한만큼의 개인정보 수집·이용, 쿠키와 광고(Google 애드센스) 관련 안내입니다.',
    html: ({ config, url, esc, today }) => `
<p>${esc(config.name)}(이하 "사이트")은 이용자의 개인정보를 소중히 다루며 「개인정보 보호법」 등 관련 법령을 지킵니다.</p>
<h2>1. 수집하는 개인정보</h2>
<p>사이트는 회원가입 기능이 없으며 이름, 연락처 같은 개인정보를 직접 수집하지 않습니다. 계산기에 입력하는 금액, 날짜, 글 등은 이용자의 브라우저 안에서만 처리되고 서버로 전송하지 않습니다. 다시 방문했을 때 편하도록 마지막 입력값(글자수 세기의 글 내용은 제외)을 이용자 브라우저의 저장 공간(localStorage)에 보관하며, "처음 값으로 되돌리기"를 누르거나 브라우저 데이터를 지우면 삭제됩니다. 알바 달력에 적은 근무시간과 시급도 같은 방식으로 이용자의 브라우저에만 저장되며, 백업 파일과 옮기기 링크는 이용자가 직접 만들어 보관합니다.</p>
<h2>2. 자동으로 수집되는 정보</h2>
<p>사이트를 이용하는 과정에서 아래 정보가 자동으로 생성되어 수집될 수 있습니다.</p>
<ul>
<li>접속 IP 주소, 브라우저 종류, 운영체제, 방문 일시, 방문한 페이지, 유입 경로</li>
<li>쿠키와 광고 식별자</li>
</ul>
<p>이 정보는 접속 통계 분석, 서비스 개선, 광고 제공에 쓰이며 개인을 직접 식별하는 데 쓰지 않습니다.</p>
<h2>3. 쿠키와 광고</h2>
<p>사이트는 Google이 제공하는 광고 서비스인 Google 애드센스를 사용합니다.</p>
<ul>
<li>Google을 포함한 제3자 광고 사업자는 쿠키를 사용해 이용자가 이 사이트나 다른 웹사이트를 방문한 기록을 바탕으로 광고를 게재합니다.</li>
<li>Google은 광고 쿠키를 사용해 이용자의 이 사이트 및 인터넷상의 다른 사이트 방문 정보를 바탕으로 Google과 그 파트너가 맞춤 광고를 제공할 수 있게 합니다.</li>
<li>이용자는 <a href="https://adssettings.google.com" rel="noopener" target="_blank">Google 광고 설정</a>에서 맞춤 광고를 끌 수 있고, <a href="https://www.aboutads.info/choices/" rel="noopener" target="_blank">aboutads.info</a>에서 제3자 광고 사업자의 맞춤 광고 쿠키 사용을 거부할 수 있습니다.</li>
<li>Google이 정보를 사용하는 방식은 <a href="https://policies.google.com/technologies/partner-sites" rel="noopener" target="_blank">Google의 개인정보 보호 및 약관</a>에서 확인할 수 있습니다.</li>
</ul>
<p>사이트는 방문 통계를 파악하기 위해 Google 애널리틱스 같은 분석 도구를 사용할 수 있으며, 이 도구도 쿠키를 사용합니다.</p>
<h2>4. 쿠키 설정 거부 방법</h2>
<p>이용자는 브라우저 설정에서 쿠키 저장을 거부하거나 삭제할 수 있습니다. 쿠키를 거부해도 계산기는 그대로 이용할 수 있습니다.</p>
<ul>
<li>Chrome: 설정 → 개인 정보 보호 및 보안 → 서드 파티 쿠키</li>
<li>Edge: 설정 → 쿠키 및 사이트 권한</li>
<li>Safari: 설정 → 개인정보 보호</li>
</ul>
<h2>5. 개인정보의 제3자 제공</h2>
<p>사이트는 이용자의 개인정보를 제3자에게 제공하지 않습니다. 다만 위에서 밝힌 광고·분석 서비스 사업자가 쿠키로 정보를 직접 수집할 수 있습니다.</p>
<h2>6. 보유 및 이용 기간</h2>
<p>사이트가 직접 보관하는 개인정보는 없습니다. 문의 이메일을 보내면 답변을 위해 이메일 주소와 문의 내용을 보관하며, 처리가 끝난 날부터 1년이 지나면 삭제합니다.</p>
<h2>7. 이용자의 권리</h2>
<p>이용자는 언제든 자신의 개인정보 열람, 정정, 삭제를 요청할 수 있습니다. 요청은 <a href="${url('/contact/')}">문의 페이지</a>의 연락처로 해 주세요.</p>
<h2>8. 개인정보 보호책임자</h2>
<p>${esc(config.operator)}${config.contactEmail ? ` (<a href="mailto:${esc(config.contactEmail)}">${esc(config.contactEmail)}</a>)` : ''}</p>
<h2>9. 방침의 변경</h2>
<p>이 방침이 바뀌면 이 페이지에 고지합니다.</p>
<p>시행일: ${today}</p>`
  },
  {
    slug: 'terms', title: '이용약관',
    desc: '일한만큼 서비스 이용 조건과 계산 결과에 대한 책임 범위 안내입니다.',
    html: ({ config, esc, today }) => `
<h2>제1조 (목적)</h2>
<p>이 약관은 ${esc(config.name)}(이하 "사이트")이 제공하는 계산기와 정보 서비스의 이용 조건을 정합니다.</p>
<h2>제2조 (서비스 내용)</h2>
<p>사이트는 급여와 근로를 중심으로 금융, 부동산, 생활에 관한 계산 도구와 설명 글을 무료로 제공합니다. 서비스 내용은 예고 없이 추가, 변경, 중단될 수 있습니다.</p>
<h2>제3조 (계산 결과의 성격)</h2>
<ul>
<li>사이트의 계산 결과와 설명은 일반적인 정보 제공을 위한 참고 자료이며 세무, 법률, 노무, 금융, 의료에 관한 전문적인 자문이 아닙니다.</li>
<li>계산 결과는 공개된 법령과 요율을 바탕으로 한 추정치로, 실제 금액과 다를 수 있습니다.</li>
<li>이용자는 중요한 결정을 내리기 전에 관련 기관이나 전문가에게 확인해야 합니다.</li>
</ul>
<h2>제4조 (책임의 한계)</h2>
<p>사이트는 정확한 정보를 제공하기 위해 노력하지만 계산 결과의 정확성, 완전성, 최신성을 보증하지 않습니다. 이용자가 사이트의 정보를 믿고 한 행위로 생긴 손해에 대해 사이트는 고의 또는 중대한 과실이 없는 한 책임을 지지 않습니다.</p>
<h2>제5조 (지적재산권)</h2>
<p>사이트의 글, 디자인, 프로그램에 대한 권리는 사이트 운영자에게 있습니다. 개인적인 이용 범위를 넘어 무단으로 복제, 배포하거나 상업적으로 이용할 수 없습니다.</p>
<h2>제6조 (광고)</h2>
<p>사이트는 운영을 위해 광고를 게재합니다. 광고로 연결되는 외부 사이트의 내용과 거래는 해당 사업자의 책임입니다.</p>
<h2>제7조 (약관의 변경)</h2>
<p>약관이 바뀌면 이 페이지에 게시하며, 게시한 때부터 효력이 생깁니다.</p>
<p>시행일: ${today}</p>`
  },
  {
    slug: 'contact', title: '문의',
    desc: '일한만큼 계산기 오류 제보, 제휴와 기타 문의 방법을 안내합니다.',
    html: ({ config, esc, url }) => `
<p>계산 오류, 바뀐 제도 반영 요청, 새로 만들었으면 하는 계산기 제안, 광고와 제휴 문의를 받습니다.</p>
<h2>연락처</h2>
${config.contactEmail
    ? `<p>이메일: <a href="mailto:${esc(config.contactEmail)}">${esc(config.contactEmail)}</a></p><p>보통 영업일 기준 3일 안에 답변드립니다.</p>`
    : '<p>문의 이메일 주소를 준비하고 있습니다. 곧 이 페이지에 안내하겠습니다.</p>'}
<h2>오류를 제보할 때</h2>
<p>아래 내용을 함께 보내 주시면 더 빨리 확인할 수 있습니다.</p>
<ul>
<li>어떤 계산기인지 (알바 달력이라면 쓰는 기기와 브라우저)</li>
<li>입력한 값과 화면에 나온 결과</li>
<li>맞다고 생각하는 값과 그 근거(법령, 기관 안내 등)</li>
</ul>
<p>급여명세서나 공식 계산기 화면을 캡처해 보내 주셔도 됩니다. 이름, 주민등록번호, 회사명 같은 개인정보는 가리고 보내 주세요.</p>
<h2>제보를 받으면</h2>
<ul>
<li>보내 주신 값을 법령과 기관 자료로 다시 계산해 확인합니다.</li>
<li>사이트 계산이 틀렸다면 고치고, 같은 실수가 다시 생기지 않도록 자동 검사에 그 경우를 추가합니다.</li>
<li>고친 내용은 <a href="${url('/about/')}#basis">사이트 소개</a>의 "최근 바뀐 내용"에 적습니다.</li>
</ul>
<p>개별 사업장의 임금체불이나 해고처럼 법적 판단이 필요한 일은 답변드리기 어렵습니다. 고용노동부 고객상담센터(국번 없이 1350)나 노무사에게 상담해 주세요.</p>`
  }
];
