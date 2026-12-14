/* 홈: 계산기 목록 검색 필터 */
(function () {
  'use strict';
  var q = document.getElementById('q');
  if (!q) return;
  var items = Array.prototype.slice.call(document.querySelectorAll('.cat li[data-k]'));
  var cats = Array.prototype.slice.call(document.querySelectorAll('.cat'));
  var none = document.getElementById('no-result');

  // 읽을거리: 5개씩 나눠 보기 (검색 중에는 전체에서 찾는다)
  var PER = 5, page = 1;
  var list = document.querySelector('#guide .read-list');
  var guides = list ? Array.prototype.slice.call(list.children) : [];
  var pager = null;
  function paging(on) {
    if (!pager) return;
    var pages = Math.ceil(guides.length / PER);
    pager.hidden = !on;
    guides.forEach(function (li, i) {
      li.classList.toggle('is-off', on && Math.floor(i / PER) !== page - 1);
      li.classList.toggle('is-first', on && i === (page - 1) * PER);
    });
    Array.prototype.forEach.call(pager.querySelectorAll('[data-page]'), function (b) {
      var cur = Number(b.dataset.page) === page;
      b.classList.toggle('is-on', cur);
      if (cur) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    pager.querySelector('[data-step="-1"]').disabled = page <= 1;
    pager.querySelector('[data-step="1"]').disabled = page >= pages;
  }
  if (guides.length > PER) {
    var pages = Math.ceil(guides.length / PER), html = '<button type="button" data-step="-1" aria-label="이전 쪽">‹</button>';
    for (var i = 1; i <= pages; i++) html += '<button type="button" data-page="' + i + '" aria-label="' + i + '쪽">' + i + '</button>';
    pager = document.createElement('nav');
    pager.className = 'pager'; pager.setAttribute('aria-label', '읽을거리 쪽 이동');
    pager.innerHTML = html + '<button type="button" data-step="1" aria-label="다음 쪽">›</button>';
    list.parentNode.insertBefore(pager, list.nextSibling);
    pager.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b || b.disabled) return;
      page = b.dataset.page ? Number(b.dataset.page) : page + Number(b.dataset.step);
      paging(true);
    });
    paging(true);
  }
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
    paging(words.length === 0);
  });
})();
