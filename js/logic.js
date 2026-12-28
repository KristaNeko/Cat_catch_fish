/* 猫猫吃鱼 · 纯规则：createGame / queueDir / step 与吃鱼、道具、休闲模式 */
'use strict';

/** 按当前长度、难度与道具效果计算这一步的间隔（毫秒）。 */
function calcTick(game) {
  const diff = DIFFICULTIES[game.difficulty] || DIFFICULTIES.normal;
  const len = Math.max(1, Number(game.length) || 1);
  const base = Math.max(diff.minTick, diff.baseTick - Math.log2(len) * diff.decay);
  let mult = 1;
  if (game.effects.speed > 0) mult *= SPEED_MULTIPLIER;
  if (game.effects.slow > 0) mult *= SLOW_MULTIPLIER;
  if (game.effects.freeze > 0) mult *= FREEZE_SLOW_MULTIPLIER;
  return Math.max(MIN_TICK_FLOOR, Math.min(MAX_TICK_CEIL, base / mult));
}

/**
 * 创建一局游戏。opts: { rng?: () => number (默认 Math.random), difficulty?: 'easy'|'normal'|'hard', casual?: boolean }
 */
function createGame(opts) {
  const options = opts || {};
  const rng = typeof options.rng === 'function' ? options.rng : Math.random;
  const difficulty = DIFFICULTY_IDS.indexOf(options.difficulty) >= 0 ? options.difficulty : 'normal';
  const game = {
    rng,
    difficulty,
    casual: Boolean(options.casual),
    usedCasual: Boolean(options.casual),
    body: new Body(),
    dir: DIRS.right,
    dirQueue: [],
    length: 3,
    grow: 0,
    score: 0,
    eaten: 0,
    eatenByType: { normal: 0, gold: 0, rainbow: 0, puffer: 0 },
    steps: 0,
    alive: true,
    deathCause: null,
    tickMs: 0,
    effects: { speed: 0, slow: 0, invincible: 0, magnet: 0, smash: 0, double: 0, freeze: 0 },
    fishes: [],
    powerUps: [],
    obstacles: [],
    obstacleOcc: new Occupancy(),
    obstaclesEnabled: options.obstacles !== false,
    nextObstacleId: 1,
    events: [],
  };
  // 初始 3 节：(0,0) 是头，(-1,0)、(-2,0) 向尾部排开，头朝右。
  game.body.pushHead({ x: -2, y: 0 });
  game.body.pushHead({ x: -1, y: 0 });
  game.body.pushHead({ x: 0, y: 0 });
  game.tickMs = calcTick(game);
  if (game.obstaclesEnabled) refillObstacles(game, rng, true);
  refillFish(game, rng);
  return game;
}

/** 把方向放进长度为 2 的队列；忽略非法/同向/掉头输入，防止快速两连按自杀。 */
function queueDir(game, name) {
  if (!game || game.alive === false) return false;
  const next = DIRS[name];
  if (!next) return false;
  if (!Array.isArray(game.dirQueue)) game.dirQueue = [];
  if (game.dirQueue.length >= 2) return false;
  const last = game.dirQueue.length ? game.dirQueue[game.dirQueue.length - 1] : game.dir;
  if (next.x === last.x && next.y === last.y) return false;
  if (next.x === -last.x && next.y === -last.y) return false;
  game.dirQueue.push({ x: next.x, y: next.y });
  return true;
}

function typeDef(type, table, byId) {
  if (type && typeof type === 'object') return type;
  return byId[type] || table[0];
}

