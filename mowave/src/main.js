import { Game, getBestKills } from './game.js';

const $ = (id) => document.getElementById(id);

const els = {
  title: $('title-screen'),
  howto: $('howto-screen'),
  hud: $('hud'),
  touch: $('touch-ui'),
  upgrade: $('upgrade-screen'),
  pause: $('pause-screen'),
  over: $('over-screen'),
  cards: $('upgrade-cards'),
  best: $('best-score'),
  barHp: $('bar-hp'),
  barXp: $('bar-xp'),
  barTide: $('bar-tide'),
  hudHp: $('hud-hp'),
  hudXp: $('hud-xp'),
  hudTier: $('hud-tier'),
  hudLives: $('hud-lives'),
  hudWave: $('hud-wave'),
  hudTimer: $('hud-timer'),
  hudTide: $('hud-tide'),
  hudKills: $('hud-kills'),
  hudCombo: $('hud-combo'),
  cdSlash: $('cd-slash'),
  cdDash: $('cd-dash'),
  cdSpin: $('cd-spin'),
  overTitle: $('over-title'),
  overStats: $('over-stats'),
  stick: $('stick'),
  knob: $('stick-knob'),
};

function waveLabel(n) {
  const map = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二', '十三', '十四', '十五'];
  return `第${map[n] || n}波`;
}

function isTouchPrimary() {
  return window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
}

const ui = {
  setPlay(on) {
    els.title.classList.toggle('hidden', on);
    els.howto.classList.add('hidden');
    els.hud.classList.toggle('hidden', !on);
    els.touch.classList.toggle('hidden', !(on && isTouchPrimary()));
    els.upgrade.classList.add('hidden');
    els.pause.classList.add('hidden');
    els.over.classList.add('hidden');
  },
  showTitle() {
    els.title.classList.remove('hidden');
    els.howto.classList.add('hidden');
    els.hud.classList.add('hidden');
    els.touch.classList.add('hidden');
    els.upgrade.classList.add('hidden');
    els.pause.classList.add('hidden');
    els.over.classList.add('hidden');
    els.best.textContent = `斩敌纪录 · ${getBestKills()}`;
  },
  pause() {
    if (game.mode !== 'play' || game.choosing) return;
    game.setPaused(true);
    els.pause.classList.remove('hidden');
  },
  resume() {
    game.setPaused(false);
    els.pause.classList.add('hidden');
  },
  showUpgrades(cards, onPick) {
    this._upgradeCards = cards;
    this._onPickUpgrade = onPick;
    els.cards.innerHTML = '';
    cards.forEach((card, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'card';
      btn.innerHTML = `<span class="kind">${i + 1} · ${card.kind}</span><h3>${card.name}</h3><p>${card.desc}</p>`;
      btn.addEventListener('click', () => onPick(card));
      els.cards.appendChild(btn);
    });
    els.upgrade.classList.remove('hidden');
  },
  pickUpgrade(index) {
    if (!this._upgradeCards || !this._onPickUpgrade) return;
    const card = this._upgradeCards[index];
    if (card) this._onPickUpgrade(card);
  },
  hideUpgrades() {
    this._upgradeCards = null;
    this._onPickUpgrade = null;
    els.upgrade.classList.add('hidden');
  },
  showOver({ kills, wave, time, best }) {
    els.hud.classList.add('hidden');
    els.touch.classList.add('hidden');
    els.over.classList.remove('hidden');
    els.overTitle.textContent = '潮息';
    els.overStats.textContent = `斩敌 ${kills} · ${waveLabel(wave)} · ${time} · 纪录 ${best}`;
    els.best.textContent = `斩敌纪录 · ${best}`;
  },
  refresh(s) {
    els.barHp.style.transform = `scaleX(${clamp01(s.hp / s.maxHp)})`;
    els.barXp.style.transform = `scaleX(${clamp01(s.xp / s.xpNeed)})`;
    els.barTide.style.transform = `scaleX(${clamp01(s.tide / s.tideMax)})`;
    els.hudHp.textContent = `${s.hp}/${s.maxHp}`;
    els.hudXp.textContent = `${s.xp}/${s.xpNeed}`;
    els.hudTier.textContent = s.tier;
    els.hudLives.textContent = String(s.lives);
    els.hudWave.textContent = waveLabel(s.wave);
    els.hudTimer.textContent = s.time;
    els.hudTide.textContent = `${s.tide}/${s.tideMax}`;
    els.hudKills.textContent = String(s.kills);
    els.hudCombo.textContent = String(s.combo);
    els.cdSlash.style.transform = `scaleY(${clamp01(s.cds.slash)})`;
    els.cdDash.style.transform = `scaleY(${clamp01(s.cds.dash)})`;
    els.cdSpin.style.transform = `scaleY(${clamp01(s.cds.spin)})`;
  },
};

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

const canvas = $('game');
const game = new Game(canvas, ui);

els.best.textContent = `斩敌纪录 · ${getBestKills()}`;

$('btn-start').addEventListener('click', () => game.start());
$('btn-howto').addEventListener('click', () => {
  els.howto.classList.remove('hidden');
});
$('btn-howto-back').addEventListener('click', () => {
  els.howto.classList.add('hidden');
});
$('btn-pause').addEventListener('click', () => ui.pause());
$('btn-resume').addEventListener('click', () => ui.resume());
$('btn-quit').addEventListener('click', () => game.quitToTitle());
$('btn-retry').addEventListener('click', () => game.start());
$('btn-over-home').addEventListener('click', () => game.quitToTitle());

$('touch-slash').addEventListener('click', () => game.trySlash());
$('touch-dash').addEventListener('click', () => game.tryDash());
$('touch-spin').addEventListener('click', () => game.trySpin());

function bindStick() {
  const stick = els.stick;
  const knob = els.knob;
  const max = 38;
  let tracking = false;

  function setFromEvent(e) {
    const rect = stick.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const t = e.touches ? e.touches[0] : e;
    let dx = t.clientX - cx;
    let dy = t.clientY - cy;
    const dist = Math.hypot(dx, dy) || 1;
    const clamped = Math.min(dist, max);
    dx = (dx / dist) * clamped;
    dy = (dy / dist) * clamped;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    game.touchMove.active = clamped > 8;
    game.touchMove.x = dx / max;
    game.touchMove.y = dy / max;
  }

  function end() {
    tracking = false;
    knob.style.transform = 'translate(0, 0)';
    game.touchMove.active = false;
    game.touchMove.x = 0;
    game.touchMove.y = 0;
  }

  stick.addEventListener(
    'pointerdown',
    (e) => {
      tracking = true;
      stick.setPointerCapture(e.pointerId);
      setFromEvent(e);
    },
    { passive: true }
  );
  stick.addEventListener(
    'pointermove',
    (e) => {
      if (!tracking) return;
      setFromEvent(e);
    },
    { passive: true }
  );
  stick.addEventListener('pointerup', end);
  stick.addEventListener('pointercancel', end);
}

bindStick();

window.addEventListener('keydown', (e) => {
  if (e.code === 'Enter' && game.mode === 'title' && els.howto.classList.contains('hidden')) {
    game.start();
  }
});
