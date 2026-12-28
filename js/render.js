/* 猫猫吃鱼 · Canvas 美术、粒子特效与主菜单插画（render.js）
 * 只负责「把状态画出来」；不推进规则、不改动游戏数据。
 * 所有画面均由 Canvas 2D 程序化绘制，不依赖外部图片资源。
 */
(function () {
  'use strict';

  const Core = window.CatFishCore;
  const App = (window.CatFishApp = window.CatFishApp || {});
  if (!Core) {
    console.error('CatFishCore 没有加载：请先加载 js/config.js、body.js、world.js、logic.js。');
    return;
  }

  const C = Core.CELL;
  const TAU = Math.PI * 2;
  const FISH_BY_ID = Core.FISH_BY_ID;
  const POWER_BY_ID = Core.POWER_BY_ID;
  const POWER_TEXT_COLOR = {
    catnip: '#2c7c58', yarn: '#b5537a', can: '#9a681a', bomb: '#c43b2a',
    magnet: '#b83f6a', hammer: '#a85a14', starbell: '#9c7400',
    flute: '#1f70a8', ice: '#1f7a96', mystery: '#6f42b8',
  };
  const SKINS = App.SKINS;
  const { clamp, hexA } = App.util;

  // ------------------------------------------------------------------ DOM 引用（其他 UI 模块共用）
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  const els = {
    canvas: $('#game'),
    flash: $('#flash'),
    hud: $('#hud'),
    hudLength: $('#hudLength'),
    hudScore: $('#hudScore'),
    hudBest: $('#hudBest'),
    effects: $('#effects'),
    btnPause: $('#btnPause'),
    btnSound: $('#btnSound'),
    btnSettings: $('#btnSettings'),
    playHint: $('.play-hint'),
    screenMenu: $('#screen-menu'),
    screenPause: $('#screen-pause'),
    screenOver: $('#screen-over'),
    heroCanvas: $('#heroCanvas'),
    menuBest: $('#menuBest'),
    btnStart: $('#btnStart'),
    btnHelp: $('#btnHelp'),
    btnScores: $('#btnScores'),
    btnResume: $('#btnResume'),
    btnPauseSettings: $('#btnPauseSettings'),
    btnRestartFromPause: $('#btnRestartFromPause'),
    btnMenuFromPause: $('#btnMenuFromPause'),
    overCat: $('#overCat'),
    overNewRecord: $('#overNewRecord'),
    overTitle: $('#overTitle'),
    overSub: $('#overSub'),
    overLength: $('#overLength'),
    overScore: $('#overScore'),
    overFish: $('#overFish'),
    overBest: $('#overBest'),
    overBreakdown: $('#overBreakdown'),
    btnAgain: $('#btnAgain'),
    btnScoresOver: $('#btnScoresOver'),
    btnMenuFromOver: $('#btnMenuFromOver'),
    modalSettings: $('#modal-settings'),
    modalScores: $('#modal-scores'),
    modalHelp: $('#modal-help'),
    volumeWrap: $('.volume-wrap'),
    setSound: $('#setSound'),
    setMusic: $('#setMusic'),
    setVolume: $('#setVolume'),
    setVolumeOut: $('#setVolumeOut'),
    setGrid: $('#setGrid'),
    setCasual: $('#setCasual'),
    scoreBest: $('#scoreBest'),
    scoreList: $('#scoreList'),
    scoreEmpty: $('#scoreEmpty'),
    btnClearScores: $('#btnClearScores'),
    toast: $('#toast'),
    stagePanel: $('#stagePanel'),
    stageIcon: $('#stageIcon'),
    stageName: $('#stageName'),
    stageBadge: $('#stageBadge'),
    stageBar: $('#stageBar'),
    stageNext: $('#stageNext'),
    stageDesc: $('#stageDesc'),
    overCasualNote: $('#overCasualNote'),
  };

  const appEl = $('#app');
  const hero = { ctx: els.heroCanvas.getContext('2d'), w: 0, h: 0, dpr: 1 };

  if (!els.canvas || !els.heroCanvas) {
    console.error('找不到游戏画布：请确认 index.html 与 js/ 在同一目录。');
    return;
  }

  App.dom = { $, $$, els, appEl };

  /**
   * 创建渲染器。state 里的 core / camera / fx 与 view 对象在整局生命周期内保持同一引用：
   * 重开时由 main.js 用 Object.assign 重置 core；resize 时更新 view 的标量字段。
   */
  App.createRenderer = function createRenderer(state) {
    const { core, camera, fx, view: vp, smooth } = state;
    const settings = App.settings;
    const assets = App.assets || null;
    const ctx = els.canvas.getContext('2d');

    const STAGE_PALETTES = {
      morning: {
        bg0: [228, 246, 224], bg1: [206, 238, 218], bg2: [182, 228, 222],
        sun: [255, 248, 212, 0.56], glow: [120, 202, 192, 0.24],
        tileA: [255, 255, 255, 0.11], tileB: [74, 144, 108, 0.052],
        grid: [42, 104, 78, 0.115], gridMajor: [32, 92, 68, 0.21], motifAlpha: 0.92,
      },
      sunny: {
        bg0: [212, 244, 254], bg1: [184, 232, 248], bg2: [158, 222, 232],
        sun: [255, 252, 220, 0.62], glow: [82, 182, 218, 0.24],
        tileA: [255, 255, 255, 0.13], tileB: [52, 142, 174, 0.058],
        grid: [30, 102, 134, 0.115], gridMajor: [22, 88, 122, 0.21], motifAlpha: 0.9,
      },
      sunset: {
        bg0: [255, 228, 206], bg1: [250, 202, 188], bg2: [228, 180, 198],
        sun: [255, 228, 162, 0.66], glow: [238, 136, 152, 0.28],
        tileA: [255, 246, 234, 0.12], tileB: [176, 98, 88, 0.058],
        grid: [126, 66, 64, 0.115], gridMajor: [110, 52, 54, 0.21], motifAlpha: 0.85,
      },
      night: {
        bg0: [22, 44, 64], bg1: [18, 36, 56], bg2: [16, 28, 48],
        sun: [132, 210, 226, 0.22], glow: [68, 148, 162, 0.20],
        tileA: [255, 255, 255, 0.032], tileB: [8, 18, 30, 0.16],
        grid: [166, 232, 224, 0.125], gridMajor: [180, 240, 232, 0.24], motifAlpha: 0.72,
      },
      starlight: {
        bg0: [38, 28, 76], bg1: [26, 20, 62], bg2: [18, 18, 50],
        sun: [222, 178, 255, 0.26], glow: [108, 168, 255, 0.22],
        tileA: [255, 245, 255, 0.036], tileB: [12, 8, 30, 0.17],
        grid: [216, 194, 255, 0.135], gridMajor: [228, 210, 255, 0.25], motifAlpha: 0.78,
      },
    };

    const clonePalette = (p) => ({
      bg0: p.bg0.slice(), bg1: p.bg1.slice(), bg2: p.bg2.slice(),
      sun: p.sun.slice(), glow: p.glow.slice(),
      tileA: p.tileA.slice(), tileB: p.tileB.slice(),
      grid: p.grid.slice(), gridMajor: p.gridMajor.slice(), motifAlpha: p.motifAlpha,
    });
    const curPalette = clonePalette(STAGE_PALETTES.morning);
    let targetStageId = 'morning';
    let targetPalette = STAGE_PALETTES.morning;

    const rgbStr = (a) => 'rgb(' + Math.round(a[0]) + ',' + Math.round(a[1]) + ',' + Math.round(a[2]) + ')';
    const rgbaStr = (a) => 'rgba(' + Math.round(a[0]) + ',' + Math.round(a[1]) + ',' + Math.round(a[2]) + ',' + a[3].toFixed(3) + ')';

    function setStageTheme(stageId, instant) {
      const id = STAGE_PALETTES[stageId] ? stageId : 'morning';
      targetStageId = id;
      targetPalette = STAGE_PALETTES[id];
      if (instant) {
        for (const k of ['bg0', 'bg1', 'bg2', 'sun', 'glow', 'tileA', 'tileB', 'grid', 'gridMajor']) {
          for (let i = 0; i < targetPalette[k].length; i++) curPalette[k][i] = targetPalette[k][i];
        }
        curPalette.motifAlpha = targetPalette.motifAlpha;
      }
    }

    function updateStageTheme(dtSec) {
      const k = 1 - Math.exp(-Math.max(0, dtSec) * 2.4);
      for (const key of ['bg0', 'bg1', 'bg2', 'sun', 'glow', 'tileA', 'tileB', 'grid', 'gridMajor']) {
        const cArr = curPalette[key];
        const tArr = targetPalette[key];
        for (let i = 0; i < cArr.length; i++) cArr[i] += (tArr[i] - cArr[i]) * k;
      }
      curPalette.motifAlpha += (targetPalette.motifAlpha - curPalette.motifAlpha) * k;
    }

    function getVisualHead() {
      const head = core.body.at(0);
      if (!head) return { x: 0, y: 0 };
      const sm = smooth;
      if (sm && sm.prevHead && sm.alpha < 1) {
        const a = clamp(sm.alpha, 0, 1);
        return {
          x: (sm.prevHead.x + (head.x - sm.prevHead.x) * a + 0.5) * C,
          y: (sm.prevHead.y + (head.y - sm.prevHead.y) * a + 0.5) * C,
        };
      }
      return { x: (head.x + 0.5) * C, y: (head.y + 0.5) * C };
    }

    function drawStar(c, x, y, r, points, inner, rot) {
      const pts = points || 4;
      const k = inner === undefined ? 0.45 : inner;
      const rr = rot || 0;
      c.beginPath();
      for (let i = 0; i < pts * 2; i++) {
        const rad = i % 2 === 0 ? r : r * k;
        const ang = rr + (i * Math.PI) / pts - Math.PI / 2;
        const px = x + Math.cos(ang) * rad;
        const py = y + Math.sin(ang) * rad;
        if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
      }
      c.closePath();
    }

    // 猫头：局部坐标中心约在 (0, 1)，半径 20.5；耳朵尖到 y≈-32
    function drawCatHead(c, x, y, skin, o) {
      o = o || {};
      const blink = !!o.blink && !o.dead;
      const dead = !!o.dead;
      const lookX = o.lookX || 0;
      const lookY = o.lookY || 0;

      // 自定义猫头贴图（在 js/assets.js 配置路径后自动启用）
      const customHead = assets ? assets.getCatHead(skin && skin.id, dead) : null;
      if (customHead) {
        const headScale = (assets.config.scale && assets.config.scale.catHead) || 1;
        const fitTarget = o.fitSize || (50 * headScale);
        const angleOffset = (assets.config.cat && assets.config.cat.headAngleOffset) || 0;
        c.save();
        c.translate(x, y);
        if (!o.noRotate && assets.config.cat.headRotate) {
          if (typeof o.angle === 'number') {
            c.rotate(o.angle);
          } else if (o.dir) {
            c.rotate(Math.atan2(o.dir.y, o.dir.x) + angleOffset);
          }
        }
        assets.drawFit(c, customHead, 0, o.noRotate ? -2 : 2, fitTarget);
        c.restore();
        return;
      }

      c.save();
      c.translate(x, y);
      c.lineCap = 'round';
      c.lineJoin = 'round';

      // 耳朵
      for (const side of [-1, 1]) {
        c.beginPath();
        c.moveTo(side * 19, -8);
        c.quadraticCurveTo(side * 24.5, -20, side * 21.5, -32.5);
        c.quadraticCurveTo(side * 13, -29.5, side * 4.5, -19.5);
        c.closePath();
        c.fillStyle = skin.body;
        c.fill();
        c.strokeStyle = skin.outline;
        c.lineWidth = 3;
        c.stroke();

        c.beginPath();
        c.moveTo(side * 17.2, -13.2);
        c.quadraticCurveTo(side * 19.8, -21, side * 18.8, -26.8);
        c.quadraticCurveTo(side * 14, -24.2, side * 9.4, -18.6);
        c.closePath();
        c.fillStyle = skin.earInner;
        c.globalAlpha = 0.88;
        c.fill();
        c.globalAlpha = 1;
      }

      // 头
      const g = c.createRadialGradient(-7, -9, 2, 0, 1, 24);
      g.addColorStop(0, skin.light);
      g.addColorStop(0.62, skin.body);
      g.addColorStop(1, skin.body);
      c.beginPath();
      c.arc(0, 1, 20.5, 0, TAU);
      c.fillStyle = g;
      c.fill();
      c.strokeStyle = skin.outline;
      c.lineWidth = 3;
      c.stroke();

      // 奶牛猫的白色鼻梁
      if (skin.blaze) {
        c.beginPath();
        c.moveTo(0, -19.5);
        c.quadraticCurveTo(5.8, -8, 4.3, 3.5);
        c.lineTo(-4.3, 3.5);
        c.quadraticCurveTo(-5.8, -8, 0, -19.5);
        c.closePath();
        c.fillStyle = skin.muzzle;
        c.globalAlpha = 0.93;
        c.fill();
        c.globalAlpha = 1;
      }

      // 额头花纹
      c.strokeStyle = skin.stripe;
      c.lineWidth = 3.2;
      c.beginPath();
      c.moveTo(0, -17);
      c.lineTo(0, -10.5);
      c.moveTo(-6.2, -16);
      c.lineTo(-5.2, -11.4);
      c.moveTo(6.2, -16);
      c.lineTo(5.2, -11.4);
      c.stroke();

      // 嘴套
      c.beginPath();
      c.ellipse(0, 7.6, 10.4, 7.1, 0, 0, TAU);
      c.fillStyle = skin.muzzle;
      c.globalAlpha = 0.95;
      c.fill();
      c.globalAlpha = 1;

      // 腮红
      c.fillStyle = skin.cheek;
      c.globalAlpha = 0.43;
      c.beginPath();
      c.ellipse(-13, 6.3, 3.9, 2.4, 0, 0, TAU);
      c.ellipse(13, 6.3, 3.9, 2.4, 0, 0, TAU);
      c.fill();
      c.globalAlpha = 1;

      // 眼睛
      if (dead) {
        c.strokeStyle = skin.pupil;
        c.lineWidth = 2.4;
        c.beginPath();
        for (const side of [-1, 1]) {
          const ex = side * 7.8;
          c.moveTo(ex - 3.1, -6.2);
          c.lineTo(ex + 3.1, -0.2);
          c.moveTo(ex + 3.1, -6.2);
          c.lineTo(ex - 3.1, -0.2);
        }
        c.stroke();
      } else if (blink) {
        c.strokeStyle = skin.pupil;
        c.lineWidth = 2.2;
        c.beginPath();
        for (const side of [-1, 1]) {
          const ex = side * 7.8;
          c.moveTo(ex - 3.6, -3.2);
          c.quadraticCurveTo(ex, -0.6, ex + 3.6, -3.2);
        }
        c.stroke();
      } else {
        for (const side of [-1, 1]) {
          const ex = side * 7.8;
          c.fillStyle = skin.eye;
          c.beginPath();
          c.ellipse(ex, -3.2, 4.3, 5.3, 0, 0, TAU);
          c.fill();
          if (skin.lightEye) {
            c.fillStyle = skin.pupil;
            c.beginPath();
            c.ellipse(ex + lookX * 1.3, -3.2 + lookY * 1.0, 1.9, 4.0, 0, 0, TAU);
            c.fill();
          }
          c.fillStyle = '#ffffff';
          c.beginPath();
          c.arc(ex - 1.4 + lookX * 0.5, -4.8 + lookY * 0.4, 1.3, 0, TAU);
          c.fill();
          c.beginPath();
          c.arc(ex + 1.3 + lookX * 0.4, -2.2 + lookY * 0.4, 0.55, 0, TAU);
          c.fill();
        }
      }

      // 鼻子
      c.fillStyle = skin.nose;
      c.beginPath();
      c.moveTo(-2.7, 4);
      c.quadraticCurveTo(0, 3, 2.7, 4);
      c.quadraticCurveTo(2.2, 6.3, 0, 7.1);
      c.quadraticCurveTo(-2.2, 6.3, -2.7, 4);
      c.fill();

      // 嘴巴
      c.strokeStyle = skin.outline;
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(0, 6.8);
      c.lineTo(0, 8.8);
      c.moveTo(0, 8.8);
      c.quadraticCurveTo(-2.8, 11.6, -6.2, 8.6);
      c.moveTo(0, 8.8);
      c.quadraticCurveTo(2.8, 11.6, 6.2, 8.6);
      c.stroke();

      // 胡须
      c.strokeStyle = skin.whisker;
      c.lineWidth = 1.3;
      c.beginPath();
      for (const side of [-1, 1]) {
        c.moveTo(side * 13.4, 5.2);
        c.lineTo(side * 27.6, 2.6);
        c.moveTo(side * 13.6, 8);
        c.lineTo(side * 28.6, 8.2);
        c.moveTo(side * 13, 10.4);
        c.lineTo(side * 26, 13.8);
      }
      c.stroke();

      c.restore();
    }

    // ------------------------------------------------------------------ 鱼（世界 px 坐标 / 可复用于菜单插画）

    function drawFishGraphic(c, cx, cy, def, time, phase, face, scale) {
      if (!def) return;
      const id = def.id;
      const sc = scale || 1;
      const bob = Math.sin(time * 0.003 + phase * 2.0) * 1.4 * sc;

      c.save();
      // 水里的影子
      c.fillStyle = 'rgba(26,83,62,.12)';
      c.beginPath();
      c.ellipse(cx, cy + 9.5 * sc, 11 * sc, 3.8 * sc, 0, 0, TAU);
      c.fill();

      c.translate(cx, cy + bob);
      c.scale((face || 1) * sc, sc);
      c.lineJoin = 'round';
      c.lineCap = 'round';

      // 自定义鱼贴图（蓝鲸女仆：普通原色 / 金鱼金色滤镜+皇冠 / 彩虹炫彩风+10秒倒计时 / 河豚紫调+大号刺球）
      const customFish = assets ? assets.getFish(id) : null;
      if (customFish) {
        const fishScale = (assets.config.scale && assets.config.scale.fish) || 1;
        const size = 29 * fishScale;
        const rock = Math.sin(time * 0.0042 + phase * 1.7) * 0.055;
        // 保持人物朝正不镜像翻转
        c.scale(face || 1, 1);
        c.rotate(rock);

        if (id === 'gold') {
          const halo = c.createRadialGradient(0, 0, 3, 0, 0, 21);
          halo.addColorStop(0, 'rgba(255,220,90,.55)');
          halo.addColorStop(0.6, 'rgba(255,204,64,.20)');
          halo.addColorStop(1, 'rgba(255,204,64,0)');
          c.fillStyle = halo;
          c.beginPath();
          c.arc(0, 0, 21, 0, TAU);
          c.fill();

          assets.drawFit(c, customFish, 0, 1, size);

          // 闪亮小皇冠（戴在金鱼女仆头顶）
          c.save();
          c.translate(0, -size * 0.48);
          c.fillStyle = '#ffe875';
          c.strokeStyle = '#b47412';
          c.lineWidth = 1.25;
          c.beginPath();
          c.moveTo(-6, 3);
          c.lineTo(-7.5, -4);
          c.lineTo(-3, -0.5);
          c.lineTo(0, -5.8);
          c.lineTo(3, -0.5);
          c.lineTo(7.5, -4);
          c.lineTo(6, 3);
          c.closePath();
          c.fill();
          c.stroke();
          c.fillStyle = '#ff6b6b';
          c.beginPath();
          c.arc(0, -1.6, 1.15, 0, TAU);
          c.fill();
          c.restore();

          const tw = 0.55 + 0.4 * Math.sin(time * 0.007 + phase * 3);
          c.globalAlpha = tw;
          c.fillStyle = '#fff9d1';
          drawStar(c, 12, -10, 2.3, 4, 0.42, time * 0.0025);
          c.fill();
          drawStar(c, -11, 8, 1.7, 4, 0.42, 0.4);
          c.fill();
          c.globalAlpha = 1;
        } else if (id === 'rainbow') {
          const hue = (time * 0.14 + phase * 60) % 360;
          const halo = c.createRadialGradient(0, 0, 3, 0, 0, 23);
          halo.addColorStop(0, 'hsla(' + hue + ',92%,74%,.52)');
          halo.addColorStop(0.55, 'hsla(' + ((hue + 140) % 360) + ',90%,72%,.24)');
          halo.addColorStop(1, 'hsla(' + ((hue + 260) % 360) + ',90%,72%,0)');
          c.fillStyle = halo;
          c.beginPath();
          c.arc(0, 0, 23, 0, TAU);
          c.fill();

          // 炫彩旋转光环
          c.save();
          c.strokeStyle = 'hsla(' + ((hue + 80) % 360) + ',95%,78%,.65)';
          c.lineWidth = 1.6;
          c.setLineDash([4, 4]);
          c.lineDashOffset = -time * 0.025;
          c.beginPath();
          c.arc(0, 0, 17, 0, TAU);
          c.stroke();
          c.restore();

          // 炫彩滤镜绘制（不支持 filter 的环境安全回退为原色）
          c.save();
          try { c.filter = 'hue-rotate(' + hue.toFixed(0) + 'deg) saturate(1.55) brightness(1.06)'; } catch (err) { /* ignore */ }
          assets.drawFit(c, customFish, 0, 0, size * 1.04);
          try { c.filter = 'none'; } catch (err) { /* ignore */ }
          c.restore();

          // 闪烁彩星
          const tw = 0.6 + 0.4 * Math.sin(time * 0.008 + phase * 2);
          c.globalAlpha = tw;
          c.fillStyle = '#ffffff';
          drawStar(c, 12.5, -11, 2.6, 4, 0.4, time * 0.003);
          c.fill();
          drawStar(c, -12, 9, 2.0, 4, 0.4, 0.6);
          c.fill();
          drawStar(c, -10.5, -10.5, 1.7, 4, 0.4, -time * 0.003);
          c.fill();
          c.globalAlpha = 1;
        } else if (id === 'puffer') {
          // 大号刺球外壳（包住紫调蓝鲸女仆）
          const pulse = 1 + Math.sin(time * 0.006 + phase) * 0.045;
          c.save();
          c.scale(pulse, pulse);
          const halo = c.createRadialGradient(0, 0, 5, 0, 0, 24);
          halo.addColorStop(0, 'rgba(170,96,232,.40)');
          halo.addColorStop(1, 'rgba(170,96,232,0)');
          c.fillStyle = halo;
          c.beginPath();
          c.arc(0, 0, 24, 0, TAU);
          c.fill();

          const spikeCount = 14;
          const rotSpikes = time * 0.0005 + phase * 0.4;
          for (let i = 0; i < spikeCount; i++) {
            const a = rotSpikes + (i * TAU) / spikeCount;
            const rIn = 10.5;
            const rOut = (i % 2 === 0 ? 20.6 : 18.2) + Math.sin(time * 0.005 + i) * 0.9;
            const half = 0.20;
            c.beginPath();
            c.moveTo(Math.cos(a - half) * rIn, Math.sin(a - half) * rIn);
            c.lineTo(Math.cos(a) * rOut, Math.sin(a) * rOut);
            c.lineTo(Math.cos(a + half) * rIn, Math.sin(a + half) * rIn);
            c.closePath();
            c.fillStyle = i % 2 === 0 ? '#8c4ec9' : '#a86de0';
            c.fill();
            c.strokeStyle = '#4e2678';
            c.lineWidth = 1.15;
            c.stroke();
          }

          // 圆滚滚刺球底壳
          const orbG = c.createRadialGradient(-4, -5, 2, 0, 0, 15);
          orbG.addColorStop(0, 'rgba(232,202,255,.78)');
          orbG.addColorStop(0.55, 'rgba(154,96,214,.68)');
          orbG.addColorStop(1, 'rgba(104,48,158,.78)');
          c.fillStyle = orbG;
          c.beginPath();
          c.arc(0, 0, 14.2, 0, TAU);
          c.fill();
          c.strokeStyle = '#4e2678';
          c.lineWidth = 1.5;
          c.stroke();
          c.restore();

          assets.drawFit(c, customFish, 0, 0.5, size * 0.94);

          // 刺球前缘一层半透明高光圈，更有包裹感
          c.strokeStyle = 'rgba(255,255,255,.35)';
          c.lineWidth = 1.1;
          c.beginPath();
          c.arc(0, 0, 14.0, -2.5, -0.6);
          c.stroke();
        } else {
          // 普通蓝鲸女仆：柔和浅蓝水光底衬
          const halo = c.createRadialGradient(0, 0, 2, 0, 0, 18);
          halo.addColorStop(0, 'rgba(120,196,255,.30)');
          halo.addColorStop(1, 'rgba(120,196,255,0)');
          c.fillStyle = halo;
          c.beginPath();
          c.arc(0, 0, 18, 0, TAU);
          c.fill();
          assets.drawFit(c, customFish, 0, 0, size);
        }

        c.restore();
        return;
      }

      if (id === 'normal') {
        // 尾巴
        c.save();
        c.translate(-8, 0);
        c.rotate(Math.sin(time * 0.006 + phase) * 0.23);
        c.beginPath();
        c.moveTo(1, 0);
        c.quadraticCurveTo(-5, -2, -11, -8);
        c.quadraticCurveTo(-8, 0, -11, 8);
        c.quadraticCurveTo(-5, 2, 1, 0);
        c.closePath();
        c.fillStyle = def.dark;
        c.fill();
        c.restore();

        // 背鳍
        c.beginPath();
        c.moveTo(-4, -6);
        c.quadraticCurveTo(0, -14, 7.5, -5.8);
        c.closePath();
        c.fillStyle = def.dark;
        c.globalAlpha = 0.72;
        c.fill();
        c.globalAlpha = 1;

        // 身体
        const g = c.createLinearGradient(-10, -7, 9, 7);
        g.addColorStop(0, '#9bdcff');
        g.addColorStop(0.5, def.color);
        g.addColorStop(1, def.dark);
        c.beginPath();
        c.ellipse(0, 0, 11.5, 7.5, 0, 0, TAU);
        c.fillStyle = g;
        c.fill();
        c.strokeStyle = def.dark;
        c.lineWidth = 1.5;
        c.stroke();

        // 鳞片
        c.strokeStyle = 'rgba(255,255,255,.36)';
        c.lineWidth = 1.2;
        c.beginPath();
        c.arc(-3, 0, 3.2, -0.9, 0.9);
        c.stroke();
        c.beginPath();
        c.arc(-6.6, 0, 2.4, -0.9, 0.9);
        c.stroke();

        // 高光
        c.fillStyle = 'rgba(255,255,255,.42)';
        c.beginPath();
        c.ellipse(-2.5, -4.2, 4.2, 1.7, -0.2, 0, TAU);
        c.fill();

        // 眼睛
        c.fillStyle = '#ffffff';
        c.beginPath();
        c.arc(6, -2, 2.5, 0, TAU);
        c.fill();
        c.fillStyle = '#1e2d3a';
        c.beginPath();
        c.arc(6.7, -2.1, 1.35, 0, TAU);
        c.fill();
        c.fillStyle = '#ffffff';
        c.beginPath();
        c.arc(6.15, -2.7, 0.55, 0, TAU);
        c.fill();

        // 微笑
        c.strokeStyle = 'rgba(20,60,90,.5)';
        c.lineWidth = 1;
        c.beginPath();
        c.arc(9.6, 1, 1.6, -0.7, 0.4);
        c.stroke();
      } else if (id === 'gold') {
        // 金色光晕
        const halo = c.createRadialGradient(0, 0, 4, 0, 0, 26);
        halo.addColorStop(0, 'rgba(255,215,90,.45)');
        halo.addColorStop(0.6, 'rgba(255,215,90,.16)');
        halo.addColorStop(1, 'rgba(255,215,90,0)');
        c.fillStyle = halo;
        c.beginPath();
        c.arc(0, 0, 26, 0, TAU);
        c.fill();

        // 飘逸的尾巴
        c.save();
        c.translate(-9, 0);
        c.rotate(Math.sin(time * 0.005 + phase) * 0.28);
        const tg = c.createLinearGradient(0, 0, -19, 0);
        tg.addColorStop(0, '#ffd45c');
        tg.addColorStop(1, '#ff9f2e');
        c.fillStyle = tg;
        c.strokeStyle = '#c2811e';
        c.lineWidth = 1.3;
        c.beginPath();
        c.moveTo(1, 0);
        c.quadraticCurveTo(-7, -3, -19, -12);
        c.quadraticCurveTo(-13, -4, -15, 0);
        c.quadraticCurveTo(-13, 4, -19, 12);
        c.quadraticCurveTo(-7, 3, 1, 0);
        c.closePath();
        c.fill();
        c.stroke();
        c.restore();

        // 背鳍
        c.fillStyle = '#ffc64b';
        c.strokeStyle = '#c2811e';
        c.lineWidth = 1.2;
        c.beginPath();
        c.moveTo(-5, -7);
        c.quadraticCurveTo(-1, -16, 7, -7.2);
        c.quadraticCurveTo(1, -8.5, -5, -7);
        c.closePath();
        c.fill();
        c.stroke();

        // 身体
        const bg = c.createLinearGradient(-10, -8, 8, 8);
        bg.addColorStop(0, '#fff4ad');
        bg.addColorStop(0.45, '#ffd95f');
        bg.addColorStop(1, '#f3a226');
        c.beginPath();
        c.ellipse(0, 0, 12.2, 8.4, 0, 0, TAU);
        c.fillStyle = bg;
        c.fill();
        c.strokeStyle = '#b2741a';
        c.lineWidth = 1.6;
        c.stroke();

        // 鳞片
        c.strokeStyle = 'rgba(180,110,20,.34)';
        c.lineWidth = 1.1;
        c.beginPath();
        c.arc(-4, 0, 3.4, -0.9, 0.9);
        c.stroke();
        c.beginPath();
        c.arc(-8, 0, 2.4, -0.9, 0.9);
        c.stroke();

        c.fillStyle = 'rgba(255,255,255,.46)';
        c.beginPath();
        c.ellipse(-2.5, -4.7, 4.6, 1.8, -0.18, 0, TAU);
        c.fill();

        // 眼睛
        c.fillStyle = '#ffffff';
        c.beginPath();
        c.arc(6.4, -2.2, 2.5, 0, TAU);
        c.fill();
        c.fillStyle = '#3b2a16';
        c.beginPath();
        c.arc(7.05, -2.3, 1.35, 0, TAU);
        c.fill();
        c.fillStyle = '#ffffff';
        c.beginPath();
        c.arc(6.55, -2.9, 0.55, 0, TAU);
        c.fill();

        // 小皇冠
        c.fillStyle = '#fff0a6';
        c.strokeStyle = '#c28a20';
        c.lineWidth = 1.1;
        c.beginPath();
        c.moveTo(-3.5, -12.5);
        c.lineTo(-4.8, -19);
        c.lineTo(-1.9, -16.3);
        c.lineTo(0, -20.5);
        c.lineTo(1.9, -16.3);
        c.lineTo(4.8, -19);
        c.lineTo(3.5, -12.5);
        c.closePath();
        c.fill();
        c.stroke();

        // 小闪光
        const tw = 0.55 + 0.35 * Math.sin(time * 0.006 + phase * 3);
        c.globalAlpha = tw;
        c.fillStyle = '#fff8cf';
        drawStar(c, 13.5, -8, 2.2, 4, 0.42, time * 0.002);
        c.fill();
        drawStar(c, -12, 10, 1.6, 4, 0.42, 0.4);
        c.fill();
        c.globalAlpha = 1;
      } else if (id === 'rainbow') {
        const hue = (time * 0.045 + phase * 57) % 360;
        const hsla = (h, l, a) => 'hsla(' + (((h % 360) + 360) % 360) + ',88%,' + (l || 72) + '%,' + (a === undefined ? 1 : a) + ')';

        const halo = c.createRadialGradient(0, 0, 4, 0, 0, 27);
        halo.addColorStop(0, hsla(hue + 40, 76, 0.4));
        halo.addColorStop(0.6, hsla(hue + 160, 76, 0.16));
        halo.addColorStop(1, hsla(hue + 300, 76, 0));
        c.fillStyle = halo;
        c.beginPath();
        c.arc(0, 0, 27, 0, TAU);
        c.fill();

        // 三片彩虹尾巴
        c.save();
        c.translate(-8, 0);
        c.rotate(Math.sin(time * 0.006 + phase) * 0.3);
        for (let i = -1; i <= 1; i++) {
          c.fillStyle = hsla(hue + (i + 1) * 70, 74, 0.92);
          c.beginPath();
          c.moveTo(1, 0);
          c.quadraticCurveTo(-8, i * 5 - 1, -19, i * 10);
          c.quadraticCurveTo(-10, i * 5 + 1.6, 1, 0);
          c.closePath();
          c.fill();
        }
        c.restore();

        // 背鳍
        c.fillStyle = hsla(hue + 180, 78, 0.85);
        c.beginPath();
        c.moveTo(-5, -6.8);
        c.quadraticCurveTo(-1, -15.5, 7.6, -7);
        c.quadraticCurveTo(1, -8.2, -5, -6.8);
        c.closePath();
        c.fill();

        // 彩虹身体
        const bg = c.createLinearGradient(-12.5, -2, 12.5, 2);
        bg.addColorStop(0, hsla(hue, 78, 0.98));
        bg.addColorStop(0.25, hsla(hue + 55, 86, 0.98));
        bg.addColorStop(0.5, hsla(hue + 120, 86, 0.98));
        bg.addColorStop(0.75, hsla(hue + 190, 86, 0.98));
        bg.addColorStop(1, hsla(hue + 260, 86, 0.98));
        c.beginPath();
        c.ellipse(0, 0, 12.4, 7.8, 0, 0, TAU);
        c.fillStyle = bg;
        c.fill();
        c.strokeStyle = '#7f4aa6';
        c.lineWidth = 1.6;
        c.stroke();

        c.strokeStyle = 'rgba(255,255,255,.46)';
        c.lineWidth = 1.1;
        c.beginPath();
        c.arc(-3, 0, 3.2, -0.9, 0.9);
        c.stroke();
        c.beginPath();
        c.arc(-6.6, 0, 2.4, -0.9, 0.9);
        c.stroke();

        c.fillStyle = 'rgba(255,255,255,.5)';
        c.beginPath();
        c.ellipse(-2.5, -4.2, 4.3, 1.7, -0.2, 0, TAU);
        c.fill();

        c.fillStyle = '#ffffff';
        c.beginPath();
        c.arc(6.2, -2.2, 2.5, 0, TAU);
        c.fill();
        c.fillStyle = '#2c2038';
        c.beginPath();
        c.arc(6.85, -2.3, 1.35, 0, TAU);
        c.fill();
        c.fillStyle = '#ffffff';
        c.beginPath();
        c.arc(6.35, -2.9, 0.55, 0, TAU);
        c.fill();

        // 闪烁的小星星
        const tw = 0.55 + 0.4 * Math.sin(time * 0.007 + phase * 2);
        c.globalAlpha = tw;
        c.fillStyle = '#ffffff';
        drawStar(c, 13, -10.5, 2.3, 4, 0.4, time * 0.002);
        c.fill();
        drawStar(c, -9.5, 11.5, 1.7, 4, 0.4, 0.5);
        c.fill();
        c.globalAlpha = 1;
      } else {
        // 河豚
        const halo = c.createRadialGradient(0, 0, 4, 0, 0, 26);
        halo.addColorStop(0, 'rgba(176,124,224,.34)');
        halo.addColorStop(1, 'rgba(176,124,224,0)');
        c.fillStyle = halo;
        c.beginPath();
        c.arc(0, 0, 26, 0, TAU);
        c.fill();

        // 小尾巴
        c.save();
        c.translate(-10, 0);
        c.rotate(Math.sin(time * 0.005 + phase) * 0.22);
        c.fillStyle = '#9b68d4';
        c.strokeStyle = '#6b3c9f';
        c.lineWidth = 1.2;
        c.beginPath();
        c.moveTo(1, 0);
        c.quadraticCurveTo(-5, -3, -10, -7);
        c.quadraticCurveTo(-7, 0, -10, 7);
        c.quadraticCurveTo(-5, 3, 1, 0);
        c.closePath();
        c.fill();
        c.stroke();
        c.restore();

        // 刺
        for (let i = 0; i < 11; i++) {
          const a = (i * TAU) / 11 + 0.15 + Math.sin(time * 0.002 + phase) * 0.05;
          const rIn = 8.5;
          const rOut = 16.1 + Math.sin(time * 0.004 + i + phase) * 1.1;
          const half = 0.21;
          c.beginPath();
          c.moveTo(Math.cos(a - half) * rIn, Math.sin(a - half) * rIn);
          c.lineTo(Math.cos(a) * rOut, Math.sin(a) * rOut);
          c.lineTo(Math.cos(a + half) * rIn, Math.sin(a + half) * rIn);
          c.closePath();
          c.fillStyle = '#8e5bc9';
          c.fill();
          c.strokeStyle = '#673b9c';
          c.lineWidth = 0.9;
          c.stroke();
        }

        // 圆滚滚的身体
        const bg = c.createRadialGradient(-3.5, -4, 1.5, -1, 0, 13);
        bg.addColorStop(0, '#e6c9ff');
        bg.addColorStop(0.55, '#b485e8');
        bg.addColorStop(1, '#8f57cd');
        c.beginPath();
        c.arc(0, 0, 11.4, 0, TAU);
        c.fillStyle = bg;
        c.fill();
        c.strokeStyle = '#61348f';
        c.lineWidth = 1.7;
        c.stroke();

        // 身上的小点点
        c.fillStyle = 'rgba(255,255,255,.25)';
        c.beginPath();
        c.arc(-4.5, 4.6, 1.5, 0, TAU);
        c.arc(-0.8, 6.3, 1.05, 0, TAU);
        c.arc(-7, 1.3, 1.0, 0, TAU);
        c.fill();

        // 眼睛
        c.fillStyle = '#ffffff';
        c.beginPath();
        c.arc(4.6, -3.2, 3.1, 0, TAU);
        c.fill();
        c.fillStyle = '#2e1d3f';
        c.beginPath();
        c.arc(5.4, -2.9, 1.65, 0, TAU);
        c.fill();
        c.fillStyle = '#ffffff';
        c.beginPath();
        c.arc(4.75, -3.75, 0.66, 0, TAU);
        c.fill();

        // 小眉毛
        c.strokeStyle = '#5c3287';
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(1.2, -7.2);
        c.lineTo(6.4, -6.3);
        c.stroke();

        // 嘟嘴
        c.fillStyle = '#5b317f';
        c.beginPath();
        c.ellipse(7.5, 1.9, 1.35, 1.7, 0.2, 0, TAU);
        c.fill();
      }

      c.restore();
    }

    function drawWorldFish(c, fish, time) {
      const cx = (fish.x + 0.5) * C;
      const cy = (fish.y + 0.5) * C;
      const seed = fish.x * 1.73 + fish.y * 2.31;
      const face = Core.hash2(fish.x * 7 + 3, fish.y * 11 - 5) < 0.5 ? -1 : 1;
      drawFishGraphic(c, cx, cy, FISH_BY_ID[fish.type], time, seed, face, 1.04);

      // 彩虹鱼 10 秒倒计时圆环（冰霜鱼干生效时转为冰蓝冻结态；最后 3 秒加速闪烁提醒）
      if (fish.type === 'rainbow' && typeof fish.ttlMs === 'number') {
        const maxTtl = Core.RAINBOW_TTL_MS || 10000;
        const frac = clamp(fish.ttlMs / maxTtl, 0, 1);
        const frozen = Boolean(core && core.effects && core.effects.freeze > 0);
        const urgent = !frozen && fish.ttlMs <= 3000;
        const pulse = frozen ? 0.92 : (urgent ? (0.65 + 0.35 * Math.sin(time * 0.022)) : 0.92);
        const hue = (time * 0.14 + seed * 60) % 360;
        const r = 19.5;
        c.save();
        c.globalAlpha = pulse;
        c.strokeStyle = frozen ? 'rgba(182,244,255,.45)' : 'rgba(255,255,255,.32)';
        c.lineWidth = 2.6;
        c.beginPath();
        c.arc(cx, cy, r, 0, TAU);
        c.stroke();

        c.strokeStyle = frozen ? '#6fe3ff' : (urgent ? '#ff5f87' : 'hsl(' + hue.toFixed(0) + ',92%,72%)');
        c.lineWidth = 2.8;
        c.lineCap = 'round';
        c.beginPath();
        c.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + TAU * frac);
        c.stroke();
        c.restore();
      }
    }

    function drawPowerUp(c, item, time) {
      const cx = (item.x + 0.5) * C;
      const cy = (item.y + 0.5) * C;
      const def = POWER_BY_ID[item.type];
      if (!def) return;
      const phase = item.x * 1.1 + item.y * 0.7;
      const bob = Math.sin(time * 0.004 + phase) * 2.4;

      c.save();
      c.translate(cx, cy + bob);

      // 柔光
      const halo = c.createRadialGradient(0, 0, 2, 0, 0, 25);
      halo.addColorStop(0, hexA(def.color, 0.42));
      halo.addColorStop(0.55, hexA(def.color, 0.18));
      halo.addColorStop(1, hexA(def.color, 0));
      c.fillStyle = halo;
      c.beginPath();
      c.arc(0, 0, 25, 0, TAU);
      c.fill();

      // 旋转的虚线环
      c.strokeStyle = hexA(def.color, 0.8);
      c.lineWidth = 1.5;
      c.setLineDash([3, 4]);
      c.lineDashOffset = -time * 0.012;
      c.beginPath();
      c.arc(0, 0, 15.3 + Math.sin(time * 0.003 + phase) * 1.0, 0, TAU);
      c.stroke();
      c.setLineDash([]);

      // 奶油小圆牌
      c.fillStyle = 'rgba(255,253,246,.94)';
      c.beginPath();
      c.arc(0, 0, 12.6, 0, TAU);
      c.fill();
      c.strokeStyle = hexA(def.color, 0.85);
      c.lineWidth = 1.7;
      c.stroke();

      const customPower = assets ? assets.getPowerUp(item.type) : null;
      if (customPower) {
        const pScale = (assets.config.scale && assets.config.scale.powerUp) || 1;
        assets.drawFit(c, customPower, 0, 0, 22 * pScale);
      } else {
        c.font = '17px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(def.icon, 0, 1.5);
      }

      // 小闪光
      c.globalAlpha = 0.55 + 0.35 * Math.sin(time * 0.006 + phase);
      c.fillStyle = '#fffdf2';
      drawStar(c, 12.5, -10.5, 2.1, 4, 0.4, time * 0.002);
      c.fill();
      c.globalAlpha = 1;
      c.restore();
    }

    // ------------------------------------------------------------------ 世界背景（网格、睡莲、小花、爪印）

    function drawLilyPadMotif(c, x, y, r, rot, alpha) {
      c.save();
      c.translate(x, y);
      c.rotate(rot);
      c.fillStyle = 'rgba(92,172,124,' + (0.17 * alpha) + ')';
      c.beginPath();
      c.ellipse(0, 0, r, r * 0.63, 0, 0, TAU);
      c.fill();
      c.strokeStyle = 'rgba(255,255,255,' + (0.20 * alpha) + ')';
      c.lineWidth = 1.2;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(r * 0.78, -r * 0.14);
      c.moveTo(0, 0);
      c.lineTo(r * 0.32, r * 0.45);
      c.stroke();
      c.restore();
    }

    function drawFlowerMotif(c, x, y, seed1, seed2, alpha) {
      c.save();
      c.translate(x, y);
      for (let j = 0; j < 3; j++) {
        const fx = (seed1 - 0.5) * 16 + (j - 1) * 8;
        const fy = (seed2 - 0.5) * 8 + Math.sin(j * 2.1 + seed1 * 5) * 5;
        const r = 2.2 + ((j * 7 + seed2 * 3) % 1) * 1.0;
        c.fillStyle = 'rgba(255,253,246,' + (0.50 * alpha) + ')';
        for (let k = 0; k < 5; k++) {
          const a = (k * TAU) / 5 + j;
          c.beginPath();
          c.arc(fx + Math.cos(a) * r, fy + Math.sin(a) * r, r * 0.8, 0, TAU);
          c.fill();
        }
        c.fillStyle = 'rgba(255,205,95,' + (0.58 * alpha) + ')';
        c.beginPath();
        c.arc(fx, fy, r * 0.62, 0, TAU);
        c.fill();
      }
      c.restore();
    }

    function drawGrassMotif(c, x, y, seed, alpha) {
      c.save();
      c.translate(x, y);
      c.strokeStyle = 'rgba(74,145,100,' + (0.20 * alpha) + ')';
      c.lineWidth = 1.8;
      c.lineCap = 'round';
      c.beginPath();
      for (let j = -2; j <= 2; j++) {
        const h = 9 + ((j + 2) * 3 + seed * 7) % 5;
        c.moveTo(j * 3.6, 5);
        c.quadraticCurveTo(j * 3.6 + j * 1.4, 0, j * 3.6 + j * 2.4 + Math.sin(seed * 9 + j) * 2, -h);
      }
      c.stroke();
      c.restore();
    }

    function drawPawMotif(c, x, y, rot, alpha) {
      c.save();
      c.translate(x, y);
      c.rotate(rot);
      c.fillStyle = 'rgba(70,130,94,' + (0.105 * alpha) + ')';
      c.beginPath();
      c.ellipse(0, 4.5, 7.5, 6.0, 0, 0, TAU);
      c.fill();
      c.beginPath();
      c.ellipse(-8, -3.2, 2.8, 3.6, -0.3, 0, TAU);
      c.ellipse(-3.2, -8, 2.7, 3.6, -0.1, 0, TAU);
      c.ellipse(3.2, -8, 2.7, 3.6, 0.1, 0, TAU);
      c.ellipse(8, -3.2, 2.8, 3.6, 0.3, 0, TAU);
      c.fill();
      c.restore();
    }

    // 远景轻视差层（0.28× 镜头移动）：增加水下光斑 / 云影 / 星云纵深感，不干扰前景网格对齐
    function drawParallaxBackdrop(c, time) {
      const t = time * 0.001;
      const w = vp.w, h = vp.h;
      const pxOff = -camera.x * 0.28;
      const pyOff = -camera.y * 0.28;
      const cell = 240;
      const c0x = Math.floor((-pxOff - 140) / cell);
      const c1x = Math.floor((-pxOff + w + 140) / cell);
      const c0y = Math.floor((-pyOff - 140) / cell);
      const c1y = Math.floor((-pyOff + h + 140) / cell);

      c.save();
      for (let cy = c0y; cy <= c1y; cy++) {
        for (let cx = c0x; cx <= c1x; cx++) {
          const r = Core.hash2(cx * 11 + 5, cy * 17 - 9);
          if (r > 0.62) continue;
          const r2 = Core.hash2(cx + 31, cy - 23);
          const r3 = Core.hash2(cx * 3 - 7, cy * 7 + 19);
          const sx = cx * cell + r2 * cell + pxOff + Math.sin(t * 0.35 + r * 9) * 14;
          const sy = cy * cell + r3 * cell + pyOff + Math.cos(t * 0.28 + r2 * 9) * 10;
          const rad = 70 + r * 95;

          const g = c.createRadialGradient(sx, sy, 4, sx, sy, rad);
          if (targetStageId === 'starlight') {
            const col = r2 < 0.33 ? '156,112,255' : (r2 < 0.66 ? '96,178,255' : '255,152,226');
            g.addColorStop(0, 'rgba(' + col + ',0.16)');
            g.addColorStop(1, 'rgba(' + col + ',0)');
          } else if (targetStageId === 'night') {
            const col = r2 < 0.5 ? '82,196,210' : '116,138,236';
            g.addColorStop(0, 'rgba(' + col + ',0.13)');
            g.addColorStop(1, 'rgba(' + col + ',0)');
          } else if (targetStageId === 'sunset') {
            const col = r2 < 0.5 ? '255,212,148' : '246,158,176';
            g.addColorStop(0, 'rgba(' + col + ',0.19)');
            g.addColorStop(1, 'rgba(' + col + ',0)');
          } else if (targetStageId === 'sunny') {
            g.addColorStop(0, 'rgba(255,255,255,0.22)');
            g.addColorStop(1, 'rgba(255,255,255,0)');
          } else {
            const col = r2 < 0.5 ? '255,252,218' : '152,224,208';
            g.addColorStop(0, 'rgba(' + col + ',0.20)');
            g.addColorStop(1, 'rgba(' + col + ',0)');
          }
          c.fillStyle = g;
          c.beginPath();
          c.arc(sx, sy, rad, 0, TAU);
          c.fill();
        }
      }
      c.restore();
    }

    function drawLotusLanternMotif(c, x, y, r, alpha) {
      c.save();
      c.translate(x, y);
      const glow = c.createRadialGradient(0, 0, 1, 0, 0, r * 2.2);
      glow.addColorStop(0, 'rgba(255,224,140,' + (0.28 * alpha) + ')');
      glow.addColorStop(1, 'rgba(255,224,140,0)');
      c.fillStyle = glow;
      c.beginPath();
      c.arc(0, 0, r * 2.2, 0, TAU);
      c.fill();

      const petalCol = targetStageId === 'night'
        ? 'rgba(255,210,226,' + (0.34 * alpha) + ')'
        : 'rgba(255,232,208,' + (0.42 * alpha) + ')';
      c.fillStyle = petalCol;
      for (let k = 0; k < 6; k++) {
        const a = (k * TAU) / 6;
        c.beginPath();
        c.ellipse(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.52, r * 0.28, a, 0, TAU);
        c.fill();
      }
      c.fillStyle = 'rgba(255,236,158,' + (0.68 * alpha) + ')';
      c.beginPath();
      c.arc(0, 0, r * 0.3, 0, TAU);
      c.fill();
      c.restore();
    }

    function drawConstellationMotif(c, x, y, seed1, seed2, alpha) {
      c.save();
      c.translate(x, y);
      const p1 = { x: -14 + seed1 * 6, y: -8 + seed2 * 6 };
      const p2 = { x: 2 + seed2 * 6, y: -12 + seed1 * 10 };
      const p3 = { x: 16 - seed1 * 4, y: 6 - seed2 * 6 };
      c.strokeStyle = 'rgba(224,206,255,' + (0.24 * alpha) + ')';
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(p1.x, p1.y);
      c.lineTo(p2.x, p2.y);
      c.lineTo(p3.x, p3.y);
      c.stroke();

      c.fillStyle = 'rgba(246,238,255,' + (0.46 * alpha) + ')';
      for (const [pt, sr] of [[p1, 2.4], [p2, 3.2], [p3, 2.2]]) {
        drawStar(c, pt.x, pt.y, sr, 4, 0.4, seed1 * 3);
        c.fill();
      }
      c.restore();
    }

    function drawMoonRippleMotif(c, x, y, r, alpha, time, seed) {
      c.save();
      c.translate(x, y);
      const isDark = targetStageId === 'night' || targetStageId === 'starlight';
      const strokeRgb = isDark ? '186,232,250' : (targetStageId === 'sunset' ? '255,244,228' : '255,255,255');
      // 柔和动态扩散涟漪（确定性相位，无需额外数组）
      const phase = time ? ((time * 0.00045 + (seed || 0) * 3.1) % 1) : 0.35;
      const rr = r * (0.55 + phase * 0.72);
      const fade = Math.sin(phase * Math.PI);
      c.strokeStyle = 'rgba(' + strokeRgb + ',' + ((isDark ? 0.28 : 0.44) * alpha * fade) + ')';
      c.lineWidth = 1.45;
      c.beginPath();
      c.ellipse(0, 0, rr, rr * 0.66, 0, 0, TAU);
      c.stroke();

      c.strokeStyle = 'rgba(' + strokeRgb + ',' + ((isDark ? 0.16 : 0.26) * alpha) + ')';
      c.lineWidth = 1.1;
      c.beginPath();
      c.ellipse(0, 0, r * 0.56, r * 0.37, 0, 0, TAU);
      c.stroke();
      c.restore();
    }

    // 柔和低对比水底鹅卵石组（无硬描边，不会与障碍物岩石混淆）
    function drawPebbleClusterMotif(c, x, y, seed, alpha) {
      const isDark = targetStageId === 'night' || targetStageId === 'starlight';
      const palette = isDark
        ? ['rgba(128,176,204,', 'rgba(108,144,186,', 'rgba(154,188,218,']
        : (targetStageId === 'sunset'
          ? ['rgba(232,172,154,', 'rgba(218,150,142,', 'rgba(248,202,176,']
          : (targetStageId === 'sunny'
            ? ['rgba(106,184,212,', 'rgba(134,202,226,', 'rgba(84,162,196,']
            : ['rgba(116,178,150,', 'rgba(142,196,168,', 'rgba(98,162,140,']));
      c.save();
      c.translate(x, y);
      c.rotate((seed - 0.5) * 1.4);
      const specs = [
        [-7, 2, 6.2, 4.4, 0.2],
        [4, -3, 4.8, 3.6, -0.4],
        [2, 5.5, 3.6, 2.8, 0.5],
      ];
      for (let i = 0; i < specs.length; i++) {
        const [ox, oy, rx, ry, rot] = specs[i];
        c.save();
        c.translate(ox, oy);
        c.rotate(rot);
        c.fillStyle = palette[i] + (0.20 * alpha) + ')';
        c.beginPath();
        c.ellipse(0, 0, rx, ry, 0, 0, TAU);
        c.fill();
        c.fillStyle = 'rgba(255,255,255,' + ((isDark ? 0.08 : 0.26) * alpha) + ')';
        c.beginPath();
        c.ellipse(-rx * 0.22, -ry * 0.24, rx * 0.42, ry * 0.28, 0, 0, TAU);
        c.fill();
        c.restore();
      }
      c.restore();
    }

    // 轻盈小水泡圈（增加水底通透感）
    function drawBubbleClusterMotif(c, x, y, seed, alpha, time) {
      const wobble = time ? Math.sin(time * 0.002 + seed * 10) * 1.4 : 0;
      c.save();
      c.translate(x + wobble, y);
      const col = targetStageId === 'sunset' ? '255,244,228' : '255,255,255';
      const dots = [[-5, -2, 3.6], [4, -5, 2.4], [2, 4, 2.9]];
      for (const [bx, by, br] of dots) {
        c.strokeStyle = 'rgba(' + col + ',' + (0.44 * alpha) + ')';
        c.lineWidth = 1.05;
        c.beginPath();
        c.arc(bx, by, br, 0, TAU);
        c.stroke();
        c.fillStyle = 'rgba(' + col + ',' + (0.55 * alpha) + ')';
        c.beginPath();
        c.arc(bx - br * 0.3, by - br * 0.3, br * 0.28, 0, TAU);
        c.fill();
      }
      c.restore();
    }

    // 水面碎光四角星（午后/清晨闪亮亮的水光感）
    function drawWaterGlintMotif(c, x, y, seed, alpha, time) {
      const tw = time ? (0.42 + 0.58 * Math.pow(0.5 + 0.5 * Math.sin(time * 0.0026 + seed * 17), 2)) : 0.8;
      const r = 4.2 + (seed * 3.8);
      c.save();
      c.translate(x, y);
      c.globalAlpha = tw * alpha * (targetStageId === 'sunny' ? 0.62 : 0.45);
      c.fillStyle = targetStageId === 'sunset' ? '#fff0c8' : (targetStageId === 'starlight' ? '#f2dcff' : '#ffffff');
      drawStar(c, 0, 0, r, 4, 0.32, seed * 2);
      c.fill();
      c.restore();
    }

    // 漂浮单瓣/双瓣樱花粉花瓣（晚霞/清晨/午后柔和点缀）
    function drawFloatingPetalsMotif(c, x, y, seed, alpha) {
      const col = targetStageId === 'sunset'
        ? 'rgba(255,196,204,' + (0.50 * alpha) + ')'
        : 'rgba(255,228,236,' + (0.52 * alpha) + ')';
      c.save();
      c.translate(x, y);
      c.fillStyle = col;
      for (let i = 0; i < 2; i++) {
        c.save();
        c.translate((i - 0.5) * 11, (i === 0 ? -3 : 3));
        c.rotate(seed * TAU + i * 1.4);
        c.beginPath();
        c.ellipse(0, 0, 4.6, 2.4, 0, 0, TAU);
        c.fill();
        c.restore();
      }
      c.restore();
    }

    // 大景柔和双片睡莲 + 小荷花地标（无描边、极柔透明度，不抢前景实体）
    function drawBigLilyCluster(c, x, y, seed, alpha, time) {
      const sway = time ? Math.sin(time * 0.0012 + seed * 9) * 0.035 : 0;
      const isDark = targetStageId === 'night' || targetStageId === 'starlight';
      const padCol = targetStageId === 'sunset'
        ? 'rgba(138,170,132,' + (0.20 * alpha) + ')'
        : (isDark
          ? 'rgba(58,128,124,' + (0.22 * alpha) + ')'
          : 'rgba(72,174,132,' + (0.20 * alpha) + ')');
      c.save();
      c.translate(x, y);
      c.rotate(seed * TAU + sway);
      // 主叶（带经典缺口）
      c.fillStyle = padCol;
      c.beginPath();
      c.moveTo(0, 0);
      c.arc(0, 0, 22, 0.25, TAU - 0.25);
      c.closePath();
      c.fill();
      c.strokeStyle = 'rgba(255,255,255,' + ((isDark ? 0.14 : 0.28) * alpha) + ')';
      c.lineWidth = 1.1;
      c.beginPath();
      c.moveTo(-2, 0); c.lineTo(-16, -6);
      c.moveTo(-2, 0); c.lineTo(-14, 9);
      c.moveTo(-2, 0); c.lineTo(6, -15);
      c.stroke();

      // 副小叶
      c.fillStyle = padCol;
      c.beginPath();
      c.moveTo(22, 12);
      c.arc(22, 12, 13, 1.4, TAU + 0.9);
      c.closePath();
      c.fill();

      // 柔和粉白小荷花
      c.save();
      c.translate(-6, -4);
      const bloomCol = targetStageId === 'sunny'
        ? 'rgba(255,230,238,' + (0.58 * alpha) + ')'
        : (targetStageId === 'sunset'
          ? 'rgba(255,214,200,' + (0.60 * alpha) + ')'
          : 'rgba(255,236,244,' + (0.56 * alpha) + ')');
      c.fillStyle = bloomCol;
      for (let k = 0; k < 6; k++) {
        const a = (k * TAU) / 6;
        c.beginPath();
        c.ellipse(Math.cos(a) * 5.2, Math.sin(a) * 5.2, 5.2, 2.7, a, 0, TAU);
        c.fill();
      }
      c.fillStyle = 'rgba(255,214,102,' + (0.68 * alpha) + ')';
      c.beginPath();
      c.arc(0, 0, 2.8, 0, TAU);
      c.fill();
      c.restore();
      c.restore();
    }

    // 淡柔水底小鱼剪影（慢游不扰眼，午后/清晨/晚霞增加生机）
    function drawSoftFishShadow(c, x, y, rot, alpha, time, seed) {
      const swim = time ? Math.sin(time * 0.0028 + seed * 12) * 3 : 0;
      const isDark = targetStageId === 'night' || targetStageId === 'starlight';
      c.save();
      c.translate(x + Math.cos(rot) * swim, y + Math.sin(rot) * swim);
      c.rotate(rot);
      c.fillStyle = targetStageId === 'sunset'
        ? 'rgba(242,148,128,' + (0.18 * alpha) + ')'
        : (targetStageId === 'sunny'
          ? 'rgba(42,138,176,' + (0.13 * alpha) + ')'
          : (isDark ? 'rgba(130,210,235,' + (0.11 * alpha) + ')' : 'rgba(54,138,112,' + (0.12 * alpha) + ')'));
      c.beginPath();
      c.ellipse(0, 0, 13, 4.6, 0, 0, TAU);
      c.fill();
      c.beginPath();
      c.moveTo(-11, 0);
      c.lineTo(-19, -5.5);
      c.lineTo(-16.5, 0);
      c.lineTo(-19, 5.5);
      c.closePath();
      c.fill();
      c.restore();
    }

    // 淡淡尖角新月倒影（夜塘 / 星空专属）
    function drawCrescentMotif(c, x, y, r, rot, alpha) {
      c.save();
      c.translate(x, y);
      c.rotate(rot);
      const col = targetStageId === 'starlight'
        ? 'rgba(236,220,255,' + (0.28 * alpha) + ')'
        : 'rgba(255,244,198,' + (0.28 * alpha) + ')';
      c.fillStyle = col;
      c.beginPath();
      c.arc(0, 0, r * 0.85, -Math.PI * 0.58, Math.PI * 0.58, false);
      c.quadraticCurveTo(r * 0.12, 0, Math.cos(-Math.PI * 0.58) * r * 0.85, Math.sin(-Math.PI * 0.58) * r * 0.85);
      c.closePath();
      c.fill();
      c.restore();
    }

    function drawSeaweedMotif(c, x, y, seed, alpha) {
      c.save();
      c.translate(x, y);
      c.strokeStyle = 'rgba(92,168,186,' + (0.24 * alpha) + ')';
      c.lineWidth = 1.8;
      c.lineCap = 'round';
      c.beginPath();
      for (let j = -1; j <= 1; j++) {
        const ox = j * 5.2;
        const h = 11 + ((j + 2) * 4 + seed * 5) % 6;
        c.moveTo(ox, 6);
        c.bezierCurveTo(ox - 4, 1, ox + 5, -h * 0.5, ox + (seed - 0.5) * 6, -h);
      }
      c.stroke();
      c.restore();
    }

    function drawKoiShadowMotif(c, x, y, rot, alpha) {
      c.save();
      c.translate(x, y);
      c.rotate(rot);
      c.fillStyle = 'rgba(242,148,128,' + (0.13 * alpha) + ')';
      c.beginPath();
      c.ellipse(0, 0, 12, 4.4, 0, 0, TAU);
      c.fill();
      c.beginPath();
      c.moveTo(-10, 0);
      c.lineTo(-17, -5);
      c.lineTo(-15, 0);
      c.lineTo(-17, 5);
      c.closePath();
      c.fill();
      c.restore();
    }

    function drawWorldBackground(c, view, time) {
      const left = view.cx - view.w / (2 * view.zoom);
      const right = view.cx + view.w / (2 * view.zoom);
      const top = view.cy - view.h / (2 * view.zoom);
      const bottom = view.cy + view.h / (2 * view.zoom);

      const xStart = Math.floor(left / C) - 1;
      const xEnd = Math.floor(right / C) + 1;
      const yStart = Math.floor(top / C) - 1;
      const yEnd = Math.floor(bottom / C) + 1;

      // 柔和的棋盘底色（随阶段平滑变色）
      const tileA = rgbaStr(curPalette.tileA);
      const tileB = rgbaStr(curPalette.tileB);
      for (let y = yStart; y <= yEnd; y++) {
        for (let x = xStart; x <= xEnd; x++) {
          c.fillStyle = ((x + y) & 1) === 0 ? tileA : tileB;
          c.fillRect(x * C, y * C, C, C);
        }
      }

      const mAlpha = curPalette.motifAlpha;

      // 1) 6×6 大景柔和地标层（双片睡莲荷花 / 大星座 / 大莲灯 / 鹅卵石浅滩），营造绘本层次
      const bigChunk = 6;
      const bx0 = Math.floor(left / (C * bigChunk)) - 1;
      const bx1 = Math.floor(right / (C * bigChunk)) + 1;
      const by0 = Math.floor(top / (C * bigChunk)) - 1;
      const by1 = Math.floor(bottom / (C * bigChunk)) + 1;
      for (let cy = by0; cy <= by1; cy++) {
        for (let cx = bx0; cx <= bx1; cx++) {
          const br = Core.hash2(cx * 13 - 7, cy * 7 + 23);
          if (br > 0.56) continue;
          const b2 = Core.hash2(cx + 59, cy - 31);
          const b3 = Core.hash2(cx - 19, cy + 43);
          const px = (cx * bigChunk + 1.5 + b2 * 3) * C;
          const py = (cy * bigChunk + 1.5 + b3 * 3) * C;
          if (targetStageId === 'starlight') {
            if (b2 < 0.55) drawConstellationMotif(c, px, py, b2, b3, mAlpha * 1.15);
            else drawCrescentMotif(c, px, py, 16 + b3 * 4, (b2 - 0.5) * 1.2, mAlpha);
          } else if (targetStageId === 'night') {
            if (b2 < 0.6) drawLotusLanternMotif(c, px, py, 13 + b3 * 4, mAlpha * 0.95);
            else drawBigLilyCluster(c, px, py, b3, mAlpha * 0.9, time);
          } else if (targetStageId === 'sunset') {
            if (b2 < 0.5) drawBigLilyCluster(c, px, py, b3, mAlpha * 0.85, time);
            else drawSoftFishShadow(c, px, py, b3 * TAU, mAlpha * 1.25, time, b2);
          } else {
            if (b2 < 0.62) drawBigLilyCluster(c, px, py, b3, mAlpha, time);
            else drawPebbleClusterMotif(c, px, py, b3, mAlpha * 1.15);
          }
        }
      }

      // 2) 3×3 格一组的阶段专属确定性小装饰（密度显著提升，丰富又不抢前景实体）
      const chunk = 3;
      const cx0 = Math.floor(left / (C * chunk)) - 1;
      const cx1 = Math.floor(right / (C * chunk)) + 1;
      const cy0 = Math.floor(top / (C * chunk)) - 1;
      const cy1 = Math.floor(bottom / (C * chunk)) + 1;
      for (let cy = cy0; cy <= cy1; cy++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          const r = Core.hash2(cx * 3 + 17, cy * 5 - 11);
          if (r > 0.78) continue;
          const r2 = Core.hash2(cx - 41, cy + 29);
          const r3 = Core.hash2(cx + 7, cy + 13);
          const gx = cx * chunk + Math.floor(r2 * chunk);
          const gy = cy * chunk + Math.floor(r3 * chunk);
          const px = (gx + 0.5) * C + (r3 - 0.5) * 12;
          const py = (gy + 0.5) * C + (r2 - 0.5) * 12;
          const kind = Math.floor(Core.hash2(cx + 91, cy - 53) * 8);
          if (targetStageId === 'starlight') {
            if (kind === 0) drawConstellationMotif(c, px, py, r2, r3, mAlpha);
            else if (kind === 1 || kind === 2) {
              c.save();
              c.fillStyle = kind === 1 ? 'rgba(244,228,255,' + (0.42 * mAlpha) + ')' : 'rgba(184,234,255,' + (0.40 * mAlpha) + ')';
              drawStar(c, px, py, 4.5 + r2 * 4, 4, 0.36, r3 * TAU);
              c.fill();
              c.restore();
            } else if (kind === 3 || kind === 4) drawMoonRippleMotif(c, px, py, 12 + r2 * 7, mAlpha * 0.85, time, r3);
            else if (kind === 5) drawBubbleClusterMotif(c, px, py, r3, mAlpha * 0.72, time);
            else if (kind === 6) drawWaterGlintMotif(c, px, py, r2, mAlpha, time);
            else drawPawMotif(c, px, py, (r3 - 0.5) * 0.9, mAlpha * 0.55);
          } else if (targetStageId === 'night') {
            if (kind === 0) drawLotusLanternMotif(c, px, py, 8 + r2 * 3, mAlpha);
            else if (kind === 1 || kind === 2) drawSeaweedMotif(c, px, py, r3, mAlpha * 1.15);
            else if (kind === 3 || kind === 4) drawMoonRippleMotif(c, px, py, 12 + r2 * 8, mAlpha, time, r3);
            else if (kind === 5) drawPebbleClusterMotif(c, px, py, r2, mAlpha * 0.9);
            else if (kind === 6) drawWaterGlintMotif(c, px, py, r3, mAlpha * 0.85, time);
            else drawPawMotif(c, px, py, (r3 - 0.5) * 0.9, mAlpha * 0.52);
          } else if (targetStageId === 'sunset') {
            if (kind === 0) drawLotusLanternMotif(c, px, py, 7.5 + r2 * 2.5, mAlpha);
            else if (kind === 1) drawSoftFishShadow(c, px, py, r3 * TAU, mAlpha, time, r2);
            else if (kind === 2) drawLilyPadMotif(c, px, py, 11 + r2 * 6, r3 * TAU, mAlpha * 0.85);
            else if (kind === 3 || kind === 4) drawFloatingPetalsMotif(c, px, py, r2, mAlpha);
            else if (kind === 5) drawMoonRippleMotif(c, px, py, 12 + r2 * 8, mAlpha * 0.95, time, r3);
            else if (kind === 6) drawWaterGlintMotif(c, px, py, r3, mAlpha, time);
            else drawPawMotif(c, px, py, (r3 - 0.5) * 0.9, mAlpha * 0.72);
          } else if (targetStageId === 'sunny') {
            if (kind === 0) drawLilyPadMotif(c, px, py, 12 + r2 * 6, r3 * TAU, mAlpha * 1.05);
            else if (kind === 1 || kind === 2) drawMoonRippleMotif(c, px, py, 13 + r2 * 8, mAlpha, time, r3);
            else if (kind === 3) drawFlowerMotif(c, px, py, r2, r3, mAlpha * 0.95);
            else if (kind === 4) drawWaterGlintMotif(c, px, py, r2, mAlpha * 1.15, time);
            else if (kind === 5) drawBubbleClusterMotif(c, px, py, r3, mAlpha * 0.95, time);
            else if (kind === 6) drawPebbleClusterMotif(c, px, py, r2, mAlpha);
            else drawSoftFishShadow(c, px, py, r3 * TAU, mAlpha * 0.95, time, r2);
          } else {
            if (kind === 0) drawLilyPadMotif(c, px, py, 12 + r2 * 7, r3 * TAU, mAlpha * 1.05);
            else if (kind === 1) drawFlowerMotif(c, px, py, r2, r3, mAlpha);
            else if (kind === 2) drawGrassMotif(c, px, py, r3, mAlpha * 1.15);
            else if (kind === 3) drawPebbleClusterMotif(c, px, py, r2, mAlpha);
            else if (kind === 4) drawMoonRippleMotif(c, px, py, 12 + r2 * 7, mAlpha * 0.9, time, r3);
            else if (kind === 5) drawBubbleClusterMotif(c, px, py, r3, mAlpha * 0.85, time);
            else if (kind === 6) drawFloatingPetalsMotif(c, px, py, r2, mAlpha * 0.82);
            else drawPawMotif(c, px, py, (r3 - 0.5) * 0.9, mAlpha * 0.85);
          }
        }
      }

      // 网格辅助线：细线对齐每格 + 每 5 格微微加粗（像手账方格本，转弯数格更直观）
      if (settings.grid) {
        c.strokeStyle = rgbaStr(curPalette.grid);
        c.lineWidth = Math.max(0.7, 0.9 / view.zoom);
        c.beginPath();
        for (let x = xStart; x <= xEnd + 1; x++) {
          if (x % 5 === 0) continue;
          c.moveTo(x * C, yStart * C);
          c.lineTo(x * C, (yEnd + 1) * C);
        }
        for (let y = yStart; y <= yEnd + 1; y++) {
          if (y % 5 === 0) continue;
          c.moveTo(xStart * C, y * C);
          c.lineTo((xEnd + 1) * C, y * C);
        }
        c.stroke();

        c.strokeStyle = rgbaStr(curPalette.gridMajor);
        c.lineWidth = Math.max(1.0, 1.25 / view.zoom);
        c.beginPath();
        for (let x = xStart; x <= xEnd + 1; x++) {
          if (x % 5 !== 0) continue;
          c.moveTo(x * C, yStart * C);
          c.lineTo(x * C, (yEnd + 1) * C);
        }
        for (let y = yStart; y <= yEnd + 1; y++) {
          if (y % 5 !== 0) continue;
          c.moveTo(xStart * C, y * C);
          c.lineTo((xEnd + 1) * C, y * C);
        }
        c.stroke();

        // 5×5 交叉点轻轻点一个小圆点
        c.fillStyle = rgbaStr(curPalette.gridMajor);
        const dotR = Math.max(1.2, 1.5 / view.zoom);
        for (let x = Math.ceil(xStart / 5) * 5; x <= xEnd + 1; x += 5) {
          for (let y = Math.ceil(yStart / 5) * 5; y <= yEnd + 1; y += 5) {
            c.beginPath();
            c.arc(x * C, y * C, dotR, 0, TAU);
            c.fill();
          }
        }
      }
    }

    function drawStageAmbient(c, time) {
      const t = time * 0.001;
      const w = vp.w, h = vp.h;
      c.save();
      if (targetStageId === 'morning') {
        // 清晨柔光小气泡与浅涟漪
        c.strokeStyle = 'rgba(255,255,255,.32)';
        c.lineWidth = 1.2;
        for (let i = 0; i < 4; i++) {
          const p = (t * 0.16 + i * 0.25) % 1;
          const x = ((i * 293 + 120) % Math.max(1, w));
          const y = ((i * 197 + 110) % Math.max(1, h));
          c.globalAlpha = (1 - p) * 0.34;
          c.beginPath();
          c.ellipse(x, y, 10 + p * 36, 7 + p * 24, 0, 0, TAU);
          c.stroke();
        }
        for (let i = 0; i < 8; i++) {
          const bx = ((i * 167 + 70) % Math.max(1, w));
          const by = h - (((t * (14 + (i % 3) * 5) + i * 97) % Math.max(1, h + 40)) - 20);
          c.globalAlpha = 0.26;
          c.fillStyle = '#ffffff';
          c.beginPath();
          c.arc(bx + Math.sin(t * 1.3 + i) * 10, by, 1.8 + (i % 3) * 0.9, 0, TAU);
          c.fill();
        }
      } else if (targetStageId === 'sunny') {
        // 阳光水波圈 + 轻盈小泡泡
        c.strokeStyle = 'rgba(255,255,255,.26)';
        c.lineWidth = 1.5;
        for (let i = 0; i < 6; i++) {
          const p = (t * 0.22 + i * 0.17) % 1;
          const x = ((i * 197 + 90) % Math.max(1, w));
          const y = ((i * 131 + 70) % Math.max(1, h));
          c.globalAlpha = (1 - p) * 0.38;
          c.beginPath();
          c.ellipse(x, y, 12 + p * 48, 8 + p * 32, 0, 0, TAU);
          c.stroke();
        }
      } else if (targetStageId === 'sunset') {
        // 晚霞碎金反光 + 飘落花瓣
        c.fillStyle = 'rgba(255,240,186,.35)';
        for (let i = 0; i < 10; i++) {
          const gx = ((i * 151 + 40) % Math.max(1, w));
          const gy = ((i * 103 + 60) % Math.max(1, h));
          const tw = 0.2 + 0.8 * Math.pow(0.5 + 0.5 * Math.sin(t * 1.4 + i * 1.7), 2);
          c.globalAlpha = tw * 0.4;
          c.beginPath();
          c.ellipse(gx, gy, 10 + (i % 3) * 6, 1.8, 0, 0, TAU);
          c.fill();
        }
        c.globalAlpha = 1;
        for (let i = 0; i < 14; i++) {
          const speed = 16 + (i % 4) * 5;
          const x = ((i * 173 + t * speed + Math.sin(t * 0.8 + i) * 26) % (w + 40)) - 20;
          const y = ((i * 97 + t * (speed * 0.65)) % (h + 40)) - 20;
          c.save();
          c.translate(x, y);
          c.rotate(t * 0.7 + i);
          c.fillStyle = i % 2 ? 'rgba(255,198,205,.52)' : 'rgba(255,222,168,.48)';
          c.beginPath();
          c.ellipse(0, 0, 5.5, 2.8, 0, 0, TAU);
          c.fill();
          c.restore();
        }
      } else if (targetStageId === 'night') {
        // 萤火虫微光（带柔和呼吸光晕）
        for (let i = 0; i < 18; i++) {
          const bx = ((i * 211 + 50) % Math.max(1, w));
          const by = ((i * 149 + 60) % Math.max(1, h));
          const x = bx + Math.sin(t * (0.45 + (i % 3) * 0.14) + i) * 30;
          const y = by + Math.cos(t * (0.38 + (i % 4) * 0.1) + i * 1.7) * 24;
          const glow = 0.25 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * 1.8 + i * 2.1), 2);
          const g = c.createRadialGradient(x, y, 0, x, y, 18);
          g.addColorStop(0, 'rgba(255,244,160,' + (glow * 0.85).toFixed(3) + ')');
          g.addColorStop(0.4, 'rgba(178,242,162,' + (glow * 0.35).toFixed(3) + ')');
          g.addColorStop(1, 'rgba(178,242,162,0)');
          c.fillStyle = g;
          c.beginPath();
          c.arc(x, y, 18, 0, TAU);
          c.fill();
        }
      } else if (targetStageId === 'starlight') {
        // 星空闪烁 + 偶尔划过的流星
        for (let i = 0; i < 28; i++) {
          const x = ((i * 193 + 37) % Math.max(1, w));
          const y = ((i * 127 + 29) % Math.max(1, h));
          const tw = 0.18 + 0.72 * Math.pow(0.5 + 0.5 * Math.sin(t * 1.6 + i * 1.9), 2);
          c.globalAlpha = tw;
          c.fillStyle = i % 3 === 0 ? '#ffe7a8' : (i % 3 === 1 ? '#e2c9ff' : '#d6f0ff');
          drawStar(c, x, y, 2.0 + (i % 3) * 1.4, 4, 0.4, t * 0.25 + i);
          c.fill();
        }
        const shootPhase = (t * 0.18) % 1;
        if (shootPhase < 0.22) {
          const p = shootPhase / 0.22;
          const sx = w * (0.18 + p * 0.42);
          const sy = h * (0.12 + p * 0.24);
          const tx = sx - 76;
          const ty = sy - 44;
          const sg = c.createLinearGradient(sx, sy, tx, ty);
          sg.addColorStop(0, 'rgba(255,248,255,' + ((1 - p) * 0.75).toFixed(3) + ')');
          sg.addColorStop(1, 'rgba(180,156,255,0)');
          c.globalAlpha = 1;
          c.strokeStyle = sg;
          c.lineWidth = 2.2;
          c.lineCap = 'round';
          c.beginPath();
          c.moveTo(sx, sy);
          c.lineTo(tx, ty);
          c.stroke();
        }
      }
      c.restore();
    }

    function drawScreenBackdrop(c, time) {
      const g = c.createLinearGradient(0, 0, vp.w, vp.h);
      g.addColorStop(0, rgbStr(curPalette.bg0));
      g.addColorStop(0.45, rgbStr(curPalette.bg1));
      g.addColorStop(1, rgbStr(curPalette.bg2));
      c.fillStyle = g;
      c.fillRect(0, 0, vp.w, vp.h);

      const rg = c.createRadialGradient(vp.w * 0.78, vp.h * 0.1, 0, vp.w * 0.78, vp.h * 0.1, Math.max(vp.w, vp.h) * 0.58);
      rg.addColorStop(0, rgbaStr(curPalette.sun));
      rg.addColorStop(0.5, rgbaStr([curPalette.sun[0], curPalette.sun[1], curPalette.sun[2], curPalette.sun[3] * 0.32]));
      rg.addColorStop(1, rgbaStr([curPalette.sun[0], curPalette.sun[1], curPalette.sun[2], 0]));
      c.fillStyle = rg;
      c.fillRect(0, 0, vp.w, vp.h);

      const rg2 = c.createRadialGradient(vp.w * 0.08, vp.h * 0.95, 0, vp.w * 0.08, vp.h * 0.95, Math.max(vp.w, vp.h) * 0.55);
      rg2.addColorStop(0, rgbaStr(curPalette.glow));
      rg2.addColorStop(1, rgbaStr([curPalette.glow[0], curPalette.glow[1], curPalette.glow[2], 0]));
      c.fillStyle = rg2;
      c.fillRect(0, 0, vp.w, vp.h);

      drawParallaxBackdrop(c, time);
      drawStageAmbient(c, time);
    }

    // ------------------------------------------------------------------ 猫猫身体（管状描边；只画屏幕内可见的段）

    const BODY_W = 22.5;

    function cellCenter(cell) {
      return { x: (cell.x + 0.5) * C, y: (cell.y + 0.5) * C };
    }

    function drawShieldRing(c, x, y, remaining, time) {
      const fade = remaining <= 5 ? 0.62 + 0.33 * Math.sin(time * 0.025) : 1;
      const r = 30.5 + Math.sin(time * 0.005) * 1.6;
      c.save();
      c.globalAlpha = clamp(fade, 0.2, 1);
      const glow = c.createRadialGradient(x, y, r - 8, x, y, r + 9);
      glow.addColorStop(0, 'rgba(255,201,80,0)');
      glow.addColorStop(0.68, 'rgba(255,201,80,.24)');
      glow.addColorStop(1, 'rgba(255,201,80,0)');
      c.fillStyle = glow;
      c.beginPath();
      c.arc(x, y, r + 9, 0, TAU);
      c.fill();

      c.translate(x, y);
      c.rotate(time * 0.0012);
      c.strokeStyle = '#ffb938';
      c.lineWidth = 3;
      c.lineCap = 'round';
      c.setLineDash([10, 8]);
      c.beginPath();
      c.arc(0, 0, r, 0, TAU);
      c.stroke();
      c.setLineDash([]);
      c.fillStyle = '#fff0b0';
      for (let k = 0; k < 3; k++) {
        const a = k * (TAU / 3);
        drawStar(c, Math.cos(a) * r, Math.sin(a) * r, 4, 4, 0.45, a);
        c.fill();
      }
      c.restore();
    }

    // 顺滑记录猫头朝向（按最短角度插值，转弯时头部会自然跟着摆向行进方向）
    let visualHeadAngle = null;
    function updateHeadAngle(dir, dtHint) {
      const offset = (assets && assets.config.cat && assets.config.cat.headAngleOffset) || 0;
      const target = Math.atan2(dir.y, dir.x) + offset;
      if (visualHeadAngle === null) {
        visualHeadAngle = target;
        return visualHeadAngle;
      }
      const diff = ((target - visualHeadAngle + Math.PI) % TAU + TAU) % TAU - Math.PI;
      const k = dtHint || 0.28;
      if (Math.abs(diff) < 0.005) visualHeadAngle = target;
      else visualHeadAngle += diff * k;
      return visualHeadAngle;
    }

    // 可爱小猫脚（前爪带星芒猫猫专属紫袖白边；后脚圆润带肉垫线，随移动交替小踏步）
    function drawCatPaw(c, x, y, ang, skin, side, isFront, stride) {
      c.save();
      c.translate(x, y);
      c.rotate(ang);
      c.translate(stride, side * 1.4);

      c.fillStyle = 'rgba(22,72,53,.14)';
      c.beginPath();
      c.ellipse(0.5, side * 4.5 + 2.5, 6.2, 4.4, 0, 0, TAU);
      c.fill();

      if (isFront && skin.cuff) {
        c.fillStyle = skin.cuff;
        c.strokeStyle = skin.pawOutline || skin.outline;
        c.lineWidth = 1.7;
        c.beginPath();
        c.ellipse(0, side * 2.8, 5.8, 4.6, 0, 0, TAU);
        c.fill();
        c.stroke();

        c.fillStyle = skin.frill || '#ffffff';
        c.beginPath();
        c.ellipse(0, side * 5.2, 6.1, 2.6, 0, 0, TAU);
        c.fill();
        c.strokeStyle = skin.pawOutline || skin.outline;
        c.lineWidth = 1.2;
        c.stroke();
      }

      const py = isFront && skin.cuff ? side * 8.2 : side * 5.2;
      const rx = isFront ? 5.9 : 5.6;
      const ry = isFront ? 5.4 : 6.0;
      c.fillStyle = skin.paw || '#fff9f5';
      c.strokeStyle = skin.pawOutline || skin.outline;
      c.lineWidth = 1.9;
      c.beginPath();
      c.ellipse(0.4, py, rx, ry, 0, 0, TAU);
      c.fill();
      c.stroke();

      c.fillStyle = skin.pawPad || '#f2a8c8';
      c.globalAlpha = 0.72;
      c.beginPath();
      c.ellipse(1.1, py + side * 1.3, 2.3, 1.7, 0, 0, TAU);
      c.fill();
      c.globalAlpha = 1;

      c.strokeStyle = skin.pawOutline || skin.outline;
      c.lineWidth = 1.15;
      c.lineCap = 'round';
      const tipY = py + side * (ry - 2.6);
      c.beginPath();
      c.moveTo(-1.3, tipY - side * 1.5);
      c.lineTo(-1.3, tipY + side * 1.6);
      c.moveTo(2.0, tipY - side * 1.5);
      c.lineTo(2.0, tipY + side * 1.6);
      c.stroke();

      c.restore();
    }

    function drawPawPair(c, pt, fwdX, fwdY, halfBodyW, skin, isFront, phase) {
      const len = Math.hypot(fwdX, fwdY) || 1;
      const tx = fwdX / len, ty = fwdY / len;
      const nx = -ty, ny = tx;
      const ang = Math.atan2(ty, tx);
      const amp = isFront ? 4.2 : 3.8;
      const off = Math.sin(phase) * amp;
      const baseOff = halfBodyW - 2.6;
      drawCatPaw(c, pt.x + nx * baseOff, pt.y + ny * baseOff, ang, skin, 1, isFront, off);
      drawCatPaw(c, pt.x - nx * baseOff, pt.y - ny * baseOff, ang, skin, -1, isFront, -off);
    }

    // 白龙小翅膀：修正为骨脊朝前（+X）、翅尖向后展开（-X），随时间轻轻扇动
    function drawSpriteWings(c, pt, fwdX, fwdY, wingImg, halfBodyW, time) {
      if (!wingImg) return;
      const ang = Math.atan2(fwdY, fwdX);
      const flap = Math.sin(time * 0.0085) * 0.14;
      const iw = wingImg.naturalWidth || 114;
      const ih = wingImg.naturalHeight || 128;
      const wDraw = 28;
      const hDraw = wDraw * (ih / iw);
      for (const side of [-1, 1]) {
        c.save();
        c.translate(pt.x, pt.y);
        c.rotate(ang);
        c.translate(0, side * (halfBodyW - 1));
        c.scale(1, -side);
        c.rotate(Math.PI / 2 + flap);
        c.drawImage(wingImg, -wDraw * 0.86, -hDraw * 0.98, wDraw, hDraw);
        c.restore();
      }
    }

    // 颜色线性插值（用于尾巴沿路径从身体色平滑过渡到尾尖色）
    function lerpHexColor(a, b, t) {
      const k = clamp(t, 0, 1);
      const pa = parseInt(a.slice(1), 16);
      const pb = parseInt(b.slice(1), 16);
      const ar = (pa >> 16) & 255, ag = (pa >> 8) & 255, ab = pa & 255;
      const br = (pb >> 16) & 255, bg = (pb >> 8) & 255, bb = pb & 255;
      const r = Math.round(ar + (br - ar) * k);
      const g = Math.round(ag + (bg - ag) * k);
      const bl = Math.round(ab + (bb - ab) * k);
      return 'rgb(' + r + ',' + g + ',' + bl + ')';
    }

    function samplePaletteStops(stops, u) {
      const t = clamp(u, 0, 1);
      for (let i = 0; i < stops.length - 1; i++) {
        const a = stops[i], b = stops[i + 1];
        if (t <= b[0]) {
          const lt = (t - a[0]) / Math.max(1e-6, b[0] - a[0]);
          return lerpHexColor(a[1], b[1], lt);
        }
      }
      return stops[stops.length - 1][1];
    }

    function polylineLength(pts) {
      let sum = 0;
      for (let i = 1; i < pts.length; i++) sum += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      return sum;
    }

    // 把整条折线按距末尾的弧长拆成「身体段」与「尾巴段」（tailLen 像素），保证不额外外挂尾巴
    function splitBodyAndTail(pts, tailLen) {
      const n = pts.length;
      if (n < 2) return { bodyPts: pts.slice(), tailPts: [], tailBase: pts[0] || { x: 0, y: 0 }, totalLen: 0 };
      const segLens = [];
      let total = 0;
      for (let i = 0; i < n - 1; i++) {
        const d = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
        segLens.push(d);
        total += d;
      }
      const effTail = clamp(tailLen, 0, Math.max(0, total - 1));
      if (effTail < 2) {
        return { bodyPts: pts.slice(), tailPts: [], tailBase: pts[n - 1], totalLen: total };
      }

      let rem = effTail;
      let splitIdx = n - 2;
      let basePt = { x: pts[0].x, y: pts[0].y };
      const tailRev = [{ x: pts[n - 1].x, y: pts[n - 1].y }];
      for (let i = n - 2; i >= 0; i--) {
        const d = segLens[i];
        if (d < 1e-6) continue;
        if (rem <= d) {
          const t = rem / d;
          basePt = {
            x: pts[i + 1].x + (pts[i].x - pts[i + 1].x) * t,
            y: pts[i + 1].y + (pts[i].y - pts[i + 1].y) * t,
          };
          tailRev.push(basePt);
          splitIdx = i;
          break;
        }
        rem -= d;
        tailRev.push({ x: pts[i].x, y: pts[i].y });
        basePt = { x: pts[i].x, y: pts[i].y };
        splitIdx = i;
      }
      const bodyPts = pts.slice(0, splitIdx + 1);
      const lastB = bodyPts[bodyPts.length - 1];
      if (!lastB || Math.hypot(lastB.x - basePt.x, lastB.y - basePt.y) > 0.2) bodyPts.push(basePt);
      const tailPts = tailRev.reverse();
      return { bodyPts: bodyPts, tailPts: tailPts, tailBase: basePt, totalLen: total };
    }

    // 重采样并轻微平滑尾巴中心线（锁定 u=0 根节点与身体切线顺滑衔接，转弯时尾巴更柔和）
    function resampleTailSamples(tailPts, count, time, swayAmp) {
      const n = tailPts.length;
      if (n < 2) return [];
      const cum = [0];
      for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(tailPts[i].x - tailPts[i - 1].x, tailPts[i].y - tailPts[i - 1].y));
      const total = cum[n - 1];
      if (total < 1e-3) return [];

      const pts = [];
      let seg = 0;
      for (let k = 0; k <= count; k++) {
        const u = k / count;
        const target = u * total;
        while (seg < n - 2 && cum[seg + 1] < target) seg++;
        const d = Math.max(1e-6, cum[seg + 1] - cum[seg]);
        const t = clamp((target - cum[seg]) / d, 0, 1);
        pts.push({
          x: tailPts[seg].x + (tailPts[seg + 1].x - tailPts[seg].x) * t,
          y: tailPts[seg].y + (tailPts[seg + 1].y - tailPts[seg].y) * t,
          u: u,
        });
      }

      // 仅在启用摇摆时轻量平滑内点；静止贴色模式下保持与身体管体中心线 100% 重合
      if (swayAmp) {
        for (let pass = 0; pass < 3; pass++) {
          const prev = pts.map((p) => ({ x: p.x, y: p.y }));
          for (let k = 1; k < count; k++) {
            const w = k <= 1 ? 0.3 : 0.45;
            pts[k].x = prev[k].x * (1 - w) + (prev[k - 1].x + prev[k + 1].x) * 0.5 * w;
            pts[k].y = prev[k].y * (1 - w) + (prev[k - 1].y + prev[k + 1].y) * 0.5 * w;
          }
        }
      }

      // 计算切线与法线，并加上轻微的尾尖摇摆（u=0 根部完全不动）
      const out = [];
      const phase = time * 0.0072;
      for (let k = 0; k <= count; k++) {
        const a = pts[Math.max(0, k - 1)];
        const b = pts[Math.min(count, k + 1)];
        const dx = b.x - a.x, dy = b.y - a.y;
        const dl = Math.hypot(dx, dy) || 1;
        const tx = dx / dl, ty = dy / dl;
        const nx = -ty, ny = tx;
        const u = pts[k].u;
        const sway = swayAmp ? Math.sin(phase - u * 1.4) * swayAmp * (u * u) : 0;
        out.push({ x: pts[k].x + nx * sway, y: pts[k].y + ny * sway, tx: tx, ty: ty, nx: nx, ny: ny, u: u });
      }
      // 摇摆后重新微调法线，保证尾尖边缘垂直平滑
      for (let k = 0; k <= count; k++) {
        const a = out[Math.max(0, k - 1)];
        const b = out[Math.min(count, k + 1)];
        const dx = b.x - a.x, dy = b.y - a.y;
        const dl = Math.hypot(dx, dy) || 1;
        out[k].tx = dx / dl;
        out[k].ty = dy / dl;
        out[k].nx = -out[k].ty;
        out[k].ny = out[k].tx;
      }
      return out;
    }

    // 整合式长长猫身体：利落深色描边 + 两侧身体色条 + 宽润奶白大肚皮
    function drawCatBodyAndTail(c, bodyPts, tailPts, skin, tileH) {
      const fullPts = [];
      for (let i = 0; i < bodyPts.length; i++) fullPts.push(bodyPts[i]);
      if (tailPts && tailPts.length >= 2) {
        for (let i = (bodyPts.length >= 1 ? 1 : 0); i < tailPts.length; i++) fullPts.push(tailPts[i]);
      }
      if (fullPts.length < 2) return;

      const isStar = skin.id === 'starcat';
      const outerStroke = tileH * 0.088;
      const innerW = tileH - outerStroke * 2;
      const bellyRatio = isStar ? 0.62 : 0.78;

      const tracePts = (arr) => {
        c.beginPath();
        c.moveTo(arr[0].x, arr[0].y);
        for (let i = 1; i < arr.length; i++) c.lineTo(arr[i].x, arr[i].y);
      };

      c.save();
      c.lineCap = 'round';
      c.lineJoin = 'round';

      // 1) 柔和投影
      c.save();
      c.translate(3, 6.5);
      c.strokeStyle = 'rgba(22,72,53,.12)';
      c.lineWidth = tileH + 1;
      tracePts(fullPts);
      c.stroke();
      c.restore();

      // 2) 外轮廓
      c.strokeStyle = skin.outline;
      c.lineWidth = tileH;
      tracePts(fullPts);
      c.stroke();

      // 3) 身体主色底（两侧深紫/浅银紫边条）
      c.strokeStyle = skin.body;
      c.lineWidth = innerW;
      tracePts(fullPts);
      c.stroke();

      // 4) 宽润奶白大肚皮（直通尾端后脚）
      c.strokeStyle = skin.belly;
      c.lineWidth = tileH * bellyRatio;
      tracePts(fullPts);
      c.stroke();

      c.restore();
    }

    // 紧贴正立猫头下巴两侧的一对软萌小前爪（连肩小臂无缝接入身体，柔和细描边，绝不浮空）
    function drawChinPaws(c, hx, hy, skin, tileH, stepPhase) {
      const pawOutline = skin.pawOutline || skin.outline;
      const bob = Math.sin(stepPhase || 0) * 0.45;
      const customHead = assets ? assets.getCatHead(skin && skin.id, false) : null;
      const isStar = skin.id === 'starcat';
      let chinOffset = tileH * 0.56;
      if (customHead && customHead.naturalWidth && customHead.naturalHeight) {
        const headScale = (assets.config.scale && assets.config.scale.catHead) || 1;
        const fitTarget = 50 * headScale;
        const drawH = (customHead.naturalHeight / Math.max(customHead.naturalWidth, customHead.naturalHeight)) * fitTarget;
        // 紧贴下巴弧线两侧（稍微下留出完整萌嘴与小蝴蝶结）
        chinOffset = drawH * (isStar ? 0.365 : 0.39);
      }
      const spread = tileH * (isStar ? 0.25 : 0.24);
      const py = hy + chinOffset + bob;
      const rx = tileH * 0.165;
      const ry = tileH * 0.145;
      const lw = Math.max(1.25, tileH * 0.048);

      c.save();
      c.lineJoin = 'round';
      c.lineCap = 'round';

      // 1) 短小连肩臂：向上无缝埋进下巴/领结后方，避免手掌悬空
      for (const side of [-1, 1]) {
        const px = hx + side * spread;
        const pBob = side > 0 ? bob * 0.3 : -bob * 0.3;
        c.fillStyle = skin.body;
        c.strokeStyle = pawOutline;
        c.lineWidth = lw;
        c.beginPath();
        c.roundRect(px - rx * 0.78, py + pBob - ry * 1.15, rx * 1.56, ry * 1.1, rx * 0.55);
        c.fill();
        c.stroke();
      }

      // 2) 圆润小奶白爪掌（无多余粗黑袖圈，与猫头插画线条粗细一致）
      for (const side of [-1, 1]) {
        const px = hx + side * spread;
        const pBob = side > 0 ? bob * 0.3 : -bob * 0.3;
        c.save();
        c.translate(px, py + pBob);

        c.fillStyle = skin.paw || '#fff9f5';
        c.strokeStyle = pawOutline;
        c.lineWidth = lw;
        c.beginPath();
        c.ellipse(0, 0, rx, ry, 0, 0, TAU);
        c.fill();
        c.stroke();

        // 柔和细短小爪指缝
        c.strokeStyle = hexA(pawOutline, 0.72);
        c.lineWidth = Math.max(1.0, tileH * 0.036);
        c.beginPath();
        c.moveTo(-rx * 0.30, ry * 0.18);
        c.lineTo(-rx * 0.30, ry * 0.78);
        c.moveTo(rx * 0.30, ry * 0.18);
        c.lineTo(rx * 0.30, ry * 0.78);
        c.stroke();
        c.restore();
      }

      c.restore();
    }

    // 尾端弯尾巴贴图（画在身体底层，随尾端方向旋转；原图根部在右下角，scale(-1,1) 后根部在左下角贴紧身体右侧、尖尖向右上方翘出）
    function drawTailSpriteBehind(c, tip, backX, backY, tileH, skin, tailImg, time) {
      if (!tailImg) return;
      const len = Math.hypot(backX, backY) || 1;
      const bx = backX / len, by = backY / len;
      const ang = Math.atan2(by, bx) - Math.PI / 2;
      const sway = Math.sin(time * 0.0042) * 0.045;
      const isStar = skin.id === 'starcat';
      const iw = tailImg.naturalWidth || 158;
      const ih = tailImg.naturalHeight || 160;
      const tw = tileH * (isStar ? 1.48 : 1.28);
      const th = tw * (ih / iw);

      c.save();
      c.translate(tip.x, tip.y);
      c.rotate(ang);
      c.translate(tileH * 0.34, -tileH * 0.06);
      c.rotate(sway);
      c.scale(-1, 1);
      // 镜像后图片局部 x∈[-tw*0.92, +tw*0.08] 对应世界右侧 [+tw*0.92, -tw*0.08]，根部无缝贴入身体，整条尾巴舒展在外！
      c.drawImage(tailImg, -tw * 0.92, -th * 0.80, tw, th);
      c.restore();
    }

    // 尾端并拢圆润双后脚（画在身体上层，无缝收口，带倒 V 小分叉、紫裤脚边与小脚趾线）
    function drawHindFeetCap(c, tip, backX, backY, tileH, skin) {
      const len = Math.hypot(backX, backY) || 1;
      const bx = backX / len, by = backY / len;
      const ang = Math.atan2(by, bx) - Math.PI / 2;
      const isStar = skin.id === 'starcat';
      const hw = tileH / 2;
      const ow = tileH * 0.088;
      const bHw = (tileH * (isStar ? 0.62 : 0.78)) / 2;
      const topY = -tileH * 0.56;
      const footY = tileH * 0.36;
      const notchY = tileH * 0.12;
      const toeR = hw * 0.44;
      const lw = Math.max(1.5, ow);

      c.save();
      c.translate(tip.x, tip.y);
      c.rotate(ang);
      c.lineJoin = 'round';
      c.lineCap = 'round';

      const traceFeet = (extra) => {
        const w = hw + extra;
        const fy = footY + extra;
        const ny = notchY + extra * 0.35;
        c.beginPath();
        c.moveTo(-w, topY);
        c.lineTo(-w, fy - toeR * 0.82);
        c.quadraticCurveTo(-w, fy, -w * 0.50, fy);
        c.quadraticCurveTo(-w * 0.15, fy, 0, ny);
        c.quadraticCurveTo(w * 0.15, fy, w * 0.50, fy);
        c.quadraticCurveTo(w, fy, w, fy - toeR * 0.82);
        c.lineTo(w, topY);
        c.closePath();
      };

      c.fillStyle = skin.body;
      traceFeet(-ow * 0.5);
      c.fill();

      c.strokeStyle = skin.outline;
      c.lineWidth = lw;
      c.beginPath();
      c.moveTo(-hw + ow * 0.45, topY - 1);
      c.lineTo(-hw + ow * 0.45, footY - toeR * 0.82);
      c.quadraticCurveTo(-hw + ow * 0.45, footY, -hw * 0.48, footY);
      c.quadraticCurveTo(-hw * 0.14, footY, 0, notchY);
      c.quadraticCurveTo(hw * 0.14, footY, hw * 0.48, footY);
      c.quadraticCurveTo(hw - ow * 0.45, footY, hw - ow * 0.45, footY - toeR * 0.82);
      c.lineTo(hw - ow * 0.45, topY - 1);
      c.stroke();

      c.fillStyle = skin.belly;
      c.beginPath();
      c.moveTo(-bHw, topY - 2);
      c.lineTo(-bHw, footY - toeR * 1.05);
      c.quadraticCurveTo(-hw + ow * 1.25, footY - ow * 0.45, -hw * 0.48, footY - ow * 0.52);
      c.quadraticCurveTo(-hw * 0.14, footY - ow * 0.52, 0, notchY - ow * 0.52);
      c.quadraticCurveTo(hw * 0.14, footY - ow * 0.52, hw * 0.48, footY - ow * 0.52);
      c.quadraticCurveTo(hw - ow * 1.25, footY - ow * 0.45, bHw, footY - toeR * 1.05);
      c.lineTo(bHw, topY - 2);
      c.closePath();
      c.fill();

      // 小脚趾线（左右各 1 条细短萌线）
      c.strokeStyle = skin.outline;
      c.lineWidth = Math.max(1.05, tileH * 0.042);
      c.beginPath();
      c.moveTo(-hw * 0.50, footY - toeR * 0.56);
      c.lineTo(-hw * 0.50, footY - ow * 0.45);
      c.moveTo(hw * 0.50, footY - toeR * 0.56);
      c.lineTo(hw * 0.50, footY - ow * 0.45);
      c.stroke();

      c.restore();
    }

    function renderSnake(c, coreRef, skin, view, time) {
      const body = coreRef.body;
      const n = body.size;
      if (!n) return;

      const sm = smooth;
      const alpha = sm ? clamp(sm.alpha, 0, 1) : 1;
      const headCell = body.at(0);
      const tailCell = body.at(n - 1);
      const vHead = getVisualHead();
      const hx = vHead.x;
      const hy = vHead.y;
      const interpTail = !!(sm && sm.tailPopped && sm.prevTail && alpha < 1 && n >= 2);
      const txTail = interpTail ? (sm.prevTail.x + (tailCell.x - sm.prevTail.x) * alpha + 0.5) * C : (tailCell.x + 0.5) * C;
      const tyTail = interpTail ? (sm.prevTail.y + (tailCell.y - sm.prevTail.y) * alpha + 0.5) * C : (tailCell.y + 0.5) * C;

      const pointAt = (i) => {
        if (i === 0) return { x: hx, y: hy };
        if (i === n - 1 && interpTail) return { x: txTail, y: tyTail };
        const p = body.at(i);
        return { x: (p.x + 0.5) * C, y: (p.y + 0.5) * C };
      };

      const halfW = view.w / (2 * view.zoom) + 80;
      const halfH = view.h / (2 * view.zoom) + 95;
      const minX = view.cx - halfW, maxX = view.cx + halfW;
      const minY = view.cy - halfH, maxY = view.cy + halfH;

      const runs = [];
      let cur = null;
      for (let i = 0; i < n; i++) {
        const pt = pointAt(i);
        if (pt.x >= minX && pt.x <= maxX && pt.y >= minY && pt.y <= maxY) {
          if (!cur) { cur = { a: i, b: i }; runs.push(cur); } else cur.b = i;
        } else {
          cur = null;
        }
      }
      if (!runs.length) return;

      const dir = coreRef.dir;
      const stepPhase = ((coreRef.steps || 0) + (sm ? alpha : 0)) * 2.1;
      const tileH = BODY_W * 1.24;
      const halfBody = tileH / 2;

      const customWing = assets && assets.getCatWing ? assets.getCatWing(skin && skin.id) : null;
      const customTail = assets && assets.getCatTail ? assets.getCatTail(skin && skin.id) : null;

      // 尾部方向向量（从倒数第二点指向末端）
      const tailRun = runs[runs.length - 1];
      const hasTailOnScreen = tailRun.b === n - 1 && n >= 2;
      let tailTip = null, tailBackX = 0, tailBackY = 1;
      if (hasTailOnScreen) {
        tailTip = pointAt(n - 1);
        let prev = pointAt(n - 2);
        tailBackX = tailTip.x - prev.x;
        tailBackY = tailTip.y - prev.y;
        if (Math.hypot(tailBackX, tailBackY) < 0.5 && n >= 3) {
          prev = pointAt(n - 3);
          tailBackX = tailTip.x - prev.x;
          tailBackY = tailTip.y - prev.y;
        }
      }

      // 1) 白龙小翅膀（画在身体底层，随猫头下方两侧轻盈扇动）
      if (customWing && n >= 2) {
        const s0 = pointAt(0);
        const s1 = pointAt(1);
        const ffx = s0.x - s1.x;
        const ffy = s0.y - s1.y;
        const fl = Math.hypot(ffx, ffy) || 1;
        const wingPt = { x: s0.x - (ffx / fl) * 40, y: s0.y - (ffy / fl) * 40 };
        drawSpriteWings(c, wingPt, ffx, ffy, customWing, halfBody, time);
      }

      // 2) 侧弯尾巴贴图（画在身体与双后脚底层）
      if (hasTailOnScreen && customTail) {
        drawTailSpriteBehind(c, tailTip, tailBackX, tailBackY, tileH, skin, customTail, time);
      }

      // 3) 整条奶白大肚皮长身体
      for (let rIdx = runs.length - 1; rIdx >= 0; rIdx--) {
        const r = runs[rIdx];
        const pts = [];
        for (let i = r.a; i <= r.b; i++) pts.push(pointAt(i));
        drawCatBodyAndTail(c, pts, [], skin, tileH);
      }

      // 4) 尾端并拢圆润双后脚（画在身体上层无缝收口）
      if (hasTailOnScreen) {
        drawHindFeetCap(c, tailTip, tailBackX, tailBackY, tileH, skin);
      }

      void headCell;

      // 5) 猫头（永远正立朝上！）+ 紧贴下巴的两只胖胖小前爪
      const bob = Math.sin(time * 0.005) * 0.6;
      const pop = clamp(fx.pop, 0, 1);
      const scale = 1 + 0.3 * Math.pow(pop, 1.3);
      const phase = (time / 1000 + 0.9) % 3.7;
      const blink = phase < 0.1;

      c.save();
      c.translate(hx, hy + bob);
      // 新道具激活时的柔和光环提示（吸鱼 / 碎石 / 双倍 / 冰霜）
      if (coreRef.alive && coreRef.effects) {
        if (coreRef.effects.magnet > 0) {
          const mr = C * 1.65 + Math.sin(time * 0.008) * 3;
          c.save();
          c.strokeStyle = 'rgba(255,127,168,.46)';
          c.lineWidth = 2;
          c.setLineDash([5, 6]);
          c.lineDashOffset = -time * 0.025;
          c.beginPath();
          c.arc(0, 0, mr, 0, TAU);
          c.stroke();
          c.setLineDash([]);
          c.restore();
        }
        if (coreRef.effects.smash > 0) {
          c.save();
          c.strokeStyle = 'rgba(255,173,94,.62)';
          c.lineWidth = 2.6;
          c.beginPath();
          c.arc(0, 0, 22 + Math.sin(time * 0.011) * 1.8, 0, TAU);
          c.stroke();
          c.restore();
        }
        if (coreRef.effects.double > 0) {
          c.save();
          c.strokeStyle = 'rgba(255,212,71,.58)';
          c.lineWidth = 2.2;
          c.beginPath();
          c.arc(0, 0, 25 + Math.sin(time * 0.009) * 1.5, 0, TAU);
          c.stroke();
          c.restore();
        }
        if (coreRef.effects.freeze > 0) {
          c.save();
          c.strokeStyle = 'rgba(105,223,242,.56)';
          c.lineWidth = 2;
          c.setLineDash([4, 5]);
          c.lineDashOffset = time * 0.014;
          c.beginPath();
          c.arc(0, 0, 28, 0, TAU);
          c.stroke();
          c.setLineDash([]);
          c.restore();
        }
      }
      c.scale(scale, scale);
      drawCatHead(c, 0, -2, skin, {
        blink: blink,
        dead: !coreRef.alive,
        lookX: dir.x * 1.3,
        lookY: dir.y * 1.0,
        noRotate: true,
      });
      drawChinPaws(c, 0, -2, skin, tileH, stepPhase);
      c.restore();

      if (coreRef.alive && coreRef.effects.invincible > 0) {
        drawShieldRing(c, hx, hy + bob, coreRef.effects.invincible, time);
      }
    }

    // ------------------------------------------------------------------ 粒子 / 光环 / 飘字

    function spawnEatFx(ev) {
      const cx = (ev.x + 0.5) * C;
      const cy = (ev.y + 0.5) * C;
      const def = FISH_BY_ID[ev.fishId] || FISH_BY_ID.normal;
      let colors;
      let count;
      let ringR;
      let ringDur;
      let text;
      let textColor;
      let textSize;
      const pts = typeof ev.points === 'number' ? ev.points : def.points;
      const x2 = ev.doubled ? ' ×2!' : '';
      if (ev.fishId === 'gold') {
        colors = ['#ffe27a', '#ffc94d', '#fff6cf', '#ffb23e'];
        count = 12; ringR = 34; ringDur = 0.42;
        text = '+5 长度 · +' + pts + ' 分' + x2; textColor = '#b17614'; textSize = ev.doubled ? 19.5 : 18;
      } else if (ev.fishId === 'rainbow') {
        colors = ['#ff8fb3', '#ffd166', '#84e3c8', '#8ab6ff', '#c79bff', '#ffffff'];
        count = 18; ringR = 56; ringDur = 0.62;
        text = '+50 长度 · +' + pts + ' 分' + x2; textColor = '#d0479c'; textSize = ev.doubled ? 21.5 : 20;
      } else if (ev.fishId === 'puffer') {
        colors = ['#c7a0f0', '#a979dd', '#e2c9ff', '#8e5bc9'];
        count = 9; ringR = 26; ringDur = 0.36;
        text = core && core.length <= 3 ? '已经最短啦' : '−3 长度';
        textColor = '#7f4bb5'; textSize = 17;
      } else {
        colors = ['#8ed2ff', '#5bb5f0', '#d9f1ff', '#3f93d8'];
        count = 9; ringR = 30; ringDur = 0.38;
        text = '+1 长度 · +' + pts + ' 分' + x2; textColor = '#2c7fbd'; textSize = ev.doubled ? 18.5 : 17;
      }

      for (let i = 0; i < count; i++) {
        const ang = Math.random() * TAU;
        const sp = (ev.fishId === 'rainbow' ? 80 : 45) + Math.random() * 110;
        const life = 0.42 + Math.random() * 0.38;
        fx.particles.push({
          x: cx, y: cy,
          vx: Math.cos(ang) * sp,
          vy: Math.sin(ang) * sp - 25,
          g: 165,
          life: life, maxLife: life,
          size: 1.8 + Math.random() * (ev.fishId === 'rainbow' ? 2.4 : 1.7),
          color: colors[(Math.random() * colors.length) | 0],
          shape: Math.random() < 0.38 ? 'star' : 'dot',
          rot: Math.random() * TAU,
          vr: (Math.random() - 0.5) * 9,
        });
      }
      fx.rings.push({ x: cx, y: cy, color: def.color, t: 0, dur: ringDur, r0: 7, r1: ringR, width: 3 });
      fx.floats.push({
        x: cx, y: cy - 12, vy: -36, life: 1.1, maxLife: 1.1,
        text: text, color: textColor, size: textSize,
      });
    }

    function spawnPowerFx(ev) {
      const cx = (ev.x + 0.5) * C;
      const cy = (ev.y + 0.5) * C;
      const def = POWER_BY_ID[ev.powerId];
      if (!def) return;
      if (ev.powerId === 'bomb') {
        const colors = ['#ff5a45', '#ff9e3d', '#ffe26a', '#fff3d6', '#ff3b5c'];
        for (let i = 0; i < 24; i++) {
          const ang = (i / 24) * TAU + (Math.random() - 0.5) * 0.25;
          const sp = 75 + Math.random() * 145;
          const life = 0.45 + Math.random() * 0.42;
          fx.particles.push({
            x: cx, y: cy, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 24, g: 130,
            life: life, maxLife: life, size: 2.2 + Math.random() * 2.8,
            color: colors[i % colors.length], shape: i % 3 === 0 ? 'star' : 'dot',
            rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 11,
          });
        }
        fx.rings.push({ x: cx, y: cy, color: '#ff6b57', t: 0, dur: 0.58, r0: 10, r1: 68, width: 4.2 });
        fx.rings.push({ x: cx, y: cy, color: '#ffe078', t: 0, dur: 0.36, r0: 6, r1: 42, width: 2.8 });
        const label = ev.lost > 0 ? ('💥 炸掉 ' + ev.lost + ' 格 → ' + ev.length + ' 格') : '💥 已经最短啦';
        fx.floats.push({
          x: cx, y: cy - 16, vy: -38, life: 1.55, maxLife: 1.55,
          text: label, color: POWER_TEXT_COLOR.bomb, size: 17,
        });
        return;
      }
      const colors = [def.color, '#ffffff', '#ffe9a3'];
      for (let i = 0; i < 15; i++) {
        const ang = (i / 15) * TAU + Math.random() * 0.3;
        const sp = 65 + Math.random() * 95;
        const life = 0.5 + Math.random() * 0.4;
        fx.particles.push({
          x: cx, y: cy, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 18, g: 80,
          life: life, maxLife: life, size: 2 + Math.random() * 2.2,
          color: colors[i % colors.length], shape: i % 2 ? 'dot' : 'star',
          rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 7,
        });
      }
      fx.rings.push({ x: cx, y: cy, color: def.color, t: 0, dur: 0.55, r0: 8, r1: 54, width: 3.4 });
      fx.rings.push({ x: cx, y: cy, color: '#ffffff', t: 0, dur: 0.38, r0: 4, r1: 30, width: 2 });
      let label = def.icon + ' ' + def.name + ' · ' + def.desc;
      if (ev.powerId === 'flute') {
        label = '🎵 鱼群派对！+' + (ev.spawnedCount || 5) + ' 条好鱼';
      } else if (ev.powerId === 'mystery') {
        const names = {
          magnet: '🧲 吸鱼铃铛 8 秒',
          smash: '🐾 碎石猫爪 8 秒',
          double: '🌟 双倍得分 10 秒',
          party: '🎵 鱼群大派对！',
          freeze: '🧊 冻结倒计时 8 秒',
          purify: ev.purified > 0 ? ('✨ ' + ev.purified + ' 条河豚变好鱼！') : '🐠 赠你一条金鱼！',
        };
        label = '🎁 ' + (names[ev.rolled] || '神秘惊喜！');
      }
      fx.floats.push({
        x: cx, y: cy - 14, vy: -34, life: 1.55, maxLife: 1.55,
        text: label, color: POWER_TEXT_COLOR[def.id] || '#35523f', size: 15.8,
      });
    }

    function spawnSmashFx(ev) {
      const cells = Array.isArray(ev.cells) && ev.cells.length ? ev.cells : [{ x: ev.x, y: ev.y }];
      const colors = ['#ffd08a', '#b6c4cc', '#7ec78c', '#c89b6e', '#ffffff'];
      for (const cell of cells) {
        const cx = (cell.x + 0.5) * C;
        const cy = (cell.y + 0.5) * C;
        for (let i = 0; i < 6; i++) {
          const ang = Math.random() * TAU;
          const sp = 42 + Math.random() * 115;
          const life = 0.4 + Math.random() * 0.35;
          fx.particles.push({
            x: cx, y: cy, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 28, g: 165,
            life: life, maxLife: life, size: 2.2 + Math.random() * 2.6,
            color: colors[(Math.random() * colors.length) | 0], shape: i % 2 ? 'dot' : 'star',
            rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 10,
          });
        }
      }
      const hx = (ev.x + 0.5) * C;
      const hy = (ev.y + 0.5) * C;
      fx.rings.push({ x: hx, y: hy, color: '#ffad5e', t: 0, dur: 0.46, r0: 8, r1: 52, width: 3.6 });
      fx.floats.push({
        x: hx, y: hy - 14, vy: -36, life: 1.35, maxLife: 1.35,
        text: '🐾 拍碎 +' + (ev.points || 0) + ' 分' + (ev.doubled ? ' ×2!' : ''),
        color: '#a85a14', size: 17,
      });
    }

    function spawnFishExpireFx(ev) {
      const cx = (ev.x + 0.5) * C;
      const cy = (ev.y + 0.5) * C;
      const colors = ['#ff9ad5', '#ffe17a', '#8fe4ff', '#c9a6ff', '#ffffff'];
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * TAU + Math.random() * 0.2;
        const sp = 32 + Math.random() * 58;
        const life = 0.4 + Math.random() * 0.3;
        fx.particles.push({
          x: cx, y: cy, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 18, g: 45,
          life: life, maxLife: life, size: 1.8 + Math.random() * 1.9,
          color: colors[i % colors.length], shape: i % 2 ? 'star' : 'dot',
          rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 6,
        });
      }
      fx.rings.push({ x: cx, y: cy, color: '#e2a3ff', t: 0, dur: 0.42, r0: 6, r1: 34, width: 2.2 });
    }

    function spawnDieFx(ev) {
      const cx = (ev.x + 0.5) * C;
      const cy = (ev.y + 0.5) * C;
      const colors = ['#ffd9c2', '#ffb59f', '#fff3e2', '#ffc2a8'];
      for (let i = 0; i < 12; i++) {
        const ang = Math.random() * TAU;
        const sp = 35 + Math.random() * 90;
        const life = 0.45 + Math.random() * 0.35;
        fx.particles.push({
          x: cx, y: cy, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 20, g: 120,
          life: life, maxLife: life, size: 2 + Math.random() * 2.4,
          color: colors[i % colors.length], shape: i % 3 === 0 ? 'star' : 'dot',
          rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 6,
        });
      }
      fx.rings.push({ x: cx, y: cy, color: '#ff9d87', t: 0, dur: 0.45, r0: 10, r1: 48, width: 4 });
    }

    // 休闲模式自撞的柔和反馈：没有红色重伤闪屏，只有彩色星屑和说明文字。
    function spawnCasualFx(ev) {
      const cx = (ev.x + 0.5) * C;
      const cy = (ev.y + 0.5) * C;
      const colors = ['#b8ddff', '#ffe08a', '#ffd1dc', '#ffffff'];
      for (let i = 0; i < 14; i++) {
        const ang = (i / 14) * TAU + Math.random() * 0.3;
        const sp = 48 + Math.random() * 82;
        const life = 0.45 + Math.random() * 0.35;
        fx.particles.push({
          x: cx, y: cy, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 22, g: 95,
          life: life, maxLife: life, size: 2 + Math.random() * 2,
          color: colors[i % colors.length], shape: i % 2 ? 'dot' : 'star',
          rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 6,
        });
      }
      fx.rings.push({ x: cx, y: cy, color: '#8fc7ff', t: 0, dur: 0.56, r0: 9, r1: 58, width: 3.2 });
      fx.rings.push({ x: cx, y: cy, color: '#ffe08a', t: 0, dur: 0.42, r0: 5, r1: 36, width: 2.2 });
      fx.floats.push({
        x: cx, y: cy - 14, vy: -31, life: 1.6, maxLife: 1.6,
        text: '休闲保护 · 长度减半 → ' + ev.length + ' 格', color: '#3f6fa8', size: 17,
      });
    }

    // 阶段提升庆祝特效
    function spawnStageFx(stage) {
      const vh = getVisualHead();
      const cx = vh.x;
      const cy = vh.y;
      const colors = ['#ffe27a', '#ff9ec7', '#8ce3ff', '#b8f5c8', '#d6b4ff', '#ffffff'];
      for (let i = 0; i < 20; i++) {
        const ang = (i / 20) * TAU + Math.random() * 0.25;
        const sp = 75 + Math.random() * 120;
        const life = 0.65 + Math.random() * 0.45;
        fx.particles.push({
          x: cx, y: cy, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 28, g: 70,
          life: life, maxLife: life, size: 2.2 + Math.random() * 2.5,
          color: colors[i % colors.length], shape: i % 2 ? 'star' : 'dot',
          rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 8,
        });
      }
      fx.rings.push({ x: cx, y: cy, color: '#ffe27a', t: 0, dur: 0.72, r0: 10, r1: 72, width: 3.8 });
      fx.rings.push({ x: cx, y: cy, color: '#ffffff', t: 0, dur: 0.5, r0: 6, r1: 42, width: 2.2 });
      fx.floats.push({
        x: cx, y: cy - 22, vy: -32, life: 1.75, maxLife: 1.75,
        text: stage.icon + ' ' + stage.name + '！', color: '#7a45b0', size: 19,
      });
    }
    function updateFx(dtSec) {
      fx.shake.t = Math.max(0, fx.shake.t - dtSec);
      fx.hurt = Math.max(0, fx.hurt - dtSec * 3.1);
      fx.pop = Math.max(0, fx.pop - dtSec / 0.17);

      for (let i = fx.particles.length - 1; i >= 0; i--) {
        const p = fx.particles[i];
        p.life -= dtSec;
        if (p.life <= 0) { fx.particles.splice(i, 1); continue; }
        p.x += p.vx * dtSec;
        p.y += p.vy * dtSec;
        p.vy += p.g * dtSec;
        p.vx *= Math.max(0, 1 - 2.1 * dtSec);
        p.rot += p.vr * dtSec;
      }
      for (let i = fx.rings.length - 1; i >= 0; i--) {
        fx.rings[i].t += dtSec;
        if (fx.rings[i].t >= fx.rings[i].dur) fx.rings.splice(i, 1);
      }
      for (let i = fx.floats.length - 1; i >= 0; i--) {
        const f = fx.floats[i];
        f.life -= dtSec;
        if (f.life <= 0) { fx.floats.splice(i, 1); continue; }
        f.y += f.vy * dtSec;
        f.vy *= Math.max(0, 1 - 0.7 * dtSec);
      }
    }

    function drawRings(c) {
      for (const r of fx.rings) {
        const p = clamp(r.t / r.dur, 0, 1);
        const rr = r.r0 + (r.r1 - r.r0) * (1 - (1 - p) * (1 - p));
        c.save();
        c.globalAlpha = (1 - p) * 0.8;
        c.strokeStyle = r.color;
        c.lineWidth = r.width * (1 - p * 0.45);
        c.beginPath();
        c.arc(r.x, r.y, rr, 0, TAU);
        c.stroke();
        c.restore();
      }
    }

    function drawParticles(c) {
      for (const p of fx.particles) {
        const a = clamp(p.life / p.maxLife, 0, 1);
        c.save();
        c.globalAlpha = a * (a < 0.35 ? a / 0.35 : 1);
        c.fillStyle = p.color;
        if (p.shape === 'star') drawStar(c, p.x, p.y, p.size * 1.7, 4, 0.42, p.rot);
        else { c.beginPath(); c.arc(p.x, p.y, p.size, 0, TAU); }
        c.fill();
        c.restore();
      }
    }

    function drawFloats(c) {
      for (const f of fx.floats) {
        const k = clamp(f.life / f.maxLife, 0, 1);
        const appear = clamp((1 - k) / 0.12, 0, 1);
        c.save();
        c.globalAlpha = Math.min(1, k * 1.8) * appear;
        c.font = '900 ' + Math.round(f.size * (0.82 + 0.18 * appear)) + 'px "Segoe UI","PingFang SC","Microsoft YaHei",sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.lineJoin = 'round';
        c.strokeStyle = 'rgba(255,253,246,.92)';
        c.lineWidth = 4.5;
        c.strokeText(f.text, f.x, f.y);
        c.fillStyle = f.color;
        c.fillText(f.text, f.x, f.y);
        c.restore();
      }
    }

    function drawObstacleSilhouette(c, cells, cellSet, r, pad, ox, oy) {
      const s = C + pad * 2;
      const rad = Math.min(r, s * 0.45);
      c.beginPath();
      for (const cell of cells) {
        const cx = cell.x * C + ox;
        const cy = cell.y * C + oy;
        const x = cx - pad;
        const y = cy - pad;
        if (typeof c.roundRect === 'function') {
          c.roundRect(x, y, s, s, rad);
        } else {
          c.rect(x, y, s, s);
        }
        const hasR = cellSet.has((cell.x + 1) + ',' + cell.y);
        const hasD = cellSet.has(cell.x + ',' + (cell.y + 1));
        // 全幅桥接相邻格：消除直边波浪凹口
        if (hasR) {
          c.rect(cx + C * 0.5, y, C, s);
        }
        if (hasD) {
          c.rect(x, cy + C * 0.5, s, C);
        }
        // 填平 2×2 实心块中心的四角空洞
        if (hasR && hasD && cellSet.has((cell.x + 1) + ',' + (cell.y + 1))) {
          c.rect(cx + C * 0.5, cy + C * 0.5, C, C);
        }
      }
      c.fill();
    }

    function getObstacleColors(style, stageId) {
      const dark = stageId === 'night' || stageId === 'starlight';
      if (style === 'log') {
        if (stageId === 'starlight') {
          return {
            outline: '#2b1e3f', top: '#8c6aa0', bot: '#563c6b', cap: '#c9a6e8',
            grain: 'rgba(242,224,255,.22)', ring: 'rgba(232,208,250,.36)',
            ripple: 'rgba(208,186,255,.28)', shadow: 'rgba(10,6,26,.42)',
            rim: 'rgba(240,224,255,.42)',
          };
        }
        if (stageId === 'night') {
          return {
            outline: '#16242b', top: '#7d6854', bot: '#4a3d33', cap: '#93c8be',
            grain: 'rgba(220,236,228,.18)', ring: 'rgba(200,220,214,.28)',
            ripple: 'rgba(148,224,228,.25)', shadow: 'rgba(4,12,20,.45)',
            rim: 'rgba(182,236,238,.36)',
          };
        }
        if (stageId === 'sunset') {
          return {
            outline: '#4c2c1d', top: '#c48358', bot: '#8c5332', cap: '#f5b884',
            grain: 'rgba(72,38,18,.26)', ring: 'rgba(255,222,188,.48)',
            ripple: 'rgba(255,226,196,.42)', shadow: 'rgba(84,36,26,.28)',
            rim: 'rgba(255,232,198,.52)',
          };
        }
        return {
          outline: '#563722', top: '#c59262', bot: '#94663c', cap: '#e6be8a',
          grain: 'rgba(78,44,20,.24)', ring: 'rgba(255,236,204,.55)',
          ripple: 'rgba(255,255,255,.46)', shadow: 'rgba(34,62,48,.24)',
          rim: 'rgba(255,244,220,.56)',
        };
      }
      if (style === 'moss') {
        if (stageId === 'starlight') {
          return {
            outline: '#241b44', top: '#6d6aa8', bot: '#443e78', cap: '#9b8be8',
            speck: 'rgba(226,210,255,.55)', accent: '#f8d2ff',
            ripple: 'rgba(208,186,255,.30)', shadow: 'rgba(8,6,26,.44)',
            rim: 'rgba(232,216,255,.46)',
          };
        }
        if (stageId === 'night') {
          return {
            outline: '#10242c', top: '#4d6f76', bot: '#2f4852', cap: '#5ec9a7',
            speck: 'rgba(182,255,224,.5)', accent: '#ffe696',
            ripple: 'rgba(148,224,228,.26)', shadow: 'rgba(4,12,20,.46)',
            rim: 'rgba(186,248,236,.38)',
          };
        }
        if (stageId === 'sunset') {
          return {
            outline: '#3f3834', top: '#949080', bot: '#686258', cap: '#86b576',
            speck: 'rgba(255,232,202,.48)', accent: '#ffd6a8',
            ripple: 'rgba(255,226,196,.42)', shadow: 'rgba(84,36,26,.28)',
            rim: 'rgba(255,238,208,.5)',
          };
        }
        return {
          outline: '#364d3e', top: '#8c9c8c', bot: '#667568', cap: '#6eb87c',
          speck: 'rgba(218,248,206,.62)', accent: '#fff6cc',
          ripple: 'rgba(255,255,255,.46)', shadow: 'rgba(32,68,52,.23)',
          rim: 'rgba(236,255,232,.56)',
        };
      }
      // rock
      if (dark) {
        if (stageId === 'starlight') {
          return {
            outline: '#22183f', top: '#7d73aa', bot: '#4c4375', cap: '#a89ee0',
            speck: 'rgba(242,232,255,.38)',
            ripple: 'rgba(212,190,255,.30)', shadow: 'rgba(8,6,26,.44)',
            rim: 'rgba(236,222,255,.52)',
          };
        }
        return {
          outline: '#10202b', top: '#5a7684', bot: '#374c59', cap: '#7ea2b2',
          speck: 'rgba(210,242,248,.32)',
          ripple: 'rgba(148,224,228,.26)', shadow: 'rgba(4,12,20,.46)',
          rim: 'rgba(182,236,244,.42)',
        };
      }
      if (stageId === 'sunset') {
        return {
          outline: '#423134', top: '#a28988', bot: '#735c60', cap: '#c6aba2',
          speck: 'rgba(255,232,216,.38)',
          ripple: 'rgba(255,226,196,.42)', shadow: 'rgba(84,36,26,.28)',
          rim: 'rgba(255,232,214,.5)',
        };
      }
      return {
        outline: '#364a54', top: '#94aab4', bot: '#687e88', cap: '#bfd0d6',
        speck: 'rgba(248,252,255,.42)',
        ripple: 'rgba(255,255,255,.48)', shadow: 'rgba(30,62,72,.23)',
        rim: 'rgba(250,254,255,.58)',
      };
    }

    function drawObstacles(c, view, time) {
      const list = core.obstacles;
      if (!Array.isArray(list) || list.length === 0) return;

      const left = view.cx - view.w / (2 * view.zoom) - C * 2;
      const right = view.cx + view.w / (2 * view.zoom) + C * 2;
      const top = view.cy - view.h / (2 * view.zoom) - C * 2;
      const bottom = view.cy + view.h / (2 * view.zoom) + C * 2;

      for (const ob of list) {
        const cells = ob.cells;
        if (!cells || !cells.length) continue;

        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const cell of cells) {
          if (cell.x < minX) minX = cell.x;
          if (cell.x > maxX) maxX = cell.x;
          if (cell.y < minY) minY = cell.y;
          if (cell.y > maxY) maxY = cell.y;
        }
        const px0 = minX * C, px1 = (maxX + 1) * C;
        const py0 = minY * C, py1 = (maxY + 1) * C;
        if (px1 < left || px0 > right || py1 < top || py0 > bottom) continue;

        const cellSet = new Set();
        for (const cell of cells) cellSet.add(cell.x + ',' + cell.y);
        const pal = getObstacleColors(ob.style, targetStageId);
        const pulse = 0.5 + 0.5 * Math.sin(time * 0.0018 + (ob.id || 0) * 1.7);

        c.save();
        // 1. 淡淡的水波纹光圈，暗示是浮在水面/露在水上的石头与浮木
        c.strokeStyle = pal.ripple;
        c.lineWidth = 1.4;
        const ripPad = 1.5 + pulse * 2.4;
        c.globalAlpha = 0.62 - pulse * 0.25;
        c.beginPath();
        for (const cell of cells) {
          if (!cellSet.has((cell.x - 1) + ',' + cell.y) || !cellSet.has((cell.x + 1) + ',' + cell.y) ||
              !cellSet.has(cell.x + ',' + (cell.y - 1)) || !cellSet.has(cell.x + ',' + (cell.y + 1))) {
            const cx = (cell.x + 0.5) * C;
            const cy = (cell.y + 0.5) * C;
            c.moveTo(cx + C * 0.5 + ripPad, cy);
            c.ellipse(cx, cy + 1, C * 0.5 + ripPad, C * 0.44 + ripPad * 0.8, 0, 0, TAU);
          }
        }
        c.stroke();
        c.globalAlpha = 1;

        // 2. 柔和投影
        c.fillStyle = pal.shadow;
        drawObstacleSilhouette(c, cells, cellSet, 8.5, 0.2, 0, 3.2);

        // 3. 清晰外描边（让障碍物与背景贴花一眼区分）
        c.fillStyle = pal.outline;
        drawObstacleSilhouette(c, cells, cellSet, 8.2, 0.4, 0, 0);

        // 4. 立体渐变主体
        const g = c.createLinearGradient(0, py0, 0, py1);
        g.addColorStop(0, pal.top);
        g.addColorStop(1, pal.bot);
        c.fillStyle = g;
        drawObstacleSilhouette(c, cells, cellSet, 6.8, -1.8, 0, -0.5);

        // 5. 材质细节：浮木年轮/木纹、苔石苔藓/小花、灰岩切面高光
        const isLog = ob.style === 'log';
        const isHoriz = (maxX - minX) >= (maxY - minY);
        for (const cell of cells) {
          const cx = (cell.x + 0.5) * C;
          const cy = (cell.y + 0.5) * C;
          const hasUp = cellSet.has(cell.x + ',' + (cell.y - 1));
          const hasLeft = cellSet.has((cell.x - 1) + ',' + cell.y);
          const hasRight = cellSet.has((cell.x + 1) + ',' + cell.y);
          const hasDown = cellSet.has(cell.x + ',' + (cell.y + 1));
          const r1 = hash2(cell.x * 17 + 3, cell.y * 31 + 7);
          const r2 = hash2(cell.x * 29 + 11, cell.y * 13 + 5);

          if (!hasUp) {
            // 顶部受光高光弧
            c.fillStyle = pal.rim;
            c.beginPath();
            c.ellipse(cx - 0.5, cell.y * C + 5.2, C * 0.28, 2.1, 0, 0, TAU);
            c.fill();
          }

          if (isLog) {
            c.strokeStyle = pal.grain;
            c.lineWidth = 1.1;
            c.lineCap = 'round';
            c.beginPath();
            if (isHoriz) {
              c.moveTo(cx - 8, cy - 3.5); c.lineTo(cx + 8, cy - 2.8);
              c.moveTo(cx - 7, cy + 2.8); c.lineTo(cx + 7, cy + 3.4);
            } else {
              c.moveTo(cx - 3.5, cy - 8); c.lineTo(cx - 2.8, cy + 8);
              c.moveTo(cx + 2.8, cy - 7); c.lineTo(cx + 3.4, cy + 7);
            }
            c.stroke();
            // 露出的木头切面年轮
            if (isHoriz && (!hasLeft || !hasRight)) {
              const ex = !hasLeft ? cell.x * C + 5.2 : (cell.x + 1) * C - 5.2;
              c.fillStyle = pal.cap;
              c.beginPath();
              c.ellipse(ex, cy - 0.4, 3.2, 5.4, 0, 0, TAU);
              c.fill();
              c.strokeStyle = pal.outline;
              c.lineWidth = 0.8;
              c.stroke();
            } else if (!isHoriz && (!hasUp || !hasDown)) {
              const ey = !hasUp ? cell.y * C + 5.2 : (cell.y + 1) * C - 5.2;
              c.fillStyle = pal.cap;
              c.beginPath();
              c.ellipse(cx, ey, 5.4, 3.2, 0, 0, TAU);
              c.fill();
              c.strokeStyle = pal.outline;
              c.lineWidth = 0.8;
              c.stroke();
            }
          } else if (ob.style === 'moss') {
            c.fillStyle = pal.cap;
            c.beginPath();
            c.ellipse(cx + (r1 - 0.5) * 4, cy - 1.5 + (r2 - 0.5) * 3, 6.2 + r1 * 2.2, 4.4 + r2 * 1.4, (r1 - 0.5) * 0.6, 0, TAU);
            c.fill();
            if (r2 > 0.45) {
              c.fillStyle = pal.speck;
              c.beginPath();
              c.arc(cx - 3.5 + r1 * 4, cy - 3.2, 1.3, 0, TAU);
              c.fill();
            }
            if (r1 > 0.72) {
              c.fillStyle = pal.accent;
              c.beginPath();
              c.arc(cx + 3.8, cy + 0.8, 1.6, 0, TAU);
              c.fill();
            }
          } else {
            // 岩石纹理与小高光点
            c.fillStyle = pal.cap;
            c.globalAlpha = 0.42;
            c.beginPath();
            c.ellipse(cx - 2 + r1 * 3, cy - 2 + r2 * 2, 4.8 + r1 * 2, 3.2 + r2 * 1.4, -0.3 + r1 * 0.6, 0, TAU);
            c.fill();
            c.globalAlpha = 1;
            c.fillStyle = pal.speck;
            c.beginPath();
            c.arc(cx + 3.4 - r2 * 2, cy + 2.4 - r1 * 1.5, 1.25, 0, TAU);
            c.fill();
          }
        }
        c.restore();
      }
    }

    // ------------------------------------------------------------------ 主场景渲染

    function renderScene(time) {
      ctx.setTransform(vp.dpr, 0, 0, vp.dpr, 0, 0);
      ctx.clearRect(0, 0, vp.w, vp.h);
      drawScreenBackdrop(ctx, time);

      let sx = 0, sy = 0;
      if (fx.shake.t > 0) {
        const k = fx.shake.t / fx.shake.dur;
        const mag = fx.shake.mag * k * k;
        sx = (Math.random() * 2 - 1) * mag;
        sy = (Math.random() * 2 - 1) * mag;
      }

      ctx.save();
      ctx.translate(vp.w / 2 + sx, vp.h / 2 + sy);
      ctx.scale(vp.zoom, vp.zoom);
      ctx.translate(-camera.x, -camera.y);

      const view = { w: vp.w, h: vp.h, zoom: vp.zoom, cx: camera.x, cy: camera.y };
      drawWorldBackground(ctx, view, time);
      drawObstacles(ctx, view, time);

      for (const fish of core.fishes) drawWorldFish(ctx, fish, time);
      for (const item of core.powerUps) drawPowerUp(ctx, item, time);
      drawRings(ctx);

      const skin = SKINS[settings.skin] || SKINS.starcat;
      renderSnake(ctx, core, skin, view, time);

      drawParticles(ctx);
      drawFloats(ctx);
      ctx.restore();

      const flashAlpha = fx.hurt > 0 ? Math.min(1, Math.pow(fx.hurt, 1.5) * 0.9) : 0;
      els.flash.style.opacity = flashAlpha.toFixed(3);
    }

    // ------------------------------------------------------------------ 主菜单插画（独立小画布）

    function drawHeroLily(c, x, y, r, rot) {
      c.save();
      c.translate(x, y);
      c.rotate(rot);
      c.fillStyle = 'rgba(92,172,124,.62)';
      c.beginPath();
      c.ellipse(0, 0, r, r * 0.64, 0, 0, TAU);
      c.fill();
      c.strokeStyle = 'rgba(255,255,255,.35)';
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(r * 0.8, -r * 0.15);
      c.moveTo(0, 0);
      c.lineTo(-r * 0.35, r * 0.46);
      c.stroke();
      c.restore();
    }

    function drawHeroFlower(c, x, y, r, color) {
      c.save();
      c.translate(x, y);
      for (let k = 0; k < 5; k++) {
        const a = (k * TAU) / 5;
        c.fillStyle = color || 'rgba(255,253,246,.9)';
        c.beginPath();
        c.arc(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72, r * 0.62, 0, TAU);
        c.fill();
      }
      c.fillStyle = '#ffd166';
      c.beginPath();
      c.arc(0, 0, r * 0.5, 0, TAU);
      c.fill();
      c.restore();
    }

    function catmullRomResample(ctrl, spacing) {
      const dense = [];
      const n = ctrl.length;
      for (let i = 0; i < n - 1; i++) {
        const p0 = ctrl[Math.max(0, i - 1)], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[Math.min(n - 1, i + 2)];
        const steps = 16;
        for (let s = 0; s < steps; s++) {
          const t = s / steps, t2 = t * t, t3 = t2 * t;
          dense.push({
            x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
            y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
          });
        }
      }
      dense.push({ x: ctrl[n - 1].x, y: ctrl[n - 1].y });

      const out = [{ x: dense[0].x, y: dense[0].y }];
      let since = 0;
      for (let i = 1; i < dense.length; i++) {
        const a = dense[i - 1], b = dense[i];
        const seg = Math.hypot(b.x - a.x, b.y - a.y);
        if (seg < 1e-6) continue;
        let consumed = 0;
        while (since + (seg - consumed) >= spacing) {
          const need = spacing - since;
          consumed += need;
          since = 0;
          const t = consumed / seg;
          out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
          if (consumed >= seg - 1e-9) break;
        }
        if (consumed < seg) since += seg - consumed;
      }
      return out;
    }

    function drawHeroToken(c, x, y, icon, color, r, time, phase) {
      const bob = Math.sin(time * 0.003 + phase) * 3.2;
      c.save();
      c.translate(x, y + bob);
      const glow = c.createRadialGradient(0, 0, r * 0.15, 0, 0, r * 1.9);
      glow.addColorStop(0, hexA(color, 0.42));
      glow.addColorStop(0.55, hexA(color, 0.16));
      glow.addColorStop(1, hexA(color, 0));
      c.fillStyle = glow;
      c.beginPath();
      c.arc(0, 0, r * 1.9, 0, TAU);
      c.fill();

      c.strokeStyle = hexA(color, 0.72);
      c.lineWidth = 1.5;
      c.setLineDash([3, 4]);
      c.lineDashOffset = -time * 0.01;
      c.beginPath();
      c.arc(0, 0, r * 1.24, 0, TAU);
      c.stroke();
      c.setLineDash([]);

      c.fillStyle = 'rgba(255,253,246,.92)';
      c.beginPath();
      c.arc(0, 0, r, 0, TAU);
      c.fill();
      c.strokeStyle = hexA(color, 0.85);
      c.lineWidth = 1.6;
      c.stroke();

      c.font = Math.round(r * 1.26) + 'px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(icon, 0, 1.5);
      c.restore();
    }

    // 主菜单闭合游动轨迹（宽敞顺滑，不自挤）
    function sampleHeroPose(t, cx, cy, rx, ry) {
      const x = cx + Math.sin(t) * rx + Math.sin(t * 2) * rx * 0.16;
      const y = cy + Math.cos(t) * ry * 0.78 + Math.sin(t * 2) * ry * 0.34;
      return { x, y };
    }

    function buildHeroSnakePoints(headT, cx, cy, rx, ry, count, segLen) {
      const pts = [];
      let t = headT;
      pts.push(sampleHeroPose(t, cx, cy, rx, ry));
      const dtStep = 0.008;
      let acc = 0;
      let prev = pts[0];
      let guard = 0;
      while (pts.length < count && guard++ < 2600) {
        t -= dtStep;
        const p = sampleHeroPose(t, cx, cy, rx, ry);
        acc += Math.hypot(p.x - prev.x, p.y - prev.y);
        prev = p;
        if (acc >= segLen) {
          acc -= segLen;
          pts.push(p);
        }
      }
      return pts;
    }

    function drawLegendFish(time) {
      const cvs = $$('.legend-canvas');
      if (!cvs.length) return;
      for (const cv of cvs) {
        const typeId = cv.dataset.fish;
        const def = FISH_BY_ID[typeId];
        if (!def) continue;
        const c = cv.getContext('2d');
        const cw = cv.width, ch = cv.height;
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.clearRect(0, 0, cw, ch);
        const phase = typeId === 'gold' ? 1.4 : typeId === 'rainbow' ? 2.6 : typeId === 'puffer' ? 3.8 : 0.3;
        drawFishGraphic(c, cw / 2, ch * 0.54, def, time || 0, phase, 1, 1.95);
      }
    }

    const HERO_DECOR_SEEDS = Array.from({ length: 24 }, (_, i) => {
      const a = Math.sin(i * 12.9898 + 1.3) * 43758.5453;
      const b = Math.sin(i * 78.233 + 2.7) * 43758.5453;
      const d = Math.sin(i * 39.425 + 4.1) * 43758.5453;
      return {
        x: a - Math.floor(a),
        y: b - Math.floor(b),
        s: d - Math.floor(d),
      };
    });

    function renderHero(time) {
      const c = hero.ctx;
      if (hero.w < 2 || hero.h < 2) return;

      c.setTransform(hero.dpr, 0, 0, hero.dpr, 0, 0);
      c.clearRect(0, 0, hero.w, hero.h);

      const skin = SKINS[settings.skin] || SKINS.starcat;
      const w = hero.w, h = hero.h;
      const tt = time * 0.001;
      const isNight = targetStageId === 'night' || targetStageId === 'starlight';

      // 1. 池塘渐变底色（跟随阶段主题平滑插值）
      const bg = c.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, rgbStr(curPalette.bg0));
      bg.addColorStop(0.52, rgbStr(curPalette.bg1));
      bg.addColorStop(1, rgbStr(curPalette.bg2));
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);

      // 右上角主光源与左下角柔水辉光
      const sun = c.createRadialGradient(w * 0.78, h * 0.14, 0, w * 0.78, h * 0.14, Math.max(w, h) * 0.62);
      sun.addColorStop(0, rgbaStr(curPalette.sun));
      sun.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = sun;
      c.fillRect(0, 0, w, h);

      const glow = c.createRadialGradient(w * 0.18, h * 0.86, 0, w * 0.18, h * 0.86, Math.max(w, h) * 0.55);
      glow.addColorStop(0, rgbaStr(curPalette.glow));
      glow.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = glow;
      c.fillRect(0, 0, w, h);

      // 皮肤专属极浅梦境晕染
      const aura = c.createRadialGradient(w * 0.68, h * 0.50, 0, w * 0.68, h * 0.50, Math.min(w, h) * 0.56);
      aura.addColorStop(0, skin.id === 'dragoncat' ? 'rgba(220,210,255,0.22)' : 'rgba(182,196,255,0.18)');
      aura.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = aura;
      c.fillRect(0, 0, w, h);

      // 2. 细腻缓缓漂移的棋盘水纹网格（与游戏内视觉一致）
      const cell = clamp(Math.min(w, h) / 14, 42, 60);
      const driftX = (tt * 9) % (cell * 2);
      const driftY = (tt * 5) % (cell * 2);
      const cols = Math.ceil(w / cell) + 4;
      const rows = Math.ceil(h / cell) + 4;
      c.fillStyle = rgbaStr(curPalette.tileB);
      for (let r = -2; r < rows; r++) {
        for (let col = -2; col < cols; col++) {
          if (((col + r) & 1) === 0) continue;
          c.fillRect(col * cell + driftX, r * cell + driftY, cell, cell);
        }
      }
      c.strokeStyle = rgbaStr(curPalette.grid);
      c.lineWidth = 1;
      c.beginPath();
      for (let col = -2; col < cols; col++) {
        const gx = col * cell + driftX;
        c.moveTo(gx, 0);
        c.lineTo(gx, h);
      }
      for (let r = -2; r < rows; r++) {
        const gy = r * cell + driftY;
        c.moveTo(0, gy);
        c.lineTo(w, gy);
      }
      c.stroke();

      // 柔和水波椭圆环（宽屏避开右上最高分与右下鱼类图鉴）
      c.save();
      c.strokeStyle = isNight ? 'rgba(220,240,255,0.11)' : 'rgba(255,255,255,0.34)';
      c.lineWidth = 2;
      const wide = w >= 920;
      const cx = wide ? w * 0.64 : w * 0.49;
      const cy = wide ? h * 0.44 : h * 0.25;
      const rx = wide ? Math.min(w * 0.175, 210) : Math.min(w * 0.34, 155);
      const ry = wide ? Math.min(h * 0.205, 148) : Math.min(h * 0.125, 98);
      for (let i = 0; i < 3; i++) {
        const pulse = Math.sin(tt * 0.9 + i * 1.4) * 8;
        c.beginPath();
        c.ellipse(cx, cy, rx * (0.78 + i * 0.30) + pulse, ry * (0.78 + i * 0.30) + pulse * 0.6, -0.1, 0.2 + i * 0.4, 2.75 + i * 0.2);
        c.stroke();
      }
      c.restore();

      // 3. 睡莲、小花、夜塘荷灯、星空 / 花瓣氛围
      drawHeroLily(c, w * 0.06, h * 0.88, clamp(Math.min(w, h) * 0.068, 28, 56), 0.24 + Math.sin(tt * 0.4) * 0.04);
      drawHeroLily(c, w * 0.94, h * 0.18, clamp(Math.min(w, h) * 0.052, 22, 42), -0.35 + Math.cos(tt * 0.36) * 0.04);
      drawHeroLily(c, w * 0.92, h * 0.78, clamp(Math.min(w, h) * 0.044, 18, 36), 0.68);
      if (wide) {
        drawHeroLily(c, w * 0.44, h * 0.14, 30, -0.15);
        drawHeroFlower(c, w * 0.455, h * 0.125, 6.5, 'rgba(255,253,246,.95)');
      }
      drawHeroFlower(c, w * 0.095, h * 0.835, 7, 'rgba(255,253,246,.95)');
      drawHeroFlower(c, w * 0.91, h * 0.225, 6, 'rgba(255,234,242,.92)');
      drawHeroFlower(c, w * 0.885, h * 0.81, 5.5, 'rgba(255,244,218,.9)');

      if (targetStageId === 'night') {
        drawLotusLanternMotif(c, w * 0.56, h * 0.18, 16, 0.95);
        drawLotusLanternMotif(c, w * 0.90, h * 0.52, 14, 0.88);
        drawLotusLanternMotif(c, w * 0.43, h * 0.82, 13, 0.82);
        // 漂浮萤火虫
        for (let i = 0; i < 16; i++) {
          const sd = HERO_DECOR_SEEDS[i];
          const fx = ((sd.x + Math.sin(tt * (0.28 + sd.s * 0.2) + i) * 0.04 + 1) % 1) * w;
          const fy = ((sd.y + Math.cos(tt * (0.24 + sd.s * 0.18) + i * 1.9) * 0.035 + 1) % 1) * h;
          const blink = 0.28 + 0.72 * Math.pow(0.5 + 0.5 * Math.sin(tt * (1.8 + sd.s * 1.6) + i * 2.1), 2);
          const g = c.createRadialGradient(fx, fy, 0, fx, fy, 12 + sd.s * 8);
          g.addColorStop(0, 'rgba(255,246,160,' + (0.85 * blink) + ')');
          g.addColorStop(0.35, 'rgba(140,255,196,' + (0.35 * blink) + ')');
          g.addColorStop(1, 'rgba(140,255,196,0)');
          c.fillStyle = g;
          c.beginPath();
          c.arc(fx, fy, 12 + sd.s * 8, 0, TAU);
          c.fill();
        }
      } else if (targetStageId === 'starlight') {
        drawConstellationMotif(c, w * 0.52, h * 0.20, 0.4, 0.7, 0.9);
        drawConstellationMotif(c, w * 0.88, h * 0.44, 0.8, 0.2, 0.85);
        c.save();
        for (let i = 0; i < 22; i++) {
          const sd = HERO_DECOR_SEEDS[i];
          const sx = sd.x * w;
          const sy = sd.y * h;
          const tw = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(tt * (1.5 + sd.s * 2.2) + i * 1.7), 2);
          c.globalAlpha = tw;
          c.fillStyle = i % 3 === 0 ? '#ffe59c' : (i % 3 === 1 ? '#b8f0ff' : '#f2c6ff');
          drawStar(c, sx, sy, 3.2 + sd.s * 4.5, 4, 0.36, tt * 0.25 + i);
          c.fill();
        }
        c.restore();
      } else if (targetStageId === 'sunset') {
        c.save();
        for (let i = 0; i < 14; i++) {
          const sd = HERO_DECOR_SEEDS[i];
          const px = ((sd.x * w + tt * (18 + sd.s * 16) + Math.sin(tt + i) * 24) % (w + 60)) - 30;
          const py = ((sd.y * h + tt * (14 + sd.s * 12)) % (h + 60)) - 30;
          c.save();
          c.translate(px, py);
          c.rotate(tt * 0.8 + i);
          c.fillStyle = i % 2 === 0 ? 'rgba(255,212,216,0.72)' : 'rgba(255,232,190,0.68)';
          c.beginPath();
          c.ellipse(0, 0, 5 + sd.s * 3.5, 2.8 + sd.s * 1.8, 0, 0, TAU);
          c.fill();
          c.restore();
        }
        c.restore();
      }

      // 4. 池塘里漂浮的道具泡泡与悠闲游动的蓝鲸小鱼
      const fishScale = wide ? clamp(Math.min(w, h) / 760, 0.96, 1.28) : 0.82;
      const fishes = [
        { x: cx - rx * 0.38, y: cy - ry * 0.22, type: 'normal', phase: 0.4, face: 1, s: 1.05 },
        { x: cx + rx * 0.34, y: cy + ry * 0.10, type: 'gold', phase: 2.1, face: -1, s: 1.05 },
        { x: cx - rx * 0.12, y: cy + ry * 0.42, type: 'rainbow', phase: 3.3, face: 1, s: 1.02 },
        { x: cx + rx * 0.48, y: cy - ry * 0.42, type: 'puffer', phase: 4.5, face: -1, s: 0.96 },
      ];
      if (wide) {
        drawHeroToken(c, cx + rx * 0.92, cy + ry * 0.52, '🧲', '#ff7fa8', 16, time, 0.5);
        drawHeroToken(c, cx - rx * 0.96, cy - ry * 0.68, '🌟', '#ffd447', 16, time, 2.4);
      }
      for (const f of fishes) {
        const fx0 = f.x + Math.sin(tt * 0.78 + f.phase) * 14;
        const fy0 = f.y + Math.cos(tt * 1.05 + f.phase * 1.3) * 9;
        drawFishGraphic(c, fx0, fy0, FISH_BY_ID[f.type], time, f.phase, f.face, f.s * fishScale);
      }

      // 升腾水泡
      for (let i = 0; i < 12; i++) {
        const sd = HERO_DECOR_SEEDS[i + 12];
        const bx = (wide ? 0.36 : 0.05) * w + sd.x * (wide ? 0.62 : 0.9) * w;
        const rise = (tt * (14 + sd.s * 14) + i * 47) % (h * 0.65);
        const by = h * 0.92 - rise;
        const r = 2 + sd.s * 3.8;
        c.save();
        c.globalAlpha = (isNight ? 0.28 : 0.42) * (1 - rise / (h * 0.68));
        c.strokeStyle = isNight ? '#dff7ff' : '#ffffff';
        c.lineWidth = 1.4;
        c.beginPath();
        c.arc(bx + Math.sin(tt * 1.7 + i) * 7, by, r, 0, TAU);
        c.stroke();
        c.restore();
      }

      // 5. 动态巡游的长长猫猫（始终正立猫头 + 下巴双前爪 + 奶白大肚皮 + 双后脚 + 侧弯尾巴）
      const bodyWidth = wide ? clamp(Math.min(w, h) * 0.044, 28, 38) : 24;
      const segLen = bodyWidth * 0.62;
      const headT = tt * 0.46;
      const snakePts = buildHeroSnakePoints(headT, cx, cy, rx, ry, 21, segLen);
      const heroWing = assets && assets.getCatWing ? assets.getCatWing(skin.id) : null;
      const heroTail = assets && assets.getCatTail ? assets.getCatTail(skin.id) : null;
      const h0 = snakePts[0], h1 = snakePts[1], h2 = snakePts[2], h3 = snakePts[3];
      const htTip = snakePts[snakePts.length - 1];
      const htPrev = snakePts[snakePts.length - 2] || htTip;
      const hbx = htTip.x - htPrev.x;
      const hby = htTip.y - htPrev.y;

      if (heroWing) {
        drawSpriteWings(c, h3, h2.x - h3.x, h2.y - h3.y, heroWing, bodyWidth * 0.5, time);
      }
      if (heroTail) {
        drawTailSpriteBehind(c, htTip, hbx, hby, bodyWidth, skin, heroTail, time);
      }
      drawCatBodyAndTail(c, snakePts, [], skin, bodyWidth);
      drawHindFeetCap(c, htTip, hbx, hby, bodyWidth, skin);

      // 猫头投影 + 正立猫头 + 下巴双前爪
      const hp = h0;
      c.fillStyle = isNight ? 'rgba(6,14,26,.28)' : 'rgba(22,72,53,.13)';
      c.beginPath();
      c.ellipse(hp.x + 4, hp.y + bodyWidth * 0.42, bodyWidth * 0.92, bodyWidth * 0.48, 0.08, 0, TAU);
      c.fill();

      const headScale = bodyWidth / 24;
      c.save();
      c.translate(hp.x, hp.y);
      c.scale(headScale, headScale);
      drawCatHead(c, 0, -2, skin, {
        dead: false,
        blink: ((tt + 0.7) % 4.1) < 0.13,
        lookX: 0.9,
        lookY: 0.1,
        noRotate: true,
      });
      drawChinPaws(c, 0, -2, skin, 29.5, tt * 2.4);
      c.restore();

      // 6. 几颗轻柔闪闪星光（白天也清透可爱）
      if (targetStageId !== 'starlight') {
        c.save();
        c.fillStyle = isNight ? 'rgba(255,244,198,.85)' : 'rgba(255,253,246,.92)';
        for (let i = 0; i < 6; i++) {
          const sd = HERO_DECOR_SEEDS[i + 5];
          const sx = (wide ? 0.38 : 0.08) * w + sd.x * (wide ? 0.58 : 0.84) * w;
          const sy = 0.08 * h + sd.y * 0.78 * h;
          const tw = 0.25 + 0.55 * Math.sin(tt * 1.9 + i * 1.6);
          if (tw <= 0.06) continue;
          c.globalAlpha = tw;
          drawStar(c, sx, sy, 4 + sd.s * 3.5, 4, 0.38, tt * 0.3 + i);
          c.fill();
        }
        c.restore();
      }

      // 同步刷新鱼类图鉴微型画布
      drawLegendFish(time);
    }

    function sizeHeroCanvas() {
      const rect = els.heroCanvas.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) { hero.w = 0; hero.h = 0; return; }
      hero.w = rect.width;
      hero.h = rect.height;
      hero.dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pw = Math.max(1, Math.round(rect.width * hero.dpr));
      const ph = Math.max(1, Math.round(rect.height * hero.dpr));
      if (els.heroCanvas.width !== pw) els.heroCanvas.width = pw;
      if (els.heroCanvas.height !== ph) els.heroCanvas.height = ph;
    }
    function drawSkinPreviews() {
      $$('.skin-preview').forEach((cv) => {
        const skin = SKINS[cv.dataset.skin];
        if (!skin) return;
        const c = cv.getContext('2d');
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.clearRect(0, 0, cv.width, cv.height);
        const hasCustom = assets && assets.getCatHead(skin.id, false);
        c.save();
        if (hasCustom) {
          c.translate(cv.width / 2, cv.height * 0.54);
          drawCatHead(c, 0, 0, skin, { blink: false, dead: false, lookX: 0, lookY: 0, fitSize: cv.width * 0.96, noRotate: true });
        } else {
          c.translate(cv.width / 2, cv.height * 0.57);
          c.scale(1.9, 1.9);
          drawCatHead(c, 0, 0, skin, { blink: false, dead: false, lookX: 0, lookY: 0 });
        }
        c.restore();
      });
    }

    function drawOverCat() {
      const cv = els.overCat;
      const c = cv.getContext('2d');
      const skin = SKINS[settings.skin] || SKINS.starcat;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, cv.width, cv.height);
      const hasCustom = assets && assets.getCatHead(skin.id, true);
      c.save();
      if (hasCustom) {
        c.translate(cv.width / 2, cv.height * 0.54);
        c.rotate(-0.08);
        drawCatHead(c, 0, 0, skin, { blink: false, dead: true, lookX: 0, lookY: 0, fitSize: cv.width * 0.86, noRotate: true });
        c.fillStyle = '#8ed4ff';
        c.beginPath();
        c.ellipse(cv.width * 0.28, cv.height * 0.14, 5.2, 8.2, 0.25, 0, TAU);
        c.fill();
      } else {
        c.translate(cv.width / 2, cv.height * 0.56);
        c.scale(2.05, 2.05);
        drawCatHead(c, 0, 0, skin, { blink: false, dead: true, lookX: 0, lookY: 0 });
        c.fillStyle = '#8ed4ff';
        c.beginPath();
        c.ellipse(12.5, 3.6, 1.9, 2.8, 0.25, 0, TAU);
        c.fill();
      }
      c.restore();
    }

    if (assets && assets.onReady) {
      assets.onReady(() => {
        drawSkinPreviews();
        drawLegendFish(performance.now());
        if (!core.alive) drawOverCat();
      });
    }

    return {
      renderScene, renderHero, sizeHeroCanvas, updateFx,
      spawnEatFx, spawnPowerFx, spawnSmashFx, spawnDieFx, spawnCasualFx, spawnStageFx, spawnFishExpireFx,
      setStageTheme, updateStageTheme, getVisualHead,
      drawSkinPreviews, drawOverCat,
    };
  };
})();
