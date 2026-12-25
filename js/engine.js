/* ============================================================
 * 归元阵 · 规则引擎（纯逻辑，不依赖 DOM）
 * ------------------------------------------------------------
 * 规则与 tools/solve.py 一一对应：
 *   - 行者可走地面 / 阵眼 / 墨池 / 流云道 / 机关枢 / 开启的石门 / 传送阵 / 已填平的归墟
 *   - 灵石可被推入地面 / 阵眼 / 流云道 / 机关枢 / 开启的石门 / 已填平的归墟
 *   - 灵石不可进入：山岩、墨池、传送阵、关闭的石门、未填平的归墟、其他灵石
 *   - 灵石落入流云道后，沿箭头逐格滑行，直到被挡住；滑入归墟则填平归墟、灵石消失
 *   - 把灵石推入未填平的归墟：归墟被填平，灵石消失（行者仍走到灵石原来的格子）
 *   - 石门开启条件：至少有一枚「别的」灵石压在机关枢上
 *   - 行者踏上传送阵立刻遁至同数字的另一座阵（每次移动只遁一次）
 *   - 阴阳：朱砂灵石只归朱砂阵眼，青玉灵石只归青玉阵眼；普通阵眼不挑灵石
 *   - 所有阵眼都被「颜色匹配」的灵石覆盖即过关
 * ============================================================ */
