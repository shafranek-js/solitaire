'use strict';

const ranks = ['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
const suits = ['♥','♦','♣','♠'];

// Integer card lookups: card c = suit * 13 + rankIdx (0..51)
const SUIT = new Uint8Array(52);
const RANK = new Uint8Array(52);
const RED  = new Uint8Array(52);
for (let c = 0; c < 52; c++) {
  SUIT[c] = (c / 13) | 0;
  RANK[c] = (c % 13) + 1;
  RED[c]  = c < 26 ? 1 : 0;
}

// Pack move into Uint16:
//   0 => { from: 'stock' }
//   1 + ((fromId << 9) | (toId << 5) | idx)
//     fromId: 0='waste', 1..7='t0'..'t6', 8..11='f0'..'f3'
//     toId:   0..6='t0'..'t6', 7..10='f0'..'f3'
//     idx:    0..31
function packMove(fromId, toId, idx) {
  return 1 + ((fromId << 9) | (toId << 5) | idx);
}

function decodeMoves(packed) {
  const out = new Array(packed.length);
  for (let i = 0; i < packed.length; i++) {
    const code = packed[i];
    if (code === 0) {
      out[i] = { from: 'stock' };
    } else {
      const v = code - 1;
      const fid = v >>> 9;
      const tid = (v >>> 5) & 15;
      const idx = v & 31;
      out[i] = {
        from: fid === 0 ? 'waste' : fid <= 7 ? 't' + (fid - 1) : 'f' + (fid - 8),
        to:   tid <= 6 ? 't' + tid : 'f' + (tid - 7),
        index: idx
      };
    }
  }
  return out;
}

// Deterministic 64-bit (2x32-bit) Zobrist tables
let _zSeed = 0x5eed1234 >>> 0;
function nextU32() {
  _zSeed = (_zSeed + 0x6d2b79f5) >>> 0;
  let t = Math.imul(_zSeed ^ (_zSeed >>> 15), 1 | _zSeed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return (t ^ (t >>> 14)) >>> 0;
}
function makeZ(n) {
  const h = new Uint32Array(n), l = new Uint32Array(n);
  for (let i = 0; i < n; i++) { h[i] = nextU32(); l[i] = nextU32(); }
  return [h, l];
}
const [Z_F_H, Z_F_L]       = makeZ(4 * 14);
const [Z_S_H, Z_S_L]       = makeZ(25 * 52);
const [Z_W_H, Z_W_L]       = makeZ(25 * 52);
const [Z_SLEN_H, Z_SLEN_L] = makeZ(25);
const [Z_WLEN_H, Z_WLEN_L] = makeZ(25);
const [Z_T_H, Z_T_L]       = makeZ(20 * 52);
const [Z_THID_H, Z_THID_L] = makeZ(8);
const [Z_TLEN_H, Z_TLEN_L] = makeZ(20);
const [Z_EMP_H, Z_EMP_L]   = makeZ(8);

let hashH = 0, hashL = 0;
function computeHash(st) {
  const f = st.f, s = st.st, w = st.wa, tab = st.t, hid = st.h;
  let h = Z_F_H[f[0]] ^ Z_F_H[14 + f[1]] ^ Z_F_H[28 + f[2]] ^ Z_F_H[42 + f[3]];
  let l = Z_F_L[f[0]] ^ Z_F_L[14 + f[1]] ^ Z_F_L[28 + f[2]] ^ Z_F_L[42 + f[3]];

  const sl = s.length;
  h ^= Z_SLEN_H[sl]; l ^= Z_SLEN_L[sl];
  for (let i = 0; i < sl; i++) {
    const idx = i * 52 + s[i];
    h ^= Z_S_H[idx]; l ^= Z_S_L[idx];
  }

  const wl = w.length;
  h ^= Z_WLEN_H[wl]; l ^= Z_WLEN_L[wl];
  for (let i = 0; i < wl; i++) {
    const idx = i * 52 + w[i];
    h ^= Z_W_H[idx]; l ^= Z_W_L[idx];
  }

  let emp = 0;
  for (let col = 0; col < 7; col++) {
    const c = tab[col], cl = c.length;
    if (cl === 0) { emp++; continue; }
    let ch = Z_TLEN_H[cl] ^ Z_THID_H[hid[col]];
    let clow = Z_TLEN_L[cl] ^ Z_THID_L[hid[col]];
    for (let i = 0; i < cl; i++) {
      const idx = i * 52 + c[i];
      ch ^= Z_T_H[idx]; clow ^= Z_T_L[idx];
    }
    h ^= ch; l ^= clow;
  }
  hashH = (h ^ Z_EMP_H[emp]) >>> 0;
  hashL = (l ^ Z_EMP_L[emp]) >>> 0;
}

class SeenSet {
  constructor(pow2) {
    this.cap = 1 << pow2;
    this.mask = this.cap - 1;
    this.maxLoad = (this.cap * 0.72) | 0;
    this.kh = new Uint32Array(this.cap);
    this.kl = new Uint32Array(this.cap);
    this.stamp = new Uint16Array(this.cap);
    this.curStamp = 1;
    this.size = 0;
  }
  clear() {
    this.size = 0;
    this.curStamp++;
    if (this.curStamp >= 65535) {
      this.stamp.fill(0);
      this.curStamp = 1;
    }
  }
  has(h, l) {
    let i = h & this.mask;
    const cs = this.curStamp, sm = this.stamp, kh = this.kh, kl = this.kl;
    while (sm[i] === cs) {
      if (kh[i] === h && kl[i] === l) return true;
      i = (i + 1) & this.mask;
    }
    return false;
  }
  add(h, l) {
    let i = h & this.mask;
    const cs = this.curStamp, sm = this.stamp, kh = this.kh, kl = this.kl;
    while (sm[i] === cs) {
      if (kh[i] === h && kl[i] === l) return false;
      i = (i + 1) & this.mask;
    }
    if (this.size >= this.maxLoad) return false;
    sm[i] = cs; kh[i] = h; kl[i] = l;
    this.size++;
    return true;
  }
}

let seenDFS = null, seenBFS = null;
function getSeenTables(dfsLimit, bfsLimit) {
  const dPow = dfsLimit > 60000 ? 18 : dfsLimit > 25000 ? 17 : 16;
  const bPow = bfsLimit > 90000 ? 18 : bfsLimit > 40000 ? 17 : 16;
  if (!seenDFS || seenDFS.cap < (1 << dPow)) seenDFS = new SeenSet(dPow);
  if (!seenBFS || seenBFS.cap < (1 << bPow)) seenBFS = new SeenSet(bPow);
  seenDFS.clear();
  seenBFS.clear();
  return [seenDFS, seenBFS];
}

// Identical LCG + Fisher-Yates deal order as original Winnable_Deals_Generator.html
function dealFast(seed) {
  const a = new Uint8Array(52);
  for (let i = 0; i < 52; i++) a[i] = i;
  for (let i = 51; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = Math.floor(seed / 4294967296 * (i + 1));
    const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
  }
  let p = 52;
  const t = new Array(7);
  const h = new Uint8Array(7);
  for (let i = 0; i < 7; i++) {
    const col = new Uint8Array(i + 1);
    for (let k = 0; k <= i; k++) col[k] = a[--p];
    t[i] = col;
    h[i] = i;
  }
  return { st: a.slice(0, p), wa: new Uint8Array(0), f: new Uint8Array(4), t, h };
}

function isSafe(c, f) {
  const r = RANK[c];
  if (r <= 2) return true;
  return RED[c]
    ? (f[2] >= r - 1 && f[3] >= r - 1)
    : (f[0] >= r - 1 && f[1] >= r - 1);
}

function autoFoundation(st, safeWaste, moves) {
  const f = st.f, tab = st.t, hid = st.h, wa = st.wa;
  let waLen = wa.length;
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < 7; i++) {
      const col = tab[i], cl = col.length;
      if (cl === 0) continue;
      const c = col[cl - 1], s = SUIT[c];
      if (RANK[c] === f[s] + 1 && isSafe(c, f)) {
        const newLen = cl - 1;
        tab[i] = col.slice(0, newLen);
        f[s]++;
        if (newLen > 0 && hid[i] === newLen) hid[i]--;
        moves.push(packMove(1 + i, 7 + s, newLen));
        changed = true;
      }
    }
    if (safeWaste && waLen > 0) {
      const c = wa[waLen - 1], s = SUIT[c];
      if (RANK[c] === f[s] + 1 && isSafe(c, f)) {
        waLen--;
        f[s]++;
        moves.push(packMove(0, 7 + s, waLen));
        changed = true;
      }
    }
  }
  if (waLen !== wa.length) st.wa = wa.slice(0, waLen);
}

