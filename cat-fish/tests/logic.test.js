/* 猫猫吃鱼 · 纯逻辑测试（零依赖，直接运行：node tests/logic.test.js） */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { performance } = require('node:perf_hooks');

const JS_DIR = path.join(__dirname, '..', 'js');
const JS_FILES = ['config.js', 'body.js', 'world.js', 'logic.js'];
const sandbox = { console, performance };
const context = vm.createContext(sandbox);
try {
  for (const file of JS_FILES) {
    const source = fs.readFileSync(path.join(JS_DIR, file), 'utf8');
    vm.runInContext(source, context, { filename: 'js/' + file });
  }
} catch (err) {
  console.error('FAIL 加载逻辑模块: ' + err.message);
  process.exit(1);
}

const API_NAMES = [
  'CELL', 'MAX_SEGMENTS', 'FISH_COUNT', 'SPAWN_MIN', 'SPAWN_MAX', 'DESPAWN',
  'POWER_CHANCE', 'POWER_MAX', 'POWER_SPAWN_MIN', 'POWER_SPAWN_MAX', 'POWER_DESPAWN',
  'SHRINK_FLOOR', 'MAX_EFFECT_MS', 'CASUAL_INVINCIBLE_MS', 'RAINBOW_TTL_MS',
  'MAGNET_RADIUS', 'SMASH_POINTS_PER_CELL', 'FREEZE_SLOW_MULTIPLIER',
  'OBSTACLE_COUNT', 'OBSTACLE_INIT_MIN', 'OBSTACLE_INIT_MAX',
  'OBSTACLE_SPAWN_MIN', 'OBSTACLE_SPAWN_MAX', 'OBSTACLE_DESPAWN', 'OBSTACLE_BUFFER',
  'OBSTACLE_SHAPES', 'OBSTACLE_STYLES',
  'BASE_TICK', 'MIN_TICK', 'MIN_TICK_FLOOR', 'MAX_TICK_CEIL',
  'DIRS', 'FISH_TYPES', 'FISH_BY_ID', 'POWER_TYPES', 'POWER_BY_ID', 'EFFECT_KEYS',
  'SPEED_MULTIPLIER', 'SLOW_MULTIPLIER', 'DIFFICULTIES', 'DIFFICULTY_IDS', 'STAGES',
  'Occupancy', 'Body', 'hash2', 'fmt', 'pickWeighted', 'pickFishType', 'pickPowerType',
  'spawnFish', 'spawnFishOfType', 'spawnFishParty', 'maybeSpawnPowerUp', 'refillFish',
  'transformObstacleCells', 'spawnObstacle', 'refillObstacles', 'rebuildObstacleOcc',
  'calcTick', 'createGame', 'queueDir',
  'step', 'drainEvents', 'setDifficulty', 'setCasual', 'getStageInfo', 'eatFishAt', 'takePowerUpAt', 'applyCasualPenalty', 'applyMagnet', 'smashObstacleAt', 'updateEffectTimers', 'updateFishTimers',
];
const api = vm.runInContext('({' + API_NAMES.join(',') + '})', context);

let passed = 0;
let failed = 0;
const failedNames = [];

function test(name, fn) {
  try {
    fn();
    passed++;
  } catch (err) {
    failed++;
    failedNames.push(name);
    const locs = (err.stack || '').split('\n').filter((l) => l.includes('logic.test.js'));
    const loc = locs[1] || locs[0];
    console.log('FAIL ' + name + ' — ' + err.message + (loc ? '  @' + loc.trim() : ''));
  }
}
function ok(cond, msg) {
  if (!cond) throw new Error(msg || '断言失败');
}
function eq(actual, expected, msg) {
  if (!Object.is(actual, expected)) {
    throw new Error((msg ? msg + ': ' : '') + '期望 ' + String(expected) + '，实际 ' + String(actual));
  }
}
function near(actual, expected, eps, msg) {
  if (!(Math.abs(actual - expected) <= eps)) {
    throw new Error((msg ? msg + ': ' : '') + '期望约 ' + expected + '（±' + eps + '），实际 ' + actual);
  }
}
function fresh(seed, opts) {
  return api.createGame(Object.assign({ rng: makeRng(seed) }, opts || {}));
}
function makeRng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function key(p) { return p.x + ',' + p.y; }

/** 用给定坐标（头→尾）重建身体；这里给的是头在前的顺序。 */
function setSnake(g, headToTail) {
  const b = new api.Body();
  for (let i = headToTail.length - 1; i >= 0; i--) b.pushHead({ x: headToTail[i][0], y: headToTail[i][1] });
  g.body = b;
  g.length = headToTail.length;
  g.dirQueue = [];
  g.events = [];
  g.grow = 0;
  g.alive = true;
  g.fishes = [];
  g.powerUps = [];
  return g;
}
function makeLineGame(len, seed) {
  const g = api.createGame({ rng: makeRng(seed || 31), obstacles: false });
  const pts = [];
  for (let x = 0; x >= -(len - 1); x--) pts.push([x, 0]); // 头→尾，setSnake 内部反向压入
  setSnake(g, pts); // 头在最右 (0,0)，尾在 (-len+1,0)
  g.dir = api.DIRS.right;
  g.effects = { speed: 0, slow: 0, invincible: 0 };
  g.rng = makeRng((seed || 31) + 100);
  return g;
}

/* ===================== T2 数据结构 ===================== */

test('T2 Occupancy 同格加两次、删一次仍占用', () => {
  const occ = new api.Occupancy();
  occ.add(2, 3);
  occ.add(2, 3);
  eq(occ.count(2, 3), 2);
  ok(occ.has(2, 3));
  occ.del(2, 3);
  eq(occ.count(2, 3), 1);
  ok(occ.has(2, 3));
  occ.del(2, 3);
  eq(occ.count(2, 3), 0);
  ok(!occ.has(2, 3));
  occ.add({ x: 5, y: 6 });
  ok(occ.has(5, 6));
});

test('T2 Body 插 1000 删 500 后 size=500，头仍是最后插入的，占用同步', () => {
  const b = new api.Body();
  for (let i = 0; i < 1000; i++) b.pushHead({ x: i, y: 0 });
  eq(b.size, 1000);
  eq(b.at(0).x, 999);
  eq(b.at(999).x, 0);
  ok(b.occ.has(999, 0));
  for (let i = 0; i < 500; i++) b.popTail();
  eq(b.size, 500);
  eq(b.at(0).x, 999, '头');
  eq(b.at(499).x, 500, '尾');
  eq(b.at(500), undefined);
  eq(b.occ.count(999, 0), 1);
  eq(b.occ.count(500, 0), 1);
  eq(b.occ.count(499, 0), 0);
});

