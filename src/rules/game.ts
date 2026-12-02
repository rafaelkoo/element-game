// 遊戲規則同狀態更新。唔掂畫面 / DOM，可以喺 Node 跑測試，之後可以搬去 Unity。
import { ELEMENTS, ElementId } from './elements';
import { Phase, PHASE_ZH, canBond, containsElement, formula, phaseAt } from './chem';
import { Circle, REGIONS, RegionDef } from './regions';

export const WORLD = { w: 720, h: 1280 };
export const ITEM_DURATION = 20; // 冷 / 熱道具維持幾多秒
const ATK = 10;

export interface ItemDef { id: string; name: string; offset: number; icon: string }
// 名係暫定（見設計文件：同 Monster Hunter 冷飲 / 熱飲撞名，未決定）
export const ITEMS: ItemDef[] = [
  { id: 'cold1', name: '冷凝劑', offset: -60, icon: '❄' },
  { id: 'cold2', name: '深凍劑', offset: -130, icon: '🧊' },
  { id: 'hot1', name: '加熱劑', offset: 60, icon: '🔥' },
  { id: 'hot2', name: '熔爐劑', offset: 1600, icon: '🌋' },
];
const START_ITEMS: Record<string, number> = { cold1: 3, cold2: 2, hot1: 3, hot2: 1 };

export const PHASE_STATS: Record<Phase, { range: number; cd: number; power: number }> = {
  solid: { range: 78, cd: 0.45, power: 2.2 }, // 近戰：扇形斬
  liquid: { range: 240, cd: 0.36, power: 1.0 }, // 中距離：射一道液體
  gas: { range: 200, cd: 1.2, power: 0.6 }, // 範圍：放一團氣，每 0.5 秒傷一次
};
const GAS_RADIUS = 80;
const GAS_LIFE = 2.5;
const SWING_ARC = Math.PI * 0.6;

export interface Vec { x: number; y: number }
export type Puddle = Circle;
export interface Hazard extends Vec { r: number; life: number; maxLife: number }
export interface WeaponSlot { el: ElementId; offset: number; timeLeft: number; cd: number }
export interface Enemy extends Vec {
  id: number; kind: 'boss' | 'minion'; el: ElementId; r: number;
  hp: number; maxHp: number; speed: number; contactCd: number; flash: number;
  enraged: number; spawnT: number; dashT: number; dashState: 'none' | 'tele' | 'dash';
  dashDir: Vec; dashTime: number; waterCd: number;
}
export interface Projectile extends Vec { vx: number; vy: number; life: number; el: ElementId; phase: Phase; power: number; hits: number[]; pierce: number }
export interface Cloud extends Vec { r: number; life: number; tick: number; el: ElementId; power: number }
export interface Swing extends Vec { angle: number; life: number; el: ElementId; hot: boolean }
export interface Crystal extends Vec { formula: string; big: boolean; t: number }
export interface Boom extends Vec { r: number; life: number }
export interface FloatText extends Vec { text: string; color: string; life: number; big?: boolean }

export interface GameState {
  t: number;
  status: 'play' | 'win' | 'lose';
  region: RegionDef;
  regionTemp: number;
  missing: ElementId | null;
  hazards: Hazard[]; // 毒霧
  lavaT: number;
  player: Vec & { r: number; hp: number; maxHp: number; speed: number; face: Vec };
  weapons: WeaponSlot[];
  cur: number;
  items: Record<string, number>;
  enemies: Enemy[];
  projectiles: Projectile[];
  clouds: Cloud[];
  swings: Swing[];
  crystals: Crystal[];
  booms: Boom[];
  texts: FloatText[];
  toasts: string[];
  puddles: Puddle[];
  nextId: number;
  noReactCd: number;
  seed: number;
  stats: { dmgBond: number; dmgNoBond: number; formulas: string[]; explosions: number; itemsUsed: number; toxicDmg: number; lavaDmg: number };
}

export interface Input { mx: number; my: number; weapon?: number; item?: string }

