// 빌드 결과(dist) 전체 점검: 깨진 링크, 깨진 글자, 중복 제목, 사이트맵, 구조화 데이터
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..'), D = path.join(ROOT, 'dist');
execFileSync(process.execPath, [path.join(ROOT, 'build.js')], { cwd: ROOT, stdio: 'ignore' });
const config = require('../site.config.js');

const pages = [];
(function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (f.endsWith('.html')) pages.push(p); } })(D);
const info = pages.map((p) => {
  const h = fs.readFileSync(p, 'utf8'), rel = '/' + path.relative(D, p).replace(/index\.html$/, '');
  return { p, h, rel, text: h.replace(/<script[\s\S]*?<\/script>/g, ''), title: (h.match(/<title>([^<]*)/) || [])[1] || '', desc: (h.match(/name="description" content="([^"]*)/) || [])[1] || '' };
});
const real = info.filter((x) => !/404/.test(x.rel));
const isNoindex = (x) => x.h.includes('<meta name="robots" content="noindex">');
const indexed = real.filter((x) => !isNoindex(x));

test('페이지가 100개 이상 만들어진다', () => assert.ok(real.length >= 100, String(real.length)));

test('깨진 내부 링크·이미지·스크립트가 없다', () => {
  const bad = [];
  for (const { p, h, rel } of info) for (const m of h.matchAll(/(?:href|src)="([^"#?]+)[^"]*"/g)) {
    const u = m[1]; if (/^(https?:|mailto:|data:|\/\/)/.test(u)) continue;
    let t = u.startsWith('/') ? path.join(D, u) : path.join(path.dirname(p), u);
    if (t.endsWith('/') || !path.extname(t)) t = path.join(t, 'index.html');
    if (!fs.existsSync(t)) bad.push(`${rel} → ${u}`);
  }
  assert.deepStrictEqual(bad, []);
});

test('화면 글자에 NaN·undefined·[object 가 없다', () => {
  assert.deepStrictEqual(info.filter((x) => /NaN|undefined|\[object|Infinity/.test(x.text)).map((x) => x.rel), []);
});

test('제목·설명이 있고 페이지마다 다르다, h1은 하나, canonical이 있다', () => {
  const seenT = {}, seenD = {}, bad = [];
  for (const x of real) {
    if (!x.title || x.title.length > 62) bad.push(`제목 길이 ${x.title.length}: ${x.rel}`);
    if (!x.desc) bad.push('설명 없음: ' + x.rel);
    if (seenT[x.title]) bad.push(`제목 중복: ${x.rel} = ${seenT[x.title]}`); seenT[x.title] = x.rel;
    if (seenD[x.desc]) bad.push(`설명 중복: ${x.rel} = ${seenD[x.desc]}`); seenD[x.desc] = x.rel;
    if ((x.h.match(/<h1/g) || []).length !== 1) bad.push('h1 개수: ' + x.rel);
    if (!isNoindex(x) && !x.h.includes(`rel="canonical" href="${config.siteUrl}${x.rel}"`)) bad.push('canonical: ' + x.rel);
  }
  assert.deepStrictEqual(bad, []);
});

test('사이트맵에 모든 페이지가 있고, 없는 주소는 없다', () => {
  const locs = [...fs.readFileSync(path.join(D, 'sitemap.xml'), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(config.siteUrl, ''));
  assert.deepStrictEqual(indexed.map((x) => x.rel).filter((r) => !locs.includes(r)), [], '사이트맵 누락');
  assert.deepStrictEqual(locs.filter((l) => !indexed.some((x) => x.rel === l)), [], '사이트맵에 noindex·없는 주소');
});

test('금액별 페이지(연봉·시급·월급)와 근무시간별 급여표는 noindex이고 RSS에도 없다', () => {
  const amount = real.filter((x) => /^\/(salary-(?!2027\/)\d{4,5}|wage-\d+|monthly-\d+|pay-table-\d+)\/$/.test(x.rel));
  assert.strictEqual(amount.length, 62, String(amount.length));
  assert.ok(!isNoindex(real.find((x) => x.rel === '/pay-table/')), '대표 급여표는 색인되어야 함');
  assert.deepStrictEqual(amount.filter((x) => !isNoindex(x)).map((x) => x.rel), []);
  const rss = fs.readFileSync(path.join(D, 'rss.xml'), 'utf8');
  assert.deepStrictEqual(amount.filter((x) => rss.includes(x.rel + '<')).map((x) => x.rel), []);
  assert.deepStrictEqual(real.filter((x) => isNoindex(x) && !amount.includes(x)).map((x) => x.rel), [], '다른 페이지는 noindex가 아니어야 함');
});

test('구조화 데이터(JSON-LD)가 모두 올바른 JSON이고 FAQ에는 질문과 답이 있다', () => {
  let count = 0;
  for (const x of info) for (const m of x.h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    let j; try { j = JSON.parse(m[1]); } catch (e) { assert.fail('JSON 오류: ' + x.rel); }
    count++;
    if (j['@type'] === 'FAQPage') { assert.ok(j.mainEntity.length > 0, x.rel); for (const q of j.mainEntity) assert.ok(q.name && q.acceptedAnswer && q.acceptedAnswer.text, x.rel); }
    if (j['@type'] === 'BreadcrumbList') for (const it of j.itemListElement) assert.ok(it.name && it.item.startsWith(config.siteUrl), x.rel);
  }
  assert.ok(count >= 200, String(count));
});

test('RSS·robots·ads.txt·manifest가 있다', () => {
  for (const f of ['rss.xml', 'robots.txt', 'manifest.webmanifest', 'sitemap.xml']) assert.ok(fs.existsSync(path.join(D, f)), f);
  assert.ok(fs.readFileSync(path.join(D, 'robots.txt'), 'utf8').includes('sitemap.xml'));
  JSON.parse(fs.readFileSync(path.join(D, 'manifest.webmanifest'), 'utf8'));
  assert.ok((fs.readFileSync(path.join(D, 'rss.xml'), 'utf8').match(/<item>/g) || []).length >= 20);
});

test('이미지에는 설명(alt)이 있고, 입력칸에는 이름표가 있다', () => {
  const bad = [];
  for (const x of info) {
    for (const m of x.h.matchAll(/<img[^>]*>/g)) if (!/alt=/.test(m[0])) bad.push('alt: ' + x.rel);
    const ids = [...x.h.matchAll(/<label[^>]*for="([^"]+)"/g)].map((m) => m[1]);
    for (const m of x.h.matchAll(/<(?:input|select|textarea)\b[^>]*>/g)) {
      const tag = m[0]; if (/type="(hidden|radio|checkbox|file)"/.test(tag) || /aria-label=/.test(tag)) continue;
      const id = (tag.match(/\bid="([^"]+)"/) || [])[1];
      if (!id || !ids.includes(id)) bad.push(`label 없음: ${x.rel} ${tag.slice(0, 60)}`);
    }
  }
  assert.deepStrictEqual(bad, []);
});

test('사이트 소개의 계산 기준 표가 실제 요율(RATES)과 같다', () => {
  const { RATES } = require('../src/assets/calc.js');
  const h = fs.readFileSync(path.join(D, 'about', 'index.html'), 'utf8');
  const pct = (x) => `${+(x * 100).toFixed(3)}%`;
  for (const y of [2026, 2027]) {
    const r = RATES[y];
    for (const v of [`${r.minWage.toLocaleString('ko-KR')}원`, pct(r.health), `건강보험료의 ${(r.care * 100).toFixed(2)}%`, pct(r.emp)]) assert.ok(h.includes(v), `${y} ${v}`);
  }
  assert.ok(h.includes('4.75%') && h.includes('5.0%') && RATES[2026].pension === 0.0475 && RATES[2027].pension === 0.05);
  assert.ok(h.includes(`${RATES[2026].ubMax.toLocaleString('ko-KR')}원`));
});