function eatFishAt(game, head) {
  const idx = game.fishes.findIndex((f) => f.x === head.x && f.y === head.y);
  if (idx < 0) return null;
  const fish = game.fishes[idx];
  game.fishes.splice(idx, 1);
  const def = typeDef(fish.type, FISH_TYPES, FISH_BY_ID);

  const mult = (def.points > 0 && game.effects && game.effects.double > 0) ? 2 : 1;
  const points = def.points * mult;
  if (!game.eatenByType) game.eatenByType = { normal: 0, gold: 0, rainbow: 0, puffer: 0 };
  game.eatenByType[def.id] = (game.eatenByType[def.id] || 0) + 1;
  game.eaten = (game.eaten || 0) + 1;
  game.score = (game.score || 0) + points;

  if (def.grow > 0) {
    game.grow = (game.grow || 0) + def.grow;
  } else if (def.grow < 0) {
    // 河豚：立刻缩短，最低保留 3 节。
    let removed = 0;
    const want = -def.grow;
    while (removed < want && game.body.size > SHRINK_FLOOR && game.length > SHRINK_FLOOR) {
      game.body.popTail();
      game.length--;
      removed++;
    }
  }

  const evt = { type: 'eat', fish: def.id, fishId: def.id, x: head.x, y: head.y, grow: def.grow, points, doubled: mult > 1 };
  game.events.push(evt);
  return evt;
}

function takePowerUpAt(game, head) {
  const idx = game.powerUps.findIndex((u) => u.x === head.x && u.y === head.y);
  if (idx < 0) return null;
  const item = game.powerUps[idx];
  game.powerUps.splice(idx, 1);
  const def = typeDef(item.type, POWER_TYPES, POWER_BY_ID);
  if (def.effect === 'blast') {
    const oldLength = game.length;
    const target = Math.max(SHRINK_FLOOR, Math.floor(oldLength / 2));
    const lost = Math.max(0, oldLength - target);
    game.length = target;
    game.grow = 0;
    const wantedBody = Math.min(target, MAX_SEGMENTS);
    while (game.body.size > wantedBody) game.body.popTail();
    const evt = {
      type: 'power', id: def.id, powerId: def.id, power: def.id, effect: def.effect,
      x: head.x, y: head.y, lost, length: target,
    };
    game.events.push(evt);
    return evt;
  }
  if (def.effect === 'party') {
    const spawned = spawnFishParty(game, game.rng);
    const evt = {
      type: 'power', id: def.id, powerId: def.id, power: def.id, effect: def.effect,
      x: head.x, y: head.y, spawnedCount: spawned.length,
    };
    game.events.push(evt);
    return evt;
  }
  if (def.effect === 'mystery') {
    const rand = typeof game.rng === 'function' ? game.rng : Math.random;
    const pool = ['magnet', 'smash', 'double', 'party', 'freeze', 'purify'];
    const rolled = pool[Math.floor(rand() * pool.length) % pool.length];
    let purified = 0;
    let spawnedCount = 0;
    if (rolled === 'magnet') {
      game.effects.magnet = Math.min(MAX_EFFECT_MS, (game.effects.magnet || 0) + (POWER_BY_ID.magnet.durationMs || 8000));
    } else if (rolled === 'smash') {
      game.effects.smash = Math.min(MAX_EFFECT_MS, (game.effects.smash || 0) + (POWER_BY_ID.hammer.durationMs || 8000));
    } else if (rolled === 'double') {
      game.effects.double = Math.min(MAX_EFFECT_MS, (game.effects.double || 0) + (POWER_BY_ID.starbell.durationMs || 10000));
    } else if (rolled === 'freeze') {
      game.effects.freeze = Math.min(MAX_EFFECT_MS, (game.effects.freeze || 0) + (POWER_BY_ID.ice.durationMs || 8000));
    } else if (rolled === 'party') {
      spawnedCount = spawnFishParty(game, rand).length;
    } else if (rolled === 'purify') {
      for (const f of game.fishes) {
        if (f.type === 'puffer') {
          f.type = rand() < 0.5 ? 'gold' : 'normal';
          purified++;
        }
      }
      if (purified === 0) {
        const bonus = spawnFishOfType(game, 'gold', rand, 3, 9);
        if (bonus) { game.fishes.push(bonus); spawnedCount = 1; }
      }
    }
    const evt = {
      type: 'power', id: def.id, powerId: def.id, power: def.id, effect: def.effect,
      x: head.x, y: head.y, rolled, purified, spawnedCount,
    };
    game.events.push(evt);
    return evt;
  }
  const addMs = typeof def.durationMs === 'number' ? def.durationMs : (def.duration || 0) * 1000;
  game.effects[def.effect] = Math.min(MAX_EFFECT_MS, (game.effects[def.effect] || 0) + addMs);
  const evt = { type: 'power', id: def.id, powerId: def.id, power: def.id, effect: def.effect, x: head.x, y: head.y, durationMs: addMs };
  game.events.push(evt);
  return evt;
}