test('T2 createGame 初始状态：3 节(从 0,0 向左)、头朝右、12 条鱼、事件为空', () => {
  const g = fresh(42);
  eq(g.length, 3);
  eq(g.body.size, 3);
  eq(g.body.at(0).x, 0); eq(g.body.at(0).y, 0);
  eq(g.body.at(1).x, -1); eq(g.body.at(2).x, -2);
  eq(g.dir.x, 1); eq(g.dir.y, 0);
  eq(g.dirQueue.length, 0);
  eq(g.grow, 0);
  eq(g.alive, true);
  eq(g.casual, false);
  eq(g.steps, 0);
  eq(g.fishes.length, api.FISH_COUNT);
  // 初始补鱼时也可能触发 4% 道具机会，因此允许 0~POWER_MAX 个，但不允许越界。
  ok(g.powerUps.length >= 0 && g.powerUps.length <= api.POWER_MAX, '初始道具数量应在 0~POWER_MAX');
  eq(g.events.length, 0);
  eq(g.effects.speed, 0); eq(g.effects.slow, 0); eq(g.effects.invincible, 0);
  near(g.tickMs, api.calcTick(g), 1e-9);
  near(g.tickMs, 150 - Math.log2(3) * 8, 1e-9);
});

test('T2/T5 新游戏鱼都在空位、互不重叠、离猫头约 4~18 格', () => {
  for (let seed = 1; seed <= 8; seed++) {
    const g = fresh(seed);
    const seen = new Set();
    for (const f of g.fishes) {
      ok(Number.isInteger(f.x) && Number.isInteger(f.y), '坐标应为整数');
      ok(!g.body.occ.has(f.x, f.y), '鱼不能刷在身体上');
      const d = Math.hypot(f.x - 0, f.y - 0);
      ok(d >= 3 && d <= 19, '初始鱼距离异常: ' + d);
      ok(!seen.has(key(f)), '鱼之间不能重叠');
      seen.add(key(f));
      ok(f.type === 'normal' || f.type === 'gold' || f.type === 'rainbow' || f.type === 'puffer');
    }
    eq(seen.size, api.FISH_COUNT);
    for (const u of g.powerUps) ok(!g.body.occ.has(u.x, u.y) && !seen.has(key(u)), '道具与鱼/身体不能重叠');
  }
});

/* ===================== T3 直接控制 ===================== */

test('T3 向右走一步：头到 (1,0)，身体跟到 (0,0)，前进时尾巴移走', () => {
  const g = fresh(123);
  eq(api.step(g), true);
  eq(g.alive, true);
  eq(g.body.at(0).x, 1); eq(g.body.at(0).y, 0);
  eq(g.body.at(1).x, 0);
  eq(g.body.at(2).x, -1);
  eq(g.body.size, 3);
  eq(g.steps, 1);
  eq(g.body.occ.count(-2, 0), 0);
});

test('T3 queueDir：忽略同向/反向，队列最多 2，连续两步 up→left 合法且存活', () => {
  const g = makeLineGame(3, 7);
  g.dir = api.DIRS.right;
  eq(api.queueDir(g, 'left'), false, '不能掉头');
  eq(api.queueDir(g, 'right'), false, '同向无效');
  eq(api.queueDir(g, 'nope'), false);
  eq(g.dirQueue.length, 0);
  eq(api.queueDir(g, 'up'), true);
  eq(api.queueDir(g, 'left'), true);
  eq(api.queueDir(g, 'down'), false, '队列已满');
  eq(g.dirQueue.length, 2);
  eq(api.step(g), true); // up → (0,-1)
  eq(g.dir.x, 0); eq(g.dir.y, -1);
  eq(g.body.at(0).x, 0); eq(g.body.at(0).y, -1);
  eq(api.step(g), true); // left → (-1,-1)
  eq(g.dir.x, -1); eq(g.dir.y, 0);
  eq(g.body.at(0).x, -1); eq(g.body.at(0).y, -1);
  eq(g.alive, true);
  eq(g.dirQueue.length, 0);
});

test('T3 2×2 自撞：长度撑大时头进入身体就死亡，死亡后 step 不再推进', () => {
  const g = makeLineGame(3, 5);
  g.grow = 10; // 正在长身体，尾巴不离开
  ok(api.queueDir(g, 'up'));
  eq(api.step(g), true);
  ok(api.queueDir(g, 'left'));
  eq(api.step(g), true);
  ok(api.queueDir(g, 'down'));
  eq(api.step(g), false);
  eq(g.alive, false);
  const dies = g.events.filter((e) => e.type === 'die');
  eq(dies.length, 1);
  eq(dies[0].x, -1); eq(dies[0].y, 0);
  eq(dies[0].cause, 'self');
  const steps = g.steps;
  const size = g.body.size;
  eq(api.step(g), false, '死亡后 step 返回 false');
  eq(g.steps, steps);
  eq(g.body.size, size);
});

test('T3 头进入“这一步会移走的尾巴”格：不死', () => {
  const g = makeLineGame(4, 9);
  // 头(0,0) → (0,1) → (1,1) → 尾(1,0)；向右走正好进入尾巴格
  setSnake(g, [[0, 0], [0, 1], [1, 1], [1, 0]]);
  g.dir = api.DIRS.right;
  g.grow = 0;
  g.effects = { speed: 0, slow: 0, invincible: 0 };
  g.rng = makeRng(90);
  eq(api.step(g), true);
  eq(g.alive, true);
  eq(g.body.at(0).x, 1); eq(g.body.at(0).y, 0);
  eq(g.body.size, 4);
  eq(g.body.occ.count(1, 0), 1, '新旧尾只应留重合的一份占用');
  eq(g.events.filter((e) => e.type === 'die').length, 0);
});

test('T3 同样的尾巴格：如果不会让位（在长身体/身体满 5000）则是自撞死亡', () => {
  const g = makeLineGame(4, 9);
  setSnake(g, [[0, 0], [0, 1], [1, 1], [1, 0]]);
  g.dir = api.DIRS.right;
  g.grow = 1; // 这一步不会 popTail
  g.effects = { speed: 0, slow: 0, invincible: 0 };
  g.rng = makeRng(91);
  eq(api.step(g), false);
  eq(g.alive, false);
  ok(g.events.some((e) => e.type === 'die' && e.x === 1 && e.y === 0));
});

