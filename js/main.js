/* 猫猫吃鱼 · 界面状态、游戏流程与主循环（main.js）
 * 画面在 render.js，声音在 audio.js，输入在 input.js，本机存储在 storage.js。
 * 规则只通过 CatFishCore 的纯函数调用；本文件不包含任何规则计算。
 */
(function () {
  'use strict';

  const Core = window.CatFishCore;
  const App = window.CatFishApp;
  if (!Core || !App || !App.createRenderer || !App.createInput) {
    console.error('猫猫吃鱼启动失败：请确认 js/ 下的脚本按 index.html 的顺序加载。');
    return;
  }

  const { els, $$ } = App.dom;
  const settings = App.settings;
  const AudioFX = App.audio;
  const sfx = AudioFX;
  const { SKINS, storage } = App;

  const SOUND_ON_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11.2 4.8 6.6 8.6H3.4v6.8h3.2l4.6 3.8V4.8Z" fill="currentColor"/><path d="M15.2 8.5a4.4 4.4 0 0 1 0 7M18 5.8a8.2 8.2 0 0 1 0 12.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  const SOUND_OFF_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11.2 4.8 6.6 8.6H3.4v6.8h3.2l4.6 3.8V4.8Z" fill="currentColor"/><path d="m15.6 9.4 5.2 5.2m0-5.2-5.2 5.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

  // ------------------------------------------------------------------ 状态
  const ui = {
    mode: 'menu',
    activeModal: null,
    modalOpener: null,
    best: 0,
    scores: [],
    latestTime: 0,
  };

  // core 对象在整局生命周期内保持同一引用（渲染器持有它）；重开 / 回主页时用 Object.assign 重置内容。
  const core = Core.createGame({ difficulty: settings.difficulty, casual: settings.casual });
  const camera = { x: 0, y: 0 };
  const view = { w: 0, h: 0, dpr: 1, zoom: 1 };
  const fx = {
    pop: 0,        // 吃鱼时猫头弹一下（1 → 0）
    hurt: 0,       // 受击红色渐隐（1 → 0）
    shake: { t: 0, dur: 0.42, mag: 10 },
    particles: [],
    rings: [],
    floats: [],
  };
  // 平滑插值状态：在两个逻辑 tick 之间让猫头/尾巴顺滑移动，不跳格。
  const smooth = { alpha: 1, prevHead: null, prevTail: null, tailPopped: false };
  const stageState = { id: 'morning', index: 1 };
  let menuStageId = 'morning';
  const state = { core, camera, fx, view, ui, settings, smooth, stageState };
  const renderer = App.createRenderer(state);
  const {
    renderScene, renderHero, sizeHeroCanvas, updateFx,
    spawnEatFx, spawnPowerFx, spawnSmashFx, spawnDieFx, spawnCasualFx, spawnStageFx, spawnFishExpireFx,
    setStageTheme, updateStageTheme, getVisualHead,
    drawSkinPreviews, drawOverCat,
  } = renderer;

  let accumulator = 0;
  let lastFrame = 0;
  let toastTimer = 0;
  let clearArmed = false;
  let clearConfirmTimer = 0;
  let inputCtrl = null;
  const hudCache = { len: null, score: null, best: null, fxSig: null, stageSig: null };

  function resetCore() {
    Object.assign(core, Core.createGame({ difficulty: settings.difficulty, casual: settings.casual }));
  }

  // ------------------------------------------------------------------ 设置、成绩与界面同步
  function updateSoundButton() {
    els.btnSound.innerHTML = settings.sound ? SOUND_ON_SVG : SOUND_OFF_SVG;
    els.btnSound.setAttribute('aria-pressed', String(settings.sound));
    els.btnSound.setAttribute('aria-label', settings.sound ? '关闭音效' : '开启音效');
    els.btnSound.title = settings.sound ? '音效：开（点击关闭）' : '音效：关（点击开启）';
  }

  function syncSettingsUI() {
    $$('.diff-option, .menu-diff-pill').forEach((btn) => {
      btn.setAttribute('aria-checked', String(btn.dataset.difficulty === settings.difficulty));
    });
    $$('.skin-option, .menu-skin-chip').forEach((btn) => {
      btn.setAttribute('aria-checked', String(btn.dataset.skin === settings.skin));
    });
    els.setSound.setAttribute('aria-checked', String(settings.sound));
    if (els.setMusic) els.setMusic.setAttribute('aria-checked', String(settings.music));
    els.setGrid.setAttribute('aria-checked', String(settings.grid));
    if (els.setCasual) els.setCasual.setAttribute('aria-checked', String(settings.casual));
    const btnMenuCasual = document.getElementById('btnMenuCasual');
    if (btnMenuCasual) btnMenuCasual.setAttribute('aria-checked', String(settings.casual));
    $$('.stage-pill').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.previewStage === menuStageId));
    });
    const pct = Math.round(settings.volume * 100);
    els.setVolume.value = String(pct);
    els.setVolume.style.setProperty('--vol', pct + '%');
    els.setVolumeOut.textContent = pct + '%';
    els.volumeWrap.classList.toggle('is-disabled', !settings.sound);
    els.setVolume.disabled = !settings.sound;
    updateSoundButton();
  }

  function applyMenuPreviewStage(stageId, instant) {
    const valid = Core.STAGES.some((s) => s.id === stageId);
    menuStageId = valid ? stageId : 'morning';
    if (ui.mode === 'menu') {
      document.body.dataset.stage = menuStageId;
      setStageTheme(menuStageId, !!instant);
      if (App.bgm && App.bgm.setTrack) App.bgm.setTrack(menuStageId, !!instant);
    }
    $$('.stage-pill').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.previewStage === menuStageId));
    });
  }

  function updateHUD(force) {
    const lenText = Core.formatNumber(core.length);
    const scoreText = Core.formatNumber(core.score);
    const bestText = ui.best > 0 ? Core.formatNumber(ui.best) : '—';

    if (force || hudCache.len !== lenText) {
      els.hudLength.textContent = lenText;
      if (!force && hudCache.len !== null) bumpEl(els.hudLength);
      hudCache.len = lenText;
    }
    if (force || hudCache.score !== scoreText) {
      els.hudScore.textContent = scoreText;
      if (!force && hudCache.score !== null) bumpEl(els.hudScore);
      hudCache.score = scoreText;
    }
    if (force || hudCache.best !== bestText) {
      els.hudBest.textContent = bestText;
      hudCache.best = bestText;
    }

    const fmtRemain = (ms) => (ms <= 2000 ? (ms / 1000).toFixed(1) + ' 秒' : Math.ceil(ms / 1000) + ' 秒');
    const sig = Core.EFFECT_KEYS.map((k) => {
      const rem = core.effects[k] || 0;
      return rem > 0 ? fmtRemain(rem) : '0';
    }).join('|') + '|' + (core.casual ? '1' : '0');
    if (force || sig !== hudCache.fxSig) {
      hudCache.fxSig = sig;
      let html = '';
      if (core.casual) {
        html += '<span class="fx fx--casual" style="--fx:#4f82bd">' +
          '<span class="fx-icon">🎈</span>' +
          '<span class="fx-name">休闲模式</span></span>';
      }
      for (const def of Core.POWER_TYPES) {
        const rem = core.effects[def.effect];
        if (rem > 0) {
          html += '<span class="fx' + (rem <= 2000 ? ' fx--ending' : '') + '" style="--fx:' + def.color + '">' +
            '<span class="fx-icon">' + def.icon + '</span>' +
            '<span class="fx-name">' + def.name + '</span>' +
            '<span class="fx-steps">' + fmtRemain(rem) + '</span></span>';
        }
      }
      els.effects.innerHTML = html;
    }

    // 阶段进度侧边栏与全局主题同步
    if (Core.getStageInfo) {
      const info = Core.getStageInfo(core.score);
      const st = info.stage;
      const pct = Math.round(info.progress * 100);
      const nextText = info.next
        ? ('距「' + info.next.name + '」还差 ' + Math.max(0, info.next.minScore - core.score) + ' 分')
        : '已达最高阶段 ✦';
      const stageSig = st.id + '|' + pct + '|' + nextText;
      if (force || stageSig !== hudCache.stageSig) {
        hudCache.stageSig = stageSig;
        if (ui.mode !== 'menu') document.body.dataset.stage = st.id;
        if (els.stageIcon) els.stageIcon.textContent = st.icon;
        if (els.stageName) els.stageName.textContent = st.name;
        if (els.stageBadge) els.stageBadge.textContent = '阶段 ' + st.index + ' / ' + info.total;
        if (els.stageBar) els.stageBar.style.width = pct + '%';
        if (els.stageNext) els.stageNext.textContent = nextText;
        if (els.stageDesc) els.stageDesc.textContent = st.desc || '';
      }
      if (ui.mode === 'playing' && st.index > stageState.index) {
        stageState.id = st.id;
        stageState.index = st.index;
        setStageTheme(st.id, false);
        if (App.bgm && App.bgm.setTrack) App.bgm.setTrack(st.id, false);
        spawnStageFx(st);
        sfx.stageUp();
        showToast(st.icon + ' 进入新阶段：' + st.name + '！');
      } else if (ui.mode !== 'menu' && st.id !== stageState.id) {
        stageState.id = st.id;
        stageState.index = st.index;
        setStageTheme(st.id, force);
        if (App.bgm && App.bgm.setTrack) App.bgm.setTrack(st.id, force);
      }
    }

    // 玩了 180 步之后，底部键位提示淡下去，不抢画面
    if (ui.mode === 'playing') {
      els.playHint.classList.toggle('is-faded', core.steps > 180);
    } else {
      els.playHint.classList.remove('is-faded');
    }
  }

  function bumpEl(el) {
    el.classList.remove('bump');
    // 触发重排，让动画可以连续重新开始
    void el.offsetWidth;
    el.classList.add('bump');
  }

  function updateMenuBest() {
    els.menuBest.textContent = ui.best > 0 ? Core.formatNumber(ui.best) : '—';
  }

  // ------------------------------------------------------------------ 状态切换
  function setMode(next) {
    ui.mode = next;
    document.body.dataset.state = next;
    els.screenMenu.classList.toggle('is-open', next === 'menu');
    els.screenPause.classList.toggle('is-open', next === 'paused');
    els.screenOver.classList.toggle('is-open', next === 'over');
    els.screenMenu.setAttribute('aria-hidden', String(next !== 'menu'));
    els.screenPause.setAttribute('aria-hidden', String(next !== 'paused'));
    els.screenOver.setAttribute('aria-hidden', String(next !== 'over'));
    if (next !== 'playing' && inputCtrl && inputCtrl.resetControls) inputCtrl.resetControls();
    if (App.bgm && App.bgm.setMode) App.bgm.setMode(next);
    if (next !== 'paused' && next !== 'over') blurActive();
  }

  function blurActive() {
    const a = document.activeElement;
    if (a && a !== document.body && typeof a.blur === 'function') a.blur();
  }

  function snapCamera() {
    smooth.prevHead = null;
    smooth.prevTail = null;
    smooth.tailPopped = false;
    smooth.alpha = 1;
    const head = core.body.at(0);
    camera.x = (head.x + 0.5) * Core.CELL;
    camera.y = (head.y + 0.5) * Core.CELL;
  }

  function resetStage(instant) {
    stageState.id = 'morning';
    stageState.index = 1;
    document.body.dataset.stage = 'morning';
    setStageTheme('morning', instant !== false);
    if (App.bgm && App.bgm.setTrack) App.bgm.setTrack('morning', instant !== false);
  }

  function clearFx() {
    fx.particles.length = 0;
    fx.rings.length = 0;
    fx.floats.length = 0;
    fx.pop = 0;
    fx.hurt = 0;
    fx.shake.t = 0;
    els.flash.style.opacity = '0';
  }

  function resetHudCache() {
    hudCache.len = null;
    hudCache.score = null;
    hudCache.best = null;
    hudCache.fxSig = null;
    hudCache.stageSig = null;
  }

  // ------------------------------------------------------------------ 游戏流程
  function startGame() {
    if (ui.activeModal) closeModal();
    AudioFX.unlock();
    clearFx();
    resetCore();
    resetStage(true);
    accumulator = 0;
    lastFrame = performance.now();
    snapCamera();
    resetHudCache();
    setMode('playing');
    updateHUD(true);
    updateMenuBest();
    sfx.start();
  }

  function pauseGame() {
    if (ui.mode !== 'playing') return;
    setMode('paused');
    sfx.ui();
  }

  function resumeGame() {
    if (ui.mode !== 'paused') return;
    if (ui.activeModal) closeModal();
    accumulator = 0;
    lastFrame = performance.now();
    setMode('playing');
    updateHUD(true);
    sfx.ui();
  }

  function togglePause() {
    if (ui.mode === 'playing') pauseGame();
    else if (ui.mode === 'paused') resumeGame();
  }

  function goMenu() {
    if (ui.activeModal) closeModal();
    clearFx();
    resetCore();
    resetStage(true);
    accumulator = 0;
    resetHudCache();
    snapCamera();
    setMode('menu');
    applyMenuPreviewStage(menuStageId, true);
    updateHUD(true);
    updateMenuBest();
    sizeHeroCanvas();
    sfx.ui();
  }

  function recordRun() {
    // 与设置文案一致：本局开启过休闲模式则不计入最高纪录与排行榜。
    if (core.casual || core.usedCasual) return false;
    const isRecord = core.length > ui.best;
    if (isRecord) ui.best = core.length;
    const entry = {
      length: core.length,
      score: core.score,
      eaten: core.eaten,
      difficulty: core.difficulty,
      time: Date.now(),
    };
    ui.latestTime = entry.time;
    ui.scores = storage.sanitizeScores(ui.scores.concat([entry]));
    storage.saveRecords(ui);
    return isRecord;
  }

  function fillOverScreen(isRecord) {
    els.overLength.textContent = Core.formatNumber(core.length);
    els.overScore.textContent = Core.formatNumber(core.score);
    els.overFish.textContent = Core.formatNumber(core.eaten);
    els.overBest.textContent = ui.best > 0 ? Core.formatNumber(ui.best) : '—';
    els.overNewRecord.hidden = !isRecord;
    if (els.overTitle) {
      els.overTitle.textContent = core.deathCause === 'obstacle' ? '咚！撞到障碍物啦！' : '哎呀，吃到自己啦！';
    }
    if (els.overSub) {
      els.overSub.textContent = core.deathCause === 'obstacle'
        ? '小心绕开池塘里的石头和浮木哦。'
        : '没关系，猫猫最擅长从头再来。';
    }
    if (els.overCasualNote) els.overCasualNote.hidden = !(core.casual || core.usedCasual);
    const emoji = { normal: '🐟', gold: '🐠', rainbow: '🌈', puffer: '🐡' };
    els.overBreakdown.innerHTML = Core.FISH_TYPES.map((t) => {
      const n = core.eatenByType[t.id] || 0;
      return '<span class="bd-chip' + (n > 0 ? '' : ' is-zero') + '"><span>' + emoji[t.id] + '</span><b>' + t.name + ' × ' + n + '</b></span>';
    }).join('');
    drawOverCat();
  }

  function endGame() {
    if (ui.mode !== 'playing') return;
    const isRecord = recordRun();
    fillOverScreen(isRecord);
    setMode('over');
    updateHUD(true);
    updateMenuBest();
    if (isRecord) {
      window.setTimeout(() => { if (ui.mode === 'over') sfx.record(); }, 560);
    }
  }

  function handleEvents(events) {
    for (const ev of events) {
      if (ev.type === 'eat') {
        spawnEatFx(ev);
        fx.pop = ev.fishId === 'puffer' ? 0.55 : 1;
        sfx.eat(ev.fishId);
      } else if (ev.type === 'power') {
        spawnPowerFx(ev);
        if (ev.powerId === 'bomb') {
          fx.pop = 0.45;
          fx.hurt = 0.35;
          fx.shake.t = Math.min(0.32, fx.shake.dur);
        } else {
          fx.pop = 0.7;
        }
        sfx.power(ev.powerId);
      } else if (ev.type === 'smash') {
        if (spawnSmashFx) spawnSmashFx(ev);
        fx.pop = 0.72;
        fx.shake.t = Math.min(0.24, fx.shake.dur);
        if (sfx.smash) sfx.smash();
      } else if (ev.type === 'fishExpire') {
        if (spawnFishExpireFx) spawnFishExpireFx(ev);
      } else if (ev.type === 'die') {
        spawnDieFx(ev);
        fx.shake.t = fx.shake.dur;
        fx.hurt = 1;
        fx.pop = 0;
        sfx.die();
      } else if (ev.type === 'casual') {
        // 休闲模式：不结束、不记死亡，只给柔和的保护提示与短暂无敌。
        spawnCasualFx(ev);
        fx.pop = 0.35;
        fx.hurt = 0.22;
        fx.shake.t = Math.min(0.22, fx.shake.dur);
        sfx.casual();
      }
    }
  }

  function queueDir(dir) {
    if (ui.mode !== 'playing' || ui.activeModal) return false;
    return Core.queueDir(core, dir);
  }

  // ------------------------------------------------------------------ 弹窗 & 排行榜界面
  function resetClearConfirm() {
    clearArmed = false;
    window.clearTimeout(clearConfirmTimer);
    els.btnClearScores.classList.remove('is-danger');
    els.btnClearScores.textContent = '清空纪录';
  }

  function renderScoresModal() {
    els.scoreBest.textContent = ui.best > 0 ? Core.formatNumber(ui.best) : '—';
    if (!ui.scores.length) {
      els.scoreList.innerHTML = '';
      els.scoreEmpty.hidden = false;
      els.btnClearScores.disabled = true;
      resetClearConfirm();
      return;
    }
    els.scoreEmpty.hidden = true;
    els.btnClearScores.disabled = false;
    els.scoreList.innerHTML = ui.scores.map((e, i) => {
      const latest = e.time === ui.latestTime ? ' is-latest' : '';
      const diff = Core.DIFFICULTIES[e.difficulty] || Core.DIFFICULTIES.normal;
      return '<li class="score-row' + latest + '">' +
        '<span class="score-rank">' + (i + 1) + '</span>' +
        '<span class="score-main"><strong>' + Core.formatNumber(e.length) + '</strong><em>格</em></span>' +
        '<span class="score-side"><span class="score-points">' + Core.formatNumber(e.score) + ' 分</span>' +
        '<span class="score-meta">' + diff.name + ' · ' + storage.formatWhen(e.time) + '</span></span>' +
        '</li>';
    }).join('');
    resetClearConfirm();
  }

  const modalEls = { settings: els.modalSettings, scores: els.modalScores, help: els.modalHelp };

  function openModal(name, opener) {
    const el = modalEls[name];
    if (!el) return;
    // 游戏中点开设置 / 排行榜 / 玩法说明时先暂停，避免在弹窗后面继续走位撞到自己。
    if (ui.mode === 'playing') pauseGame();
    for (const key in modalEls) {
      modalEls[key].classList.remove('is-open');
      modalEls[key].setAttribute('aria-hidden', 'true');
    }
    ui.activeModal = name;
    ui.modalOpener = opener || document.activeElement;
    if (name === 'settings') {
      syncSettingsUI();
      drawSkinPreviews();
    } else if (name === 'scores') {
      renderScoresModal();
    }
    el.classList.add('is-open');
    el.setAttribute('aria-hidden', 'false');
    sfx.ui();
    const card = el.querySelector('.modal-card');
    if (card) {
      card.setAttribute('tabindex', '-1');
      window.setTimeout(() => {
        if (ui.activeModal === name) card.focus({ preventScroll: true });
      }, 70);
    }
  }

  function closeModal() {
    if (!ui.activeModal) return;
    const el = modalEls[ui.activeModal];
    if (el) {
      el.classList.remove('is-open');
      el.setAttribute('aria-hidden', 'true');
    }
    ui.activeModal = null;
    resetClearConfirm();
    sfx.ui();
    const opener = ui.modalOpener;
    ui.modalOpener = null;
    if (opener && typeof opener.focus === 'function' && opener.offsetParent !== null) {
      window.setTimeout(() => { if (!ui.activeModal) opener.focus({ preventScroll: true }); }, 60);
    } else {
      blurActive();
    }
  }

  function showToast(text) {
    els.toast.textContent = text;
    els.toast.classList.add('is-show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => els.toast.classList.remove('is-show'), 2100);
  }

  // ------------------------------------------------------------------ 按钮事件
  function openFromButton(name, btn) {
    openModal(name, btn);
  }

  els.btnStart.addEventListener('click', startGame);
  els.btnAgain.addEventListener('click', startGame);
  els.btnResume.addEventListener('click', resumeGame);
  els.btnRestartFromPause.addEventListener('click', startGame);
  els.btnMenuFromPause.addEventListener('click', goMenu);
  els.btnMenuFromOver.addEventListener('click', goMenu);
  els.btnPause.addEventListener('click', () => { pauseGame(); });
  els.btnSettings.addEventListener('click', () => openFromButton('settings', els.btnSettings));
  els.btnHelp.addEventListener('click', () => openFromButton('help', els.btnHelp));
  els.btnScores.addEventListener('click', () => openFromButton('scores', els.btnScores));
  els.btnPauseSettings.addEventListener('click', () => openFromButton('settings', els.btnPauseSettings));
  els.btnScoresOver.addEventListener('click', () => openFromButton('scores', els.btnScoresOver));

  els.btnSound.addEventListener('click', () => {
    settings.sound = !settings.sound;
    storage.saveSettings();
    syncSettingsUI();
    AudioFX.applyVolume();
    if (settings.sound) {
      AudioFX.unlock();
      sfx.ui();
    }
    els.btnSound.blur();
  });

  $$('[data-close]').forEach((btn) => {
    btn.addEventListener('click', closeModal);
  });

  for (const key in modalEls) {
    const layer = modalEls[key];
    layer.addEventListener('click', (e) => {
      if (e.target === layer) closeModal();
    });
  }

  // 设置 & 主菜单快捷选择（双向同步）
  $$('.diff-option, .menu-diff-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.difficulty;
      if (!Core.DIFFICULTIES[id] || settings.difficulty === id) return;
      settings.difficulty = id;
      storage.saveSettings();
      Core.setDifficulty(core, id);
      syncSettingsUI();
      sfx.ui();
    });
  });

  $$('.skin-option, .menu-skin-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.skin;
      if (!SKINS[id] || settings.skin === id) return;
      settings.skin = id;
      storage.saveSettings();
      syncSettingsUI();
      sfx.ui();
    });
  });

  $$('.stage-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      const stageId = btn.dataset.previewStage;
      if (!stageId) return;
      AudioFX.unlock();
      if (menuStageId === stageId) return;
      applyMenuPreviewStage(stageId, false);
      sfx.ui();
    });
  });

  const btnMenuPowers = document.getElementById('btnMenuPowers');
  if (btnMenuPowers) {
    btnMenuPowers.addEventListener('click', () => {
      openModal('help', btnMenuPowers);
      sfx.ui();
    });
  }

  function toggleCasualMode() {
    settings.casual = !settings.casual;
    storage.saveSettings();
    Core.setCasual(core, settings.casual);
    syncSettingsUI();
    updateHUD(true);
    sfx.ui();
  }

  const btnMenuCasual = document.getElementById('btnMenuCasual');
  if (btnMenuCasual) {
    btnMenuCasual.addEventListener('click', toggleCasualMode);
  }

  els.setSound.addEventListener('click', () => {
    settings.sound = !settings.sound;
    storage.saveSettings();
    syncSettingsUI();
    AudioFX.applyVolume();
    if (settings.sound) {
      AudioFX.unlock();
      sfx.ui();
    }
  });

  if (els.setMusic) {
    els.setMusic.addEventListener('click', () => {
      settings.music = !settings.music;
      storage.saveSettings();
      syncSettingsUI();
      if (App.bgm && App.bgm.syncVolume) App.bgm.syncVolume();
      if (settings.sound) {
        AudioFX.unlock();
        sfx.ui();
      }
    });
  }

  els.setGrid.addEventListener('click', () => {
    settings.grid = !settings.grid;
    storage.saveSettings();
    syncSettingsUI();
    sfx.ui();
  });

  // 休闲模式：撞到自己不会结束，长度减半并获得短暂无敌
  if (els.setCasual) {
    els.setCasual.addEventListener('click', toggleCasualMode);
  }

  els.setVolume.addEventListener('input', () => {
    const v = App.util.clamp(Number(els.setVolume.value) / 100, 0, 1);
    settings.volume = v;
    const pct = Math.round(v * 100);
    els.setVolume.style.setProperty('--vol', pct + '%');
    els.setVolumeOut.textContent = pct + '%';
    storage.saveSettings();
    AudioFX.applyVolume();
  });
  els.setVolume.addEventListener('change', () => {
    if (settings.sound) sfx.ui();
  });

  els.btnClearScores.addEventListener('click', () => {
    if (!ui.scores.length) return;
    if (!clearArmed) {
      clearArmed = true;
      els.btnClearScores.classList.add('is-danger');
      els.btnClearScores.textContent = '再点一次确认';
      window.clearTimeout(clearConfirmTimer);
      clearConfirmTimer = window.setTimeout(resetClearConfirm, 2600);
      sfx.ui();
      return;
    }
    window.clearTimeout(clearConfirmTimer);
    clearArmed = false;
    ui.scores = [];
    ui.best = 0;
    ui.latestTime = 0;
    storage.saveRecords(ui);
    resetClearConfirm();
    renderScoresModal();
    hudCache.best = null;
    updateHUD(true);
    updateMenuBest();
    showToast('排行榜已清空');
    sfx.ui();
  });

  // ------------------------------------------------------------------ 输入
  inputCtrl = App.createInput({
    ui, settings, audio: AudioFX,
    startGame, resumeGame, pauseGame, togglePause, closeModal, queueDir,
  });

  // ------------------------------------------------------------------ 进场 & 主循环
  function resize() {
    view.w = window.innerWidth;
    view.h = window.innerHeight;
    view.dpr = Math.min(window.devicePixelRatio || 1, 2);
    els.canvas.width = Math.max(1, Math.round(view.w * view.dpr));
    els.canvas.height = Math.max(1, Math.round(view.h * view.dpr));
    // 拉近视角，让 1280×800 屏幕约呈现 35×22 格（每格约 36px），转弯对齐更清楚
    view.zoom = Math.max(1.0, Math.min(1.6, Math.min(view.w / 840, view.h / 520)));
    sizeHeroCanvas();
  }

  let resizeRaf = 0;
  window.addEventListener('resize', () => {
    if (resizeRaf) cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = 0;
      resize();
    });
  });

  if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) {
    document.body.classList.add('touch-ui');
  }

  function frame(now) {
    window.requestAnimationFrame(frame);
    if (!lastFrame) lastFrame = now;
    let dtMs = now - lastFrame;
    lastFrame = now;
    if (!(dtMs >= 0)) dtMs = 0;
    const dtSec = Math.min(dtMs, 80) / 1000;

    if (ui.mode === 'playing') {
      const clampedDt = Math.min(dtMs, 1000);
      if (Core.updateEffectTimers && clampedDt > 0) {
        Core.updateEffectTimers(core, clampedDt);
      }
      if (Core.updateFishTimers && clampedDt > 0) {
        if (Core.updateFishTimers(core, clampedDt) > 0) {
          handleEvents(Core.drainEvents(core));
        }
      }
      accumulator = Math.min(accumulator + clampedDt, 1000);
      let guard = 0;
      while (ui.mode === 'playing' && accumulator >= core.tickMs && guard++ < 80) {
        accumulator -= core.tickMs;
        const h0 = core.body.at(0);
        const t0 = core.body.at(core.body.size - 1);
        const oldSize = core.body.size;
        const prevH = h0 ? { x: h0.x, y: h0.y } : null;
        const prevT = t0 ? { x: t0.x, y: t0.y } : null;
        const alive = Core.step(core);
        handleEvents(Core.drainEvents(core));
        if (!alive) {
          smooth.prevHead = null;
          smooth.prevTail = null;
          smooth.tailPopped = false;
          smooth.alpha = 1;
          endGame();
          break;
        }
        smooth.prevHead = prevH;
        smooth.prevTail = prevT;
        smooth.tailPopped = (core.body.size === oldSize);
      }
      if (ui.mode === 'playing') {
        smooth.alpha = Math.max(0, Math.min(1, accumulator / Math.max(1, core.tickMs)));
      }
    }

    // 镜头平滑跟随插值后的猫头视觉位置（重开 / 回主页时会直接对齐）
    const vh = getVisualHead();
    const k = 1 - Math.exp(-dtSec * 11);
    camera.x += (vh.x - camera.x) * k;
    camera.y += (vh.y - camera.y) * k;

    updateStageTheme(dtSec);
    updateFx(dtSec);
    updateHUD(false);
    renderScene(now);
    if (ui.mode === 'menu') renderHero(now);
  }

  function init() {
    storage.loadRecords(ui);
    resetCore();
    resetStage(true);
    snapCamera();
    resize();
    syncSettingsUI();
    drawSkinPreviews();
    updateHUD(true);
    updateMenuBest();
    document.body.dataset.state = 'menu';
    lastFrame = performance.now();
    window.requestAnimationFrame(frame);
  }

  // 给浏览器自动化 / 手动调试留出的只读观察入口（不参与游戏逻辑）。
  App.instance = {
    state,
    renderer,
    actions: { startGame, pauseGame, resumeGame, togglePause, goMenu, endGame, queueDir, handleEvents },
  };

  init();

  // PWA：仅在 http(s) 下注册 Service Worker；file:// 直接打开时跳过，游戏仍完整可玩。
  if ('serviceWorker' in navigator && /^https?:$/.test(window.location.protocol)) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch((err) => {
        console.warn('Service Worker 注册失败（不影响游玩）：', err);
      });
    });
  }
})();
