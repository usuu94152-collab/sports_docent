/* 설명 그림용 작은 아이소메트릭 판(diorama) 엔진.
   보드게임 판 위에서 장면이 한 단계씩 진행된다.
   - 움직임 줄이기 설정이면 마지막 장면(완성된 그림)만 보여 준다.
   - 화면에 들어오면 처음부터 자동으로 진행하고, 판을 누르면 다음 단계로 넘어간다.
   장면 정의는 각 페이지의 window.DIO_SCENES 에 있다. */
(function (root) {
  'use strict';
  var FONT = '"Pretendard Variable","Pretendard",-apple-system,BlinkMacSystemFont,"Noto Sans KR","Apple SD Gothic Neo",system-ui,sans-serif';
  var EDGE = 'rgba(30,35,45,.22)';
  var BRAND = '#ff5a3c', INK = '#1d1d1b', MUTE = '#6e6e69';

  /* ── 색 ── */
  var HC = {};
  function rgb(h) { return HC[h] || (HC[h] = [1, 3, 5].map(function (i) { return parseInt(h.slice(i, i + 2), 16); })); }
  function hex(a) { return '#' + a.map(function (v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }).join(''); }
  function shade(h, k) { var c = rgb(h); return hex(c.map(function (v) { return k > 0 ? v + (255 - v) * k : v * (1 + k); })); }
  function mix(a, b, t) { if (t <= 0) return a; if (t >= 1) return b; var A = rgb(a), B = rgb(b); return hex(A.map(function (v, i) { return v + (B[i] - v) * t; })); }
  function pal(c) { if (typeof c === 'object') return c; return { t: shade(c, .22), l: c, r: shade(c, -.17) }; }
  function mixP(A, B, t) { A = pal(A); B = pal(B); return { t: mix(A.t, B.t, t), l: mix(A.l, B.l, t), r: mix(A.r, B.r, t) }; }

  /* ── 움직임 곡선 ── */
  var E = {
    lin: function (p) { return p; },
    out: function (p) { return 1 - Math.pow(1 - p, 3); },
    in: function (p) { return p * p * p; },
    inOut: function (p) { return p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; },
    back: function (p) { var c = 1.70158; return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2); },
    bounce: function (p) { var n = 7.5625, d = 2.75; if (p < 1 / d) return n * p * p; if (p < 2 / d) return n * (p -= 1.5 / d) * p + .75; if (p < 2.5 / d) return n * (p -= 2.25 / d) * p + .9375; return n * (p -= 2.625 / d) * p + .984375; }
  };

  function Dio(spec, canvas) {
    var S = this;
    S.spec = spec; S.cv = canvas; S.ctx = canvas.getContext('2d');
    var W = S.W = 560;
    var nx = spec.nx || 10, ny = spec.ny || 10, pad = spec.pad == null ? 30 : spec.pad;
    var TW = S.TW = (W - 2 * pad) * 2 / (nx + ny), TH = S.TH = TW * .56, U = S.U = TW / 34;
    var TOP = spec.top == null ? 64 : spec.top, THK = 20 * Math.min(1.2, U);
    var OX = W / 2 - (nx - ny) * TW / 4, OY = TOP;
    S.H = spec.height || Math.round(TOP + (nx + ny) * TH / 2 + THK + (spec.bottom == null ? 18 : spec.bottom));
    S.now = 0; S.tweens = []; S.INSTANT = false; S.live = false;
    function P(x, y, z) { return [OX + (x - y) * TW / 2, OY + (x + y) * TH / 2 - (z || 0) * U]; }
    S.P = P;
    var ctx = S.ctx;

    /* 트윈 */
    S.to = function (o, props, dur, delay, ease) {
      if (S.INSTANT) { for (var k in props) o[k] = props[k]; return; }
      S.tweens.push({ o: o, props: props, dur: dur == null ? 500 : dur, start: S.now + (delay || 0), ease: ease || E.out, from: null });
    };
    S.after = function (delay, fn) { if (S.INSTANT) { fn(); return; } S.tweens.push({ fn: fn, start: S.now + delay }); };
    function step() {
      S.tweens.slice().forEach(function (t) {
        if (S.now < t.start) return;
        var kill = function () { var i = S.tweens.indexOf(t); if (i >= 0) S.tweens.splice(i, 1); };
        if (t.fn) { kill(); t.fn(); return; }
        if (!t.from) { t.from = {}; for (var k in t.props) t.from[k] = t.o[k]; }
        var p = t.dur ? Math.min(1, (S.now - t.start) / t.dur) : 1, e = t.ease(p);
        for (var k2 in t.props) t.o[k2] = t.from[k2] + (t.props[k2] - t.from[k2]) * e;
        if (p >= 1) kill();
      });
    }
    S.tick = function (now) { S.now = now; step(); };

    /* 세계 */
    S.reset = function () { S.tweens = []; S.floor = []; S.objs = []; S.over = []; S.R = {}; };
    S.reset();
    S.obj = function (type, x, y, o) { var b = { type: type, x: x, y: y, z: 0, dy: 0, a: 1, s: 1, g: 0, bias: 0 }; for (var k in o) b[k] = o[k]; S.objs.push(b); return b; };
    S.deco = function (o) { var b = { a: 1, s: 1, p: 1 }; for (var k in o) b[k] = o[k]; S.floor.push(b); return b; };
    S.label = function (o) { var b = { a: 0, p: 0, dx: 0, dy: 24, tone: 'ink' }; for (var k in o) b[k] = o[k]; S.over.push(b); return b; };
    S.bubble = function (o) { var b = { kind: 'bub', a: 0, s: 0, oz: 30 }; for (var k in o) b[k] = o[k]; S.over.push(b); return b; };

    /* 자주 쓰는 동작 */
    S.show = function (l, d) { S.to(l, { a: 1, p: 1 }, 650, d || 0, E.out); };
    S.hide = function (l, d) { S.to(l, { a: 0 }, 300, d || 0); };
    S.fadeIn = function (o, d, dur) { o.a = 0; S.to(o, { a: 1 }, dur || 400, d || 0); };
    S.drop = function (o, d, h, dur) { o.dy = -(h || 120); o.a = 0; S.to(o, { a: 1 }, 120, d || 0); S.to(o, { dy: 0 }, dur || 600, d || 0, E.bounce); };
    S.hop = function (o, d, h) { S.to(o, { dy: -(h || 7) }, 140, d || 0, E.out); S.after((d || 0) + 140, function () { S.to(o, { dy: 0 }, 360, 0, E.bounce); }); };
    S.pop = function (o, d) { o.s = 0; o.a = 0; S.to(o, { a: 1 }, 150, d || 0); S.to(o, { s: 1 }, 520, d || 0, E.back); };
    S.walk = function (o, x, y, d, dur, hops) {
      d = d || 0; dur = dur || 1200;
      S.to(o, { x: x, y: y }, dur, d, E.inOut);
      var n = hops == null ? Math.max(2, Math.round(dur / 230)) : hops;
      for (var k = 0; k < n; k++) S.hop(o, d + k * dur / n, 5);
    };
    S.fly = function (o, x, y, z, d, dur, arc) {
      d = d || 0; dur = dur || 650; arc = arc == null ? 30 : arc;
      S.to(o, { a: 1 }, 80, d); S.to(o, { x: x, y: y, z: z }, dur, d, E.inOut);
      S.to(o, { dy: -arc }, dur / 2, d, E.out); S.after(d + dur / 2, function () { S.to(o, { dy: 0 }, dur / 2, 0, E.in); });
    };

    /* 그리기 기본 */
    function poly(pts, fill, stroke, lw) { ctx.beginPath(); pts.forEach(function (p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.closePath(); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || .6; ctx.stroke(); } }
    function sp(x, y, z, dy) { var q = P(x, y, z); q[1] += dy || 0; return q; }
    function box(G, c) {
      c = pal(c);
      var x = G.x, y = G.y, z = G.z, w = G.w, d = G.d, h = G.h, dy = G.dy;
      var Lb = sp(x - w / 2, y + d / 2, z, dy), Fb = sp(x + w / 2, y + d / 2, z, dy), Rb = sp(x + w / 2, y - d / 2, z, dy);
      var Lt = sp(x - w / 2, y + d / 2, z + h, dy), Ft = sp(x + w / 2, y + d / 2, z + h, dy), Rt = sp(x + w / 2, y - d / 2, z + h, dy), Bt = sp(x - w / 2, y - d / 2, z + h, dy);
      poly([Lt, Ft, Fb, Lb], c.l, EDGE); poly([Ft, Rt, Rb, Fb], c.r, EDGE); poly([Bt, Lt, Ft, Rt], c.t, EDGE);
    }
    function fp(G, face, u, v) { return face === 'l' ? sp(G.x - G.w / 2 + G.w * u, G.y + G.d / 2, G.z + G.h * v, G.dy) : sp(G.x + G.w / 2, G.y + G.d / 2 - G.d * u, G.z + G.h * v, G.dy); }
    function fr(G, face, u0, u1, v0, v1, fill) { poly([fp(G, face, u0, v0), fp(G, face, u1, v0), fp(G, face, u1, v1), fp(G, face, u0, v1)], fill); }
    function dot(q, r, fill) { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(q[0], q[1], Math.max(.1, r), 0, Math.PI * 2); ctx.fill(); }
    function line(a, b, color, w) { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
    S.box = box; S.poly = poly; S.sp = sp; S.fr = fr; S.fp = fp; S.dot = dot; S.line = line;

    function head(o, hz, s) {
      var hp = sp(o.x, o.y, hz, o.dy), r = 5.2 * s * U;
      dot(hp, r, o.skin || '#f0d3ae');
      if (o.hair !== 'none') { ctx.fillStyle = o.hair || '#2b2723'; ctx.beginPath(); ctx.arc(hp[0], hp[1] - .4, r * 1.04, Math.PI * 1.02, Math.PI * 1.98); ctx.fill(); }
      if (o.cap) {
        ctx.fillStyle = o.cap; ctx.beginPath(); ctx.arc(hp[0], hp[1] - .6 * U, r * 1.1, Math.PI * 1.0, Math.PI * 2.0); ctx.fill();
        var f = o.face || 1; ctx.beginPath(); ctx.ellipse(hp[0] + f * r * .9, hp[1] - .6 * U, r * .75, r * .28, 0, 0, Math.PI * 2); ctx.fill();
      }
      if (o.headset) { ctx.strokeStyle = '#222'; ctx.lineWidth = 1.6 * U; ctx.beginPath(); ctx.arc(hp[0], hp[1], r * 1.18, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke(); dot([hp[0] - r * 1.1, hp[1] + r * .2], 2.2 * U, '#222'); }
      return hp;
    }

    var DRAW = S.DRAW = {
      /* 사람: c=옷 색, legs=바지 색, cap, tie, headset, arm=[dx,dy] (가리키는 팔) */
      person: function (o) {
        var s = o.s, c = mixP(o.c || '#6d93c6', '#bdb7ad', o.g), hh = (o.h || 17) * s;
        var legs = o.legs ? mixP(o.legs, '#bdb7ad', o.g) : null;
        var G = { x: o.x, y: o.y, z: o.z, w: .32 * s, d: .32 * s, h: hh, dy: o.dy };
        if (o.sit) { G.h = hh * .62; }
        if (legs && !o.sit) { box({ x: o.x, y: o.y, z: o.z, w: G.w, d: G.d, h: hh * .42, dy: o.dy }, legs); box({ x: o.x, y: o.y, z: o.z + hh * .42, w: G.w, d: G.d, h: hh * .58, dy: o.dy }, c); }
        else box(G, c);
        if (o.tie) fr({ x: G.x, y: G.y, z: G.z + (legs ? 0 : 0), w: G.w, d: G.d, h: hh, dy: o.dy }, 'l', .42, .58, .5, .95, o.tie);
        if (o.vest) fr({ x: G.x, y: G.y, z: G.z, w: G.w, d: G.d, h: hh, dy: o.dy }, 'l', .0, .3, .45, .95, o.vest);
        if (o.num) fr(G, 'l', .3, .7, .55, .85, o.num);
        var hp = head(o, o.z + G.h + 5.2 * s, s);
        if (o.arm) {
          var sh = sp(o.x, o.y + .05, o.z + G.h * .86, o.dy);
          var ex = sp(o.x + o.arm[0], o.y + o.arm[1], o.z + G.h * .86 + (o.arm[2] || 0), o.dy);
          ctx.lineCap = 'round'; line(sh, ex, c.l, 3.2 * U * s); dot(ex, 2 * U * s, o.skin || '#f0d3ae'); ctx.lineCap = 'butt';
        }
        if (o.arms) { // 두 팔 위로
          ctx.lineCap = 'round';
          [-1, 1].forEach(function (k) { var a = sp(o.x - k * .08, o.y + k * .08, o.z + G.h * .88, o.dy), b = sp(o.x - k * .22, o.y + k * .22, o.z + G.h + 12 * s, o.dy); line(a, b, c.l, 3 * U * s); dot(b, 2 * U * s, o.skin || '#f0d3ae'); });
          ctx.lineCap = 'butt';
        }
        if (o.lie) {}
        return hp;
      },
      /* 누운/쓰러진 사람 (몸이 x 방향으로 누움) */
      lying: function (o) {
        var s = o.s, c = pal(o.c || '#6d93c6');
        box({ x: o.x, y: o.y, z: o.z, w: .95 * s, d: .3 * s, h: 5 * s, dy: o.dy }, c);
        var hp = sp(o.x + .6 * s * (o.face || 1), o.y, o.z + 4 * s, o.dy); dot(hp, 5 * s * U, o.skin || '#f0d3ae');
        ctx.fillStyle = o.hair || '#2b2723'; ctx.beginPath(); ctx.arc(hp[0], hp[1], 5.2 * s * U, Math.PI * .1, Math.PI * .9, true); ctx.fill();
      },
      block: function (o) {
        var s = o.s; if (s <= .01) return;
        var G = { x: o.x, y: o.y, z: o.z, w: (o.w || 1) * s, d: (o.d || 1) * s, h: (o.h || 10) * s, dy: o.dy };
        box(G, o.g ? mixP(o.c || '#bdb7ad', '#bdb7ad', o.g) : (o.c || '#bdb7ad'));
        if (o.win) for (var i = 0; i < o.win; i++) fr(G, 'l', .12 + i * (.76 / o.win), .12 + i * (.76 / o.win) + .76 / o.win * .7, .45, .75, o.winc || '#e3edf8');
        if (o.stripe) fr(G, 'l', 0, 1, o.stripe[0], o.stripe[1], o.stripe[2]);
      },
      ball: function (o) { var q = sp(o.x, o.y, o.z + 2.4, o.dy); dot(q, 2.6 * U, o.c || '#ffffff'); ctx.strokeStyle = '#6b6b6b'; ctx.lineWidth = .8; ctx.beginPath(); ctx.arc(q[0], q[1], 2.6 * U, 0, 7); ctx.stroke(); },
      gate: function (o) {
        var s = o.s, ph = (o.h || 22) * s, pw = .12, wd = o.wd || .9, c = o.c || '#f3f3f0';
        if (o.dir === 'x') {
          box({ x: o.x - wd / 2, y: o.y, z: o.z, w: pw, d: pw, h: ph, dy: o.dy }, c); box({ x: o.x + wd / 2, y: o.y, z: o.z, w: pw, d: pw, h: ph, dy: o.dy }, c);
          box({ x: o.x, y: o.y, z: o.z + ph, w: wd + pw, d: pw, h: 3 * s, dy: o.dy }, c);
        } else {
          box({ x: o.x, y: o.y - wd / 2, z: o.z, w: pw, d: pw, h: ph, dy: o.dy }, c); box({ x: o.x, y: o.y + wd / 2, z: o.z, w: pw, d: pw, h: ph, dy: o.dy }, c);
          box({ x: o.x, y: o.y, z: o.z + ph, w: pw, d: wd + pw, h: 3 * s, dy: o.dy }, c);
        }
      },
      /* 산: 피라미드, snow=0~1 눈 덮인 정도 */
      mount: function (o) {
        var s = o.s; if (s <= .01) return;
        var w = (o.w || .9) * s, h = (o.h || 26) * s, x = o.x, y = o.y, z = o.z;
        var L = sp(x - w / 2, y + w / 2, z, o.dy), F = sp(x + w / 2, y + w / 2, z, o.dy), Rr = sp(x + w / 2, y - w / 2, z, o.dy), A = sp(x, y, z + h, o.dy);
        var rock = pal(o.c || '#8a9bb0');
        poly([L, F, A], rock.l, EDGE); poly([F, Rr, A], rock.r, EDGE);
        var k = o.snow == null ? 0 : o.snow;
        if (k > .01) {
          var f = .45 * k, m = function (P1) { return [A[0] + (P1[0] - A[0]) * f, A[1] + (P1[1] - A[1]) * f]; };
          poly([m(L), m(F), A], '#ffffff', EDGE); poly([m(F), m(Rr), A], '#e6ecf3', EDGE);
        }
      },
      cup: function (o) {
        var s = o.s; if (s <= .01) return;
        box({ x: o.x, y: o.y, z: o.z, w: .5 * s, d: .5 * s, h: 4 * s, dy: o.dy }, '#b58a3c');
        box({ x: o.x, y: o.y, z: o.z + 4 * s, w: .14 * s, d: .14 * s, h: 7 * s, dy: o.dy }, '#d4a43e');
        box({ x: o.x, y: o.y, z: o.z + 11 * s, w: .5 * s, d: .5 * s, h: 11 * s, dy: o.dy }, o.c || '#f4c04e');
      },
      sign: function (o) { /* 세운 판 (전광판·현수막) */
        var s = o.s; if (s <= .01) return;
        var G = { x: o.x, y: o.y, z: o.z + (o.lift || 0), w: (o.w || 1.6) * s, d: .12 * s, h: (o.h || 22) * s, dy: o.dy };
        if (o.lift) { box({ x: o.x - G.w * .35, y: o.y, z: o.z, w: .08, d: .08, h: o.lift, dy: o.dy }, '#77777f'); box({ x: o.x + G.w * .35, y: o.y, z: o.z, w: .08, d: .08, h: o.lift, dy: o.dy }, '#77777f'); }
        box(G, o.c || '#2f3a52');
        fr(G, 'l', .07, .93, .12, .88, o.face || '#e3edf8');
        if (o.text) { var c = fp(G, 'l', .5, .5); o._tp = c; }
      },
      drop: function (o) { var q = sp(o.x, o.y, o.z, o.dy); ctx.fillStyle = o.c || '#4aa3e0'; ctx.beginPath(); ctx.moveTo(q[0], q[1] - 6 * U); ctx.quadraticCurveTo(q[0] + 4 * U, q[1], q[0], q[1] + 2 * U); ctx.quadraticCurveTo(q[0] - 4 * U, q[1], q[0], q[1] - 6 * U); ctx.fill(); },
      custom: function (o) { o.draw(S, o); }
    };

    function drawDeco(d) {
      if (d.a <= .001) return;
      ctx.globalAlpha = d.a;
      if (d.type === 'tile') {
        var cx = (d.x0 + d.x1) / 2, cy = (d.y0 + d.y1) / 2, s = d.s, q = function (gx, gy) { return P(cx + (gx - cx) * s, cy + (gy - cy) * s, d.z || 0); };
        var pts = [q(d.x0, d.y0), q(d.x1, d.y0), q(d.x1, d.y1), q(d.x0, d.y1)];
        poly(pts, d.fill);
        if (d.stroke) { if (d.dash) ctx.setLineDash(d.dash); poly(pts, null, d.stroke, d.lw || 1); ctx.setLineDash([]); }
      } else if (d.type === 'poly') {
        poly(d.pts.map(function (p) { return P(p[0], p[1], d.z || 0); }), d.fill, d.stroke, d.lw);
      } else if (d.type === 'line') {
        if (d.dash) ctx.setLineDash(d.dash);
        ctx.strokeStyle = d.color || '#fff'; ctx.lineWidth = (d.w || 2) * U; ctx.lineCap = 'round'; ctx.beginPath();
        d.pts.forEach(function (p, i) { var q = P(p[0], p[1], d.z || 0); if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); });
        ctx.stroke(); ctx.setLineDash([]); ctx.lineCap = 'butt';
      } else if (d.type === 'ring' || d.type === 'disc') {
        var c = P(d.x, d.y, d.z || 0), rx = d.r * TW * .72 * d.s, ry = d.r * TH * .72 * d.s;
        ctx.beginPath(); ctx.ellipse(c[0], c[1], rx, ry, 0, 0, Math.PI * 2);
        if (d.type === 'disc') { ctx.fillStyle = d.fill; ctx.fill(); if (d.stroke) { ctx.strokeStyle = d.stroke; ctx.lineWidth = 1; ctx.stroke(); } }
        else { ctx.setLineDash([3, 3]); ctx.strokeStyle = d.color || '#3a3a36'; ctx.lineWidth = 1.6; ctx.stroke(); ctx.setLineDash([]); }
      } else if (d.type === 'path') {
        if (d.p <= .001) return;
        var pts2 = [], i, a = d.pts[0], b = d.pts[1], cc = d.pts[2];
        for (i = 0; i <= 40; i++) { var t = i / 40; pts2.push(P((1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * b[0] + t * t * cc[0], (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * b[1] + t * t * cc[1], d.z || 0)); }
        var len = 0, seg = []; for (i = 1; i < pts2.length; i++) { var l = Math.hypot(pts2[i][0] - pts2[i - 1][0], pts2[i][1] - pts2[i - 1][1]); seg.push(l); len += l; }
        var left = len * d.p, tip = pts2[0], dir = [1, 0];
        ctx.strokeStyle = d.color || '#2a2a28'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(pts2[0][0], pts2[0][1]);
        for (i = 1; i < pts2.length && left > 0; i++) { var f = Math.min(1, left / seg[i - 1]); tip = [pts2[i - 1][0] + (pts2[i][0] - pts2[i - 1][0]) * f, pts2[i - 1][1] + (pts2[i][1] - pts2[i - 1][1]) * f]; dir = [pts2[i][0] - pts2[i - 1][0], pts2[i][1] - pts2[i - 1][1]]; ctx.lineTo(tip[0], tip[1]); left -= seg[i - 1]; }
        ctx.stroke(); ctx.setLineDash([]);
        var m = Math.hypot(dir[0], dir[1]) || 1, ux = dir[0] / m, uy = dir[1] / m;
        poly([[tip[0] + ux * 5, tip[1] + uy * 5], [tip[0] - ux * 3 - uy * 4, tip[1] - uy * 3 + ux * 4], [tip[0] - ux * 3 + uy * 4, tip[1] - uy * 3 - ux * 4]], d.color || '#2a2a28');
      } else if (d.type === 'custom') d.draw(S, d);
    }

    function drawBoard() {
      var T = THK, A = P(0, 0), B = P(nx, 0), C = P(nx, ny), D = P(0, ny), dn = function (p, t) { return [p[0], p[1] + t]; };
      ctx.save(); ctx.shadowColor = 'rgba(80,58,28,.25)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 14; poly([D, C, B, dn(B, T), dn(C, T), dn(D, T)], '#7a5c40'); ctx.restore();
      [[0, .18, '#e6dbc6', '#d8cbb3'], [.18, .41, '#cfb28c', '#bea079'], [.41, .68, '#aa8761', '#997751'], [.68, 1, '#806247', '#6e543c']].forEach(function (r) {
        poly([dn(D, r[0] * T), dn(C, r[0] * T), dn(C, r[1] * T), dn(D, r[1] * T)], r[2]); poly([dn(C, r[0] * T), dn(B, r[0] * T), dn(B, r[1] * T), dn(C, r[1] * T)], r[3]);
      });
      poly([A, B, C, D], spec.boardColor || '#f2eadb');
      if (spec.grid !== false) {
        ctx.strokeStyle = 'rgba(150,128,96,.15)'; ctx.lineWidth = .8;
        for (var i = 1; i < nx; i++) line(P(i, 0), P(i, ny), 'rgba(150,128,96,.15)', .8);
        for (var j = 1; j < ny; j++) line(P(0, j), P(nx, j), 'rgba(150,128,96,.15)', .8);
      }
      ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(D[0], D[1]); ctx.lineTo(C[0], C[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
    }

    /* 이름표·말풍선: 화면(CSS 픽셀) 기준으로 그려서 휴대폰에서도 글자 크기가 그대로다 */
    function drawOver(l, k, cssW) {
      if (l.a <= .001) return;
      var fs = cssW <= 420 ? 14 : 13.5;
      var anchor;
      if (l.o) { var oz = typeof l.oz === 'function' ? l.oz() : (l.oz || 0); anchor = sp(l.o.x + (l.ox || 0), l.o.y + (l.oy || 0), l.o.z + oz, l.o.dy); }
      else anchor = P(l.x, l.y, l.z || 0);
      var ax = anchor[0] * k, ay = anchor[1] * k;
      ctx.globalAlpha = l.a;
      ctx.font = '800 ' + fs + 'px ' + FONT; ctx.textBaseline = 'middle';
      if (l.kind === 'bub') {
        var tw = ctx.measureText(l.text).width, bw = tw + 18, bh = fs + 12, s = l.s;
        var bx = Math.max(4, Math.min(cssW - 4 - bw, ax - bw / 2 + (l.dx || 0))), by = ay - bh - 12;
        ctx.save(); ctx.translate(bx + bw / 2, by + bh); ctx.scale(s, s); ctx.translate(-(bx + bw / 2), -(by + bh));
        ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, 8); else ctx.rect(bx, by, bw, bh);
        var tx0 = Math.max(bx + 8, Math.min(bx + bw - 8, ax));
        ctx.moveTo(tx0 - 5, by + bh); ctx.lineTo(ax, ay - 4); ctx.lineTo(tx0 + 5, by + bh);
        ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = '#2a2a28'; ctx.lineWidth = 1.2; ctx.stroke();
        ctx.fillStyle = l.tone === 'brand' ? BRAND : INK; ctx.textAlign = 'center'; ctx.fillText(l.text, bx + bw / 2, by + bh / 2 + .5);
        ctx.restore(); return;
      }
      var dy = l.dy, dx = l.dx, ey = ay - dy, L1 = Math.abs(dy), L2 = Math.abs(dx), d = l.p * (L1 + L2);
      ctx.strokeStyle = '#2a2a28'; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(ax, ay);
      if (d <= L1) ctx.lineTo(ax, ay - Math.sign(dy) * d); else { ctx.lineTo(ax, ey); ctx.lineTo(ax + Math.sign(dx) * (d - L1), ey); }
      ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ax, ay, 2.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      var ta = Math.max(0, (l.p - .55) / .45); if (ta <= 0) return;
      ctx.globalAlpha = l.a * ta;
      var lines = String(l.text).split('\n'), w = 0;
      lines.forEach(function (t) { w = Math.max(w, ctx.measureText(t).width); });
      var tx = ax + dx, ty = ey, align;
      if (dx === 0) { align = 'center'; ty = ey - (dy > 0 ? 1 : -1) * (fs * .55 + 4) - (dy > 0 ? (lines.length - 1) * fs * 1.25 : 0); }
      else { align = dx < 0 ? 'right' : 'left'; tx += dx < 0 ? -5 : 5; ty -= (lines.length - 1) * fs * 1.25 / 2; }
      var left = align === 'left' ? tx : align === 'right' ? tx - w : tx - w / 2;
      var shift = 0; if (left < 4) shift = 4 - left; if (left + w > cssW - 4) shift = cssW - 4 - w - left;
      tx += shift; ctx.textAlign = align;
      ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,255,255,.95)';
      lines.forEach(function (t, i) {
        var yy = ty + i * fs * 1.25;
        ctx.strokeText(t, tx, yy);
        ctx.fillStyle = l.tone === 'brand' ? BRAND : l.tone === 'mute' ? MUTE : INK;
        if (l.tone === 'mute') ctx.font = '700 ' + fs + 'px ' + FONT;
        ctx.fillText(t, tx, yy);
      });
    }

    S.draw = function (cssW, dpr) {
      dpr = dpr || 1;
      var k = cssW / W;
      ctx.setTransform(k * dpr, 0, 0, k * dpr, 0, 0); ctx.clearRect(0, 0, W, S.H); ctx.globalAlpha = 1;
      drawBoard();
      S.floor.forEach(drawDeco); ctx.globalAlpha = 1;
      S.objs.slice().sort(function (a, b) { return (a.x + a.y + a.bias) - (b.x + b.y + b.bias); }).forEach(function (o) { if (o.a <= .001) return; ctx.globalAlpha = o.a; DRAW[o.type](o); });
      ctx.globalAlpha = 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      S.over.forEach(function (l) { drawOver(l, k, cssW); });
      ctx.globalAlpha = 1;
    };

    S.nBeats = spec.beats.length;
    S.build = function (b, animLast) {
      S.reset(); S.INSTANT = true; spec.setup(S, S.R);
      for (var i = 0; i < b; i++) spec.beats[i](S, S.R);
      S.INSTANT = !animLast; spec.beats[b](S, S.R); S.INSTANT = false; S.beat = b;
    };
    S.next = function () { if (S.beat < S.nBeats - 1) { S.beat++; spec.beats[S.beat](S, S.R); return true; } return false; };
    S.busy = function () { return S.tweens.length > 0 || !!spec.live; };
  }

  Dio.E = E; Dio.pal = pal; Dio.shade = shade; Dio.mix = mix;
  root.Dio = Dio;

  /* ── 페이지 연결 ── */
  if (typeof document === 'undefined') return;
  function mountAll() {
    var scenes = root.DIO_SCENES || {};
    var reduce = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.querySelectorAll('.dio[data-scene]').forEach(function (el) {
      var spec = scenes[el.getAttribute('data-scene')]; if (!spec) return;
      var stage = el.querySelector('.dio-stage'), cv = document.createElement('canvas');
      cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', el.getAttribute('data-label') || '');
      stage.appendChild(cv);
      var D = new Dio(spec, cv), steps = el.querySelectorAll('.dio-steps li'), raf = 0, timer = 0, playing = false;
      var BEAT = spec.beatMs || 2400;
      function size() {
        var w = stage.clientWidth || 560, dpr = root.devicePixelRatio || 1;
        cv.style.width = w + 'px'; cv.style.height = (w * D.H / D.W) + 'px';
        cv.width = Math.round(w * dpr); cv.height = Math.round(w * D.H / D.W * dpr);
        D.draw(w, dpr);
      }
      function mark() { el.classList.toggle('play', playing); steps.forEach(function (li, i) { li.classList.toggle('on', playing && i === D.beat); li.classList.toggle('done', playing && i < D.beat); }); }
      function loop(t) { D.tick(t); D.draw(stage.clientWidth || 560, root.devicePixelRatio || 1); raf = (D.busy() || playing) ? requestAnimationFrame(loop) : 0; }
      function kick() { if (!raf) raf = requestAnimationFrame(loop); }
      function sched() { clearTimeout(timer); if (D.beat < D.nBeats - 1) timer = setTimeout(function () { D.next(); mark(); kick(); sched(); }, BEAT); else timer = setTimeout(function () { playing = false; mark(); }, BEAT); }
      function play() { if (reduce) return; playing = true; D.now = performance.now(); D.build(0, true); mark(); kick(); sched(); }
      D.build(D.nBeats - 1, false); size(); mark();
      if (root.ResizeObserver) new ResizeObserver(size).observe(stage); else root.addEventListener('resize', size);
      if (!reduce) {
        var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { play(); io.disconnect(); } }); }, { threshold: .35 });
        io.observe(el);
        stage.addEventListener('click', function () { if (!playing) { play(); return; } if (D.next()) { mark(); kick(); sched(); } });
      }
      var fig = el.closest('figure'), rb = fig && fig.querySelector('.ig-replay');
      if (rb) rb.addEventListener('click', function () { if (reduce) return; play(); });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountAll); else mountAll();
})(typeof window !== 'undefined' ? window : this);