test('T3 吃普通鱼：当步 grow+1，下一步 length+1；score/eaten/event 正确，鱼补回 12', () => {
  const g = makeLineGame(3, 11);
  g.fishes = [{ x: 1, y: 0, type: api.FISH_BY_ID.normal }];
  g.rng = makeRng(12);
  eq(api.step(g), true);
  eq(g.grow, 1);
  eq(g.length, 3);
  eq(g.eaten, 1);
  eq(g.score, 10);
  eq(g.eatenByType.normal, 1);
  eq(g.body.size, 3);
  eq(g.fishes.length, api.FISH_COUNT, '吃掉的鱼应补回');
  const ev = g.events.find((e) => e.type === 'eat');
  ok(ev, '应有 eat 事件');
  eq(ev.fishId, 'normal'); eq(ev.fish, 'normal');
  eq(ev.points, 10); eq(ev.grow, 1); eq(ev.x, 1); eq(ev.y, 0);

  // 排除刚刷在正前方 (2,0) 的鱼/道具，避免干扰“下一步长 1 节”的断言
  g.fishes = g.fishes.filter((f) => !(f.x === 2 && f.y === 0));
  g.powerUps = g.powerUps.filter((u) => !(u.x === 2 && u.y === 0));
  eq(api.step(g), true);
  eq(g.length, 4, 'grow 消耗后长度 +1');
  eq(g.grow, 0);
  eq(g.body.size, 4);
  eq(g.body.at(0).x, 2);
});

test('T3 鱼类型成长值/分值：金鱼 +5/25，彩虹鱼 +50/100', () => {
  for (const [id, grow, points] of [['gold', 5, 25], ['rainbow', 50, 100]]) {
    const g = makeLineGame(3, 21);
    g.fishes = [{ x: 1, y: 0, type: id }];
    g.rng = makeRng(22);
    eq(api.step(g), true);
    eq(g.grow, grow, id + ' grow');
    eq(g.score, points, id + ' points');
    eq(g.eatenByType[id], 1);
    eq(g.length, 3, id + ' 当步长度不变');
    const ev = g.events.find((e) => e.type === 'eat');
    eq(ev.fishId, id);
  }
});

test('T3 吃鱼/道具与撞身体同一步：以撞为先，不进食、不获得道具', () => {
  const g = makeLineGame(4, 30);
  setSnake(g, [[0, 0], [0, 1], [1, 1], [1, 0]]);
  g.dir = api.DIRS.right;
  g.grow = 1;
  g.effects = { speed: 0, slow: 0, invincible: 0 };
  g.fishes = [{ x: 1, y: 0, type: 'normal' }];
  g.powerUps = [{ x: 1, y: 0, type: 'catnip' }];
  eq(api.step(g), false);
  eq(g.alive, false);
  eq(g.eaten, 0);
  eq(g.score, 0);
  eq(g.grow, 1);
  eq(g.effects.speed, 0);
  eq(g.fishes.length, 1);
  eq(g.powerUps.length, 1);
  eq(g.events.filter((e) => e.type === 'die').length, 1);
  eq(g.events.filter((e) => e.type === 'eat' || e.type === 'power').length, 0);
});

test('T9 河豚：-3 节，最低保留 3 节', () => {
  const g = makeLineGame(10, 41);
  g.fishes = [{ x: 1, y: 0, type: 'puffer' }];
  eq(api.step(g), true);
  eq(g.length, 7, '10 - 3');
  eq(g.body.size, 7);
  eq(g.grow, 0);
  eq(g.score, 0);
  eq(g.eatenByType.puffer, 1);
  eq(g.body.at(0).x, 1);
  const ev = g.events.find((e) => e.type === 'eat');
  eq(ev.fishId, 'puffer'); eq(ev.grow, -3); eq(ev.points, 0);

  const small = makeLineGame(3, 42);
  small.fishes = [{ x: 1, y: 0, type: 'puffer' }];
  eq(api.step(small), true);
  eq(small.length, 3);
  eq(small.body.size, 3);

  const four = makeLineGame(4, 43);
  four.fishes = [{ x: 1, y: 0, type: 'puffer' }];
  eq(api.step(four), true);
  eq(four.length, 3);
  eq(four.body.size, 3);
});

test('T3 events 可由调用方 drainEvents 清空', () => {
  const g = makeLineGame(3, 51);
  g.fishes = [{ x: 1, y: 0, type: 'normal' }];
  eq(api.step(g), true);
  const evs = api.drainEvents(g);
  ok(evs.some((e) => e.type === 'eat'));
  eq(g.events.length, 0);
  eq(api.drainEvents(g).length, 0);
});

/* ===================== T5 数量与生成 ===================== */

test('T5 鱼类型权重约 75/15/3/7（2 万次抽样，容差 2 个百分点）', () => {
  const rng = makeRng(2026);
  const counts = { normal: 0, gold: 0, rainbow: 0, puffer: 0 };
  const N = 20000;
  for (let i = 0; i < N; i++) counts[api.pickFishType(rng).id]++;
  const expected = { normal: 0.75, gold: 0.15, rainbow: 0.03, puffer: 0.07 };
  for (const id of Object.keys(expected)) {
    const p = counts[id] / N;
    ok(Math.abs(p - expected[id]) <= 0.02, id + ' 实际频率 ' + p.toFixed(4) + '，期望 ' + expected[id]);
  }
});

test('T5 fmt 大数字：999 / 1.2万 / 3.5亿 / 1.0万亿', () => {
  eq(api.fmt(999), '999');
  eq(api.fmt(12345), '1.2万');
  eq(api.fmt(350000000), '3.5亿');
  eq(api.fmt(0), '0');
  eq(api.fmt(1234567890123), '1.2万亿');
  eq(api.fmt(10000), '1.0万');
});

