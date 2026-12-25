/* ============================================================
 * 归元阵 · 本地存档（localStorage）
 * ============================================================ */
window.GY = window.GY || {};
(function (GY) {
  'use strict';

  function defaults() {
    return {
      v: 2,
      cleared: {},                 // { levelId: { steps, pushes, time, rating, bestSteps, bestTime, bestRating } }
      achievements: {},            // { achievementId: timestamp }
      settings: { sfx: true, music: true, trial: false },
      lastLevel: '1-1',
      unlockAll: false
    };
  }

  var Storage = {
    data: null,

    load: function () {
      var d = null;
      try {
        var raw = window.localStorage.getItem(GY.SAVE_KEY);
        if (raw) d = JSON.parse(raw);
      } catch (e) { d = null; }
      var base = defaults();
      if (!d || typeof d !== 'object') d = base;
      d.v = 2;
      d.cleared = (d.cleared && typeof d.cleared === 'object') ? d.cleared : {};
      d.achievements = (d.achievements && typeof d.achievements === 'object') ? d.achievements : {};
      d.settings = {
        sfx: d.settings && typeof d.settings.sfx === 'boolean' ? d.settings.sfx : true,
        music: d.settings && typeof d.settings.music === 'boolean' ? d.settings.music : true,
        trial: d.settings && typeof d.settings.trial === 'boolean' ? d.settings.trial : false
      };
      d.lastLevel = typeof d.lastLevel === 'string' ? d.lastLevel : '1-1';
      d.unlockAll = !!d.unlockAll;
      this.data = d;
      return d;
    },

    save: function () {
      try { window.localStorage.setItem(GY.SAVE_KEY, JSON.stringify(this.data)); } catch (e) { /* 隐私模式等：忽略 */ }
    },

    isCleared: function (id) {
      return !!(this.data && this.data.cleared[id]);
    },

    /* 第 index 关（从 0 开始）是否已解锁 */
    isUnlocked: function (index) {
      if (index <= 0) return true;
      if (this.data.unlockAll) return true;
      var prev = GY_LEVELS[index - 1];
      return !!(prev && this.isCleared(prev.id));
    },

    clearedCount: function () {
      var n = 0;
      for (var i = 0; i < GY_LEVELS.length; i++) if (this.isCleared(GY_LEVELS[i].id)) n++;
      return n;
    },

    /* 已获得的星印总数（按每关最佳评价） */
    totalStars: function () {
      var n = 0;
      for (var i = 0; i < GY_LEVELS.length; i++) {
        var rec = this.data.cleared[GY_LEVELS[i].id];
        if (rec) n += rec.bestRating || rec.rating || 1;
      }
      return n;
    },

    /* 记录一次通关，返回成绩详情 */
    recordWin: function (id, steps, pushes, time, par) {
      var rating = GY.ratingFor(steps, par);
      var prev = this.data.cleared[id] || null;
      var firstClear = !prev;
      var bestSteps = prev ? Math.min(prev.bestSteps, steps) : steps;
      var bestTime = prev && prev.bestTime ? Math.min(prev.bestTime, time) : time;
      var bestRating = prev ? Math.max(prev.bestRating || prev.rating || 1, rating) : rating;
      var isBestSteps = !prev || steps < prev.bestSteps;
      var isBestTime = !prev || time < prev.bestTime;
      this.data.cleared[id] = {
        steps: steps, pushes: pushes, time: time, rating: rating,
        bestSteps: bestSteps, bestTime: bestTime, bestRating: bestRating
      };
      this.save();
      return {
        rating: rating, firstClear: firstClear, isBestSteps: isBestSteps, isBestTime: isBestTime,
        prevBestSteps: prev ? prev.bestSteps : null, bestSteps: bestSteps, bestTime: bestTime, bestRating: bestRating
      };
    },

    /* ---------- 成就 ---------- */
    hasAchievement: function (id) {
      return !!(this.data.achievements && this.data.achievements[id]);
    },

    unlockAchievement: function (id) {
      if (this.hasAchievement(id)) return false;
      this.data.achievements[id] = Date.now();
      this.save();
      return true;
    },

    achievementCount: function () {
      var n = 0;
      for (var i = 0; i < GY.ACHIEVEMENTS.length; i++) if (this.hasAchievement(GY.ACHIEVEMENTS[i].id)) n++;
      return n;
    },

    /* ---------- 设置 ---------- */
    setSetting: function (key, value) {
      this.data.settings[key] = !!value;
      this.save();
    },

    setLastLevel: function (id) {
      this.data.lastLevel = id;
      this.save();
    },

    unlockAll: function () {
      this.data.unlockAll = true;
      this.save();
    },

    resetProgress: function () {
      var settings = this.data.settings;
      this.data = defaults();
      this.data.settings = settings;
      this.save();
    }
  };

  GY.Storage = Storage;
})(window.GY);
