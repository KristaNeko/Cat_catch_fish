/* 猫猫吃鱼 · 占用表与身体双端队列（纯逻辑） */
'use strict';

function cellKey(p, y) {
  if (p && typeof p === 'object') return p.x + ',' + p.y;
  return p + ',' + y;
}

/** 格子占用表：key 是 "x,y"，value 是这一格上的身体节数（允许计数 > 1）。 */
class Occupancy {
  constructor() {
    this.counts = new Map();
  }

  add(x, y) {
    const k = cellKey(x, y);
    this.counts.set(k, (this.counts.get(k) || 0) + 1);
  }

  del(x, y) {
    const k = cellKey(x, y);
    const c = (this.counts.get(k) || 0) - 1;
    if (c > 0) this.counts.set(k, c);
    else this.counts.delete(k);
  }

  has(x, y) {
    return this.counts.has(cellKey(x, y));
  }

  count(x, y) {
    return this.counts.get(cellKey(x, y)) || 0;
  }

  clear() {
    this.counts.clear();
  }

  get size() {
    return this.counts.size;
  }
}

/**
 * 双端队列：at(0) 是头，at(size - 1) 是尾。
 * buf 保存逻辑下标 → 坐标；pushHead / popTail 都是 O(1)。
 * 内部维护一个 Occupancy，供 O(1) 自撞检测。
 */
class Body {
  constructor(occ) {
    this.buf = new Map();
    this.head = 0;
    this.tail = 0;
    this.occ = occ instanceof Occupancy ? occ : new Occupancy();
  }

  pushHead(p) {
    this.buf.set(this.head++, p);
    this.occ.add(p);
  }

  popTail() {
    const i = this.tail;
    const p = this.buf.get(i);
    if (p === undefined) return undefined;
    this.buf.delete(i);
    this.tail++;
    this.occ.del(p);
    return p;
  }

  at(i) {
    if (!Number.isInteger(i) || i < 0) return undefined;
    return this.buf.get(this.head - 1 - i);
  }

  get size() {
    return this.head - this.tail;
  }
}

if (typeof module !== 'undefined') {
  module.exports = { Occupancy, Body };
}