test('T5 直走 500 步：每一步附近鱼数量始终为 FISH_COUNT，鱼与身体不重叠', () => {
  const g = api.createGame({ rng: makeRng(2024), obstacles: false });
  for (let i = 0; i < 500; i++) {
    eq(api.step(g), true, '第 ' + i + ' 步应存活');
    eq(g.fishes.length, api.FISH_COUNT, '第 ' + i + ' 步鱼数');
    const seen = new Set();
    for (const f of g.fishes) {
      ok(!g.body.occ.has(f.x, f.y), '第 ' + i + ' 步有鱼刷在身体上: ' + key(f));
      ok(!seen.has(key(f)), '第 ' + i + ' 步鱼重叠');
      seen.add(key(f));
    }
    const pseen = new Set();
    for (const u of g.powerUps) {
      ok(!g.body.occ.has(u.x, u.y), '道具刷在身体上');
      ok(!seen.has(key(u)), '道具与鱼重叠');
      ok(!pseen.has(key(u)), '道具之间重叠');
      pseen.add(key(u));
    }
    ok(g.powerUps.length <= api.POWER_MAX);
  }
  ok(g.length > 3, '500 步内应吃到一些鱼');
});

test('T5 离猫头超过 40 格的鱼、超过 50 格的道具被回收并补齐', () => {
  const g = fresh(55);
  g.fishes.push({ x: 1000, y: 1000, type: 'normal' });
  g.powerUps.push({ x: 1000, y: 1000, type: 'catnip' });
  eq(g.fishes.length, api.FISH_COUNT + 1);
  eq(api.step(g), true);
  ok(!g.fishes.some((f) => f.x === 1000 && f.y === 1000), '远处的鱼应被回收');
  ok(!g.fishes.some((f) => Math.abs(f.x - g.body.at(0).x) + Math.abs(f.y - g.body.at(0).y) > api.DESPAWN), '不应残留过远鱼');
  ok(!g.powerUps.some((u) => u.x === 1000 && u.y === 1000), '远处的道具应被回收');
  eq(g.fishes.length, api.FISH_COUNT, '应补回 12 条鱼');
});

/* ===================== T7 大长度性能 ===================== */

test('T7 长度 2 万+：螺旋 30000 步不碰撞，低于 2 秒，body 节数受 MAX_SEGMENTS 约束', () => {
  const t0 = performance.now();
  const g = api.createGame({ rng: makeRng(777), obstacles: false });
  g.grow = 20000;
  let steps = 0;
  const advance = (n) => {
    for (let i = 0; i < n && steps < 30000; i++) {
      if (!api.step(g)) throw new Error('螺旋第 ' + steps + ' 步意外死亡，head=' + key(g.body.at(0)));
      steps++;
    }
  };
  advance(8); // 先向右 8 步
  const turns = ['down', 'left', 'up', 'right'];
  let j = 0;
  while (steps < 30000) {
    const len = 8 * (Math.floor((j + 1) / 2) + 1); // 8,16,16,24,24,... 的方形扩张螺旋
    if (!api.queueDir(g, turns[j % 4])) throw new Error('queueDir 在第 ' + j + ' 个弯被拒绝');
    advance(Math.min(len, 30000 - steps));
    j++;
  }
  const elapsed = performance.now() - t0;
  eq(g.steps, 30000);
  eq(g.alive, true);
  ok(g.length > api.MAX_SEGMENTS, '数值长度应超过 5000（实际 ' + g.length + '）');
  eq(g.body.size, api.MAX_SEGMENTS, '实际身体节数应停在 5000');
  ok(elapsed < 2000, '30000 步耗时 ' + elapsed.toFixed(1) + 'ms，超过 2000ms');
  console.log('  · T7 实测：30000 步 ' + elapsed.toFixed(1) + ' ms，length=' + g.length + '，body.size=' + g.body.size);
});

/* ===================== T8 速度与道具 ===================== */

test('T8 速度曲线：BASE_TICK150 - log2(length)*8，不低于 60；难度改变速度', () => {
  const g = fresh(1);
  near(api.calcTick(g), 150 - Math.log2(3) * 8, 1e-9);
  g.length = 1000;
  near(api.calcTick(g), Math.max(60, 150 - Math.log2(1000) * 8), 1e-9);
  g.length = 1e6;
  eq(api.calcTick(g), 60, '普通难度封顶 60');

  g.length = 3;
  eq(api.setDifficulty(g, 'hard'), true);
  eq(g.difficulty, 'hard');
  near(g.tickMs, 120 - Math.log2(3) * 9, 1e-9);
  near(api.calcTick(g), 120 - Math.log2(3) * 9, 1e-9);
  eq(api.setDifficulty(g, 'easy'), true);
  near(api.calcTick(g), 180 - Math.log2(3) * 6, 1e-9);
  eq(api.setDifficulty(g, 'normal'), true);
  eq(api.setDifficulty(g, 'not-a-level'), false);
  eq(g.difficulty, 'normal');
});

test('T8 猫薄荷 ×1.5、毛线球 ×0.6，且夹在 40~450ms 之间', () => {
  const g = fresh(2);
  const base3 = 150 - Math.log2(3) * 8;
  g.effects.speed = 1;
  near(api.calcTick(g), base3 / 1.5, 1e-9);
  g.effects.speed = 0;
  g.effects.slow = 1;
  near(api.calcTick(g), base3 / 0.6, 1e-9);
  g.length = 1e6;
  g.effects.slow = 0; g.effects.speed = 1;
  near(api.calcTick(g), 40, 1e-9, '加速最低 40ms');
  g.effects.speed = 0; g.effects.slow = 1; g.length = 3;
  near(api.calcTick(g), base3 / 0.6, 1e-9, '减速在普通长度下低于 450');
});

test('T9 猫薄荷：6 秒加速，按真实时间倒计时且不随步数骤降', () => {
  const g = makeLineGame(3, 61);
  g.effects = { speed: 0, slow: 0, invincible: 0, magnet: 0, smash: 0, double: 0, freeze: 0 };
  g.powerUps = [{ x: 1, y: 0, type: 'catnip' }];
  eq(api.step(g), true);
  eq(g.effects.speed, 6000, '拾取后剩余 6000ms（6 秒）');
  eq(g.effects.slow, 0);
  ok(!g.powerUps.some((u) => u.x === 1 && u.y === 0 && u.type === 'catnip'), '道具被吃掉');
  const ev = g.events.find((e) => e.type === 'power');
  ok(ev); eq(ev.powerId, 'catnip'); eq(ev.effect, 'speed'); eq(ev.x, 1); eq(ev.y, 0);
  near(g.tickMs, api.calcTick(g), 1e-9);
  near(g.tickMs, (150 - Math.log2(3) * 8) / 1.5, 1e-9, '当步 tick 立即缩短');
  // 连续走 20 步但未推进时间，剩余毫秒数保持不变
  for (let i = 0; i < 20; i++) {
    g.fishes = []; g.powerUps = [];
    eq(api.step(g), true);
  }
  eq(g.effects.speed, 6000, 'step 不再扣除道具时间');
  api.updateEffectTimers(g, 3500);
  eq(g.effects.speed, 2500);
  ok(g.tickMs < 150 - Math.log2(3) * 8, '倒计时未归零仍加速');
  api.updateEffectTimers(g, 2500);
  eq(g.effects.speed, 0, '归零后恢复原速');
  near(g.tickMs, 150 - Math.log2(3) * 8, 1e-9, '到期后恢复原间隔');
});

