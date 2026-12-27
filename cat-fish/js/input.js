/* 猫猫吃鱼 · 键盘、触屏滑动、方向盘与页面可见性（input.js） */
(function () {
  'use strict';

  const App = (window.CatFishApp = window.CatFishApp || {});

  // actions: { ui, startGame, resumeGame, pauseGame, togglePause, closeModal, queueDir }
  App.createInput = function createInput(actions) {
    const { ui, startGame, resumeGame, pauseGame, togglePause, closeModal, queueDir } = actions;
    const { $$, appEl } = App.dom;
    const settings = App.settings;
    const AudioFX = App.audio;

    const KEY_MAP = {
      ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
      KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right',
    };

    window.addEventListener('keydown', (e) => {
      const code = e.code;

      if (ui.activeModal) {
        if (code === 'Escape') {
          e.preventDefault();
          closeModal();
        }
        return;
      }

      if (code === 'KeyP' || code === 'Escape') {
        if (e.repeat) return;
        if (ui.mode === 'playing' || ui.mode === 'paused') {
          e.preventDefault();
          togglePause();
        }
        return;
      }

      if (ui.mode === 'playing') {
        const dir = KEY_MAP[code];
        if (dir) {
          if (e.ctrlKey || e.metaKey || e.altKey) return;
          e.preventDefault();
          queueDir(dir);
          return;
        }
        if (code === 'Space') e.preventDefault();
        return;
      }

      if (code === 'Enter' || code === 'NumpadEnter' || code === 'Space') {
        const tag = e.target && e.target.tagName;
        if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'A') return;
        if (e.repeat) return;
        if (ui.mode === 'menu' || ui.mode === 'over') {
          e.preventDefault();
          startGame();
        } else if (ui.mode === 'paused') {
          e.preventDefault();
          resumeGame();
        }
      }
    });

    // 触屏滑动
    let swipeStart = null;
    appEl.addEventListener('touchstart', (e) => {
      if (!document.body.classList.contains('touch-ui')) document.body.classList.add('touch-ui');
      if (ui.mode !== 'playing' || ui.activeModal || e.touches.length !== 1) { swipeStart = null; return; }
      if (e.target && e.target.closest && e.target.closest('button')) { swipeStart = null; return; }
      const t = e.touches[0];
      swipeStart = { x: t.clientX, y: t.clientY };
    }, { passive: true });

    appEl.addEventListener('touchend', (e) => {
      if (!swipeStart) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - swipeStart.x;
      const dy = t.clientY - swipeStart.y;
      swipeStart = null;
      if (ui.mode !== 'playing') return;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return;
      if (Math.abs(dx) > Math.abs(dy)) queueDir(dx > 0 ? 'right' : 'left');
      else queueDir(dy > 0 ? 'down' : 'up');
    }, { passive: true });

    appEl.addEventListener('touchcancel', () => { swipeStart = null; }, { passive: true });

    // 方向盘
    $$('.dpad-btn').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (queueDir(btn.dataset.dir)) {
          btn.classList.add('is-pressed');
          window.setTimeout(() => btn.classList.remove('is-pressed'), 110);
        }
      });
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && ui.mode === 'playing') pauseGame();
    });

    document.addEventListener('pointerdown', () => {
      if (settings.sound) AudioFX.unlock();
    }, { capture: true, passive: true });

    return { KEY_MAP };
  };
})();
