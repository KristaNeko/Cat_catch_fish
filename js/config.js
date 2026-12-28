/* 猫猫吃鱼 · 纯数据与常量（浏览器 <script> 与 Node 测试共用） */
'use strict';

const CELL = 24;                 // 每格 24 像素
const MAX_SEGMENTS = 5000;       // 实际存储 / 绘制的身体节数上限（数值长度仍可无限涨）
const FISH_COUNT = 16;           // 猫头附近保持的鱼数量（略加密集让池塘更热闹）
const SPAWN_MIN = 4;             // 鱼最近生成距离（格）
const SPAWN_MAX = 18;            // 鱼最远生成距离（格）
const DESPAWN = 40;              // 离猫头超过 40 格（曼哈顿）的鱼回收

const POWER_CHANCE = 0.10;       // 每条鱼成功生成时，10% 概率同时出现一个道具
const POWER_MAX = 5;             // 场上最多同时存在的道具数
const POWER_SPAWN_MIN = 5;
const POWER_SPAWN_MAX = 20;
const POWER_DESPAWN = 50;
const SHRINK_FLOOR = 3;          // 河豚 / 爆炸果子 / 休闲模式扣减后的最低长度
const MAX_EFFECT_MS = 30000;     // 同类道具叠加的剩余时间上限（毫秒：30 秒）
const CASUAL_INVINCIBLE_MS = 2500; // 休闲模式撞击后的无敌保护时间（毫秒：2.5 秒）
const RAINBOW_TTL_MS = 10000;    // 彩虹鱼存在时间（毫秒）：10 秒后消失
const MAGNET_RADIUS = 4.5;       // 吸鱼铃铛吸引范围（格）
const SMASH_POINTS_PER_CELL = 5; // 碎石猫爪每碎 1 格障碍物奖励分
const FREEZE_SLOW_MULTIPLIER = 0.85; // 冰霜鱼干轻微减速倍率

// 随机障碍物：多格连通形状，周围保留缓冲通道避免封死路线
const OBSTACLE_COUNT = 18;       // 猫头附近保持的障碍物簇数
const OBSTACLE_INIT_MIN = 9;     // 开局最近生成距离（格，避开正前方跑道）
const OBSTACLE_INIT_MAX = 32;    // 开局最远生成距离（格）
const OBSTACLE_SPAWN_MIN = 20;   // 行进中补生成最小距离（尽量在视野外刷出）
const OBSTACLE_SPAWN_MAX = 40;   // 行进中补生成最大距离（格）
const OBSTACLE_DESPAWN = 56;     // 离猫头超过 56 格（曼哈顿）的障碍物回收
const OBSTACLE_BUFFER = 2;       // 障碍物与障碍物 / 身体之间的最小净空（格）

const OBSTACLE_SHAPES = Object.freeze([
  Object.freeze({ id: 'single', weight: 18, cells: Object.freeze([[0, 0]]) }),
  Object.freeze({ id: 'pair', weight: 16, cells: Object.freeze([[0, 0], [1, 0]]) }),
  Object.freeze({ id: 'bar3', weight: 14, cells: Object.freeze([[0, 0], [1, 0], [2, 0]]) }),
  Object.freeze({ id: 'bar4', weight: 9, cells: Object.freeze([[0, 0], [1, 0], [2, 0], [3, 0]]) }),
  Object.freeze({ id: 'square', weight: 12, cells: Object.freeze([[0, 0], [1, 0], [0, 1], [1, 1]]) }),
  Object.freeze({ id: 'lshape', weight: 12, cells: Object.freeze([[0, 0], [0, 1], [1, 1]]) }),
  Object.freeze({ id: 'bigL', weight: 9, cells: Object.freeze([[0, 0], [0, 1], [0, 2], [1, 2]]) }),
  Object.freeze({ id: 'tshape', weight: 8, cells: Object.freeze([[0, 0], [1, 0], [2, 0], [1, 1]]) }),
  Object.freeze({ id: 'zig', weight: 7, cells: Object.freeze([[0, 0], [1, 0], [1, 1], [2, 1]]) }),
  Object.freeze({ id: 'plus', weight: 6, cells: Object.freeze([[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]]) }),
  Object.freeze({ id: 'rect', weight: 6, cells: Object.freeze([[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]]) }),
]);

const OBSTACLE_STYLES = Object.freeze(['rock', 'moss', 'log']);

const BASE_TICK = 150;           // 普通难度初始步进间隔（毫秒）
const MIN_TICK = 60;             // 普通难度最快步进间隔
const MIN_TICK_FLOOR = 40;       // 吃到猫薄荷后的绝对最快步进间隔
const MAX_TICK_CEIL = 450;       // 吃到毛线球后的最慢步进间隔

const DIRS = Object.freeze({
  up: Object.freeze({ x: 0, y: -1 }),
  down: Object.freeze({ x: 0, y: 1 }),
  left: Object.freeze({ x: -1, y: 0 }),
  right: Object.freeze({ x: 1, y: 0 }),
});

// 出现权重：普通 75 / 金 15 / 彩虹 3 / 河豚 7
const FISH_TYPES = Object.freeze([
  Object.freeze({ id: 'normal', name: '普通鱼', weight: 75, grow: 1, points: 10, color: '#3a8fd9', dark: '#286aa8' }),
  Object.freeze({ id: 'gold', name: '金鱼', weight: 15, grow: 5, points: 25, color: '#f1c40f', dark: '#bf8f0a' }),
  Object.freeze({ id: 'rainbow', name: '彩虹鱼', weight: 3, grow: 50, points: 100, color: '#ff8ad1', dark: '#b456b0' }),
  Object.freeze({ id: 'puffer', name: '河豚', weight: 7, grow: -3, points: 0, color: '#8e44ad', dark: '#62317a' }),
]);