test('T9 毛线球：7 秒减速 ×0.6；无敌罐头：6 秒允许穿过自己', () => {
  const g = makeLineGame(3, 62);
  g.effects = { speed: 0, slow: 0, invincible: 0, magnet: 0, smash: 0, double: 0, freeze: 0 };
  g.powerUps = [{ x: 1, y: 0, type: 'yarn' }];
  eq(api.step(g), true);
  eq(g.effects.slow, 7000);
  eq(g.effects.speed, 0);
  near(g.tickMs, (150 - Math.log2(3) * 8) / 0.6, 1e-9);
  api.updateEffectTimers(g, 7000);
  eq(g.effects.slow, 0);
  near(g.tickMs, 150 - Math.log2(3) * 8, 1e-9);

  const h = makeLineGame(3, 63);
  h.effects = { speed: 0, slow: 0, invincible: 0, magnet: 0, smash: 0, double: 0, freeze: 0 };
  h.powerUps = [{ x: 1, y: 0, type: 'can' }];
  eq(api.step(h), true);
  eq(h.effects.invincible, 6000);
  eq(h.effects.speed, 0);
  ok(h.events.some((e) => e.type === 'power' && e.powerId === 'can' && e.effect === 'invincible'));
});

test('T9 无敌：穿过自己；时间归零仍重叠则自动保底延后，离开后正常解除', () => {
  const g = makeLineGame(4, 70);
  setSnake(g, [[0, 0], [0, 1], [1, 1], [1, 0]]);
  g.dir = api.DIRS.right;
  g.grow = 1; // 已撑大，尾巴不让位 → 正向会撞到 (1,0)
  g.effects = { speed: 0, slow: 0, invincible: 100, magnet: 0, smash: 0, double: 0, freeze: 0 };
  g.rng = makeRng(71);
  eq(api.step(g), true, '无敌期间不死亡');
  eq(g.alive, true);
  eq(g.length, 5);
  eq(g.body.occ.count(1, 0), 2, '此时新的头压在原尾格上');
  eq(g.grow, 0);

  // 推进时间超过 100ms，因仍重叠身体，应保底延后
  api.updateEffectTimers(g, 500);
  ok(g.effects.invincible > 0, '仍与身体重叠时无敌应保底延后');

  // 向右离开重叠格到 (2,0) 后再次计时归零
  eq(api.step(g), true);
  eq(g.alive, true);
  api.updateEffectTimers(g, 1000);
  eq(g.effects.invincible, 0, '离开重叠后正常解除');
  eq(g.body.occ.count(2, 0), 1);
});

test('T9 休闲模式：自撞不死，长度减半（最低 3），清空待增长并获得 2.5 秒无敌', () => {
  const g = makeLineGame(4, 80);
  setSnake(g, [[0, 0], [0, 1], [1, 1], [1, 0]]);
  g.dir = api.DIRS.right;
  g.grow = 1;
  g.casual = true;
  g.effects = { speed: 0, slow: 0, invincible: 0, magnet: 0, smash: 0, double: 0, freeze: 0 };
  g.rng = makeRng(81);
  eq(api.step(g), true, '休闲模式自撞仍存活');
  eq(g.alive, true);
  // 先正常走一步：grow 消耗后长度 5，然后自撞惩罚减半 → max(3, floor(5/2)) = 3
  eq(g.length, 3, '长度减半且不低于 3');
  eq(g.grow, 0, '待增长清空');
  eq(g.body.size, 3, '身体同步缩短');
  eq(g.body.at(0).x, 1); eq(g.body.at(0).y, 0);
  eq(g.effects.invincible, api.CASUAL_INVINCIBLE_MS, '无敌时间=2500ms');
  ok(g.events.some((e) => e.type === 'casual'), '应发出 casual 事件');
  eq(g.events.filter((e) => e.type === 'die').length, 0);
  // 之后即使贴着身体也不会立刻死亡
  g.effects.invincible = 1000; g.grow = 1;
  g.dir = api.DIRS.up; g.dirQueue = [];
  g.fishes = []; g.powerUps = [];
  const survived = api.step(g);
  ok(survived && g.alive, '休闲模式保护期内继续存活');
});

test('T9 休闲模式：applyCasualPenalty 从 10 节减半到 5 节、身体同步、无敌为 2500ms', () => {
  const g = makeLineGame(10, 82);
  g.grow = 0;
  g.effects = { speed: 0, slow: 0, invincible: 0, magnet: 0, smash: 0, double: 0, freeze: 0 };
  g.casual = true;
  api.applyCasualPenalty(g, { x: 0, y: 0 });
  eq(g.length, 5);
  eq(g.body.size, 5);
  eq(g.grow, 0);
  eq(g.effects.invincible, api.CASUAL_INVINCIBLE_MS);
  ok(g.events.some((e) => e.type === 'casual' && e.length === 5));

  const smallest = makeLineGame(3, 83);
  smallest.casual = true;
  api.applyCasualPenalty(smallest, { x: 0, y: 0 });
  eq(smallest.length, 3, '最低 3 节');
  eq(smallest.body.size, 3);
});

test('T9 setCasual 开关与 createGame({casual:true}) 生效，usedCasual 保持记录', () => {
  const g = fresh(3);
  eq(g.casual, false);
  eq(g.usedCasual, false);
  eq(api.setCasual(g, true), true);
  eq(g.casual, true);
  eq(g.usedCasual, true);
  eq(api.setCasual(g, false), false);
  eq(g.casual, false);
  eq(g.usedCasual, true, '本局开启过休闲模式后 usedCasual 保持 true');
  const h = fresh(4, { casual: true });
  eq(h.casual, true);
  eq(h.usedCasual, true);
});

