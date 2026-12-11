import { TIERS, UPGRADE_POOL, xpToLevel, waveQuota, enemyStats } from './config.js';

const WORLD = { w: 2200, h: 1600 };
const STORAGE_KEY = 'mowave-best-kills';

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function len(x, y) {
  return Math.hypot(x, y) || 1;
}

function norm(x, y) {
  const d = len(x, y);
  return { x: x / d, y: y / d };
}

function rand(a, b) {
  return a + Math.random() * (b - a);
}

function pickN(arr, n) {
  const copy = [...arr];
  const out = [];
  while (out.length < n && copy.length) {
    out.push(copy.splice(Math.floor(Math.random() * copy.length), 1)[0]);
  }
  return out;
}

function formatTime(sec) {
  const s = Math.floor(sec);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export class Game {
  constructor(canvas, ui) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ui = ui;
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, down: false, worldX: 0, worldY: 0 };
    this.touchMove = { x: 0, y: 0, active: false };
    this.dpr = 1;
    this.running = false;
    this.paused = false;
    this.choosing = false;
    this.mode = 'title';
    this.last = 0;
    this.shake = 0;
    this.particles = [];
    this.floaters = [];
    this.projectiles = [];
    this.resize();
    this.bind();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
    this.drawTitleBackdrop();
  }

  bind() {
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('keydown', (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
      this.keys.add(e.code);
      if (this.mode === 'play' && this.paused && (e.code === 'Escape' || e.code === 'KeyP')) {
        this.ui.resume();
        return;
      }
      if (this.mode === 'play' && this.choosing) {
        const idx = { Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 }[e.code];
        if (idx != null) this.ui.pickUpgrade(idx);
        return;
      }
      if (this.mode === 'play' && !this.paused && !this.choosing) {
        if (e.code === 'KeyJ') this.trySlash();
        if (e.code === 'Space') this.tryDash();
        if (e.code === 'KeyQ') this.trySpin();
        if (e.code === 'Escape' || e.code === 'KeyP') this.ui.pause();
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));

    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.mode !== 'play' || this.paused || this.choosing) return;
      if (e.pointerType === 'touch') return;
      this.mouse.down = true;
      this.updateMouse(e);
      this.trySlash();
    });
    window.addEventListener('pointerup', () => {
      this.mouse.down = false;
    });
    window.addEventListener('pointermove', (e) => this.updateMouse(e));
  }

  updateMouse(e) {
    const rect = this.canvas.getBoundingClientRect();
    this.mouse.x = e.clientX - rect.left;
    this.mouse.y = e.clientY - rect.top;
    if (this.player) {
      this.mouse.worldX = this.mouse.x / this.dpr + this.cam.x;
      this.mouse.worldY = this.mouse.y / this.dpr + this.cam.y;
    }
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(window.innerWidth * this.dpr);
    this.canvas.height = Math.floor(window.innerHeight * this.dpr);
    this.viewW = this.canvas.width / this.dpr;
    this.viewH = this.canvas.height / this.dpr;
  }

  start() {
    this.mode = 'play';
    this.running = true;
    this.paused = false;
    this.choosing = false;
    this.time = 0;
    this.wave = 1;
    this.tide = 0;
    this.tideMax = waveQuota(1);
    this.kills = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.lives = 3;
    this.spawnAcc = 0;
    this.bossAlive = false;
    this.enemies = [];
    this.orbs = [];
    this.particles = [];
    this.floaters = [];
    this.projectiles = [];
    this.cam = { x: WORLD.w / 2 - this.viewW / 2, y: WORLD.h / 2 - this.viewH / 2 };
    this.player = {
      x: WORLD.w / 2,
      y: WORLD.h / 2,
      radius: 16,
      angle: -Math.PI / 2,
      speed: 195,
      maxHp: 100,
      hp: 100,
      level: 1,
      xp: 0,
      xpNeed: xpToLevel(1),
      invuln: 0,
      slashCd: 0.34,
      slashTimer: 0,
      slashRange: 78,
      slashArc: 0.9,
      slashDmg: 16,
      dashCd: 2.4,
      dashTimer: 0,
      dashDist: 150,
      dashLeft: 0,
      dashDir: { x: 0, y: -1 },
      spinCd: 5.5,
      spinTimer: 0,
      spinRange: 110,
      spinDmg: 22,
      spinFlash: 0,
      magnet: 90,
      leafCount: 0,
      facingMouse: false,
    };
    this.ui.setPlay(true);
    this.ui.refresh(this.snapshot());
  }

  quitToTitle() {
    this.mode = 'title';
    this.running = false;
    this.paused = false;
    this.choosing = false;
    this.ui.setPlay(false);
    this.ui.showTitle();
  }

  setPaused(v) {
    this.paused = v;
  }

  snapshot() {
    const p = this.player;
    return {
      hp: Math.ceil(p.hp),
      maxHp: p.maxHp,
      xp: Math.floor(p.xp),
      xpNeed: p.xpNeed,
      tier: TIERS[Math.min(TIERS.length - 1, p.level - 1)],
      lives: this.lives,
      wave: this.wave,
      time: formatTime(this.time),
      tide: this.tide,
      tideMax: this.tideMax,
      kills: this.kills,
      combo: this.combo,
      cds: {
        slash: p.slashTimer / p.slashCd,
        dash: p.dashTimer / p.dashCd,
        spin: p.spinTimer / p.spinCd,
      },
    };
  }

  nearestEnemy() {
    let best = null;
    let bestD = Infinity;
    for (const e of this.enemies) {
      const d = Math.hypot(e.x - this.player.x, e.y - this.player.y);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  trySlash() {
    const p = this.player;
    if (!p || p.slashTimer > 0 || p.dashLeft > 0) return;
    p.slashTimer = p.slashCd;

    let angle = p.angle;
    if (this.mouse.down || p.facingMouse) {
      angle = Math.atan2(this.mouse.worldY - p.y, this.mouse.worldX - p.x);
    } else {
      const n = this.nearestEnemy();
      if (n) angle = Math.atan2(n.y - p.y, n.x - p.x);
    }
    p.angle = angle;

    this.slashArc(p.x, p.y, angle, p.slashRange, p.slashArc, p.slashDmg, false);
    for (let i = 0; i < p.leafCount; i++) {
      const a = angle + (i - (p.leafCount - 1) / 2) * 0.22;
      this.projectiles.push({
        x: p.x + Math.cos(a) * 20,
        y: p.y + Math.sin(a) * 20,
        vx: Math.cos(a) * 520,
        vy: Math.sin(a) * 520,
        life: 0.55,
        dmg: Math.floor(p.slashDmg * 0.7),
        r: 5,
      });
    }
    this.burst(p.x + Math.cos(angle) * 30, p.y + Math.sin(angle) * 30, '#d9d3c3', 8, 90);
    this.shake = Math.max(this.shake, 3);
  }

  tryDash() {
    const p = this.player;
    if (!p || p.dashTimer > 0) return;
    let dx = 0;
    let dy = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) dy -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) dy += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dx += 1;
    if (this.touchMove.active) {
      dx = this.touchMove.x;
      dy = this.touchMove.y;
    }
    if (dx === 0 && dy === 0) {
      dx = Math.cos(p.angle);
      dy = Math.sin(p.angle);
    }
    const d = norm(dx, dy);
    p.dashDir = d;
    p.dashLeft = p.dashDist;
    p.dashTimer = p.dashCd;
    p.invuln = Math.max(p.invuln, 0.28);
    this.burst(p.x, p.y, '#9aa89a', 12, 140);
  }

  trySpin() {
    const p = this.player;
    if (!p || p.spinTimer > 0) return;
    p.spinTimer = p.spinCd;
    p.spinFlash = 0.28;
    this.slashArc(p.x, p.y, 0, p.spinRange, Math.PI * 2, p.spinDmg, true);
    this.burst(p.x, p.y, '#cfc7a8', 22, 180);
    this.shake = Math.max(this.shake, 6);
  }

  slashArc(x, y, angle, range, arc, dmg, full) {
    for (const e of this.enemies) {
      const dx = e.x - x;
      const dy = e.y - y;
      const dist = Math.hypot(dx, dy);
      if (dist > range + e.radius) continue;
      if (!full) {
        const a = Math.atan2(dy, dx);
        let diff = Math.abs(Math.atan2(Math.sin(a - angle), Math.cos(a - angle)));
        if (diff > arc) continue;
      }
      this.hurtEnemy(e, dmg, Math.atan2(dy, dx));
    }
  }

  hurtEnemy(e, dmg, knockAngle) {
    if (e.dead) return;
    e.hp -= dmg;
    e.hitFlash = 0.12;
    e.x += Math.cos(knockAngle) * 10;
    e.y += Math.sin(knockAngle) * 10;
    this.float(e.x, e.y - 18, `${Math.floor(dmg)}`, '#f2efe6');
    this.burst(e.x, e.y, '#8b1e18', 5, 70);
    this.combo += 1;
    this.comboTimer = 1.6;
    if (e.hp <= 0) this.killEnemy(e);
  }

  killEnemy(e) {
    if (e.dead) return;
    e.dead = true;
    this.kills += 1;
    this.tide += 1;
    this.orbs.push({
      x: e.x,
      y: e.y,
      r: e.kind === 'boss' ? 10 : 5,
      xp: e.xp,
      vx: rand(-30, 30),
      vy: rand(-30, 30),
    });
    this.burst(e.x, e.y, e.kind === 'boss' ? '#b42318' : '#2f3b36', e.kind === 'boss' ? 36 : 14, 200);
    if (e.kind === 'boss') {
      this.bossAlive = false;
      this.float(e.x, e.y - 40, '潮破', '#d4a017');
    }
    if (this.tide >= this.tideMax) this.advanceWave();
  }

  advanceWave() {
    this.wave += 1;
    this.tide = 0;
    this.tideMax = waveQuota(this.wave);
    this.float(this.player.x, this.player.y - 50, `第${this.toCN(this.wave)}波`, '#e8ebe4');
    if (this.wave % 5 === 0) this.spawnEnemy('boss');
  }

  toCN(n) {
    const map = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];
    return map[n] || String(n);
  }

  spawnEnemy(kind = 'grunt') {
    if (kind === 'boss' && this.bossAlive) return;
    const edge = Math.floor(Math.random() * 4);
    let x = 0;
    let y = 0;
    const pad = 40;
    if (edge === 0) {
      x = rand(pad, WORLD.w - pad);
      y = pad;
    } else if (edge === 1) {
      x = rand(pad, WORLD.w - pad);
      y = WORLD.h - pad;
    } else if (edge === 2) {
      x = pad;
      y = rand(pad, WORLD.h - pad);
    } else {
      x = WORLD.w - pad;
      y = rand(pad, WORLD.h - pad);
    }
    const roll = Math.random();
    const actual = kind === 'boss' ? 'boss' : roll < 0.22 ? 'runner' : 'grunt';
    const s = enemyStats(this.wave, actual);
    this.enemies.push({
      x,
      y,
      kind: actual,
      hp: s.hp,
      maxHp: s.hp,
      speed: s.speed,
      radius: s.radius,
      dmg: s.dmg,
      xp: s.xp,
      color: s.color,
      hitFlash: 0,
      dead: false,
    });
    if (actual === 'boss') this.bossAlive = true;
  }

  gainXp(amount) {
    const p = this.player;
    p.xp += amount;
    while (p.xp >= p.xpNeed) {
      p.xp -= p.xpNeed;
      p.level += 1;
      p.xpNeed = xpToLevel(p.level);
      this.openUpgrades();
      break;
    }
  }

  openUpgrades() {
    this.choosing = true;
    const cards = pickN(UPGRADE_POOL, 3);
    this.ui.showUpgrades(cards, (card) => {
      card.apply(this.player);
      this.choosing = false;
      this.ui.hideUpgrades();
      this.burst(this.player.x, this.player.y, '#3d7a6a', 18, 160);
    });
  }

  hurtPlayer(amount) {
    const p = this.player;
    if (p.invuln > 0 || p.dashLeft > 0) return;
    p.hp -= amount;
    p.invuln = 0.55;
    this.shake = Math.max(this.shake, 8);
    this.float(p.x, p.y - 24, `-${Math.floor(amount)}`, '#c43b2e');
    this.combo = 0;
    if (p.hp <= 0) {
      if (this.lives > 0) {
        this.lives -= 1;
        p.hp = p.maxHp * 0.6;
        p.invuln = 1.4;
        this.float(p.x, p.y - 48, '复苏', '#e8ebe4');
      } else {
        this.gameOver(false);
      }
    }
  }

  gameOver(won) {
    this.running = false;
    this.mode = 'over';
    const best = Number(localStorage.getItem(STORAGE_KEY) || 0);
    const record = Math.max(best, this.kills);
    localStorage.setItem(STORAGE_KEY, String(record));
    this.ui.showOver({
      won,
      kills: this.kills,
      wave: this.wave,
      time: formatTime(this.time),
      best: record,
    });
  }

  burst(x, y, color, n, speed) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2);
      const s = rand(speed * 0.2, speed);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: rand(0.25, 0.7),
        max: 0.7,
        r: rand(1.5, 4),
        color,
      });
    }
  }

  float(x, y, text, color) {
    this.floaters.push({ x, y, text, color, life: 0.8 });
  }

  update(dt) {
    if (!this.running || this.paused || this.choosing || this.mode !== 'play') return;
    const p = this.player;
    this.time += dt;
    this.comboTimer -= dt;
    if (this.comboTimer <= 0) this.combo = 0;
    p.slashTimer = Math.max(0, p.slashTimer - dt);
    p.dashTimer = Math.max(0, p.dashTimer - dt);
    p.spinTimer = Math.max(0, p.spinTimer - dt);
    p.invuln = Math.max(0, p.invuln - dt);
    p.spinFlash = Math.max(0, p.spinFlash - dt);
    this.shake = Math.max(0, this.shake - dt * 20);

    let mx = 0;
    let my = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) my -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) my += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
    if (this.touchMove.active) {
      mx = this.touchMove.x;
      my = this.touchMove.y;
    }

    if (p.dashLeft > 0) {
      const step = Math.min(p.dashLeft, 780 * dt);
      p.x += p.dashDir.x * step;
      p.y += p.dashDir.y * step;
      p.dashLeft -= step;
      this.particles.push({
        x: p.x,
        y: p.y,
        vx: 0,
        vy: 0,
        life: 0.25,
        max: 0.25,
        r: 10,
        color: 'rgba(200,210,200,0.2)',
      });
    } else if (mx || my) {
      const d = norm(mx, my);
      p.x += d.x * p.speed * dt;
      p.y += d.y * p.speed * dt;
      if (!this.mouse.down) p.angle = Math.atan2(d.y, d.x);
    }

    p.x = clamp(p.x, 30, WORLD.w - 30);
    p.y = clamp(p.y, 30, WORLD.h - 30);

    if (this.mouse.down) {
      p.facingMouse = true;
      p.angle = Math.atan2(this.mouse.worldY - p.y, this.mouse.worldX - p.x);
      if (p.slashTimer <= 0) this.trySlash();
    } else {
      p.facingMouse = false;
    }

    const spawnRate = 0.55 + this.wave * 0.08;
    this.spawnAcc += dt * spawnRate;
    const cap = 28 + this.wave * 5;
    while (this.spawnAcc >= 1 && this.enemies.length < cap) {
      this.spawnAcc -= 1;
      this.spawnEnemy();
    }

    for (const e of this.enemies) {
      if (e.dead) continue;
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      const d = norm(p.x - e.x, p.y - e.y);
      e.x += d.x * e.speed * dt;
      e.y += d.y * e.speed * dt;
      const dist = Math.hypot(p.x - e.x, p.y - e.y);
      if (dist < p.radius + e.radius - 2) this.hurtPlayer(e.dmg);
    }
    this.enemies = this.enemies.filter((e) => !e.dead);

    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      const dx = p.x - o.x;
      const dy = p.y - o.y;
      const dist = Math.hypot(dx, dy);
      if (dist < p.magnet) {
        const pull = norm(dx, dy);
        o.vx += pull.x * 520 * dt;
        o.vy += pull.y * 520 * dt;
      }
      o.vx *= 0.96;
      o.vy *= 0.96;
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      if (dist < p.radius + o.r + 6) {
        this.gainXp(o.xp);
        this.orbs.splice(i, 1);
      }
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      let hit = false;
      for (const e of this.enemies) {
        if (Math.hypot(e.x - pr.x, e.y - pr.y) < e.radius + pr.r) {
          this.hurtEnemy(e, pr.dmg, Math.atan2(pr.vy, pr.vx));
          hit = true;
          break;
        }
      }
      if (hit || pr.life <= 0) this.projectiles.splice(i, 1);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.96;
      pt.vy *= 0.96;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.life -= dt;
      f.y -= 28 * dt;
      if (f.life <= 0) this.floaters.splice(i, 1);
    }

    this.cam.x += (p.x - this.viewW / 2 - this.cam.x) * Math.min(1, dt * 6);
    this.cam.y += (p.y - this.viewH / 2 - this.cam.y) * Math.min(1, dt * 6);
    this.cam.x = clamp(this.cam.x, 0, Math.max(0, WORLD.w - this.viewW));
    this.cam.y = clamp(this.cam.y, 0, Math.max(0, WORLD.h - this.viewH));

    this.mouse.worldX = this.mouse.x / this.dpr + this.cam.x;
    this.mouse.worldY = this.mouse.y / this.dpr + this.cam.y;

    this.ui.refresh(this.snapshot());
  }

  drawTitleBackdrop() {
    // kept warm for first frames before start
  }

  drawWorld() {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.viewW, this.viewH);

    if (this.mode === 'title') {
      this.paintAtmosphere();
      return;
    }

    const sx = this.shake ? rand(-this.shake, this.shake) : 0;
    const sy = this.shake ? rand(-this.shake, this.shake) : 0;
    ctx.save();
    ctx.translate(-this.cam.x + sx, -this.cam.y + sy);

    this.paintGround(ctx);
    this.paintDecor(ctx);

    for (const o of this.orbs) {
      ctx.beginPath();
      ctx.fillStyle = '#7eb7a4';
      ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const pr of this.projectiles) {
      ctx.beginPath();
      ctx.fillStyle = '#c5d6b8';
      ctx.arc(pr.x, pr.y, pr.r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const e of this.enemies) {
      this.drawEnemy(ctx, e);
    }

    this.drawPlayer(ctx, this.player);

    for (const pt of this.particles) {
      ctx.globalAlpha = clamp(pt.life / pt.max, 0, 1);
      ctx.beginPath();
      ctx.fillStyle = pt.color;
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    for (const f of this.floaters) {
      ctx.globalAlpha = clamp(f.life / 0.8, 0, 1);
      ctx.fillStyle = f.color;
      ctx.font = '700 16px "Noto Serif SC", serif';
      ctx.textAlign = 'center';
      ctx.fillText(f.text, f.x, f.y);
      ctx.globalAlpha = 1;
    }

    ctx.restore();

    // vignette
    const g = ctx.createRadialGradient(
      this.viewW / 2,
      this.viewH / 2,
      Math.min(this.viewW, this.viewH) * 0.25,
      this.viewW / 2,
      this.viewH / 2,
      Math.max(this.viewW, this.viewH) * 0.72
    );
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.35)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, this.viewW, this.viewH);
  }

  paintAtmosphere() {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.viewW, this.viewH);
    const g = ctx.createLinearGradient(0, 0, this.viewW, this.viewH);
    g.addColorStop(0, '#0d1613');
    g.addColorStop(1, '#101816');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, this.viewW, this.viewH);
  }

  paintGround(ctx) {
    const g = ctx.createRadialGradient(WORLD.w * 0.55, WORLD.h * 0.35, 80, WORLD.w * 0.5, WORLD.h * 0.45, 900);
    g.addColorStop(0, '#1a2420');
    g.addColorStop(0.45, '#121a17');
    g.addColorStop(1, '#0b1210');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, WORLD.w, WORLD.h);

    // soft moon wash in sky area
    const moon = ctx.createRadialGradient(WORLD.w * 0.72, WORLD.h * 0.18, 20, WORLD.w * 0.72, WORLD.h * 0.18, 260);
    moon.addColorStop(0, 'rgba(232, 220, 180, 0.16)');
    moon.addColorStop(1, 'rgba(232, 220, 180, 0)');
    ctx.fillStyle = moon;
    ctx.fillRect(0, 0, WORLD.w, WORLD.h * 0.55);

    ctx.strokeStyle = 'rgba(232,235,228,0.035)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= WORLD.w; x += 80) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, WORLD.h);
      ctx.stroke();
    }
    for (let y = 0; y <= WORLD.h; y += 80) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(WORLD.w, y);
      ctx.stroke();
    }

    // stone courtyard patch
    ctx.fillStyle = 'rgba(70, 82, 74, 0.22)';
    ctx.fillRect(WORLD.w * 0.35, WORLD.h * 0.3, WORLD.w * 0.3, WORLD.h * 0.4);
    ctx.strokeStyle = 'rgba(200,210,200,0.1)';
    ctx.strokeRect(WORLD.w * 0.35, WORLD.h * 0.3, WORLD.w * 0.3, WORLD.h * 0.4);

    // ink blot accents
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(WORLD.w * 0.22, WORLD.h * 0.7, 120, 40, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(WORLD.w * 0.78, WORLD.h * 0.62, 90, 28, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  paintDecor(ctx) {
    // gate silhouette
    ctx.fillStyle = '#1b2420';
    ctx.fillRect(WORLD.w * 0.46, 80, 40, 180);
    ctx.fillRect(WORLD.w * 0.52, 80, 40, 180);
    ctx.fillRect(WORLD.w * 0.44, 60, 200, 28);

    // shrine
    ctx.fillStyle = '#24302b';
    ctx.fillRect(WORLD.w * 0.18, WORLD.h * 0.55, 50, 40);
    ctx.fillStyle = '#b42318';
    for (let i = 0; i < 3; i++) {
      ctx.fillRect(WORLD.w * 0.19 + i * 14, WORLD.h * 0.52, 6, 16);
    }

    // bamboo hints
    ctx.strokeStyle = 'rgba(70,90,78,0.55)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 10; i++) {
      const x = 120 + i * 38;
      ctx.beginPath();
      ctx.moveTo(x, WORLD.h - 40);
      ctx.quadraticCurveTo(x + 10, WORLD.h - 160, x - 6, WORLD.h - 260);
      ctx.stroke();
    }
  }

  drawPlayer(ctx, p) {
    if (!p) return;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);

    if (p.spinFlash > 0) {
      ctx.beginPath();
      ctx.strokeStyle = `rgba(220,210,180,${p.spinFlash * 2})`;
      ctx.lineWidth = 3;
      ctx.arc(0, 0, p.spinRange, 0, Math.PI * 2);
      ctx.stroke();
    }

    // slash telegraph
    if (p.slashTimer > p.slashCd * 0.55) {
      ctx.beginPath();
      ctx.fillStyle = 'rgba(180,35,24,0.18)';
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, p.slashRange, -p.slashArc, p.slashArc);
      ctx.closePath();
      ctx.fill();
    }

    ctx.globalAlpha = p.invuln > 0 ? 0.55 + Math.sin(this.time * 30) * 0.2 : 1;

    // body
    ctx.fillStyle = '#e8ebe4';
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1a2420';
    ctx.fillRect(-10, -2, 20, 14);

    // hat
    ctx.fillStyle = '#2c3832';
    ctx.beginPath();
    ctx.moveTo(-16, -8);
    ctx.lineTo(16, -8);
    ctx.lineTo(0, -18);
    ctx.closePath();
    ctx.fill();

    // sword
    ctx.strokeStyle = '#d7d0bc';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(36, 0);
    ctx.stroke();
    ctx.strokeStyle = '#8a8373';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(14, 0);
    ctx.stroke();

    ctx.restore();
  }

  drawEnemy(ctx, e) {
    ctx.save();
    ctx.translate(e.x, e.y);
    const flash = e.hitFlash > 0;
    if (e.kind === 'boss') {
      ctx.fillStyle = flash ? '#f0d8d4' : e.color;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d4a017';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(-28, -e.radius - 14, 56, 5);
      ctx.fillStyle = '#c43b2e';
      ctx.fillRect(-28, -e.radius - 14, 56 * (e.hp / e.maxHp), 5);
    } else if (e.kind === 'runner') {
      ctx.fillStyle = flash ? '#dfe6e1' : e.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, e.radius * 0.8, e.radius, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b42318';
      ctx.fillRect(-2, -e.radius - 6, 4, 10);
    } else {
      ctx.fillStyle = flash ? '#efeae2' : e.color;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b42318';
      ctx.beginPath();
      ctx.moveTo(-6, -e.radius);
      ctx.lineTo(6, -e.radius);
      ctx.lineTo(0, -e.radius - 12);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  loop(ts) {
    const dt = Math.min(0.033, (ts - this.last) / 1000 || 0.016);
    this.last = ts;
    this.update(dt);
    this.drawWorld();
    requestAnimationFrame(this.loop);
  }
}

export function getBestKills() {
  return Number(localStorage.getItem(STORAGE_KEY) || 0);
}