const wcStamp = new Uint16Array(1600);
let wcCur = 0;
function expandWasteCycle(st, wa, draw) {
  const res = [];
  let sl = st.length, wl = wa.length;
  if (sl === 0 && wl === 0) return res;
  if (++wcCur >= 65535) { wcStamp.fill(0); wcCur = 1; }
  const sb = new Uint8Array(24), wb = new Uint8Array(24);
  sb.set(st); wb.set(wa);
  if (wl > 0) {
    wcStamp[(sl << 6) | wb[wl - 1]] = wcCur;
    res.push({ k: 0, st: sb.slice(0, sl), wa: wb.slice(0, wl) });
  }
  const maxClicks = sl + wl + 2;
  for (let k = 1; k <= maxClicks; k++) {
    if (sl > 0) {
      const cnt = draw < sl ? draw : sl;
      for (let c = 0; c < cnt; c++) wb[wl++] = sb[--sl];
    } else {
      while (wl > 0) sb[sl++] = wb[--wl];
      continue;
    }
    if (wl > 0) {
      const key = (sl << 6) | wb[wl - 1];
      if (wcStamp[key] === wcCur) break;
      wcStamp[key] = wcCur;
      res.push({ k, st: sb.slice(0, sl), wa: wb.slice(0, wl) });
    }
  }
  return res;
}

