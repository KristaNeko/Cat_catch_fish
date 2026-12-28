/* 猫猫吃鱼 · 本机存储、设置、皮肤与成绩（storage.js） */
(function () {
  'use strict';

  const Core = window.CatFishCore;
  const App = (window.CatFishApp = window.CatFishApp || {});
  if (!Core) {
    console.error('CatFishCore 没有加载：请先加载 js/config.js、body.js、world.js、logic.js。');
    return;
  }

  const STORAGE_KEYS = {
    settings: 'catfish_settings_v1',
    scores: 'catfish_scores_v1',
    best: 'catfish_best_v1',
  };

  const SKINS = {
    starcat: {
      id: 'starcat', name: '星芒猫猫',
      body: '#7461c4', light: '#a99bf0', outline: '#3b2858', stripe: '#6452a2',
      belly: '#fdf5f0', muzzle: '#fff8f6', earInner: '#f4b6e0', nose: '#e99ab8',
      cheek: '#ffa8cf', eye: '#b95be0', pupil: '#3a1a52', lightEye: true,
      whisker: 'rgba(84,60,126,.45)', blaze: false,
      paw: '#fff9f5', pawOutline: '#3b2858', pawPad: '#f2a8c8', cuff: '#5c4b9e', frill: '#f6f2ff',
    },
    dragoncat: {
      id: 'dragoncat', name: '白龙猫猫',
      body: '#ede8f4', light: '#fbf9ff', outline: '#2d2438', stripe: '#cfc2e2',
      belly: '#fff8f2', muzzle: '#fffaf7', earInner: '#f5d2df', nose: '#d89ab4',
      cheek: '#f5bcd4', eye: '#b79ae0', pupil: '#382a4f', lightEye: true,
      whisker: 'rgba(92,78,112,.42)', blaze: false,
      paw: '#fcf9ff', pawOutline: '#2d2438', pawPad: '#e8b6cc', cuff: null, frill: null,
    },
  };

  const DEFAULT_SETTINGS = {
    difficulty: 'normal', skin: 'starcat', sound: true, music: true, volume: 0.7, grid: true, casual: false,
  };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function hexA(hex, alpha) {
    const m = /^#([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return hex;
    const n = parseInt(m[1], 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + alpha + ')';
  }

  function readJSON(key, fallback) {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw === null) return fallback;
      return JSON.parse(raw);
    } catch (err) {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      // 隐身模式 / 禁用存储时游戏照常可玩，只是不记住数据
    }
  }

  function loadSettings() {
    const raw = readJSON(STORAGE_KEYS.settings, null) || {};
    const volumeRaw = typeof raw.volume === 'number' ? raw.volume : Number(raw.volume);
    return {
      difficulty: Core.DIFFICULTIES[raw.difficulty] ? raw.difficulty : DEFAULT_SETTINGS.difficulty,
      skin: SKINS[raw.skin] ? raw.skin : DEFAULT_SETTINGS.skin,
      sound: typeof raw.sound === 'boolean' ? raw.sound : DEFAULT_SETTINGS.sound,
      music: typeof raw.music === 'boolean' ? raw.music : DEFAULT_SETTINGS.music,
      volume: Number.isFinite(volumeRaw) ? clamp(volumeRaw, 0, 1) : DEFAULT_SETTINGS.volume,
      grid: typeof raw.grid === 'boolean' ? raw.grid : DEFAULT_SETTINGS.grid,
      casual: typeof raw.casual === 'boolean' ? raw.casual : DEFAULT_SETTINGS.casual,
    };
  }

  function saveSettings() {
    writeJSON(STORAGE_KEYS.settings, {
      difficulty: settings.difficulty, skin: settings.skin, sound: settings.sound,
      music: settings.music, volume: settings.volume, grid: settings.grid, casual: settings.casual,
    });
  }

  function compareScores(a, b) {
    return b.length - a.length || b.score - a.score || a.time - b.time;
  }

  function sanitizeScores(raw) {
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((e) => e && Number.isFinite(Number(e.length)) && Number.isFinite(Number(e.score)) && Number.isFinite(Number(e.time)))
      .map((e) => ({
        length: Math.max(0, Math.floor(Number(e.length))),
        score: Math.max(0, Math.floor(Number(e.score))),
        eaten: Math.max(0, Math.floor(Number(e.eaten) || 0)),
        difficulty: Core.DIFFICULTIES[e.difficulty] ? e.difficulty : 'normal',
        time: Number(e.time),
      }))
      .sort(compareScores)
      .slice(0, 10);
  }

  function loadRecords(ui) {
    ui.scores = sanitizeScores(readJSON(STORAGE_KEYS.scores, []));
    const storedBest = Number(readJSON(STORAGE_KEYS.best, 0));
    let best = Number.isFinite(storedBest) ? Math.max(0, Math.floor(storedBest)) : 0;
    for (const e of ui.scores) best = Math.max(best, e.length);
    ui.best = best;
  }

  function saveRecords(ui) {
    writeJSON(STORAGE_KEYS.best, ui.best);
    writeJSON(STORAGE_KEYS.scores, ui.scores);
  }

  function formatWhen(ts) {
    const d = new Date(ts);
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    let datePart;
    if (d.toDateString() === now.toDateString()) datePart = '今天';
    else if (d.getFullYear() === now.getFullYear()) datePart = (d.getMonth() + 1) + '月' + d.getDate() + '日';
    else datePart = d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate();
    return datePart + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  const settings = loadSettings();

  App.util = { clamp, hexA };
  App.SKINS = SKINS;
  App.DEFAULT_SETTINGS = DEFAULT_SETTINGS;
  App.STORAGE_KEYS = STORAGE_KEYS;
  App.settings = settings;
  App.storage = {
    readJSON, writeJSON, saveSettings, compareScores, sanitizeScores,
    loadRecords, saveRecords, formatWhen,
  };
})();
