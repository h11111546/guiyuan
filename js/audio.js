/* ============================================================
 * 归元阵 · 声音（全部由 WebAudio 实时合成，无外部音频文件）
 *   - 音效：木鱼、推石、落位清音、启闸、遁阵、过关琶音……
 *   - 雅乐：五声音阶（宫商角徵羽）随机生成的古筝式环境乐
 * ============================================================ */
window.GY = window.GY || {};
(function (GY) {
  'use strict';

  var ctx = null, master = null, sfxBus = null;
  var musicIn = null, musicDry = null, musicWet = null, delayNode = null;
  var noiseBuf = null;
  var enabled = { sfx: true, music: true };
  var musicTimer = null, musicOn = false, musicBeat = 0;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) { /* ignore */ } }
      return ctx;
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { ctx = new AC(); } catch (e) { ctx = null; return null; }

    master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.85; sfxBus.connect(master);

    musicIn = ctx.createGain(); musicIn.gain.value = 1;
    musicDry = ctx.createGain(); musicDry.gain.value = 0; musicDry.connect(master);
    musicWet = ctx.createGain(); musicWet.gain.value = 0; musicWet.connect(master);
    delayNode = ctx.createDelay(1.0); delayNode.delayTime.value = 0.42;
    var fb = ctx.createGain(); fb.gain.value = 0.34;
    delayNode.connect(fb); fb.connect(delayNode); delayNode.connect(musicWet);
    musicIn.connect(musicDry); musicIn.connect(delayNode);
    return ctx;
  }

  /* ---------- 基础发声 ---------- */
  function tone(o) {
    if (!ctx || !isFinite(o.freq) || !isFinite(o.t) || !isFinite(o.dur)) return;
    var t = o.t, dur = o.dur;
    var osc = ctx.createOscillator();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.freq, t);
    if (o.glideTo) osc.frequency.exponentialRampToValueAtTime(o.glideTo, t + (o.glideDur || dur));
    var g = ctx.createGain();
    var peak = Math.max(0.0003, o.gain || 0.15);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + (o.attack || 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    var node = osc;
    if (o.lowpass) {
      var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lowpass;
      node.connect(f); node = f;
    }
    node.connect(g); g.connect(o.bus || sfxBus);
    osc.start(t); osc.stop(t + dur + 0.06);
  }

  function noise(o) {
    if (!ctx || !isFinite(o.t) || !isFinite(o.dur)) return;
    var t = o.t, dur = o.dur;
    if (!noiseBuf) {
      noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 1.0), ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    var src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    var f = ctx.createBiquadFilter();
    f.type = o.type || 'bandpass';
    f.frequency.setValueAtTime(o.freq || 1000, t);
    f.Q.value = o.q || 0.8;
    if (o.sweepTo) f.frequency.exponentialRampToValueAtTime(o.sweepTo, t + dur);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0003, o.gain || 0.08), t + (o.attack || 0.006));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(o.bus || sfxBus);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.06);
  }

  /* 古筝式拨弦 */
  function pluck(freq, t, dur, gain, bus) {
    tone({ freq: freq, t: t, dur: dur, gain: gain, type: 'triangle', lowpass: Math.min(6500, freq * 5.5), attack: 0.004, bus: bus });
    tone({ freq: freq * 2, t: t, dur: dur * 0.55, gain: gain * 0.26, type: 'sine', attack: 0.003, bus: bus });
    noise({ t: t, dur: 0.028, gain: gain * 0.22, freq: Math.min(7000, freq * 3.2), q: 1.4, bus: bus });
  }

  /* ---------- 音效表 ---------- */
  var SFX = {
    step: function (t) {
      noise({ t: t, dur: 0.045, gain: 0.045, freq: 520, q: 1.6, type: 'bandpass' });
      tone({ t: t, freq: 170, glideTo: 95, dur: 0.06, gain: 0.045, type: 'sine' });
    },
    push: function (t) {
      noise({ t: t, dur: 0.17, gain: 0.085, freq: 320, sweepTo: 110, q: 0.7, type: 'lowpass' });
      tone({ t: t, freq: 120, glideTo: 68, dur: 0.15, gain: 0.12, type: 'sine' });
    },
    bump: function (t) {
      tone({ t: t, freq: 130, glideTo: 62, dur: 0.1, gain: 0.15, type: 'sine' });
      noise({ t: t, dur: 0.05, gain: 0.05, freq: 280, type: 'lowpass' });
    },
    target: function (t) {
      pluck(587.33, t, 0.55, 0.15);
      pluck(880.0, t + 0.075, 0.65, 0.12);
      pluck(1174.66, t + 0.15, 0.75, 0.075);
    },
    gateOpen: function (t) {
      tone({ t: t, freq: 72, glideTo: 44, dur: 0.36, gain: 0.26, type: 'sine' });
      noise({ t: t, dur: 0.42, gain: 0.11, freq: 170, sweepTo: 560, q: 0.8, type: 'bandpass' });
      pluck(293.66, t + 0.12, 0.55, 0.075);
    },
    gateClose: function (t) {
      tone({ t: t, freq: 95, glideTo: 48, dur: 0.26, gain: 0.2, type: 'sine' });
      noise({ t: t, dur: 0.2, gain: 0.09, freq: 520, sweepTo: 140, type: 'lowpass' });
    },
    portal: function (t) {
      tone({ t: t, freq: 520, glideTo: 1040, dur: 0.22, gain: 0.09, type: 'sine' });
      noise({ t: t, dur: 0.26, gain: 0.045, freq: 1100, sweepTo: 3200, q: 2.2, type: 'bandpass' });
      pluck(783.99, t + 0.13, 0.5, 0.09);
    },
    fall: function (t) {
      tone({ t: t, freq: 420, glideTo: 70, dur: 0.34, gain: 0.16, type: 'sine' });
      noise({ t: t, dur: 0.32, gain: 0.08, freq: 700, sweepTo: 120, q: 0.8, type: 'lowpass' });
      tone({ t: t + 0.22, freq: 82, glideTo: 44, dur: 0.24, gain: 0.22, type: 'sine' });
    },
    undo: function (t) {
      pluck(440.0, t, 0.2, 0.075);
      pluck(329.63, t + 0.065, 0.24, 0.065);
    },
    reset: function (t) {
      noise({ t: t, dur: 0.26, gain: 0.055, freq: 640, sweepTo: 190, q: 0.9, type: 'bandpass' });
      pluck(293.66, t + 0.05, 0.32, 0.07);
    },
    click: function (t) {
      pluck(659.25, t, 0.13, 0.05);
    },
    locked: function (t) {
      tone({ t: t, freq: 165, dur: 0.13, gain: 0.09, type: 'square', lowpass: 520 });
    },
    win: function (t) {
      var notes = [293.66, 369.99, 440.0, 587.33, 739.99, 880.0, 1174.66];
      for (var i = 0; i < notes.length; i++) pluck(notes[i], t + i * 0.105, 1.0, 0.13);
      tone({ t: t, freq: 146.83, dur: 1.9, gain: 0.14, type: 'sine', attack: 0.02 });
      tone({ t: t + 0.02, freq: 220.0, dur: 1.6, gain: 0.06, type: 'sine', attack: 0.02 });
      noise({ t: t, dur: 1.2, gain: 0.03, freq: 5200, q: 0.7, type: 'highpass' });
      var second = [587.33, 739.99, 880.0, 1174.66];
      for (var j = 0; j < second.length; j++) pluck(second[j], t + 0.95 + j * 0.12, 1.1, 0.09);
    }
  };

  /* ---------- 雅乐：五声音阶环境乐 ---------- */
  var BEAT = 0.62;
  var SCALE = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0, 987.77, 1174.66];
  var WEIGHTS = [3, 2, 2, 3, 2, 3, 2, 2, 1.5, 1, 1];

  function pickNote() {
    var total = 0, i;
    for (i = 0; i < WEIGHTS.length; i++) total += WEIGHTS[i];
    var r = Math.random() * total;
    for (i = 0; i < WEIGHTS.length; i++) { r -= WEIGHTS[i]; if (r <= 0) return SCALE[i]; }
    return SCALE[0];
  }

  function musicTick() {
    if (!ctx || !musicOn) return;
    try {
      var t = ctx.currentTime + 0.06;
      var b = musicBeat++;
      var bus = musicIn;

      /* 低音长音，每四拍一次 */
      if (b % 4 === 0) {
        var bass = (b % 16 === 0) ? 146.83 : ((b % 8 === 0) ? 110.0 : 146.83);
        tone({ freq: bass, t: t, dur: 2.6, gain: 0.055, type: 'sine', attack: 0.06, bus: bus });
      }
      /* 主旋律音 */
      if (Math.random() < 0.66) {
        var f = pickNote();
        var g = 0.085 + Math.random() * 0.05;
        pluck(f, t, 1.1 + Math.random() * 0.5, g, bus);
        /* 偶尔加一个倚音 */
        if (Math.random() < 0.22) {
          var idx = SCALE.indexOf(f);
          var f2 = SCALE[Math.min(SCALE.length - 1, idx + (Math.random() < 0.5 ? 1 : 2))];
          pluck(f2, t + 0.085, 0.8, g * 0.6, bus);
        }
      }
      /* 每十六拍来一句小琶音 */
      if (b % 16 === 12) {
        var start = Math.floor(Math.random() * 4);
        for (var k = 0; k < 4; k++) pluck(SCALE[start + k], t + k * 0.1, 0.9, 0.07, bus);
      }
    } catch (e) {
      /* 忽略单次调度失败 */
    }
  }

  function rampMusic(on) {
    if (!ctx) return;
    var t = ctx.currentTime;
    musicDry.gain.cancelScheduledValues(t);
    musicWet.gain.cancelScheduledValues(t);
    musicDry.gain.setTargetAtTime(on ? 0.5 : 0, t, 0.3);
    musicWet.gain.setTargetAtTime(on ? 0.3 : 0, t, 0.3);
  }

  function startMusic() {
    try {
      if (!ensure() || musicOn) return;
      musicOn = true;
      rampMusic(true);
      musicBeat = 0;
      if (musicTimer) clearInterval(musicTimer);
      musicTimer = setInterval(musicTick, BEAT * 1000);
      musicTick();
    } catch (e) {
      musicOn = false;
    }
  }

  function stopMusic() {
    musicOn = false;
    rampMusic(false);
    if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
  }

  /* ---------- 对外接口 ---------- */
  GY.Audio = {
    init: function (settings) {
      enabled.sfx = !settings || settings.sfx !== false;
      enabled.music = !settings || settings.music !== false;
    },
    /* 首次用户手势时调用（浏览器自动播放策略） */
    unlock: function () {
      try {
        if (!ensure()) return;
        if (enabled.music && !musicOn) startMusic();
      } catch (e) { /* 忽略音频初始化失败 */ }
    },
    setSfx: function (on) { enabled.sfx = !!on; },
    setMusic: function (on) {
      enabled.music = !!on;
      if (enabled.music) startMusic(); else stopMusic();
    },
    pause: function () {
      if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
      if (ctx && ctx.state === 'running') { try { ctx.suspend(); } catch (e) { /* ignore */ } }
    },
    resume: function () {
      if (!ctx) return;
      if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) { /* ignore */ } }
      if (enabled.music && musicOn && !musicTimer) {
        musicTimer = setInterval(musicTick, BEAT * 1000);
      }
    },
    play: function (name) {
      if (!enabled.sfx) return;
      try {
        if (!ensure()) return;
        var fn = SFX[name];
        if (fn) fn(ctx.currentTime + 0.005);
      } catch (e) {
        /* 声音失败绝不能影响游戏进行 */
      }
    }
  };
})(window.GY);