function genMoves(st, draw) {
  const f = st.f, tab = st.t, hid = st.h;
  const out = [];
  let emptyCol = -1;
  for (let j = 0; j < 7; j++) {
    if (tab[j].length === 0) { emptyCol = j; break; }
  }

  for (let i = 0; i < 7; i++) {
    const col = tab[i], cl = col.length;
    if (cl === 0) continue;
    const hi = hid[i];

    const cTop = col[cl - 1], sTop = SUIT[cTop];
    if (RANK[cTop] === f[sTop] + 1) {
      const reveals = (hi > 0 && hi === cl - 1);
      out.push({ sc: reveals ? 125 : cl === 1 ? 95 : 75, kind: 0, i, s: sTop });
    }

    for (let idx = hi; idx < cl; idx++) {
      const c = col[idx], cr = RANK[c], cc = RED[c];
      const atBottom = (idx === hi);
      if (cr === 13) {
        if (emptyCol !== -1 && idx > 0) {
          out.push({ sc: atBottom ? 112 : -4, kind: 1, i, idx, j: emptyCol });
        }
      } else {
        let prevToF = false;
        if (!atBottom) {
          const pc = col[idx - 1];
          prevToF = (RANK[pc] === f[SUIT[pc]] + 1);
        }
        for (let j = 0; j < 7; j++) {
          if (j === i) continue;
          const dst = tab[j];
          if (dst.length === 0) continue;
          const t = dst[dst.length - 1];
          if (RED[t] !== cc && RANK[t] === cr + 1) {
            const sc = (atBottom && idx > 0) ? 135 : atBottom ? 90 : prevToF ? 62 : -10;
            out.push({ sc, kind: 1, i, idx, j });
          }
        }
      }
    }
  }

  const cycle = expandWasteCycle(st.st, st.wa, draw);
  const kPenalty = draw === 1 ? 0.2 : 0.15;
  for (let m = 0; m < cycle.length; m++) {
    const step = cycle[m];
    const c = step.wa[step.wa.length - 1];
    const s = SUIT[c], r = RANK[c], cc = RED[c];
    const pen = step.k * kPenalty;

    if (r === f[s] + 1) {
      out.push({ sc: (isSafe(c, f) ? 130 : 88) - pen, kind: 2, k: step.k, st: step.st, wa: step.wa, s });
    }
    if (r === 13) {
      if (emptyCol !== -1) {
        out.push({ sc: 78 - pen, kind: 3, k: step.k, st: step.st, wa: step.wa, j: emptyCol });
      }
    } else {
      for (let j = 0; j < 7; j++) {
        const dst = tab[j];
        if (dst.length === 0) continue;
        const t = dst[dst.length - 1];
        if (RED[t] !== cc && RANK[t] === r + 1) {
          out.push({ sc: 72 - pen, kind: 3, k: step.k, st: step.st, wa: step.wa, j });
        }
      }
    }
  }

  for (let s = 0; s < 4; s++) {
    const r = f[s];
    if (r <= 2 || r === 13) continue;
    const c = s * 13 + (r - 1);
    if (isSafe(c, f)) continue;
    const cc = RED[c];
    for (let j = 0; j < 7; j++) {
      const dst = tab[j];
      if (dst.length === 0) continue;
      const t = dst[dst.length - 1];
      if (RED[t] !== cc && RANK[t] === r + 1) {
        out.push({ sc: -30, kind: 4, s, j });
      }
    }
  }

  out.sort((a, b) => b.sc - a.sc);
  return out;
}