function rand(s: GameState): number {
  // mulberry32
  let t = (s.seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function makeEnemy(s: GameState, kind: 'boss' | 'minion', x: number, y: number): Enemy {
  const boss = kind === 'boss';
  const def = boss ? s.region.boss : s.region.minion;
  return {
    id: s.nextId++, kind, el: s.region.missing, x, y, r: boss ? 42 : 14, hp: def.hp, maxHp: def.hp,
    speed: def.speed, contactCd: 0, flash: 0, enraged: 0,
    spawnT: 4, dashT: boss ? 7 : 0, dashState: 'none', dashDir: { x: 0, y: 0 }, dashTime: 0, waterCd: 0,
  };
}

export function newGame(regionId = 1, seed = Date.now() % 100000): GameState {
  const region = REGIONS.find((r) => r.id === regionId) ?? REGIONS[0];
  const s: GameState = {
    t: 0, status: 'play', region, regionTemp: region.temp, missing: region.missing, hazards: [], lavaT: 0,
    player: { x: 360, y: 1060, r: 16, hp: 120, maxHp: 120, speed: 165, face: { x: 0, y: -1 } },
    weapons: (['Fe', 'Br', 'Cl', 'Na'] as ElementId[]).map((el) => ({ el, offset: 0, timeLeft: 0, cd: 0 })),
    cur: 0,
    items: { ...START_ITEMS },
    enemies: [], projectiles: [], clouds: [], swings: [], crystals: [], booms: [], texts: [], toasts: [],
    puddles: region.water,
    nextId: 1, noReactCd: 0, seed,
    stats: { dmgBond: 0, dmgNoBond: 0, formulas: [], explosions: 0, itemsUsed: 0, toxicDmg: 0, lavaDmg: 0 },
  };
  // 開頭揀第一件用得嘅武器
  s.cur = s.weapons.findIndex((w) => !weaponLocked(s, w));
  s.enemies.push(makeEnemy(s, 'boss', 360, 480));
  return s;
}

// ---------- 武器 ----------
export const weaponTemp = (s: GameState, w: WeaponSlot) => s.regionTemp + w.offset;
export const weaponPhase = (s: GameState, w: WeaponSlot) => phaseAt(w.el, weaponTemp(s, w));
/** 武器嘅化學式入面有消失咗嘅元素 → 用唔到 */
export const weaponLocked = (s: GameState, w: WeaponSlot) => !!s.missing && containsElement(w.el, s.missing);

/** 熱嘅地方冷凍道具維持時間減半，凍嘅地方加熱道具減半 */
export function itemDuration(s: GameState, item: ItemDef): number {
  const fights = (item.offset < 0 && s.regionTemp > 100) || (item.offset > 0 && s.regionTemp < 0);
  return ITEM_DURATION * (fights ? 0.5 : 1);
}

/** 用道具之後會變咩形態（俾 UI 預覽） */
export function previewItem(s: GameState, w: WeaponSlot, item: ItemDef): Phase {
  return phaseAt(w.el, s.regionTemp + item.offset);
}

function selectWeapon(s: GameState, i: number) {
  const w = s.weapons[i];
  if (!w) return;
  if (weaponLocked(s, w)) {
    s.toasts.push(`呢度冇 ${s.missing}，${w.el} 武器用唔到`);
    return;
  }
  s.cur = i;
}

function useItem(s: GameState, id: string) {
  const item = ITEMS.find((it) => it.id === id);
  const w = s.weapons[s.cur];
  if (!item || !w || (s.items[id] ?? 0) <= 0 || weaponLocked(s, w)) return;
  const before = weaponPhase(s, w);
  s.items[id]--;
  s.stats.itemsUsed++;
  w.offset = item.offset;
  w.timeLeft = itemDuration(s, item);
  const after = weaponPhase(s, w);
  s.toasts.push(
    before === after
      ? `${item.name}：${w.el} 仍然係${PHASE_ZH[after]}（${Math.round(weaponTemp(s, w))}°C）`
      : `${item.name}：${w.el} ${PHASE_ZH[before]} → ${PHASE_ZH[after]}（${Math.round(weaponTemp(s, w))}°C）`,
  );
}

// ---------- 命中 ----------
function addText(s: GameState, x: number, y: number, text: string, color: string, big = false) {
  s.texts.push({ x, y, text, color, life: big ? 2 : 1.1, big });
}

function hitEnemy(s: GameState, e: Enemy, el: ElementId, power: number) {
  if (e.hp <= 0) return;
  const bonds = canBond(el, e.el);
  const dmg = ATK * power * ELEMENTS[el].power;
  e.flash = 0.12;
  if (bonds) {
    e.hp -= dmg;
    s.stats.dmgBond += dmg;
    const f = formula(el, e.el);
    if (!s.stats.formulas.includes(f)) {
      s.stats.formulas.push(f);
      addText(s, e.x, e.y - e.r - 20, `${e.el} + ${el} → ${f}`, '#ffffff', true);
    }
    if (e.hp <= 0) stabilise(s, e, f);
  } else {
    // 冇化學反應：穩定度完全唔郁（固體仍然有擊退，可以推佢落水）
    s.stats.dmgNoBond += dmg;
    if (s.noReactCd <= 0) {
      s.noReactCd = 1.2;
      addText(s, e.x, e.y - e.r - 16, `${el} + ${e.el}：冇反應`, '#c9c9c9');
    }
  }
}

function stabilise(s: GameState, e: Enemy, f: string) {
  e.hp = 0;
  s.crystals.push({ x: e.x, y: e.y, formula: f, big: e.kind === 'boss', t: 0 });
  if (e.kind === 'boss') win(s, f);
}

function win(s: GameState, f: string) {
  s.status = 'win';
  s.missing = null;
  for (const m of s.enemies) if (m.hp > 0) { m.hp = 0; s.crystals.push({ x: m.x, y: m.y, formula: f, big: false, t: 0 }); }
}

// ---------- 水 ----------
export const topY = (s: GameState) => (s.region.seaY ?? 40);

export function inWater(s: GameState, x: number, y: number): Puddle | 'sea' | null {
  if (s.region.seaY !== null && y < s.region.seaY) return 'sea';
  for (const p of s.puddles) if (Math.hypot(x - p.x, y - p.y) < p.r) return p;
  return null;
}

function explode(s: GameState, e: Enemy, prev: Vec) {
  const r = e.kind === 'boss' ? 130 : 95;
  s.booms.push({ x: e.x, y: e.y, r, life: 0.5 });
  s.stats.explosions++;
  addText(s, e.x, e.y - 30, 'Na + H₂O → 爆炸！', '#ffcc55', true);
  const p = s.player;
  if (Math.hypot(p.x - e.x, p.y - e.y) < r + p.r) p.hp -= e.kind === 'boss' ? 22 : 15;
  if (e.kind === 'minion') {
    e.hp = 0; // 細隻炸咗就冇咗（變咗 NaOH），但唔計穩定
  } else {
    e.x = prev.x; e.y = prev.y;
    e.enraged = 5; e.waterCd = 1.2; e.dashState = 'none';
    s.toasts.push('鈉怪掂到水爆炸，仲激化咗！');
  }
}

// ---------- 主更新 ----------
export function step(s: GameState, input: Input, dt: number) {
  if (input.weapon !== undefined) selectWeapon(s, input.weapon);
  if (input.item) useItem(s, input.item);
  s.t += dt;
  s.noReactCd -= dt;
  updateTexts(s, dt);
  if (s.status !== 'play') return;

  const p = s.player;
  // 移動
  const len = Math.hypot(input.mx, input.my);
  if (len > 0.05) {
    const k = Math.min(1, len);
    p.x += (input.mx / len) * k * p.speed * dt;
    p.y += (input.my / len) * k * p.speed * dt;
    p.face = { x: input.mx / len, y: input.my / len };
  }
  p.x = clamp(p.x, p.r, WORLD.w - p.r);
  p.y = clamp(p.y, topY(s) - 50, WORLD.h - 120);

  // 道具計時
  for (const w of s.weapons) {
    w.cd -= dt;
    if (w.timeLeft > 0) {
      w.timeLeft -= dt;
      if (w.timeLeft <= 0) {
        const before = weaponPhase(s, w);
        w.offset = 0; w.timeLeft = 0;
        const after = weaponPhase(s, w);
        if (before !== after) s.toasts.push(`時間到：${w.el} 變返${PHASE_ZH[after]}`);
      }
    }
  }

  // 毒霧同熔岩
  for (const h of s.hazards) h.life -= dt;
  s.hazards = s.hazards.filter((h) => h.life > 0);
  if (s.hazards.some((h) => Math.hypot(p.x - h.x, p.y - h.y) < h.r)) { p.hp -= 12 * dt; s.stats.toxicDmg += 12 * dt; }
  if (inCircles(s.region.lava, p.x, p.y)) {
    p.hp -= 18 * dt; s.stats.lavaDmg += 18 * dt;
    s.lavaT -= dt;
    if (s.lavaT <= 0) { s.lavaT = 1.5; s.toasts.push('🔥 熔岩好熱！行出嚟'); }
  }

  updateEnemies(s, dt);
  attack(s);
  updateShots(s, dt);

  s.enemies = s.enemies.filter((e) => e.hp > 0);
  for (const c of s.crystals) c.t += dt;
  if (p.hp <= 0) { p.hp = 0; s.status = 'lose'; }
}

function updateTexts(s: GameState, dt: number) {
  for (const t of s.texts) { t.life -= dt; t.y -= 26 * dt; }
  s.texts = s.texts.filter((t) => t.life > 0);
  for (const b of s.booms) b.life -= dt;
  s.booms = s.booms.filter((b) => b.life > 0);
  for (const w of s.swings) w.life -= dt;
  s.swings = s.swings.filter((w) => w.life > 0);
}

function updateEnemies(s: GameState, dt: number) {
  const p = s.player;
  for (const e of s.enemies) {
    e.flash -= dt; e.contactCd -= dt; e.enraged -= dt; e.waterCd -= dt;
    const prev = { x: e.x, y: e.y };
    const dx = p.x - e.x, dy = p.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    const spd = e.speed * (e.enraged > 0 ? 1.6 : 1);

    if (e.kind === 'boss') {
      e.spawnT -= dt;
      if (e.spawnT <= 0) {
        e.spawnT = 6;
        const alive = s.enemies.filter((m) => m.kind === 'minion').length;
        for (let i = 0; i < 2 && alive + i < 8; i++) {
          const a = rand(s) * Math.PI * 2;
          s.enemies.push(makeEnemy(s, 'minion', e.x + Math.cos(a) * 60, e.y + Math.sin(a) * 60));
        }
      }
      if (s.region.boss.toxic) {
        // 氯氣有毒：每 3 秒喺自己位置留低一團毒霧
        e.dashT -= dt;
        if (e.dashT <= 0) {
          e.dashT = 3;
          s.hazards.push({ x: e.x, y: e.y, r: 95, life: 9, maxLife: 9 });
        }
        e.x += (dx / d) * spd * dt; e.y += (dy / d) * spd * dt;
      } else if (e.dashState === 'none') {
        e.dashT -= dt;
        if (e.dashT <= 0) { e.dashState = 'tele'; e.dashTime = 0.9; e.dashDir = { x: dx / d, y: dy / d }; }
        else { e.x += (dx / d) * spd * dt; e.y += (dy / d) * spd * dt; }
      } else if (e.dashState === 'tele') {
        e.dashTime -= dt;
        if (e.dashTime <= 0) { e.dashState = 'dash'; e.dashTime = 0.55; }
      } else {
        e.dashTime -= dt;
        e.x += e.dashDir.x * 400 * dt; e.y += e.dashDir.y * 400 * dt;
        if (e.dashTime <= 0) { e.dashState = 'none'; e.dashT = 7 + rand(s) * 2; }
      }
    } else {
      e.x += (dx / d) * spd * dt; e.y += (dy / d) * spd * dt;
      // 細隻之間唔好疊埋
      for (const o of s.enemies) {
        if (o === e || o.kind !== 'minion') continue;
        const ox = e.x - o.x, oy = e.y - o.y, od = Math.hypot(ox, oy);
        if (od > 0 && od < e.r + o.r) { e.x += (ox / od) * 30 * dt; e.y += (oy / od) * 30 * dt; }
      }
    }
    e.x = clamp(e.x, e.r, WORLD.w - e.r);
    e.y = clamp(e.y, topY(s) - 80, WORLD.h - 100);

    // 鈉掂到水
    if (e.el === 'Na' && e.waterCd <= 0 && inWater(s, e.x, e.y)) explode(s, e, prev);

    // 撞到玩家
    if (e.hp > 0 && e.contactCd <= 0 && Math.hypot(p.x - e.x, p.y - e.y) < p.r + e.r) {
      p.hp -= e.kind === 'boss' ? (e.dashState === 'dash' ? 20 : 10) : 5;
      e.contactCd = 0.8;
      // 俾大隻撞到會彈開，唔會黐住俾佢一路扣血
      if (e.kind === 'boss') {
        const kx = p.x - e.x, ky = p.y - e.y, kd = Math.hypot(kx, ky) || 1;
        p.x = clamp(p.x + (kx / kd) * 60, p.r, WORLD.w - p.r);
        p.y = clamp(p.y + (ky / kd) * 60, topY(s) - 50, WORLD.h - 120);
      }
    }
  }
}

function nearestEnemy(s: GameState, range: number): Enemy | null {
  let best: Enemy | null = null, bd = Infinity;
  for (const e of s.enemies) {
    if (e.hp <= 0) continue;
    const d = Math.hypot(e.x - s.player.x, e.y - s.player.y) - e.r;
    if (d < range && d < bd) { bd = d; best = e; }
  }
  return best;
}

function attack(s: GameState) {
  const w = s.weapons[s.cur];
  if (!w || weaponLocked(s, w) || w.cd > 0) return;
  const phase = weaponPhase(s, w);
  const st = PHASE_STATS[phase];
  const target = nearestEnemy(s, st.range);
  if (!target) return;
  w.cd = st.cd;
  const p = s.player;
  const ang = Math.atan2(target.y - p.y, target.x - p.x);
  p.face = { x: Math.cos(ang), y: Math.sin(ang) };
  if (phase === 'solid') {
    s.swings.push({ x: p.x, y: p.y, angle: ang, life: 0.16, el: w.el, hot: false });
    for (const e of s.enemies) {
      const d = Math.hypot(e.x - p.x, e.y - p.y) - e.r;
      let da = Math.atan2(e.y - p.y, e.x - p.x) - ang;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      if (d < st.range && Math.abs(da) < SWING_ARC / 2) {
        hitEnemy(s, e, w.el, st.power);
        // 固體有擊退
        // 鐵（重、冇反應）擊退大好多：佢嘅用途係推鈉落水
        const heavy = !canBond(w.el, e.el);
        const k = e.kind === 'boss' ? (heavy ? 16 : 6) : heavy ? 45 : 28;
        e.x += Math.cos(ang) * k; e.y += Math.sin(ang) * k;
      }
    }
  } else if (phase === 'liquid') {
    const sp = 460;
    s.projectiles.push({
      x: p.x, y: p.y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, life: st.range / sp,
      el: w.el, phase, power: st.power, hits: [], pierce: 1,
    });
  } else {
    s.clouds.push({ x: target.x, y: target.y, r: GAS_RADIUS, life: GAS_LIFE, tick: 0, el: w.el, power: st.power });
  }
}

function updateShots(s: GameState, dt: number) {
  for (const pr of s.projectiles) {
    pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.life -= dt;
    for (const e of s.enemies) {
      if (e.hp <= 0 || pr.hits.includes(e.id)) continue;
      if (Math.hypot(e.x - pr.x, e.y - pr.y) < e.r + 6) {
        pr.hits.push(e.id);
        hitEnemy(s, e, pr.el, pr.power);
        if (pr.hits.length > pr.pierce) { pr.life = 0; break; }
      }
    }
  }
  s.projectiles = s.projectiles.filter((p) => p.life > 0);
  for (const c of s.clouds) {
    c.life -= dt; c.tick -= dt;
    if (c.tick <= 0) {
      c.tick = 0.5;
      for (const e of s.enemies) if (Math.hypot(e.x - c.x, e.y - c.y) < c.r + e.r * 0.5) hitEnemy(s, e, c.el, c.power);
    }
  }
  s.clouds = s.clouds.filter((c) => c.life > 0);
}

export function inCircles(list: Circle[], x: number, y: number): boolean {
  return list.some((c) => Math.hypot(x - c.x, y - c.y) < c.r);
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
