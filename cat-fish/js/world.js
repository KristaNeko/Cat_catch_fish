/* 猫猫吃鱼 · 鱼的生成 / 回收、道具生成、数字格式化（纯逻辑，随机数可注入） */
'use strict';

function hash2(x, y) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** 参考指南 §4.6 的大数字显示：1.2万 / 3.5亿 / 1.0万亿。 */
function fmt(n) {
  const v = Math.max(0, Number(n) || 0);
  if (v < 1e4) return String(Math.round(v));
  if (v < 1e8) return (v / 1e4).toFixed(1) + '万';
  if (v < 1e12) return (v / 1e8).toFixed(1) + '亿';
  return (v / 1e12).toFixed(1) + '万亿';
}

function pickWeighted(list, rng) {
  const rand = typeof rng === 'function' ? rng : Math.random;
  let total = 0;
  for (const t of list) total += t.weight;
  let r = rand() * total;
  for (const t of list) {
    r -= t.weight;
    if (r < 0) return t;
  }
  return list[list.length - 1];
}

/** 按 75 / 15 / 3 / 7 的权重选一种鱼。 */
function pickFishType(rng) {
  return pickWeighted(FISH_TYPES, rng);
}

function pickPowerType(rng) {
  return pickWeighted(POWER_TYPES, rng);
}

function isFreeCell(game, x, y) {
  if (game.body.occ.has(x, y)) return false;
  if (game.obstacleOcc && game.obstacleOcc.has(x, y)) return false;
  if (game.fishes.some((f) => f.x === x && f.y === y)) return false;
  if (game.powerUps.some((u) => u.x === x && u.y === y)) return false;
  return true;
}

/** 旋转并可选镜像一个障碍物模板，返回归一化到 (0,0) 起点的相对格坐标。 */
function transformObstacleCells(template, rot, flipX) {
  let pts = template.cells.map(([cx, cy]) => {
    let x = flipX ? -cx : cx;
    let y = cy;
    for (let k = 0; k < rot; k++) {
      const nx = -y;
      const ny = x;
      x = nx;
      y = ny;
    }
    return { x, y };
  });
  let minX = Infinity, minY = Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
  }
  return pts.map((p) => ({ x: p.x - minX, y: p.y - minY }));
}

function canPlaceObstacle(game, cells, initial) {
  const h = game.body.at(0);
  const pad = OBSTACLE_BUFFER;
  for (const c of cells) {
    const x = c.x;
    const y = c.y;
    // 开局保证出生点右侧一条宽敞安全跑道，避免一开局撞石头
    if (initial && x >= -6 && x <= 11 && y >= -3 && y <= 3) return false;
    // 禁止贴身刷在猫头前方/周围
    if (h && Math.abs(x - h.x) + Math.abs(y - h.y) < (initial ? OBSTACLE_INIT_MIN - 2 : 10)) return false;
    // 周围保留缓冲净空，确保障碍物之间永远留得下通行通道且不会压住身体
    for (let dy = -pad; dy <= pad; dy++) {
      for (let dx = -pad; dx <= pad; dx++) {
        if (game.obstacleOcc && game.obstacleOcc.has(x + dx, y + dy)) return false;
        if (game.body.occ.has(x + dx, y + dy)) return false;
      }
    }
    // 也避开现有鱼和道具（外扩 1 格防止鱼被贴墙挤在死角）
    for (const f of game.fishes) {
      if (Math.abs(f.x - x) <= 1 && Math.abs(f.y - y) <= 1) return false;
    }
    for (const u of game.powerUps) {
      if (Math.abs(u.x - x) <= 1 && Math.abs(u.y - y) <= 1) return false;
    }
  }
  return true;
}

function rebuildObstacleOcc(game) {
  if (!game.obstacleOcc) game.obstacleOcc = new Occupancy();
  game.obstacleOcc.clear();
  for (const ob of game.obstacles) {
    for (const c of ob.cells) game.obstacleOcc.add(c.x, c.y);
  }
}

/** 生成一簇随机大小与形状的障碍物（不直接加入 game.obstacles）。 */
function spawnObstacle(game, rng, initial) {
  const rand = typeof rng === 'function' ? rng : Math.random;
  const h = game.body.at(0);
  if (!h) return null;
  const minR = initial ? OBSTACLE_INIT_MIN : OBSTACLE_SPAWN_MIN;
  const maxR = initial ? OBSTACLE_INIT_MAX : OBSTACLE_SPAWN_MAX;
  const template = pickWeighted(OBSTACLE_SHAPES, rand);
  const rot = Math.floor(rand() * 4) % 4;
  const flipX = rand() < 0.5;
  const rel = transformObstacleCells(template, rot, flipX);
  const isStraight = template.id === 'pair' || template.id === 'bar3' || template.id === 'bar4';
  const style = isStraight && rand() < 0.65
    ? 'log'
    : (rand() < 0.52 ? 'moss' : 'rock');

  for (let tries = 0; tries < 40; tries++) {
    const ang = rand() * Math.PI * 2;
    const r = minR + rand() * (maxR - minR);
    const ax = h.x + Math.round(Math.cos(ang) * r);
    const ay = h.y + Math.round(Math.sin(ang) * r);
    const cells = rel.map((p) => ({ x: ax + p.x, y: ay + p.y }));
    if (canPlaceObstacle(game, cells, initial)) {
      game.nextObstacleId = (game.nextObstacleId || 1) + 1;
      return { id: game.nextObstacleId - 1, shape: template.id, style, x: ax, y: ay, cells };
    }
  }
  return null;
}

