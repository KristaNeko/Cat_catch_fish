/* 猫猫吃鱼 · 自定义贴图配置与加载器（assets.js）
 * 当前已内置两只长猫贴图（星芒猫猫 / 白龙猫猫），资源位于 assets/ 目录。
 * 留空 null 的槽位继续使用默认手绘 Canvas 美术，不会发起多余请求。
 * 如果图片路径填错或加载失败，会自动退回默认美术，不会卡死。
 */
(function () {
  'use strict';

  const App = (window.CatFishApp = window.CatFishApp || {});

  const DEFAULT_CONFIG = {
    enabled: true,
    cat: {
      head: null,
      headDead: null,
      headRotate: false, // 猫头永远正立朝上（长长猫被举起来感）
      headAngleOffset: 0,
      body: null,
      tail: null,
      wing: null,
      bodyRotate: true,
      // 按皮肤单独配置（优先级高于上面的通用贴图）
      skins: {
        starcat: {
          head: 'assets/starcat-head.png',
          headDead: null,
          body: null,
          tail: 'assets/starcat-tail.png', // 尾端右侧蓝紫粉毛绒弯尾巴
          wing: null,
        },
        dragoncat: {
          head: 'assets/dragoncat-head.png',
          headDead: null,
          body: null,
          tail: 'assets/dragoncat-tail.png', // 尾端右侧白色鳞片弯龙尾
          wing: 'assets/dragoncat-wing.png',
        },
      },
    },
    fish: {
      normal: 'assets/fish-whale.png',        // 蓝鲸女仆
      gold: 'assets/fish-whale-gold.png',     // 金色滤镜蓝鲸女仆 + 皇冠
      rainbow: 'assets/fish-whale.png',       // 炫彩风蓝鲸女仆（渲染层叠彩虹光效与 10 秒倒计时）
      puffer: 'assets/fish-whale-puffer.png', // 紫调蓝鲸女仆 + 大号刺球
    },
    powerUps: {
      catnip: null,   // 例：'assets/power-catnip.png'
      yarn: null,     // 例：'assets/power-yarn.png'
      can: null,      // 例：'assets/power-can.png'
      bomb: null,     // 例：'assets/power-bomb.png'
      magnet: null,
      hammer: null,
      starbell: null,
      flute: null,
      ice: null,
      mystery: null,
    },
    // 尺寸倍率微调（1.0 为默认大小）
    scale: {
      catHead: 1.24,
      catBody: 1.0,
      fish: 1.12,
      powerUp: 1.0,
    },
  };

  // 允许用户在引入本脚本前通过 window.CatFishAssets 覆盖配置
  const userCfg = window.CatFishAssets || {};
  const config = {
    enabled: userCfg.enabled !== false,
    cat: Object.assign({}, DEFAULT_CONFIG.cat, userCfg.cat || {}, {
      skins: Object.assign({}, DEFAULT_CONFIG.cat.skins, (userCfg.cat && userCfg.cat.skins) || {}),
    }),
    fish: Object.assign({}, DEFAULT_CONFIG.fish, userCfg.fish || {}),
    powerUps: Object.assign({}, DEFAULT_CONFIG.powerUps, userCfg.powerUps || {}),
    scale: Object.assign({}, DEFAULT_CONFIG.scale, userCfg.scale || {}),
  };

  const cache = new Map();
  const readyListeners = new Set();

  function notifyReady() {
    readyListeners.forEach((fn) => {
      try { fn(); } catch (err) { /* ignore listener error */ }
    });
  }

  function onReady(fn) {
    if (typeof fn === 'function') readyListeners.add(fn);
  }

  function getImage(src) {
    if (!config.enabled || !src || typeof src !== 'string') return null;
    let entry = cache.get(src);
    if (!entry) {
      entry = { img: new Image(), ready: false, error: false };
      entry.img.decoding = 'async';
      entry.img.onload = () => {
        entry.ready = entry.img.naturalWidth > 0;
        if (entry.ready) notifyReady();
      };
      entry.img.onerror = () => {
        entry.error = true;
        entry.ready = false;
        console.warn('[CatFishAssets] 贴图加载失败，已自动退回默认绘制：', src);
      };
      entry.img.src = src;
      cache.set(src, entry);
    }
    return entry.ready && !entry.error ? entry.img : null;
  }

  function resolveCatSkin(skinId) {
    const skins = config.cat.skins || {};
    return skins[skinId] || {};
  }

  function getCatHead(skinId, dead) {
    const ov = resolveCatSkin(skinId);
    const src = dead
      ? (ov.headDead || config.cat.headDead || ov.head || config.cat.head)
      : (ov.head || config.cat.head);
    return getImage(src);
  }

  function getCatBody(skinId) {
    const ov = resolveCatSkin(skinId);
    return getImage(ov.body || config.cat.body);
  }

  function getCatTail(skinId) {
    const ov = resolveCatSkin(skinId);
    return getImage(ov.tail || config.cat.tail || ov.body || config.cat.body);
  }

  function getCatWing(skinId) {
    const ov = resolveCatSkin(skinId);
    return getImage(ov.wing || config.cat.wing);
  }

  function getFish(typeId) {
    return getImage(config.fish[typeId]);
  }

  function getPowerUp(typeId) {
    return getImage(config.powerUps[typeId]);
  }

  function preloadAll() {
    if (!config.enabled) return;
    getImage(config.cat.head);
    getImage(config.cat.headDead);
    getImage(config.cat.body);
    getImage(config.cat.tail);
    getImage(config.cat.wing);
    Object.values(config.cat.skins || {}).forEach((s) => {
      if (!s) return;
      getImage(s.head);
      getImage(s.headDead);
      getImage(s.body);
      getImage(s.tail);
      getImage(s.wing);
    });
    Object.values(config.fish).forEach(getImage);
    Object.values(config.powerUps).forEach(getImage);
  }

  // 把图片按最长边等比画到目标框内（保持原比例不拉伸）
  function drawFit(ctx, img, cx, cy, targetSize) {
    const iw = img.naturalWidth || targetSize;
    const ih = img.naturalHeight || targetSize;
    const k = targetSize / Math.max(iw, ih);
    const dw = iw * k;
    const dh = ih * k;
    ctx.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
  }

  window.CatFishAssets = config;
  App.assets = {
    config,
    onReady,
    getImage,
    getCatHead,
    getCatBody,
    getCatTail,
    getCatWing,
    getFish,
    getPowerUp,
    drawFit,
    preloadAll,
  };

  preloadAll();
})();