window.GY = window.GY || {};
(function (GY) {
  'use strict';

  var SLIDE_CHARS = { '^': 0, 'v': 1, '<': 2, '>': 3 };
  var SLIDE_VECS = [[-1, 0], [1, 0], [0, -1], [0, 1]]; // 与 SLIDE_CHARS 对应
  var DIR_VECS = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] };
  var TARGET_CODE = { '.': 'n', 'R': 'r', 'B': 'b' };

  /* ---------- 解析关卡 ---------- */
  function parseLevel(data) {
    var rows = data.map;
    var h = rows.length;
    var w = 0;
    for (var k = 0; k < rows.length; k++) w = Math.max(w, rows[k].length);
    var n = w * h;

    var L = {
      id: data.id,
      title: data.title,
      w: w, h: h, rows: rows,
      walls: new Uint8Array(n),
      water: new Uint8Array(n),
      pits: new Uint8Array(n),
      targets: new Uint8Array(n),
      targetColor: new Array(n),     // null | 'n' | 'r' | 'b'
      plates: new Uint8Array(n),
      gates: new Uint8Array(n),
      slides: new Int8Array(n),
      portals: new Array(n),
      portalMap: new Map(),
      portalList: [],
      targetList: [],
      plateList: [],
      gateList: [],
      pitList: [],
      stoneStart: [],
      playerStart: null,
      par: data.par || 0
    };
    for (var i = 0; i < n; i++) { L.slides[i] = -1; L.portals[i] = null; L.targetColor[i] = null; }

    var portalCells = {};
    for (var r = 0; r < h; r++) {
      var row = rows[r];
      for (var c = 0; c < w; c++) {
        var ch = c < row.length ? row.charAt(c) : ' ';
        var idx = r * w + c;
        if (ch === '#') L.walls[idx] = 1;
        else if (ch === ' ') { /* 地面 */ }
        else if (ch === '.') { L.targets[idx] = 1; L.targetColor[idx] = 'n'; }
        else if (ch === 'R') { L.targets[idx] = 1; L.targetColor[idx] = 'r'; }
        else if (ch === 'B') { L.targets[idx] = 1; L.targetColor[idx] = 'b'; }
        else if (ch === '$') L.stoneStart.push({ r: r, c: c, color: 'n' });
        else if (ch === 'r') L.stoneStart.push({ r: r, c: c, color: 'r' });
        else if (ch === 'b') L.stoneStart.push({ r: r, c: c, color: 'b' });
        else if (ch === '*') { L.stoneStart.push({ r: r, c: c, color: 'n' }); L.targets[idx] = 1; L.targetColor[idx] = 'n'; }
        else if (ch === 'x') { L.stoneStart.push({ r: r, c: c, color: 'r' }); L.targets[idx] = 1; L.targetColor[idx] = 'r'; }
        else if (ch === 'y') { L.stoneStart.push({ r: r, c: c, color: 'b' }); L.targets[idx] = 1; L.targetColor[idx] = 'b'; }
        else if (ch === '@') L.playerStart = { r: r, c: c };
        else if (ch === '+') { L.playerStart = { r: r, c: c }; L.targets[idx] = 1; L.targetColor[idx] = 'n'; }
        else if (ch === '~') L.water[idx] = 1;
        else if (ch === 'o') L.pits[idx] = 1;
        else if (ch === 'p') L.plates[idx] = 1;
        else if (ch === 'g') L.gates[idx] = 1;
        else if (SLIDE_CHARS.hasOwnProperty(ch)) L.slides[idx] = SLIDE_CHARS[ch];
        else if (ch >= '1' && ch <= '4') {
          L.portals[idx] = ch;
          (portalCells[ch] = portalCells[ch] || []).push(idx);
        } else {
          throw new Error('关卡 ' + data.id + ' 含未知符号「' + ch + '」');
        }
      }
    }
    if (!L.playerStart) throw new Error('关卡 ' + data.id + ' 缺少行者 @');

    Object.keys(portalCells).forEach(function (digit) {
      var cells = portalCells[digit];
      if (cells.length !== 2) throw new Error('关卡 ' + data.id + ' 的传送阵「' + digit + '」必须恰好出现两次');
      L.portalMap.set(cells[0], cells[1]);
      L.portalMap.set(cells[1], cells[0]);
      L.portalList.push({ digit: digit, a: cells[0], b: cells[1] });
    });
    for (var t = 0; t < n; t++) {
      if (L.targets[t]) L.targetList.push(t);
      if (L.plates[t]) L.plateList.push(t);
      if (L.gates[t]) L.gateList.push(t);
      if (L.pits[t]) L.pitList.push(t);
    }
    return L;
  }

  /* ---------- 对局 ---------- */
  function Game(levelData) {
    this.data = levelData;
    this.level = parseLevel(levelData);
    this.reset();
  }

  Game.prototype.reset = function () {
    var L = this.level;
    this.player = { r: L.playerStart.r, c: L.playerStart.c };
    this.stones = L.stoneStart.map(function (p, i) {
      return { id: i, r: p.r, c: p.c, color: p.color, alive: true };
    });
    this.filled = {};          // 已填平的归墟：idx -> true
    this.steps = 0;
    this.pushes = 0;
    this.history = [];
    this.won = false;
  };

  Game.prototype.inside = function (r, c) {
    return r >= 0 && c >= 0 && r < this.level.h && c < this.level.w;
  };

  Game.prototype.stoneAt = function (r, c) {
    for (var i = 0; i < this.stones.length; i++) {
      var s = this.stones[i];
      if (s.alive && s.r === r && s.c === c) return s;
    }
    return null;
  };

  Game.prototype.isPitOpen = function (r, c) {
    var L = this.level;
    var idx = r * L.w + c;
    return !!(L.pits[idx] && !this.filled[idx]);
  };

  /* 石门是否开启：至少有一枚灵石（可排除某枚正在移动的灵石）压在机关枢上 */
  Game.prototype.gateOpen = function (excludeStone) {
    var L = this.level;
    for (var i = 0; i < this.stones.length; i++) {
      var s = this.stones[i];
      if (!s.alive || s === excludeStone) continue;
      if (L.plates[s.r * L.w + s.c]) return true;
    }
    return false;
  };

  /* 灵石能否进入某格（excludeStone 为正在移动的那枚灵石） */
  Game.prototype.canStoneEnter = function (r, c, excludeStone) {
    if (!this.inside(r, c)) return false;
    var L = this.level;
    var idx = r * L.w + c;
    if (L.walls[idx] || L.water[idx]) return false;
    if (L.portals[idx] !== null) return false;
    if (L.pits[idx] && !this.filled[idx]) return false;
    if (L.gates[idx] && !this.gateOpen(excludeStone)) return false;
    if (this.stoneAt(r, c)) return false;
    return true;
  };

  Game.prototype.snapshot = function () {
    var filled = [];
    for (var k in this.filled) if (this.filled[k]) filled.push(parseInt(k, 10));
    return {
      player: { r: this.player.r, c: this.player.c },
      stones: this.stones.map(function (s) { return [s.r, s.c, s.alive ? 1 : 0]; }),
      filled: filled,
      steps: this.steps,
      pushes: this.pushes
    };
  };

  Game.prototype.restore = function (snap) {
    this.player.r = snap.player.r;
    this.player.c = snap.player.c;
    for (var i = 0; i < this.stones.length; i++) {
      this.stones[i].r = snap.stones[i][0];
      this.stones[i].c = snap.stones[i][1];
      this.stones[i].alive = !!snap.stones[i][2];
    }
    this.filled = {};
    for (var k = 0; k < snap.filled.length; k++) this.filled[snap.filled[k]] = true;
    this.steps = snap.steps;
    this.pushes = snap.pushes;
    this.won = false;
  };

  /* 某枚灵石是否与某阵眼颜色匹配：普通阵眼不挑灵石 */
  Game.prototype.matches = function (stone, idx) {
    var tc = this.level.targetColor[idx];
    if (!stone || !stone.alive) return false;
    if (tc === 'r' || tc === 'b') return stone.color === tc;
    return true;
  };

  Game.prototype.checkWon = function () {
    var L = this.level;
    if (!L.targetList.length) return false;
    for (var i = 0; i < L.targetList.length; i++) {
      var idx = L.targetList[i];
      if (!this.matches(this.stoneAt(Math.floor(idx / L.w), idx % L.w), idx)) return false;
    }
    return true;
  };

  Game.prototype.coveredCount = function () {
    var L = this.level, count = 0;
    for (var i = 0; i < L.targetList.length; i++) {
      var idx = L.targetList[i];
      if (this.matches(this.stoneAt(Math.floor(idx / L.w), idx % L.w), idx)) count++;
    }
    return count;
  };

  /**
   * 走一步。返回事件对象（供渲染与音效使用）；无法移动时返回 { ok:false, reason }。
   * 事件字段：
   *   dir, playerFrom, playerTo, teleport:{from,to}|null,
   *   stone:{ id, color, from, to, path:[{r,c}...], wasOnTarget, nowOnTarget, fell }|null,
   *   pitFilled:{r,c}|null,
   *   gatesBefore, gatesAfter, gateChanged, hitTarget, leftTarget, won, steps, pushes
   */
  Game.prototype.move = function (dirName) {
    if (this.won) return null;
    var d = DIR_VECS[dirName];
    if (!d) return null;
    var L = this.level, w = L.w;
    var pr = this.player.r, pc = this.player.c;
    var nr = pr + d[0], nc = pc + d[1];

    if (!this.inside(nr, nc) || L.walls[nr * w + nc]) return { ok: false, reason: 'wall', dir: dirName };
    if (this.isPitOpen(nr, nc)) return { ok: false, reason: 'pit', dir: dirName };
    var gatesBefore = this.gateOpen(null);
    if (L.gates[nr * w + nc] && !gatesBefore) return { ok: false, reason: 'gate', dir: dirName };

    var stone = this.stoneAt(nr, nc);
    var stoneEvent = null;
    var pitFilled = null;
    var hitTarget = false, leftTarget = false;

    if (stone) {
      var dr = nr + d[0], dc = nc + d[1];
      var dstIdx = this.inside(dr, dc) ? dr * w + dc : -1;
      var intoPit = dstIdx >= 0 && L.pits[dstIdx] && !this.filled[dstIdx];

      if (!intoPit && !this.canStoneEnter(dr, dc, stone)) {
        return { ok: false, reason: 'stone', dir: dirName };
      }

      this.history.push(this.snapshot());
      var wasOnTarget = this.matches(stone, stone.r * w + stone.c);
      var path = [{ r: stone.r, c: stone.c }];
      var fell = false;

      if (intoPit) {
        /* 推入归墟：灵石消失，归墟填平 */
        stone.r = dr; stone.c = dc;
        path.push({ r: dr, c: dc });
        stone.alive = false;
        this.filled[dstIdx] = true;
        pitFilled = { r: dr, c: dc };
        fell = true;
      } else {
        stone.r = dr; stone.c = dc;
        path.push({ r: dr, c: dc });
        /* 流云道：顺箭头滑行，直到被挡住；滑入归墟则填平归墟 */
        var guard = 0;
        while (guard++ < 200) {
          var sdir = L.slides[stone.r * w + stone.c];
          if (sdir < 0) break;
          var v = SLIDE_VECS[sdir];
          var sr = stone.r + v[0], sc = stone.c + v[1];
          if (!this.inside(sr, sc)) break;
          var sidx = sr * w + sc;
          if (L.pits[sidx] && !this.filled[sidx]) {
            stone.r = sr; stone.c = sc;
            path.push({ r: sr, c: sc });
            stone.alive = false;
            this.filled[sidx] = true;
            pitFilled = { r: sr, c: sc };
            fell = true;
            break;
          }
          if (!this.canStoneEnter(sr, sc, stone)) break;
          stone.r = sr; stone.c = sc;
          path.push({ r: sr, c: sc });
        }
      }

      var nowOnTarget = this.matches(stone, stone.r * w + stone.c);
      hitTarget = nowOnTarget && !wasOnTarget;
      leftTarget = wasOnTarget && !nowOnTarget;
      stoneEvent = {
        id: stone.id,
        color: stone.color,
        from: path[0],
        to: { r: stone.r, c: stone.c },
        path: path,
        wasOnTarget: wasOnTarget,
        nowOnTarget: nowOnTarget,
        fell: fell
      };
      this.pushes++;
    } else {
      this.history.push(this.snapshot());
    }

    /* 行者移动（推入归墟时也走到灵石原来的格子） */
    this.player.r = nr; this.player.c = nc;

    /* 传送阵 */
    var teleport = null;
    var pidx = nr * w + nc;
    if (L.portalMap.has(pidx)) {
      var exitIdx = L.portalMap.get(pidx);
      var er = Math.floor(exitIdx / w), ec = exitIdx % w;
      if (!this.stoneAt(er, ec)) {
        teleport = { from: { r: nr, c: nc }, to: { r: er, c: ec } };
        this.player.r = er; this.player.c = ec;
      }
    }

    this.steps++;
    var gatesAfter = this.gateOpen(null);
    var won = this.checkWon();
    if (won) this.won = true;

    return {
      ok: true,
      dir: dirName,
      playerFrom: { r: pr, c: pc },
      playerTo: { r: this.player.r, c: this.player.c },
      teleport: teleport,
      stone: stoneEvent,
      pitFilled: pitFilled,
      gatesBefore: gatesBefore,
      gatesAfter: gatesAfter,
      gateChanged: gatesBefore !== gatesAfter,
      hitTarget: hitTarget,
      leftTarget: leftTarget,
      won: won,
      steps: this.steps,
      pushes: this.pushes
    };
  };

  /* 撤销一步；返回 { from, to } 供渲染做回退动画 */
  Game.prototype.undo = function () {
    if (!this.history.length) return null;
    var from = {
      player: { r: this.player.r, c: this.player.c },
      stones: this.stones.map(function (s) { return { r: s.r, c: s.c, alive: s.alive }; }),
      filled: Object.keys(this.filled).map(Number)
    };
    var snap = this.history.pop();
    this.restore(snap);
    return {
      from: from,
      to: {
        player: { r: this.player.r, c: this.player.c },
        stones: this.stones.map(function (s) { return { r: s.r, c: s.c, alive: s.alive }; }),
        filled: Object.keys(this.filled).map(Number)
      },
      steps: this.steps,
      pushes: this.pushes
    };
  };

  /* 当前状态编码（调试 / 测试用） */
  Game.prototype.encode = function () {
    var L = this.level;
    var cells = [];
    for (var i = 0; i < this.stones.length; i++) {
      var s = this.stones[i];
      if (s.alive) cells.push(s.r * L.w + s.c);
    }
    cells.sort(function (a, b) { return a - b; });
    var filled = Object.keys(this.filled).map(Number).sort(function (a, b) { return a - b; });
    return this.player.r * L.w + this.player.c + '|' + cells.join(',') + '|' + filled.join(',');
  };

  GY.parseLevel = parseLevel;
  GY.Game = Game;
})(window.GY);