test('T9 休闲模式自撞优先于吃鱼与拾取道具', () => {
  const g = makeLineGame(4, 86);
  setSnake(g, [[0, 0], [0, 1], [1, 1], [1, 0]]);
  g.dir = api.DIRS.right;
  g.grow = 1;
  g.casual = true;
  g.effects = { speed: 0, slow: 0, invincible: 0 };
  g.fishes = [{ x: 1, y: 0, type: 'puffer' }];
  g.powerUps = [{ x: 1, y: 0, type: 'catnip' }];
  eq(api.step(g), true);
  eq(g.alive, true);
  eq(g.eaten, 0, '自撞优先，不同步吃河豚');
  eq(g.score, 0);
  eq(g.effects.speed, 0, '自撞优先，不同步拿猫薄荷');
  ok(g.fishes.some((f) => f.x === 1 && f.y === 0 && f.type === 'puffer'), '原河豚仍未被吃掉');
  ok(g.powerUps.some((u) => u.x === 1 && u.y === 0 && u.type === 'catnip'), '原猫薄荷仍未被拾取');
  ok(g.events.some((e) => e.type === 'casual'));
});

test('阶段系统 getStageInfo 按得分推进与计算进度', () => {
  eq(api.STAGES.length, 5);
  const s0 = api.getStageInfo(0);
  eq(s0.stage.id, 'morning'); eq(s0.stage.index, 1); eq(s0.progress, 0); eq(s0.next.id, 'sunny');
  const s250 = api.getStageInfo(250);
  eq(s250.stage.id, 'morning'); near(s250.progress, 0.5, 1e-9);
  const s500 = api.getStageInfo(500);
  eq(s500.stage.id, 'sunny'); eq(s500.stage.index, 2); eq(s500.progress, 0);
  eq(api.getStageInfo(1500).stage.id, 'sunset');
  eq(api.getStageInfo(3000).stage.id, 'night');
  const sMax = api.getStageInfo(6000);
  eq(sMax.stage.id, 'starlight'); eq(sMax.stage.index, 5); eq(sMax.next, null); eq(sMax.progress, 1);
});

test('T9 休闲模式数值长度可超过 5000：惩罚后长度减半，实际身体不超过 MAX_SEGMENTS', () => {
  // makeLineGame(5000) 的直线身体正好 5000 节，数值 length/grow 模拟已吃出 12000 的超长蛇。
  const g = makeLineGame(5000, 84);
  g.length = 12000;
  g.grow = 8000;
  g.casual = true;
  g.effects = { speed: 0, slow: 0, invincible: 0 };
  api.applyCasualPenalty(g, { x: 0, y: 0 });
  eq(g.length, 6000, '长度减半');
  eq(g.body.size, api.MAX_SEGMENTS, '目标 6000 超过存储上限，身体保持 5000');
  eq(g.grow, 0);

  // 9000 → 4500：目标低于上限，需要裁掉多余的 500 节尾巴。
  const h = makeLineGame(5000, 85);
  h.length = 9000;
  h.grow = 4000;
  h.casual = true;
  h.effects = { speed: 0, slow: 0, invincible: 0 };
  api.applyCasualPenalty(h, { x: 0, y: 0 });
  eq(h.length, 4500);
  eq(h.body.size, 4500, '目标低于 5000 时裁到 4500');
  eq(h.grow, 0);
});

test('T9 道具 10% 概率：rng=0 初始 16 条鱼时攒满 POWER_MAX；rng=0.999 不产生道具', () => {
  eq(api.POWER_CHANCE, 0.10);
  const always = api.createGame({ rng: () => 0 });
  eq(always.fishes.length, api.FISH_COUNT);
  eq(always.powerUps.length, api.POWER_MAX, '每次生成鱼都触发 10% 且达到上限');
  ok(always.powerUps.every((u) => u.type === 'catnip'));
  const never = api.createGame({ rng: () => 0.999 });
  eq(never.fishes.length, api.FISH_COUNT);
  eq(never.powerUps.length, 0, 'rand>=0.10 不应给道具');
});

test('T9 10% 边界：0.099 命中、0.10 不命中；道具数量受 POWER_MAX 限制', () => {
  const g = makeLineGame(3, 90);
  g.powerUps = [];
  let seq = [0.099, 0.1, 0.5];
  const rng = () => (seq.length ? seq.shift() : 0.5);
  const item = api.maybeSpawnPowerUp(g, rng);
  ok(item !== null, '0.099 < 0.10 应生成');
  eq(g.powerUps.length, 1);
  // 权重：14(catnip) 12(yarn) 12(can) 9(bomb) 12(magnet) ... 累计到 magnet 为 59，0.5*100=50 → 落 magnet
  eq(item.type, 'magnet');
  g.powerUps = [];
  eq(api.maybeSpawnPowerUp(g, () => 0.10), null, '0.10 不命中（小于才是命中）');
  eq(g.powerUps.length, 0);
  g.powerUps = Array.from({ length: api.POWER_MAX }, (_, i) => ({ x: 30 + i * 2, y: 30, type: 'catnip' }));
  eq(api.maybeSpawnPowerUp(g, () => 0), null, '达到 POWER_MAX 不再生成');
  eq(g.powerUps.length, api.POWER_MAX);
});

test('T9 静态数值对齐：CELL24 / MAX5000 / 鱼16 / 权重与成长 / 十种道具时长', () => {
  eq(api.CELL, 24);
  eq(api.MAX_SEGMENTS, 5000);
  eq(api.FISH_COUNT, 16);
  eq(api.SPAWN_MIN, 4); eq(api.SPAWN_MAX, 18); eq(api.DESPAWN, 40);
  eq(api.BASE_TICK, 150); eq(api.MIN_TICK, 60);
  const weights = {}; for (const t of api.FISH_TYPES) weights[t.id] = t.weight;
  eq(weights.normal, 75); eq(weights.gold, 15); eq(weights.rainbow, 3); eq(weights.puffer, 7);
  eq(api.FISH_BY_ID.normal.grow, 1); eq(api.FISH_BY_ID.gold.grow, 5);
  eq(api.FISH_BY_ID.rainbow.grow, 50); eq(api.FISH_BY_ID.puffer.grow, -3);
  eq(api.FISH_BY_ID.normal.points, 10); eq(api.FISH_BY_ID.gold.points, 25);
  eq(api.FISH_BY_ID.rainbow.points, 100); eq(api.FISH_BY_ID.puffer.points, 0);
  const pw = {}; for (const p of api.POWER_TYPES) pw[p.id] = p;
  eq(api.POWER_TYPES.length, 10);
  eq(pw.catnip.effect, 'speed'); eq(pw.catnip.durationMs, 6000);
  eq(pw.yarn.effect, 'slow'); eq(pw.yarn.durationMs, 7000);
  eq(pw.can.effect, 'invincible'); eq(pw.can.durationMs, 6000);
  eq(pw.bomb.effect, 'blast'); eq(pw.bomb.durationMs, 0);
  eq(pw.magnet.effect, 'magnet'); eq(pw.magnet.durationMs, 8000);
  eq(pw.hammer.effect, 'smash'); eq(pw.hammer.durationMs, 8000);
  eq(pw.starbell.effect, 'double'); eq(pw.starbell.durationMs, 10000);
  eq(pw.flute.effect, 'party'); eq(pw.flute.durationMs, 0);
  eq(pw.ice.effect, 'freeze'); eq(pw.ice.durationMs, 8000);
  eq(pw.mystery.effect, 'mystery'); eq(pw.mystery.durationMs, 0);
  eq(api.RAINBOW_TTL_MS, 10000);
});

