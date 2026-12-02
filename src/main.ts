import { ELEMENTS, ElementId } from './rules/elements';
import { PHASE_SHORT, PHASE_WEAPON, PHASE_ZH, phaseAt } from './rules/chem';
import { GameState, ITEMS, ITEM_DURATION, Input, itemDuration, newGame, previewItem, step, weaponLocked, weaponPhase, weaponTemp } from './rules/game';
import { REGIONS } from './rules/regions';
import { Joy, render } from './render';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const cv = $<HTMLCanvasElement>('cv');
const ctx = cv.getContext('2d')!;
const stage = $('stage');

// 進度：打贏咗邊幾區（記喺部機）
const SAVE_KEY = 'element-game.cleared';
function loadCleared(): number { try { return Number(localStorage.getItem(SAVE_KEY)) || 0; } catch { return 0; } }
function saveCleared(n: number) { try { localStorage.setItem(SAVE_KEY, String(Math.max(n, loadCleared()))); } catch { /* 冇得存就算 */ } }
let cleared = loadCleared();

let s: GameState = newGame(1);
let running = false;
const pending: { weapon?: number; item?: string } = {};
const keys = new Set<string>();
const joy: Joy = { active: false, ox: 0, oy: 0, x: 0, y: 0 };
let joyId: number | null = null;

// ---------- 畫布大小 ----------
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = stage.clientWidth * dpr;
  cv.height = stage.clientHeight * dpr;
}
window.addEventListener('resize', resize);

