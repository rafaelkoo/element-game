import { ELEMENTS } from './rules/elements';
import { GameState, PHASE_STATS, WORLD, weaponLocked, weaponPhase } from './rules/game';

export interface Joy { active: boolean; ox: number; oy: number; x: number; y: number }

const VIEW_W = 480; // 畫面闊度（世界單位）

export function render(ctx: CanvasRenderingContext2D, s: GameState, cw: number, ch: number, joy: Joy, joyR: number) {
  const scale = cw / VIEW_W;
  const viewH = ch / scale;
  const camX = Math.max(0, Math.min(WORLD.w - VIEW_W, s.player.x - VIEW_W / 2));
  const camY = Math.max(-60, Math.min(WORLD.h - viewH, s.player.y - viewH * 0.55));
  ctx.fillStyle = s.region.seaY !== null ? '#1f5f8b' : '#1c1412';
  ctx.fillRect(0, 0, cw, ch);
  ctx.save();
  ctx.scale(scale, scale);
  ctx.translate(-camX, -camY);

  if (s.region.seaY !== null) drawBeach(ctx, s); else drawVolcano(ctx, s);
  for (const h of s.hazards) {
    const a = Math.min(1, h.life / 1.5, (h.maxLife - h.life) / 0.6 + 0.2);
    const g = ctx.createRadialGradient(h.x, h.y, 0, h.x, h.y, h.r);
    g.addColorStop(0, `rgba(170,200,40,${0.55 * a})`);
    g.addColorStop(0.75, `rgba(140,170,30,${0.35 * a})`);
    g.addColorStop(1, 'rgba(140,170,30,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(220,240,120,${0.5 * a})`; ctx.setLineDash([5, 7]); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(h.x, h.y, h.r - 4, s.t, s.t + Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  }
  for (const c of s.crystals) drawCrystal(ctx, c.x, c.y, c.big, c.formula, c.t);
  for (const c of s.clouds) {
    const col = ELEMENTS[c.el].color;
    const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, c.r);
    const a = Math.min(1, c.life / 0.5);
    g.addColorStop(0, hexA(col, 0.55 * a));
    g.addColorStop(1, hexA(col, 0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2); ctx.fill();
  }
  for (const e of s.enemies) drawEnemy(ctx, e, s.t);
  drawPlayer(ctx, s);
  for (const pr of s.projectiles) {
    const e = ELEMENTS[pr.el];
    const col = pr.el === 'Fe' ? e.hotColor! : e.color;
    ctx.strokeStyle = col; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(pr.x, pr.y); ctx.lineTo(pr.x - pr.vx * 0.04, pr.y - pr.vy * 0.04); ctx.stroke();
  }
  for (const w of s.swings) {
    const st = PHASE_STATS.solid;
    ctx.strokeStyle = hexA(w.el === 'Fe' ? '#e8ecf0' : ELEMENTS[w.el].color, w.life / 0.16);
    ctx.lineWidth = 10;
    ctx.beginPath(); ctx.arc(w.x, w.y, st.range * 0.8, w.angle - 0.95, w.angle + 0.95); ctx.stroke();
  }
  for (const b of s.booms) {
    const k = 1 - b.life / 0.5;
    ctx.fillStyle = `rgba(255,180,60,${0.6 * (1 - k)})`;
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r * (0.4 + 0.6 * k), 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(255,240,180,${1 - k})`; ctx.lineWidth = 5; ctx.stroke();
  }
  // 冇咗鈉：成個地區灰暗
  if (s.missing) { ctx.fillStyle = s.region.seaY !== null ? 'rgba(60,60,75,0.28)' : 'rgba(30,30,40,0.2)'; ctx.fillRect(0, 0, WORLD.w, WORLD.h); }
  for (const t of s.texts) {
    ctx.globalAlpha = Math.min(1, t.life * 2);
    ctx.font = `bold ${t.big ? 26 : 17}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.strokeText(t.text, t.x, t.y);
    ctx.fillStyle = t.color; ctx.fillText(t.text, t.x, t.y);
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  if (joy.active) {
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath(); ctx.arc(joy.ox, joy.oy, joyR, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.arc(joy.x, joy.y, joyR * 0.45, 0, Math.PI * 2); ctx.fill();
  }
}

function drawBeach(ctx: CanvasRenderingContext2D, s: GameState) {
  const SEA_Y = s.region.seaY ?? 0;
  ctx.fillStyle = '#e6d5a3';
  ctx.fillRect(0, 0, WORLD.w, WORLD.h);
  // 沙上面嘅紋
  ctx.fillStyle = 'rgba(180,150,90,0.18)';
  for (let i = 0; i < 90; i++) {
    const x = (i * 137) % WORLD.w, y = SEA_Y + ((i * 263) % (WORLD.h - SEA_Y));
    ctx.fillRect(x, y, 6, 3);
  }
  // 海
  const g = ctx.createLinearGradient(0, 0, 0, SEA_Y);
  g.addColorStop(0, '#1f5f8b'); g.addColorStop(1, '#3d9ac4');
  ctx.fillStyle = g;
  ctx.fillRect(0, -200, WORLD.w, SEA_Y + 200);
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 5;
  ctx.beginPath();
  for (let x = 0; x <= WORLD.w; x += 12) ctx.lineTo(x, SEA_Y + Math.sin(x / 40 + s.t * 2) * 5);
  ctx.stroke();
  // 水氹
  for (const p of s.puddles) {
    ctx.fillStyle = '#4aa6cf';
    ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r, p.r * 0.85, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.font = 'bold 15px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('H₂O', p.x, p.y + 5);
  }
  // 屋
  const houses = [[40, 1180, 130], [210, 1200, 110], [380, 1185, 140], [560, 1195, 120]];
  for (const [x, y, w] of houses) {
    ctx.fillStyle = '#f3ede0'; ctx.fillRect(x, y, w, 90);
    ctx.fillStyle = '#b5543c';
    ctx.beginPath(); ctx.moveTo(x - 10, y); ctx.lineTo(x + w / 2, y - 45); ctx.lineTo(x + w + 10, y); ctx.fill();
    ctx.fillStyle = '#6b8fa8'; ctx.fillRect(x + w / 2 - 12, y + 40, 24, 50);
  }
}

function drawVolcano(ctx: CanvasRenderingContext2D, s: GameState) {
  ctx.fillStyle = '#3a2d29';
  ctx.fillRect(0, -200, WORLD.w, WORLD.h + 200);
  // 石紋
  ctx.fillStyle = 'rgba(0,0,0,0.13)';
  for (let i = 0; i < 70; i++) {
    const x = (i * 173) % WORLD.w, y = (i * 311) % WORLD.h;
    ctx.beginPath(); ctx.ellipse(x, y, 10 + (i % 4) * 4, 5 + (i % 3) * 2, (i % 5) * 0.3, 0, Math.PI * 2); ctx.fill();
  }
  // 上面嘅火山壁
  const g = ctx.createLinearGradient(0, -200, 0, 60);
  g.addColorStop(0, '#120c0b'); g.addColorStop(1, '#2a201d');
  ctx.fillStyle = g; ctx.fillRect(0, -200, WORLD.w, 260);
  for (const l of s.region.lava) {
    const glow = ctx.createRadialGradient(l.x, l.y, l.r * 0.3, l.x, l.y, l.r * 1.5);
    glow.addColorStop(0, 'rgba(255,120,30,0.35)'); glow.addColorStop(1, 'rgba(255,80,20,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(l.x, l.y, l.r * 1.5, 0, Math.PI * 2); ctx.fill();
    const body = ctx.createRadialGradient(l.x, l.y, 4, l.x, l.y, l.r);
    body.addColorStop(0, '#ffd45a'); body.addColorStop(0.6, '#ff7a1a'); body.addColorStop(1, '#c2371a');
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.ellipse(l.x, l.y, l.r, l.r * 0.85, 0, 0, Math.PI * 2); ctx.fill();
    // 冒泡
    for (let k = 0; k < 3; k++) {
      const ph = (s.t * 0.8 + k / 3 + l.x) % 1;
      ctx.fillStyle = `rgba(255,230,140,${0.8 * (1 - ph)})`;
      ctx.beginPath(); ctx.arc(l.x + Math.cos(k * 2.1 + l.y) * l.r * 0.45, l.y + Math.sin(k * 2.1) * l.r * 0.35, 3 + ph * 6, 0, Math.PI * 2); ctx.fill();
    }
  }
  // 下面嘅溫泉村屋
  const houses = [[60, 1190, 120], [250, 1205, 100], [420, 1190, 130], [590, 1200, 100]];
  for (const [x, y, w] of houses) {
    ctx.fillStyle = '#5a4a42'; ctx.fillRect(x, y, w, 90);
    ctx.fillStyle = '#2c2422';
    ctx.beginPath(); ctx.moveTo(x - 10, y); ctx.lineTo(x + w / 2, y - 40); ctx.lineTo(x + w + 10, y); ctx.fill();
    ctx.fillStyle = '#ffb347'; ctx.fillRect(x + w / 2 - 10, y + 30, 20, 20);
  }
}

function drawEnemy(ctx: CanvasRenderingContext2D, e: GameState['enemies'][number], t: number) {
  if (e.el === 'Cl') { drawGasEnemy(ctx, e, t); return; }
  if (e.kind === 'boss' && e.dashState === 'tele') {
    ctx.strokeStyle = 'rgba(230,40,40,0.75)'; ctx.lineWidth = e.r * 1.4; ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x + e.dashDir.x * 220, e.y + e.dashDir.y * 220); ctx.stroke();
  }
  // 鈉燒起係黃橙色
  const pulse = 0.5 + 0.5 * Math.sin(t * 5 + e.id);
  const aura = ctx.createRadialGradient(e.x, e.y, e.r * 0.6, e.x, e.y, e.r * 1.6);
  aura.addColorStop(0, `rgba(255,${e.enraged > 0 ? 90 : 190},40,${0.35 + 0.25 * pulse})`);
  aura.addColorStop(1, 'rgba(255,170,40,0)');
  ctx.fillStyle = aura;
  ctx.beginPath(); ctx.arc(e.x, e.y, e.r * 1.6, 0, Math.PI * 2); ctx.fill();
  const body = ctx.createRadialGradient(e.x - e.r * 0.35, e.y - e.r * 0.4, 2, e.x, e.y, e.r);
  body.addColorStop(0, '#ffffff'); body.addColorStop(1, e.flash > 0 ? '#ffffff' : '#a9b0b6');
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2); ctx.fill();
  // 眼
  ctx.fillStyle = '#2b2b33';
  const ey = e.y - e.r * 0.15, ex = e.r * 0.32, er = Math.max(2, e.r * 0.1);
  ctx.beginPath(); ctx.arc(e.x - ex, ey, er, 0, Math.PI * 2); ctx.arc(e.x + ex, ey, er, 0, Math.PI * 2); ctx.fill();
  if (e.kind === 'boss') {
    ctx.fillStyle = '#2b2b33'; ctx.font = 'bold 22px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('Na', e.x, e.y + e.r * 0.55);
  }
}

function drawGasEnemy(ctx: CanvasRenderingContext2D, e: GameState['enemies'][number], t: number) {
  // 氯氣怪：黃綠色、半透明、幾團轉緊嘅氣
  const n = e.kind === 'boss' ? 7 : 4;
  for (let i = 0; i < n; i++) {
    const a = t * (e.kind === 'boss' ? 0.9 : 2) + (i / n) * Math.PI * 2 + e.id;
    const rr = e.r * 0.45;
    const x = e.x + Math.cos(a) * rr, y = e.y + Math.sin(a) * rr * 0.8;
    const g = ctx.createRadialGradient(x, y, 0, x, y, e.r * 0.75);
    g.addColorStop(0, e.flash > 0 ? 'rgba(255,255,255,0.8)' : 'rgba(205,230,80,0.6)');
    g.addColorStop(1, 'rgba(160,190,40,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, e.r * 0.75, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = e.flash > 0 ? '#ffffff' : 'rgba(184,212,58,0.85)';
  ctx.beginPath(); ctx.arc(e.x, e.y, e.r * 0.62, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2a3010';
  const ey = e.y - e.r * 0.12, ex = e.r * 0.25, er = Math.max(2, e.r * 0.09);
  ctx.beginPath(); ctx.arc(e.x - ex, ey, er, 0, Math.PI * 2); ctx.arc(e.x + ex, ey, er, 0, Math.PI * 2); ctx.fill();
  if (e.kind === 'boss') {
    ctx.font = 'bold 20px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('Cl', e.x, e.y + e.r * 0.42);
  }
}

function drawPlayer(ctx: CanvasRenderingContext2D, s: GameState) {
  const p = s.player;
  const w = s.weapons[s.cur];
  const phase = weaponPhase(s, w);
  // 射程圈
  ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 2; ctx.setLineDash([6, 8]);
  ctx.beginPath(); ctx.arc(p.x, p.y, PHASE_STATS[phase].range, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y + p.r * 0.9, p.r, p.r * 0.4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2a9d8f';
  ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.stroke();
  // 手上武器
  const el = ELEMENTS[w.el];
  const col = weaponLocked(s, w) ? '#666' : w.el === 'Fe' && phase !== 'solid' ? el.hotColor! : el.color;
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.arc(p.x + p.face.x * (p.r + 8), p.y + p.face.y * (p.r + 8), 8, 0, Math.PI * 2); ctx.fill();
}

function drawCrystal(ctx: CanvasRenderingContext2D, x: number, y: number, big: boolean, f: string, t: number) {
  const r = (big ? 40 : 13) * Math.min(1, 0.3 + t * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.strokeStyle = '#9fc6d8'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath();
  ctx.fill(); ctx.stroke();
  if (big) {
    ctx.fillStyle = '#2b4a5a'; ctx.font = 'bold 20px system-ui'; ctx.textAlign = 'center';
    ctx.fillText(f, x, y + 7);
  }
}

function hexA(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${Math.max(0, a)})`;
}