/** 推进全部道具效果的真实时间倒计时（毫秒）；无敌结束时若仍重叠身体或石头则自动保底延后。 */
function updateEffectTimers(game, dtMs) {
  if (!game || !game.alive || !game.effects) return false;
  const dt = Math.max(0, Number(dtMs) || 0);
  if (dt <= 0) return false;
  let changed = false;
  const invBefore = game.effects.invincible > 0;
  for (const key of EFFECT_KEYS) {
    if (game.effects[key] > 0) {
      game.effects[key] = Math.max(0, game.effects[key] - dt);
      changed = true;
    }
  }
  if (invBefore && game.effects.invincible <= 0) {
    const head = game.body && game.body.at(0);
    const overlapping = head && (
      game.body.occ.count(head.x, head.y) > 1 ||
      (game.obstacleOcc && game.obstacleOcc.has(head.x, head.y))
    );
    if (overlapping) game.effects.invincible = Math.max(1, game.tickMs || 150);
  }
  if (changed) game.tickMs = calcTick(game);
  return changed;
}

/** 吸鱼铃铛：把猫头周围 MAGNET_RADIUS 格内的好鱼（避开河豚）拉近或直接吸入。 */
function applyMagnet(game, head) {
  if (!game || !game.effects || !(game.effects.magnet > 0) || !Array.isArray(game.fishes)) return 0;
  let pulled = 0;
  const r2 = MAGNET_RADIUS * MAGNET_RADIUS;
  for (let i = game.fishes.length - 1; i >= 0; i--) {
    const f = game.fishes[i];
    const id = f && typeof f.type === 'object' ? f.type.id : f && f.type;
    if (!id || id === 'puffer') continue;
    const dx = head.x - f.x;
    const dy = head.y - f.y;
    const d2 = dx * dx + dy * dy;
    if (d2 > r2) continue;
    if (d2 <= 4) {
      f.x = head.x;
      f.y = head.y;
      eatFishAt(game, head);
      pulled++;
    } else {
      const sx = dx === 0 ? 0 : (dx > 0 ? 1 : -1);
      const sy = dy === 0 ? 0 : (dy > 0 ? 1 : -1);
      let nx = f.x + (Math.abs(dx) >= Math.abs(dy) ? sx : 0);
      let ny = f.y + (Math.abs(dy) > Math.abs(dx) ? sy : 0);
      const occupied = game.fishes.some((o, oi) => oi !== i && o.x === nx && o.y === ny) ||
        game.powerUps.some((u) => u.x === nx && u.y === ny);
      if (occupied) {
        nx = f.x + (Math.abs(dx) >= Math.abs(dy) ? 0 : sx);
        ny = f.y + (Math.abs(dy) > Math.abs(dx) ? 0 : sy);
      }
      f.x = nx;
      f.y = ny;
      pulled++;
    }
  }
  return pulled;
}

/** 碎石猫爪：拍碎包含 (x,y) 的整簇障碍物并加分。 */
function smashObstacleAt(game, x, y) {
  if (!game || !Array.isArray(game.obstacles)) return null;
  const idx = game.obstacles.findIndex((ob) => ob.cells.some((c) => c.x === x && c.y === y));
  if (idx < 0) return null;
  const ob = game.obstacles[idx];
  game.obstacles.splice(idx, 1);
  rebuildObstacleOcc(game);
  const mult = game.effects && game.effects.double > 0 ? 2 : 1;
  const points = ob.cells.length * SMASH_POINTS_PER_CELL * mult;
  game.score = (game.score || 0) + points;
  const evt = { type: 'smash', x, y, cells: ob.cells, count: ob.cells.length, points, doubled: mult > 1 };
  game.events.push(evt);
  return evt;
}

