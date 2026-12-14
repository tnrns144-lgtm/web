// 사이트 전역 설정 — 도메인 구매·애드센스 승인 후 이 파일만 고치고 `npm run build` 하면 됩니다.
module.exports = {
  name: '일한만큼',
  tagline: '급여·근로 계산기',
  description: '연봉 실수령액, 주휴수당, 퇴직금, 실업급여, 연차를 2026·2027년 기준으로 계산합니다. 일하는 사람이 알아야 할 급여 제도도 쉽게 정리했습니다.',

  // 도메인 구매 후 실제 주소로 교체 (끝에 / 없이). canonical, sitemap, OG 태그에 쓰입니다.
  siteUrl: 'https://ilhanmankeum.com',
  // 하위 경로에 올릴 때만 사용 (예: GitHub Pages 프로젝트 사이트라면 '/web')
  basePath: '',

  // 문의 페이지에 노출할 이메일. 비워 두면 "준비 중"으로 표시됩니다. (애드센스 심사 전 꼭 입력)
  contactEmail: 'hagomstudio.support@gmail.com',
  operator: '일한만큼 운영자',

  // 검색엔진 소유 확인 메타 태그 값 (content 값만 입력)
  googleSiteVerification: '',
  naverSiteVerification: 'f99259fe8b5dd834ee83e4e0949ff412b09a7e40',

  // Google Analytics 4 측정 ID (예: 'G-XXXXXXXXXX'). 비워 두면 삽입하지 않습니다.
  ga4: '',

  adsense: {
    // 애드센스 게시자 ID (예: 'ca-pub-1234567890123456'). 입력하면 광고 스크립트와 ads.txt가 생성됩니다.
    client: 'ca-pub-6406718092260132',
    // 광고 단위 슬롯 ID. 비워 두면 해당 위치에 수동 광고를 넣지 않습니다 (자동 광고만 사용).
    slots: {
      homeLeft: '',   // 홈 왼쪽 세로 배너 (160×600, 화면 폭 1440px 이상에서만 표시)
      homeRight: '',  // 홈 오른쪽 세로 배너 (160×600, 화면 폭 1440px 이상에서만 표시)
      homeList: '',   // 홈 목록 사이 가로 배너 (양옆 배너가 안 보이는 좁은 화면·모바일용)
      calcMiddle: '', // 계산기 페이지 중간 (계산기와 설명 글 사이)
      calcEnd: ''     // 계산기 페이지 맨 아래
    }
  }
};
