/* 홈 화면 알바 달력 예시 — 빌드와 브라우저가 같은 계산을 쓴다 (하루 4시간 · 평일 근무) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ILHAN_DEMO = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  return function (y, m, wages) {
    var years = Object.keys(wages).map(Number).sort();
    var wage = wages[y] || wages[y < years[0] ? years[0] : years[years.length - 1]];
    var last = new Date(y, m + 1, 0).getDate(), lead = new Date(y, m, 1).getDay();
    var cells = ['일', '월', '화', '수', '목', '금', '토'].map(function (d, i) { return '<b' + (i === 0 ? ' class="sun"' : i === 6 ? ' class="sat"' : '') + '>' + d + '</b>'; }).join('');
    for (var i = 0; i < lead; i++) cells += '<i></i>';
    var days = 0, holH = 0, weekH = 0;
    for (var d = 1; d <= last; d++) {
      var dow = new Date(y, m, d).getDay(), work = dow >= 1 && dow <= 5;
      if (work) { days++; weekH += 4; }
      cells += '<span' + (work ? ' class="on"' : '') + '>' + d + '</span>';
      // 알바 달력과 같은 기준: 일~토 한 주에 15시간 이상이면 주휴, 토요일이 든 달에 반영
      if (dow === 6) { if (weekH >= 15) holH += Math.min(weekH / 40 * 8, 8); weekH = 0; }
    }
    var w = function (n) { return Math.round(n).toLocaleString('ko-KR') + '원'; };
    var base = wage * days * 4, hol = wage * holH;
    return { memo: [y + '년 최저시급', w(wage)], month: y + '년 ' + (m + 1) + '월', cells: cells, total: w(base + hol),
      rows: [['근무시간', days * 4 + '시간'], ['시급', w(wage)], ['기본급', w(base)], ['주휴수당', w(hol)]] };
  };
});
