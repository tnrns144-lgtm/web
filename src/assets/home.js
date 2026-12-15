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
  // 급여·퇴직 계산기 전체 목록: 기본은 접어 두고 '전체 보기'로 펼친다
  var more = document.getElementById('more-calcs'), moreBtn = document.getElementById('more-btn'), topSec = document.getElementById('top');
  var opened = false, openText = moreBtn ? moreBtn.textContent : '';
  function setMore(open) {
    if (!more) return;
    more.hidden = !open;
    moreBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    moreBtn.textContent = open ? '접기' : openText;
  }
  function openForHash() {
    var id = location.hash.slice(1);
    if (id !== 'pay' && id !== 'leave') return;
    opened = true; setMore(true);
    var el = document.getElementById(id); if (el) el.scrollIntoView();
  }
  if (more) {
    setMore(false);
    moreBtn.addEventListener('click', function () { opened = !opened; setMore(opened); });
    window.addEventListener('hashchange', openForHash);
    openForHash();
  }

  q.addEventListener('input', function () {
    var words = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    // 검색 중에는 전체 목록에서 찾고, 겹치는 '많이 찾는 계산기'는 숨긴다
    if (more) { setMore(words.length > 0 || opened); }
    var shown = 0;
    items.forEach(function (li) {
      var ok = words.every(function (w) { return li.dataset.k.indexOf(w) !== -1; });
      li.hidden = !ok;
      if (ok) shown++;
    });
    cats.forEach(function (c) { c.hidden = !c.querySelector('li:not([hidden])'); });
    if (topSec && words.length > 0) topSec.hidden = true;
    none.hidden = shown > 0;
    paging(words.length === 0);
  });
})();

// 홈 예시 달력: 방문한 달 기준으로 다시 그린다 (빌드한 달에 고정되지 않게)
(function () {
  var el = document.getElementById('demo');
  if (!el || !window.ILHAN_DEMO) return;
  try {
    var now = new Date(), d = window.ILHAN_DEMO(now.getFullYear(), now.getMonth(), JSON.parse(el.getAttribute('data-wages')));
    document.getElementById('demo-month').textContent = d.month;
    document.getElementById('demo-cal').innerHTML = d.cells;
    document.getElementById('demo-rows').innerHTML = d.rows.map(function (r) { return '<div class="r-row"><dt>' + r[0] + '</dt><dd>' + r[1] + '</dd></div>'; }).join('');
    document.getElementById('demo-total').textContent = d.total;
    var memo = document.getElementById('demo-memo'); if (memo) memo.innerHTML = d.memo[0] + '<b>' + d.memo[1] + '</b>';
    el.setAttribute('aria-label', '알바 달력 예시: 하루 4시간 · 주 5일, 예상 급여 ' + d.total + '. 내 근무 기록하기');
  } catch (e) {}
})();