function applyMove(st, mv, draw) {
  const f2 = st.f.slice();
  const t2 = st.t.slice();
  const h2 = st.h.slice();
  let st2 = st.st, wa2 = st.wa;
  const moves = [];

  if (mv.kind === 0) {
    const col = t2[mv.i], newLen = col.length - 1;
    t2[mv.i] = col.slice(0, newLen);
    f2[mv.s]++;
    if (newLen > 0 && h2[mv.i] === newLen) h2[mv.i]--;
    moves.push(packMove(1 + mv.i, 7 + mv.s, newLen));
  } else if (mv.kind === 1) {
    const src = t2[mv.i], dst = t2[mv.j];
    const runLen = src.length - mv.idx;
    t2[mv.i] = src.slice(0, mv.idx);
    const nd = new Uint8Array(dst.length + runLen);
    nd.set(dst);
    nd.set(src.subarray(mv.idx), dst.length);
    t2[mv.j] = nd;
    if (mv.idx > 0 && h2[mv.i] === mv.idx) h2[mv.i]--;
    moves.push(packMove(1 + mv.i, mv.j, mv.idx));
  } else if (mv.kind === 2) {
    st2 = mv.st;
    const nw = mv.wa.length - 1;
    wa2 = mv.wa.slice(0, nw);
    for (let c = 0; c < mv.k; c++) moves.push(0);
    f2[mv.s]++;
    moves.push(packMove(0, 7 + mv.s, nw));
  } else if (mv.kind === 3) {
    st2 = mv.st;
    const nw = mv.wa.length - 1;
    const card = mv.wa[nw];
    wa2 = mv.wa.slice(0, nw);
    for (let c = 0; c < mv.k; c++) moves.push(0);
    const dst = t2[mv.j];
    const nd = new Uint8Array(dst.length + 1);
    nd.set(dst);
    nd[dst.length] = card;
    t2[mv.j] = nd;
    moves.push(packMove(0, mv.j, nw));
  } else {
    const r = f2[mv.s];
    const card = mv.s * 13 + (r - 1);
    f2[mv.s] = r - 1;
    const dst = t2[mv.j];
    const nd = new Uint8Array(dst.length + 1);
    nd.set(dst);
    nd[dst.length] = card;
    t2[mv.j] = nd;
    moves.push(packMove(8 + mv.s, mv.j, r - 1));
  }

  const next = { st: st2, wa: wa2, f: f2, t: t2, h: h2 };
  autoFoundation(next, draw === 1, moves);
  return { next, moves };
}

