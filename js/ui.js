/* ============================================================
 * 归元阵 · 界面层（DOM 更新、弹窗、关卡一览、图例、提示、成就）
 * ============================================================ */
window.GY = window.GY || {};
(function (GY) {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  function makeIcon(type, size) {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var cv = document.createElement('canvas');
    cv.width = Math.round(size * dpr);
    cv.height = Math.round(size * dpr);
    cv.style.width = size + 'px';
    cv.style.height = size + 'px';
    var ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    GY.Sprites.drawIcon(ctx, type, size, 0.8);
    return cv;
  }

  /* 本关出现的机关（按固定顺序） */
  function mechanicsOf(level) {
    var has = { stone: true, target: true };
    for (var r = 0; r < level.map.length; r++) {
      var row = level.map[r];
      for (var c = 0; c < row.length; c++) {
        var ch = row.charAt(c);
        if (ch === '~') has.water = true;
        else if (ch === '^' || ch === 'v' || ch === '<' || ch === '>') has.slide = true;
        else if (ch >= '1' && ch <= '4') has.portal = true;
        else if (ch === 'p') has.plate = true;
        else if (ch === 'g') has.gate = true;
        else if (ch === 'o') has.pit = true;
        else if (ch === 'r' || ch === 'b' || ch === 'R' || ch === 'B' || ch === 'x' || ch === 'y') has.color = true;
      }
    }
    return GY.MECHANIC_ORDER.filter(function (k) { return has[k]; });
  }

  var UI = {
    el: {},
    cb: null,
    openId: null,
    _toastTimer: null,
    _lastFocus: null,
    _trial: false,
    _par: 0,

    init: function (cb) {
      this.cb = cb;
      var ids = [
        'hud-steps', 'hud-par', 'hud-time', 'hud-goal', 'chip-steps',
        'lv-chapter', 'lv-title', 'lv-epigraph', 'goal-dots', 'goal-text', 'legend',
        'hint-box', 'hint-title', 'hint-text',
        'btn-undo', 'btn-reset', 'btn-hint', 'btn-prev', 'btn-next', 'btn-trial',
        'btn-levels', 'btn-achievements', 'btn-help', 'btn-settings',
        'progress-text', 'progress-bar', 'progress-sub',
        'levels-body', 'help-mechs', 'ach-list', 'ach-sub',
        'set-sfx', 'set-music', 'set-trial', 'btn-unlock-all', 'btn-reset-progress',
        'win-seal', 'win-kicker', 'win-title', 'win-epigraph', 'win-stars', 'win-rating',
        'win-rating-desc', 'win-steps', 'win-par', 'win-time', 'win-time-note', 'win-pushes',
        'win-note', 'win-replay', 'win-levels', 'win-next',
        'toast', 'scroll-frame', 'board-wrap', 'board'
      ];
      for (var i = 0; i < ids.length; i++) this.el[ids[i]] = $(ids[i]);

      this.buildHelp();
      this.bind();
    },

    /* ---------- 静态绑定 ---------- */
    bind: function () {
      var self = this, el = this.el, cb = this.cb;

      /* 弹窗关闭 */
      var closers = document.querySelectorAll('[data-close]');
      for (var i = 0; i < closers.length; i++) {
        closers[i].addEventListener('click', function () {
          self.closeModal(this.getAttribute('data-close'));
        });
      }

      /* 顶栏 */
      el['btn-levels'].addEventListener('click', function () { cb.onOpenLevels(); });
      el['btn-achievements'].addEventListener('click', function () { cb.onOpenAchievements(); });
      el['btn-help'].addEventListener('click', function () { self.openModal('modal-help'); });
      el['btn-settings'].addEventListener('click', function () { cb.onOpenSettings(); });

      /* 工具按钮 */
      el['btn-undo'].addEventListener('click', function () { cb.onUndo(); });
      el['btn-reset'].addEventListener('click', function () { cb.onReset(); });
      el['btn-hint'].addEventListener('click', function () { cb.onHint(); });
      el['btn-trial'].addEventListener('click', function () { cb.onToggleTrial(); });

      /* 上下关 */
      el['btn-prev'].addEventListener('click', function () { cb.onPrev(); });
      el['btn-next'].addEventListener('click', function () { cb.onNext(); });

      /* 关卡一览（事件委托） */
      el['levels-body'].addEventListener('click', function (e) {
        var btn = e.target.closest ? e.target.closest('.level-btn') : null;
        if (!btn) return;
        var idx = parseInt(btn.getAttribute('data-index'), 10);
        if (isNaN(idx)) return;
        if (btn.classList.contains('locked')) { cb.onLockedClick(); return; }
        cb.onSelectLevel(idx);
      });

      /* 过关弹窗 */
      el['win-replay'].addEventListener('click', function () { cb.onReplay(); });
      el['win-levels'].addEventListener('click', function () { self.closeModal('modal-win'); cb.onOpenLevels(); });
      el['win-next'].addEventListener('click', function () { cb.onWinNext(); });

      /* 设置 */
      el['set-sfx'].addEventListener('change', function () { cb.onToggleSfx(this.checked); });
      el['set-music'].addEventListener('change', function () { cb.onToggleMusic(this.checked); });
      el['set-trial'].addEventListener('change', function () { cb.onToggleTrial(this.checked); });
      el['btn-unlock-all'].addEventListener('click', function () { cb.onUnlockAll(); });
      el['btn-reset-progress'].addEventListener('click', function () { cb.onResetProgress(); });

      /* Esc 关闭弹窗 */
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && self.openId) {
          e.preventDefault();
          self.closeModal(self.openId);
        }
      });
    },

    buildHelp: function () {
      var wrap = this.el['help-mechs'];
      wrap.innerHTML = '';
      var items = [{ key: 'player', name: '行者', desc: '你操控的小道童。可走地面、阵眼、墨池、流云道、机关枢、开启的石门、传送阵与已填平的归墟。' }];
      for (var i = 0; i < GY.MECHANIC_ORDER.length; i++) {
        var k = GY.MECHANIC_ORDER[i];
        items.push({ key: k, name: GY.MECHANICS[k].name, desc: GY.MECHANICS[k].desc });
      }
      for (var j = 0; j < items.length; j++) {
        var it = items[j];
        var row = document.createElement('div');
        row.className = 'mech-item';
        var icon = document.createElement('div');
        icon.className = 'mech-icon';
        icon.appendChild(makeIcon(it.key, 40));
        var body = document.createElement('div');
        var nm = document.createElement('div'); nm.className = 'mech-name'; nm.textContent = it.name;
        var ds = document.createElement('div'); ds.className = 'mech-desc'; ds.textContent = it.desc;
        body.appendChild(nm); body.appendChild(ds);
        row.appendChild(icon); row.appendChild(body);
        wrap.appendChild(row);
      }
    },

    /* ---------- 关卡信息 ---------- */
    setLevel: function (level, chapter, index, total) {
      var el = this.el;
      this._par = level.par || 0;
      el['lv-chapter'].textContent = chapter.name + ' · ' + chapter.title;
      el['lv-title'].textContent = level.title;
      el['lv-epigraph'].textContent = level.epigraph;
      el['hud-par'].textContent = '/ ' + level.par;

      /* 图例 */
      var legend = el['legend'];
      legend.innerHTML = '';
      var mechs = mechanicsOf(level);
      for (var i = 0; i < mechs.length; i++) {
        var k = mechs[i];
        var item = document.createElement('div');
        item.className = 'legend-item';
        var icon = document.createElement('div');
        icon.className = 'legend-icon';
        icon.appendChild(makeIcon(k, 38));
        var body = document.createElement('div');
        body.className = 'legend-body';
        var nm = document.createElement('div'); nm.className = 'legend-name'; nm.textContent = GY.MECHANICS[k].name;
        var ds = document.createElement('div'); ds.className = 'legend-desc'; ds.textContent = GY.MECHANICS[k].desc;
        body.appendChild(nm); body.appendChild(ds);
        item.appendChild(icon); item.appendChild(body);
        legend.appendChild(item);
      }

      /* 阵眼圆点 */
      var dots = el['goal-dots'];
      dots.innerHTML = '';
      var targetCount = this._targetCount(level);
      for (var t = 0; t < targetCount; t++) {
        var d = document.createElement('span');
        d.className = 'goal-dot';
        dots.appendChild(d);
      }

      /* 锦囊复位 */
      el['hint-box'].classList.remove('revealed');
      el['hint-title'].textContent = '卡住了？';
      el['hint-text'].textContent = '点上方「锦囊」按钮，可看本关提示。';
      el['hint-text'].classList.add('muted');
      el['btn-hint'].classList.remove('active');

      /* 上下关按钮 */
      el['btn-prev'].disabled = index <= 0;
      el['btn-next'].disabled = index >= total - 1;
    },

    _targetCount: function (level) {
      var n = 0;
      for (var r = 0; r < level.map.length; r++) {
        var row = level.map[r];
        for (var c = 0; c < row.length; c++) {
          var ch = row.charAt(c);
          if (ch === '.' || ch === '*' || ch === '+' || ch === 'R' || ch === 'B' || ch === 'x' || ch === 'y') n++;
        }
      }
      return n;
    },

    setSteps: function (steps, pushes, canUndo) {
      var el = this.el;
      var prev = el['hud-steps'].textContent;
      el['hud-steps'].textContent = steps;
      if (String(steps) !== prev) {
        var chip = el['chip-steps'];
        chip.classList.remove('bump');
        void chip.offsetWidth;
        chip.classList.add('bump');
      }
      el['btn-undo'].disabled = !canUndo;
      this._refreshTrialDanger(steps);
    },

    _refreshTrialDanger: function (steps) {
      var chip = this.el['chip-steps'];
      if (steps == null) steps = parseInt(this.el['hud-steps'].textContent, 10) || 0;
      chip.classList.toggle('danger', !!this._trial && steps >= this._par);
    },

    /* 天工试炼开关的界面同步 */
    setTrial: function (on) {
      this._trial = !!on;
      var el = this.el;
      el['btn-trial'].classList.toggle('on', this._trial);
      el['btn-trial'].setAttribute('aria-pressed', this._trial ? 'true' : 'false');
      el['btn-trial'].textContent = this._trial ? '试炼中' : '天工试炼';
      el['chip-steps'].classList.toggle('trial', this._trial);
      el['set-trial'].checked = this._trial;
      this._refreshTrialDanger();
    },

    setGoal: function (covered, total) {
      var el = this.el;
      el['hud-goal'].textContent = covered + '/' + total;
      el['goal-text'].textContent = covered + ' / ' + total;
      var dots = el['goal-dots'].children;
      for (var i = 0; i < dots.length; i++) {
        if (i < covered) dots[i].classList.add('on'); else dots[i].classList.remove('on');
      }
    },

    setTime: function (sec) {
      this.el['hud-time'].textContent = fmtTime(sec);
    },

    setHint: function (text) {
      var el = this.el;
      el['hint-box'].classList.add('revealed');
      el['hint-title'].textContent = '锦囊妙计';
      el['hint-text'].textContent = text;
      el['hint-text'].classList.remove('muted');
      el['btn-hint'].classList.add('active');
    },

    /* ---------- 进度 ---------- */
    renderProgress: function (levels, save) {
      var el = this.el;
      var cleared = 0, stars = 0;
      for (var i = 0; i < levels.length; i++) {
        var rec = save.cleared[levels[i].id];
        if (rec) { cleared++; stars += rec.bestRating || rec.rating || 1; }
      }
      el['progress-text'].textContent = cleared + ' / ' + levels.length;
      el['progress-bar'].style.width = (levels.length ? (cleared / levels.length * 100) : 0) + '%';
      var sub = el['progress-sub'];
      if (cleared === 0) sub.textContent = '从「卷一 · 启封」开始你的归元之旅。';
      else if (cleared >= levels.length) sub.textContent = '九卷三十六阵尽数归元，共获 ' + stars + ' 枚星印。';
      else {
        var next = levels[cleared];
        var ch = GY.CHAPTERS[next.chapter - 1];
        sub.textContent = '已归位 ' + cleared + ' 阵，共获 ' + stars + ' 枚星印。下一阵：' + ch.name + ' · ' + next.title + '。';
      }
    },

    /* ---------- 关卡一览 ---------- */
    renderLevels: function (levels, save, currentIndex) {
      var body = this.el['levels-body'];
      body.innerHTML = '';
      for (var c = 0; c < GY.CHAPTERS.length; c++) {
        var ch = GY.CHAPTERS[c];
        var list = [];
        for (var i = 0; i < levels.length; i++) if (levels[i].chapter === ch.id) list.push({ lv: levels[i], idx: i });
        if (!list.length) continue;

        var block = document.createElement('div');
        block.className = 'chapter-block';
        var head = document.createElement('div');
        head.className = 'chapter-head';
        var clearedInCh = 0;
        for (var k = 0; k < list.length; k++) if (save.cleared[list[k].lv.id]) clearedInCh++;
        head.innerHTML = '<span class="chapter-name">' + ch.name + ' · ' + ch.title + '</span>' +
          '<span class="chapter-tagline">' + ch.tag + '</span>' +
          '<span class="chapter-count">' + clearedInCh + ' / ' + list.length + '</span>';
        block.appendChild(head);

        var grid = document.createElement('div');
        grid.className = 'level-grid';
        for (var j = 0; j < list.length; j++) {
          var lv = list[j].lv, idx = list[j].idx;
          var rec = save.cleared[lv.id];
          var unlocked = GY.Storage.isUnlocked(idx);
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'level-btn' + (rec ? ' cleared' : '') + (unlocked ? '' : ' locked') + (idx === currentIndex ? ' current' : '');
          btn.setAttribute('data-index', String(idx));
          if (!unlocked) btn.setAttribute('aria-disabled', 'true');

          var no = document.createElement('span'); no.className = 'no'; no.textContent = lv.id;
          var name = document.createElement('span'); name.className = 'name'; name.textContent = lv.title;
          var meta = document.createElement('span'); meta.className = 'meta';
          if (!unlocked) {
            meta.textContent = '未解锁';
          } else if (rec) {
            var r = rec.bestRating || rec.rating || 1;
            var stars = document.createElement('span'); stars.className = 'stars';
            stars.innerHTML = '★★★'.slice(0, r) + '<span class="off">' + '★★★'.slice(0, 3 - r) + '</span>';
            meta.appendChild(stars);
            var txt = document.createElement('span'); txt.textContent = '最少 ' + rec.bestSteps + ' 步';
            meta.appendChild(txt);
          } else {
            meta.textContent = '最少 ' + lv.par + ' 步得三星';
          }
          btn.appendChild(no); btn.appendChild(name); btn.appendChild(meta);
          grid.appendChild(btn);
        }
        block.appendChild(grid);
        body.appendChild(block);
      }
    },

    /* ---------- 成就 ---------- */
    renderAchievements: function (save) {
      var list = this.el['ach-list'];
      list.innerHTML = '';
      var got = 0;
      for (var i = 0; i < GY.ACHIEVEMENTS.length; i++) {
        var a = GY.ACHIEVEMENTS[i];
        var has = !!(save.achievements && save.achievements[a.id]);
        if (has) got++;
        var row = document.createElement('div');
        row.className = 'ach-item' + (has ? '' : ' locked');
        var medal = document.createElement('div');
        medal.className = 'ach-medal';
        medal.textContent = a.name.charAt(0);
        var body = document.createElement('div');
        body.className = 'ach-body';
        var nm = document.createElement('div'); nm.className = 'ach-name'; nm.textContent = a.name;
        var ds = document.createElement('div'); ds.className = 'ach-desc'; ds.textContent = a.desc;
        body.appendChild(nm); body.appendChild(ds);
        var st = document.createElement('div');
        st.className = 'ach-state';
        st.textContent = has ? '已达成' : '未达成';
        row.appendChild(medal); row.appendChild(body); row.appendChild(st);
        list.appendChild(row);
      }
      this.el['ach-sub'].textContent = '已达成 ' + got + ' / ' + GY.ACHIEVEMENTS.length + ' 项。';
    },

    /* ---------- 设置 ---------- */
    syncSettings: function (settings, unlockAll) {
      var el = this.el;
      el['set-sfx'].checked = !!settings.sfx;
      el['set-music'].checked = !!settings.music;
      el['set-trial'].checked = !!settings.trial;
      var ub = el['btn-unlock-all'];
      if (unlockAll) { ub.textContent = '已解锁'; ub.disabled = true; }
      else { ub.textContent = '解锁'; ub.disabled = false; }
    },

    /* ---------- 过关 ---------- */
    showWin: function (d) {
      var el = this.el;
      el['win-kicker'].textContent = d.allDone ? '全 阵 归 元' : (d.trial ? '试 炼 达 成' : '阵 成');
      el['win-title'].textContent = d.level.title;
      el['win-epigraph'].textContent = d.level.epigraph;
      var stars = '';
      for (var i = 0; i < 3; i++) {
        if (i < d.rating) stars += '<span class="on" style="animation-delay:' + (0.25 + i * 0.16) + 's">★</span>';
        else stars += '<span>★</span>';
      }
      el['win-stars'].innerHTML = stars;
      el['win-stars'].setAttribute('aria-label', '评价：' + d.rating + ' 星');
      var info = GY.RATINGS[d.rating];
      el['win-rating'].textContent = info.name;
      el['win-rating-desc'].textContent = info.desc;
      el['win-steps'].textContent = d.steps;
      el['win-par'].textContent = '最少 ' + d.par + ' 步';
      el['win-time'].textContent = fmtTime(d.time);
      el['win-time-note'].textContent = d.isBestTime && !d.firstClear ? '刷新最佳用时' : '本关用时';
      el['win-pushes'].textContent = d.pushes;

      var note = '';
      if (d.trial) {
        note = '天工试炼达成——限步之内，落子无悔！' + (d.allDone ? ' 九卷三十六阵，尽数归元。' : '');
      } else if (d.allDone) {
        note = '九卷三十六阵，尽数归元。';
      } else if (d.firstClear && d.rating === 3) {
        note = '首次通关即以最少步数归位，天工之巧！';
      } else if (!d.firstClear && d.isBestSteps) {
        note = '步数刷新了你的最佳纪录！';
      } else if (d.firstClear) {
        note = '首次归位。再想想，或许还能少走几步。';
      } else if (d.rating === 3) {
        note = '以最少步数归位，浑然天成。';
      } else {
        note = '已归位。最少 ' + d.par + ' 步可获「天工」评价。';
      }
      el['win-note'].textContent = note;

      var nextBtn = el['win-next'];
      if (d.hasNext) {
        nextBtn.disabled = false;
        nextBtn.textContent = '下一关 ›';
      } else {
        nextBtn.disabled = false;
        nextBtn.textContent = '回到第一关';
      }
      this.openModal('modal-win');
    },

    /* ---------- 弹窗 ---------- */
    openModal: function (id) {
      if (this.openId && this.openId !== id) this.closeModal(this.openId);
      var m = $(id);
      if (!m) return;
      this._lastFocus = document.activeElement;
      m.hidden = false;
      this.openId = id;
      document.body.classList.add('modal-open');
      var focusEl = m.querySelector('.modal-close') || m.querySelector('button');
      if (focusEl) { try { focusEl.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    },

    closeModal: function (id) {
      var m = $(id);
      if (!m) return;
      m.hidden = true;
      if (this.openId === id) this.openId = null;
      if (!this.openId) document.body.classList.remove('modal-open');
      if (this._lastFocus && this._lastFocus.focus) {
        try { this._lastFocus.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
      }
      if (this.cb && this.cb.onModalClose) this.cb.onModalClose(id);
    },

    isModalOpen: function () { return !!this.openId; },

    /* ---------- 轻提示 ---------- */
    toast: function (msg, ms) {
      var t = this.el['toast'];
      t.textContent = msg;
      t.classList.add('show');
      if (this._toastTimer) clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(function () { t.classList.remove('show'); }, ms || 2200);
    },

    fmtTime: fmtTime
  };

  GY.UI = UI;
})(window.GY);