// ---------- 鍵盤 ----------
window.addEventListener('keydown', (e) => {
  keys.add(e.key.toLowerCase());
  const n = '1234'.indexOf(e.key);
  if (n >= 0) pending.weapon = n;
  const it = 'zxcv'.indexOf(e.key.toLowerCase());
  if (it >= 0) pending.item = ITEMS[it].id;
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

// ---------- 觸控搖桿（掂畫面任何位置） ----------
const dpr = () => cv.width / stage.clientWidth;
cv.addEventListener('pointerdown', (e) => {
  if (joyId !== null) return;
  joyId = e.pointerId;
  cv.setPointerCapture(e.pointerId);
  const r = cv.getBoundingClientRect();
  joy.active = true;
  joy.ox = joy.x = (e.clientX - r.left) * dpr();
  joy.oy = joy.y = (e.clientY - r.top) * dpr();
});
cv.addEventListener('pointermove', (e) => {
  if (e.pointerId !== joyId) return;
  const r = cv.getBoundingClientRect();
  let x = (e.clientX - r.left) * dpr() - joy.ox, y = (e.clientY - r.top) * dpr() - joy.oy;
  const d = Math.hypot(x, y), max = 55 * dpr();
  if (d > max) { x = (x / d) * max; y = (y / d) * max; }
  joy.x = joy.ox + x; joy.y = joy.oy + y;
});
const endJoy = (e: PointerEvent) => { if (e.pointerId === joyId) { joyId = null; joy.active = false; } };
cv.addEventListener('pointerup', endJoy);
cv.addEventListener('pointercancel', endJoy);

function readInput(): Input {
  let mx = 0, my = 0;
  if (keys.has('w') || keys.has('arrowup')) my -= 1;
  if (keys.has('s') || keys.has('arrowdown')) my += 1;
  if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
  if (keys.has('d') || keys.has('arrowright')) mx += 1;
  if (joy.active) { const m = 55 * dpr(); mx = (joy.x - joy.ox) / m; my = (joy.y - joy.oy) / m; }
  const inp: Input = { mx, my, ...pending };
  delete pending.weapon; delete pending.item;
  return inp;
}

// ---------- 按鈕 ----------
const wBtns = s.weapons.map((_, i) => {
  const b = document.createElement('button');
  b.className = 'wpn';
  b.onclick = () => (pending.weapon = i);
  $('weapons').appendChild(b);
  return b;
});
const iBtns = ITEMS.map((it, i) => {
  const b = document.createElement('button');
  b.className = 'itm';
  b.onclick = () => (pending.item = it.id);
  $('items').appendChild(b);
  void i;
  return b;
});

let shownToast = '';
let toastT = 0;
function updateUI(dt: number) {
  const boss = s.enemies.find((e) => e.kind === 'boss');
  const bk = boss ? 1 - boss.hp / boss.maxHp : 1;
  ($('bossBar').firstElementChild as HTMLElement).style.width = `${bk * 100}%`;
  ($('bossBar').lastElementChild as HTMLElement).textContent = `${s.region.bossName}（${s.region.missing}）穩定度 ${Math.round(bk * 100)}%`;
  const p = s.player;
  ($('hpBar').firstElementChild as HTMLElement).style.width = `${(p.hp / p.maxHp) * 100}%`;
  ($('hpBar').lastElementChild as HTMLElement).textContent = `HP ${Math.ceil(p.hp)} / ${p.maxHp}`;
  const rg = s.region;
  $('region').textContent = `${rg.icon} ${rg.name} · ${s.regionTemp}°C · ${s.missing ? `冇咗 ${s.missing}` : '已復原'}`;

  s.weapons.forEach((w, i) => {
    const b = wBtns[i];
    const locked = weaponLocked(s, w);
    const ph = weaponPhase(s, w);
    b.classList.toggle('cur', i === s.cur);
    b.classList.toggle('locked', locked);
    b.classList.toggle('blink', w.timeLeft > 0 && w.timeLeft < 5);
    const sub = locked ? `🚫 呢度冇 ${w.el}` : `${PHASE_SHORT[ph]} · ${PHASE_WEAPON[ph]} · ${Math.round(weaponTemp(s, w))}°C`;
    const html = `<span class="key">${i + 1}</span><b style="color:${locked ? '#888' : ELEMENTS[w.el].color}">${w.el}</b><small>${ELEMENTS[w.el].nameZh}</small><small>${sub}</small><i class="timer" style="width:${Math.min(100, (w.timeLeft / ITEM_DURATION) * 100)}%"></i>`;
    if (b.innerHTML !== html) b.innerHTML = html;
  });

  const cw = s.weapons[s.cur];
  ITEMS.forEach((it, i) => {
    const b = iBtns[i];
    const n = s.items[it.id] ?? 0;
    const prev = previewItem(s, cw, it);
    const dur = itemDuration(s, it);
    const html = `<span class="key">${'ZXCV'[i]}</span>${it.icon} ${it.name} ×${n}<br><span class="sub">${it.offset > 0 ? '+' : ''}${it.offset}°C${dur < ITEM_DURATION ? ` · ${dur}秒` : ''}</span> <em>→ ${cw.el}${PHASE_SHORT[prev]}</em>`;
    if (b.innerHTML !== html) b.innerHTML = html;
    b.disabled = n <= 0 || weaponLocked(s, cw) || s.status !== 'play';
  });

  if (s.toasts.length) { shownToast = s.toasts.shift()!; toastT = 2.4; $('toast').textContent = shownToast; }
  toastT -= dt;
  $('toast').classList.toggle('on', toastT > 0);
}

// ---------- 說明 / 結果畫面 ----------
function elementTable(ids: ElementId[], temp: number) {
  const want = (c: number) => (c > 0 ? `想送走 ${c} 粒` : `想攞 ${-c} 粒`);
  const rows = ids.map((id) => {
    const e = ELEMENTS[id];
    return `<tr><td><b style="color:${e.color}">${id}</b> ${e.nameZh}</td><td>${want(e.charge)}</td><td>${e.melt}°C</td><td>${e.boil}°C</td><td>${PHASE_ZH[phaseAt(id, temp)]}</td></tr>`;
  }).join('');
  return `<table><tr><th>元素</th><th>電子</th><th>熔點</th><th>沸點</th><th>${temp}°C</th></tr>${rows}</table>`;
}

function showBrief(regionId = Math.min(cleared + 1, REGIONS.length)) {
  const rg = REGIONS.find((r) => r.id === regionId)!;
  const o = $('ovBrief');
  const picker = cleared > 0
    ? `<p class="sub">揀地區：${REGIONS.filter((r) => r.id <= cleared + 1).map((r) => `<button class="pick" data-r="${r.id}" style="margin:4px 6px 0 0;padding:6px 10px${r.id === regionId ? ';border-color:var(--accent)' : ''}">${r.icon} ${r.id}. ${r.name}${r.id <= cleared ? ' ✓' : ''}</button>`).join('')}</p>`
    : '';
  o.innerHTML = `
    <h1>${rg.icon} ${rg.name}：冇咗${ELEMENTS[rg.missing].nameZh}</h1>
    <p class="sub">元素失落 · Beta 0 · 第 ${rg.id} 區 · ${rg.temp}°C</p>
    ${picker}
    <p>${rg.story}</p>
    <h2>點樣先叫穩定？</h2>
    <p>${rg.hint}</p>
    <h2>你帶咗嘅元素（喺 ${rg.temp}°C）</h2>
    ${elementTable(['Fe', 'Br', 'Cl', 'Na'], rg.temp)}
    <p class="sub">${rg.missing} 武器喺呢區用唔到（冇咗 ${rg.missing}）。</p>
    <h2>溫度 = 武器形態</h2>
    <ul>
      <li><b>固體</b> → 近戰斬（傷害高，要埋身，有擊退）</li>
      <li><b>液體</b> → 中距離射擊</li>
      <li><b>氣體</b> → 範圍毒霧（打一群）</li>
    </ul>
    <p>用冷凝劑 / 加熱劑改武器溫度（維持 ${ITEM_DURATION} 秒，最後 5 秒會閃）。溫度低過熔點 = 固體，高過沸點 = 氣體。</p>
    <h2>操作</h2>
    <p>電話：掂住畫面拖 = 移動。電腦：WASD / 方向鍵移動，1–4 換武器，Z X C V 用道具。<br>自動攻擊射程入面最近嘅敵人。</p>
    <button class="big" id="startBtn">開始</button>`;
  o.classList.add('on');
  if (s.region.id !== regionId || s.t > 0) s = newGame(regionId);
  o.querySelectorAll<HTMLButtonElement>('.pick').forEach((b) => (b.onclick = () => showBrief(Number(b.dataset.r))));
  $('startBtn').onclick = () => { o.classList.remove('on'); s = newGame(regionId); running = true; ended = false; };
}

function showEnd() {
  const o = $('ovEnd');
  const t = Math.round(s.t);
  const rg = s.region;
  const next = REGIONS.find((r) => r.id === rg.id + 1);
  if (s.status === 'win') {
    saveCleared(rg.id);
    cleared = loadCleared();
    const name = ELEMENTS[rg.missing].nameZh;
    o.innerHTML = `
      <h1>✨ ${name}返嚟喇！</h1>
      <p>${rg.bossName}變咗 <b>${s.stats.formulas.join('、')}</b>，${rg.name}復原咗。</p>
      <p>用時 ${t} 秒 · 剩 HP ${Math.ceil(s.player.hp)} · 用咗 ${s.stats.itemsUsed} 個道具${rg.id === 1 ? ` · 爆炸 ${s.stats.explosions} 次` : ''}</p>
      <p>🔓 ${rg.missing} 武器而家用得返。</p>
      ${s.stats.formulas.length < 2 ? '<p class="sub">提示：答案唔止一個。下次試吓另一個元素？</p>' : ''}
      ${next ? `<button class="big" id="nextBtn">下一區：${next.icon} ${next.name} →</button>` : '<p><b>Beta 0 暫時得呢兩區，多謝試玩！</b></p>'}
      <button class="big" id="againBtn" style="background:#262a35;color:var(--text)">再玩呢區</button>`;
  } else {
    o.innerHTML = `
      <h1>💀 倒低咗</h1>
      <p>${loseHint()}</p>
      <p class="sub">撐咗 ${t} 秒 · 鈉怪穩定度 ${Math.round((1 - (s.enemies.find((e) => e.kind === 'boss')?.hp ?? 0) / 700) * 100)}%</p>
      <button class="big" id="againBtn">再試</button>`;
  }
  o.classList.add('on');
  $('againBtn').onclick = () => { o.classList.remove('on'); s = newGame(rg.id); running = true; ended = false; };
  const nb = document.getElementById('nextBtn');
  if (nb && next) nb.onclick = () => { o.classList.remove('on'); showBrief(next.id); };
}

function loseHint() {
  const st = s.stats;
  const rg = s.region;
  if (st.dmgNoBond > st.dmgBond) {
    return rg.missing === 'Na'
      ? '鐵同鈉都係想送電子嘅金屬，兩個唔會結合，所以點打都穩定唔到。睇吓邊個元素想攞電子？'
      : '你用嘅元素同氯一樣都係想攞電子，兩個唔會結合。睇吓邊個元素想送電子？';
  }
  if (st.toxicDmg > 30) return '你喺毒霧入面企得太耐。氯怪行過嘅地方會留低毒霧，打佢嗰陣要不停行，唔好跟喺佢後面。';
  if (st.lavaDmg > 20) return '熔岩燒咗你好多血。走位嗰陣睇住地下。';
  if (st.explosions >= 2) return '鈉怪掂水爆炸會傷到你，仲會激化。打佢嗰陣行遠啲水氹同海邊。';
  return '細隻好多嘅時候，試吓用氣體範圍清走佢哋；打大隻用液體企遠啲射。鈉怪衝之前地上有紅線，記得閃。';
}

// ---------- 主循環 ----------
let last = performance.now();
let acc = 0;
let ended = false;
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (running) {
    acc += dt;
    while (acc >= 1 / 60) { step(s, readInput(), 1 / 60); acc -= 1 / 60; }
    if (s.status !== 'play' && !ended) { ended = true; running = false; setTimeout(showEnd, 1200); }
    if (s.status === 'play') ended = false;
  } else if (s.status !== 'play') {
    step(s, { mx: 0, my: 0 }, dt); // 結束後動畫繼續
  }
  render(ctx, s, cv.width, cv.height, joy, 55 * dpr());
  updateUI(dt);
  requestAnimationFrame(frame);
}

resize();
showBrief();
requestAnimationFrame(frame);
