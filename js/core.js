/* 余烬回廊 — 核心数据 / 工具 / 音效 / 粒子 / 局外存档 */
(function () {
  'use strict';
  const AE = (window.AE = window.AE || {});

  AE.PX = 50; // 50px = 1m（与策划案单位对齐）
  AE.W = 960;
  AE.H = 540;

  AE.TUNE = {
    moveSpeed: 260,          // 5.2 m/s
    accel: 2100,             // 42 m/s²
    decel: 2900,             // 58 m/s²
    reverseDecel: 3500,      // 70 m/s²
    dashDistance: 350,       // 7.0 m
    dashTime: 0.20,
    dashIFrame: 0.16,
    dashCooldown: 1.2,
    dashBuffer: 0.15,
    playerRadius: 11,
    attackRange: 92,
    attackArc: 100,
    comboWindow: 0.9,
    hitstopLight: 35,
    hitstopHeavy: 60,
    hitstopCrit: 70,
    hitstopKill: 80,
    hitstopUlt: 100,
    shakeMaxMs: 150,
    flashMaxMs: 80
  };

  AE.COL = {
    bg: 0x0b0908,
    floor: 0x2b2520,
    floorLine: 0x2e2722,
    wall: 0x3a3029,
    wallDark: 0x241d18,
    player: 0x9fe8ff,
    playerDark: 0x2b6f7d,
    enemy: 0xff3b4e,
    enemyDark: 0x8e1b2a,
    amber: 0xffc24a,
    amberDark: 0x1a1208,
    ice: 0x57c8ff,
    fire: 0xff5a1f,
    fireLight: 0xffb03a,
    poison: 0x8fe04a,
    lightning: 0xb98cff,
    void: 0x7a3cff,
    heal: 0x57ffb0,
    gold: 0xffd86b,
    ink: 0x1d1a17,
    bone: 0xc9b08a
  };

  AE.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  AE.lerp = (a, b, t) => a + (b - a) * t;
  AE.dist2 = (ax, ay, bx, by) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);
  AE.dist = (ax, ay, bx, by) => Math.sqrt(AE.dist2(ax, ay, bx, by));
  AE.pick = (arr) => arr[(Math.random() * arr.length) | 0];
  AE.shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  AE.angleDiff = (a, b) => {
    let d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  };
  AE.randRange = (a, b) => a + Math.random() * (b - a);
  AE.fmt = (n) => Math.round(n).toString();

  /* ---------------- 局外成长（≤18% 强度预算） ---------------- */
  AE.META_DEF = [
    { id: 'hp', name: '余烬之躯', desc: '最大生命 +8（+8%）', cost: 60, power: 8 },
    { id: 'fervor', name: '薪火相传', desc: '开局战意 +30', cost: 100, power: 2 },
    { id: 'dash', name: '灰烬步法', desc: '冲刺冷却 -8%', cost: 140, power: 5 },
    { id: 'reroll', name: '低语重掷', desc: '每局重掷次数 +1', cost: 180, power: 3 }
  ];

  AE.Meta = {
    data: { embers: 0, unlocked: {}, best: 0, runs: 0 },
    load() {
      try {
        const raw = localStorage.getItem('emberhalls.meta.v1');
        if (raw) this.data = Object.assign(this.data, JSON.parse(raw));
      } catch (e) { /* 忽略损坏存档 */ }
      return this.data;
    },
    save() {
      try { localStorage.setItem('emberhalls.meta.v1', JSON.stringify(this.data)); } catch (e) {}
    },
    addEmbers(n) {
      this.data.embers = Math.max(0, this.data.embers + n);
      this.data.runs = (this.data.runs || 0) + 1;
      this.save();
    },
    buy(id) {
      const def = AE.META_DEF.find((d) => d.id === id);
      if (!def || this.data.unlocked[id] || this.data.embers < def.cost) return false;
      this.data.embers -= def.cost;
      this.data.unlocked[id] = true;
      this.save();
      return true;
    },
    has(id) { return !!this.data.unlocked[id]; }
  };
  AE.Meta.load();

  /* ---------------- 音效（WebAudio 合成，无外部资源） ---------------- */
  AE.Sfx = {
    ctx: null,
    master: null,
    muted: false,
    ensure() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume();
        return true;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.22;
      this.master.connect(this.ctx.destination);
      return true;
    },
    noiseBuffer(dur) {
      const n = Math.floor(this.ctx.sampleRate * dur);
      const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      return buf;
    },
    tone(freq, dur, type, vol, slideTo, delay) {
      if (!this.ensure() || this.muted) return;
      const t0 = this.ctx.currentTime + (delay || 0);
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.3, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(this.master);
      o.start(t0); o.stop(t0 + dur + 0.02);
    },
    noise(dur, vol, hp, lp) {
      if (!this.ensure() || this.muted) return;
      const t0 = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer(dur);
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = hp || 1200;
      f.Q.value = lp || 0.8;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol || 0.2, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(t0);
    },
    play(name) {
      switch (name) {
        case 'slash': this.noise(0.12, 0.28, 2600, 0.7); this.tone(220, 0.08, 'triangle', 0.1, 120); break;
        case 'hit': this.tone(120, 0.09, 'square', 0.22, 60); this.noise(0.06, 0.2, 800, 1.2); break;
        case 'crit': this.tone(880, 0.1, 'triangle', 0.18, 320); this.noise(0.08, 0.25, 3200, 2); break;
        case 'dash': this.noise(0.2, 0.22, 600, 0.6); this.tone(140, 0.16, 'sine', 0.12, 60); break;
        case 'fire': this.noise(0.25, 0.18, 300, 0.5); break;
        case 'ice': this.tone(1200, 0.16, 'sine', 0.12, 1800); this.noise(0.12, 0.14, 4200, 2); break;
        case 'lightning': this.noise(0.14, 0.25, 4800, 2.5); this.tone(300, 0.1, 'sawtooth', 0.08, 90); break;
        case 'pickup': this.tone(660, 0.08, 'sine', 0.16); this.tone(990, 0.12, 'sine', 0.14, 0, 0.06); break;
        case 'hurt': this.tone(160, 0.18, 'sawtooth', 0.2, 70); break;
        case 'heal': this.tone(520, 0.16, 'sine', 0.16, 780); break;
        case 'choose': this.tone(523, 0.1, 'triangle', 0.18); this.tone(784, 0.18, 'triangle', 0.16, 0, 0.1); break;
        case 'boss': this.tone(58, 0.9, 'sine', 0.3, 40); this.noise(0.8, 0.16, 180, 0.5); break;
        case 'death': this.tone(300, 0.9, 'sine', 0.2, 50); this.noise(0.6, 0.18, 500, 0.4); break;
        case 'win': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.5, 'triangle', 0.15, 0, i * 0.12)); break;
        case 'ult': this.tone(90, 0.5, 'sawtooth', 0.22, 40); this.noise(0.45, 0.3, 900, 0.7); break;
      }
    }
  };

  /* ---------------- 粒子池（硬上限，低配安全） ---------------- */
  AE.Sparks = class Sparks {
    constructor(scene, max) {
      this.scene = scene;
      this.max = max || 700;
      this.pool = [];
      for (let i = 0; i < this.max; i++) {
        const s = scene.add.image(0, 0, 'spark').setActive(false).setVisible(false).setDepth(30);
        s.setBlendMode(Phaser.BlendModes.ADD);
        s._vx = 0; s._vy = 0; s._life = 0; s._maxLife = 1; s._grav = 0; s._drag = 1;
        this.pool.push(s);
      }
      this.cursor = 0;
    }
    emit(x, y, opts) {
      const o = opts || {};
      const count = Math.min(o.count || 6, 120);
      const color = o.color == null ? 0xffc24a : o.color;
      const speed = o.speed == null ? 120 : o.speed;
      const life = o.life == null ? 0.5 : o.life;
      const angle = o.angle == null ? 0 : o.angle;
      const spread = o.spread == null ? Math.PI * 2 : o.spread;
      const size = o.size == null ? 3 : o.size;
      for (let i = 0; i < count; i++) {
        let s = null;
        for (let k = 0; k < this.max; k++) {
          const c = this.pool[(this.cursor + k) % this.max];
          if (!c.active) { s = c; this.cursor = (this.cursor + k + 1) % this.max; break; }
        }
        if (!s) return;
        const a = angle + (Math.random() - 0.5) * spread;
        const sp = speed * (0.35 + Math.random() * 0.9);
        s.setPosition(x + (Math.random() - 0.5) * 6, y + (Math.random() - 0.5) * 6);
        s.setActive(true).setVisible(true).setAlpha(1).setTint(color);
        s.setScale((size / 4) * (0.6 + Math.random() * 0.9));
        s._vx = Math.cos(a) * sp;
        s._vy = Math.sin(a) * sp;
        s._maxLife = life * (0.7 + Math.random() * 0.6);
        s._life = s._maxLife;
        s._grav = o.gravity || 0;
        s._drag = o.drag == null ? 2.2 : o.drag;
        s._spin = (Math.random() - 0.5) * 8;
      }
    }
    update(dt) {
      for (let i = 0; i < this.max; i++) {
        const s = this.pool[i];
        if (!s.active) continue;
        s._life -= dt;
        if (s._life <= 0) { s.setActive(false).setVisible(false); continue; }
        const k = Math.exp(-s._drag * dt);
        s._vx *= k; s._vy = s._vy * k + s._grav * dt;
        s.x += s._vx * dt; s.y += s._vy * dt;
        s.rotation += s._spin * dt;
        s.alpha = Math.max(0, s._life / s._maxLife);
      }
    }
    clear() {
      for (let i = 0; i < this.max; i++) this.pool[i].setActive(false).setVisible(false);
    }
  };
})();
