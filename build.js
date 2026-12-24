#!/usr/bin/env node
// 정적 사이트 생성기 (의존성 없음). 실행: node build.js → dist/ 에 결과물 생성
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('./site.config.js');
const { categories, calculators } = require('./src/calculators.js');
const salaryPages = require('./src/salarypages.js');
const wagePages = require('./src/wagepages.js');
// 금액별 페이지(연봉·시급·월급)는 숫자만 다른 같은 틀이라 검색·애드센스 심사에서 '가치가 별로 없는 콘텐츠'로 보일 수 있어 noindex 처리하고 사이트맵·RSS에서 뺍니다.
// 근무시간별 급여표(주 10~40시간 7쪽)도 같은 이유로 noindex. 대표 급여표(/pay-table/)는 그대로 색인합니다.
const payTables = require('./src/paytables.js');
for (const p of [...salaryPages, ...wagePages, ...payTables.filter((t) => /^pay-table-\d+$/.test(t.slug))]) p.noindex = true;
const staticPages = [...require('./src/pages.js'), ...require('./src/guides.js'), ...payTables, ...salaryPages, ...wagePages];
const calcApi = require('./src/assets/calc.js');
const { CALC } = calcApi;
const CALC_RATES = calcApi.RATES;

const ROOT = __dirname;
const OUT = path.join(ROOT, 'dist');
const BASE = (config.basePath || '').replace(/\/$/, '');
const SITE = config.siteUrl.replace(/\/$/, '') + BASE;
const TODAY = new Date().toISOString().slice(0, 10);
const ADS = config.adsense || {};
const SLOTS = ADS.slots || {};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const url = (p) => BASE + p;
const abs = (p) => SITE + p;
const catOf = (id) => categories.find((c) => c.id === id);
// 제목·설명을 계산 결과로 만드는 페이지는 여기서 문자열로 확정한다
for (const p of staticPages) for (const k of ['title', 'desc', 'faq']) if (typeof p[k] === 'function') p[k] = p[k]({ calc: calcApi });
const guides = staticPages.filter((p) => p.guide);

