/* ============================================================
 * 归元阵 · 画面素材（全部用 Canvas 2D 手绘，无图片依赖）
 *   纸面、山岩、阵眼、墨池、流云道、传送阵、机关枢、石门、
 *   灵石、小道童、粒子与图例小图标
 * ============================================================ */
window.GY = window.GY || {};
(function (GY) {
  'use strict';

  var TAU = Math.PI * 2;
  var KAI = '"STKaiti", "KaiTi", "Kaiti SC", "Noto Serif SC", "Songti SC", "SimSun", serif';

  var PAL = {
    paper: '#f2e6cd',
    paper2: '#ecdcbe',
    ink: '#2a241f',
    cinnabar: '#b8402f',
    cinnabarLight: '#dd6a52',
    gold: '#c8963c',
    goldLight: '#f1d28c',
    jade: '#3f7d6e',
    jadeDark: '#1f4a42',
    jadeLight: '#8fc9b5',
    bronze: '#a97c3a',
    bronzeDark: '#6e4d22',
    bronzeLight: '#e6c27a'
  };

  function hash(r, c) {
    var h = (r * 374761393 + c * 668265263) ^ 0x5bf03635;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return (h ^ (h >>> 16)) >>> 0;
  }
  function rnd(seed) {
    var x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }
  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* ---------- 地面 ---------- */
  function drawFloor(ctx, x, y, s, r, c) {
    ctx.fillStyle = ((r + c) & 1) ? '#f1e5cc' : '#eee0c3';
    ctx.fillRect(x, y, s, s);
    /* 纸纤维与墨点 */
    var seed = hash(r, c);
    ctx.fillStyle = 'rgba(96, 70, 40, 0.07)';
    for (var k = 0; k < 2; k++) {
      var px = x + (0.15 + rnd(seed + k * 5.3) * 0.7) * s;
      var py = y + (0.15 + rnd(seed + k * 9.1 + 2) * 0.7) * s;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(0.6, s * 0.014), 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(96, 70, 40, 0.075)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);
  }

  /* ---------- 山岩 ---------- */
  function drawWall(ctx, x, y, s, r, c) {
    var inset = s * 0.035;
    var w = s - inset * 2;
    var rad = s * 0.2;
    var g = ctx.createLinearGradient(x, y, x + s * 0.3, y + s);
    g.addColorStop(0, '#4f453a');
    g.addColorStop(0.45, '#342c25');
    g.addColorStop(1, '#1b1613');
    rr(ctx, x + inset, y + inset, w, w, rad);
    ctx.fillStyle = g;
    ctx.fill();

    ctx.save();
    rr(ctx, x + inset, y + inset, w, w, rad);
    ctx.clip();
    var hg = ctx.createLinearGradient(x, y, x, y + s * 0.5);
    hg.addColorStop(0, 'rgba(255, 236, 200, 0.17)');
    hg.addColorStop(1, 'rgba(255, 236, 200, 0)');
    ctx.fillStyle = hg;
    ctx.fillRect(x, y, s, s * 0.5);

    var seed = hash(r, c);
    ctx.strokeStyle = 'rgba(240, 220, 180, 0.085)';
    ctx.lineWidth = s * 0.055;
    ctx.lineCap = 'round';
    for (var k = 0; k < 2; k++) {
      var ox = (rnd(seed + k * 7.7) - 0.5) * s * 0.36;
      var oy = (rnd(seed + k * 13.3) - 0.5) * s * 0.36;
      ctx.beginPath();
      ctx.moveTo(x + s * 0.24 + ox, y + s * 0.74 + oy * 0.4);
      ctx.quadraticCurveTo(x + s * 0.44 + ox, y + s * 0.42 + oy, x + s * 0.74 + ox * 0.5, y + s * 0.3 + oy);
      ctx.stroke();
    }
    /* 苔点 */
    ctx.fillStyle = 'rgba(95, 163, 145, 0.4)';
    ctx.beginPath();
    ctx.arc(x + s * (0.22 + rnd(seed + 3.1) * 0.12), y + s * 0.8, s * 0.048, 0, TAU);
    ctx.arc(x + s * (0.33 + rnd(seed + 5.7) * 0.1), y + s * 0.86, s * 0.03, 0, TAU);
    ctx.fill();
    /* 金屑 */
    ctx.fillStyle = 'rgba(226, 189, 119, 0.42)';
    ctx.beginPath();
    ctx.arc(x + s * (0.6 + rnd(seed + 9.2) * 0.16), y + s * (0.28 + rnd(seed + 11.4) * 0.2), s * 0.024, 0, TAU);
    ctx.fill();
    ctx.restore();

    rr(ctx, x + inset, y + inset, w, w, rad);
    ctx.strokeStyle = 'rgba(12, 9, 7, 0.55)';
    ctx.lineWidth = Math.max(1, s * 0.03);
    ctx.stroke();
  }

  /* ---------- 阵眼（color: 'n' 普通 / 'r' 朱砂 / 'b' 青玉） ---------- */
  function drawTarget(ctx, x, y, s, t, covered, color) {
    var tc = GY.TARGET_COLORS[color || 'n'] || GY.TARGET_COLORS.n;
    var cx = x + s / 2, cy = y + s / 2;
    var pulse = 0.5 + 0.5 * Math.sin(t * 2.2 + (x + y) * 0.02);
    if (!covered) {
      var glow = ctx.createRadialGradient(cx, cy, s * 0.05, cx, cy, s * 0.46);
      glow.addColorStop(0, 'rgba(' + tc.glow + ', ' + (0.16 + 0.08 * pulse).toFixed(3) + ')');
      glow.addColorStop(1, 'rgba(' + tc.glow + ', 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, s * 0.46, 0, TAU);
      ctx.fill();
    }
    /* 外环 */
    ctx.strokeStyle = covered ? 'rgba(200, 150, 60, 0.9)' : 'rgba(' + tc.main + ', 0.9)';
    ctx.lineWidth = s * 0.05;
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.27, 0, TAU);
    ctx.stroke();
    /* 内虚线环 */
    ctx.save();
    ctx.strokeStyle = covered ? 'rgba(226, 180, 90, 0.75)' : 'rgba(' + tc.light + ', 0.85)';
    ctx.lineWidth = s * 0.034;
    ctx.setLineDash([s * 0.075, s * 0.06]);
    ctx.lineDashOffset = -t * s * 0.05;
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.17, 0, TAU);
    ctx.stroke();
    ctx.restore();
    /* 中心点 */
    ctx.fillStyle = covered ? 'rgba(226, 180, 90, 0.9)' : 'rgba(' + tc.main + ', ' + (0.7 + 0.3 * pulse).toFixed(3) + ')';
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.055, 0, TAU);
    ctx.fill();
    /* 四方刻度 */
    ctx.strokeStyle = covered ? 'rgba(200, 150, 60, 0.7)' : 'rgba(' + tc.main + ', 0.8)';
    ctx.lineWidth = s * 0.035;
    ctx.lineCap = 'round';
    for (var i = 0; i < 4; i++) {
      var a = i * Math.PI / 2 + Math.PI / 4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * s * 0.33, cy + Math.sin(a) * s * 0.33);
      ctx.lineTo(cx + Math.cos(a) * s * 0.39, cy + Math.sin(a) * s * 0.39);
      ctx.stroke();
    }
  }

  /* ---------- 归墟（未填平：深色旋涡；已填平：石台） ---------- */
  function drawPit(ctx, x, y, s, t, filled, r, c) {
    var inset = s * 0.03;
    var w = s - inset * 2;
    if (filled) {
      rr(ctx, x + inset, y + inset, w, w, s * 0.14);
      var fg = ctx.createLinearGradient(x, y, x + s, y + s);
      fg.addColorStop(0, '#ddd1ba');
      fg.addColorStop(0.5, '#c4b69c');
      fg.addColorStop(1, '#a3947c');
      ctx.fillStyle = fg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(70, 55, 38, 0.55)';
      ctx.lineWidth = Math.max(1, s * 0.03);
      ctx.stroke();
      /* 石缝 */
      ctx.strokeStyle = 'rgba(70, 55, 38, 0.34)';
      ctx.lineWidth = Math.max(1, s * 0.024);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(x + s * 0.2, y + s * 0.3);
      ctx.lineTo(x + s * 0.45, y + s * 0.42);
      ctx.lineTo(x + s * 0.4, y + s * 0.62);
      ctx.lineTo(x + s * 0.62, y + s * 0.74);
      ctx.moveTo(x + s * 0.62, y + s * 0.24);
      ctx.lineTo(x + s * 0.78, y + s * 0.4);
      ctx.stroke();
      /* 青苔 */
      ctx.fillStyle = 'rgba(95, 163, 145, 0.5)';
      ctx.beginPath();
      ctx.arc(x + s * 0.26, y + s * 0.72, s * 0.05, 0, TAU);
      ctx.arc(x + s * 0.34, y + s * 0.78, s * 0.032, 0, TAU);
      ctx.fill();
      /* 高光 */
      ctx.fillStyle = 'rgba(255, 250, 235, 0.35)';
      ctx.beginPath();
      ctx.ellipse(x + s * 0.32, y + s * 0.2, s * 0.14, s * 0.045, -0.4, 0, TAU);
      ctx.fill();
      return;
    }
    /* 未填平：深色旋涡 */
    rr(ctx, x + inset, y + inset, w, w, s * 0.16);
    var g = ctx.createRadialGradient(x + s * 0.5, y + s * 0.52, s * 0.04, x + s * 0.5, y + s * 0.5, s * 0.52);
    g.addColorStop(0, '#04080b');
    g.addColorStop(0.55, '#101c24');
    g.addColorStop(1, '#2b3c46');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(20, 16, 12, 0.6)';
    ctx.lineWidth = Math.max(1, s * 0.035);
    ctx.stroke();
    ctx.save();
    rr(ctx, x + inset, y + inset, w, w, s * 0.16);
    ctx.clip();
    ctx.lineCap = 'round';
    for (var k = 0; k < 3; k++) {
      var a0 = t * (0.9 + k * 0.25) + k * 2.1 + (r + c) * 0.7;
      var rad = s * (0.12 + k * 0.085);
      ctx.strokeStyle = 'rgba(140, 190, 200, ' + (0.44 - k * 0.1).toFixed(3) + ')';
      ctx.lineWidth = s * 0.04;
      ctx.beginPath();
      ctx.arc(x + s * 0.5, y + s * 0.52, rad, a0, a0 + Math.PI * 1.15);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(170, 210, 220, 0.25)';
    ctx.lineWidth = s * 0.03;
    ctx.beginPath();
    ctx.arc(x + s * 0.5, y + s * 0.5, s * 0.36, Math.PI * 1.05, Math.PI * 1.45);
    ctx.stroke();
    ctx.restore();
  }

  /* ---------- 墨池 ---------- */
  function drawWater(ctx, x, y, s, t, r, c) {
    var inset = s * 0.025;
    var w = s - inset * 2;
    rr(ctx, x + inset, y + inset, w, w, s * 0.17);
    var g = ctx.createLinearGradient(x, y, x, y + s);
    g.addColorStop(0, '#3f8490');
    g.addColorStop(0.55, '#2a6472');
    g.addColorStop(1, '#1b4552');
    ctx.fillStyle = g;
    ctx.fill();

    ctx.save();
    rr(ctx, x + inset, y + inset, w, w, s * 0.17);
    ctx.clip();
    /* 涟漪 */
    ctx.lineCap = 'round';
    for (var k = 0; k < 2; k++) {
      var yy = y + s * (0.34 + k * 0.3) + Math.sin(t * 1.25 + c * 0.8 + r * 0.6 + k * 2.1) * s * 0.045;
      var ph = t * 0.9 + c * 0.7 + r * 0.4 + k * 1.7;
      ctx.strokeStyle = 'rgba(178, 228, 232, ' + (0.34 - k * 0.12).toFixed(3) + ')';
      ctx.lineWidth = s * 0.036;
      ctx.beginPath();
      for (var i = 0; i <= 12; i++) {
        var u = i / 12;
        var xx = x + s * (0.14 + u * 0.72);
        var wy = yy + Math.sin(ph + u * 6.2) * s * 0.035;
        if (i === 0) ctx.moveTo(xx, wy); else ctx.lineTo(xx, wy);
      }
      ctx.stroke();
    }
    /* 高光 */
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.beginPath();
    ctx.ellipse(x + s * 0.3, y + s * 0.2, s * 0.14, s * 0.05, -0.5, 0, TAU);
    ctx.fill();
    ctx.restore();

    rr(ctx, x + inset, y + inset, w, w, s * 0.17);
    ctx.strokeStyle = 'rgba(10, 36, 44, 0.45)';
    ctx.lineWidth = Math.max(1, s * 0.03);
    ctx.stroke();
  }

  /* ---------- 流云道 ---------- */
  var SLIDE_ANGLE = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };
  var SLIDE_DV = { right: [1, 0], down: [0, 1], left: [-1, 0], up: [0, -1] };
  function drawSlide(ctx, x, y, s, dir, t, r, c) {
    var inset = s * 0.035;
    var w = s - inset * 2;
    rr(ctx, x + inset, y + inset, w, w, s * 0.16);
    var g = ctx.createLinearGradient(x, y, x + s, y + s);
    g.addColorStop(0, 'rgba(95, 163, 145, 0.26)');
    g.addColorStop(1, 'rgba(63, 125, 110, 0.1)');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(47, 106, 92, 0.42)';
    ctx.lineWidth = Math.max(1, s * 0.03);
    ctx.stroke();

    var cx = x + s / 2, cy = y + s / 2;
    var dv = SLIDE_DV[dir] || SLIDE_DV.right;
    var ang = SLIDE_ANGLE[dir] || 0;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (var k = 0; k < 3; k++) {
      var u = ((t * 0.75 + k / 3) % 1 + 1) % 1;      /* 0..1 循环流动 */
      var off = (u - 0.5) * s * 0.62;
      var alpha = 0.16 + 0.62 * Math.sin(Math.PI * u);
      ctx.save();
      ctx.translate(cx + dv[0] * off, cy + dv[1] * off);
      ctx.rotate(ang);
      ctx.strokeStyle = 'rgba(38, 96, 82, ' + alpha.toFixed(3) + ')';
      ctx.lineWidth = s * 0.06;
      ctx.beginPath();
      ctx.moveTo(-s * 0.075, -s * 0.115);
      ctx.lineTo(s * 0.065, 0);
      ctx.lineTo(-s * 0.075, s * 0.115);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  /* ---------- 传送阵 ---------- */
  function drawPortal(ctx, x, y, s, digit, t) {
    var col = GY.PORTAL_COLORS[digit] || GY.PORTAL_COLORS['1'];
    var cx = x + s / 2, cy = y + s / 2;
    var pulse = 0.5 + 0.5 * Math.sin(t * 3 + (digit.charCodeAt(0)) * 1.3);

    var glow = ctx.createRadialGradient(cx, cy, s * 0.08, cx, cy, s * 0.48);
    glow.addColorStop(0, col.glow);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.globalAlpha = 0.55 + 0.25 * pulse;
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.48, 0, TAU);
    ctx.fill();
    ctx.restore();

    /* 外环 */
    ctx.strokeStyle = col.main;
    ctx.lineWidth = s * 0.05;
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.33, 0, TAU);
    ctx.stroke();

    /* 旋转虚线环 */
    ctx.save();
    ctx.strokeStyle = col.soft;
    ctx.lineWidth = s * 0.045;
    ctx.lineCap = 'round';
    ctx.setLineDash([s * 0.13, s * 0.1]);
    ctx.lineDashOffset = t * s * 0.55 * (digit === '2' || digit === '4' ? -1 : 1);
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.245, 0, TAU);
    ctx.stroke();
    ctx.restore();

    /* 内盘 */
    var small = s < 30;
    var innerR = s * (small ? 0.215 : 0.19);
    var g = ctx.createRadialGradient(cx - s * 0.06, cy - s * 0.07, s * 0.02, cx, cy, s * 0.2);
    g.addColorStop(0, col.soft);
    g.addColorStop(0.45, col.main);
    g.addColorStop(1, col.main);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, innerR, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20, 16, 12, 0.35)';
    ctx.lineWidth = Math.max(1, s * 0.022);
    ctx.stroke();

    /* 数字 */
    ctx.save();
    ctx.fillStyle = '#fff8e8';
    ctx.font = 'bold ' + (s * (small ? 0.35 : 0.27)).toFixed(1) + 'px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = s * 0.05;
    ctx.shadowOffsetY = s * 0.015;
    ctx.fillText(digit, cx, cy + s * 0.012);
    ctx.restore();
  }

  /* ---------- 机关枢 ---------- */
  function drawPlate(ctx, x, y, s, pressed, t) {
    var cx = x + s / 2, cy = y + s / 2;
    var pulse = 0.5 + 0.5 * Math.sin(t * 3.2);
    ctx.save();
    ctx.translate(cx, cy);
    if (pressed) ctx.scale(0.93, 0.93);

    /* 底影 */
    ctx.fillStyle = 'rgba(40, 25, 10, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0, s * 0.06, s * 0.34, s * 0.3, 0, 0, TAU);
    ctx.fill();

    if (pressed) {
      var glow = ctx.createRadialGradient(0, 0, s * 0.1, 0, 0, s * 0.5);
      glow.addColorStop(0, 'rgba(241, 210, 140, ' + (0.45 + 0.2 * pulse).toFixed(3) + ')');
      glow.addColorStop(1, 'rgba(241, 210, 140, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.5, 0, TAU);
      ctx.fill();
    }

    /* 铜盘 */
    var g = ctx.createRadialGradient(-s * 0.1, -s * 0.12, s * 0.03, 0, 0, s * 0.34);
    g.addColorStop(0, PAL.bronzeLight);
    g.addColorStop(0.55, PAL.bronze);
    g.addColorStop(1, PAL.bronzeDark);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.33, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(50, 32, 12, 0.6)';
    ctx.lineWidth = Math.max(1, s * 0.03);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(60, 40, 15, 0.45)';
    ctx.lineWidth = s * 0.028;
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.235, 0, TAU);
    ctx.stroke();

    /* 中心 */
    if (pressed) {
      var cg = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 0.15);
      cg.addColorStop(0, '#fff3c8');
      cg.addColorStop(0.6, PAL.goldLight);
      cg.addColorStop(1, PAL.gold);
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.14, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(120, 80, 20, 0.6)';
      ctx.lineWidth = s * 0.025;
      ctx.stroke();
      /* 光芒 */
      ctx.strokeStyle = 'rgba(241, 210, 140, ' + (0.5 + 0.3 * pulse).toFixed(3) + ')';
      ctx.lineWidth = s * 0.035;
      ctx.lineCap = 'round';
      for (var i = 0; i < 4; i++) {
        var a = i * Math.PI / 2 + Math.PI / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * s * 0.38, Math.sin(a) * s * 0.38);
        ctx.lineTo(Math.cos(a) * s * 0.45, Math.sin(a) * s * 0.45);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = '#5c4423';
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.13, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(230, 194, 122, 0.55)';
      ctx.beginPath();
      ctx.arc(-s * 0.03, -s * 0.035, s * 0.045, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  /* ---------- 石门 ---------- */
  function drawGate(ctx, x, y, s, open, t) {
    var openE = Math.max(0, Math.min(1, open));
    /* 门框（始终存在） */
    var frameG = ctx.createLinearGradient(x, y, x, y + s);
    frameG.addColorStop(0, '#5a5046');
    frameG.addColorStop(1, '#2c2520');
    ctx.fillStyle = frameG;
    ctx.fillRect(x + s * 0.02, y + s * 0.02, s * 0.1, s * 0.96);
    ctx.fillRect(x + s * 0.88, y + s * 0.02, s * 0.1, s * 0.96);
    ctx.fillRect(x + s * 0.02, y + s * 0.02, s * 0.96, s * 0.13);
    ctx.strokeStyle = 'rgba(12, 9, 7, 0.5)';
    ctx.lineWidth = Math.max(1, s * 0.025);
    ctx.strokeRect(x + s * 0.02, y + s * 0.02, s * 0.1, s * 0.96);
    ctx.strokeRect(x + s * 0.88, y + s * 0.02, s * 0.1, s * 0.96);
    ctx.strokeRect(x + s * 0.02, y + s * 0.02, s * 0.96, s * 0.13);

    /* 门洞地面 */
    var hole = ctx.createLinearGradient(x, y + s * 0.15, x, y + s);
    hole.addColorStop(0, 'rgba(30, 24, 20, 0.35)');
    hole.addColorStop(1, 'rgba(30, 24, 20, 0.08)');
    ctx.fillStyle = hole;
    ctx.fillRect(x + s * 0.12, y + s * 0.15, s * 0.76, s * 0.83);

    /* 闸板：向上收起 */
    var top = y + s * 0.15;
    var full = s * 0.83;
    var slabH = full * (1 - openE * 0.88);
    if (slabH > 1) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + s * 0.12, top, s * 0.76, full);
      ctx.clip();
      var sg = ctx.createLinearGradient(x, top, x, top + full);
      sg.addColorStop(0, '#6a6056');
      sg.addColorStop(0.5, '#4a423a');
      sg.addColorStop(1, '#332c26');
      ctx.fillStyle = sg;
      ctx.fillRect(x + s * 0.13, top, s * 0.74, slabH);
      /* 横纹 */
      ctx.strokeStyle = 'rgba(20, 15, 12, 0.35)';
      ctx.lineWidth = Math.max(1, s * 0.025);
      for (var yy = top + s * 0.2; yy < top + slabH; yy += s * 0.22) {
        ctx.beginPath();
        ctx.moveTo(x + s * 0.14, yy);
        ctx.lineTo(x + s * 0.86, yy);
        ctx.stroke();
      }
      /* 门钉 */
      ctx.fillStyle = 'rgba(226, 189, 119, 0.75)';
      var studY = top + slabH - s * 0.12;
      if (studY > top + s * 0.05) {
        ctx.beginPath();
        ctx.arc(x + s * 0.28, studY, s * 0.035, 0, TAU);
        ctx.arc(x + s * 0.72, studY, s * 0.035, 0, TAU);
        ctx.fill();
      }
      /* 封字印 */
      var sealA = Math.max(0, 1 - openE * 2.2);
      if (sealA > 0.02) {
        ctx.globalAlpha = sealA;
        ctx.fillStyle = PAL.cinnabar;
        ctx.beginPath();
        ctx.arc(x + s * 0.5, top + Math.min(slabH * 0.5, s * 0.36), s * 0.15, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#fff3dc';
        ctx.font = 'bold ' + (s * (s < 30 ? 0.27 : 0.2)).toFixed(1) + 'px ' + KAI;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('封', x + s * 0.5, top + Math.min(slabH * 0.5, s * 0.36) + s * 0.012);
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    }

    /* 开启时的金光 */
    if (openE > 0.35) {
      var a = (openE - 0.35) / 0.65;
      var pulse = 0.75 + 0.25 * Math.sin(t * 3);
      var gl = ctx.createRadialGradient(x + s * 0.5, y + s * 0.6, s * 0.05, x + s * 0.5, y + s * 0.6, s * 0.46);
      gl.addColorStop(0, 'rgba(241, 210, 140, ' + (0.42 * a * pulse).toFixed(3) + ')');
      gl.addColorStop(1, 'rgba(241, 210, 140, 0)');
      ctx.fillStyle = gl;
      ctx.fillRect(x + s * 0.1, y + s * 0.12, s * 0.8, s * 0.86);
    }
  }

  /* ---------- 灵石 ---------- */
  function drawStone(ctx, cx, cy, s, glyph, opts) {
    opts = opts || {};
    var onTarget = !!opts.onTarget;
    var scale = opts.scale == null ? 1 : opts.scale;
    var alpha = opts.alpha == null ? 1 : opts.alpha;
    var t = opts.t || 0;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.globalAlpha *= alpha;

    /* 影子 */
    ctx.fillStyle = 'rgba(40, 25, 10, 0.24)';
    ctx.beginPath();
    ctx.ellipse(0, s * 0.31, s * 0.3, s * 0.095, 0, 0, TAU);
    ctx.fill();

    if (onTarget) {
      var pulse = 0.5 + 0.5 * Math.sin(t * 2.6);
      var glow = ctx.createRadialGradient(0, s * 0.05, s * 0.1, 0, s * 0.05, s * 0.62);
      glow.addColorStop(0, 'rgba(241, 210, 140, ' + (0.42 + 0.16 * pulse).toFixed(3) + ')');
      glow.addColorStop(1, 'rgba(241, 210, 140, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, s * 0.05, s * 0.62, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(241, 210, 140, 0.9)';
      ctx.lineWidth = s * 0.045;
      ctx.beginPath();
      ctx.ellipse(0, s * 0.3, s * 0.36, s * 0.115, 0, 0, TAU);
      ctx.stroke();
    } else if (opts.onPlate) {
      /* 灵石压住机关枢：铜金色光晕 */
      var pp = 0.5 + 0.5 * Math.sin(t * 3.2);
      var pg = ctx.createRadialGradient(0, s * 0.05, s * 0.1, 0, s * 0.05, s * 0.56);
      pg.addColorStop(0, 'rgba(230, 194, 122, ' + (0.34 + 0.14 * pp).toFixed(3) + ')');
      pg.addColorStop(1, 'rgba(230, 194, 122, 0)');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(0, s * 0.05, s * 0.56, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(230, 194, 122, 0.85)';
      ctx.lineWidth = s * 0.04;
      ctx.beginPath();
      ctx.ellipse(0, s * 0.3, s * 0.34, s * 0.11, 0, 0, TAU);
      ctx.stroke();
    }

    /* 石身 */
    var body = function () {
      ctx.beginPath();
      ctx.moveTo(-s * 0.28, s * 0.27);
      ctx.bezierCurveTo(-s * 0.36, s * 0.1, -s * 0.33, -s * 0.16, -s * 0.16, -s * 0.29);
      ctx.bezierCurveTo(-s * 0.02, -s * 0.38, s * 0.2, -s * 0.36, s * 0.29, -s * 0.2);
      ctx.bezierCurveTo(s * 0.37, -s * 0.04, s * 0.35, s * 0.16, s * 0.27, s * 0.28);
      ctx.bezierCurveTo(s * 0.12, s * 0.36, -s * 0.14, s * 0.36, -s * 0.28, s * 0.27);
      ctx.closePath();
    };
    var sc = GY.STONE_COLORS[opts.color || 'n'] || GY.STONE_COLORS.n;
    var g = ctx.createRadialGradient(-s * 0.1, -s * 0.16, s * 0.03, 0, 0, s * 0.52);
    g.addColorStop(0, sc.hi);
    g.addColorStop(0.32, sc.mid);
    g.addColorStop(0.68, sc.low);
    g.addColorStop(1, sc.deep);
    body();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = sc.line;
    ctx.lineWidth = s * 0.035;
    ctx.lineJoin = 'round';
    ctx.stroke();

    /* 高光 */
    ctx.save();
    body();
    ctx.clip();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.beginPath();
    ctx.ellipse(-s * 0.13, -s * 0.2, s * 0.13, s * 0.055, -0.55, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(8, 30, 26, 0.22)';
    ctx.beginPath();
    ctx.ellipse(s * 0.16, s * 0.28, s * 0.3, s * 0.12, -0.2, 0, TAU);
    ctx.fill();
    ctx.restore();

    /* 刻字 */
    ctx.strokeStyle = 'rgba(16, 44, 38, 0.4)';
    ctx.lineWidth = s * 0.03;
    ctx.beginPath();
    ctx.arc(0, s * 0.01, s * 0.2, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = onTarget ? '#fff3cf' : sc.glyph;
    ctx.font = 'bold ' + (s * (s < 30 ? 0.37 : 0.3)).toFixed(1) + 'px ' + KAI;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = s * 0.05;
    ctx.shadowOffsetY = s * 0.02;
    ctx.fillText(glyph || '元', 0, s * 0.02);
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    if (onTarget) {
      var sp = 0.6 + 0.4 * Math.sin(t * 4);
      drawSparkle(ctx, s * 0.27, -s * 0.27, s * 0.1 * sp, '#fff0c0', 0.95);
      drawSparkle(ctx, -s * 0.3, -s * 0.05, s * 0.06 * (1.2 - sp * 0.5), '#ffe6a8', 0.8);
    }
    ctx.restore();
  }

  /* ---------- 小道童（行者） ---------- */
  function drawPlayer(ctx, cx, cy, s, opts) {
    opts = opts || {};
    var dir = opts.dir || 'down';
    var phase = opts.phase || 0;
    var moving = !!opts.moving;
    var alpha = opts.alpha == null ? 1 : opts.alpha;
    var scale = opts.scale == null ? 1 : opts.scale;
    var bob = opts.bob || 0;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalAlpha *= alpha;

    /* 地面影子（不随身体起伏） */
    ctx.save();
    ctx.scale(scale, scale);
    ctx.fillStyle = 'rgba(40, 25, 10, 0.26)';
    ctx.beginPath();
    ctx.ellipse(0, s * 0.36, s * 0.25, s * 0.08, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.translate(0, bob);
    ctx.scale(scale, scale);

    var swing = moving ? Math.sin(phase) : 0;
    var lookX = dir === 'left' ? -s * 0.035 : (dir === 'right' ? s * 0.035 : 0);

    /* 脚 */
    ctx.fillStyle = '#2a241f';
    ctx.beginPath();
    ctx.ellipse(-s * 0.085 + swing * s * 0.03, s * 0.335, s * 0.075, s * 0.042, 0, 0, TAU);
    ctx.ellipse(s * 0.085 - swing * s * 0.03, s * 0.335, s * 0.075, s * 0.042, 0, 0, TAU);
    ctx.fill();

    /* 袖子 */
    ctx.fillStyle = '#f1e7d2';
    ctx.strokeStyle = '#3a2f26';
    ctx.lineWidth = s * 0.026;
    ctx.beginPath();
    ctx.ellipse(-s * 0.2, s * 0.07 - swing * s * 0.03, s * 0.068, s * 0.105, 0.22, 0, TAU);
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(s * 0.2, s * 0.07 + swing * s * 0.03, s * 0.068, s * 0.105, -0.22, 0, TAU);
    ctx.fill(); ctx.stroke();

    /* 道袍 */
    var robe = function () {
      ctx.beginPath();
      ctx.moveTo(-s * 0.15, -s * 0.03);
      ctx.quadraticCurveTo(-s * 0.22, s * 0.14, -s * 0.235, s * 0.3);
      ctx.quadraticCurveTo(0, s * 0.36, s * 0.235, s * 0.3);
      ctx.quadraticCurveTo(s * 0.22, s * 0.14, s * 0.15, -s * 0.03);
      ctx.closePath();
    };
    var rg = ctx.createLinearGradient(0, -s * 0.05, 0, s * 0.34);
    rg.addColorStop(0, '#fffaf0');
    rg.addColorStop(1, '#e7dac0');
    robe();
    ctx.fillStyle = rg;
    ctx.fill();
    ctx.strokeStyle = '#3a2f26';
    ctx.lineWidth = s * 0.03;
    ctx.lineJoin = 'round';
    ctx.stroke();

    /* 下摆青边 */
    ctx.save();
    robe();
    ctx.clip();
    ctx.fillStyle = '#3f7d6e';
    ctx.fillRect(-s * 0.3, s * 0.235, s * 0.6, s * 0.13);
    ctx.fillStyle = 'rgba(241, 210, 140, 0.85)';
    ctx.fillRect(-s * 0.3, s * 0.228, s * 0.6, s * 0.022);
    ctx.restore();

    /* 腰带 */
    ctx.strokeStyle = '#b8402f';
    ctx.lineWidth = s * 0.05;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-s * 0.17, s * 0.075);
    ctx.quadraticCurveTo(0, s * 0.1, s * 0.17, s * 0.075);
    ctx.stroke();
    /* 腰带结 */
    ctx.fillStyle = '#b8402f';
    ctx.beginPath();
    ctx.arc(s * 0.02, s * 0.09, s * 0.035, 0, TAU);
    ctx.fill();

    /* 头 */
    ctx.fillStyle = '#f9dfc2';
    ctx.strokeStyle = '#3a2f26';
    ctx.lineWidth = s * 0.03;
    ctx.beginPath();
    ctx.arc(0, -s * 0.2, s * 0.185, 0, TAU);
    ctx.fill();
    ctx.stroke();

    if (dir === 'up') {
      /* 背面：整个后脑勺都是头发 */
      ctx.fillStyle = '#2a241f';
      ctx.beginPath();
      ctx.arc(0, -s * 0.2, s * 0.185, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 235, 200, 0.16)';
      ctx.lineWidth = s * 0.03;
      ctx.beginPath();
      ctx.arc(0, -s * 0.2, s * 0.12, Math.PI * 1.1, Math.PI * 1.55);
      ctx.stroke();
    } else {
      /* 刘海与鬓发 */
      ctx.fillStyle = '#2a241f';
      ctx.beginPath();
      ctx.arc(0, -s * 0.215, s * 0.19, Math.PI * 1.02, Math.PI * 1.98);
      ctx.quadraticCurveTo(s * 0.1, -s * 0.2, 0, -s * 0.235);
      ctx.quadraticCurveTo(-s * 0.1, -s * 0.2, -s * 0.19, -s * 0.215);
      ctx.closePath();
      ctx.fill();
      /* 鬓角 */
      ctx.beginPath();
      ctx.ellipse(-s * 0.175, -s * 0.17, s * 0.035, s * 0.075, 0.15, 0, TAU);
      ctx.ellipse(s * 0.175, -s * 0.17, s * 0.035, s * 0.075, -0.15, 0, TAU);
      ctx.fill();

      /* 眼睛 */
      ctx.fillStyle = '#2a241f';
      ctx.beginPath();
      ctx.arc(-s * 0.068 + lookX, -s * 0.185, s * 0.024, 0, TAU);
      ctx.arc(s * 0.068 + lookX, -s * 0.185, s * 0.024, 0, TAU);
      ctx.fill();
      /* 腮红 */
      ctx.fillStyle = 'rgba(224, 106, 82, 0.34)';
      ctx.beginPath();
      ctx.arc(-s * 0.115 + lookX, -s * 0.135, s * 0.032, 0, TAU);
      ctx.arc(s * 0.115 + lookX, -s * 0.135, s * 0.032, 0, TAU);
      ctx.fill();
      /* 嘴 */
      ctx.strokeStyle = '#8a4b3a';
      ctx.lineWidth = s * 0.018;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(lookX, -s * 0.135, s * 0.03, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }

    /* 发髻与红绳 */
    ctx.fillStyle = '#2a241f';
    ctx.beginPath();
    ctx.arc(0, -s * 0.425, s * 0.075, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#b8402f';
    ctx.lineWidth = s * 0.035;
    ctx.beginPath();
    ctx.moveTo(-s * 0.07, -s * 0.375);
    ctx.lineTo(s * 0.07, -s * 0.375);
    ctx.stroke();
    /* 飘带 */
    ctx.fillStyle = '#b8402f';
    ctx.beginPath();
    ctx.moveTo(-s * 0.07, -s * 0.375);
    ctx.quadraticCurveTo(-s * 0.16, -s * 0.36 + swing * s * 0.02, -s * 0.17, -s * 0.3 + swing * s * 0.03);
    ctx.lineTo(-s * 0.13, -s * 0.33);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(s * 0.07, -s * 0.375);
    ctx.quadraticCurveTo(s * 0.16, -s * 0.36 - swing * s * 0.02, s * 0.17, -s * 0.3 - swing * s * 0.03);
    ctx.lineTo(s * 0.13, -s * 0.33);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  /* ---------- 粒子 ---------- */
  function drawSparkle(ctx, x, y, r, color, alpha) {
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    for (var i = 0; i < 8; i++) {
      var a = i * Math.PI / 4 - Math.PI / 2;
      var rad = (i % 2 === 0) ? r : r * 0.3;
      var px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /* ---------- 图例小图标 ---------- */
  function drawIcon(ctx, type, size, t) {
    t = t || 0;
    var s = size;
    ctx.clearRect(0, 0, s, s);
    if (type === 'stone') {
      drawFloor(ctx, 0, 0, s, 0, 0);
      drawStone(ctx, s / 2, s / 2, s * 1.08, '元', { t: t });
    } else if (type === 'target') {
      drawFloor(ctx, 0, 0, s, 0, 0);
      drawTarget(ctx, 0, 0, s, t, false);
    } else if (type === 'water') {
      drawWater(ctx, 0, 0, s, t, 0, 0);
    } else if (type === 'slide') {
      drawFloor(ctx, 0, 0, s, 0, 0);
      drawSlide(ctx, 0, 0, s, 'right', t, 0, 0);
    } else if (type === 'portal') {
      drawFloor(ctx, 0, 0, s, 0, 0);
      drawPortal(ctx, 0, 0, s, '1', t);
    } else if (type === 'plate') {
      drawFloor(ctx, 0, 0, s, 0, 0);
      drawPlate(ctx, 0, 0, s, false, t);
    } else if (type === 'gate') {
      drawFloor(ctx, 0, 0, s, 0, 0);
      drawGate(ctx, 0, 0, s, 0, t);
    } else if (type === 'pit') {
      drawFloor(ctx, 0, 0, s, 0, 0);
      drawPit(ctx, 0, 0, s, t, false, 0, 0);
    } else if (type === 'color') {
      drawFloor(ctx, 0, 0, s, 0, 0);
      drawTarget(ctx, 0, 0, s, t, true, 'r');
      drawStone(ctx, s / 2, s / 2, s * 1.04, '阳', { color: 'r', onTarget: true, t: t });
    } else if (type === 'player') {
      drawFloor(ctx, 0, 0, s, 0, 0);
      drawPlayer(ctx, s / 2, s / 2, s * 0.95, { dir: 'down' });
    }
  }

  GY.Sprites = {
    PAL: PAL,
    KAI: KAI,
    rr: rr,
    drawFloor: drawFloor,
    drawWall: drawWall,
    drawTarget: drawTarget,
    drawWater: drawWater,
    drawSlide: drawSlide,
    drawPortal: drawPortal,
    drawPlate: drawPlate,
    drawGate: drawGate,
    drawPit: drawPit,
    drawStone: drawStone,
    drawPlayer: drawPlayer,
    drawSparkle: drawSparkle,
    drawIcon: drawIcon
  };
})(window.GY);