test('爆炸果子：立刻炸掉一半长度（最低 3 格），清空待增长，兼容超 5000 长度', () => {
  const g = makeLineGame(10, 91);
  g.grow = 6; // 本步先消耗 1 点待增长，length 10 → 11，再炸成 floor(11/2) = 5（炸掉 6 格）
  g.powerUps = [{ x: 1, y: 0, type: 'bomb' }];
  eq(api.step(g), true);
  eq(g.length, 5, '11 减半为 5');
  eq(g.body.size, 5, '身体同步裁到 5');
  eq(g.grow, 0, '清空待增长');
  const ev = g.events.find((e) => e.type === 'power' && e.powerId === 'bomb');
  ok(ev, '应发出 bomb power 事件');
  eq(ev.lost, 6);
  eq(ev.length, 5);

  const small = makeLineGame(3, 92);
  small.powerUps = [{ x: 1, y: 0, type: 'bomb' }];
  eq(api.step(small), true);
  eq(small.length, 3, '最低保留 3 格');
  eq(small.body.size, 3);

  const huge = makeLineGame(5000, 93);
  huge.length = 12000;
  huge.grow = 500;
  huge.powerUps = [{ x: 1, y: 0, type: 'bomb' }];
  eq(api.step(huge), true);
  eq(huge.length, 6000);
  eq(huge.body.size, api.MAX_SEGMENTS);
  eq(huge.grow, 0);
});

test('彩虹鱼 10 秒倒计时：生成带 ttlMs=10000，到期消失并补齐鱼群', () => {
  const g = makeLineGame(3, 94);
  g.fishes = [{ x: 5, y: 5, type: 'rainbow', ttlMs: api.RAINBOW_TTL_MS }];
  g.rng = () => 0.1; // 确保补出的新鱼不是彩虹鱼，避免干扰断言
  eq(api.updateFishTimers(g, 4000), 0);
  eq(g.fishes.length, 1);
  eq(g.fishes[0].ttlMs, 6000);
  eq(api.updateFishTimers(g, 5999), 0);
  eq(g.fishes[0].ttlMs, 1);
  eq(api.updateFishTimers(g, 2), 1);
  ok(g.events.some((e) => e.type === 'fishExpire' && e.fishId === 'rainbow' && e.x === 5 && e.y === 5));
  eq(g.fishes.length, api.FISH_COUNT, '消失后自动补齐鱼群');
  ok(!g.fishes.some((f) => f.x === 5 && f.y === 5 && f.type === 'rainbow'));
});

test('新道具：吸鱼铃铛、碎石猫爪、双倍星铃、鱼群小笛、冰霜鱼干、神秘盲盒', () => {
  // 1. 吸鱼铃铛：吸好鱼、避开河豚
  const gm = makeLineGame(4, 101);
  gm.powerUps = [{ x: 1, y: 0, type: 'magnet' }];
  gm.fishes = [
    { x: 3, y: 0, type: 'gold' },      // 距离 2 → 直接吸入
    { x: 5, y: 0, type: 'normal' },    // 距离 4 → 拉近 1 格
    { x: 2, y: 0, type: 'puffer' },    // 河豚 → 不吸引
  ];
  eq(api.step(gm), true);
  eq(gm.effects.magnet, 8000);
  eq(gm.eatenByType.gold, 1, '金鱼应被吸入');
  ok(gm.fishes.some((f) => f.x === 4 && f.y === 0 && f.type === 'normal'), '4 格处普通鱼应拉近到 (4,0)');
  ok(gm.fishes.some((f) => f.x === 2 && f.y === 0 && f.type === 'puffer'), '河豚不应被吸引');

  // 2. 碎石猫爪 + 双倍星铃：拍碎整簇障碍物并加双倍奖励分
  const gs = makeLineGame(5, 102);
  gs.effects.smash = 10;
  gs.effects.double = 10;
  gs.obstacles = [{ id: 7, shape: 'pair', style: 'rock', x: 1, y: 0, cells: [{ x: 1, y: 0 }, { x: 2, y: 0 }] }];
  api.rebuildObstacleOcc(gs);
  eq(api.step(gs), true);
  eq(gs.alive, true);
  eq(gs.obstacles.length, 0, '整簇障碍物应被拍碎移除');
  eq(gs.obstacleOcc.size, 0);
  eq(gs.score, 2 * api.SMASH_POINTS_PER_CELL * 2, '2 格 × 5 分 × 双倍 = 20 分');
  ok(gs.events.some((e) => e.type === 'smash' && e.count === 2 && e.points === 20 && e.doubled === true));

  // 3. 鱼群小笛：立刻召唤金鱼与彩虹鱼
  const gf = makeLineGame(4, 103);
  gf.powerUps = [{ x: 1, y: 0, type: 'flute' }];
  eq(api.step(gf), true);
  ok(gf.fishes.filter((f) => f.type === 'gold').length >= 4, '应召唤至少 4 条金鱼');
  ok(gf.fishes.some((f) => f.type === 'rainbow'), '应召唤至少 1 条彩虹鱼');

  // 4. 冰霜鱼干：冻结彩虹鱼 10 秒倒计时
  const gi = makeLineGame(4, 104);
  gi.effects.freeze = 15;
  gi.fishes = [{ x: 6, y: 6, type: 'rainbow', ttlMs: 8000 }];
  eq(api.updateFishTimers(gi, 5000), 0);
  eq(gi.fishes[0].ttlMs, 8000, '冻结期间倒计时不应递减');
  gi.effects.freeze = 0;
  eq(api.updateFishTimers(gi, 5000), 0);
  eq(gi.fishes[0].ttlMs, 3000, '解除冻结后正常倒计时');

  // 5. 神秘盲盒：命中 purify 时把场上河豚全部变成好鱼
  const gx = makeLineGame(4, 105);
  gx.fishes = [{ x: 8, y: 0, type: 'puffer' }, { x: 9, y: 1, type: 'puffer' }];
  gx.powerUps = [{ x: 1, y: 0, type: 'mystery' }];
  gx.rng = () => 0.99; // pool 最后一个是 'purify'
  eq(api.step(gx), true);
  const ev = gx.events.find((e) => e.type === 'power' && e.powerId === 'mystery');
  ok(ev && ev.rolled === 'purify' && ev.purified === 2, '应净化 2 条河豚');
  ok(!gx.fishes.some((f) => f.x === 8 && f.y === 0 && f.type === 'puffer'));
  ok(!gx.fishes.some((f) => f.x === 9 && f.y === 1 && f.type === 'puffer'));
});