/** 回收远离猫头的障碍物，并补齐猫头周围的障碍物数量。 */
function refillObstacles(game, rng, initial) {
  if (!game || game.obstaclesEnabled === false) return 0;
  if (!Array.isArray(game.obstacles)) game.obstacles = [];
  if (!game.obstacleOcc) game.obstacleOcc = new Occupancy();
  const rand = typeof rng === 'function' ? rng : game.rng || Math.random;
  const h = game.body.at(0);
  if (!h) return game.obstacles.length;

  const before = game.obstacles.length;
  game.obstacles = game.obstacles.filter(
    (ob) => Math.abs(ob.x - h.x) + Math.abs(ob.y - h.y) <= OBSTACLE_DESPAWN
  );
  if (game.obstacles.length !== before) rebuildObstacleOcc(game);

  let guard = 0;
  while (game.obstacles.length < OBSTACLE_COUNT && guard++ < OBSTACLE_COUNT * 4) {
    const ob = spawnObstacle(game, rand, initial);
    if (!ob) continue;
    game.obstacles.push(ob);
    for (const c of ob.cells) game.obstacleOcc.add(c.x, c.y);
  }
  return game.obstacles.length;
}

/** 在猫头周围 [minR,maxR] 的环形区域里找一个空位，必要时确定性兜底扫描。 */
function findCell(game, rng, minR, maxR, randomTries) {
  const rand = typeof rng === 'function' ? rng : Math.random;
  const h = game.body.at(0);
  for (let tries = 0; tries < randomTries; tries++) {
    const ang = rand() * Math.PI * 2;
    const r = minR + rand() * (maxR - minR);
    const x = h.x + Math.round(Math.cos(ang) * r);
    const y = h.y + Math.round(Math.sin(ang) * r);
    if (isFreeCell(game, x, y)) return { x, y };
  }
  for (let r = minR; r <= maxR; r++) {
    for (let dy = -r; dy <= r; dy++) {
      const dx = r - Math.abs(dy);
      const xs = dx === 0 ? [0] : [-dx, dx];
      for (const sx of xs) {
        const x = h.x + sx;
        const y = h.y + dy;
        if (isFreeCell(game, x, y)) return { x, y };
      }
    }
  }
  return null;
}

/** 生成指定类型的鱼（不直接放入 game.fishes）。 */
function spawnFishOfType(game, typeId, rng, minR, maxR) {
  const rand = typeof rng === 'function' ? rng : Math.random;
  const cell = findCell(game, rand, minR == null ? SPAWN_MIN : minR, maxR == null ? SPAWN_MAX : maxR, 60);
  if (!cell) return null;
  const fish = { x: cell.x, y: cell.y, type: typeId };
  if (typeId === 'rainbow') fish.ttlMs = RAINBOW_TTL_MS;
  return fish;
}

/** 鱼群小笛：立刻在猫头附近召唤 4 条金鱼和 1 条彩虹鱼。 */
function spawnFishParty(game, rng) {
  const rand = typeof rng === 'function' ? rng : (game.rng || Math.random);
  const spawned = [];
  for (let i = 0; i < 4; i++) {
    const f = spawnFishOfType(game, 'gold', rand, 3, 10);
    if (f) { game.fishes.push(f); spawned.push(f); }
  }
  const rb = spawnFishOfType(game, 'rainbow', rand, 4, 11);
  if (rb) { game.fishes.push(rb); spawned.push(rb); }
  return spawned;
}

/** 生成一条鱼（不直接放入 game.fishes）。彩虹鱼带 10 秒倒计时。 */
function spawnFish(game, rng) {
  const rand = typeof rng === 'function' ? rng : Math.random;
  const cell = findCell(game, rand, SPAWN_MIN, SPAWN_MAX, 60);
  if (!cell) return null;
  const type = pickFishType(rand).id;
  const fish = { x: cell.x, y: cell.y, type };
  if (type === 'rainbow') fish.ttlMs = RAINBOW_TTL_MS;
  return fish;
}

/** 按“每次成功生成鱼时 4% 概率”的规则，决定是否额外生成一个道具。 */
function maybeSpawnPowerUp(game, rng) {
  const rand = typeof rng === 'function' ? rng : Math.random;
  if (rand() >= POWER_CHANCE) return null;
  if (game.powerUps.length >= POWER_MAX) return null;
  const cell = findCell(game, rand, POWER_SPAWN_MIN, POWER_SPAWN_MAX, 40);
  if (!cell) return null;
  const item = { x: cell.x, y: cell.y, type: pickPowerType(rand).id };
  game.powerUps.push(item);
  return item;
}

/**
 * 回收离猫头太远的鱼 / 道具，并把鱼补到 FISH_COUNT。
 * 每成功补一条鱼，独立掷一次 4% 的道具机会（T9）。
 */
function refillFish(game, rng) {
  const rand = typeof rng === 'function' ? rng : game.rng || Math.random;
  const h = game.body.at(0);
  game.fishes = game.fishes.filter(
    (f) => Math.abs(f.x - h.x) + Math.abs(f.y - h.y) <= DESPAWN
  );
  game.powerUps = game.powerUps.filter(
    (u) => Math.abs(u.x - h.x) + Math.abs(u.y - h.y) <= POWER_DESPAWN
  );
  let guard = 0;
  while (game.fishes.length < FISH_COUNT && guard++ < FISH_COUNT * 12) {
    const f = spawnFish(game, rand);
    if (!f) continue;
    game.fishes.push(f);
    maybeSpawnPowerUp(game, rand);
  }
  return game.fishes.length;
}

if (typeof module !== 'undefined') {
  module.exports = {
    hash2, fmt, pickWeighted, pickFishType, pickPowerType,
    spawnFish, spawnFishOfType, spawnFishParty, maybeSpawnPowerUp, refillFish,
    transformObstacleCells, spawnObstacle, refillObstacles, rebuildObstacleOcc,
  };
}
