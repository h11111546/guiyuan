/* ============================================================
 * 归元阵 · 主控（关卡切换、输入、计时、过关流程、成就、试炼、设置）
 * ============================================================ */
(function (GY) {
  'use strict';

  var LEVELS = window.GY_LEVELS || [];
  var UI = GY.UI, Storage = GY.Storage, Audio = GY.Audio;

  var state = {
    index: 0,
    game: null,
    renderer: null,
    animating: false,
    queue: [],
    hintShown: false,
    finishing: false,
    timer: { running: false, elapsed: 0, last: 0 },
    winData: null,
    attempt: { undos: 0, resets: 0, hintUsed: false }
  };

  function levelIndexById(id) {
    for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === id) return i;
    return -1;
  }

  function isTrial() {
    return !!(Storage.data && Storage.data.settings && Storage.data.settings.trial);
  }

  function canUndoNow() {
    var g = state.game;
    return !!g && !isTrial() && !g.won && g.history.length > 0;
  }

  /* 解锁成就并提示；names 用于合并同一次触发的多个成就 */
  function award(id, names) {
    if (!Storage.unlockAchievement(id)) return false;
    var a = null;
    for (var i = 0; i < GY.ACHIEVEMENTS.length; i++) if (GY.ACHIEVEMENTS[i].id === id) a = GY.ACHIEVEMENTS[i];
    if (!a) return false;
    if (names) { names.push(a.name); return true; }
    UI.toast('成就达成：' + a.name, 2600);
    return true;
  }

  /* ============================================================
   *  关卡装载
   * ============================================================ */
  function loadLevel(index, opts) {
    opts = opts || {};
    index = Math.max(0, Math.min(LEVELS.length - 1, index));
    var data = LEVELS[index];
    state.index = index;
    state.game = new GY.Game(data);
    state.animating = false;
    state.queue = [];
    state.hintShown = false;
    state.finishing = false;
    state.winData = null;
    state.attempt = { undos: 0, resets: 0, hintUsed: false };
    state.timer = { running: false, elapsed: 0, last: performance.now() };

    state.renderer.setGame(state.game);
    var ch = GY.CHAPTERS[data.chapter - 1];
    UI.setLevel(data, ch, index, LEVELS.length);
    UI.setTrial(isTrial());
    UI.setSteps(0, 0, false);
    UI.setGoal(0, state.game.level.targetList.length);
    UI.setTime(0);
    UI.renderProgress(LEVELS, Storage.data);
    Storage.setLastLevel(data.id);
    if (opts.toast) UI.toast(opts.toast);
  }

  /* ============================================================
   *  计时
   * ============================================================ */
  function startTimerIfNeeded() {
    if (!state.timer.running) {
      state.timer.running = true;
      state.timer.last = performance.now();
    }
  }

  function resetTimer() {
    state.timer = { running: false, elapsed: 0, last: performance.now() };
    UI.setTime(0);
  }

  setInterval(function () {
    var now = performance.now();
    if (state.timer.running && !UI.isModalOpen() && !document.hidden) {
      state.timer.elapsed += Math.max(0, now - state.timer.last);
    }
    state.timer.last = now;
    UI.setTime(state.timer.elapsed / 1000);
  }, 200);

  /* ============================================================
   *  走子 / 撤销 / 重来 / 锦囊
   * ============================================================ */
  function tryMove(dir) {
    if (UI.isModalOpen() || state.finishing || !state.game) return;
    if (state.animating) {
      if (state.queue.length < 4) state.queue.push(dir);
      return;
    }
    doMove(dir);
  }

  function doMove(dir) {
    var g = state.game;
    if (!g || g.won) return;
    var L = g.level;
    /* 天工试炼：步数用尽后不能再走 */
    if (isTrial() && g.steps >= L.par) {
      Audio.play('locked');
      UI.toast('步数已尽——按「重来」再试一次', 1800);
      state.renderer.bump(dir);
      return;
    }
    var ev = g.move(dir);
    if (!ev) return;
    if (!ev.ok) {
      state.renderer.bump(dir);
      Audio.play('bump');
      if (ev.reason === 'gate') UI.toast('石门紧闭——需有灵石压住机关枢', 1500);
      else if (ev.reason === 'pit') UI.toast('归墟深不见底——需推入一枚灵石将它填平', 1700);
      return;
    }
    startTimerIfNeeded();
    state.animating = true;

    if (ev.teleport) Audio.play('portal');
    else if (ev.pitFilled) Audio.play('fall');
    else if (ev.stone) Audio.play('push');
    else Audio.play('step');
    if (ev.gateChanged) Audio.play(ev.gatesAfter ? 'gateOpen' : 'gateClose');
    if (ev.hitTarget) {
      setTimeout(function () { Audio.play('target'); }, 120);
    }
    if (ev.pitFilled) award('pit');

    UI.setSteps(ev.steps, ev.pushes, canUndoNow());
    UI.setGoal(g.coveredCount(), g.level.targetList.length);

    state.renderer.onMove(ev, function () {
      state.animating = false;
      if (ev.won) { onWin(); return; }
      drainQueue();
    });
  }

  /* 依次消化动画期间缓冲的按键（最多 4 步） */
  function drainQueue() {
    while (!state.animating && state.queue.length && !state.finishing && !UI.isModalOpen()) {
      doMove(state.queue.shift());
    }
  }

  function undo() {
    if (UI.isModalOpen() || state.finishing || !state.game) return;
    if (state.game.won) return;
    if (isTrial()) {
      Audio.play('locked');
      UI.toast('天工试炼中不可撤销——落子无悔', 1600);
      return;
    }
    if (state.animating) return;
    var g = state.game;
    var res = g.undo();
    if (!res) { UI.toast('没有可撤销的步骤'); return; }
    state.attempt.undos++;
    Audio.play('undo');
    state.animating = true;
    UI.setSteps(res.steps, res.pushes, canUndoNow());
    UI.setGoal(g.coveredCount(), g.level.targetList.length);
    state.renderer.onUndo(res, function () {
      state.animating = false;
      drainQueue();
    });
  }

  function resetLevel(silent) {
    if (state.finishing || !state.game) return;
    state.game.reset();
    state.animating = false;
    state.queue = [];
    if (!silent) state.attempt.resets++;
    resetTimer();
    state.renderer.onReset();
    UI.setSteps(0, 0, false);
    UI.setGoal(0, state.game.level.targetList.length);
    if (!silent) {
      Audio.play('reset');
      UI.toast(isTrial() ? '重新开始——限 ' + state.game.level.par + ' 步内过关' : '已重新开始本关');
    }
  }

  function showHint() {
    if (UI.isModalOpen() || !state.game) return;
    var data = LEVELS[state.index];
    if (!state.hintShown) {
      state.hintShown = true;
      state.attempt.hintUsed = true;
      UI.setHint(data.hint);
      Audio.play('click');
      var box = document.getElementById('hint-box');
      if (box && box.scrollIntoView) {
        try { box.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) { /* ignore */ }
      }
    } else {
      UI.toast('锦囊已展开：' + data.hint, 3600);
    }
  }

  /* ============================================================
   *  过关
   * ============================================================ */
  function onWin() {
    var g = state.game, data = LEVELS[state.index];
    var trial = isTrial();
    state.timer.running = false;
    state.finishing = true;
    state.queue = [];
    UI.setSteps(g.steps, g.pushes, false);   /* 过关后禁用撤销 */
    var timeSec = Math.max(0, state.timer.elapsed / 1000);
    var rec = Storage.recordWin(data.id, g.steps, g.pushes, timeSec, data.par);
    state.winData = rec;

    /* 成就判定 */
    var names = [];
    award('first', names);
    if (data.chapter === 8) award('color', names);
    if (data.chapter === 9) award('chapter9', names);
    if (state.attempt.undos === 0 && state.attempt.resets === 0) award('no_undo', names);
    if (!state.attempt.hintUsed && data.chapter >= 5) award('hintless', names);
    if (trial) award('trial', names);
    var stars = Storage.totalStars();
    if (stars >= 10) award('stars10', names);
    if (stars >= 36) award('stars36', names);
    if (Storage.clearedCount() >= LEVELS.length) award('all', names);

    Audio.play('win');
    state.renderer.celebrate();
    UI.renderProgress(LEVELS, Storage.data);

    var hasNext = state.index < LEVELS.length - 1;
    var allDone = Storage.clearedCount() >= LEVELS.length;
    setTimeout(function () {
      if (state.game !== g) return;   /* 期间已切换关卡 */
      UI.showWin({
        level: data, steps: g.steps, pushes: g.pushes, time: timeSec, par: data.par,
        rating: rec.rating, firstClear: rec.firstClear, isBestSteps: rec.isBestSteps, isBestTime: rec.isBestTime,
        hasNext: hasNext, allDone: allDone, trial: trial
      });
      if (names.length) {
        setTimeout(function () { UI.toast('成就达成：' + names.join(' · '), 3200); }, 260);
      }
    }, 640);
  }

  /* ============================================================
   *  界面回调
   * ============================================================ */
  var callbacks = {
    onMove: tryMove,
    onUndo: undo,
    onReset: function () { resetLevel(false); },
    onHint: showHint,

    onPrev: function () {
      if (state.index > 0) { Audio.play('click'); loadLevel(state.index - 1); }
    },
    onNext: function () {
      if (state.index >= LEVELS.length - 1) return;
      if (!Storage.isUnlocked(state.index + 1)) {
        Audio.play('locked');
        UI.toast('先解开本关，才能前往下一阵');
        return;
      }
      Audio.play('click');
      loadLevel(state.index + 1);
    },

    onOpenLevels: function () {
      Audio.play('click');
      UI.renderLevels(LEVELS, Storage.data, state.index);
      UI.openModal('modal-levels');
    },
    onSelectLevel: function (idx) {
      Audio.play('click');
      UI.closeModal('modal-levels');
      loadLevel(idx);
    },
    onLockedClick: function () {
      Audio.play('locked');
      UI.toast('先解开上一关，才能解锁此阵');
    },
    onOpenAchievements: function () {
      Audio.play('click');
      UI.renderAchievements(Storage.data);
      UI.openModal('modal-achievements');
    },
    onOpenSettings: function () {
      Audio.play('click');
      UI.syncSettings(Storage.data.settings, Storage.data.unlockAll);
      UI.openModal('modal-settings');
    },

    onReplay: function () {
      UI.closeModal('modal-win');
      Audio.play('click');
      loadLevel(state.index);
    },
    onWinNext: function () {
      UI.closeModal('modal-win');
      Audio.play('click');
      if (state.index < LEVELS.length - 1) loadLevel(state.index + 1);
      else loadLevel(0);
    },

    onToggleSfx: function (on) {
      Storage.setSetting('sfx', on);
      Audio.setSfx(on);
      if (on) Audio.play('click');
    },
    onToggleMusic: function (on) {
      Storage.setSetting('music', on);
      Audio.setMusic(on);
    },
    onToggleTrial: function (force) {
      var on = typeof force === 'boolean' ? force : !isTrial();
      Storage.setSetting('trial', on);
      UI.setTrial(on);
      Audio.play('click');
      if (state.game) {
        UI.setSteps(state.game.steps, state.game.pushes, canUndoNow());
        var par = state.game.level.par;
        if (on) {
          if (state.game.steps > par) UI.toast('已开启天工试炼：当前步数已超限，请「重来」开始', 2600);
          else UI.toast('已开启天工试炼：限 ' + par + ' 步内过关，且不可撤销', 2600);
        } else {
          UI.toast('已关闭天工试炼');
        }
      }
    },
    onUnlockAll: function () {
      Storage.unlockAll();
      UI.syncSettings(Storage.data.settings, Storage.data.unlockAll);
      UI.renderProgress(LEVELS, Storage.data);
      Audio.play('click');
      UI.toast('已解锁全部关卡，可随时挑战任意一阵');
    },
    onResetProgress: function () {
      if (!window.confirm('确定要重置全部通关进度与成就吗？此操作不可撤销。')) return;
      Storage.resetProgress();
      UI.syncSettings(Storage.data.settings, Storage.data.unlockAll);
      UI.closeModal('modal-settings');
      loadLevel(0, { toast: '进度已重置，重新开始归元之旅' });
    },
    onModalClose: function (id) {
      if (id === 'modal-win') state.finishing = false;
    }
  };

  /* ============================================================
   *  输入
   * ============================================================ */
  function bindInputs() {
    var canvas = document.getElementById('board');

    /* 键盘 */
    document.addEventListener('keydown', function (e) {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      var tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (UI.isModalOpen()) {
        if (e.key === 'Enter' && UI.openId === 'modal-win') {
          e.preventDefault();
          callbacks.onWinNext();
        }
        return;
      }
      var k = e.key, dir = null;
      if (k === 'ArrowUp' || k === 'w' || k === 'W') dir = 'up';
      else if (k === 'ArrowDown' || k === 's' || k === 'S') dir = 'down';
      else if (k === 'ArrowLeft' || k === 'a' || k === 'A') dir = 'left';
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') dir = 'right';
      if (dir) { e.preventDefault(); tryMove(dir); return; }
      if (k === 'z' || k === 'Z') { e.preventDefault(); undo(); }
      else if (k === 'r' || k === 'R') { e.preventDefault(); resetLevel(false); }
      else if (k === 'h' || k === 'H') { e.preventDefault(); showHint(); }
      else if (k === 't' || k === 'T') { e.preventDefault(); callbacks.onToggleTrial(); }
    });

    /* 棋盘：滑动 / 轻点相邻格 */
    var ptr = null;
    canvas.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      ptr = { id: e.pointerId, x: e.clientX, y: e.clientY };
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!ptr || e.pointerId !== ptr.id) return;
      var dx = e.clientX - ptr.x, dy = e.clientY - ptr.y;
      if (Math.abs(dx) < 22 && Math.abs(dy) < 22) return;
      var dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      ptr = null;
      tryMove(dir);
    });
    canvas.addEventListener('pointerup', function (e) {
      if (!ptr || e.pointerId !== ptr.id) return;
      var dx = e.clientX - ptr.x, dy = e.clientY - ptr.y;
      ptr = null;
      if (Math.abs(dx) > 10 || Math.abs(dy) > 10) return;
      var cell = state.renderer.cellFromPoint(e.clientX, e.clientY);
      if (!cell || !state.game) return;
      var pr = state.game.player.r, pc = state.game.player.c;
      var dr = cell.r - pr, dc = cell.c - pc;
      if (Math.abs(dr) + Math.abs(dc) === 1) {
        tryMove(dr === -1 ? 'up' : dr === 1 ? 'down' : dc === -1 ? 'left' : 'right');
      }
    });
    canvas.addEventListener('pointercancel', function () { ptr = null; });

    /* 屏幕方向键（支持长按连走） */
    var dpadBtns = document.querySelectorAll('.dpad-btn');
    for (var i = 0; i < dpadBtns.length; i++) {
      (function (btn) {
        var dir = btn.getAttribute('data-dir');
        var holdT = null, repT = null;
        function stop() {
          btn.classList.remove('pressed');
          if (holdT) { clearTimeout(holdT); holdT = null; }
          if (repT) { clearInterval(repT); repT = null; }
        }
        btn.addEventListener('pointerdown', function (e) {
          e.preventDefault();
          stop();
          btn.classList.add('pressed');
          tryMove(dir);
          holdT = setTimeout(function () {
            repT = setInterval(function () { tryMove(dir); }, 115);
          }, 340);
        });
        btn.addEventListener('pointerup', stop);
        btn.addEventListener('pointercancel', stop);
        btn.addEventListener('pointerleave', stop);
        btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
        /* 键盘（Enter / 空格）触发 */
        btn.addEventListener('click', function (e) { if (e.detail === 0) tryMove(dir); });
      })(dpadBtns[i]);
    }
  }

  /* ============================================================
   *  启动
   * ============================================================ */
  function boot() {
    Storage.load();
    Audio.init(Storage.data.settings);
    UI.init(callbacks);
    state.renderer = new GY.Renderer(document.getElementById('board'));
    bindInputs();
    UI.syncSettings(Storage.data.settings, Storage.data.unlockAll);

    /* 起始关卡：URL 指定 > 上次游玩（尚未通关则继续）> 第一个未通关的已解锁关卡 */
    var startIdx = -1;
    var hash = (location.hash || '').replace(/^#/, '');
    var m = /(?:^|[?&])level=([0-9]-[0-9])/.exec(location.search) || /^([0-9]-[0-9])$/.exec(hash);
    if (m) startIdx = levelIndexById(m[1]);
    var lastIdx = levelIndexById(Storage.data.lastLevel);
    if (startIdx < 0 && lastIdx >= 0 && Storage.isUnlocked(lastIdx) && !Storage.isCleared(LEVELS[lastIdx].id)) {
      startIdx = lastIdx;
    }
    if (startIdx < 0) {
      for (var i = 0; i < LEVELS.length; i++) {
        if (Storage.isUnlocked(i) && !Storage.isCleared(LEVELS[i].id)) { startIdx = i; break; }
      }
    }
    if (startIdx < 0) startIdx = lastIdx >= 0 ? lastIdx : 0;
    loadLevel(startIdx);

    /* 首次交互后启动雅乐（浏览器自动播放策略） */
    var unlock = function () {
      Audio.unlock();
      document.removeEventListener('pointerdown', unlock);
      document.removeEventListener('keydown', unlock);
    };
    document.addEventListener('pointerdown', unlock);
    document.addEventListener('keydown', unlock);

    /* 切到后台时暂停声音 */
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) Audio.pause();
      else Audio.resume();
    });

    /* 调试 / 自动化测试钩子 */
    GY.app = {
      state: state,
      levels: LEVELS,
      loadLevel: loadLevel,
      tryMove: tryMove,
      undo: undo,
      resetLevel: resetLevel,
      showHint: showHint,
      callbacks: callbacks,
      isTrial: isTrial
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window.GY);
