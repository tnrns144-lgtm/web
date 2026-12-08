# 계산마루 — 생활 계산기 모음

구글 애드센스 수익형 정적 사이트입니다. 계산기 20종과 안내 페이지 4종(소개·개인정보처리방침·이용약관·문의)을 빌드 스크립트 하나로 생성합니다. 외부 의존성이 없습니다.

## 사용법

```bash
npm run build   # dist/ 에 사이트 생성
npm test        # 계산 로직 테스트
npm run serve   # 빌드 후 로컬에서 미리보기
```

`dist/` 폴더를 Cloudflare Pages, Netlify, GitHub Pages 같은 정적 호스팅에 올리면 됩니다.
(빌드 명령 `node build.js`, 출력 폴더 `dist`)

## 도메인 구매·애드센스 승인 후 할 일

모두 `site.config.js` 한 파일에서 설정합니다.

| 항목 | 설정 | 효과 |
| --- | --- | --- |
| 도메인 | `siteUrl` | canonical, sitemap.xml, robots.txt, OG 태그 |
| 문의 이메일 | `contactEmail` | 문의·개인정보처리방침 페이지에 표시 (심사 전 필수) |
| 검색 등록 | `googleSiteVerification`, `naverSiteVerification` | 서치 콘솔·네이버 서치어드바이저 소유 확인 |
| 애드센스 | `adsense.client` | 광고 스크립트 삽입, `ads.txt` 자동 생성 |
| 광고 단위 | `adsense.slots` | 홈 양옆 세로 배너, 계산기 중간·맨 아래 배너 |
| 통계 | `ga4` | Google Analytics 4 |

## 구조

```
site.config.js          사이트 설정
build.js                정적 사이트 생성기
src/calculators.js      계산기별 입력 필드·설명 글·FAQ
src/pages.js            안내 페이지
src/assets/calc.js      계산 로직 (연도별 기준값 RATES 포함)
src/assets/app.js       계산기 화면 동작
src/assets/style.css    디자인
test/calc.test.js       계산 로직 테스트
```

## 매년 갱신할 값

`src/assets/calc.js` 맨 위 `RATES` 에 새 연도를 추가합니다(최저임금, 4대보험 요율, 국민연금 기준소득월액 상·하한, 구직급여 상한액).
`src/calculators.js` 의 `YEAR` 선택지와 설명 글의 표도 함께 고칩니다.

## 계산기 추가

1. `src/assets/calc.js` 에 `CALC['슬러그']` 함수 추가
2. `src/calculators.js` 에 같은 슬러그로 필드·글·FAQ 추가
3. `npm run build`
