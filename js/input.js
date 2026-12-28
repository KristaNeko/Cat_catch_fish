/* 猫猫吃鱼 · 键盘、自适应浮动摇杆、触屏滑动与页面可见性（input.js） */
(function () {
  'use strict';

  const App = (window.CatFishApp = window.CatFishApp || {});

  // actions: { ui, startGame, resumeGame, pauseGame, togglePause, closeModal, queueDir }
  App.createInput = function createInput(actions) {
    const { ui, startGame, resumeGame, pauseGame, togglePause, closeModal, queueDir } = actions;
    const { appEl } = App.dom;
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

    // 轻触震动反馈（仅在已有真实用户手势后触发，不支持的设备静默忽略）
    function haptic(ms) {
      try {
        if (navigator && navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
        if (navigator && typeof navigator.vibrate === 'function') navigator.vibrate(ms || 8);
      } catch (err) { /* ignore */ }
    }

    // 下半屏自适应浮动虚拟摇杆 + 上半屏连续跟手滑动
    const joyEl = document.getElementById('joystick');
    const joyHintEl = document.getElementById('joystickHint');
    const JOY_EDGE = 70;     // 62px 半径 + 8px 边缘安全距，确保底座圆环不被切掉
    const JOY_MAX = 42;      // 摇杆帽最大视觉偏移
    const JOY_DEADZONE = 14; // 死区（px）
    const JOY_HYST = 1.22;   // 45° 对角线防抖迟滞比例
    const SWIPE_THRESHOLD = 18;

    let ctrl = null; // { id, mode: 'joystick'|'swipe', x, y, vx, vy, lastDir }

    function clamp(v, lo, hi) {
      return v < lo ? lo : (v > hi ? hi : v);
    }

    function pickJoystickDir(dx, dy, prevDir) {
      const dist = Math.hypot(dx, dy);
      if (dist < JOY_DEADZONE) return null;
      const ax = Math.abs(dx);
      const ay = Math.abs(dy);
      if (prevDir === 'left' || prevDir === 'right') {
        if (ay > ax * JOY_HYST) return dy > 0 ? 'down' : 'up';
        return dx > 0 ? 'right' : 'left';
      }
      if (prevDir === 'up' || prevDir === 'down') {
        if (ax > ay * JOY_HYST) return dx > 0 ? 'right' : 'left';
        return dy > 0 ? 'down' : 'up';
      }
      return ax > ay ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
    }

    function setJoyVisual(active, vx, vy, kx, ky, dir) {
      if (!joyEl) return;
      if (active) {
        joyEl.style.setProperty('--jx', vx.toFixed(1) + 'px');
        joyEl.style.setProperty('--jy', vy.toFixed(1) + 'px');
        joyEl.style.setProperty('--kx', kx.toFixed(1) + 'px');
        joyEl.style.setProperty('--ky', ky.toFixed(1) + 'px');
        if (dir) joyEl.dataset.dir = dir;
        else delete joyEl.dataset.dir;
        joyEl.classList.add('is-active');
      } else {
        joyEl.classList.remove('is-active');
        delete joyEl.dataset.dir;
        joyEl.style.setProperty('--kx', '0px');
        joyEl.style.setProperty('--ky', '0px');
      }
    }

    function resetControls() {
      ctrl = null;
      setJoyVisual(false, 0, 0, 0, 0, null);
    }

    // 阻止游玩时浏览器默认滚动/下拉刷新/双击缩放
    appEl.addEventListener('touchmove', (e) => {
      if (ui.mode === 'playing' && !ui.activeModal) {
        if (!(e.target && e.target.closest && e.target.closest('.modal-card, .overlay.is-open'))) {
          e.preventDefault();
        }
      }
    }, { passive: false });

    appEl.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' && !document.body.classList.contains('touch-ui')) {
        document.body.classList.add('touch-ui');
      }
      if (ui.mode !== 'playing' || ui.activeModal) return;
      if (e.isPrimary === false) return;
      const isTouchLike = e.pointerType === 'touch' || e.pointerType === 'pen' || document.body.classList.contains('touch-ui');
      if (!isTouchLike) return;
      if (e.target && e.target.closest && e.target.closest('button, .modal-card, .topbar, .stage-panel')) return;

      const x = e.clientX;
      const y = e.clientY;
      if (y >= window.innerHeight * 0.5) {
        // 下半屏任意处点按即唤出浮动摇杆
        const vx = clamp(x, JOY_EDGE, Math.max(JOY_EDGE, window.innerWidth - JOY_EDGE));
        const vy = clamp(y, JOY_EDGE, Math.max(JOY_EDGE, window.innerHeight - JOY_EDGE));
        ctrl = { id: e.pointerId, mode: 'joystick', x, y, vx, vy, lastDir: null };
        setJoyVisual(true, vx, vy, 0, 0, null);
        if (joyHintEl) joyHintEl.classList.add('is-hidden');
        try { appEl.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      } else {
        // 上半屏保留轻滑转向，不弹出摇杆遮挡视野
        ctrl = { id: e.pointerId, mode: 'swipe', x, y, vx: 0, vy: 0, lastDir: null };
      }
    });

    appEl.addEventListener('pointermove', (e) => {
      if (!ctrl || ctrl.id !== e.pointerId) return;
      if (ui.mode !== 'playing' || ui.activeModal) {
        resetControls();
        return;
      }
      const dx = e.clientX - ctrl.x;
      const dy = e.clientY - ctrl.y;

      if (ctrl.mode === 'joystick') {
        const dist = Math.hypot(dx, dy);
        const scale = dist > JOY_MAX ? JOY_MAX / dist : 1;
        const kx = dx * scale;
        const ky = dy * scale;
        const dir = pickJoystickDir(dx, dy, ctrl.lastDir);
        setJoyVisual(true, ctrl.vx, ctrl.vy, kx, ky, dir || ctrl.lastDir);
        if (dir && dir !== ctrl.lastDir) {
          ctrl.lastDir = dir;
          if (queueDir(dir)) haptic(7);
        }
        return;
      }

      // 上半屏连续跟手滑动
      if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_THRESHOLD) return;
      const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      ctrl.x = e.clientX;
      ctrl.y = e.clientY;
      if (dir !== ctrl.lastDir) {
        ctrl.lastDir = dir;
        if (queueDir(dir)) haptic(7);
      }
    });

    const releasePointer = (e) => {
      if (!ctrl || (e && ctrl.id !== e.pointerId)) return;
      resetControls();
    };
    appEl.addEventListener('pointerup', releasePointer);
    appEl.addEventListener('pointercancel', releasePointer);
    appEl.addEventListener('contextmenu', (e) => {
      if (ui.mode === 'playing' && document.body.classList.contains('touch-ui')) e.preventDefault();
    });
    window.addEventListener('blur', resetControls);

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && ui.mode === 'playing') pauseGame();
    });

    document.addEventListener('pointerdown', () => {
      if (settings.sound) AudioFX.unlock();
    }, { capture: true, passive: true });

    return { KEY_MAP, resetControls };
  };
})();
