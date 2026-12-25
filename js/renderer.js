/* ============================================================
 * 归元阵 · 渲染器（Canvas 2D）
 *   - 静态层（纸面、地面、山岩、画框）缓存到离屏画布
 *   - 动态层：墨池、流云道、阵眼、传送阵、机关枢、石门、归墟、灵石、行者、粒子
 *   - 负责移动 / 撤销 / 传送 / 落墟 / 过关的补间动画与粒子特效
 * ============================================================ */
window.GY = window.GY || {};
(function (GY) {
  'use strict';

  var S = GY.Sprites;
  var TAU = Math.PI * 2;

  function lerp(a, b, t) { return a + (b - a) * t; }
  function easeOutQuad(t) { return 1 - (1 - t) * (1 - t); }
  function easeInOut(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }

  function Renderer(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.wrap = canvas.parentElement;
    this.game = null;
    this.level = null;
    this.tile = 48;
    this.pad = 26;
    this.dpr = 1;
    this.cssW = 0;
    this.cssH = 0;
    this.base = document.createElement('canvas');
    this.baseCtx = this.base.getContext('2d');
    this.dynCells = [];
    this.vis = { player: { x: 0, y: 0 }, stones: [] };
    this.visFilled = {};
    this.playerFx = { alpha: 1, scale: 1 };
    this.facing = 'down';
    this.walk = 0;
    this.anim = null;
    this.undoAnim = null;
    this.animTimer = null;
    this.undoTimer = null;
    this.shake = null;
    this.particles = [];
    this.rings = [];
    this.gateAnim = {};
    this.time = 0;
    this.lastTs = 0;
    this.raf = null;
    this._loop = this._loop.bind(this);
    this._onResize = this._onResize.bind(this);
    window.addEventListener('resize', this._onResize);
    window.addEventListener('orientationchange', this._onResize);
    if (window.ResizeObserver) {
      this._ro = new ResizeObserver(this._onResize);
      this._ro.observe(this.wrap);
    }
  }

  /* ---------- 关卡装载 ---------- */
  Renderer.prototype.setGame = function (game) {
    this.game = game;
    this.level = game.level;
    this.dynCells = [];
    var L = this.level;
    for (var r = 0; r < L.h; r++) {
      for (var c = 0; c < L.w; c++) {
        var idx = r * L.w + c;
        if (L.walls[idx]) continue;
        if (L.water[idx] || L.slides[idx] >= 0 || L.targets[idx] || L.portals[idx] !== null || L.plates[idx] || L.gates[idx] || L.pits[idx]) {
          this.dynCells.push({ idx: idx, r: r, c: c });
        }
      }
    }
    this.layout(true);
    this.snap();
    this.start();
  };

  /* 计算棋盘尺寸；force 为真或尺寸变化时才重建画布与静态层 */
  Renderer.prototype.layout = function (force) {
    var L = this.level;
    if (!L) return;
    var availW = this.wrap.clientWidth || 320;
    var vh = window.innerHeight || 700;
    var narrow = window.innerWidth < 900;
    var maxH = Math.max(230, Math.min(vh * (narrow ? 0.56 : 0.7), 640));
    var tile = Math.min((availW - 8) / (L.w + 1.1), (maxH - 8) / (L.h + 1.1), 86);
    tile = Math.max(20, Math.floor(tile));
    var pad = Math.round(tile * 0.55);
    var cssW = L.w * tile + pad * 2;
    var cssH = L.h * tile + pad * 2;
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    var changed = !!force || tile !== this.tile || pad !== this.pad || cssW !== this.cssW || cssH !== this.cssH || dpr !== this.dpr;
    this.tile = tile;
    this.pad = pad;
    this.cssW = cssW;
    this.cssH = cssH;
    this.dpr = dpr;
    if (this.wrap && this.wrap.parentElement) {
      this.wrap.parentElement.style.setProperty('--board-w', cssW + 'px');
    }
    if (!changed) return;
    this.canvas.style.width = cssW + 'px';
    this.canvas.style.height = cssH + 'px';
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
    this.rebuildBase();
  };

  Renderer.prototype.rebuildBase = function () {
    var L = this.level;
    if (!L) return;
    var b = this.base, ctx = this.baseCtx;
    b.width = this.canvas.width;
    b.height = this.canvas.height;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    var W = this.cssW, H = this.cssH, s = this.tile, pad = this.pad;

    /* 纸面底色 */
    var g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#f6ecd8');
    g.addColorStop(0.5, '#f0e3c9');
    g.addColorStop(1, '#e9d8b9');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    var vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.32, W / 2, H / 2, Math.max(W, H) * 0.72);
    vg.addColorStop(0, 'rgba(120, 85, 40, 0)');
    vg.addColorStop(1, 'rgba(120, 85, 40, 0.17)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);

    /* 地面与山岩 */
    for (var r = 0; r < L.h; r++) {
      for (var c = 0; c < L.w; c++) {
        var x = pad + c * s, y = pad + r * s;
        if (L.walls[r * L.w + c]) S.drawWall(ctx, x, y, s, r, c);
        else S.drawFloor(ctx, x, y, s, r, c);
      }
    }

    /* 画框（双线 + 四角菱形） */
    var m = Math.max(6, Math.round(pad * 0.42));
    S.rr(ctx, m, m, W - 2 * m, H - 2 * m, 9);
    ctx.strokeStyle = 'rgba(42, 36, 31, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
    S.rr(ctx, m + 4, m + 4, W - 2 * m - 8, H - 2 * m - 8, 6);
    ctx.strokeStyle = 'rgba(200, 150, 60, 0.6)';
    ctx.lineWidth = 1;
    ctx.stroke();
    var corners = [[m, m], [W - m, m], [m, H - m], [W - m, H - m]];
    for (var i = 0; i < corners.length; i++) {
      var cx = corners[i][0], cy = corners[i][1], d = Math.max(3, s * 0.085);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#b8402f';
      ctx.fillRect(-d, -d, d * 2, d * 2);
      ctx.strokeStyle = 'rgba(246, 236, 216, 0.9)';
      ctx.lineWidth = 1;
      ctx.strokeRect(-d * 0.45, -d * 0.45, d * 0.9, d * 0.9);
      ctx.restore();
    }
  };

  Renderer.prototype._onResize = function () {
    if (!this.level) return;
    this.layout(false);
  };

  /* ---------- 视觉状态 ---------- */
  Renderer.prototype._clearTimers = function () {
    if (this.animTimer) { clearTimeout(this.animTimer); this.animTimer = null; }
    if (this.undoTimer) { clearTimeout(this.undoTimer); this.undoTimer = null; }
  };

  /* 补间结束：把视觉位置对齐到终点并回调（rAF 被节流时由定时器兜底） */
  Renderer.prototype._completeAnim = function () {
    var a = this.anim;
    if (!a) return;
    if (this.animTimer) { clearTimeout(this.animTimer); this.animTimer = null; }
    this.anim = null;
    this.walk = 0;
    this.playerFx.alpha = 1;
    this.playerFx.scale = 1;
    this.vis.player.x = a.player.to.x;
    this.vis.player.y = a.player.to.y;
    if (a.stone) {
      var last = a.stone.path[a.stone.path.length - 1];
      var sv = this.vis.stones[a.stone.id];
      if (sv) {
        sv.x = last.x; sv.y = last.y;
        sv.scale = 1; sv.alpha = 1;
        if (a.stone.fell) sv.alive = false;
      }
    }
    if (a.pitFill) this.visFilled[a.pitFill.r * this.level.w + a.pitFill.c] = true;
    if (a.done) a.done();
  };

  Renderer.prototype._completeUndo = function () {
    var ua = this.undoAnim;
    if (!ua) return;
    if (this.undoTimer) { clearTimeout(this.undoTimer); this.undoTimer = null; }
    this.undoAnim = null;
    this.vis.player.x = ua.to.player.x;
    this.vis.player.y = ua.to.player.y;
    for (var i = 0; i < this.vis.stones.length; i++) {
      this.vis.stones[i].x = ua.to.stones[i].x;
      this.vis.stones[i].y = ua.to.stones[i].y;
      this.vis.stones[i].alive = ua.to.stones[i].alive;
      this.vis.stones[i].scale = 1;
      this.vis.stones[i].alpha = 1;
    }
    this.visFilled = {};
    for (var k = 0; k < ua.to.filled.length; k++) this.visFilled[ua.to.filled[k]] = true;
    if (ua.done) ua.done();
  };

  Renderer.prototype.snap = function () {
    var g = this.game, L = this.level;
    if (!g) return;
    this._clearTimers();
    this.anim = null;
    this.undoAnim = null;
    this.shake = null;
    this.walk = 0;
    this.playerFx = { alpha: 1, scale: 1 };
    this.vis.player.x = g.player.c;
    this.vis.player.y = g.player.r;
    this.vis.stones = g.stones.map(function (s) { return { x: s.c, y: s.r, alive: s.alive, scale: 1, alpha: 1 }; });
    this.visFilled = {};
    for (var k in g.filled) if (g.filled[k]) this.visFilled[k] = true;
    this.gateAnim = {};
    var open = g.gateOpen(null) ? 1 : 0;
    for (var i = 0; i < L.gateList.length; i++) this.gateAnim[L.gateList[i]] = open;
    this.particles = [];
    this.rings = [];
  };

  /* 视觉上位于 (r,c) 的灵石颜色；没有则返回 null */
  Renderer.prototype.stoneVisColorAt = function (r, c) {
    var g = this.game;
    if (!g) return null;
    for (var i = 0; i < this.vis.stones.length; i++) {
      var v = this.vis.stones[i];
      if (!v.alive) continue;
      if (Math.round(v.x) === c && Math.round(v.y) === r) return g.stones[i].color || 'n';
    }
    return null;
  };

  /* ---------- 粒子 ---------- */
  Renderer.prototype.spawnDust = function (x, y, n, dark) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * TAU, sp = 0.2 + Math.random() * 0.45;
      this.particles.push({
        type: 'dust', x: x + (Math.random() - 0.5) * 0.35, y: y + (Math.random() - 0.5) * 0.25 + 0.12,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6 - 0.12,
        life: 0, max: 0.32 + Math.random() * 0.26, size: 0.06 + Math.random() * 0.07,
        dark: !!dark
      });
    }
  };

  Renderer.prototype.spawnSparkles = function (x, y, n, color) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * TAU, sp = 0.5 + Math.random() * 1.5;
      this.particles.push({
        type: 'spark', x: x + (Math.random() - 0.5) * 0.3, y: y + (Math.random() - 0.5) * 0.3,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.5,
        life: 0, max: 0.45 + Math.random() * 0.45, size: 0.055 + Math.random() * 0.075,
        color: color || '#f1d28c', grav: 0.9, rot: Math.random() * TAU
      });
    }
  };

  Renderer.prototype.spawnRing = function (x, y, color, r1) {
    this.rings.push({ x: x, y: y, t: 0, dur: 0.55, color: color || '241, 210, 140', r0: 0.18, r1: r1 || 0.8 });
  };

  Renderer.prototype.spawnPortalBurst = function (cell) {
    var L = this.level;
    var digit = L.portals[cell.r * L.w + cell.c] || '1';
    var col = GY.PORTAL_COLORS[digit] || GY.PORTAL_COLORS['1'];
    for (var i = 0; i < 12; i++) {
      var a = Math.random() * TAU, sp = 0.5 + Math.random() * 1.1;
      this.particles.push({
        type: 'dot', x: cell.c, y: cell.r, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0, max: 0.35 + Math.random() * 0.25, size: 0.035 + Math.random() * 0.04, color: col.soft
      });
    }
    this.rings.push({ x: cell.c, y: cell.r, t: 0, dur: 0.45, color: digit === '2' ? '159, 208, 228' : '240, 160, 142', r0: 0.15, r1: 0.7 });
  };

  Renderer.prototype.spawnPitBurst = function (cell) {
    for (var i = 0; i < 10; i++) {
      var a = Math.random() * TAU, sp = 0.4 + Math.random() * 0.9;
      this.particles.push({
        type: 'dot', x: cell.c, y: cell.r, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.2,
        life: 0, max: 0.4 + Math.random() * 0.3, size: 0.03 + Math.random() * 0.04, color: '#9fc6d2'
      });
    }
    this.rings.push({ x: cell.c, y: cell.r, t: 0, dur: 0.5, color: '150, 200, 215', r0: 0.15, r1: 0.75 });
  };

  Renderer.prototype.spawnPetals = function () {
    var colors = ['#e2bd77', '#f1d28c', '#d96a52', '#8fc9b5', '#f6ecd8', '#e2bd77'];
    var L = this.level;
    for (var i = 0; i < 44; i++) {
      this.particles.push({
        type: 'petal',
        x: Math.random() * (L.w - 1), y: -0.3 - Math.random() * 1.6,
        vx: (Math.random() - 0.5) * 0.35, vy: 0.42 + Math.random() * 0.5,
        life: 0, max: 2.6 + Math.random() * 1.4, size: 0.07 + Math.random() * 0.07,
        color: colors[i % colors.length], rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 4,
        sway: Math.random() * TAU
      });
    }
  };

  /* ---------- 事件入口 ---------- */
  Renderer.prototype.onMove = function (ev, done) {
    var playerDur = ev.teleport ? 0.27 : 0.095;
    var stoneDur = 0;
    if (ev.stone) {
      var segs = ev.stone.path.length - 1;
      stoneDur = 0.095 + Math.max(0, segs - 1) * 0.062;
      if (ev.stone.fell) stoneDur += 0.12;
    }
    var dur = Math.max(playerDur, stoneDur);
    this._clearTimers();
    var self = this;
    this.anim = {
      t: 0, dur: dur,
      player: {
        from: { x: ev.playerFrom.c, y: ev.playerFrom.r },
        to: { x: ev.playerTo.c, y: ev.playerTo.r },
        teleport: ev.teleport ? {
          from: { x: ev.teleport.from.c, y: ev.teleport.from.r },
          to: { x: ev.teleport.to.c, y: ev.teleport.to.r }
        } : null,
        dur: playerDur
      },
      stone: ev.stone ? {
        id: ev.stone.id,
        path: ev.stone.path.map(function (p) { return { x: p.c, y: p.r }; }),
        dur: stoneDur,
        fell: !!ev.stone.fell
      } : null,
      pitFill: ev.pitFilled || null,
      done: done
    };
    this.animTimer = setTimeout(function () { self._completeAnim(); }, Math.ceil(dur * 1000) + 30);
    this.facing = ev.dir;

    if (ev.stone) this.spawnDust(ev.stone.from.c, ev.stone.from.r, 5);
    if (ev.hitTarget) {
      this.spawnSparkles(ev.stone.to.c, ev.stone.to.r, 16, '#f1d28c');
      this.spawnRing(ev.stone.to.c, ev.stone.to.r, '241, 210, 140', 0.85);
    }
    if (ev.teleport) {
      this.spawnPortalBurst(ev.teleport.from);
      this.spawnPortalBurst(ev.teleport.to);
    }
    if (ev.pitFilled) this.spawnPitBurst(ev.pitFilled);
    if (ev.gateChanged) {
      var L = this.level;
      for (var i = 0; i < L.gateList.length; i++) {
        var idx = L.gateList[i];
        this.spawnDust(idx % L.w, Math.floor(idx / L.w), 4);
      }
    }
  };

  Renderer.prototype.onUndo = function (res, done) {
    this._clearTimers();
    this.anim = null;
    var self = this;
    this.visFilled = {};
    for (var k = 0; k < res.from.filled.length; k++) this.visFilled[res.from.filled[k]] = true;
    for (var i = 0; i < this.vis.stones.length; i++) {
      this.vis.stones[i].alive = res.from.stones[i].alive;
      this.vis.stones[i].scale = 1;
      this.vis.stones[i].alpha = 1;
    }
    this.undoAnim = {
      t: 0, dur: 0.16,
      from: {
        player: { x: res.from.player.c, y: res.from.player.r },
        stones: res.from.stones.map(function (s) { return { x: s.c, y: s.r, alive: s.alive }; }),
        filled: res.from.filled
      },
      to: {
        player: { x: res.to.player.c, y: res.to.player.r },
        stones: res.to.stones.map(function (s) { return { x: s.c, y: s.r, alive: s.alive }; }),
        filled: res.to.filled
      },
      done: done
    };
    this.undoTimer = setTimeout(function () { self._completeUndo(); }, 200);
    this.playerFx = { alpha: 1, scale: 1 };
    this.walk = 0;
  };

  Renderer.prototype.onReset = function () {
    this.snap();
  };

  Renderer.prototype.bump = function (dir) {
    var d = GY.DIRS[dir];
    if (!d) return;
    this.shake = { t: 0, dur: 0.16, dx: d.dc * this.tile * 0.07, dy: d.dr * this.tile * 0.07 };
    this.spawnDust(this.vis.player.x + d.dc * 0.45, this.vis.player.y + d.dr * 0.45, 3);
  };

  Renderer.prototype.celebrate = function () {
    this.spawnPetals();
    var L = this.level;
    for (var i = 0; i < L.targetList.length; i++) {
      var idx = L.targetList[i];
      this.spawnSparkles(idx % L.w, Math.floor(idx / L.w), 10, '#fff0c0');
    }
  };

  /* ---------- 主循环 ---------- */
  Renderer.prototype.start = function () {
    if (this.raf) return;
    this.lastTs = 0;
    this.raf = window.requestAnimationFrame(this._loop);
  };

  Renderer.prototype.stop = function () {
    if (this.raf) window.cancelAnimationFrame(this.raf);
    this.raf = null;
  };

  Renderer.prototype._loop = function (ts) {
    this.raf = window.requestAnimationFrame(this._loop);
    if (!this.level) return;
    var dt = this.lastTs ? Math.min(0.05, (ts - this.lastTs) / 1000) : 0.016;
    this.lastTs = ts;
    this.time += dt;
    this._update(dt);
    this._draw();
  };

  Renderer.prototype._update = function (dt) {
    var i, p;

    /* 移动动画 */
    if (this.anim) {
      var a = this.anim;
      a.t += dt;
      var prog = Math.min(1, a.t / a.dur);

      /* 行者 */
      var pl = a.player;
      var pp = clamp01(a.t / pl.dur);
      if (pl.teleport) {
        var tp = pl.teleport;
        if (pp < 0.4) {
          var u = easeOutQuad(pp / 0.4);
          this.vis.player.x = lerp(pl.from.x, tp.from.x, u);
          this.vis.player.y = lerp(pl.from.y, tp.from.y, u);
          this.playerFx.alpha = 1;
          this.playerFx.scale = 1 - 0.25 * u;
        } else if (pp < 0.6) {
          this.vis.player.x = tp.to.x;
          this.vis.player.y = tp.to.y;
          var v = (pp - 0.4) / 0.2;
          this.playerFx.alpha = v < 0.5 ? 1 - v * 2 : (v - 0.5) * 2;
          this.playerFx.scale = 0.55 + 0.45 * v;
        } else {
          var w = easeOutQuad((pp - 0.6) / 0.4);
          this.vis.player.x = lerp(tp.to.x, pl.to.x, w);
          this.vis.player.y = lerp(tp.to.y, pl.to.y, w);
          this.playerFx.alpha = 1;
          this.playerFx.scale = 1;
        }
      } else {
        var e = easeOutQuad(pp);
        this.vis.player.x = lerp(pl.from.x, pl.to.x, e);
        this.vis.player.y = lerp(pl.from.y, pl.to.y, e);
        this.playerFx.alpha = 1;
        this.playerFx.scale = 1;
      }
      this.walk = prog * TAU;

      /* 灵石 */
      if (a.stone) {
        var st = a.stone;
        var sp = clamp01(a.t / st.dur);
        var path = st.path, n = path.length - 1;
        var pos;
        if (n <= 1) {
          pos = { x: lerp(path[0].x, path[1].x, easeInOut(sp)), y: lerp(path[0].y, path[1].y, easeInOut(sp)) };
        } else {
          var first = st.fell ? 0.3 : 0.36;
          if (sp <= first) {
            var f1 = easeInOut(sp / first);
            pos = { x: lerp(path[0].x, path[1].x, f1), y: lerp(path[0].y, path[1].y, f1) };
          } else {
            var uu = (sp - first) / (1 - first) * (n - 1);
            var si = Math.min(n - 2, Math.floor(uu));
            var sf = uu - si;
            pos = { x: lerp(path[1 + si].x, path[2 + si].x, sf), y: lerp(path[1 + si].y, path[2 + si].y, sf) };
          }
        }
        var sv = this.vis.stones[st.id];
        if (sv) {
          sv.x = pos.x; sv.y = pos.y;
          if (st.fell) {
            var fall = clamp01((sp - 0.72) / 0.28);
            sv.scale = 1 - 0.72 * fall;
            sv.alpha = 1 - fall;
          }
        }
      }

      if (a.t >= a.dur) this._completeAnim();
    }

    /* 撤销动画 */
    if (this.undoAnim) {
      var ua = this.undoAnim;
      ua.t += dt;
      var up = easeOutQuad(Math.min(1, ua.t / ua.dur));
      this.vis.player.x = lerp(ua.from.player.x, ua.to.player.x, up);
      this.vis.player.y = lerp(ua.from.player.y, ua.to.player.y, up);
      for (i = 0; i < this.vis.stones.length; i++) {
        this.vis.stones[i].x = lerp(ua.from.stones[i].x, ua.to.stones[i].x, up);
        this.vis.stones[i].y = lerp(ua.from.stones[i].y, ua.to.stones[i].y, up);
      }
      if (ua.t >= ua.dur) this._completeUndo();
    }

    /* 撞墙抖动 */
    if (this.shake) {
      this.shake.t += dt;
      if (this.shake.t >= this.shake.dur) this.shake = null;
    }

    /* 石门开合 */
    var L = this.level, g = this.game;
    if (L && g) {
      var target = g.gateOpen(null) ? 1 : 0;
      for (i = 0; i < L.gateList.length; i++) {
        var gi = L.gateList[i];
        var cur = this.gateAnim[gi] == null ? target : this.gateAnim[gi];
        if (cur !== target) {
          var step = dt * 3.6;
          cur = cur < target ? Math.min(target, cur + step) : Math.max(target, cur - step);
          this.gateAnim[gi] = cur;
        }
      }
    }

    /* 粒子 */
    for (i = this.particles.length - 1; i >= 0; i--) {
      p = this.particles[i];
      p.life += dt;
      if (p.life >= p.max) { this.particles.splice(i, 1); continue; }
      if (p.type === 'petal') {
        p.sway += dt * 2.2;
        p.x += (p.vx + Math.sin(p.sway) * 0.22) * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.grav) p.vy += p.grav * dt;
        if (p.type === 'dust') { p.vx *= (1 - dt * 2.2); p.vy *= (1 - dt * 2.2); }
        if (p.type === 'dot') { p.vx *= (1 - dt * 3.5); p.vy *= (1 - dt * 3.5); }
      }
    }

    /* 光环 */
    for (i = this.rings.length - 1; i >= 0; i--) {
      this.rings[i].t += dt;
      if (this.rings[i].t >= this.rings[i].dur) this.rings.splice(i, 1);
    }
  };

  /* ---------- 绘制 ---------- */
  Renderer.prototype._draw = function () {
    var L = this.level, g = this.game;
    if (!L || !g) return;
    var ctx = this.ctx, s = this.tile, pad = this.pad, t = this.time;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.cssW, this.cssH);
    ctx.drawImage(this.base, 0, 0, this.cssW, this.cssH);

    var i, cell, x, y, idx, sc;

    /* 动态地块 */
    for (i = 0; i < this.dynCells.length; i++) {
      cell = this.dynCells[i];
      x = pad + cell.c * s; y = pad + cell.r * s; idx = cell.idx;
      if (L.water[idx]) { S.drawWater(ctx, x, y, s, t, cell.r, cell.c); continue; }
      if (L.slides[idx] >= 0) {
        S.drawSlide(ctx, x, y, s, ['up', 'down', 'left', 'right'][L.slides[idx]], t, cell.r, cell.c);
        continue;
      }
      if (L.pits[idx]) {
        S.drawPit(ctx, x, y, s, t, !!this.visFilled[idx], cell.r, cell.c);
        continue;
      }
      sc = this.stoneVisColorAt(cell.r, cell.c);
      if (L.targets[idx]) {
        var tc = L.targetColor[idx] || 'n';
        var covered = sc !== null && (tc === 'n' || sc === tc);
        S.drawTarget(ctx, x, y, s, t, covered, tc);
      }
      if (L.portals[idx] !== null) S.drawPortal(ctx, x, y, s, L.portals[idx], t);
      if (L.plates[idx]) S.drawPlate(ctx, x, y, s, sc !== null, t);
      if (L.gates[idx]) S.drawGate(ctx, x, y, s, this.gateAnim[idx] || 0, t);
    }

    /* 光环 */
    for (i = 0; i < this.rings.length; i++) {
      var rg = this.rings[i];
      var rp = rg.t / rg.dur;
      var rad = lerp(rg.r0, rg.r1, easeOutQuad(rp)) * s;
      ctx.save();
      ctx.globalAlpha = (1 - rp) * 0.85;
      ctx.strokeStyle = 'rgba(' + rg.color + ', 1)';
      ctx.lineWidth = Math.max(1.5, s * 0.055 * (1 - rp * 0.6));
      ctx.beginPath();
      ctx.arc(pad + (rg.x + 0.5) * s, pad + (rg.y + 0.5) * s, rad, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    /* 灵石（按纵坐标排序，下面的盖住上面的） */
    var order = [];
    for (i = 0; i < g.stones.length; i++) if (this.vis.stones[i].alive) order.push(i);
    order.sort(function (a, b) { return this.vis.stones[a].y - this.vis.stones[b].y; }.bind(this));
    for (i = 0; i < order.length; i++) {
      var si = order[i];
      var sv = this.vis.stones[si];
      var color = g.stones[si].color || 'n';
      var vr = Math.round(sv.y), vc = Math.round(sv.x);
      var vidx = vr * L.w + vc;
      var tc2 = L.targetColor[vidx];
      var onT = !!tc2 && (tc2 === 'n' || tc2 === color);
      var onP = !!L.plates[vidx];
      var glyphs = color === 'r' ? GY.STONE_GLYPHS_RED : (color === 'b' ? GY.STONE_GLYPHS_BLUE : GY.STONE_GLYPHS);
      var glyph = glyphs[si % glyphs.length];
      S.drawStone(ctx, pad + (sv.x + 0.5) * s, pad + (sv.y + 0.5) * s, s, glyph, {
        color: color, onTarget: onT, onPlate: onP, t: t, scale: sv.scale, alpha: sv.alpha
      });
    }

    /* 行者 */
    var px = pad + (this.vis.player.x + 0.5) * s;
    var py = pad + (this.vis.player.y + 0.5) * s;
    if (this.shake) {
      var k = 1 - this.shake.t / this.shake.dur;
      var wob = Math.sin(k * Math.PI * 3) * k;
      px += this.shake.dx * wob;
      py += this.shake.dy * wob;
    }
    var moving = !!(this.anim && this.anim.player);
    var bob = moving ? -Math.abs(Math.sin(this.walk)) * s * 0.045 : Math.sin(t * 2.2) * s * 0.012;
    S.drawPlayer(ctx, px, py, s, {
      dir: this.facing, phase: this.walk, moving: moving, bob: bob,
      alpha: this.playerFx.alpha, scale: this.playerFx.scale
    });

    /* 粒子 */
    for (i = 0; i < this.particles.length; i++) {
      var p = this.particles[i];
      var lifeP = p.life / p.max;
      var ppx = pad + (p.x + 0.5) * s, ppy = pad + (p.y + 0.5) * s;
      if (p.type === 'dust') {
        ctx.save();
        ctx.globalAlpha = (1 - lifeP) * 0.32;
        ctx.fillStyle = p.dark ? 'rgb(40, 50, 58)' : 'rgb(120, 95, 65)';
        ctx.beginPath();
        ctx.arc(ppx, ppy, p.size * s * (0.6 + lifeP * 1.3), 0, TAU);
        ctx.fill();
        ctx.restore();
      } else if (p.type === 'spark') {
        S.drawSparkle(ctx, ppx, ppy, p.size * s * (1 - lifeP * 0.55), p.color, 1 - lifeP * lifeP);
      } else if (p.type === 'dot') {
        ctx.save();
        ctx.globalAlpha = (1 - lifeP) * 0.9;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(ppx, ppy, p.size * s * (1 - lifeP * 0.5), 0, TAU);
        ctx.fill();
        ctx.restore();
      } else if (p.type === 'petal') {
        ctx.save();
        ctx.globalAlpha = Math.min(1, (1 - lifeP) * 2.2) * 0.92;
        ctx.translate(ppx, ppy);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * s, p.size * s * 0.5, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }
  };

  /* ---------- 坐标换算 ---------- */
  Renderer.prototype.cellFromPoint = function (clientX, clientY) {
    var rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    var x = (clientX - rect.left) * (this.cssW / rect.width) - this.pad;
    var y = (clientY - rect.top) * (this.cssH / rect.height) - this.pad;
    var c = Math.floor(x / this.tile), r = Math.floor(y / this.tile);
    if (r < 0 || c < 0 || r >= this.level.h || c >= this.level.w) return null;
    return { r: r, c: c };
  };

  GY.Renderer = Renderer;
})(window.GY);