/** 推进限时鱼（彩虹鱼 10 秒倒计时），冰霜鱼干生效时暂停倒计时。 */
function updateFishTimers(game, dtMs) {
  if (!game || !game.alive || !Array.isArray(game.fishes)) return 0;
  if (game.effects && game.effects.freeze > 0) return 0;
  const dt = Math.max(0, Number(dtMs) || 0);
  if (dt <= 0) return 0;
  let expired = 0;
  for (let i = game.fishes.length - 1; i >= 0; i--) {
    const f = game.fishes[i];
    const id = f && typeof f.type === 'object' ? f.type.id : f && f.type;
    if (id !== 'rainbow') continue;
    if (typeof f.ttlMs !== 'number') f.ttlMs = RAINBOW_TTL_MS;
    f.ttlMs -= dt;
    if (f.ttlMs <= 0) {
      game.fishes.splice(i, 1);
      expired++;
      game.events.push({ type: 'fishExpire', fishId: 'rainbow', x: f.x, y: f.y });
    }
  }
  if (expired > 0) refillFish(game, game.rng);
  return expired;
}

/** 休闲模式撞击惩罚：长度减半（最低 3），清空待增长，并获得 2.5 秒无敌保护。 */
function applyCasualPenalty(game, head) {
  const oldLength = game.length;
  const target = Math.max(SHRINK_FLOOR, Math.floor(oldLength / 2));
  game.length = target;
  game.grow = 0;
  const wantedBody = Math.min(target, MAX_SEGMENTS);
  while (game.body.size > wantedBody) game.body.popTail();
  const invMs = CASUAL_INVINCIBLE_MS;
  game.effects.invincible = Math.max(game.effects.invincible || 0, invMs);
  game.events.push({ type: 'casual', x: head.x, y: head.y, length: target, invincible: invMs });
}

/**
 * 推进一步。
 * - 撞自己且非无敌：普通模式死亡返回 false；休闲模式扣罚后继续返回 true；
 * - 无敌（罐头效果或休闲保护）时允许穿过自己；效果结束仍重叠会逐格延长直到离开；
 * - 事件追加进 game.events，由调用方用 drainEvents / splice 清空。
 */
function step(game) {
  if (!game || !game.alive) return false;
  if (game.dirQueue.length > 0) game.dir = game.dirQueue.shift();
  const prev = game.body.at(0);
  if (!prev) {
    game.alive = false;
    return false;
  }
  const head = { x: prev.x + game.dir.x, y: prev.y + game.dir.y };
  const invincibleBefore = game.effects.invincible > 0;
  // 这一步结束尾巴是否会移走：没在长身体（grow===0），或身体已达存储上限。
  const willPopTail = game.grow === 0 || game.body.size >= MAX_SEGMENTS;
  const tail = game.body.at(game.body.size - 1);
  const tailWillLeave = willPopTail && tail && tail.x === head.x && tail.y === head.y;
  const hitsSelf = game.body.occ.has(head.x, head.y) && !tailWillLeave;
  let hitsObstacle = Boolean(game.obstacleOcc && game.obstacleOcc.has(head.x, head.y));
  const smashBefore = game.effects.smash > 0;

  // 碎石猫爪生效时，优先拍碎整簇障碍物（不致死、不触发休闲扣减）
  if (hitsObstacle && smashBefore) {
    smashObstacleAt(game, head.x, head.y);
    hitsObstacle = false;
  }

  let casualHit = false;
  if ((hitsSelf || hitsObstacle) && !invincibleBefore) {
    const cause = hitsObstacle ? 'obstacle' : 'self';
    if (!game.casual) {
      game.alive = false;
      game.deathCause = cause;
      game.events.push({ type: 'die', x: head.x, y: head.y, cause });
      return false;
    }
    casualHit = true;
  }

  game.body.pushHead(head);
  if (game.grow > 0) {
    game.grow--;
    game.length++;
  }
  if (willPopTail) game.body.popTail();

  if (casualHit) {
    applyCasualPenalty(game, head);
  } else {
    eatFishAt(game, head);
    takePowerUpAt(game, head);
    applyMagnet(game, head);
    const overlapping = game.body.occ.count(head.x, head.y) > 1 || (game.obstacleOcc && game.obstacleOcc.has(head.x, head.y));
    if (invincibleBefore && game.effects.invincible <= 0 && overlapping) {
      // 无敌刚好结束但还压在身体或障碍物上：自动延后保护，直到完全离开。
      game.effects.invincible = Math.max(1, game.tickMs || 150);
    }
  }

  game.steps++;
  if (game.obstaclesEnabled !== false) refillObstacles(game, game.rng, false);
  refillFish(game, game.rng);
  game.tickMs = calcTick(game);
  return true;
}

