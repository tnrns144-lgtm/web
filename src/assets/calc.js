/* 계산 로직 모음 — 브라우저(window.CALC)와 Node(require) 양쪽에서 사용 */
(function (root) {
  'use strict';

  // ───────── 연도별 기준값 (매년 갱신) ─────────
  // pension/health/emp: 근로자 부담 요율, care: 건강보험료 대비 장기요양보험료율
  // pLow/pHigh: 국민연금 기준소득월액 하한/상한, ubMax: 구직급여 1일 상한액
  var RATES = {
    2026: { minWage: 10320, pension: 0.0475, pLow: 410000, pHigh: 6590000, health: 0.03595, care: 0.1314, emp: 0.009, ubMax: 68100, matCap: 2200000 },
    2027: { minWage: 10700, pension: 0.05, pLow: 410000, pHigh: 6590000, health: 0.03595, care: 0.139 /* 2026. 10. 30. 장기요양위원회 의결: 소득 대비 0.9994% */, emp: 0.009, ubMax: 68100, matCap: 2200000 }
  };
  var YEARS = Object.keys(RATES).map(Number);

  function rateOf(year) {
    var y = Number(year);
    if (!RATES[y]) {
      y = new Date().getFullYear();
      y = Math.min(Math.max(y, YEARS[0]), YEARS[YEARS.length - 1]);
    }
    return { year: y, r: RATES[y] };
  }

  // ───────── 공통 도우미 ─────────
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function comma(n) { return Math.round(n).toLocaleString('ko-KR'); }
  function won(n) { return comma(n) + '원'; }
  function fix(n, d) {
    return Number(n.toFixed(d)).toLocaleString('ko-KR', { maximumFractionDigits: d });
  }
  function floor10(n) { return Math.floor((n + 1e-6) / 10) * 10; }

  function pd(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    if (!m) return null;
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCMonth() === +m[2] - 1 ? d : null;
  }
  var DAY = 86400000;
  function dayDiff(a, b) { return Math.round((b - a) / DAY); }
  function addDays(d, n) { return new Date(d.getTime() + n * DAY); }
  function addMonths(d, n) {
    var y = d.getUTCFullYear(), m = d.getUTCMonth() + n, day = d.getUTCDate();
    var last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return new Date(Date.UTC(y, m, Math.min(day, last)));
  }
  var WEEK = ['일', '월', '화', '수', '목', '금', '토'];
  function fmtDate(d) {
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return d.getUTCFullYear() + '.' + p(d.getUTCMonth() + 1) + '.' + p(d.getUTCDate()) + ' (' + WEEK[d.getUTCDay()] + ')';
  }
  // a → b 사이의 만 연/월/일
  function ymd(a, b) {
    var months = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
    if (addMonths(a, months) > b) months--;
    var rest = dayDiff(addMonths(a, months), b);
    return { y: Math.floor(months / 12), m: months % 12, d: rest, months: months };
  }
  function span(o) {
    var s = [];
    if (o.y) s.push(o.y + '년');
    if (o.m) s.push(o.m + '개월');
    if (o.d || !s.length) s.push(o.d + '일');
    return s.join(' ');
  }

  // ───────── 근로소득 간이세액 ─────────
  // 근로소득 간이세액표 (소득세법 시행령 별표 2, 2026. 2. 27. 개정) — 표의 금액을 그대로 담았다.
  // 월급여 770천원~10,000천원, 공제대상가족 1~11명. 금액÷10 을 36진수로, 행은 ';' 열은 ',' 로 구분. 마지막 행은 10,000천원.
  var TAX_TABLE = '0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;0,0,0,0,0,0,0,0,0,0,0;2w,0,0,0,0,0,0,0,0,0,0;33,0,0,0,0,0,0,0,0,0,0;3a,0,0,0,0,0,0,0,0,0,0;3h,0,0,0,0,0,0,0,0,0,0;3o,0,0,0,0,0,0,0,0,0,0;3v,0,0,0,0,0,0,0,0,0,0;42,0,0,0,0,0,0,0,0,0,0;49,0,0,0,0,0,0,0,0,0,0;4g,0,0,0,0,0,0,0,0,0,0;4n,0,0,0,0,0,0,0,0,0,0;4u,0,0,0,0,0,0,0,0,0,0;51,0,0,0,0,0,0,0,0,0,0;58,0,0,0,0,0,0,0,0,0,0;5f,0,0,0,0,0,0,0,0,0,0;5m,0,0,0,0,0,0,0,0,0,0;5t,0,0,0,0,0,0,0,0,0,0;60,0,0,0,0,0,0,0,0,0,0;67,0,0,0,0,0,0,0,0,0,0;6e,0,0,0,0,0,0,0,0,0,0;6l,0,0,0,0,0,0,0,0,0,0;6s,0,0,0,0,0,0,0,0,0,0;6y,0,0,0,0,0,0,0,0,0,0;75,0,0,0,0,0,0,0,0,0,0;7c,0,0,0,0,0,0,0,0,0,0;7j,0,0,0,0,0,0,0,0,0,0;7q,0,0,0,0,0,0,0,0,0,0;7x,0,0,0,0,0,0,0,0,0,0;84,0,0,0,0,0,0,0,0,0,0;8b,0,0,0,0,0,0,0,0,0,0;8i,0,0,0,0,0,0,0,0,0,0;8p,0,0,0,0,0,0,0,0,0,0;8w,0,0,0,0,0,0,0,0,0,0;93,0,0,0,0,0,0,0,0,0,0;9a,0,0,0,0,0,0,0,0,0,0;9h,0,0,0,0,0,0,0,0,0,0;9o,0,0,0,0,0,0,0,0,0,0;9v,0,0,0,0,0,0,0,0,0,0;a2,0,0,0,0,0,0,0,0,0,0;aa,0,0,0,0,0,0,0,0,0,0;al,0,0,0,0,0,0,0,0,0,0;av,0,0,0,0,0,0,0,0,0,0;b5,0,0,0,0,0,0,0,0,0,0;bg,0,0,0,0,0,0,0,0,0,0;bq,0,0,0,0,0,0,0,0,0,0;c0,0,0,0,0,0,0,0,0,0,0;cb,0,0,0,0,0,0,0,0,0,0;cl,0,0,0,0,0,0,0,0,0,0;cv,0,0,0,0,0,0,0,0,0,0;d6,0,0,0,0,0,0,0,0,0,0;dg,0,0,0,0,0,0,0,0,0,0;dq,0,0,0,0,0,0,0,0,0,0;e1,0,0,0,0,0,0,0,0,0,0;eb,0,0,0,0,0,0,0,0,0,0;el,0,0,0,0,0,0,0,0,0,0;ew,0,0,0,0,0,0,0,0,0,0;f6,0,0,0,0,0,0,0,0,0,0;fg,2y,0,0,0,0,0,0,0,0,0;fr,39,0,0,0,0,0,0,0,0,0;g1,3j,0,0,0,0,0,0,0,0,0;gb,3t,0,0,0,0,0,0,0,0,0;gm,44,0,0,0,0,0,0,0,0,0;gw,4e,0,0,0,0,0,0,0,0,0;h6,4o,0,0,0,0,0,0,0,0,0;hh,4z,0,0,0,0,0,0,0,0,0;hr,59,0,0,0,0,0,0,0,0,0;i1,5j,0,0,0,0,0,0,0,0,0;ic,5u,0,0,0,0,0,0,0,0,0;im,64,0,0,0,0,0,0,0,0,0;iw,6e,0,0,0,0,0,0,0,0,0;j7,6p,0,0,0,0,0,0,0,0,0;jh,6z,0,0,0,0,0,0,0,0,0;jr,79,0,0,0,0,0,0,0,0,0;k1,7j,0,0,0,0,0,0,0,0,0;kc,7u,0,0,0,0,0,0,0,0,0;km,84,0,0,0,0,0,0,0,0,0;kw,8e,0,0,0,0,0,0,0,0,0;l7,8p,0,0,0,0,0,0,0,0,0;lh,8z,0,0,0,0,0,0,0,0,0;lr,99,0,0,0,0,0,0,0,0,0;m2,9k,0,0,0,0,0,0,0,0,0;mc,9u,0,0,0,0,0,0,0,0,0;mm,a4,0,0,0,0,0,0,0,0,0;mx,af,0,0,0,0,0,0,0,0,0;n7,ap,0,0,0,0,0,0,0,0,0;nh,az,0,0,0,0,0,0,0,0,0;ns,ba,0,0,0,0,0,0,0,0,0;o2,bk,0,0,0,0,0,0,0,0,0;oc,bu,0,0,0,0,0,0,0,0,0;os,ca,0,0,0,0,0,0,0,0,0;pc,cu,0,0,0,0,0,0,0,0,0;px,df,0,0,0,0,0,0,0,0,0;qi,e0,0,0,0,0,0,0,0,0,0;r2,ek,0,0,0,0,0,0,0,0,0;rn,f5,0,0,0,0,0,0,0,0,0;s8,fq,0,0,0,0,0,0,0,0,0;ss,ga,0,0,0,0,0,0,0,0,0;td,gv,0,0,0,0,0,0,0,0,0;ty,hg,0,0,0,0,0,0,0,0,0;ui,i0,0,0,0,0,0,0,0,0,0;v3,il,0,0,0,0,0,0,0,0,0;vo,j6,0,0,0,0,0,0,0,0,0;w8,jq,0,0,0,0,0,0,0,0,0;wt,kb,0,0,0,0,0,0,0,0,0;xe,kw,0,0,0,0,0,0,0,0,0;xy,lg,0,0,0,0,0,0,0,0,0;yj,m1,0,0,0,0,0,0,0,0,0;z4,mm,0,0,0,0,0,0,0,0,0;zo,n6,0,0,0,0,0,0,0,0,0;109,nr,0,0,0,0,0,0,0,0,0;10u,oc,0,0,0,0,0,0,0,0,0;11e,ow,2w,0,0,0,0,0,0,0,0;11z,ph,3g,0,0,0,0,0,0,0,0;12k,q2,40,0,0,0,0,0,0,0,0;134,qm,4k,0,0,0,0,0,0,0,0;13p,r7,53,0,0,0,0,0,0,0,0;14a,rs,5n,0,0,0,0,0,0,0,0;14u,sc,67,0,0,0,0,0,0,0,0;15f,sx,6r,0,0,0,0,0,0,0,0;15z,th,7b,0,0,0,0,0,0,0,0;16k,u2,7v,0,0,0,0,0,0,0,0;175,un,8e,0,0,0,0,0,0,0,0;17p,v7,8y,0,0,0,0,0,0,0,0;18a,vs,9i,0,0,0,0,0,0,0,0;18v,wd,a2,0,0,0,0,0,0,0,0;19f,wx,am,0,0,0,0,0,0,0,0;1a0,xi,b6,0,0,0,0,0,0,0,0;1al,y3,bq,0,0,0,0,0,0,0,0;1b5,yn,c9,2w,0,0,0,0,0,0,0;1bq,z8,ct,3g,0,0,0,0,0,0,0;1cb,zt,dd,40,0,0,0,0,0,0,0;1cv,10d,dx,4j,0,0,0,0,0,0,0;1dg,10y,eh,53,0,0,0,0,0,0,0;1e1,11j,f1,5n,0,0,0,0,0,0,0;1el,123,fk,67,0,0,0,0,0,0,0;1f6,12o,g4,6r,0,0,0,0,0,0,0;1fr,139,go,7b,0,0,0,0,0,0,0;1gg,13t,h8,7u,0,0,0,0,0,0,0;1hc,14e,hs,8e,0,0,0,0,0,0,0;1i8,14z,ic,8y,0,0,0,0,0,0,0;1j5,15j,iw,9i,0,0,0,0,0,0,0;1k1,164,jf,a2,0,0,0,0,0,0,0;1kx,16p,jz,am,0,0,0,0,0,0,0;1lt,179,kj,b6,0,0,0,0,0,0,0;1mp,17u,l3,bp,0,0,0,0,0,0,0;1nl,18f,ln,c9,2w,0,0,0,0,0,0;1oh,18z,m7,ct,3g,0,0,0,0,0,0;1pd,19k,mq,dd,3z,0,0,0,0,0,0;1qa,1a4,na,dx,4j,0,0,0,0,0,0;1r6,1ap,nu,eh,53,0,0,0,0,0,0;1s2,1ba,oe,f0,5n,0,0,0,0,0,0;1sy,1bu,oy,fk,67,0,0,0,0,0,0;1tu,1cf,pi,g4,6r,0,0,0,0,0,0;1uq,1d0,q2,go,7b,0,0,0,0,0,0;1vm,1dk,ql,h8,7u,0,0,0,0,0,0;1wi,1e5,r5,hs,8e,0,0,0,0,0,0;1xf,1eq,rp,ic,8y,0,0,0,0,0,0;1yb,1fa,s9,iv,9i,0,0,0,0,0,0;1z7,1fv,st,jf,a2,0,0,0,0,0,0;203,1gn,td,jz,am,0,0,0,0,0,0;20z,1hj,tw,kj,b5,0,0,0,0,0,0;21v,1if,ug,l3,bp,0,0,0,0,0,0;22r,1jb,v0,ln,c9,2w,0,0,0,0,0;23o,1k8,vk,m6,ct,3f,0,0,0,0,0;24k,1l4,w4,mq,dd,3z,0,0,0,0,0;25g,1m0,wo,na,dx,4j,0,0,0,0,0;26c,1mw,x8,nu,eh,53,0,0,0,0,0;278,1ns,xr,oe,f0,5n,0,0,0,0,0;284,1oo,yb,oy,fk,67,0,0,0,0,0;290,1pk,yv,pi,g4,6r,0,0,0,0,0;29w,1qg,zf,q1,go,7a,0,0,0,0,0;2at,1rd,zz,ql,h8,7u,0,0,0,0,0;2bp,1s9,10j,r5,hs,8e,0,0,0,0,0;2cl,1t5,112,rp,ib,8y,0,0,0,0,0;2dh,1u1,11m,s9,iv,9i,0,0,0,0,0;2ed,1ux,126,st,jf,a2,0,0,0,0,0;2f9,1vt,12q,tc,jz,al,0,0,0,0,0;2g5,1wp,13a,tw,kj,b5,0,0,0,0,0;2h1,1xl,13u,ug,l3,bp,0,0,0,0,0;2hy,1yi,14d,v0,lm,c9,2v,0,0,0,0;2iu,1ze,14x,vk,m6,ct,3f,0,0,0,0;2jq,20a,15h,w4,mq,dd,3z,0,0,0,0;2km,216,161,wo,na,dx,4j,0,0,0,0;2li,222,16l,x7,nu,eg,53,0,0,0,0;2me,22y,175,xr,oe,f0,5n,0,0,0,0;2na,23u,17p,yb,oy,fk,67,0,0,0,0;2o7,24r,188,yv,ph,g4,6q,0,0,0,0;2p3,25n,18s,zf,q1,go,7a,0,0,0,0;2pz,26j,19c,zz,ql,h8,7u,0,0,0,0;2qw,27g,19x,10j,r6,hs,8f,0,0,0,0;2ru,28e,1ai,114,rr,id,90,0,0,0,0;2ss,29c,1b3,11q,sc,iz,9l,0,0,0,0;2tr,2ab,1bo,12b,sx,jk,a6,0,0,0,0;2up,2b9,1c9,12w,ti,k5,ar,0,0,0,0;2vn,2c7,1cv,13h,u4,kq,bd,0,0,0,0;2wl,2d5,1dg,142,up,lb,by,0,0,0,0;2xk,2e4,1e1,14n,va,lw,cj,35,0,0,0;2yi,2f2,1em,159,vv,mi,d4,3r,0,0,0;2zv,2g0,1f7,15u,wg,n3,dp,4c,0,0,0;329,2gy,1ft,16f,x2,no,eb,4x,0,0,0;34m,2hw,1gk,170,xn,o9,ew,5i,0,0,0;370,2iv,1hh,17l,y8,ou,fh,63,0,0,0;39e,2jt,1ie,187,yt,pg,g2,6p,0,0,0;3br,2kr,1jb,18s,ze,q1,gn,7a,0,0,0;3e5,2lp,1k8,19d,100,qm,h9,7v,0,0,0;3gi,2mo,1l5,19y,10l,r7,hu,8g,0,0,0;3iw,2nm,1m2,1aj,116,rs,if,91,0,0,0;3la,2ok,1mz,1b5,11r,se,j0,9n,0,0,0;3nn,2pi,1nw,1bq,12c,sz,jl,a8,0,0,0;3q1,2qh,1ot,1cb,12y,tk,k7,at,0,0,0;3se,2rf,1pq,1cw,13j,u5,ks,be,0,0,0;3us,2sd,1qn,1dh,144,uq,ld,bz,0,0,0;3x5,2tb,1rk,1e3,14p,vc,ly,cl,37,0,0;3zj,2u9,1sh,1eo,15a,vx,mj,d6,3s,0,0;41x,2v8,1te,1f9,15v,wi,n4,dr,4d,0,0;44a,2w6,1ub,1fu,16h,x3,nq,ec,4z,0,0;46o,2x4,1v8,1gn,172,xo,ob,ex,5k,0,0;491,2y2,1w4,1hj,17n,ya,ow,fj,65,0,0;4bf,2z1,1x1,1ig,188,yv,ph,g4,6q,0,0;4ds,316,1xy,1jd,18t,zg,q2,gp,7b,0,0;4g6,33k,1yv,1ka,19f,101,qo,ha,7x,0,0;4ik,35y,1zs,1l7,1a0,10m,r9,hv,8i,0,0;4kx,38b,20p,1m4,1al,118,ru,ih,93,0,0;4nb,3ap,21m,1n1,1b6,11t,sf,j2,9o,0,0;4po,3d2,22j,1ny,1br,12e,t0,jn,a9,0,0;4s2,3fg,23g,1ov,1cd,12z,tm,k8,av,0,0;4uf,3ht,24d,1ps,1cy,13k,u7,kt,bg,0,0;4wt,3k7,25a,1qp,1dj,146,us,lf,c1,0,0;4z7,3ml,267,1rm,1e4,14r,vd,m0,cm,39,0;51k,3oy,274,1sj,1ep,15c,vy,ml,d7,3u,0;53y,3rc,281,1tg,1fb,15x,wk,n6,dt,4f,0;56b,3tp,28y,1ud,1fw,16i,x5,nr,ee,50,0;58p,3w3,29v,1va,1gp,173,xq,oc,ez,5l,0;5b2,3yg,2as,1w7,1hm,17p,yb,oy,fk,67,0;5dg,40u,2bp,1x4,1ij,18a,yw,pj,g5,6s,0;5fu,438,2cm,1y1,1jg,18v,zi,q4,gr,7d,0;5i7,45l,2dj,1yy,1kd,19g,103,qp,hc,7y,0;5kl,47z,2eg,1zv,1la,1a1,10o,ra,hx,8j,0;5my,4ac,2fd,20s,1m7,1an,119,rw,ii,95,0;5qj,4dx,2gq,225,1nk,1bi,125,sr,je,a0,0;5va,4io,2ik,23z,1pe,1cp,13b,ty,kk,b7,0;601,4nf,2ke,25t,1r8,1dv,14i,v4,lr,cd,30;64s,4s6,2m8,27n,1t2,1f2,15o,wb,mx,dk,46;69j,4wx,2o2,29h,1uw,1gb,16v,xh,o4,eq,5d;6ea,51o,2pw,2bb,1wq,1i5,181,yn,pa,fw,6j;6j2,56g,2rq,2d5,1yk,1jz,197,zu,qg,h3,7p;6nt,5b7,2tk,2ez,20e,1lt,1ae,110,rn,i9,8w;6sk,5fy,2ve,2gt,228,1nn,1bk,127,st,jg,a2;6xb,5kp,2x8,2in,242,1ph,1cq,13d,tz,km,b8;722,5pg,2z2,2kh,25w,1rb,1dx,14j,v6,ls,cf;76t,5u7,33g,2mb,27q,1t5,1f3,15q,wc,mz,dl;7d3,5yy,381,2o5,29k,1uz,1ge,16w,xj,o5,es;7jw,63q,3cm,2pz,2be,1wt,1i8,183,yp,pc,fy;7qo,68h,3h7,2rs,2d7,1ym,1k1,199,zv,qi,h4;7xh,6d8,3ls,2tm,2f1,20g,1lv,1af,112,ro,ib;849,6hz,3qd,2vg,2gv,22a,1np,1bm,128,sv,jh;8b2,6mq,3uq,2x7,2im,241,1pg,1cq,13d,tz,km;8hu,6rh,3z3,2yy,2kd,25s,1r7,1dv,14h,v4,lq;8on,6w9,43f,32z,2m4,27j,1sy,1ez,15l,w8,mu;8vf,710,47s,37b,2nu,299,1uo,1g3,16p,xc,ny;928,75r,4c4,3bo,2pl,2b0,1wf,1hu,17u,yg,p3;990,7bk,4gh,3g0,2rb,2cq,1y5,1jk,18y,zk,q7;9ft,7id,4kt,3kd,2t2,2eh,1zw,1lb,1a2,10p,rb;9ml,7p5,4p6,3op,2ut,2g8,21n,1n2,1b6,11t,sf;9te,7vy,4ti,3t2,2wj,2hy,23d,1os,1cb,12x,tk;a06,82q,4xv,3xe,2ya,2jp,254,1qj,1df,141,uo;a6z,89j,527,41q,31a,2lf,26u,1s9,1ej,156,vs;adr,8gb,56j,463,35m,2n6,28l,1u0,1fn,16a,ww;akk,8n4,5aw,4af,39z,2ow,2ab,1vq,1h5,17e,y1;arc,8tw,5f8,4es,3eb,2qn,2c2,1xh,1iw,18i,z5;ay5,90p,5jl,4j4,3io,2se,2dt,1z8,1kn,19m,109;b4x,97h,5nx,4nh,3n0,2u4,2fj,20y,1md,1ar,11d;bbq,9ea,5sa,4rt,3rd,2vv,2ha,22p,1o4,1bv,12h;bii,9l2,5wm,4w6,3vp,2xl,2j0,24f,1pu,1cz,13m;bpb,9rv,60z,50i,402,2zl,2kr,266,1rl,1e3,14q;bw3,9yn,65b,54v,44e,33y,2mi,27x,1tc,1f8,15u;c2w,a5g,69n,597,48q,38a,2o8,29n,1v2,1gh,16y;cnc,ai1,6i2,5hl,4h5,3go,2rl,2d0,1yf,1ju,194;cur,ape,6mt,5md,4lw,3lg,2ti,2ex,20c,1lr,1ac;d26,aws,6rk,5r4,4qn,3q7,2ve,2gt,228,1nn,1bk;d9l,b45,6wb,5vv,4ve,3uy,2xa,2ip,244,1pj,1cs;dh0,bbj,712,60m,505,3zp,2z8,2km,261,1rg,1e0;dof,biw,75u,65d,54x,44g,340,2mi,27x,1tc,1f8;dvu,bqa,7bo,6a4,59o,497,38r,2of,29u,1v9,1go;e39,bxn,7ih,6ev,5ef,4dy,3di,2qb,2bq,1x5,1ik;eao,c51,7p9,6jn,5j6,4iq,3i9,2s8,2dn,1z2,1kh;ei3,cce,7w2,6oe,5nx,4nh,3n0,2u4,2fj,20y,1md;epi,cjs,82u,6t5,5so,4s8,3rr,2w1,2hg,22v,1oa;ewx,cr5,89n,6xw,5xg,4wz,3wj,2xx,2jc,24r,1q6;f4c,cyj,8gf,72n,627,51q,41a,30t,2l9,26o,1s3;fbr,d5w,8n8,77e,66y,56h,461,35k,2n5,28k,1tz;fj6,dda,8u0,7dx,6bp,5b8,4as,3ab,2p1,2ag,1vv;fql,dkn,90t,7kq,6gg,5g0,4fj,3f3,2qy,2cd,1xs;fy0,ds1,97l,7ri,6l7,5kr,4ka,3ju,2su,2e9,1zo;g5f,dze,9ee,7yb,6py,5pi,4p1,3ol,2ur,2g6,21l;gcu,e6s,9l6,853,6uq,5u9,4tt,3tc,2wn,2i2,23h;gk9,ee5,9rz,8bw,6zh,5z0,4yk,3y3,2yk,2jz,25e;gro,elj,9yr,8io,748,63r,53b,42u,32e,2lv,27a;gz3,esw,a5k,8ph,79e,68j,582,47m,375,2ns,297;h6i,f0a,acc,8w9,7g6,6da,5ct,4cd,3bw,2po,2b3;hdx,f7n,aj5,932,7mz,6i1,5hk,4h4,3gn,2rl,2d0;hlc,ff1,apx,99u,7tr,6ms,5mb,4lv,3le,2th,2ew;hsr,fme,awq,9gn,80k,6rj,5r3,4qm,3q6,2ve,2gt;i06,fts,b3i,9nf,87c,6wa,5vu,4vd,3ux,2xa,2ip;i7l,g15,bab,9u8,8e5,711,60l,504,3zo,2z7,2kl;if0,g8j,bh3,a10,8kx,75t,65c,54w,44f,33z,2mi;imf,gfw,bnw,a7t,8rq,7bn,6a3,59n,496,38q,2oe;itu,gna,buo,ael,8yi,7if,6eu,5ee,4dx,3dh,2qb;j19,gun,c1h,ale,95b,7p8,6jm,5j5,4ip,3i8,2s7;j8o,h21,c89,as6,9c3,7w0,6od,5nw,4ng,3mz,2u4;jg3,h9e,cf2,ayz,9iw,82t,6t4,5sn,4s7,3rq,2w0;jni,hgs,clu,b5r,9po,89l,6xv,5xe,4wy,3wh,2xx;jux,ho5,csn,bck,9wh,8ge,72m,626,51p,419,30s;k2c,hvj,czf,bjc,a39,8n6,77d,66x,56g,460,35j;ka4,i3a,d6l,bqi,aaf,8uc,7e9,6bx,5bh,4b0,3ak;khx,ib1,ddr,bxo,ahl,91i,7lf,6gy,5gh,4g1,3fk;kpp,iis,dkx,c4u,aor,98o,7sl,6lz,5li,4l2,3kl;kxi,iqj,ds3,cc0,avx,9fu,7zr,6qz,5qj,4q2,3pm;lc8,j58,e67,cq4,ba1,9ty,8dv,6xs,5vj,4v3,3um;lk1,jcz,edd,cxa,bh7,a14,8l1,74y,60k,503,3zn;lrt,jkq,ekj,d4g,bod,a8a,8s7,7c4,65k,554,44n;lzm,jsh,erp,dbm,bvj,afg,8zd,7ja,6al,5a5,49o;m7e,k08,eyv,dis,c2p,amm,96j,7qg,6fm,5f5,4ep;mf7,k7z,f61,dpy,c9v,ats,9dp,7xm,6km,5k6,4jp;mmz,kfq,fd7,dx4,ch1,b0y,9kv,84s,6pn,5p6,4oq;mus,knh,fkd,e4a,co7,b84,9s1,8by,6vv,5u7,4tq;n2k,kv8,frj,ebg,cvd,bfa,9z7,8j4,731,5z8,4yr;nad,l2z,fyp,eim,d2j,bmg,a6d,8qa,7a7,648,53s;ni5,laq,g5v,eps,d9p,btm,adj,8xg,7hd,699,58s;npy,lih,gd1,ewy,dgv,c0s,akp,94m,7oj,6e9,5dt;nxq,lq8,gk7,f44,do1,c7y,arv,9bs,7vp,6ja,5it;o5j,lxz,grd,fba,dv7,cf4,az1,9iy,82v,6ob,5nu;odb,m5q,gyj,fig,e2d,cma,b67,9q4,8a1,6ty,5sv;ol4,mdh,h5p,fpm,e9j,ctg,bdd,9xa,8h7,714,5xv;osw,ml8,hcv,fws,egp,d0m,bkj,a4g,8od,78a,62w;p0p,msz,hk1,g3y,env,d7s,brp,abm,8vj,7fg,67w;p8h,n0q,hr7,gb4,ev1,dey,byv,ais,92p,7mm,6cx;pga,n8h,hyd,gia,f27,dm4,c61,apy,99v,7ts,6hy;po2,ng8,i5j,gpg,f9d,dta,cd7,ax4,9h1,80y,6my;pvv,nnz,icp,gwm,fgj,e0g,ckd,b4a,9o7,884,6s1;q3n,nvq,ijv,h3s,fnp,e7m,crj,bbg,9vd,8fa,6z7;qbg,o3h,ir1,hay,fuv,ees,cyp,bim,a2j,8mg,76d;qj8,ob8,iy7,hi4,g21,ely,d5v,bps,a9p,8tm,7dj;qr1,oiz,j5d,hpa,g97,et4,dd1,bwy,agv,90s,7kp;qyt,oqq,jcj,hwg,ggd,f0a,dk7,c44,ao1,97y,7rv;r6m,oyh,jjp,i3m,gnj,f7g,drd,cba,av7,9f4,7z1;ree,p68,jqv,ias,gup,fem,dyj,cig,b2d,9ma,867;rm7,pdz,jy1,ihy,h1v,fls,e5p,cpm,b9j,9tg,8dd;rtz,plq,k57,ip4,h91,fsy,ecv,cws,bgp,a0m,8kj;s1s,pth,kcd,iwa,hg7,g04,ek1,d3y,bnv,a7s,8rp;s9k,q18,kjj,j3g,hnd,g7a,er7,db4,bv1,aey,8yv;shd,q8z,kqp,jam,huj,geg,eyd,dia,c27,am4,961;sp5,qgq,kxv,jhs,i1p,glm,f5j,dpg,c9d,ata,9d7;swy,qoh,l51,joy,i8v,gss,fcp,dwm,cgj,b0g,9kd;t4q,qw8,lc7,jw4,ig1,gzy,fjv,e3s,cnp,b7m,9rj;tcj,r3z,ljd,k3a,in7,h74,fr1,eay,cuv,bes,9yp;tkb,rbq,lqj,kag,iud,hea,fy7,ei4,d21,bly,a5v;ts4,rjh,lxp,khm,j1j,hlg,g5d,epa,d97,bt4,ad1;tzw,rr8,m4v,kos,j8p,hsm,gcj,ewg,dgd,c0a,ak7;u7p,ryz,mc1,kvy,jfv,hzs,gjp,f3m,dnj,c7g,ard;ufh,s6q,mj7,l34,jn1,i6y,gqv,fas,dup,cem,ayj;una,seh,mqd,laa,ju7,ie4,gy1,fhy,e1v,cls,b5p;uv2,sm8,mxj,lhg,k1d,ila,h57,fp4,e91,csy,bcv;v2v,stz,n4p,lom,k8j,isg,hcd,fwa,eg7,d04,bk1;van,t1q,nbv,lvs,kfp,izm,hjj,g3g,end,d7a,br7;vig,t9h,nj1,m2y,kmv,j6s,hqp,gam,euj,deg,byd;vq8,th8,nq7,ma4,ku1,jdy,hxv,ghs,f1p,dlm,c5j;vy1,toz,nxd,mha,l17,jl4,i51,goy,f8v,dss,ccp;w5t,twq,o4j,mog,l8d,jsa,ic7,gw4,fg1,dzy,cjv;wdm,u4h,obp,mvm,lfj,jzg,ijd,h3a,fn7,e74,cr1;wle,uc8,oiv,n2s,lmp,k6m,iqj,hag,fud,eea,cy7;wt7,ujz,oq1,n9y,ltv,kds,ixp,hhm,g1j,elg,d5d;x0z,urq,ox7,nh4,m11,kky,j4v,hos,g8p,esm,dcj;x8s,uzh,p4d,noa,m87,ks4,jc1,hvy,gfv,ezs,djp;xgk,v78,pbj,nvg,mfd,kza,jj7,i34,gn1,f6y,dqv;xod,vez,pip,o2m,mmj,l6g,jqd,iaa,gu7,fe4,dy1;xw5,vmq,ppv,o9s,mtp,ldm,jxj,ihg,h1d,fla,e57;y3y,vuh,px1,ogy,n0v,lks,k4p,iom,h8j,fsg,ecd;ybq,w28,q47,oo4,n81,lry,kbv,ivs,hfp,fzm,ejj;yjj,w9z,qbd,ova,nf7,lz4,kj1,j2y,hmv,g6s,eqp;yrb,whq,qij,p2g,nmd,m6a,kq7,ja4,hu1,gdy,exv;10am,y10,spm,r9j,ptg,odd,mxa,lh7,k14,il1,h4y;10pg,yfs,t3w,rnt,q7q,orn,nbk,lvh,kfe,izb,hj8;10xp,ynm,tb8,rv5,qf2,oyz,niw,m2t,kmq,j6n,hqk;11aa,yvg,tik,s2h,qme,p6b,nq8,ma5,ku2,jdz,hxw;11mw,z3a,tpw,s9t,qtq,pdn,nxk,mhh,l1e,jlb,i58;11zi,zb4,tx8,sh5,r12,pkz,o4w,mot,l8q,jsn,ick;12c3,ziy,u4k,soh,r8e,psb,oc8,mw5,lg2,jzz,ijw;12op,zqs,ubw,svt,rfq,pzn,ojk,n3h,lne,k7b,ir8;131a,zym,uj8,t35,rn2,q6z,oqw,nat,luq,ken,iyk;13dw,106g,uqk,tah,rue,qeb,oy8,ni5,m22,klz,j5w;13qi,10ea,uxw,tht,s1q,qln,p5k,nph,m9e,ktb,jd8;1433,10m4,v58,tp5,s92,qsz,pcw,nwt,mgq,l0n,jkk;14fp,10ty,vck,twh,sge,r0b,pk8,o45,mo2,l7z,jrw;14sa,114t,vjw,u3t,snq,r7n,prk,obh,mve,lfb,jz8;154w,11hc,vr8,ub5,sv2,rez,pyw,oit,n2q,lmn,k6k;15hi,11tw,vyk,uih,t2e,rmb,q68,oq5,na2,ltz,kdw;15u3,126f,w5w,upt,t9q,rtn,qdk,oxh,nhe,m1b,kl8;166p,12iy,wd8,ux5,th2,s0z,qkw,p4t,noq,m8n,ksk;16ja,12vh,wkk,v4h,toe,s8b,qs8,pc5,nw2,mfz,kzw;16vw,1380,wrw,vbt,tvq,sfn,qzk,pjh,o3e,mnb,l78;178i,13kk,wz8,vj5,u32,smz,r6w,pqt,oaq,mun,lek;17l3,13x3,x6k,vqh,uae,sub,re8,py5,oi2,n1z,llw;17xp,149m,xdw,vxt,uhq,t1n,rlk,q5h,ope,n9b,lt8;18aa,14m5,xl8,w55,up2,t8z,rsw,qct,owq,ngn,m0k;18mw,14yo,xsk,wch,uwe,tgb,s08,qk5,p42,nnz,m7w;18zi,15b8,xzw,wjt,v3q,tnn,s7k,qrh,pbe,nvb,mf8;19c3,15nr,y78,wr5,vb2,tuz,sew,qyt,piq,o2n,mmk;19op,160a,yek,wyh,vie,u2b,sm8,r65,pq2,o9z,mtw;1a1a,16ct,ylw,x5t,vpq,u9n,stk,rdh,pxe,ohb,n18;1adw,16pc,yt8,xd5,vx2,ugz,t0w,rkt,q4q,oon,n8k;1aqi,171w,z0k,xkh,w4e,uob,t88,rs5,qc2,ovz,nfw;1b33,17ef,z7w,xrt,wbq,uvn,tfk,rzh,qje,p3b,nn8;1bfp,17qy,zf8,xz5,wj2,v2z,tmw,s6t,qqq,pan,nuk;1bsa,183h,zmk,y6h,wqe,vab,tu8,se5,qy2,phz,o1w;1c4w,18g0,ztw,ydt,wxq,vhn,u1k,slh,r5e,ppb,o98;1chi,18sk,1018,yl5,x52,voz,u8w,sst,rcq,pwn,ogk;1cu3,1953,108k,ysh,xce,vwb,ug8,t05,rk2,q3z,onw;1d6p,19hm,10fw,yzt,xjq,w3n,unk,t7h,rre,qbb,ov8;1dja,19u5,10n8,z75,xr2,waz,uuw,tet,ryq,qin,p2k;1dvw,1a6o,10uk,zeh,xye,wib,v28,tm5,s62,qpz,p9w;1e8i,1aj8,1150,zlt,y5q,wpn,v9k,tth,sde,qxb,ph8;1el3,1avr,11gq,zt5,yd2,wwz,vgw,u0t,skq,r4n,pok;1exp,1b8a,11sg,100h,yke,x4b,vo8,u85,ss2,rbz,pvw;1faa,1bkt,1247,107t,yrq,xbn,vvk,ufh,sze,rjb,q38;1fmw,1bxc,12fx,10f5,yz2,xiz,w2w,umt,t6q,rqn,qak;1fzi,1c9w,12ro,10mh,z6e,xqb,wa8,uu5,te2,rxz,qhw;1gc3,1cmf,133e,10tt,zdq,xxn,whk,v1h,tle,s5b,qp8;1gop,1cyy,13f4,113s,zl2,y4z,wow,v8t,tsq,scn,qwk;1h1a,1dbh,13qv,11fj,zse,ycb,ww8,vg5,u02,sjz,r3w;1hdw,1do0,142l,11r9,zzq,yjn,x3k,vnh,u7e,srb,rb8;1hqi,1e0k,14ec,1230,1072,yqz,xaw,vut,ueq,syn,rik;1i33,1ed3,14q2,12eq,10ee,yyb,xi8,w25,um2,t5z,rpw;1ifp,1epm,151s,12qg,10lq,z5n,xpk,w9h,ute,tdb,rx8;1isa,1f25,15dj,1327,10t2,zcz,xww,wgt,v0q,tkn,s4k;1j4w,1feo,15p9,13dx,112l,zkb,y48,wo5,v82,trz,sbw;1jhi,1fr8,1610,13po,11ec,zrn,ybk,wvh,vfe,tzb,sj8;1ju3,1g3r,16cq,141e,11q2,zyz,yiw,x2t,vmq,u6n,sqk;1k6p,1gga,16og,14d4,121s,106b,yq8,xa5,vu2,udz,sxw;1kja,1gst,1707,14ov,12dj,10dn,yxk,xhh,w1e,ulb,t58;1kvw,1h5c,17bx,150l,12p9,10kz,z4w,xot,w8q,usn,tck;1l8i,1hhw,17no,15cc,1310,10sb,zc8,xw5,wg2,uzz,tjw;1ll3,1huf,17ze,15o2,13cq,111e,zjk,y3h,wne,v7b,tr8;1lxp,1i6y,18b4,15zs,13og,11d4,zqw,yat,wuq,ven,tyk;1maa,1ijh,18mv,16bj,1407,11ov,zy8,yi5,x22,vlz,u5w;1mmw,1iw0,18yl,16n9,14bx,120l,105k,yph,x9e,vtb,ud8;1mzi,1j8k,19ac,16z0,14no,12cc,10cw,ywt,xgq,w0n,ukk;1nc3,1jl3,19m2,17aq,14ze,12o2,10k8,z45,xo2,w7z,urw;1nop,1jxm,19xs,17mg,15b4,12zs,10rk,zbh,xve,wfb,uz8;1o1a,1ka5,1a9j,17y7,15mv,13bj,1107,zit,y2q,wmn,v6k;1odw,1kmo,1al9,189x,15yl,13n9,11bx,zq5,ya2,wtz,vdw;1oqi,1kz8,1ax0,18lo,16ac,13z0,11no,zxh,yhe,x1b,vl8;1p33,1lbr,1b8q,18xe,16m2,14aq,11ze,104t,yoq,x8n,vsk;1pfp,1loa,1bkg,1994,16xs,14mg,12b4,10c5,yw2,xfz,vzw;1psa,1m0t,1bw7,19kv,179j,14y7,12mv,10jh,z3e,xnb,w78;1q4w,1mdc,1c7x,19wl,17l9,159x,12yl,10qt,zaq,xun,wek;1qhi,1mpw,1cjo,1a8c,17x0,15lo,13ac,10z0,zi2,y1z,wlw;1qu3,1n2f,1cve,1ak2,188q,15xe,13m2,11aq,zpe,y9b,wt8;1r6p,1ney,1d74,1avs,18kg,1694,13xs,11mg,zwq,ygn,x0k;1rja,1nrh,1div,1b7j,18w7,16kv,149j,11y7,1042,ynz,x7w;1rvw,1o40,1dul,1bj9,197x,16wl,14l9,129x,10be,yvb,xf8;1s8i,1ogk,1e6c,1bv0,19jo,178c,14x0,12lo,10iq,z2n,xmk;1sl3,1ot3,1ei2,1c6q,19ve,17k2,158q,12xe,10q2,z9z,xtw;1sxp,1p5m,1ets,1cig,1a74,17vs,15kg,1394,10xs,zhb,y18;1taa,1pi5,1f5j,1cu7,1aiv,187j,15w7,13kv,119j,zon,y8k;1tmw,1puo,1fh9,1d5x,1aul,18j9,167x,13wl,11l9,zvz,yfw;1tzi,1q78,1ft0,1dho,1b6c,18v0,16jo,148c,11x0,103b,yn8;1uc3,1qjr,1g4q,1dte,1bi2,196q,16ve,14k2,128q,10an,yuk;1uop,1qwa,1ggg,1e54,1bts,19ig,1774,14vs,12kg,10hz,z1w;1v1a,1r8t,1gs7,1egv,1c5j,19u7,17iv,157j,12w7,10pb,z98;1vdw,1rlc,1h3x,1esl,1ch9,1a5x,17ul,15j9,137x,10wn,zgk;1vqi,1rxw,1hfo,1f4c,1ct0,1aho,186c,15v0,13jo,118c,znw;1w33,1saf,1hre,1fg2,1d4q,1ate,18i2,166q,13ve,11k2,zv8;1wfp,1smy,1i34,1frs,1dgg,1b54,18ts,16ig,1474,11vs,102k;1wsa,1szh,1iev,1g3j,1ds7,1bgv,195j,16u7,14iv,127j,109w;1x4w,1tc0,1iql,1gf9,1e3x,1bsl,19h9,175x,14ul,12j9,10h8;1xhi,1tok,1j2c,1gr0,1efo,1c4c,19t0,17ho,156c,12v0,10ok;1xu3,1u13,1je2,1h2q,1ere,1cg2,1a4q,17te,15i2,136q,10vw;1y6p,1udm,1jps,1heg,1f34,1crs,1agg,1854,15ts,13ig,1174;1yja,1uq5,1k1j,1hq7,1fev,1d3j,1as7,18gv,165j,13u7,11iv;1yvw,1v2o,1kd9,1i1x,1fql,1df9,1b3x,18sl,16h9,145x,11ul;1z8i,1vf8,1kp0,1ido,1g2c,1dr0,1bfo,194c,16t0,14ho,126c;1zl3,1vrr,1l0q,1ipe,1ge2,1e2q,1bre,19g2,174q,14te,12i2;1zxp,1w4a,1lcg,1j14,1gps,1eeg,1c34,19rs,17gg,1554,12ts;20aa,1wgt,1lo7,1jcv,1h1j,1eq7,1cev,1a3j,17s7,15gv,135j;20mw,1wtc,1lzx,1jol,1hd9,1f1x,1cql,1af9,183x,15sl,13h9;20zi,1x5w,1mbo,1k0c,1hp0,1fdo,1d2c,1ar0,18fo,164c,13t0;21c3,1xif,1mne,1kc2,1i0q,1fpe,1de2,1b2q,18re,16g2,144q;21op,1xuy,1mz4,1kns,1icg,1g14,1dps,1beg,1934,16rs,14gg;221a,1y7h,1nav,1kzj,1io7,1gcv,1e1j,1bq7,19ev,173j,14s7;22dw,1yk0,1nml,1lb9,1izx,1gol,1ed9,1c1x,19ql,17f9,153x;22qi,1ywk,1nyc,1ln0,1jbo,1h0c,1ep0,1cdo,1a2c,17r0,15fo;2333,1z93,1oa2,1lyq,1jne,1hc2,1f0q,1cpe,1ae2,182q,15re;23fp,1zlm,1ols,1mag,1jz4,1hns,1fcg,1d14,1aps,18eg,1634;23sa,1zy5,1oxj,1mm7,1kav,1hzj,1fo7,1dcv,1b1j,18q7,16ev;244w,20ao,1p99,1mxx,1kml,1ib9,1fzx,1dol,1bd9,191x,16ql;24hi,20n8,1pl0,1n9o,1kyc,1in0,1gbo,1e0c,1bp0,19do,172c;24u3,20zr,1pwq,1nle,1la2,1iyq,1gne,1ec2,1c0q,19pe,17e2;256p,21ca,1q8g,1nx4,1lls,1jag,1gz4,1ens,1ccg,1a14,17ps;25ja,21ot,1qk7,1o8v,1lxj,1jm7,1hav,1ezj,1co7,1acv,181j;25vw,221c,1qvx,1okl,1m99,1jxx,1hml,1fb9,1czx,1aol,18d9;268i,22dw,1r7o,1owc,1ml0,1k9o,1hyc,1fn0,1dbo,1b0c,18p0;26l3,22qf,1rje,1p82,1mwq,1kle,1ia2,1fyq,1dne,1bc2,190q;26xp,232y,1rv4,1pjs,1n8g,1kx4,1ils,1gag,1dz4,1bns,19cg;27aa,23fh,1s6v,1pvj,1nk7,1l8v,1ixj,1gm7,1eav,1bzj,19o7;27mw,23s0,1sil,1q79,1nvx,1lkl,1j99,1gxx,1eml,1cb9,19zx;27zu,244w,1suo,1qjc,1o80,1lwo,1jlc,1ha0,1eyo,1cnc,1ac0;28cu,24ht,1t6s,1qvg,1ok4,1m8s,1jxg,1hm4,1fas,1czg,1ao4;28pu,24ur,1tix,1r7l,1ow9,1mkx,1k9l,1hy9,1fmx,1dbl,1b09;292u,257o,1tv2,1rjq,1p8e,1mx2,1klq,1iae,1fz2,1dnq,1bce;29fu,25km,1u77,1rvv,1pkj,1n97,1kxv,1imj,1gb7,1dzv,1boj;29su,25xk,1ujc,1s80,1pwo,1nlc,1la0,1iyo,1gnc,1ec0,1c0o;2a5u,26ah,1uvg,1sk4,1q8s,1nxg,1lm4,1jas,1gzg,1eo4,1ccs;2aiu,26nf,1v7l,1sw9,1qkx,1o9l,1ly9,1jmx,1hbl,1f09,1cox;2avu,270c,1vjq,1t8e,1qx2,1olq,1mae,1jz2,1hnq,1fce,1d12;2b8u,27da,1vvv,1tkj,1r97,1oxv,1mmj,1kb7,1hzv,1foj,1dd7;2blu,27q8,1w80,1two,1rlc,1pa0,1myo,1knc,1ic0,1g0o,1dpc;2byu,2835,1wk4,1u8s,1rxg,1pm4,1nas,1kzg,1io4,1gcs,1e1g;2cbu,28g3,1ww9,1ukx,1s9l,1py9,1nmx,1lbl,1j09,1gox,1edl;2cou,28t0,1x8e,1ux2,1slq,1qae,1nz2,1lnq,1jce,1h12,1epq;2d1u,295y,1xkj,1v97,1sxv,1qmj,1ob7,1lzv,1joj,1hd7,1f1v;2deu,29iw,1xwo,1vlc,1ta0,1qyo,1onc,1mc0,1k0o,1hpc,1fe0;2dru,29vt,1y8s,1vxg,1tm4,1ras,1ozg,1mo4,1kcs,1i1g,1fq4;2e4u,2a8r,1ykx,1w9l,1ty9,1rmx,1pbl,1n09,1kox,1idl,1g29;2ehu,2alo,1yx2,1wlq,1uae,1rz2,1pnq,1nce,1l12,1ipq,1gee;2euu,2aym,1z97,1wxv,1umj,1sb7,1pzv,1noj,1ld7,1j1v,1gqj;2f7u,2bbk,1zlc,1xa0,1uyo,1snc,1qc0,1o0o,1lpc,1je0,1h2o;2fku,2boh,1zxg,1xm4,1vas,1szg,1qo4,1ocs,1m1g,1jq4,1hes;2fxu,2c1f,209l,1xy9,1vmx,1tbl,1r09,1oox,1mdl,1k29,1hqx;2gau,2cec,20lq,1yae,1vz2,1tnq,1rce,1p12,1mpq,1kee,1i32;2gnu,2cra,20xv,1ymj,1wb7,1tzv,1roj,1pd7,1n1v,1kqj,1if7;2h0u,2d48,21a0,1yyo,1wnc,1uc0,1s0o,1ppc,1ne0,1l2o,1irc;2hdu,2dh5,21m4,1zas,1wzg,1uo4,1scs,1q1g,1nq4,1les,1j3g;2hqu,2du3,21y9,1zmx,1xbl,1v09,1sox,1qdl,1o29,1lqx,1jfl;2i3u,2e70,22ae,1zz2,1xnq,1vce,1t12,1qpq,1oee,1m32,1jrq;2igu,2ejy,22mj,20b7,1xzv,1voj,1td7,1r1v,1oqj,1mf7,1k3v;2itu,2eww,22yo,20nc,1yc0,1w0o,1tpc,1re0,1p2o,1mrc,1kg0;2j6u,2f9t,23as,20zg,1yo4,1wcs,1u1g,1rq4,1pes,1n3g,1ks4;2jju,2fmr,23mx,21bl,1z09,1wox,1udl,1s29,1pqx,1nfl,1l49;2jwu,2fzo,23z2,21nq,1zce,1x12,1upq,1see,1q32,1nrq,1lge;2k9u,2gcm,24b7,21zv,1zoj,1xd7,1v1v,1sqj,1qf7,1o3v,1lsj;2kmu,2gpk,24nc,22c0,200o,1xpc,1ve0,1t2o,1qrc,1og0,1m4o;2kzu,2h2h,24zg,22o4,20cs,1y1g,1vq4,1tes,1r3g,1os4,1mgs;2lcu,2hff,25bl,2309,20ox,1ydl,1w29,1tqx,1rfl,1p49,1msx;2lpu,2hsc,25nq,23ce,2112,1ypq,1wee,1u32,1rrq,1pge,1n52;2m2u,2i5a,25zv,23oj,21d7,1z1v,1wqj,1uf7,1s3v,1psj,1nh7;2mfu,2ii8,26c0,240o,21pc,1ze0,1x2o,1urc,1sg0,1q4o,1ntc;2msu,2iv5,26o4,24cs,221g,1zq4,1xes,1v3g,1ss4,1qgs,1o5g;2n5u,2j83,2709,24ox,22dl,2029,1xqx,1vfl,1t49,1qsx,1ohl;2niu,2jl0,27ce,2512,22pq,20ee,1y32,1vrq,1tge,1r52,1otq;2o1c,2jxy,27oj,25d7,231v,20qj,1yf7,1w3v,1tsj,1rh7,1p5v;2okb,2kaw,280o,25pc,23e0,212o,1yrc,1wg0,1u4o,1rtc,1pi0;2p39,2knt,28cs,261g,23q4,21es,1z3g,1ws4,1ugs,1s5g,1pu4;2pm8,2l0r,28ox,26dl,2429,21qx,1zfl,1x49,1usx,1shl,1q69;2q56,2ldo,2912,26pq,24ee,2232,1zrq,1xge,1v52,1stq,1qie;2qo5,2lqm,29d7,271v,24qj,22f7,203v,1xsj,1vh7,1t5v,1quj;2r73,2m3k,29pc,27e0,252o,22rc,20g0,1y4o,1vtc,1ti0,1r6o;2rq2,2mgh,2a1g,27q4,25es,233g,20s4,1ygs,1w5g,1tu4,1ris;2s90,2mtf,2adl,2829,25qx,23fl,2149,1ysx,1whl,1u69,1rux;2srz,2n6c,2apq,28ee,2632,23rq,21ge,1z52,1wtq,1uie,1s72;2tax,2nja,2b1v,28qj,26f7,243v,21sj,1zh7,1x5v,1uuj,1sj7;2ttw,2o1w,2be0,292o,26rc,24g0,224o,1ztc,1xi0,1v6o,1svc;2ucu,2okr,2bq4,29es,273g,24s4,22gs,205g,1xu4,1vis,1t7g;2uvt,2p3m,2c29,29qx,27fl,2549,22sx,20hl,1y69,1vux,1tjl;2ver,2pmh,2cee,2a32,27rq,25ge,2352,20tq,1yie,1w72,1tvq;2vxq,2q5c,2cqj,2af7,283v,25sj,23h7,215v,1yuj,1wj7,1u7v;2wgo,2qo7,2d2o,2arc,28g0,264o,23tc,21i0,1z6o,1wvc,1uk0;2wzn,2r72,2des,2b3g,28s4,26gs,245g,21u4,1zis,1x7g,1uw4;2xil,2rpx,2dqx,2bfl,2949,26sx,24hl,2269,1zux,1xjl,1v89;2y1k,2s8s,2e32,2brq,29ge,2752,24tq,22ie,2072,1xvq,1vke;2yki,2srn,2ef7,2c3v,29sj,27h7,255v,22uj,20j7,1y7v,1vwj;2z3h,2tai,2erc,2cg0,2a4o,27tc,25i0,236o,20vc,1yk0,1w8o;2zmf,2ttd,2f3g,2cs4,2ags,285g,25u4,23is,217g,1yw4,1wks;305e,2uc8,2ffl,2d49,2asx,28hl,2669,23ux,21jl,1z89,1wwx;30oc,2uv3,2frq,2dge,2b52,28tq,26ie,2472,21vq,1zke,1x92;317b,2vdy,2g3v,2dsj,2bh7,295v,26uj,24j7,227v,1zwj,1xl7;31q9,2vwt,2gg0,2e4o,2btc,29i0,276o,24vc,22k0,208o,1xxc;3298,2wfo,2gs4,2egs,2c5g,29u4,27is,257g,22w4,20ks,1y9g;32s6,2wyj,2h49,2esx,2chl,2a69,27ux,25jl,2389,20wx,1yll;33b5,2xhe,2hge,2f52,2ctq,2aie,2872,25vq,23ke,2192,1yxq;33u3,2y09,2hsj,2fh7,2d5v,2auj,28j7,267v,23wj,21l7,1z9v;34d2,2yj4,2i4o,2ftc,2di0,2b6o,28vc,26k0,248o,21xc,1zm0;34w0,2z1z,2igs,2g5g,2du4,2bis,297g,26w4,24ks,229g,1zy4;35ez,2zku,2isx,2ghl,2e69,2bux,29jl,2789,24wx,22ll,20a9;35xx,303p,2j52,2gtq,2eie,2c72,29vq,27ke,2592,22xq,20me;36gw,30mk,2jh7,2h5v,2euj,2cj7,2a7v,27wj,25l7,239v,20yj;36zu,315f,2jtc,2hi0,2f6o,2cvc,2ak0,288o,25xc,23m0,21ao;37it,31oa,2k5g,2hu4,2fis,2d7g,2aw4,28ks,269g,23y4,21ms;381r,3275,2khl,2i69,2fux,2djl,2b89,28wx,26ll,24a9,21yx;38b8,32gl,2kno,2icc,2g10,2dpo,2bec,2930,26ro,24gc,2250'.split(';').map(function (row) { return row.split(',').map(function (x) { return parseInt(x, 36) * 10; }); });
  function taxRow(monthly) {
    if (monthly < 770000) return null;
    if (monthly >= 10000000) return TAX_TABLE[TAX_TABLE.length - 1];
    var k = monthly / 1000, i = k < 1500 ? Math.floor((k - 770) / 5) : k < 3000 ? 146 + Math.floor((k - 1500) / 10) : 296 + Math.floor((k - 3000) / 20);
    return TAX_TABLE[i];
  }
  function tableTax(monthly, family) {
    var row = taxRow(monthly);
    if (!row) return 0;
    if (family <= 11) return row[family - 1];
    return Math.max(0, row[10] - (row[9] - row[10]) * (family - 11)); // 11명 초과: 별표 2 제4호
  }

  // 월 과세급여 → 월 원천징수 소득세
  function simpleTax(monthly, family, kids, r) {
    family = Math.max(1, Math.round(family));
    var tax;
    if (monthly > 10000000) {
      var t10 = tableTax(10000000, family), m = monthly;
      if (m <= 14000000) tax = t10 + (m - 10000000) * 0.98 * 0.35 + 25000;
      else if (m <= 28000000) tax = t10 + 1397000 + (m - 14000000) * 0.98 * 0.38;
      else if (m <= 30000000) tax = t10 + 6610600 + (m - 28000000) * 0.98 * 0.4;
      else if (m <= 45000000) tax = t10 + 7394600 + (m - 30000000) * 0.4;
      else if (m <= 87000000) tax = t10 + 13394600 + (m - 45000000) * 0.42;
      else tax = t10 + 31034600 + (m - 87000000) * 0.45;
    } else {
      tax = tableTax(monthly, family);
    }
    kids = Math.max(0, Math.round(kids));
    var kidCut = kids === 0 ? 0 : kids === 1 ? 20830 : 45830 + (kids - 2) * 33330;
    var out = Math.max(0, floor10(tax - kidCut));
    return out < 1000 ? 0 : out; // 소액부징수: 1,000원 미만은 걷지 않음
  }

  function netPay(o) {
    var R = rateOf(o.year), r = R.r;
    var monthly = o.monthly, nontax = Math.min(num(o.nontax), monthly);
    var taxable = monthly - nontax;
    var pBase = Math.floor(Math.min(Math.max(taxable, r.pLow), r.pHigh) / 1000) * 1000;
    var pension = taxable > 0 ? floor10(pBase * r.pension) : 0;
    var health = floor10(taxable * r.health);
    var care = floor10(health * r.care);
    var emp = floor10(taxable * r.emp);
    var tax = simpleTax(taxable, num(o.family) || 1, num(o.kids), r);
    var local = floor10(tax * 0.1);
    var deduct = pension + health + care + emp + tax + local;
    return { year: R.year, monthly: monthly, taxable: taxable, pension: pension, health: health, care: care, emp: emp, tax: tax, local: local, deduct: deduct, net: monthly - deduct };
  }

  // ───────── 계산기 ─────────
  var CALC = {};

  CALC['salary'] = function (v) {
    var amount = num(v.amount);
    if (amount <= 0) return { empty: '급여를 입력하면 실수령액 계산서가 나옵니다.' };
    var monthly = v.basis === 'monthly' ? amount : amount / (v.severance === 'included' ? 13 : 12);
    var p = netPay({ year: v.year, monthly: monthly, nontax: v.nontax, family: v.family, kids: v.kids });
    return {
      head: { label: '월 예상 실수령액', value: won(p.net) },
      rows: [
        { l: '월 급여 (세전)', v: won(p.monthly) },
        { l: '국민연금', v: '-' + won(p.pension), k: 'minus' },
        { l: '건강보험', v: '-' + won(p.health), k: 'minus' },
        { l: '장기요양보험', v: '-' + won(p.care), k: 'minus' },
        { l: '고용보험', v: '-' + won(p.emp), k: 'minus' },
        { l: '소득세', v: '-' + won(p.tax), k: 'minus' },
        { l: '지방소득세', v: '-' + won(p.local), k: 'minus' },
        { l: '공제 합계', v: won(p.deduct), k: 'sep' },
        { l: '연 예상 실수령액', v: won(p.net * 12) }
      ],
      note: p.year + '년 4대보험 요율과 근로소득 간이세액표(2026년 3월 시행) 금액을 적용했습니다. 보험료 신고 기준이나 원천징수 비율(80%·120%) 선택에 따라 실제 급여명세서와 다를 수 있습니다.'
    };
  };

  CALC['salary-2027'] = function (v) {
    var amount = num(v.amount), raise = num(v.raise);
    if (amount <= 0) return { empty: '2026년 급여를 입력하면 2027년 예상 실수령액이 나옵니다.' };
    if (raise < -50 || raise > 200) return { error: '인상률은 -50%에서 200% 사이로 입력해 주세요.' };
    var m26 = v.basis === 'annual' ? amount / 12 : amount, m27 = Math.round(m26 * (1 + raise / 100));
    var o = function (y, m) { return netPay({ year: y, monthly: m, nontax: v.nontax, family: v.family, kids: v.kids }); };
    var a = o(2026, m26), b = o(2027, m27), same = o(2027, m26);
    var sign = function (n) { return (n > 0 ? '+' : n < 0 ? '-' : '') + won(Math.abs(n)); };
    var rows = [
      { l: '2026년 월 실수령액', v: won(a.net) },
      { l: '2027년 월 실수령액', v: won(b.net) },
      { l: '월 실수령액 차이', v: sign(b.net - a.net), k: 'sep' },
      { l: '연 실수령액 차이', v: sign((b.net - a.net) * 12) }
    ];
    if (raise !== 0) rows.push({ l: '2027년 월 급여 (세전)', v: won(m27) }, { l: '급여가 그대로였다면', v: won(same.net) });
    rows.push(
      { l: '국민연금', v: won(a.pension) + ' → ' + won(b.pension), k: 'sep' },
      { l: '건강보험', v: won(a.health) + ' → ' + won(b.health) },
      { l: '장기요양보험', v: won(a.care) + ' → ' + won(b.care) },
      { l: '고용보험', v: won(a.emp) + ' → ' + won(b.emp) },
      { l: '소득세·지방소득세', v: won(a.tax + a.local) + ' → ' + won(b.tax + b.local) }
    );
    return {
      head: { label: '2027년 월 예상 실수령액', value: won(b.net) },
      rows: rows,
      note: (raise === 0 ? '급여가 같아도 국민연금(4.75%→5.0%)과 장기요양보험(13.14%→13.90%)이 올라 월 ' + won(a.net - b.net) + ' 줄어듭니다. ' : '') + '소득세는 근로소득 간이세액표(2026년 3월 시행) 금액을 적용했습니다. 2027년에 표가 바뀌면 달라질 수 있습니다.'
    };
  };

  CALC['severance'] = function (v) {
    var s = pd(v.start), e = pd(v.end), pay = num(v.pay3);
    if (!s || !e) return { empty: '입사일과 퇴사일을 입력해 주세요.' };
    if (e < s) return { error: '퇴사일이 입사일보다 빠릅니다. 날짜를 다시 확인해 주세요.' };
    if (pay <= 0) return { empty: '퇴직 전 3개월 급여 합계를 입력해 주세요.' };
    var leaveDay = addDays(e, 1);
    var worked = dayDiff(s, leaveDay);
    var days3 = dayDiff(addMonths(leaveDay, -3), leaveDay);
    var total3 = pay + (num(v.bonus) + num(v.leavePay)) * 3 / 12;
    var avg = total3 / days3;
    var sev = avg * 30 * worked / 365;
    var rows = [
      { l: '재직일수', v: comma(worked) + '일 (' + span(ymd(s, leaveDay)) + ')' },
      { l: '퇴직 전 3개월 일수', v: days3 + '일' },
      { l: '3개월 임금 총액', v: won(total3) },
      { l: '1일 평균임금', v: won(avg) }
    ];
    if (worked < 365) {
      return { head: { label: '예상 퇴직금', value: '대상 아님' }, rows: rows, note: '퇴직금은 계속근로기간이 1년 이상일 때 발생합니다. 현재 입력한 재직기간은 1년 미만입니다.' };
    }
    return { head: { label: '예상 퇴직금 (세전)', value: won(sev) }, rows: rows, note: '1일 평균임금이 통상임금보다 적으면 통상임금으로 계산합니다. 퇴직소득세는 반영하지 않은 세전 금액입니다.' };
  };

  function holidayHours(h) { return h >= 15 ? Math.min(h, 40) / 40 * 8 : 0; }

  CALC['pay-check'] = function (v) {
    var monthly = v.type === 'monthly';
    var h = num(v.hours), pay = monthly ? num(v.monthly) : num(v.wage);
    if (pay <= 0 || h <= 0) return { empty: (monthly ? '월급' : '시급') + '과 1주 근로시간을 입력해 주세요.' };
    var R = rateOf(v.year), min = R.r.minWage, W = 365 / 7 / 12;
    var small = v.size === 'under5';
    var hh = holidayHours(h), paidH = Math.ceil((h + hh) * W);
    var myRate = monthly ? pay / paidH : pay;
    var rate = Math.max(myRate, min), under = myRate < min;
    var base = monthly ? rate * paidH : rate * h * W;
    var hol = monthly ? 0 : rate * paidH - base;
    var ot = num(v.ot), night = num(v.night), hd = num(v.holiday);
    var otPay = rate * ot * (small ? 1 : 1.5);
    var nightPay = small ? 0 : rate * night * 0.5;
    var hdPay = rate * hd * (small ? 1 : 1.5);
    var expected = floor10(base + hol + otPay + nightPay + hdPay);
    var got = num(v.received);
    var rows = [
      { l: monthly ? '통상시급 (월급 ÷ ' + paidH + '시간)' : '내 시급', v: won(myRate) },
      { l: R.year + '년 최저시급', v: won(min) },
      { l: monthly ? '기본급 (주휴수당 포함)' : '기본급 (근로시간분)', v: won(base), k: 'sep' }
    ];
    if (!monthly) rows.push({ l: '주휴수당', v: won(hol) });
    if (ot > 0) rows.push({ l: '연장근로 ' + fix(ot, 1) + '시간 (' + (small ? '1배' : '1.5배') + ')', v: won(otPay) });
    if (night > 0) rows.push({ l: '야간 가산 ' + fix(night, 1) + '시간 (' + (small ? '없음' : '0.5배') + ')', v: won(nightPay) });
    if (hd > 0) rows.push({ l: '휴일근로 ' + fix(hd, 1) + '시간 (' + (small ? '1배' : '1.5배') + ')', v: won(hdPay) });
    rows.push({ l: '받아야 할 세전 급여', v: won(expected), k: 'sep' });

    var ok = function (b, y, n) { return b ? y : n; };
    var table = {
      caption: '항목별 점검',
      head: ['항목', '결과', '설명'],
      body: [
        ['최저임금', under ? '미달' : '충족', under ? '시급이 최저시급보다 ' + won(min - myRate) + ' 적습니다. 최저시급으로 계산했습니다.' : '시급이 최저시급 이상입니다.'],
        ['주휴수당', hh > 0 ? '대상' : '대상 아님', hh > 0 ? (monthly ? '월급에 포함된 것으로 봤습니다.' : '개근한 주마다 ' + fix(hh, 1) + '시간분을 받습니다.') : '1주 15시간 미만이면 발생하지 않습니다.'],
        ['연장·야간·휴일 가산', small ? '의무 없음' : '적용', small ? '5인 미만 사업장은 더 일한 시간만큼만 받습니다.' : '연장·휴일 1.5배, 야간은 0.5배를 더 받습니다.'],
        ['4대보험', h * W >= 60 ? '가입 대상' : '산재보험만', h * W >= 60 ? '월 60시간 이상이면 4대보험 가입 대상입니다.' : '월 60시간 미만은 산재보험만 의무입니다. 3개월 이상 일하면 고용보험도 가입합니다.'],
        ['연차휴가', ok(!small && h >= 15, '대상', '대상 아님'), small ? '5인 미만 사업장은 연차 의무가 없습니다.' : (h >= 15 ? '1개월 개근마다 1일, 1년 뒤 15일이 생깁니다.' : '1주 15시간 미만이면 발생하지 않습니다.')],
        ['퇴직금', h >= 15 ? '1년 이상이면 대상' : '대상 아님', h >= 15 ? '사업장 규모와 상관없이 1년 이상 일하면 받습니다.' : '1주 15시간 미만이면 발생하지 않습니다.']
      ]
    };
    var tail = ' 입력하신 내용 기준 추정이며, 한 달 평균으로 계산해 실제 달과 조금 다를 수 있습니다.';
    if (got <= 0) {
      return { head: { label: '받아야 할 세전 급여 (월)', value: won(expected) }, rows: rows, table: table,
        note: '실제 받은 세전 급여를 입력하면 덜 받은 금액이 있는지 비교해 드립니다.' + tail };
    }
    var diff = expected - got, tol = Math.max(expected * 0.03, 10000);
    rows.push({ l: '실제 받은 세전 급여', v: won(got), k: 'minus' });
    var head, note;
    if (diff > tol) {
      rows.push({ l: '1년이면', v: won(diff * 12) });
      head = { label: '덜 받은 것으로 보이는 금액 (월)', value: won(diff) };
      var why = [];
      if (under) why.push('시급이 최저임금보다 낮습니다.');
      var extra = otPay + nightPay + hdPay;
      var nearHol = !monthly && hol > 0 && Math.abs(diff - hol) <= hol * 0.2;
      var nearExtra = extra > 0 && Math.abs(diff - extra) <= extra * 0.2;
      if (nearHol && (!nearExtra || Math.abs(diff - hol) < Math.abs(diff - extra))) why.push('차이가 주휴수당과 비슷합니다. 주휴수당이 빠졌을 가능성이 큽니다.');
      else if (nearExtra) why.push('차이가 연장·야간·휴일수당과 비슷합니다. 이 수당이 빠졌을 가능성이 큽니다.');
      else if (extra > 0 && !small) why.push('연장·야간·휴일 가산이 제대로 붙었는지 급여명세서에서 확인해 보세요.');
      note = (why.length ? why.join(' ') : '급여명세서의 지급 항목과 위 내역을 한 줄씩 비교해 보세요.') + ' 3년 안의 임금은 청구할 수 있습니다.' + tail;
    } else if (diff < -tol) {
      head = { label: '법정 기준보다 더 받는 금액 (월)', value: won(-diff) };
      note = '법으로 정한 최소 금액보다 많이 받고 있습니다.' + tail;
    } else {
      head = { label: '법정 기준과 차이', value: '거의 없음' };
      note = '받아야 할 금액과 실제 받은 금액이 비슷합니다 (차이 ' + won(Math.abs(diff)) + ').' + (under && diff > 0 ? ' 다만 시급이 최저임금보다 ' + won(min - myRate) + ' 낮습니다. 최저임금에 맞추면 월 ' + won(diff) + '을 더 받아야 합니다.' : '') + tail;
    }
    return { head: head, rows: rows, table: table, note: note };
  };

  CALC['weekly-holiday-pay'] = function (v) {
    var wage = num(v.wage), h = num(v.hours);
    if (wage <= 0 || h <= 0) return { empty: '시급과 1주 근로시간을 입력해 주세요.' };
    var R = rateOf(v.year), hh = holidayHours(h);
    var hp = wage * hh, weekly = wage * h + hp;
    var rows = [
      { l: '주휴시간', v: fix(hh, 2) + '시간' },
      { l: '주급 (근로시간분)', v: won(wage * h) },
      { l: '주급 (주휴수당 포함)', v: won(weekly) },
      { l: '월 예상 급여 (4.345주)', v: won(weekly * 365 / 7 / 12) },
      { l: '주휴수당 포함 실질 시급', v: won(weekly / h) },
      { l: R.year + '년 최저시급', v: won(R.r.minWage), k: 'sep' }
    ];
    var note = h < 15 ? '1주 소정근로시간이 15시간 미만이면 주휴수당이 발생하지 않습니다.' : '1주 소정근로일을 개근해야 주휴수당이 발생합니다.';
    if (wage < R.r.minWage) note += ' 입력한 시급이 ' + R.year + '년 최저시급보다 ' + won(R.r.minWage - wage) + ' 적습니다.';
    return { head: { label: '1주 주휴수당', value: won(hp) }, rows: rows, note: note };
  };

  CALC['hourly-wage'] = function (v) {
    var amount = num(v.amount), h = num(v.hours);
    if (amount <= 0 || h <= 0) return { empty: '금액과 1주 근로시간을 입력해 주세요.' };
    var R = rateOf(v.year);
    var hh = v.holiday === 'no' ? 0 : holidayHours(h);
    var mh = Math.ceil((h + hh) * 365 / 7 / 12);
    var wage = v.mode === 'toHourly' ? amount / mh : amount;
    var monthly = wage * mh;
    var rows = [
      { l: '월 환산 근로시간', v: mh + '시간' },
      { l: '시급', v: won(wage) },
      { l: '일급 (8시간)', v: won(wage * 8) },
      { l: '주급', v: won(wage * (h + hh)) },
      { l: '월급', v: won(monthly) },
      { l: '연봉', v: won(monthly * 12) },
      { l: R.year + '년 최저시급', v: won(R.r.minWage), k: 'sep' },
      { l: '최저임금 월 환산액', v: won(R.r.minWage * mh) }
    ];
    var diff = wage - R.r.minWage;
    var note = diff < 0 ? R.year + '년 최저시급보다 시간당 ' + won(-diff) + ' 적습니다.' : R.year + '년 최저시급보다 시간당 ' + won(diff) + ' 많습니다.';
    return v.mode === 'toHourly'
      ? { head: { label: '환산 시급', value: won(wage) }, rows: rows, note: note }
      : { head: { label: '예상 월급 (세전)', value: won(monthly) }, rows: rows, note: note };
  };

  CALC['unemployment-benefit'] = function (v) {
    var pay = num(v.pay), hours = num(v.hours) || 8;
    if (pay <= 0) return { empty: '퇴직 전 3개월 월평균 급여를 입력해 주세요.' };
    var R = rateOf(v.year), r = R.r;
    var table = { y0: [120, 120], y1: [150, 180], y3: [180, 210], y5: [210, 240], y10: [240, 270] };
    var days = (table[v.period] || table.y1)[v.age === 'over50' ? 1 : 0];
    // 1일 평균임금 = 퇴직 전 3개월 임금 ÷ 그 기간 실제 일수 (고용24 모의계산과 같은 방식). 마지막 근무일이 없으면 연평균으로 어림
    var e = pd(v.end), days3 = 0;
    if (e) { var leaveDay = addDays(e, 1); days3 = dayDiff(addMonths(leaveDay, -3), leaveDay); }
    var avg = days3 ? pay * 3 / days3 : pay * 12 / 365;
    var raw = avg * 0.6;
    var lower = r.minWage * 0.8 * Math.min(hours, 8);
    var daily = Math.max(Math.min(raw, r.ubMax), lower);
    var applied = daily === lower ? '하한액 적용' : daily === r.ubMax ? '상한액 적용' : '평균임금의 60%';
    return {
      head: { label: '예상 실업급여 총액', value: won(daily * days) },
      rows: [
        { l: '1일 평균임금' + (days3 ? ' (3개월 ' + days3 + '일)' : ''), v: won(avg) },
        { l: '평균임금의 60%', v: won(raw) },
        { l: R.year + '년 1일 상한액', v: won(r.ubMax) },
        { l: R.year + '년 1일 하한액', v: won(lower) },
        { l: '1일 구직급여', v: won(daily) + ' (' + applied + ')', k: 'sep' },
        { l: '소정급여일수', v: days + '일' },
        { l: '30일 기준 수령액', v: won(daily * 30) }
      ],
      note: '하한액이 상한액보다 높은 해에는 하한액이 지급됩니다. 실제 수급 자격과 금액은 고용센터 심사로 확정됩니다.'
    };
  };

  function leaveOf(year) { return Math.min(25, 15 + Math.floor((year - 1) / 2)); }

  CALC['annual-leave'] = function (v) {
    var s = pd(v.start), ref = pd(v.ref);
    if (!s || !ref) return { empty: '입사일과 기준일을 입력해 주세요.' };
    if (ref < s) return { error: '기준일이 입사일보다 빠릅니다. 날짜를 다시 확인해 주세요.' };
    var t = ymd(s, ref), rows = [{ l: '근속기간', v: span(t) }];
    if (t.y < 1) {
      var got = Math.min(11, t.months);
      rows.push({ l: '1년 미만 월 단위 연차', v: '매월 개근 시 1일 (최대 11일)' });
      rows.push({ l: '다음 연차 발생일', v: fmtDate(addMonths(s, t.months + 1)) });
      rows.push({ l: '입사 1년 되는 날', v: fmtDate(addMonths(s, 12)) + ' · 15일 발생' });
      return { head: { label: '지금까지 발생한 연차', value: got + '일' }, rows: rows, note: '1년간 80% 이상 출근하면 입사 1년이 되는 날 15일이 새로 발생합니다.' };
    }
    var cur = leaveOf(t.y), sum = 11;
    for (var y = 1; y <= t.y; y++) sum += leaveOf(y);
    var next = addMonths(s, (t.y + 1) * 12);
    rows.push({ l: '근속연수', v: '만 ' + t.y + '년 (' + (t.y + 1) + '년 차)' });
    rows.push({ l: '다음 연차 발생일', v: fmtDate(next) });
    rows.push({ l: '다음에 발생할 연차', v: leaveOf(t.y + 1) + '일' });
    rows.push({ l: '입사 후 누적 발생 연차', v: sum + '일', k: 'sep' });
    return { head: { label: '이번 근속연도 연차', value: cur + '일' }, rows: rows, note: '입사일 기준, 매년 80% 이상 출근했다고 가정한 일수입니다. 회계연도 기준으로 관리하는 회사는 일수가 다를 수 있습니다.' };
  };

  CALC['loan'] = function (v) {
    var P = num(v.principal), rate = num(v.rate), n = Math.round(num(v.term) * (v.termUnit === 'month' ? 1 : 12));
    if (P <= 0 || n <= 0) return { empty: '대출 금액과 기간을 입력해 주세요.' };
    if (n > 600) return { error: '대출 기간은 50년(600개월) 이하로 입력해 주세요.' };
    if (rate < 0 || rate > 100) return { error: '금리는 0%에서 100% 사이로 입력해 주세요.' };
    var i = rate / 100 / 12, bal = P, totalInt = 0, body = [], first = 0, last = 0;
    var equal = i === 0 ? P / n : P * i * Math.pow(1 + i, n) / (Math.pow(1 + i, n) - 1);
    for (var k = 1; k <= n; k++) {
      var interest = bal * i, prin;
      if (v.method === 'principal') prin = P / n;
      else if (v.method === 'bullet') prin = k === n ? P : 0;
      else prin = equal - interest;
      if (k === n) prin = bal;
      bal -= prin; totalInt += interest;
      var pay = prin + interest;
      if (k === 1) first = pay;
      last = pay;
      body.push([k + '회', comma(pay), comma(prin), comma(interest), comma(Math.max(0, bal))]);
    }
    var name = { equal: '원리금균등', principal: '원금균등', bullet: '만기일시' }[v.method] || '원리금균등';
    var rows = [
      { l: '상환 방식', v: name + ' · ' + n + '개월' },
      { l: '대출 원금', v: won(P) },
      { l: '총 이자', v: won(totalInt) },
      { l: '총 상환액', v: won(P + totalInt), k: 'sep' }
    ];
    if (v.method !== 'equal' && v.method) rows.splice(1, 0, { l: '마지막 달 상환액', v: won(last) });
    return {
      head: { label: v.method === 'equal' || !v.method ? '매월 상환액' : '첫 달 상환액', value: won(first) },
      rows: rows,
      table: { caption: '회차별 상환 일정', head: ['회차', '상환액', '원금', '이자', '잔액'], body: body },
      note: '금리가 만기까지 변하지 않는다고 가정한 결과입니다. 중도상환수수료와 부대비용은 포함하지 않았습니다.'
    };
  };

  CALC['savings'] = function (v) {
    var A = num(v.amount), n = Math.round(num(v.months)), rate = num(v.rate) / 100;
    if (A <= 0 || n <= 0) return { empty: '금액과 기간을 입력해 주세요.' };
    if (n > 600) return { error: '기간은 600개월 이하로 입력해 주세요.' };
    var principal, interest, m = rate / 12;
    if (v.type === 'deposit') {
      principal = A;
      interest = v.compound === 'compound' ? A * (Math.pow(1 + m, n) - 1) : A * rate * n / 12;
    } else {
      principal = A * n;
      if (v.compound === 'compound') {
        interest = 0;
        for (var k = 1; k <= n; k++) interest += A * (Math.pow(1 + m, k) - 1);
      } else interest = A * m * n * (n + 1) / 2;
    }
    var taxRate = { normal: 0.154, prefer: 0.095, free: 0 }[v.tax];
    if (taxRate === undefined) taxRate = 0.154;
    var tax = floor10(interest * taxRate);
    return {
      head: { label: '만기 수령액 (세후)', value: won(principal + interest - tax) },
      rows: [
        { l: '원금 합계', v: won(principal) },
        { l: '세전 이자', v: won(interest) },
        { l: '이자 과세 (' + fix(taxRate * 100, 1) + '%)', v: '-' + won(tax), k: 'minus' },
        { l: '세후 이자', v: won(interest - tax), k: 'sep' },
        { l: '세후 실질 수익률', v: fix((interest - tax) / principal * 100, 2) + '%' }
      ],
      note: '금융기관의 이자 계산 방식(일할 계산, 우대금리 조건)에 따라 실제 수령액은 조금 다를 수 있습니다.'
    };
  };

  CALC['vat'] = function (v) {
    var a = num(v.amount);
    if (a <= 0) return { empty: '금액을 입력해 주세요.' };
    var supply, vat, total;
    if (v.mode === 'fromTotal') { total = a; supply = Math.round(a / 1.1); vat = total - supply; }
    else { supply = a; vat = Math.round(a * 0.1); total = supply + vat; }
    return {
      head: v.mode === 'fromTotal' ? { label: '부가세', value: won(vat) } : { label: '합계금액 (부가세 포함)', value: won(total) },
      rows: [
        { l: '공급가액', v: won(supply) },
        { l: '부가세 (10%)', v: won(vat) },
        { l: '합계금액', v: won(total), k: 'sep' }
      ],
      note: '원 단위 미만은 반올림했습니다. 거래처와 절사 방식을 따로 정했다면 1원 차이가 날 수 있습니다.'
    };
  };

  var BROKER = {
    sale: [[50000000, 0.6, 250000], [200000000, 0.5, 800000], [900000000, 0.4], [1200000000, 0.5], [1500000000, 0.6], [Infinity, 0.7]],
    rent: [[50000000, 0.5, 200000], [100000000, 0.4, 300000], [600000000, 0.3], [1200000000, 0.4], [1500000000, 0.5], [Infinity, 0.6]]
  };

  CALC['brokerage-fee'] = function (v) {
    var price = num(v.price), monthly = num(v.monthly), deal = v.deal || 'sale';
    if (price <= 0 && !(deal === 'monthly' && monthly > 0)) return { empty: '거래 금액을 입력해 주세요.' };
    var base = price, rows = [];
    if (deal === 'monthly') {
      base = price + monthly * 100;
      if (base < 50000000) base = price + monthly * 70;
      rows.push({ l: '환산 거래금액', v: won(base) });
    } else rows.push({ l: '거래금액', v: won(base) });
    var rate, cap;
    if (v.property === 'officetel') rate = deal === 'sale' ? 0.5 : 0.4;
    else if (v.property === 'other') rate = 0.9;
    else {
      var t = BROKER[deal === 'sale' ? 'sale' : 'rent'];
      for (var i = 0; i < t.length; i++) if (base < t[i][0]) { rate = t[i][1]; cap = t[i][2]; break; }
    }
    var fee = base * rate / 100;
    if (cap) fee = Math.min(fee, cap);
    rows.push({ l: '상한요율', v: fix(rate, 1) + '%' });
    if (cap) rows.push({ l: '한도액', v: won(cap) });
    rows.push({ l: '중개보수 (상한)', v: won(fee), k: 'sep' });
    rows.push({ l: '부가세 10%', v: won(fee * 0.1) });
    rows.push({ l: '부가세 포함 합계', v: won(fee * 1.1) });
    return { head: { label: '최대 중개보수', value: won(fee) }, rows: rows, note: '법정 상한 금액이며 실제 보수는 이 범위 안에서 중개사와 협의해 정합니다. 간이과세 중개사무소는 부가세가 더 적거나 없습니다.' };
  };

  CALC['rent-conversion'] = function (v) {
    var rate = num(v.rate), dep = num(v.deposit);
    if (rate <= 0) return { empty: '전월세 전환율을 입력해 주세요.' };
    if (v.mode === 'toJeonse') {
      var rent = num(v.rent);
      if (rent <= 0) return { empty: '월세를 입력해 주세요.' };
      var conv = rent * 12 / (rate / 100);
      return {
        head: { label: '환산 전세 보증금', value: won(dep + conv) },
        rows: [
          { l: '현재 보증금', v: won(dep) },
          { l: '월세', v: won(rent) },
          { l: '월세의 보증금 환산액', v: won(conv) },
          { l: '적용 전환율', v: fix(rate, 2) + '%' }
        ],
        note: '월세 × 12 ÷ 전환율로 월세를 보증금으로 환산했습니다.'
      };
    }
    var jeonse = num(v.jeonse);
    if (jeonse <= 0) return { empty: '전세 보증금을 입력해 주세요.' };
    if (dep >= jeonse) return { error: '월세 보증금이 전세 보증금보다 작아야 월세가 계산됩니다.' };
    var m = (jeonse - dep) * (rate / 100) / 12;
    return {
      head: { label: '환산 월세', value: won(m) },
      rows: [
        { l: '전세 보증금', v: won(jeonse) },
        { l: '월세 보증금', v: won(dep) },
        { l: '월세로 돌리는 금액', v: won(jeonse - dep) },
        { l: '적용 전환율', v: fix(rate, 2) + '%' },
        { l: '연간 월세 합계', v: won(m * 12), k: 'sep' }
      ],
      note: '(전세 보증금 − 월세 보증금) × 전환율 ÷ 12로 계산했습니다.'
    };
  };

  var PYEONG = 3.305785;
  CALC['pyeong'] = function (v) {
    var a = num(v.area);
    if (a <= 0) return { empty: '면적을 입력해 주세요.' };
    var m2 = v.mode === 'toM2' ? a * PYEONG : a, py = m2 / PYEONG;
    return {
      head: v.mode === 'toM2' ? { label: fix(a, 2) + '평은', value: fix(m2, 2) + '㎡' } : { label: fix(a, 2) + '㎡는', value: fix(py, 2) + '평' },
      rows: [
        { l: '제곱미터', v: fix(m2, 2) + '㎡' },
        { l: '평', v: fix(py, 2) + '평' },
        { l: '제곱피트', v: fix(m2 * 10.7639, 1) + 'ft²' }
      ],
      note: '1평 = 3.305785㎡ (400/121㎡)로 환산했습니다.'
    };
  };

  CALC['percent'] = function (v) {
    if (v.a === '' || v.b === '' || v.a == null || v.b == null) return { empty: '값 A와 값 B를 입력해 주세요.' };
    var a = num(v.a), b = num(v.b);
    switch (v.mode) {
      case 'ratio':
        if (b === 0) return { error: '값 B가 0이면 비율을 계산할 수 없습니다.' };
        return { head: { label: fix(a, 4) + '은(는) ' + fix(b, 4) + '의', value: fix(a / b * 100, 2) + '%' }, rows: [{ l: '계산식', v: fix(a, 4) + ' ÷ ' + fix(b, 4) + ' × 100' }] };
      case 'change':
        if (a === 0) return { error: '값 A가 0이면 증감률을 계산할 수 없습니다.' };
        var c = (b - a) / Math.abs(a) * 100;
        return { head: { label: c >= 0 ? '증가율' : '감소율', value: (c > 0 ? '+' : '') + fix(c, 2) + '%' }, rows: [{ l: '변화량', v: (b - a > 0 ? '+' : '') + fix(b - a, 4) }, { l: '계산식', v: '(' + fix(b, 4) + ' − ' + fix(a, 4) + ') ÷ ' + fix(a, 4) + ' × 100' }] };
      case 'increase':
        return { head: { label: fix(a, 4) + '에서 ' + fix(b, 2) + '% 증가', value: fix(a * (1 + b / 100), 4) }, rows: [{ l: '늘어난 양', v: fix(a * b / 100, 4) }] };
      case 'decrease':
        return { head: { label: fix(a, 4) + '에서 ' + fix(b, 2) + '% 감소', value: fix(a * (1 - b / 100), 4) }, rows: [{ l: '줄어든 양', v: fix(a * b / 100, 4) }] };
      default:
        return { head: { label: fix(a, 4) + '의 ' + fix(b, 2) + '%', value: fix(a * b / 100, 4) }, rows: [{ l: '계산식', v: fix(a, 4) + ' × ' + fix(b, 2) + ' ÷ 100' }] };
    }
  };

  CALC['discount'] = function (v) {
    var p = num(v.price), d1 = num(v.rate), d2 = num(v.extra);
    if (p <= 0) return { empty: '정가를 입력해 주세요.' };
    if (d1 < 0 || d1 > 100 || d2 < 0 || d2 > 100) return { error: '할인율은 0~100% 사이로 입력해 주세요.' };
    var after1 = p * (1 - d1 / 100), fin = after1 * (1 - d2 / 100);
    var rows = [{ l: '정가', v: won(p) }, { l: '할인 (' + fix(d1, 1) + '%)', v: '-' + won(p - after1), k: 'minus' }];
    if (d2 > 0) rows.push({ l: '추가 할인 (' + fix(d2, 1) + '%)', v: '-' + won(after1 - fin), k: 'minus' });
    rows.push({ l: '총 할인 금액', v: won(p - fin), k: 'sep' });
    rows.push({ l: '실제 할인율', v: fix((p - fin) / p * 100, 2) + '%' });
    return { head: { label: '최종 결제 금액', value: won(fin) }, rows: rows, note: d2 > 0 ? '추가 할인은 1차 할인된 가격에 다시 적용되므로 두 할인율을 단순히 더한 것보다 할인 폭이 작습니다.' : '' };
  };

  var ZODIAC = ['쥐', '소', '호랑이', '토끼', '용', '뱀', '말', '양', '원숭이', '닭', '개', '돼지'];
  CALC['age'] = function (v) {
    var b = pd(v.birth), ref = pd(v.ref);
    if (!b || !ref) return { empty: '생년월일을 입력해 주세요.' };
    if (ref < b) return { error: '기준일이 생년월일보다 빠릅니다.' };
    var t = ymd(b, ref), by = b.getUTCFullYear(), ry = ref.getUTCFullYear();
    var next = addMonths(b, (t.y + 1) * 12);
    var toNext = dayDiff(ref, next);
    return {
      head: { label: '만 나이', value: '만 ' + t.y + '세' },
      rows: [
        { l: '정확한 나이', v: '만 ' + t.y + '세 ' + t.m + '개월 ' + t.d + '일' },
        { l: '연 나이 (기준연도 − 출생연도)', v: (ry - by) + '세' },
        { l: '세는 나이 (옛 한국식)', v: (ry - by + 1) + '세' },
        { l: '띠', v: ZODIAC[((by - 4) % 12 + 12) % 12] + '띠' },
        { l: '태어난 요일', v: WEEK[b.getUTCDay()] + '요일' },
        { l: '살아온 날', v: comma(dayDiff(b, ref) + 1) + '일째', k: 'sep' },
        { l: '다음 생일', v: fmtDate(next) + ' · ' + (toNext === 0 ? '오늘' : 'D-' + toNext) }
      ],
      note: '띠는 양력 출생연도 기준입니다. 1~2월생은 음력 설 이전 출생이면 전년도 띠를 쓰기도 합니다.'
    };
  };

  CALC['d-day'] = function (v) {
    var s = pd(v.start), e = pd(v.end), add = v.add === '' || v.add == null ? null : Math.round(num(v.add));
    if (!s) return { empty: '기준일을 입력해 주세요.' };
    if (add != null && Math.abs(add) > 100000) return { error: '더할 일수는 10만 일 이하로 입력해 주세요.' };
    var rows = [], head;
    if (e) {
      var d = dayDiff(s, e), abs = Math.abs(d), lo = d >= 0 ? s : e, hi = d >= 0 ? e : s;
      var weekdays = 0;
      var full = Math.floor(abs / 7);
      weekdays = full * 5;
      for (var x = addDays(lo, full * 7 + 1); x <= hi; x = addDays(x, 1)) { var w = x.getUTCDay(); if (w !== 0 && w !== 6) weekdays++; }
      head = { label: fmtDate(e) + '까지', value: d === 0 ? 'D-Day' : d > 0 ? 'D-' + d : 'D+' + abs };
      rows.push({ l: '두 날짜 사이', v: comma(abs) + '일' });
      rows.push({ l: '기준일 포함 일수', v: comma(abs + 1) + '일' });
      rows.push({ l: '주 단위', v: Math.floor(abs / 7) + '주 ' + (abs % 7) + '일' });
      rows.push({ l: '연·월·일 단위', v: span(ymd(lo, hi)) });
      rows.push({ l: '주말 제외 일수', v: comma(weekdays) + '일' });
    }
    if (add !== null) {
      var r = addDays(s, add);
      rows.push({ l: '기준일 ' + (add >= 0 ? '+' : '−') + comma(Math.abs(add)) + '일', v: fmtDate(r), k: e ? 'sep' : '' });
      rows.push({ l: '기준일을 1일째로 셀 때 ' + comma(Math.abs(add)) + '일째', v: fmtDate(addDays(s, add >= 0 ? add - 1 : add + 1)) });
      if (!head) head = { label: '기준일에서 ' + comma(add) + '일', value: fmtDate(r) };
    }
    if (!head) return { empty: '목표일이나 더할 일수를 입력해 주세요.' };
    return { head: head, rows: rows, note: '주말 제외 일수는 토·일요일만 뺀 값이며 공휴일은 반영하지 않습니다.' };
  };

  CALC['bmi'] = function (v) {
    var h = num(v.height), w = num(v.weight);
    if (h <= 0 || w <= 0) return { empty: '키와 몸무게를 입력해 주세요.' };
    if (h < 50 || h > 250) return { error: '키는 cm 단위로 50~250 사이 값을 입력해 주세요.' };
    var m = h / 100, bmi = w / (m * m);
    var grade = bmi < 18.5 ? '저체중' : bmi < 23 ? '정상' : bmi < 25 ? '비만 전 단계 (과체중)' : bmi < 30 ? '1단계 비만' : bmi < 35 ? '2단계 비만' : '3단계 비만 (고도비만)';
    return {
      head: { label: '체질량지수 (BMI)', value: fix(bmi, 1) },
      rows: [
        { l: '판정', v: grade },
        { l: '정상 체중 범위', v: fix(18.5 * m * m, 1) + ' ~ ' + fix(22.9 * m * m, 1) + 'kg' },
        { l: '표준 체중 (BMI 21 기준)', v: fix(21 * m * m, 1) + 'kg' },
        { l: '표준 체중과의 차이', v: (w - 21 * m * m > 0 ? '+' : '') + fix(w - 21 * m * m, 1) + 'kg' }
      ],
      note: '대한비만학회 성인 기준입니다. 근육량이 많은 사람, 임신부, 성장기 어린이·청소년에게는 맞지 않을 수 있습니다.'
    };
  };

  CALC['bmr'] = function (v) {
    var h = num(v.height), w = num(v.weight), a = num(v.age);
    if (h <= 0 || w <= 0 || a <= 0) return { empty: '나이, 키, 몸무게를 입력해 주세요.' };
    var bmr = 10 * w + 6.25 * h - 5 * a + (v.sex === 'female' ? -161 : 5);
    var tdee = bmr * (num(v.activity) || 1.2);
    return {
      head: { label: '하루 유지 칼로리', value: comma(tdee) + 'kcal' },
      rows: [
        { l: '기초대사량 (BMR)', v: comma(bmr) + 'kcal' },
        { l: '활동 계수', v: '× ' + (num(v.activity) || 1.2) },
        { l: '감량 목표 (−500kcal)', v: comma(Math.max(tdee - 500, bmr * 0.8)) + 'kcal', k: 'sep' },
        { l: '증량 목표 (+300kcal)', v: comma(tdee + 300) + 'kcal' }
      ],
      note: '미플린-세인트 지어(Mifflin-St Jeor) 공식으로 계산한 추정치입니다. 질환이 있거나 식이 조절이 필요하면 전문가와 상담하세요.'
    };
  };

  CALC['character-count'] = function (v) {
    var text = String(v.text || '');
    if (!text) return { empty: '글을 입력하거나 붙여넣으면 바로 글자 수를 셉니다.' };
    var chars = Array.from(text.replace(/\r\n/g, '\n'));
    var noSpace = chars.filter(function (c) { return !/\s/.test(c); });
    var utf8 = 0, euckr = 0;
    chars.forEach(function (c) {
      var cp = c.codePointAt(0);
      utf8 += cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
      euckr += cp < 0x80 ? 1 : 2;
    });
    var words = text.trim() ? text.trim().split(/\s+/).length : 0;
    return {
      head: { label: '공백 포함 글자 수', value: comma(chars.length) + '자' },
      rows: [
        { l: '공백 제외', v: comma(noSpace.length) + '자' },
        { l: '단어 수', v: comma(words) + '개' },
        { l: '줄 수', v: comma(text.split(/\r\n|\n/).length) + '줄' },
        { l: '바이트 (한글 2바이트, EUC-KR)', v: comma(euckr) + 'byte', k: 'sep' },
        { l: '바이트 (한글 3바이트, UTF-8)', v: comma(utf8) + 'byte' },
        { l: '200자 원고지', v: fix(chars.length / 200, 1) + '장' }
      ],
      note: '입력한 글은 서버로 전송되지 않고 이 기기 안에서만 계산됩니다.'
    };
  };

  CALC['dutch-pay'] = function (v) {
    var total = num(v.total), n = Math.round(num(v.people)), unit = num(v.unit) || 1;
    if (total <= 0 || n <= 0) return { empty: '총 금액과 인원수를 입력해 주세요.' };
    var each = Math.floor(total / n / unit) * unit;
    var rest = total - each * n;
    return {
      head: { label: '1인당 금액', value: won(each) },
      rows: [
        { l: '총 금액', v: won(total) },
        { l: '인원', v: n + '명' },
        { l: '정확히 나눈 금액', v: fix(total / n, 2) + '원' },
        { l: '모이는 금액', v: won(each * n), k: 'sep' },
        { l: '남는 차액 (결제한 사람 부담)', v: won(rest) }
      ],
      note: rest > 0 ? '결제한 사람은 ' + won(each + rest) + '을 부담하게 됩니다.' : '차액 없이 딱 나누어떨어집니다.'
    };
  };

  CALC['overtime-pay'] = function (v) {
    var wage = num(v.wage);
    if (wage <= 0) return { empty: '통상시급을 입력해 주세요.' };
    var ot = num(v.overtime), night = num(v.night), hol = num(v.holiday), holOver = num(v.holidayOver);
    if (ot + night + hol + holOver <= 0) return { empty: '연장·야간·휴일근로 시간 중 하나 이상을 입력해 주세요.' };
    var big = v.size !== 'under5';
    var rOt = big ? 1.5 : 1, rNight = big ? 0.5 : 0, rHol = big ? 1.5 : 1, rHolOver = big ? 2 : 1;
    var pOt = wage * ot * rOt, pNight = wage * night * rNight, pHol = wage * hol * rHol, pHolOver = wage * holOver * rHolOver;
    var rows = [{ l: '통상시급', v: won(wage) }];
    if (ot) rows.push({ l: '연장근로 ' + fix(ot, 1) + '시간 × ' + rOt, v: won(pOt) });
    if (night) rows.push({ l: '야간 가산 ' + fix(night, 1) + '시간 × ' + rNight, v: won(pNight) });
    if (hol) rows.push({ l: '휴일근로(8시간 이내) ' + fix(hol, 1) + '시간 × ' + rHol, v: won(pHol) });
    if (holOver) rows.push({ l: '휴일근로(8시간 초과) ' + fix(holOver, 1) + '시간 × ' + rHolOver, v: won(pHolOver) });
    var total = pOt + pNight + pHol + pHolOver;
    var plain = wage * (ot + hol + holOver);
    rows.push({ l: '이 중 가산분 (법정 추가 수당)', v: won(total - plain), k: 'sep' });
    return {
      head: { label: '연장·야간·휴일수당 합계', value: won(total) },
      rows: rows,
      note: big ? '야간 가산은 밤 10시~오전 6시에 일한 시간에 통상시급의 50%를 더하는 금액입니다. 그 시간의 기본 임금이나 연장수당은 따로 계산됩니다.' : '상시 근로자 5인 미만 사업장은 가산수당 규정이 적용되지 않아, 일한 시간만큼의 시급만 계산했습니다.'
    };
  };

  CALC['dismissal-pay'] = function (v) {
    var wage = num(v.wage), hours = num(v.hours);
    if (wage <= 0 || hours <= 0) return { empty: '통상시급과 1일 소정근로시간을 입력해 주세요.' };
    var daily = wage * hours;
    var noticed = Math.min(30, Math.max(0, Math.round(num(v.noticed))));
    var rows = [
      { l: '통상시급', v: won(wage) },
      { l: '1일 통상임금 (' + fix(hours, 1) + '시간)', v: won(daily) },
      { l: '해고 예고를 받은 날', v: '해고 ' + noticed + '일 전' }
    ];
    if (noticed >= 30) return { head: { label: '해고예고수당', value: '대상 아님' }, rows: rows, note: '해고일 30일 전에 예고를 받았다면 해고예고수당은 발생하지 않습니다.' };
    return {
      head: { label: '해고예고수당', value: won(daily * 30) },
      rows: rows,
      note: '30일 전에 예고하지 않으면 예고 기간이 며칠 모자라든 30일분 통상임금 전액을 지급해야 합니다. 근속 3개월 미만 등 예외에 해당하면 받을 수 없습니다.'
    };
  };

  CALC['freelance-tax'] = function (v) {
    var a = num(v.amount);
    if (a <= 0) return { empty: '금액을 입력해 주세요.' };
    var gross = a;
    if (v.mode === 'fromNet') {
      gross = Math.round(a / 0.967);
      // 절사 때문에 생기는 오차 보정
      for (var d = 0; d <= 40; d++) {
        var g = gross + (d % 2 ? (d + 1) / 2 : -d / 2);
        var t = floor10(g * 0.03);
        if (g - t - floor10(t * 0.1) === a) { gross = g; break; }
      }
    }
    var tax = floor10(gross * 0.03), local = floor10(tax * 0.1);
    return {
      head: v.mode === 'fromNet' ? { label: '계약 금액 (세전)', value: won(gross) } : { label: '실제 받는 금액', value: won(gross - tax - local) },
      rows: [
        { l: '계약 금액 (세전)', v: won(gross) },
        { l: '소득세 3%', v: '-' + won(tax), k: 'minus' },
        { l: '지방소득세 0.3%', v: '-' + won(local), k: 'minus' },
        { l: '떼는 세금 합계', v: won(tax + local), k: 'sep' },
        { l: '실제 받는 금액', v: won(gross - tax - local) }
      ],
      note: '미리 뗀 3.3%는 확정된 세금이 아닙니다. 다음 해 5월 종합소득세 신고에서 실제 세금과 비교해 더 냈으면 돌려받습니다.'
    };
  };

  CALC['leave-pay'] = function (v) {
    var wage = num(v.wage), hours = num(v.hours), days = num(v.days);
    if (wage <= 0 || hours <= 0 || days <= 0) return { empty: '통상시급, 1일 소정근로시간, 남은 연차 일수를 입력해 주세요.' };
    var daily = wage * hours;
    return {
      head: { label: '연차수당 (세전)', value: won(daily * days) },
      rows: [
        { l: '통상시급', v: won(wage) },
        { l: '1일 통상임금 (' + fix(hours, 1) + '시간)', v: won(daily) },
        { l: '미사용 연차', v: fix(days, 1) + '일' }
      ],
      note: '회사가 연차 사용 촉진 절차를 법대로 밟았는데도 쓰지 않은 연차는 수당을 받을 수 없습니다. 퇴직 때 남은 연차는 촉진 여부와 관계없이 받습니다.'
    };
  };

  // 목표 실수령액 → 필요한 세전 월급 (이분 탐색)
  function grossFor(target, o) {
    var lo = target, hi = target * 3 + 1000000;
    for (var i = 0; i < 60; i++) {
      var mid = (lo + hi) / 2;
      if (netPay({ year: o.year, monthly: mid, nontax: o.nontax, family: o.family, kids: o.kids }).net >= target) hi = mid; else lo = mid;
    }
    // 간이세액은 급여 구간마다 계단식으로 뛰어, 100원 단위로 올림하다가 목표에 몇십 원 못 미칠 수 있다 → 채워질 때까지 올린다
    var g = Math.ceil(hi / 100) * 100;
    for (var k = 0; k < 2000 && netPay({ year: o.year, monthly: g, nontax: o.nontax, family: o.family, kids: o.kids }).net < target; k++) g += 100;
    return g;
  }

  CALC['salary-reverse'] = function (v) {
    var target = num(v.target);
    if (target <= 0) return { empty: '받고 싶은 월 실수령액을 입력해 주세요.' };
    var monthly = grossFor(target, v);
    var p = netPay({ year: v.year, monthly: monthly, nontax: v.nontax, family: v.family, kids: v.kids });
    return {
      head: { label: '필요한 연봉 (세전)', value: won(monthly * 12) },
      rows: [
        { l: '목표 월 실수령액', v: won(target) },
        { l: '필요한 월 급여 (세전)', v: won(monthly) },
        { l: '4대보험', v: '-' + won(p.pension + p.health + p.care + p.emp), k: 'minus' },
        { l: '소득세·지방소득세', v: '-' + won(p.tax + p.local), k: 'minus' },
        { l: '이 급여의 월 실수령액', v: won(p.net), k: 'sep' },
        { l: '퇴직금 포함 연봉이라면', v: won(monthly * 13) }
      ],
      note: p.year + '년 요율로 계산한 추정치입니다. 연봉 협상에서는 이 금액보다 조금 여유 있게 잡는 것이 안전합니다.'
    };
  };

  CALC['salary-compare'] = function (v) {
    var a = num(v.a), b = num(v.b);
    if (a <= 0 || b <= 0) return { empty: '현재 연봉과 바뀌는 연봉을 입력해 주세요.' };
    var o = function (y) { return netPay({ year: v.year, monthly: y / 12, nontax: v.nontax, family: v.family, kids: v.kids }); };
    var pa = o(a), pb = o(b), dGross = (b - a) / 12, dNet = pb.net - pa.net;
    var sign = function (n) { return (n > 0 ? '+' : n < 0 ? '-' : '') + won(Math.abs(n)); };
    var keep = dGross !== 0 ? dNet / dGross * 100 : 0;
    return {
      head: { label: '월 실수령액 차이', value: sign(dNet) },
      rows: [
        { l: '현재 연봉의 월 실수령액', v: won(pa.net) },
        { l: '바뀌는 연봉의 월 실수령액', v: won(pb.net) },
        { l: '연봉 인상률', v: (b >= a ? '+' : '-') + fix(Math.abs(b - a) / a * 100, 1) + '%', k: 'sep' },
        { l: '월 세전 급여 차이', v: sign(dGross) },
        { l: '늘어나는 4대보험·세금 (월)', v: sign(dGross - dNet) },
        { l: '연 실수령액 차이', v: sign(dNet * 12) }
      ],
      note: dGross !== 0 ? '세전 인상분 가운데 약 ' + fix(keep, 0) + '%가 실제 통장에 들어옵니다. 연봉이 높을수록 이 비율은 낮아집니다.' : '두 연봉이 같습니다.'
    };
  };

  // 육아휴직 급여: 월별 지급률·상한 (2025년 개편 기준, 2027년 변경 발표 없음)
  var MAN = 10000;
  function parentalCap(type, m) {
    if (m > 6) return { rate: 0.8, cap: 160 * MAN };
    if (type === 'both') return { rate: 1, cap: [250, 250, 300, 350, 400, 450][m - 1] * MAN };
    if (m <= 3) return { rate: 1, cap: (type === 'single' ? 300 : 250) * MAN };
    return { rate: 1, cap: 200 * MAN };
  }

  CALC['parental-leave-pay'] = function (v) {
    var wage = num(v.wage), months = Math.round(num(v.months));
    if (wage <= 0 || months <= 0) return { empty: '월 통상임금과 휴직 개월 수를 입력해 주세요.' };
    if (months > 18) return { error: '육아휴직은 자녀 1명당 최대 18개월까지 쓸 수 있습니다.' };
    var total = 0, body = [], first = 0;
    for (var m = 1; m <= months; m++) {
      var c = parentalCap(v.type, m);
      var pay = Math.max(Math.min(wage * c.rate, c.cap), 70 * MAN);
      if (m === 1) first = pay;
      total += pay;
      body.push([m + '개월 차', (c.rate * 100) + '%', won(c.cap), won(pay)]);
    }
    return {
      head: { label: '육아휴직 급여 합계', value: won(total) },
      rows: [
        { l: '월 통상임금', v: won(wage) },
        { l: '휴직 기간', v: months + '개월' },
        { l: '첫 달 급여', v: won(first) },
        { l: '월평균 급여', v: won(total / months), k: 'sep' }
      ],
      note: '육아휴직 급여는 세금을 떼지 않습니다. 2025년 개편 기준이며, 휴직 중 회사가 따로 주는 돈이 있으면 급여가 줄 수 있습니다.',
      table: { caption: '월별 육아휴직 급여', head: ['기간', '지급률', '월 상한', '받는 금액'], body: body }
    };
  };

  CALC['maternity-leave-pay'] = function (v) {
    var wage = num(v.wage);
    if (wage <= 0) return { empty: '월 통상임금을 입력해 주세요.' };
    var R = rateOf(v.year), r = R.r;
    var cap = Math.max(r.matCap, r.minWage * 209);
    var days = v.kind === 'multi' ? 120 : v.kind === 'premature' ? 100 : 90;
    var paidDays = v.kind === 'multi' ? 75 : 60;
    var restDays = days - paidDays;
    var daily = wage / 30, capDaily = Math.min(wage, cap) / 30;
    var insurance, company;
    if (v.size === 'large') { company = daily * paidDays; insurance = capDaily * restDays; }
    else { insurance = capDaily * days; company = (daily - capDaily) * paidDays; }
    return {
      head: { label: '휴가 기간에 받는 금액', value: won(company + insurance) },
      rows: [
        { l: '월 통상임금', v: won(wage) },
        { l: '휴가 일수', v: days + '일' },
        { l: '처음 ' + paidDays + '일 (통상임금 100%)', v: won(daily * paidDays) },
        { l: '나머지 ' + restDays + '일 (월 상한 ' + comma(cap) + '원)', v: won(capDaily * restDays) },
        { l: '고용보험에서 받는 금액', v: won(insurance), k: 'sep' },
        { l: '회사에서 받는 금액', v: won(company) }
      ],
      note: R.year + '년 기준 추정치입니다.' + (R.year >= 2027 ? ' 2027년 상한액은 확정 고시 전이라 최저임금 월 환산액으로 계산했습니다.' : '') + ' 통상임금이 최저임금보다 낮으면 최저임금 기준으로 받습니다.'
    };
  };

  // ───────── 상황별 한 번에 ─────────
  CALC['quit-all'] = function (v) {
    var s = pd(v.start), e = pd(v.end), pay = num(v.pay);
    if (!s || !e) return { empty: '입사일과 퇴사일을 입력해 주세요.' };
    if (e < s) return { error: '퇴사일이 입사일보다 빠릅니다. 날짜를 다시 확인해 주세요.' };
    if (pay <= 0) return { empty: '세전 월급을 입력해 주세요.' };
    var worked = dayDiff(s, addDays(e, 1));
    var sevR = CALC['severance']({ start: v.start, end: v.end, pay3: pay * 3 });
    var sev = worked >= 365 ? Number(String(sevR.head.value).replace(/[^0-9]/g, '')) : 0;
    var dayWage = pay / 209 * 8;
    var leave = dayWage * num(v.leave);
    var fired = v.reason === 'fired', forced = fired || v.reason === 'forced';
    var notice = fired && worked >= 90 && num(v.noticed) < 30 ? dayWage * 30 : 0;
    var ub = 0, ubDays = 0, ubDaily = 0;
    if (forced && worked >= 180) {
      var period = worked < 365 ? 'y0' : worked < 365 * 3 ? 'y1' : worked < 365 * 5 ? 'y3' : worked < 365 * 10 ? 'y5' : 'y10';
      var u = CALC['unemployment-benefit']({ year: v.year, age: v.age, period: period, pay: pay, hours: 8, end: v.end });
      ub = Number(String(u.head.value).replace(/[^0-9]/g, ''));
      ubDays = parseInt(u.rows[5].v, 10); ubDaily = ub / ubDays;
    }
    var once = sev + leave + notice;
    var rows = [
      { l: '재직일수', v: comma(worked) + '일' },
      { l: '퇴직금', v: worked >= 365 ? won(sev) : '대상 아님 (1년 미만)', k: 'sep' },
      { l: '남은 연차수당 (' + fix(num(v.leave), 1) + '일)', v: won(leave) }
    ];
    if (fired) rows.push({ l: '해고예고수당', v: notice > 0 ? won(notice) : '대상 아님' });
    rows.push({ l: '퇴사 때 받는 돈 (세전)', v: won(once), k: 'sep' });
    rows.push({ l: '실업급여 (' + (ub > 0 ? ubDays + '일' : '대상 아님') + ')', v: ub > 0 ? won(ub) : '0원' });
    var body = [
      ['퇴직금', worked >= 365 ? won(sev) : '없음', '퇴사 후 14일 안에 지급'],
      ['남은 연차수당', won(leave), '퇴사 후 14일 안에 지급'],
    ];
    if (fired) body.push(['해고예고수당', notice > 0 ? won(notice) : '없음', worked < 90 ? '근무 3개월 미만은 대상 아님' : notice > 0 ? '30일 전에 알리지 않았을 때 30일분' : '30일 전에 통보받아 대상 아님']);
    body.push(['실업급여', ub > 0 ? '하루 ' + won(ubDaily) + ' × ' + ubDays + '일' : '없음', ub > 0 ? '고용센터에 신청, 4주마다 지급' : (forced ? '고용보험 가입 180일 이상이어야 받습니다.' : '자발적 퇴사는 원칙적으로 받지 못합니다.')]);
    var note = '주 40시간(월 209시간) 근무, 월급이 일정한 경우로 계산한 세전 추정치입니다.';
    if (!forced) note += ' 자발적 퇴사라도 임금체불, 통근 곤란, 괴롭힘 같은 정당한 사유가 있으면 실업급여를 받을 수 있습니다.';
    return { head: { label: '퇴사하면 받을 돈 합계', value: won(once + ub) }, rows: rows, note: note,
      table: { caption: '항목별 금액과 받는 시기', head: ['항목', '금액', '언제·어떻게'], body: body } };
  };

  CALC['baby-all'] = function (v) {
    var wage = num(v.wage), months = Math.round(num(v.months));
    if (wage <= 0) return { empty: '월 통상임금을 입력해 주세요.' };
    if (months > 18) return { error: '육아휴직은 자녀 1명당 최대 18개월까지 쓸 수 있습니다.' };
    var n = function (r) { return Number(String(r.head.value).replace(/[^0-9]/g, '')); };
    var mat = CALC['maternity-leave-pay']({ year: v.year, wage: wage, kind: v.kind, size: v.size });
    var matPay = n(mat), matDays = v.kind === 'multi' ? 120 : v.kind === 'premature' ? 100 : 90;
    var par = months > 0 ? CALC['parental-leave-pay']({ wage: wage, months: months, type: v.type }) : null;
    var parPay = par ? n(par) : 0;
    var total = matPay + parPay, span = matDays / 30 + months;
    var usual = wage * span;
    var body = [['출산전후휴가 ' + matDays + '일', '통상임금 100% (일부 상한)', won(matPay)]];
    if (par) par.table.body.forEach(function (b) { body.push(['육아휴직 ' + b[0], b[1] + ' (상한 ' + b[2] + ')', b[3]]); });
    return {
      head: { label: '출산휴가 + 육아휴직 받을 돈', value: won(total) },
      rows: [
        { l: '월 통상임금', v: won(wage) },
        { l: '쉬는 기간', v: '약 ' + fix(span, 1) + '개월' },
        { l: '출산전후휴가 급여 (' + matDays + '일)', v: won(matPay), k: 'sep' },
        { l: '육아휴직 급여 (' + months + '개월)', v: won(parPay) },
        { l: '월평균 받는 돈', v: won(total / span), k: 'sep' },
        { l: '평소 급여 대비', v: fix(total / usual * 100, 0) + '%' }
      ],
      note: '출산휴가에 이어 육아휴직을 쓰는 경우의 추정치입니다. 육아휴직 급여는 세금을 떼지 않습니다. 배우자가 따로 받는 급여는 포함하지 않았습니다.',
      table: { caption: '기간별 받는 돈', head: ['기간', '기준', '받는 금액'], body: body }
    };
  };

  // 4대보험: 근로자·사업주 부담 (국민연금·건강·장기요양은 반반, 고용보험은 사업주가 고용안정·직업능력개발 보험료를 더 냄, 산재는 사업주만)
  var EMP_EXTRA = { u150: 0.0025, prio: 0.0045, u1000: 0.0065, big: 0.0085 };
  CALC['social-insurance'] = function (v) {
    var monthly = num(v.monthly);
    if (monthly <= 0) return { empty: '월 급여를 입력해 주세요.' };
    var p = netPay({ year: v.year, monthly: monthly, nontax: v.nontax, family: 1, kids: 0 });
    var R = rateOf(v.year), r = R.r, base = p.taxable;
    var extraRate = EMP_EXTRA[v.size] != null ? EMP_EXTRA[v.size] : EMP_EXTRA.u150;
    var empBoss = floor10(base * r.emp) + floor10(base * extraRate);
    var accRate = Math.max(0, num(v.accident)) / 100, acc = floor10(base * accRate);
    var me = p.pension + p.health + p.care + p.emp, boss = p.pension + p.health + p.care + empBoss + acc;
    var pct = function (x) { return String(+(x * 100).toFixed(3)) + '%'; };
    var body = [
      ['국민연금', pct(r.pension * 2) + ' (반반)', won(p.pension), won(p.pension), won(p.pension * 2)],
      ['건강보험', pct(r.health * 2) + ' (반반)', won(p.health), won(p.health), won(p.health * 2)],
      ['장기요양보험', '건강보험료의 ' + fix(r.care * 100, 2) + '%', won(p.care), won(p.care), won(p.care * 2)],
      ['고용보험', '근로자 ' + pct(r.emp) + ' / 사업주 ' + pct(r.emp + extraRate), won(p.emp), won(empBoss), won(p.emp + empBoss)],
      ['산재보험', accRate > 0 ? '사업주 ' + pct(accRate) : '업종별 요율 입력 시 계산', '0원', won(acc), won(acc)]
    ];
    var note = R.year + '년 요율 기준입니다. 보험료는 비과세를 뺀 월 보수에 매기고, 항목마다 10원 미만을 버립니다. 국민연금은 기준소득월액 ' + comma(r.pLow) + '~' + comma(r.pHigh) + '원 안에서 계산합니다.';
    if (accRate <= 0) note += ' 산재보험료는 업종마다 달라 요율을 넣어야 계산됩니다.';
    return {
      head: { label: '근로자 부담 4대보험료 (월)', value: won(me) },
      rows: [
        { l: '보험료 기준 월 보수', v: won(base) },
        { l: '국민연금', v: won(p.pension), k: 'sep' },
        { l: '건강보험', v: won(p.health) },
        { l: '장기요양보험', v: won(p.care) },
        { l: '고용보험', v: won(p.emp) },
        { l: '사업주 부담 합계 (월)', v: won(boss), k: 'sep' },
        { l: '근로자 + 사업주 (월)', v: won(me + boss) },
        { l: '근로자 부담 1년', v: won(me * 12) }
      ],
      note: note,
      table: { caption: '항목별 근로자·사업주 부담', head: ['항목', '요율', '근로자', '사업주', '합계'], body: body }
    };
  };

  var api = { CALC: CALC, RATES: RATES, simpleTax: simpleTax, netPay: netPay, rateOf: rateOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.CALC = CALC; root.CALC_RATES = RATES; root.CALC_NET = netPay; }
})(typeof window !== 'undefined' ? window : this);