function heuristic(st) {
  const f = st.f, h = st.h, tab = st.t;
  const fSum = f[0] + f[1] + f[2] + f[3];
  const hSum = h[0] + h[1] + h[2] + h[3] + h[4] + h[5] + h[6];
  let emp = 0;
  for (let i = 0; i < 7; i++) if (tab[i].length === 0) emp++;
  return fSum * 20 + (21 - hSum) * 32 + emp * 15 - (st.st.length + st.wa.length);
}

function buildPath(parents, endIdx) {
  const rev = [];
  let cur = endIdx;
  while (cur !== -1) {
    const node = parents[cur];
    const ms = node.m;
    for (let i = ms.length - 1; i >= 0; i--) rev.push(ms[i]);
    cur = node.p;
  }
  const out = new Uint16Array(rev.length);
  for (let i = 0, j = rev.length - 1; i < rev.length; i++, j--) out[i] = rev[j];
  return out;
}

function heapPush(arr, item) {
  let i = arr.length;
  arr.push(item);
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (arr[i].pri > arr[p].pri || (arr[i].pri === arr[p].pri && arr[i].tie > arr[p].tie)) {
      const tmp = arr[i]; arr[i] = arr[p]; arr[p] = tmp;
      i = p;
    } else break;
  }
}

function heapPop(arr) {
  const top = arr[0];
  const last = arr.pop();
  const n = arr.length;
  if (n > 0) {
    arr[0] = last;
    let i = 0;
    while (true) {
      const l = (i << 1) + 1, r = l + 1;
      let best = i;
      if (l < n && (arr[l].pri > arr[best].pri || (arr[l].pri === arr[best].pri && arr[l].tie > arr[best].tie))) best = l;
      if (r < n && (arr[r].pri > arr[best].pri || (arr[r].pri === arr[best].pri && arr[r].tie > arr[best].tie))) best = r;
      if (best === i) break;
      const tmp = arr[i]; arr[i] = arr[best]; arr[best] = tmp;
      i = best;
    }
  }
  return top;
}

const EFFORT = {
  fast:     { dfs: 12000, bfs: 20000, maxDep: 165 },
  balanced: { dfs: 20000, bfs: 60000, maxDep: 175 },
  thorough: { dfs: 30000, bfs: 120000, maxDep: 190 }
};

function solve(seed, draw, effortKey) {
  const cfg = EFFORT[effortKey] || EFFORT.balanced;
  const [seen1, seen2] = getSeenTables(cfg.dfs, cfg.bfs);

  const init = dealFast(seed);
  const initMoves = [];
  autoFoundation(init, draw === 1, initMoves);

  let totalStates = 0;

  const parents1 = [{ p: -1, m: initMoves }];
  const stack = [{ st: init, pi: 0, dep: 0 }];
  while (stack.length > 0 && seen1.size < cfg.dfs) {
    const cur = stack.pop();
    const s = cur.st;
    computeHash(s);
    if (!seen1.add(hashH, hashL)) continue;
    totalStates++;
    const f = s.f;
    if (f[0] + f[1] + f[2] + f[3] === 52) {
      return { status: 'solved', moves: buildPath(parents1, cur.pi), states: totalStates, phase: 1 };
    }
    if (cur.dep >= cfg.maxDep) continue;
    const ms = genMoves(s, draw);
    for (let i = ms.length - 1; i >= 0; i--) {
      const { next, moves } = applyMove(s, ms[i], draw);
      computeHash(next);
      if (seen1.has(hashH, hashL)) continue;
      const ni = parents1.length;
      parents1.push({ p: cur.pi, m: moves });
      stack.push({ st: next, pi: ni, dep: cur.dep + 1 });
    }
  }

  if (cfg.bfs > 0) {
    const parents2 = [{ p: -1, m: initMoves }];
    const pq = [{ pri: heuristic(init), tie: 0, st: init, pi: 0 }];
    let tie = 1;
    const maxHeap = Math.min(cfg.bfs * 3, 250000);
    while (pq.length > 0 && seen2.size < cfg.bfs) {
      const cur = heapPop(pq);
      const s = cur.st;
      computeHash(s);
      if (!seen2.add(hashH, hashL)) continue;
      totalStates++;
      const f = s.f;
      if (f[0] + f[1] + f[2] + f[3] === 52) {
        return { status: 'solved', moves: buildPath(parents2, cur.pi), states: totalStates, phase: 2 };
      }
      const ms = genMoves(s, draw);
      for (let i = 0; i < ms.length; i++) {
        if (pq.length >= maxHeap) break;
        const { next, moves } = applyMove(s, ms[i], draw);
        computeHash(next);
        if (seen2.has(hashH, hashL)) continue;
        const ni = parents2.length;
        parents2.push({ p: cur.pi, m: moves });
        const pen = ms[i].sc < 0 ? 18 : 0;
        heapPush(pq, { pri: heuristic(next) - pen, tie: tie++, st: next, pi: ni });
      }
    }
  }

  return { status: 'unknown', moves: null, states: totalStates, phase: 0 };
}

