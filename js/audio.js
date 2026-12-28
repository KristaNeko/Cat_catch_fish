/* 猫猫吃鱼 · WebAudio 合成音效（audio.js） */
(function () {
  'use strict';

  const App = (window.CatFishApp = window.CatFishApp || {});
  const settings = App.settings;
  const clamp = App.util.clamp;

  const AudioFX = (() => {
    let ctx = null;
    let master = null;
    let usable = true;

    function getCtx() {
      if (!settings.sound || !usable) return null;
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) { usable = false; return null; }
        try {
          ctx = new AC();
          master = ctx.createGain();
          master.gain.value = clamp(settings.volume, 0, 1);
          master.connect(ctx.destination);
        } catch (err) {
          usable = false;
          return null;
        }
      }
      if (ctx.state === 'suspended') { ctx.resume().catch(() => {}); }
      return ctx;
    }

    function unlock() {
      getCtx();
      if (App.bgm && App.bgm.syncVolume) App.bgm.syncVolume();
    }

    function getContext() { return getCtx(); }
    function getMaster() { return master; }

    function applyVolume() {
      if (ctx && master) {
        const v = settings.sound ? clamp(settings.volume, 0, 1) : 0;
        try { master.gain.setTargetAtTime(v, ctx.currentTime, 0.015); } catch (err) { master.gain.value = v; }
      }
      if (App.bgm && App.bgm.syncVolume) App.bgm.syncVolume();
    }

    function tone(freq, offset, dur, o) {
      const c = getCtx();
      if (!c || !master) return;
      o = o || {};
      const t0 = c.currentTime + offset;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + dur);
      const peak = Math.max(0.0002, o.gain === undefined ? 0.06 : o.gain);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + (o.attack || 0.008));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.04);
    }

    function ui() { tone(640, 0, 0.055, { type: 'triangle', gain: 0.032, to: 780 }); }

    function start() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.075, 0.15, { type: 'triangle', gain: 0.055 }));
      tone(1318.5, 0.3, 0.22, { type: 'sine', gain: 0.028 });
    }

    function eat(id) {
      if (id === 'gold') {
        [784, 988, 1175, 1568].forEach((f, i) => tone(f, i * 0.055, 0.13, { type: 'triangle', gain: 0.055 }));
        tone(2349, 0.22, 0.12, { type: 'sine', gain: 0.018 });
      } else if (id === 'rainbow') {
        [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568, 2093].forEach((f, i) => tone(f, i * 0.043, 0.16, { type: i % 2 ? 'sine' : 'triangle', gain: 0.048 }));
        [2637, 3136, 4186].forEach((f, i) => tone(f, 0.3 + i * 0.045, 0.2, { type: 'sine', gain: 0.015 }));
      } else if (id === 'puffer') {
        tone(330, 0, 0.18, { type: 'triangle', gain: 0.085, to: 135 });
        tone(170, 0.08, 0.18, { type: 'sine', gain: 0.06, to: 82 });
      } else {
        tone(740, 0, 0.075, { type: 'sine', gain: 0.07, to: 1000 });
        tone(1480, 0.02, 0.05, { type: 'sine', gain: 0.022 });
      }
    }

    function power(id) {
      if (id === 'bomb') {
        tone(190, 0, 0.24, { type: 'sawtooth', gain: 0.08, to: 52 });
        tone(120, 0.02, 0.28, { type: 'sine', gain: 0.11, to: 42 });
        tone(520, 0.06, 0.14, { type: 'triangle', gain: 0.045, to: 220 });
      } else if (id === 'magnet') {
        [520, 680, 920].forEach((f, i) => tone(f, i * 0.045, 0.14, { type: 'sine', gain: 0.055, to: f * 1.15 }));
      } else if (id === 'hammer') {
        tone(280, 0, 0.12, { type: 'triangle', gain: 0.08, to: 110 });
        tone(640, 0.05, 0.12, { type: 'triangle', gain: 0.045, to: 880 });
      } else if (id === 'starbell') {
        [1046.5, 1318.5, 1568, 2093].forEach((f, i) => tone(f, i * 0.05, 0.18, { type: 'sine', gain: 0.042 }));
      } else if (id === 'flute') {
        [659.25, 783.99, 987.77, 1174.66, 1568].forEach((f, i) => tone(f, i * 0.055, 0.17, { type: 'triangle', gain: 0.045 }));
      } else if (id === 'ice') {
        [1480, 1760, 2217.5].forEach((f, i) => tone(f, i * 0.055, 0.22, { type: 'sine', gain: 0.036 }));
      } else if (id === 'mystery') {
        [440, 554.37, 659.25, 880, 1108.73].forEach((f, i) => tone(f, i * 0.045, 0.14, { type: 'triangle', gain: 0.05 }));
      } else if (id === 'can') {
        [392, 523.25, 659.25, 880].forEach((f, i) => tone(f, i * 0.055, 0.15, { type: 'triangle', gain: 0.055 }));
        tone(1760, 0.24, 0.22, { type: 'sine', gain: 0.02 });
      } else if (id === 'yarn') {
        [988, 740, 880, 1175].forEach((f, i) => tone(f, i * 0.06, 0.12, { type: 'triangle', gain: 0.052 }));
      } else {
        [660, 880, 1320].forEach((f, i) => tone(f, i * 0.05, 0.12, { type: 'triangle', gain: 0.055 }));
        tone(1760, 0.15, 0.16, { type: 'sine', gain: 0.025 });
      }
    }

    function smash() {
      tone(160, 0, 0.18, { type: 'sawtooth', gain: 0.07, to: 58 });
      tone(240, 0.01, 0.16, { type: 'square', gain: 0.04, to: 90 });
      tone(780, 0.05, 0.1, { type: 'triangle', gain: 0.04, to: 1040 });
    }

    function die() {
      [392, 329.63, 261.63, 196].forEach((f, i) => tone(f, i * 0.11, 0.16, { type: 'triangle', gain: 0.07 }));
      tone(110, 0, 0.3, { type: 'sine', gain: 0.09, to: 55 });
    }

    function record() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.085, 0.17, { type: 'triangle', gain: 0.06 }));
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f) => tone(f, 0.37, 0.55, { type: 'sine', gain: 0.03 }));
      tone(1568, 0.52, 0.4, { type: 'triangle', gain: 0.03 });
    }

    // 休闲模式自撞：轻轻「噗」一声，不播放死亡的下降音，提示这是保护而非结束。
    function casual() {
      tone(620, 0, 0.12, { type: 'sine', gain: 0.065, to: 880 });
      tone(880, 0.1, 0.16, { type: 'triangle', gain: 0.055, to: 1046.5 });
      tone(1046.5, 0.2, 0.22, { type: 'sine', gain: 0.04 });
    }

    // 阶段提升：轻快上升的三音风铃。
    function stageUp() {
      [587.33, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, i * 0.07, 0.2, { type: 'triangle', gain: 0.048 }));
      tone(1568, 0.28, 0.34, { type: 'sine', gain: 0.025 });
    }

    return { unlock, applyVolume, getContext, getMaster, ui, start, eat, power, smash, die, record, casual, stageUp };
  })();

  App.audio = AudioFX;
})();