const FISH_BY_ID = Object.freeze(Object.fromEntries(FISH_TYPES.map((t) => [t.id, t])));

// 十种道具：定时效果按真实秒数（durationMs）倒计时，爆炸果子 / 鱼群小笛 / 神秘盲盒立刻生效
const POWER_TYPES = Object.freeze([
  Object.freeze({ id: 'catnip', name: '猫薄荷', icon: '🌿', effect: 'speed', duration: 6, durationMs: 6000, weight: 14, desc: '6 秒加速 ×1.5', color: '#5ecb8a' }),
  Object.freeze({ id: 'yarn', name: '毛线球', icon: '🧶', effect: 'slow', duration: 7, durationMs: 7000, weight: 12, desc: '7 秒减速 ×0.6', color: '#ff8fb3' }),
  Object.freeze({ id: 'can', name: '无敌罐头', icon: '🥫', effect: 'invincible', duration: 6, durationMs: 6000, weight: 12, desc: '6 秒穿过自己和石头', color: '#ffc247' }),
  Object.freeze({ id: 'bomb', name: '爆炸果子', icon: '💥', effect: 'blast', duration: 0, durationMs: 0, weight: 9, desc: '炸掉一半长度', color: '#ff6b57' }),
  Object.freeze({ id: 'magnet', name: '吸鱼铃铛', icon: '🧲', effect: 'magnet', duration: 8, durationMs: 8000, weight: 12, desc: '8 秒吸附周围好鱼', color: '#ff7fa8' }),
  Object.freeze({ id: 'hammer', name: '碎石猫爪', icon: '🐾', effect: 'smash', duration: 8, durationMs: 8000, weight: 11, desc: '8 秒拍碎障碍物', color: '#ffad5e' }),
  Object.freeze({ id: 'starbell', name: '双倍星铃', icon: '🌟', effect: 'double', duration: 10, durationMs: 10000, weight: 10, desc: '10 秒得分 ×2', color: '#ffd447' }),
  Object.freeze({ id: 'flute', name: '鱼群小笛', icon: '🎵', effect: 'party', duration: 0, durationMs: 0, weight: 7, desc: '召唤金鱼与彩虹鱼', color: '#6ec8ff' }),
  Object.freeze({ id: 'ice', name: '冰霜鱼干', icon: '🧊', effect: 'freeze', duration: 8, durationMs: 8000, weight: 6, desc: '8 秒冻结彩虹鱼倒计时', color: '#69dff2' }),
  Object.freeze({ id: 'mystery', name: '神秘盲盒', icon: '🎁', effect: 'mystery', duration: 0, durationMs: 0, weight: 7, desc: '随机开出惊喜效果', color: '#b48bff' }),
]);

const POWER_BY_ID = Object.freeze(Object.fromEntries(POWER_TYPES.map((t) => [t.id, t])));
const EFFECT_KEYS = Object.freeze(['speed', 'slow', 'invincible', 'magnet', 'smash', 'double', 'freeze']);
const SPEED_MULTIPLIER = 1.5;
const SLOW_MULTIPLIER = 0.6;

// 难度档位改变 BASE_TICK 与 MIN_TICK（都受 ABSOLUTE 60ms 的设计目标约束）
const DIFFICULTIES = Object.freeze({
  easy: Object.freeze({ id: 'easy', name: '悠闲', baseTick: 180, minTick: 90, decay: 6, hint: '慢悠悠地吃鱼，适合新手' }),
  normal: Object.freeze({ id: 'normal', name: '普通', baseTick: BASE_TICK, minTick: MIN_TICK, decay: 8, hint: '推荐：越吃越快' }),
  hard: Object.freeze({ id: 'hard', name: '高手', baseTick: 120, minTick: MIN_TICK, decay: 9, hint: '起步更快，挑战反应极限' }),
});
const DIFFICULTY_IDS = Object.freeze(Object.keys(DIFFICULTIES));

// 阶段变化配置：按得分（score）推进，可自行修改分数阈值和主题色
const STAGES = Object.freeze([
  Object.freeze({
    id: 'morning', index: 1, name: '清晨池塘', icon: '🌿', minScore: 0,
    ambient: 'none',
    desc: '微风拂过薄荷色的水面',
  }),
  Object.freeze({
    id: 'sunny', index: 2, name: '午后晴空', icon: '☀️', minScore: 500,
    ambient: 'ripples',
    desc: '阳光把水波照得亮晶晶',
  }),
  Object.freeze({
    id: 'sunset', index: 3, name: '晚霞鲤池', icon: '🌅', minScore: 1500,
    ambient: 'petals',
    desc: '晚风吹来暖融融的花瓣',
  }),
  Object.freeze({
    id: 'night', index: 4, name: '萤火夜塘', icon: '🌙', minScore: 3000,
    ambient: 'fireflies',
    desc: '萤火虫悄悄点亮了池塘',
  }),
  Object.freeze({
    id: 'starlight', index: 5, name: '星空梦境', icon: '✨', minScore: 5000,
    ambient: 'stars',
    desc: '星星掉进了无边无际的水里',
  }),
]);

if (typeof module !== 'undefined') {
  module.exports = {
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
  };
}