// Strict independent verifier (exact rules & 52-card invariant from original file)
const assert = {
  ok(v) { if (!v) throw Error('Verification failed'); },
  equal(a, b) { if (a !== b) throw Error('Verification failed'); }
};
const sRank = c => ranks.indexOf(c.slice(7)) + 1;
const sSuit = c => c[5];
const sRed  = c => sSuit(c) === '♥' || sSuit(c) === '♦';
const top   = a => a[a.length - 1];

function dealRef(seed) {
  const a = suits.flatMap(s => ranks.map(r => 'card-' + s + '-' + r));
  for (let i = a.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = Math.floor(seed / 4294967296 * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  const tableau = Array.from({ length: 7 }, (_, i) => Array.from({ length: i + 1 }, () => a.pop()));
  return { stock: a, waste: [], foundations: [[], [], [], []], tableau, faceUp: tableau.map(top) };
}

function verify(s, moves, draw) {
  const up = new Set(s.faceUp);
  const pile = id => id === 'waste' ? s.waste : id[0] === 't' ? s.tableau[Number(id.slice(1))] : s.foundations[Number(id.slice(1))];
  for (const m of moves) {
    if (m.from === 'stock') {
      assert.ok(s.stock.length || s.waste.length);
      if (s.stock.length) {
        for (let i = 0; i < draw && s.stock.length; i++) {
          const c = s.stock.pop(); s.waste.push(c); up.add(c);
        }
      } else {
        while (s.waste.length) {
          const c = s.waste.pop(); s.stock.push(c); up.delete(c);
        }
      }
    } else {
      const a = pile(m.from), b = pile(m.to), run = a.slice(m.index), c = run[0], t = top(b);
      assert.ok(a !== b && run.length && run.every(x => up.has(x)));
      if (m.from[0] !== 't') assert.equal(run.length, 1);
      for (let i = 1; i < run.length; i++) {
        assert.ok(sRank(run[i - 1]) === sRank(run[i]) + 1 && sRed(run[i - 1]) !== sRed(run[i]));
      }
      if (m.to[0] === 'f') {
        assert.equal(run.length, 1);
        assert.ok(t ? sSuit(t) === sSuit(c) && sRank(c) === sRank(t) + 1 : sRank(c) === 1);
      } else {
        assert.ok(t ? up.has(t) && sRed(t) !== sRed(c) && sRank(t) === sRank(c) + 1 : sRank(c) === 13);
      }
      b.push(...a.splice(m.index));
      if (m.from[0] === 't' && a.length) up.add(top(a));
    }
    const all = [...s.stock, ...s.waste, ...s.foundations.flat(), ...s.tableau.flat()];
    assert.equal(all.length, 52);
    assert.equal(new Set(all).size, 52);
  }
  assert.ok(s.foundations.every(a => a.length === 13));
}

self.onmessage=({data:{id,seed,draw}})=>{try{const r=solve(seed,draw,'fast');const moves=r.status==='solved'?decodeMoves(r.moves):null;if(moves)verify(dealRef(seed),moves,draw);self.postMessage({id,status:r.status,moves,states:r.states});}catch(e){self.postMessage({id,status:'error',message:String(e)});}};