function write(rel, content) {
  const file = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

// ── 자산 복사 + 캐시 무효화용 해시 ──
fs.rmSync(OUT, { recursive: true, force: true });
const assetVer = {};
for (const name of fs.readdirSync(path.join(ROOT, 'src/assets'))) {
  const buf = fs.readFileSync(path.join(ROOT, 'src/assets', name));
  assetVer[name] = crypto.createHash('md5').update(buf).digest('hex').slice(0, 8);
  write('assets/' + name, buf);
}
const asset = (name) => url('/assets/' + name) + '?v=' + assetVer[name];

// ── 광고 ──
// AD_PREVIEW=1 node build.js 로 빌드하면 광고 자리에 표시용 상자가 들어갑니다 (배포용 아님).
const AD_PREVIEW = !!process.env.AD_PREVIEW;
const AD_LABEL = { homeLeft: '홈 왼쪽 배너', homeRight: '홈 오른쪽 배너', homeList: '홈 목록 사이 (좁은 화면)', calcMiddle: '계산기 중간 배너', calcEnd: '계산기 맨 아래 배너' };
const adsOn = AD_PREVIEW || !!ADS.client;

function adIns(key, style, extra = '') {
  if (AD_PREVIEW) return `<div class="ad-preview" style="${style}">광고 · ${AD_LABEL[key]}</div>`;
  if (!ADS.client || !SLOTS[key]) return '';
  return `<ins class="adsbygoogle" style="${style}" data-ad-client="${esc(ADS.client)}" data-ad-slot="${esc(SLOTS[key])}"${extra}></ins>`;
}
// 본문 폭에 맞춰 크기가 정해지는 가로 배너
function adSlot(key, cls = '') {
  const ins = adIns(key, 'display:block', ' data-ad-format="auto" data-full-width-responsive="true"');
  return ins ? `<div class="ad${cls ? ' ' + cls : ''}" aria-label="광고">${ins}</div>` : '';
}
// 홈 양옆 세로 배너 (160×600, 넓은 화면에서만 보임)
function adRail(key, side) {
  const ins = adIns(key, 'display:inline-block;width:160px;height:600px');
  return `<aside class="rail rail-${side}"${ins ? ' aria-label="광고"' : ''}>${ins}</aside>`;
}
// 화면에 보이는 광고 단위만 요청 (숨겨진 단위를 요청하면 오류가 나므로)
const AD_PUSH = ADS.client ? `<script>document.querySelectorAll('ins.adsbygoogle').forEach(function(e){if(e.offsetWidth>0)(window.adsbygoogle=window.adsbygoogle||[]).push({})});</script>` : '';

// ── 공통 레이아웃 ──
function layout({ pathName, title, desc, body, jsonld = [], scripts = '', noindex = false }) {
  const canonical = abs(pathName);
  const fullTitle = pathName === '/' ? title : `${title} | ${config.name}`;
  const head = [
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${esc(fullTitle)}</title>`,
    `<meta name="description" content="${esc(desc)}">`,
    noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${esc(canonical)}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="${esc(config.name)}">`,
    `<meta property="og:title" content="${esc(fullTitle)}">`,
    `<meta property="og:description" content="${esc(desc)}">`,
    `<meta property="og:url" content="${esc(canonical)}">`,
    `<meta property="og:locale" content="ko_KR">`,
    `<meta property="og:image" content="${esc(abs('/assets/og.png'))}">`,
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    '<meta name="twitter:card" content="summary_large_image">',
    `<meta name="theme-color" content="#eceae4">`,
    config.googleSiteVerification ? `<meta name="google-site-verification" content="${esc(config.googleSiteVerification)}">` : '',
    config.naverSiteVerification ? `<meta name="naver-site-verification" content="${esc(config.naverSiteVerification)}">` : '',
    `<link rel="icon" href="${url('/favicon.svg')}" type="image/svg+xml">`,
    `<link rel="manifest" href="${url('/manifest.webmanifest')}">`,
    `<link rel="alternate" type="application/rss+xml" title="${esc(config.name)}" href="${url('/rss.xml')}">`,
    `<link rel="apple-touch-icon" href="${url('/assets/icon-180.png')}">`,
    `<meta name="apple-mobile-web-app-title" content="${esc(config.name)}">`,
    '<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>',
    '<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">',
    `<link rel="stylesheet" href="${asset('style.css')}">`,
    ...jsonld.map((j) => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`),
    ADS.client ? `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${esc(ADS.client)}" crossorigin="anonymous"></script>` : '',
    config.ga4 ? `<script async src="https://www.googletagmanager.com/gtag/js?id=${esc(config.ga4)}"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${esc(config.ga4)}');</script>` : ''
  ].filter(Boolean).join('\n');

  const nav = `<a href="${url('/#pay')}">급여<span class="nav-wide">·세금</span></a><a href="${url('/#leave')}">퇴직<span class="nav-wide">·휴가</span></a><a href="${url('/#guide')}">읽을거리</a><a href="${url('/work-log/')}"><span class="nav-wide">알바 </span>달력</a><a class="nav-wide" href="${url('/#finance')}">생활 계산</a>`;
  const footCols = categories.map((c) => `<div><p class="foot-h">${esc(c.name)}</p><ul>${calculators.filter((k) => k.cat === c.id).map((k) => `<li><a href="${url('/' + k.slug + '/')}">${esc(k.name)}</a></li>`).join('')}</ul></div>`).join('');

  return `<!doctype html>
<html lang="ko">
<head>
${head}
</head>
<body>
<a class="skip" href="#main">본문으로 건너뛰기</a>
<header class="top">
  <div class="wrap top-in">
    <a class="brand" href="${url('/')}"><svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#3d5a73"/><path d="M9.5 12.5h13M9.5 19.5h13" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg><span>${esc(config.name)}</span></a>
    <nav class="top-nav" aria-label="계산기 분류">${nav}</nav>
  </div>
</header>
<main id="main">
${body}
</main>
<footer class="foot">
  <div class="wrap">
    <nav class="foot-cols" aria-label="전체 계산기">${footCols}</nav>
    <div class="foot-guides"><p class="foot-h">읽을거리</p><ul><li><a href="${url('/work-log/')}">알바 달력</a></li>${guides.map((g) => `<li><a href="${url('/' + g.slug + '/')}">${esc(g.short)}</a></li>`).join('')}</ul></div>
    <p class="foot-note">계산 결과는 참고용 추정치이며 법적 효력이 없습니다. 세금, 급여, 계약처럼 중요한 결정은 관련 기관이나 전문가에게 확인하세요.</p>
    <div class="foot-bottom">
      <span>© ${new Date().getFullYear()} ${esc(config.name)}</span>
      <a href="${url('/about/')}">사이트 소개</a>
      <a href="${url('/privacy/')}">개인정보처리방침</a>
      <a href="${url('/terms/')}">이용약관</a>
      <a href="${url('/contact/')}">문의</a>
    </div>
  </div>
</footer>
${scripts}
${AD_PUSH}
</body>
</html>
`;
}

// ── 입력 필드 렌더링 ──
function options(opts, value) {
  return opts.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(value) ? ' selected' : ''}>${esc(l)}</option>`).join('');
}

function field(f) {
  const id = 'f-' + f.id;
  const show = f.showIf ? ` data-show-field="${esc(f.showIf[0])}" data-show-value="${esc(f.showIf[1])}"` : '';
  const hint = f.hint ? `<p class="hint" id="${id}-hint">${esc(f.hint)}</p>` : '';
  const describe = f.hint ? ` aria-describedby="${id}-hint"` : '';
  let control;
  switch (f.type) {
    case 'money':
      control = `<div class="input"><input id="${id}" name="${f.id}" type="text" inputmode="numeric" autocomplete="off" data-type="money" value="${Number(f.value).toLocaleString('ko-KR')}"${describe}><span class="unit">원</span></div><p class="kor" data-kor-for="${f.id}"></p>`;
      break;
    case 'number': {
      const attrs = ['min', 'max', 'step'].filter((k) => f[k] !== undefined).map((k) => ` ${k}="${f[k]}"`).join('');
      const pair = f.pair ? `<select name="${f.pair.id}" aria-label="${esc(f.label)} 단위">${options(f.pair.options, f.pair.value)}</select>` : '';
      control = `<div class="input${f.pair ? ' has-pair' : ''}"><input id="${id}" name="${f.id}" type="number" inputmode="decimal" value="${f.value}"${attrs}${describe}>${f.unit ? `<span class="unit">${esc(f.unit)}</span>` : ''}${pair}</div>`;
      break;
    }
    case 'select':
      control = `<div class="input"><select id="${id}" name="${f.id}"${describe}>${options(f.options, f.value)}</select></div>`;
      break;
    case 'seg':
      return `<fieldset class="field"${show}><legend>${esc(f.label)}</legend><div class="seg">${f.options.map(([v, l]) => `<label><input type="radio" name="${f.id}" value="${esc(v)}"${v === f.value ? ' checked' : ''}><span>${esc(l)}</span></label>`).join('')}</div>${hint}</fieldset>`;
    case 'date':
      control = `<div class="input"><input id="${id}" name="${f.id}" type="date" data-default="${esc(f.value)}" min="1900-01-01" max="2200-12-31"${describe}></div>`;
      break;
    case 'textarea':
      control = `<textarea id="${id}" name="${f.id}" rows="12" placeholder="${esc(f.placeholder || '')}"${describe}></textarea>`;
      break;
  }
  return `<div class="field"${show}><label for="${id}">${esc(f.label)}</label>${control}${hint}</div>`;
}

// ── 계산기 페이지 ──
const WL_PROMO = `<p class="wl-promo"><span><strong>매달 다시 계산하지 마세요.</strong> 알바 달력에 일한 날을 찍어 두면 주휴수당과 월급이 자동으로 계산됩니다. 가입·설치 없이 씁니다.</span><a href="${url('/work-log/')}">알바 달력 열기 →</a></p>`;

function calcPage(c) {
  const cat = catOf(c.cat);
  const pathName = `/${c.slug}/`;
  const related = calculators.filter((k) => k.cat === c.cat && k.slug !== c.slug);
  const others = calculators.filter((k) => k.cat !== c.cat).slice(0, Math.max(0, 6 - related.length));
  const body = `
<div class="wrap page">
  <nav class="crumb" aria-label="현재 위치"><a href="${url('/')}">홈</a><span aria-hidden="true">›</span><a href="${url('/#' + cat.id)}">${esc(cat.name)}</a><span aria-hidden="true">›</span><span>${esc(c.name)}</span></nav>
  <h1>${esc(c.name)}</h1>
  <p class="lead">${esc(c.intro)}</p>

  <div class="calc${c.wide ? ' calc-wide' : ''}">
    <form class="panel" id="calc-form" data-slug="${c.slug}" autocomplete="off" novalidate>
      ${c.fields.map(field).join('\n      ')}
      <div class="form-actions"><button type="button" class="btn-ghost" id="reset">처음 값으로 되돌리기</button></div>
    </form>
    <section class="receipt" aria-label="계산 결과">
      <div class="receipt-paper">
        <div class="r-top"><span>계산서</span><span id="r-date"></span></div>
        <span class="stamp" aria-hidden="true">일한<br>만큼</span>
        <p class="r-name">${esc(c.short)}</p>
        <div id="r-body" aria-live="polite"><p class="r-empty">계산 결과가 여기에 표시됩니다.</p></div>
        <div class="r-actions"><button type="button" class="btn-ghost" id="copy">결과 복사하기</button><button type="button" class="btn-ghost" id="share">링크로 공유</button><span id="copied" role="status"></span></div>
      </div>
    </section>
  </div>
  <div id="r-table"></div>
  ${['pay', 'leave'].includes(c.cat) ? WL_PROMO : ''}
  ${['salary', 'salary-2027', 'salary-reverse', 'salary-compare'].includes(c.slug) ? `<section class="sal-links"><h2>연봉별 실수령액 바로 보기</h2><ul class="hours-links">${salaryPages.LIST.map((m) => `<li><a href="${url('/' + salaryPages.slugOf(m) + '/')}">연봉 ${salaryPages.nameOf(m)}</a></li>`).join('')}<li><a href="${url('/salary-table/')}">전체 표</a></li></ul></section>` : ''}
  ${c.slug === 'salary' ? `<section class="sal-links"><h2>월급별 실수령액 바로 보기</h2><ul class="hours-links">${wagePages.MONTHS.map((m) => `<li><a href="${url('/' + wagePages.monSlug(m) + '/')}">월급 ${m}만</a></li>`).join('')}</ul></section>` : ''}
  ${['hourly-wage', 'weekly-holiday-pay', 'pay-check'].includes(c.slug) ? `<section class="sal-links"><h2>시급별 월급 바로 보기</h2><ul class="hours-links">${wagePages.WAGES.map((x) => `<li><a href="${url('/' + wagePages.wageSlug(x) + '/')}">시급 ${x.toLocaleString('ko-KR')}원</a></li>`).join('')}<li><a href="${url('/pay-table/')}">근무시간별 급여표</a></li></ul></section>` : ''}
  ${adSlot('calcMiddle')}

  <article class="prose">
    ${c.article.trim()}
    <h2>자주 묻는 질문</h2>
    <dl class="faq">
      ${c.faq.map(([q, a]) => `<div><dt>${esc(q)}</dt><dd>${esc(a)}</dd></div>`).join('\n      ')}
    </dl>
    ${['pay', 'leave'].includes(c.cat) ? `<p class="basis">계산에 쓴 요율과 확인 방법은 <a href="${url('/about/')}#basis">계산 기준</a>에 정리했습니다. 금액이 급여명세서나 기관 안내와 다른가요? <a href="${url('/contact/')}">알려 주세요</a>. 확인하고 고치겠습니다.</p>` : ''}
  </article>

  <section class="related">
    <h2>함께 쓰기 좋은 계산기</h2>
    <ul class="link-list">
      ${[...related, ...others].map((k) => `<li><a href="${url('/' + k.slug + '/')}"><strong>${esc(k.name)}</strong><span>${esc(k.intro)}</span></a></li>`).join('\n      ')}
    </ul>
  </section>
  ${adSlot('calcEnd')}
</div>`;

  const jsonld = [
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: '홈', item: abs('/') },
      { '@type': 'ListItem', position: 2, name: cat.name, item: abs('/#' + cat.id) },
      { '@type': 'ListItem', position: 3, name: c.name, item: abs(pathName) }
    ] },
    { '@context': 'https://schema.org', '@type': 'WebApplication', name: c.name, url: abs(pathName), description: c.desc, applicationCategory: 'UtilitiesApplication', operatingSystem: 'All', inLanguage: 'ko', offers: { '@type': 'Offer', price: '0', priceCurrency: 'KRW' } },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: c.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }
  ];
  const scripts = `<script src="${asset('calc.js')}" defer></script>\n<script src="${asset('app.js')}" defer></script>`;
  return layout({ pathName, title: c.title, desc: c.desc, body, jsonld, scripts });
}

// ── 홈 ──
function homePage() {
  const popular = ['salary', 'weekly-holiday-pay', 'severance', 'unemployment-benefit', 'overtime-pay', 'freelance-tax'].map((s) => calculators.find((c) => c.slug === s));
  // 첫 화면 예시: 이번 달 평일마다 4시간 일한 경우
  const WAGES = Object.fromEntries(Object.keys(CALC_RATES).map((y) => [y, CALC_RATES[y].minWage]));
  const demoNow = new Date(TODAY);
  const demo = Object.assign({ label: '하루 4시간 · 주 5일' }, require('./src/assets/demo.js')(demoNow.getFullYear(), demoNow.getMonth(), WAGES));
  const sections = categories.map((cat, i) => i >= 2 ? `
  <section class="cat cat-mini" id="${cat.id}">
    <h2>${esc(cat.name)}</h2>
    <ul class="mini-list">
      ${calculators.filter((c) => c.cat === cat.id).map((c) => `<li data-k="${esc((c.name + ' ' + c.short + ' ' + c.intro).toLowerCase())}"><a href="${url('/' + c.slug + '/')}" title="${esc(c.intro)}">${esc(c.name)}</a></li>`).join('\n      ')}
    </ul>
  </section>` : `
  <section class="cat" id="${cat.id}">
    <div class="cat-head"><h2>${esc(cat.name)}</h2><p>${esc(cat.desc)}</p></div>
    <ul class="link-list">
      ${calculators.filter((c) => c.cat === cat.id).map((c) => `<li data-k="${esc((c.name + ' ' + c.short + ' ' + c.intro).toLowerCase())}"><a href="${url('/' + c.slug + '/')}"><strong>${esc(c.name)}</strong><span>${esc(c.intro)}</span></a></li>`).join('\n      ')}
    </ul>
  </section>${i === 0 ? adSlot('homeList', 'ad-narrow') : ''}`);

  const body = `
<div class="hero">
  <div class="wrap hero-in">
    <div class="hero-text">
      <h1>일한 만큼 받고 있는지<br>숫자로 확인하세요.</h1>
      <p class="lead">일한 날을 기록하면 주휴수당과 월급이 자동으로 계산됩니다. 가입·설치 없이 바로 쓰고, 실수령액·퇴직금·실업급여 계산기도 함께 있습니다.</p>
      <div class="cta-row"><a class="check-cta" href="${url('/work-log/')}"><span><b>알바 달력 쓰기</b><small>찍으면 주휴수당·월급 자동 계산</small></span><i aria-hidden="true">→</i></a><a class="check-cta is-line" href="${url('/pay-check/')}"><span><b>내 급여 점검하기</b><small>덜 받은 돈이 있는지 바로 확인</small></span><i aria-hidden="true">→</i></a></div>
      <form class="search" role="search" onsubmit="return false">
        <label class="sr" for="q">계산기 검색</label>
        <input id="q" type="search" placeholder="계산기 검색 (주휴수당, 퇴직금, 연차)" autocomplete="off">
      </form>
      <p class="chips"><span class="sr">많이 찾는 계산기</span>${popular.map((c) => `<a href="${url('/' + c.slug + '/')}">${esc(c.short)}</a>`).join('')}</p>
    </div>
    <a class="hero-receipt" id="demo" data-wages='${JSON.stringify(WAGES)}' href="${url('/work-log/')}" aria-label="알바 달력 예시: ${demo.label}, 예상 급여 ${demo.total}. 내 근무 기록하기">
      <div class="receipt-paper">
        <div class="r-top"><span>알바 달력 예시</span><span>${demo.label}</span></div>
        <span class="stamp" aria-hidden="true">일한<br>만큼</span>
        <p class="r-name" id="demo-month">${demo.month}</p>
        <div class="mini-cal" id="demo-cal" aria-hidden="true">${demo.cells}</div>
        <dl class="r-rows" id="demo-rows">${demo.rows.map(([l, v]) => `<div class="r-row"><dt>${l}</dt><dd>${v}</dd></div>`).join('')}</dl>
        <div class="r-total"><span class="r-total-label">이번 달 예상 급여</span><strong class="r-total-value" id="demo-total">${demo.total}</strong></div>
        <p class="hero-receipt-cta">내 근무 기록하기</p>
      </div>
      <span class="memo" id="demo-memo" aria-hidden="true">${demo.memo[0]}<b>${demo.memo[1]}</b></span>
    </a>
  </div>
</div>
<div class="${adsOn ? 'home-grid' : ''}">
  ${adsOn ? adRail('homeLeft', 'l') : ''}
  <div class="wrap page">
    <p class="no-result" id="no-result" hidden>찾는 계산기가 없습니다. 다른 낱말로 검색하거나 아래 목록에서 골라 보세요.</p>
    <section class="cat" id="situation"><div class="cat-head"><h2>상황별로 한 번에</h2><p>여러 계산기를 돌아다니지 않아도 됩니다</p></div><ul class="sit-list">${[
      ['work-log', '알바 근무를 기록할 때', '달력에 찍으면 주휴수당·월급 자동 계산'],
      ['quit-all', '퇴사할 때', '퇴직금·연차수당·실업급여를 한 번에'],
      ['baby-all', '아이가 생겼을 때', '출산휴가·육아휴직 급여 총액'],
      ['pay-check', '급여가 맞는지 궁금할 때', '덜 받은 돈이 있는지 점검'],
      ['pay-table', '알바를 구할 때', '근무시간별 월급 한눈에'],
      ['salary-compare', '연봉 협상·이직할 때', '오르면 실수령액이 얼마나 느는지']
    ].map(([s, t, d]) => `<li data-k="${esc(t + ' ' + d)}"><a href="${url('/' + s + '/')}"><strong>${esc(t)}</strong><span>${esc(d)}</span></a></li>`).join('')}</ul></section>
    <section class="cat" id="top">
      <div class="cat-head"><h2>많이 찾는 계산기</h2><p>가장 자주 쓰는 여섯 가지</p></div>
      <ul class="link-list">
        ${['salary', 'weekly-holiday-pay', 'severance', 'unemployment-benefit', 'hourly-wage', 'annual-leave'].map((sl) => calculators.find((c) => c.slug === sl)).map((c) => `<li data-k="${esc((c.name + ' ' + c.short + ' ' + c.intro).toLowerCase())}"><a href="${url('/' + c.slug + '/')}"><strong>${esc(c.name)}</strong><span>${esc(c.intro)}</span></a></li>`).join('\n        ')}
      </ul>
      <p class="more-btn-row"><button type="button" class="more-btn" id="more-btn" aria-expanded="false" aria-controls="more-calcs">급여·퇴직 계산기 전체 보기 (${calculators.filter((c) => c.cat === 'pay' || c.cat === 'leave').length}개)</button></p>
    </section>
    <div id="more-calcs" class="more-calcs">
    ${sections.slice(0, 2).join('\n')}
    </div>
    ${guides.length ? `<section class="cat" id="guide"><div class="cat-head"><h2>읽을거리</h2><p>헷갈리는 제도를 조건과 숫자로 정리한 글</p></div><ul class="read-list">${guides.map((g) => `<li data-k="${esc((g.title + ' ' + g.short + ' ' + g.intro).toLowerCase())}"><a href="${url('/' + g.slug + '/')}"><strong>${esc(g.short)}</strong><span>${esc(g.intro)}</span></a></li>`).join('')}</ul></section>` : ''}
    <p class="more-head">급여 말고도 자주 쓰는 계산</p>
    ${sections.slice(2).join('\n')}
  </div>
  ${adsOn ? adRail('homeRight', 'r') : ''}
</div>`;
  const jsonld = [
    { '@context': 'https://schema.org', '@type': 'WebSite', name: config.name, alternateName: `${config.name} ${config.tagline}`, url: abs('/'), description: config.description, inLanguage: 'ko' },
    { '@context': 'https://schema.org', '@type': 'ItemList', itemListElement: calculators.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, url: abs('/' + c.slug + '/') })) }
  ];
  const scripts = `<script src="${asset('demo.js')}" defer></script>\n<script src="${asset('home.js')}" defer></script>`;
  return layout({ pathName: '/', title: `${config.name} - ${config.tagline} | 연봉 실수령액·주휴수당·퇴직금·실업급여`, desc: config.description, body, jsonld, scripts });
}

// ── 안내 페이지 ──
function infoPage(p) {
  const ctx = { config, calculators, categories, url, esc, today: TODAY, calc: calcApi };
  const pathName = `/${p.slug}/`, h1 = p.h1 || p.title, isArticle = p.guide || p.parent;
  const crumbs = [['홈', '/'], ...(p.parent ? [[p.parent[0], `/${p.parent[1]}/`]] : []), [h1, pathName]];
  const body = `
<div class="wrap page">
  <nav class="crumb" aria-label="현재 위치">${crumbs.map(([n, u], i) => i < crumbs.length - 1 ? `<a href="${url(u)}">${esc(n)}</a><span aria-hidden="true">›</span>` : `<span>${esc(n)}</span>`).join('')}</nav>
  <h1>${esc(h1)}</h1>
  <article class="prose">${p.html(ctx).trim()}</article>
  ${p.guide || /^pay-table/.test(p.slug) ? WL_PROMO : ''}
  ${p.guide ? `${adSlot('calcMiddle')}<section class="related"><h2>다른 글</h2><ul class="read-list">${guides.filter((g) => g.slug !== p.slug).map((g) => `<li><a href="${url('/' + g.slug + '/')}"><strong>${esc(g.short)}</strong><span>${esc(g.intro)}</span></a></li>`).join('')}</ul><p class="related-calcs">계산기 바로가기 ${calculators.filter((c) => c.cat === 'pay' || c.cat === 'leave').map((c) => `<a href="${url('/' + c.slug + '/')}">${esc(c.short || c.name)}</a>`).join('')}</p></section>` : ''}
</div>`;
  const jsonld = [
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: crumbs.map(([n, u], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: abs(u) })) }
  ];
  if (isArticle) jsonld.push({ '@context': 'https://schema.org', '@type': 'Article', headline: p.title, description: p.desc, inLanguage: 'ko', mainEntityOfPage: abs(pathName), dateModified: TODAY, image: abs('/assets/og.png'), author: { '@type': 'Organization', name: config.name, url: abs('/') }, publisher: { '@type': 'Organization', name: config.name, url: abs('/') } });
  if (p.faq) jsonld.push({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: p.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });
  return layout({ pathName, title: p.title, desc: p.desc, body, jsonld, noindex: !!p.noindex });
}

// ── 알바 달력 ──
function workLogPage() {
  const title = '알바 달력 - 근무시간 기록하고 주휴수당·월급 자동 계산';
  const desc = '달력에 일한 날과 시간을 기록하면 이번 주 주휴수당과 이번 달 예상 급여를 자동으로 계산합니다. 가입·설치 없이 쓰고, 기록은 내 기기에만 저장됩니다.';
  const body = `
<div class="wrap page">
  <nav class="crumb" aria-label="현재 위치"><a href="${url('/')}">홈</a><span aria-hidden="true">›</span><span>알바 달력</span></nav>
  <h1>알바 달력</h1>
  <p class="lead">일한 날과 시간을 기록하면 주휴수당과 이번 달 예상 급여를 자동으로 계산합니다.</p>
  <p class="wl-warn" id="wl-storage" hidden>이 브라우저는 저장이 막혀 있어 창을 닫으면 기록이 사라집니다. 시크릿 모드라면 일반 창에서 열어 주세요.</p>

  <div class="calc" id="wl">
    <div class="panel">
      <div class="field">
        <label for="wl-wage">시급</label>
        <div class="input"><input id="wl-wage" type="text" inputmode="numeric" data-type="money" autocomplete="off"><span class="unit">원</span></div>
      </div>
      <fieldset class="field wl-tax">
        <legend>세금·보험 떼는 방식</legend>
        <div class="seg">${[['ins', '4대보험 전부'], ['emp', '고용보험만'], ['f33', '3.3%'], ['none', '떼지 않음']].map(([v, t]) => `<label><input type="radio" name="wl-tax" value="${v}"${v === 'ins' ? ' checked' : ''}><span>${t}</span></label>`).join('')}</div>
        <p class="hint">급여명세서나 계약서에서 확인하세요. 세후 금액 계산에만 씁니다.</p>
      </fieldset>
      <div class="wl-nav">
        <button type="button" class="wl-arrow" id="wl-prev" aria-label="이전 달">‹</button>
        <strong id="wl-month" aria-live="polite"></strong>
        <button type="button" class="wl-arrow" id="wl-next" aria-label="다음 달">›</button>
        <button type="button" class="btn-ghost" id="wl-today">오늘</button>
      </div>
      <div class="wl-grid" id="wl-grid"></div>
      <div class="wl-edit" id="wl-edit">
        <p class="wl-edit-head"><strong id="wl-sel"></strong><span id="wl-state"></span></p>
        <form class="wl-edit-row" id="wl-form" novalidate>
          <div class="input"><label class="sr" for="wl-hours">근무시간</label><input id="wl-hours" type="number" inputmode="decimal" min="0" max="24" step="0.5" placeholder="0" enterkeyhint="done"><span class="unit">시간</span></div>
          <button type="submit" class="wl-btn" id="wl-save">저장</button>
        </form>
        <p class="wl-quick"><span class="sr">빠른 입력</span>${[4, 5, 6, 8].map((h) => `<button type="button" data-quick="${h}">${h}시간</button>`).join('')}<button type="button" id="wl-absent">결근</button><button type="button" id="wl-clear">지우기</button></p>
        <label class="wl-check"><input type="checkbox" id="wl-holwork"><span>휴일근로 수당 적용 (1.5배)</span></label>
        <p class="hint" id="wl-holhint"></p>
        <label class="wl-check"><input type="checkbox" id="wl-otwork"><span>연장근로 수당 적용 (1.5배)</span></label>
        <div class="wl-night" id="wl-otbox" hidden><div class="input"><label class="sr" for="wl-othours">추가로 일한 시간</label><input id="wl-othours" type="number" inputmode="decimal" enterkeyhint="done" min="0" max="24" step="0.5" placeholder="0"><span class="unit">시간</span></div><p class="hint">위 근무시간과 별도로 더 일한 시간</p></div>
        <label class="wl-check"><input type="checkbox" id="wl-nightwork"><span>야간근로 수당 적용 (0.5배 가산)</span></label>
        <div class="wl-night" id="wl-nightbox" hidden><div class="input"><label class="sr" for="wl-nighthours">야간에 일한 시간</label><input id="wl-nighthours" type="number" inputmode="decimal" enterkeyhint="done" min="0" max="24" step="0.5" placeholder="0"><span class="unit">시간</span></div><p class="hint">이날 일한 시간(연장 포함) 중 밤 10시~오전 6시에 해당하는 시간</p></div>
      </div>
    </div>
    <section class="receipt" aria-label="이번 달 예상 급여">
      <div class="receipt-paper">
        <div class="r-top"><span>근무 기록</span><span id="wl-r-month"></span></div>
        <span class="stamp" aria-hidden="true">일한<br>만큼</span>
        <p class="r-name">이번 달 예상 급여</p>
        <div id="wl-r-body" aria-live="polite"></div>
        <div class="field wl-got">
          <label for="wl-got">실제 통장에 들어온 돈 (선택)</label>
          <div class="input"><input id="wl-got" type="text" inputmode="numeric" data-type="money" autocomplete="off"><span class="unit">원</span></div>
          <p class="hint">세금·보험을 떼고 받은 금액을 넣으면 예상 실수령액과 비교합니다.</p>
        </div>
      </div>
    </section>
  </div>

  <article class="prose">
    <h2>주별 근무시간과 주휴수당</h2>
    <table class="wl-week-table"><thead><tr><th>주 (일~토)</th><th>근무시간</th><th>주휴수당</th></tr></thead><tbody id="wl-weeks"></tbody></table>

    <h2 id="connect">이 기록으로 바로 계산하기</h2>
    <p>기록한 시급과 근무시간이 계산기에 자동으로 채워집니다.</p>
    <ul class="wl-links" id="wl-links">${[
      ['pay-check', '내 급여 점검', '한 달 다 일하면 받아야 할 돈'],
      ['salary', '월급 실수령액', '세금·4대보험 떼고 받는 돈'],
      ['weekly-holiday-pay', '주휴수당', '주 평균 근무시간 기준'],
      ['hourly-wage', '시급 → 월급 환산', '한 달 꽉 채워 일하면'],
      ['overtime-pay', '연장·야간수당', '내 시급으로 가산수당'],
      ['freelance-tax', '3.3% 세금', '3.3% 떼는 계약이라면']
    ].map(([sl, t, d]) => `<li><a data-calc="${sl}" href="${url('/' + sl + '/')}"><strong>${t}</strong><span>${d}</span></a></li>`).join('')}</ul>
    <p class="hint" id="wl-links-note"></p>

    <h2 id="backup">기록 백업과 기기 옮기기</h2>
    <ul class="key">
      <li>기록은 <strong>지금 쓰는 기기의 이 브라우저</strong>에만 저장됩니다. 서버로 보내지 않습니다.</li>
      <li>브라우저 기록을 지우거나 기기를 바꾸면 사라지니, 가끔 백업해 두세요.</li>
    </ul>
    <p class="wl-actions">
      <button type="button" class="wl-btn" id="wl-export">백업 파일 저장</button>
      <button type="button" class="wl-btn is-line" id="wl-import">백업 파일 불러오기</button>
      <button type="button" class="wl-btn is-line" id="wl-link">링크로 다른 기기에 옮기기</button>
      <input type="file" id="wl-file" accept=".txt,text/plain" aria-label="백업 파일 선택" hidden>
    </p>
    <p class="wl-msg" id="wl-msg" role="status"></p>
    <p><button type="button" class="btn-ghost" id="wl-wipe">이 기기의 기록 모두 지우기</button></p>

    <details class="fold"><summary>홈 화면에 추가해 앱처럼 쓰기</summary>
    <ul>
      <li><strong>아이폰(사파리)</strong>: 아래 공유 버튼 → "홈 화면에 추가"</li>
      <li><strong>안드로이드(크롬)</strong>: 오른쪽 위 메뉴(⋮) → "홈 화면에 추가"</li>
    </ul>
    <p>아이폰 사파리는 오래 방문하지 않은 사이트의 기록을 지울 수 있습니다. 홈 화면에 추가해 두면 기록이 더 오래 유지됩니다.</p>
    </details>

    <details class="fold"><summary>계산 방법</summary>
    <ul>
      <li>기본급 = 시급 × 그 달에 기록한 근무시간</li>
      <li>주휴수당 = 한 주(달력 한 줄, 일~토) 근무시간이 15시간 이상이고 결근이 없으면, 근무시간 ÷ 40 × 8시간분 (최대 8시간)</li>
      <li>달이 바뀌는 주의 주휴수당은 그 주 토요일이 속한 달에 넣습니다.</li>
      <li>휴일근로 수당을 체크한 날은 8시간까지 시급의 50%, 8시간을 넘는 시간은 100%를 더합니다. 5인 미만 사업장은 가산이 없으니 체크하지 마세요.</li>
      <li>야간근로 수당을 체크한 날은 밤 10시~오전 6시에 일한 시간마다 시급의 50%를 더합니다. 5인 미만 사업장은 해당하지 않습니다.</li>
      <li>달력의 빨간 날은 2026~2027년 관공서 공휴일과 대체공휴일입니다. 5인 이상 사업장에서는 유급휴일입니다. 임시공휴일처럼 나중에 정해지는 날은 빠져 있을 수 있습니다.</li>
      <li>연장근로 수당을 체크한 날은 추가로 일한 시간을 따로 입력합니다. 그 시간은 시급의 1.5배로 계산하고, 주휴수당을 따지는 근무시간에는 넣지 않습니다. 5인 미만 사업장은 1배만 받으니 체크하지 말고 근무시간에 더해 주세요.</li>
      <li>세후 금액은 고른 방식에 따라 계산합니다. "4대보험 전부"는 국민연금·건강보험·장기요양·고용보험과 소득세(부양가족 1명 기준 추정), "고용보험만"은 고용보험 0.9%와 소득세, 3.3%는 소득세 3%와 지방소득세 0.3%를 뺍니다.</li>
      <li>부양가족이나 비과세 수당이 있다면 <a href="${url('/salary/')}">월급 실수령액 계산기</a>에서 더 정확히 계산할 수 있습니다.</li>
      <li>원래 주휴수당은 실제 일한 시간이 아니라 계약한 시간(소정근로시간) 기준입니다. 대타·추가 근무가 많았던 주는 실제와 다를 수 있습니다.</li>
    </ul>
    </details>

    <details class="fold"><summary>문제가 생겼다면</summary>
    <p>기록이 사라졌거나, 백업이 불러와지지 않거나, 계산이 실제 급여와 다르게 나오면 <a href="${url('/contact/')}">문의 페이지</a>로 알려 주세요. 쓰는 기기·브라우저와 어떤 상황이었는지 적어 주시면 확인해서 고치겠습니다. 근무 형태가 특수해서(교대근무, 일급제 등) 맞지 않는 경우도 알려 주시면 반영을 검토하겠습니다.</p>
    </details>

    <details class="fold"><summary>자주 묻는 질문</summary>
    <dl class="faq">
      <div><dt>회원가입이 필요한가요?</dt><dd>필요 없습니다. 기록은 내 기기에만 저장되고 서버로 보내지 않습니다.</dd></div>
      <div><dt>휴대폰에서 기록한 것을 PC에서 볼 수 있나요?</dt><dd>자동으로는 안 됩니다. "링크로 다른 기기에 옮기기"로 만든 링크를 PC에서 열거나, 백업 파일을 저장해 PC에서 불러오면 됩니다.</dd></div>
      <div><dt>결근은 왜 따로 표시하나요?</dt><dd>그 주에 결근이 있으면 주휴수당이 생기지 않기 때문입니다. 원래 쉬는 날은 비워 두고, 일하기로 한 날에 빠졌을 때만 결근으로 표시하세요.</dd></div>
    </dl>
    </details>
  </article>
</div>`;
  return layout({ pathName: '/work-log/', title, desc, body,
    jsonld: [{ '@context': 'https://schema.org', '@type': 'WebApplication', name: '알바 달력', url: abs('/work-log/'), applicationCategory: 'FinanceApplication', operatingSystem: 'Any', offers: { '@type': 'Offer', price: '0', priceCurrency: 'KRW' }, inLanguage: 'ko' }],
    scripts: `<script src="${asset('calc.js')}"></script><script src="${asset('worklog-core.js')}"></script><script src="${asset('worklog.js')}"></script>` });
}

// ── 출력 ──
write('index.html', homePage());
for (const c of calculators) write(`${c.slug}/index.html`, calcPage(c));
for (const p of staticPages) write(`${p.slug}/index.html`, infoPage(p));
write('work-log/index.html', workLogPage());

write('404.html', layout({
  pathName: '/404.html', title: '페이지를 찾을 수 없습니다', desc: '요청한 페이지를 찾을 수 없습니다.', noindex: true,
  body: `<div class="wrap page"><h1>페이지를 찾을 수 없습니다</h1><p class="lead">주소가 바뀌었거나 없는 페이지입니다. 아래에서 필요한 계산기를 골라 보세요.</p><ul class="link-list">${calculators.map((c) => `<li><a href="${url('/' + c.slug + '/')}"><strong>${esc(c.name)}</strong><span>${esc(c.intro)}</span></a></li>`).join('')}</ul></div>`
}));

const paths = ['/', ...calculators.map((c) => `/${c.slug}/`), ...staticPages.filter((p) => !p.noindex).map((p) => `/${p.slug}/`), '/work-log/'];
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map((p) => `  <url><loc>${esc(abs(p))}</loc><lastmod>${TODAY}</lastmod></url>`).join('\n')}\n</urlset>\n`);
write('manifest.webmanifest', JSON.stringify({ name: config.name + ' - ' + config.tagline, short_name: config.name, start_url: url('/work-log/'), scope: url('/'), display: 'standalone', background_color: '#eceae4', theme_color: '#3d5a73', lang: 'ko', icons: [{ src: url('/assets/icon-192.png'), sizes: '192x192', type: 'image/png' }, { src: url('/assets/icon-512.png'), sizes: '512x512', type: 'image/png', purpose: 'any maskable' }] }));
// 네이버 서치어드바이저 등 RSS 제출용
const rssItems = [...guides, ...staticPages.filter((p) => p.parent && !p.noindex)];
write('rss.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>${esc(config.name)}</title><link>${esc(abs('/'))}</link><description>${esc(config.description)}</description><language>ko</language>\n${rssItems.map((g) => `<item><title>${esc(g.title)}</title><link>${esc(abs('/' + g.slug + '/'))}</link><guid>${esc(abs('/' + g.slug + '/'))}</guid><description>${esc(g.desc)}</description><pubDate>${new Date(TODAY).toUTCString()}</pubDate></item>`).join('\n')}\n</channel></rss>\n`);
write('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${abs('/sitemap.xml')}\n`);
write('favicon.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#3d5a73"/><path d="M9.5 12.5h13M9.5 19.5h13" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg>\n');
if (ADS.client) write('ads.txt', `google.com, ${ADS.client.replace(/^ca-/, '')}, DIRECT, f08c47fec0942fa0\n`);

console.log(`빌드 완료: ${paths.length}개 페이지 → dist/  (siteUrl: ${SITE})`);
if (/example\.com/.test(SITE)) console.log('※ site.config.js 의 siteUrl 이 아직 example.com 입니다. 도메인 구매 후 바꿔 주세요.');
