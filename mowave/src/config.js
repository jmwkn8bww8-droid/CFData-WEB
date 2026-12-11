export const TIERS = ['一重', '二重', '三重', '四重', '五重', '六重', '七重', '八重', '九重', '圆满'];

export const UPGRADE_POOL = [
  {
    id: 'swift',
    kind: '剑法',
    name: '疾剑',
    desc: '斩击间隔缩短，挥剑更迅。',
    apply: (p) => {
      p.slashCd = Math.max(0.16, p.slashCd * 0.85);
    },
  },
  {
    id: 'reach',
    kind: '剑法',
    name: '延锋',
    desc: '剑势延展，攻击距离与扇面扩大。',
    apply: (p) => {
      p.slashRange += 18;
      p.slashArc += 0.12;
    },
  },
  {
    id: 'edge',
    kind: '剑法',
    name: '敛锋',
    desc: '斩击伤害提升。',
    apply: (p) => {
      p.slashDmg += 6;
    },
  },
  {
    id: 'spin',
    kind: '回风',
    name: '回澜',
    desc: '回风斩范围与伤害增强。',
    apply: (p) => {
      p.spinRange += 22;
      p.spinDmg += 8;
      p.spinCd = Math.max(2.4, p.spinCd * 0.9);
    },
  },
  {
    id: 'shadow',
    kind: '身法',
    name: '踏影',
    desc: '踏影步冷却缩短，位移更远。',
    apply: (p) => {
      p.dashCd = Math.max(1.1, p.dashCd * 0.82);
      p.dashDist += 28;
    },
  },
  {
    id: 'vital',
    kind: '内息',
    name: '凝露',
    desc: '最大气血提高，并回复少量气血。',
    apply: (p) => {
      p.maxHp += 25;
      p.hp = Math.min(p.maxHp, p.hp + 25);
    },
  },
  {
    id: 'magnet',
    kind: '内息',
    name: '聚气',
    desc: '修为吸取半径扩大。',
    apply: (p) => {
      p.magnet += 40;
    },
  },
  {
    id: 'tempo',
    kind: '身法',
    name: '流步',
    desc: '移动速度提升。',
    apply: (p) => {
      p.speed += 28;
    },
  },
  {
    id: 'thorn',
    kind: '剑气',
    name: '飞叶',
    desc: '斩击时额外射出一道飞叶剑气。',
    apply: (p) => {
      p.leafCount += 1;
    },
  },
];

export function xpToLevel(level) {
  return Math.floor(40 + level * 28 + level * level * 4);
}

export function waveQuota(wave) {
  return 10 + wave * 4;
}

export function enemyStats(wave, kind) {
  const scale = 1 + (wave - 1) * 0.18;
  if (kind === 'boss') {
    return {
      hp: 220 * scale,
      speed: 78,
      radius: 28,
      dmg: 18,
      xp: 40,
      color: '#8b1e18',
    };
  }
  if (kind === 'runner') {
    return {
      hp: 18 * scale,
      speed: 145 + wave * 4,
      radius: 11,
      dmg: 8,
      xp: 4,
      color: '#5d6f63',
    };
  }
  return {
    hp: 28 * scale,
    speed: 95 + wave * 3,
    radius: 14,
    dmg: 10,
    xp: 6,
    color: '#2a3330',
  };
}
