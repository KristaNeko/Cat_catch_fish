/* 猫猫吃鱼 · 场景自适应 8-bit 芯片背景音乐引擎（bgm.js）
 * 纯 Web Audio API 实时合成：零音频文件依赖、file:// 与离线 PWA 均可流畅播放。
 * 使用定制 25% / 12.5% 占空比方波（PeriodicWave）+ 三角波贝斯 + 柔和白噪鼓点 + 低通滤波，
 * 避免生硬刺耳的原生 square 蜂鸣，还原温暖耐听的掌机池塘小曲。
 */
(function () {
  'use strict';

  const App = (window.CatFishApp = window.CatFishApp || {});
  const settings = App.settings;

  const NOTE_BASE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

  function noteToFreq(token) {
    if (!token || token === '-' || token === '.') return 0;
    const m = /^([A-G])(#|b)?(-?\d)$/.exec(token);
    if (!m) return 0;
    let semi = NOTE_BASE[m[1]];
    if (m[2] === '#') semi += 1;
    else if (m[2] === 'b') semi -= 1;
    const octave = parseInt(m[3], 10);
    const midi = (octave + 1) * 12 + semi;
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  // 解析简谱字符串："E5 G5 - A5 | G5 . E5 D5"
  // '_' / '.' = 休止，'-' = 延长上一拍
  function parseSeq(str) {
    const out = [];
    const tokens = str.replace(/\|/g, ' ').trim().split(/\s+/);
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if (!t) continue;
      if (t === '-') out.push({ type: 'hold', freq: 0 });
      else if (t === '.' || t === '_') out.push({ type: 'rest', freq: 0 });
      else out.push({ type: 'note', freq: noteToFreq(t) });
    }
    return out;
  }

  // 把和弦音名数组展开为柔和的八分音符分解和弦
  function parseArp(bars) {
    const out = [];
    for (let i = 0; i < bars.length; i++) {
      const chord = bars[i].split(/\s+/).filter(Boolean).map(noteToFreq);
      for (let s = 0; s < 8; s++) {
        const f = chord[s % chord.length] || 0;
        out.push({ type: f ? 'note' : 'rest', freq: f });
      }
    }
    return out;
  }

  // 五个池塘阶段专属 8-bit 原创 8 小节（64 个八分音符）循环乐曲
  const TRACKS = {
    // 1. 清晨池塘：C 大调 · 轻快柔和的薄荷微风
    morning: {
      bpm: 118,
      cutoff: 3200,
      leadWave: 'pulse25',
      leadGain: 0.14,
      arpWave: 'pulse12',
      arpGain: 0.048,
      bassGain: 0.18,
      kickGain: 0.09,
      hatGain: 0.022,
      lead: parseSeq(
        'E5 . G5 . A5 . G5 . | E5 . D5 . C5 . D5 . | ' +
        'E5 . G5 . C6 . B5 . | A5 . G5 . E5 - . . | ' +
        'F5 . A5 . G5 . E5 . | D5 . F5 . E5 . C5 . | ' +
        'D5 . E5 . F5 . A5 . | G5 - - . D5 . G5 .'
      ),
      bass: parseSeq(
        'C3 . G3 . C3 . G3 . | G2 . D3 . G2 . D3 . | ' +
        'A2 . E3 . A2 . E3 . | F2 . C3 . F2 . C3 . | ' +
        'F2 . C3 . F2 . C3 . | C3 . G3 . C3 . G3 . | ' +
        'D3 . A3 . F2 . C3 . | G2 . D3 . G2 . B2 .'
      ),
      arp: parseArp([
        'C4 E4 G4 E4', 'G3 B3 D4 G4',
        'A3 C4 E4 C4', 'F3 A3 C4 E4',
        'F3 A3 C4 F4', 'C4 E4 G4 C5',
        'D4 F4 A4 F4', 'G3 B3 D4 F4',
      ]),
      kick: '1000100010001000100010001000100010001000100010001000100010001010',
      hat:  '0010001000100010001000100010001000100010001000100010001000100101',
    },

    // 2. 午后晴空：F 大调 · 蹦蹦跳跳的阳光泳池冒险
    sunny: {
      bpm: 132,
      cutoff: 3800,
      leadWave: 'pulse25',
      leadGain: 0.14,
      arpWave: 'pulse12',
      arpGain: 0.055,
      bassGain: 0.19,
      kickGain: 0.11,
      hatGain: 0.03,
      lead: parseSeq(
        'F5 . A5 . C6 . A5 . | G5 . F5 . D5 . C5 . | ' +
        'Bb4 . D5 . F5 . A5 . | G5 - . . C5 . E5 . | ' +
        'F5 . A5 . C6 . D6 . | C6 . A5 . F5 - . . | ' +
        'D5 . G5 . Bb5 . A5 . | G5 . E5 . F5 - . .'
      ),
      bass: parseSeq(
        'F2 . C3 . F3 . C3 . | C3 . G3 . C3 . G2 . | ' +
        'Bb2 . F3 . Bb2 . F3 . | C3 . G3 . C3 . E3 . | ' +
        'F2 . C3 . F3 . C3 . | D3 . A3 . D3 . C3 . | ' +
        'G2 . D3 . Bb2 . F3 . | C3 . G3 . F2 . C3 .'
      ),
      arp: parseArp([
        'F4 A4 C5 A4', 'C4 E4 G4 E4',
        'Bb3 D4 F4 D4', 'C4 E4 G4 Bb4',
        'F4 A4 C5 F5', 'D4 F4 A4 C5',
        'G3 Bb3 D4 G4', 'C4 E4 F4 A4',
      ]),
      kick: '1000101010001000100010101000100010001010100010001000100010101000',
      hat:  '0010001100100010001000110010001000100011001000100010001000100110',
    },

    // 3. 晚霞鲤池：G 大调/五声 · 暖融融的池畔夕阳
    sunset: {
      bpm: 104,
      cutoff: 2600,
      leadWave: 'pulse25',
      leadGain: 0.13,
      arpWave: 'triangle',
      arpGain: 0.085,
      bassGain: 0.17,
      kickGain: 0.075,
      hatGain: 0.016,
      lead: parseSeq(
        'B4 . D5 . E5 - G5 . | A5 . G5 . E5 . D5 . | ' +
        'E5 . G5 . B5 - A5 . | G5 - - . . . D5 . | ' +
        'C5 . E5 . G5 . A5 . | B5 . A5 . G5 . E5 . | ' +
        'D5 . E5 . G5 . E5 . | D5 - - . G4 . B4 .'
      ),
      bass: parseSeq(
        'G2 . . . D3 . . . | E2 . . . B2 . . . | ' +
        'C3 . . . G2 . . . | D3 . . . A2 . D3 . | ' +
        'C3 . . . G3 . . . | E2 . . . B2 . . . | ' +
        'A2 . . . E3 . . . | D3 . . . G2 . D3 .'
      ),
      arp: parseArp([
        'G3 B3 D4 G4', 'E3 G3 B3 D4',
        'C4 E4 G4 B4', 'D4 F#4 A4 D5',
        'C4 E4 G4 E4', 'E3 G3 B3 G4',
        'A3 C4 E4 G4', 'D3 F#3 A3 C4',
      ]),
      kick: '1000000010000000100000001000001010000000100000001000000010001000',
      hat:  '0000100000001000000010000000100000001000000010000000100000100010',
    },

    // 4. 萤火夜塘：A 小调 · 轻柔摇篮曲与萤火叮咚
    night: {
      bpm: 94,
      cutoff: 2200,
      leadWave: 'pulse12',
      leadGain: 0.125,
      arpWave: 'sine',
      arpGain: 0.068,
      bassGain: 0.16,
      kickGain: 0.055,
      hatGain: 0.012,
      lead: parseSeq(
        'E5 . . . C5 . D5 . | E5 . A5 . G5 - . . | ' +
        'F5 . . . E5 . D5 . | C5 . . . B4 - . . | ' +
        'C5 . D5 . E5 . A5 . | G5 . F5 . E5 - . . | ' +
        'D5 . F5 . E5 . C5 . | B4 . D5 . A4 - . .'
      ),
      bass: parseSeq(
        'A2 . . . E3 . . . | F2 . . . C3 . . . | ' +
        'D2 . . . A2 . . . | G2 . . . E2 . . . | ' +
        'A2 . . . E3 . . . | C3 . . . G2 . . . | ' +
        'D3 . . . F2 . . . | E2 . . . A2 . . .'
      ),
      arp: parseArp([
        'A3 C4 E4 A4', 'F3 A3 C4 F4',
        'D3 F3 A3 D4', 'G3 B3 D4 E4',
        'A3 C4 E4 G4', 'C4 E4 G4 C5',
        'D4 F4 A4 F4', 'E3 G#3 B3 E4',
      ]),
      kick: '1000000000000000100000000000000010000000000000001000000000000000',
      hat:  '0000001000000010000000100000001000000010000000100000001000100000',
    },

    // 5. 星空梦境：D 大调 · 闪闪发光的星光 8-bit 幻想曲
    starlight: {
      bpm: 112,
      cutoff: 3600,
      leadWave: 'pulse12',
      leadGain: 0.135,
      arpWave: 'pulse25',
      arpGain: 0.045,
      bassGain: 0.17,
      kickGain: 0.07,
      hatGain: 0.02,
      lead: parseSeq(
        'F#5 . A5 . D6 - C#6 . | B5 . A5 . F#5 - . . | ' +
        'G5 . B5 . A5 . G5 . | F#5 . E5 . A5 - . . | ' +
        'B5 . D6 . C#6 . A5 . | G5 . B5 . A5 - F#5 . | ' +
        'E5 . G5 . F#5 . D5 . | E5 . C#5 . D5 - . .'
      ),
      bass: parseSeq(
        'D3 . A3 . D3 . A3 . | F#2 . C#3 . F#2 . C#3 . | ' +
        'G2 . D3 . G2 . D3 . | A2 . E3 . A2 . E3 . | ' +
        'B2 . F#3 . B2 . F#3 . | G2 . D3 . D3 . A3 . | ' +
        'E2 . B2 . G2 . D3 . | A2 . E3 . D3 . A2 .'
      ),
      arp: parseArp([
        'D4 F#4 A4 D5', 'F#4 A4 C#5 F#5',
        'G4 B4 D5 G5', 'A4 C#5 E5 A5',
        'B4 D5 F#5 D5', 'G4 B4 D5 F#5',
        'E4 G4 B4 G4', 'A4 C#5 E5 G5',
      ]),
      kick: '1000001010000000100000101000000010000010100000001000001010000010',
      hat:  '0010001000100110001000100010011000100010001001100010001000100101',
    },
  };

  // 生成指定占空比（duty=0.25 或 0.125）的定制 PeriodicWave，比原生 square 柔和很多
  function createPulseWave(ctx, duty) {
    const harmonics = 24;
    const real = new Float32Array(harmonics + 1);
    const imag = new Float32Array(harmonics + 1);
    for (let n = 1; n <= harmonics; n++) {
      // 傅里叶系数衰减，自带微微柔化感
      imag[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * duty);
    }
    return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
  }

  function createNoiseBuffer(ctx) {
    const len = Math.floor(ctx.sampleRate * 0.12);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  const BGM = (() => {
    let nodes = null; // { ctx, master, bus, filter, pulse25, pulse12, noiseBuf }
    let timer = 0;
    let currentTrackId = 'morning';
    let currentMode = 'menu';
    let playing = false;
    let step = 0;
    let nextNoteTime = 0;
    let lastLeadFreq = 0;
    let crossfadeTimer = 0;

    function targetGainValue() {
      if (!settings.sound || !settings.music) return 0;
      if (document.hidden) return 0;
      if (currentMode === 'playing') return 0.36;
      if (currentMode === 'menu') return 0.24;
      if (currentMode === 'paused') return 0.12;
      if (currentMode === 'over') return 0.08;
      return 0;
    }

    function ensureNodes() {
      if (nodes) return nodes;
      const audio = App.audio;
      if (!audio || !audio.getContext || !audio.getMaster) return null;
      const ctx = audio.getContext();
      const master = audio.getMaster();
      if (!ctx || !master) return null;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 3200;
      filter.Q.value = 0.6;

      const bus = ctx.createGain();
      bus.gain.value = 0.0001;

      filter.connect(bus);
      bus.connect(master);

      nodes = {
        ctx,
        master,
        bus,
        filter,
        pulse25: createPulseWave(ctx, 0.25),
        pulse12: createPulseWave(ctx, 0.125),
        noiseBuf: createNoiseBuffer(ctx),
      };
      return nodes;
    }

    function applyWave(osc, kind, n) {
      if (kind === 'pulse25') osc.setPeriodicWave(n.pulse25);
      else if (kind === 'pulse12') osc.setPeriodicWave(n.pulse12);
      else osc.type = kind || 'triangle';
    }

    function playTone(freq, time, dur, waveKind, peak, n, opt) {
      if (!freq || dur <= 0.01) return;
      const osc = n.ctx.createOscillator();
      const g = n.ctx.createGain();
      applyWave(osc, waveKind, n);
      osc.frequency.setValueAtTime(freq, time);
      const attack = (opt && opt.attack) || 0.006;
      const release = (opt && opt.release) || 0.04;
      const end = time + dur;
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(peak, time + attack);
      if (opt && opt.sustain) {
        g.gain.setValueAtTime(peak * opt.sustain, Math.min(end, time + attack + 0.05));
      }
      g.gain.exponentialRampToValueAtTime(0.0001, Math.max(time + attack + 0.01, end + release));
      osc.connect(g);
      g.connect(n.filter);
      osc.start(time);
      osc.stop(end + release + 0.03);
    }

    function playKick(time, gain, n) {
      const osc = n.ctx.createOscillator();
      const g = n.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(145, time);
      osc.frequency.exponentialRampToValueAtTime(48, time + 0.085);
      g.gain.setValueAtTime(gain, time);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.11);
      osc.connect(g);
      g.connect(n.filter);
      osc.start(time);
      osc.stop(time + 0.12);
    }

    function playHat(time, gain, n) {
      const src = n.ctx.createBufferSource();
      src.buffer = n.noiseBuf;
      const hp = n.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 5200;
      const g = n.ctx.createGain();
      g.gain.setValueAtTime(gain, time);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.032);
      src.connect(hp);
      hp.connect(g);
      g.connect(n.filter);
      src.start(time);
      src.stop(time + 0.04);
    }

    function scheduleStep(s, time) {
      const n = nodes;
      if (!n) return;
      const track = TRACKS[currentTrackId] || TRACKS.morning;
      const stepDur = 60 / track.bpm / 2; // 八分音符时长（秒）
      const total = track.lead.length;
      const idx = s % total;

      // 主旋律：遇 '-' 自动延长上一拍
      const l = track.lead[idx];
      if (l && l.type === 'note' && l.freq > 0) {
        let holdCount = 1;
        for (let k = 1; k < 8; k++) {
          const nxt = track.lead[(idx + k) % total];
          if (nxt && nxt.type === 'hold') holdCount++;
          else break;
        }
        lastLeadFreq = l.freq;
        playTone(l.freq, time, stepDur * holdCount * 0.92, track.leadWave, track.leadGain, n, {
          attack: 0.008,
          sustain: 0.72,
          release: 0.045,
        });
      } else if (l && l.type === 'rest') {
        lastLeadFreq = 0;
      }

      // 分解和弦织体
      const a = track.arp[idx];
      if (a && a.type === 'note' && a.freq > 0) {
        playTone(a.freq, time, stepDur * 0.72, track.arpWave, track.arpGain, n, {
          attack: 0.005,
          release: 0.035,
        });
      }

      // 经典三角波贝斯
      const b = track.bass[idx];
      if (b && b.type === 'note' && b.freq > 0) {
        playTone(b.freq, time, stepDur * 1.45, 'triangle', track.bassGain, n, {
          attack: 0.005,
          sustain: 0.65,
          release: 0.04,
        });
      }

      // 轻柔鼓点
      if (track.kick[idx] === '1') playKick(time, track.kickGain, n);
      if (track.hat[idx] === '1') playHat(time, track.hatGain, n);
    }

    function schedulerTick() {
      if (!playing || !nodes || document.hidden) return;
      if (!settings.sound || !settings.music) return;
      const ctx = nodes.ctx;
      if (ctx.state !== 'running') return;

      const track = TRACKS[currentTrackId] || TRACKS.morning;
      const stepDur = 60 / track.bpm / 2;
      const lookahead = 0.14;

      if (nextNoteTime < ctx.currentTime - 0.08) {
        nextNoteTime = ctx.currentTime + 0.02;
      }
      while (nextNoteTime < ctx.currentTime + lookahead) {
        scheduleStep(step, nextNoteTime);
        step = (step + 1) % track.lead.length;
        nextNoteTime += stepDur;
      }
    }

    function fadeBusTo(target, tc) {
      if (!nodes) return;
      const now = nodes.ctx.currentTime;
      try {
        nodes.bus.gain.cancelScheduledValues(now);
        nodes.bus.gain.setTargetAtTime(Math.max(0.0001, target), now, tc || 0.08);
      } catch (err) {
        nodes.bus.gain.value = target;
      }
    }

    function startScheduler() {
      if (timer) return;
      timer = window.setInterval(schedulerTick, 40);
    }

    function stopScheduler() {
      if (!timer) return;
      window.clearInterval(timer);
      timer = 0;
    }

    function syncVolume() {
      if (!settings.sound || !settings.music || document.hidden) {
        if (nodes) fadeBusTo(0.0001, 0.06);
        playing = false;
        stopScheduler();
        return;
      }
      const n = ensureNodes();
      if (!n) return;
      const track = TRACKS[currentTrackId] || TRACKS.morning;
      try {
        n.filter.frequency.setTargetAtTime(track.cutoff, n.ctx.currentTime, 0.18);
      } catch (err) { n.filter.frequency.value = track.cutoff; }

      const tgt = targetGainValue();
      if (!playing) {
        playing = true;
        nextNoteTime = n.ctx.currentTime + 0.04;
        startScheduler();
      }
      fadeBusTo(tgt, 0.12);
    }

    function setTrack(trackId, immediate) {
      const next = TRACKS[trackId] ? trackId : 'morning';
      if (next === currentTrackId) return;
      window.clearTimeout(crossfadeTimer);
      if (!nodes || !playing || immediate || !settings.sound || !settings.music) {
        currentTrackId = next;
        step = 0;
        lastLeadFreq = 0;
        if (nodes) {
          const t = TRACKS[next];
          try { nodes.filter.frequency.setTargetAtTime(t.cutoff, nodes.ctx.currentTime, 0.12); } catch (err) {}
          nextNoteTime = nodes.ctx.currentTime + 0.04;
        }
        return;
      }
      // 平滑淡出旧阶段曲目 → 切换 → 淡入新阶段曲目
      fadeBusTo(0.0001, 0.075);
      crossfadeTimer = window.setTimeout(() => {
        currentTrackId = next;
        step = 0;
        lastLeadFreq = 0;
        if (nodes) {
          const t = TRACKS[next];
          try { nodes.filter.frequency.setTargetAtTime(t.cutoff, nodes.ctx.currentTime, 0.18); } catch (err) {}
          nextNoteTime = nodes.ctx.currentTime + 0.03;
          fadeBusTo(targetGainValue(), 0.14);
        }
      }, 190);
    }

    function setMode(mode) {
      currentMode = mode;
      if (nodes) fadeBusTo(targetGainValue(), 0.1);
    }

    function stop() {
      playing = false;
      window.clearTimeout(crossfadeTimer);
      stopScheduler();
      if (nodes) fadeBusTo(0.0001, 0.06);
    }

    document.addEventListener('visibilitychange', () => {
      syncVolume();
    });

    function getState() {
      return {
        playing,
        track: currentTrackId,
        mode: currentMode,
        step,
        lastLeadFreq,
        tracks: Object.keys(TRACKS),
        enabled: !!(settings.sound && settings.music),
      };
    }

    return { syncVolume, setTrack, setMode, stop, getState };
  })();

  App.bgm = BGM;
})();
