/* 홈: 계산기 목록 검색 필터 */
(function () {
  'use strict';
  var q = document.getElementById('q');
  if (!q) return;
  var items = Array.prototype.slice.call(document.querySelectorAll('.cat li[data-k]'));
  var cats = Array.prototype.slice.call(document.querySelectorAll('.cat'));
  var none = document.getElementById('no-result');
  q.addEventListener('input', function () {
    var words = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    var shown = 0;
    items.forEach(function (li) {
      var ok = words.every(function (w) { return li.dataset.k.indexOf(w) !== -1; });
      li.hidden = !ok;
      if (ok) shown++;
    });
    cats.forEach(function (c) { c.hidden = !c.querySelector('li:not([hidden])'); });
    none.hidden = shown > 0;
  });
})();