test('障碍物生成：形状大小多样、避开出生跑道与鱼/身体、保留通道缓冲', () => {
  const sizes = new Set();
  const shapes = new Set();
  for (let seed = 1; seed <= 8; seed++) {
    const g = fresh(seed * 17);
    ok(g.obstacles.length >= 6 && g.obstacles.length <= api.OBSTACLE_COUNT, '应生成多簇障碍物，实际 ' + g.obstacles.length);
    const cellOwners = new Map();
    for (const ob of g.obstacles) {
      sizes.add(ob.cells.length);
      shapes.add(ob.shape);
      ok(['rock', 'moss', 'log'].includes(ob.style));
      for (const c of ob.cells) {
        ok(Number.isInteger(c.x) && Number.isInteger(c.y));
        ok(!(c.x >= -6 && c.x <= 11 && c.y >= -3 && c.y <= 3), '不能挡住开局安全跑道: ' + key(c));
        ok(!g.body.occ.has(c.x, c.y), '不能压在身体上');
        ok(g.obstacleOcc.has(c.x, c.y), 'obstacleOcc 必须同步');
        const k = key(c);
        ok(!cellOwners.has(k), '障碍物不能重叠');
        cellOwners.set(k, ob.id);
      }
    }
    // 任意两簇不同障碍物之间切比雪夫距离 > OBSTACLE_BUFFER（留出可通行通道）
    for (let i = 0; i < g.obstacles.length; i++) {
      for (let j = i + 1; j < g.obstacles.length; j++) {
        for (const a of g.obstacles[i].cells) {
          for (const b of g.obstacles[j].cells) {
            const cheb = Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
            ok(cheb > api.OBSTACLE_BUFFER, '两簇障碍物净空不足: ' + cheb);
          }
        }
      }
    }
    for (const f of g.fishes) ok(!g.obstacleOcc.has(f.x, f.y), '鱼不能刷在障碍物上');
    for (const u of g.powerUps) ok(!g.obstacleOcc.has(u.x, u.y), '道具不能刷在障碍物上');
  }
  ok(sizes.size >= 4, '应出现多种大小，实际: ' + Array.from(sizes).join(','));
  ok(shapes.size >= 5, '应出现多种形状，实际: ' + Array.from(shapes).join(','));
});

test('障碍物回收与碰撞：普通死亡 cause=obstacle、休闲减半保护、无敌穿石并顺延', () => {
  // 1. 远离回收
  const gr = fresh(88);
  gr.obstacles.push({ id: 9999, shape: 'single', style: 'rock', x: 500, y: 500, cells: [{ x: 500, y: 500 }] });
  api.rebuildObstacleOcc(gr);
  ok(gr.obstacleOcc.has(500, 500));
  api.step(gr);
  ok(!gr.obstacles.some((o) => o.id === 9999), '远处障碍物应被回收');
  ok(!gr.obstacleOcc.has(500, 500), '回收后占用表应同步移除');

  // 2. 普通模式撞障碍物死亡
  const g1 = makeLineGame(5, 95);
  g1.obstacles = [{ id: 1, shape: 'single', style: 'rock', x: 1, y: 0, cells: [{ x: 1, y: 0 }] }];
  api.rebuildObstacleOcc(g1);
  eq(api.step(g1), false);
  eq(g1.alive, false);
  eq(g1.deathCause, 'obstacle');
  ok(g1.events.some((e) => e.type === 'die' && e.cause === 'obstacle' && e.x === 1 && e.y === 0));

  // 3. 休闲模式撞障碍物不死，减半长度并获得无敌保护
  const g2 = makeLineGame(10, 96);
  g2.casual = true;
  g2.grow = 4;
  g2.obstacles = [{ id: 1, shape: 'single', style: 'moss', x: 1, y: 0, cells: [{ x: 1, y: 0 }] }];
  api.rebuildObstacleOcc(g2);
  eq(api.step(g2), true);
  eq(g2.alive, true);
  eq(g2.length, 5, '10 格减半为 5 格');
  eq(g2.grow, 0);
  ok(g2.effects.invincible > 0, '应给予无敌保护穿出障碍物');
  ok(g2.events.some((e) => e.type === 'casual'));

  // 4. 无敌罐头穿过障碍物；若时间归零仍停在障碍物内则自动保底延后
  const g3 = makeLineGame(5, 97);
  g3.effects.invincible = 100;
  g3.obstacles = [{ id: 1, shape: 'pair', style: 'log', x: 1, y: 0, cells: [{ x: 1, y: 0 }, { x: 2, y: 0 }] }];
  api.rebuildObstacleOcc(g3);
  eq(api.step(g3), true);
  eq(g3.alive, true);
  api.updateEffectTimers(g3, 500);
  ok(g3.effects.invincible > 0, '仍压在障碍物上时无敌应保底延后');
  eq(api.step(g3), true);
  api.updateEffectTimers(g3, 500);
  ok(g3.effects.invincible > 0, '仍在第二格障碍物上，继续保底延后');
  eq(api.step(g3), true);
  api.updateEffectTimers(g3, 1000);
  eq(g3.effects.invincible, 0, '离开障碍物后正常解除无敌');
});

/* ===================== 汇总 ===================== */
if (failed > 0) {
  console.log('\n失败用例：\n - ' + failedNames.join('\n - '));
  console.log('\n结果：通过 ' + passed + '，失败 ' + failed);
  process.exitCode = 1;
} else {
  console.log('\n全部通过：' + passed + ' / ' + passed + '，失败 0');
}
