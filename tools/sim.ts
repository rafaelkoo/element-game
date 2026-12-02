// 用機械人試唔同打法，睇幾耐打贏 / 會唔會輸。npm run sim
import { GameState, Input, PHASE_STATS, inCircles, inWater, newGame, step, weaponPhase } from '../src/rules/game';

interface Policy { name: string; weapon: number; item?: string; region?: number }

function botInput(s: GameState, pol: Policy): Input {
  const p = s.player;
  const w = s.weapons[s.cur];
  const range = PHASE_STATS[weaponPhase(s, w)].range;
  let mx = 0, my = 0;
  const boss = s.enemies.find((e) => e.kind === 'boss');
  for (const e of s.enemies) {
    const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
    const danger = (e.kind === 'boss' ? 160 : 70) + (e.dashState === 'tele' ? 120 : 0);
    if (d < danger) { mx += (dx / d) * (danger / d); my += (dy / d) * (danger / d); }
  }
  if (boss) {
    const dx = boss.x - p.x, dy = boss.y - p.y, d = Math.hypot(dx, dy) || 1;
    const want = Math.max(90, range * 0.8);
    if (d > want + 30) { mx += dx / d; my += dy / d; }
  }
  // 避開毒霧
  for (const h of s.hazards) {
    const dx = p.x - h.x, dy = p.y - h.y, d = Math.hypot(dx, dy) || 1;
    if (d < h.r + 30) { mx += (dx / d) * 2; my += (dy / d) * 2; }
  }
  // 唔好行入水 / 熔岩
  const bad = (x: number, y: number) => inWater(s, x, y) || inCircles(s.region.lava, x, y);
  if (bad(p.x + mx * 30, p.y + my * 30)) { const t = mx; mx = -my; my = t; }
  const inp: Input = { mx, my };
  if (s.cur !== pol.weapon) inp.weapon = pol.weapon;
  else if (pol.item && w.timeLeft <= 0 && s.items[pol.item] > 0) inp.item = pol.item;
  return inp;
}

const policies: Policy[] = [
  { name: 'Fe 鐵劍（固）', weapon: 0 },
  { name: 'Br 液體', weapon: 1 },
  { name: 'Br 冷凝→固', weapon: 1, item: 'cold1' },
  { name: 'Br 加熱→氣', weapon: 1, item: 'hot1' },
  { name: 'Cl 氣體', weapon: 2 },
  { name: 'Cl 冷凝→液', weapon: 2, item: 'cold1' },
  { name: 'Fe 熔爐→液', weapon: 0, item: 'hot2' },
  { name: '②Na 液（300°C）', weapon: 3, region: 2 },
  { name: '②Na 熔爐→氣', weapon: 3, item: 'hot2', region: 2 },
  { name: '②Fe 固', weapon: 0, region: 2 },
  { name: '②Fe 熔爐→液', weapon: 0, item: 'hot2', region: 2 },
  { name: '②Br 氣（冇反應）', weapon: 1, region: 2 },
];

for (const pol of policies) {
  const res: string[] = [];
  for (let seed = 1; seed <= 6; seed++) {
    const s = newGame(pol.region ?? 1, seed);
    let t = 0;
    while (s.status === 'play' && t < 300) { step(s, botInput(s, pol), 1 / 60); t += 1 / 60; }
    const boss = s.enemies.find((e) => e.kind === 'boss');
    res.push(s.status === 'win' ? `贏${t.toFixed(0)}s(HP${Math.round(s.player.hp)})` : s.status === 'lose' ? `輸${t.toFixed(0)}s(Boss${Math.round(((boss?.hp ?? 0) / (boss?.maxHp ?? 700)) * 100)}%)` : '超時');
  }
  console.log(pol.name.padEnd(14), res.join(' '));
}