function drainEvents(game) {
  if (!game || !Array.isArray(game.events)) return [];
  return game.events.splice(0, game.events.length);
}

function setDifficulty(game, id) {
  if (!game || DIFFICULTY_IDS.indexOf(id) < 0) return false;
  game.difficulty = id;
  game.tickMs = calcTick(game);
  return true;
}

/** 按当前得分返回所处阶段及下一阶段进度。 */
function getStageInfo(score) {
  const s = Math.max(0, Number(score) || 0);
  let cur = STAGES[0];
  let next = null;
  for (let i = 0; i < STAGES.length; i++) {
    if (s >= STAGES[i].minScore) {
      cur = STAGES[i];
      next = STAGES[i + 1] || null;
    }
  }
  const prevMin = cur.minScore;
  const progress = next ? Math.max(0, Math.min(1, (s - prevMin) / Math.max(1, next.minScore - prevMin))) : 1;
  return { stage: cur, next, progress, total: STAGES.length, score: s };
}

/** 设置界面里的“休闲模式”开关。 */
function setCasual(game, on) {
  if (!game) return false;
  game.casual = Boolean(on);
  if (game.casual) game.usedCasual = true;
  return game.casual;
}

if (typeof module !== 'undefined') {
  module.exports = {
    calcTick, createGame, queueDir, step, drainEvents, setDifficulty, setCasual, getStageInfo,
    eatFishAt, takePowerUpAt, applyCasualPenalty, applyMagnet, smashObstacleAt,
    updateEffectTimers, updateFishTimers,
  };
}

// 浏览器（普通 <script>，含 file:// 直接打开）入口：把前面四个规则文件聚合成 CatFishCore。
// Node 测试走 module.exports 或 vm，不依赖这一段。
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  window.CatFishCore = {
    CELL, MAX_SEGMENTS, FISH_COUNT, SPAWN_MIN, SPAWN_MAX, DESPAWN,
    POWER_CHANCE, POWER_MAX, POWER_SPAWN_MIN, POWER_SPAWN_MAX, POWER_DESPAWN,
    SHRINK_FLOOR, MAX_EFFECT_MS, CASUAL_INVINCIBLE_MS, RAINBOW_TTL_MS,
    MAGNET_RADIUS, SMASH_POINTS_PER_CELL, FREEZE_SLOW_MULTIPLIER,
    OBSTACLE_COUNT, OBSTACLE_INIT_MIN, OBSTACLE_INIT_MAX,
    OBSTACLE_SPAWN_MIN, OBSTACLE_SPAWN_MAX, OBSTACLE_DESPAWN, OBSTACLE_BUFFER,
    OBSTACLE_SHAPES, OBSTACLE_STYLES,
    BASE_TICK, MIN_TICK, MIN_TICK_FLOOR, MAX_TICK_CEIL,
    DIRS, FISH_TYPES, FISH_BY_ID, POWER_TYPES, POWER_BY_ID, EFFECT_KEYS,
    SPEED_MULTIPLIER, SLOW_MULTIPLIER, DIFFICULTIES, DIFFICULTY_IDS, STAGES,
    Occupancy, Body, hash2, fmt, formatNumber: fmt, pickWeighted, pickFishType, pickPowerType,
    spawnFish, spawnFishOfType, spawnFishParty, maybeSpawnPowerUp, refillFish,
    transformObstacleCells, spawnObstacle, refillObstacles, rebuildObstacleOcc,
    calcTick, createGame, queueDir, step, drainEvents, setDifficulty, setCasual, getStageInfo,
    eatFishAt, takePowerUpAt, applyCasualPenalty, applyMagnet, smashObstacleAt,
    updateEffectTimers, updateFishTimers,
  };
}
