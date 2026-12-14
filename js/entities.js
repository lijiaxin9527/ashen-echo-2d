/* 余烬回廊 — 玩家 / 敌人 / Boss */
(function () {
  'use strict';
  const AE = window.AE;
  const T = AE.TUNE;

  /* ============================ 玩家 ============================ */
  AE.Player = class Player extends Phaser.Physics.Arcade.Sprite {
    constructor(scene, x, y) {
      super(scene, x, y, 'player');
      scene.add.existing(this);
      scene.physics.add.existing(this);
      this.setDepth(12);
      this.body.setCircle(11, 3, 5);
      this.body.setCollideWorldBounds(true);

      this.baseMaxHp = 100 + (AE.Meta.has('hp') ? 8 : 0);
      this.maxHp = this.baseMaxHp;
      this.hp = this.maxHp;
      this.fervor = 0;
      this.affixes = new Set();
      this.damageMult = 1;
      this.dashCdMult = AE.Meta.has('dash') ? 0.92 : 1;
      this.dashMax = 1;
      this.fervorMult = 1;

      this.aim = 0;
      this.facing = 0;
      this.dashCharges = this.dashMax;
      this.dashCd = 0;
      this.dashT = 0;
      this.dashDirX = 0;
      this.dashDirY = 0;
      this.invulnT = 0;
      this.hurtT = 0;
      this.attackCd = 0;
      this.combo = 0;
      this.comboT = 0;
      this.swing = null;
      this.skillCd = { q: 0, e: 0, c: 0 };
      this.skillMax = { q: 8, e: 5, c: 6 };
      this.pendingDashBuffer = 0;
      this.shield = 0;
      this.shieldT = 0;
      this.stepT = 0;
      this.moveMag = 0;
      this.recoil = 0;
      this.alpha = 1;
    }

    recompute() {
      const glass = this.affixes.has('glass');
      this.maxHp = this.baseMaxHp * (glass ? 0.75 : 1);
      this.hp = Math.min(this.hp, this.maxHp);
      this.damageMult = 1;
      if (glass) this.damageMult *= 1.35;
      this.dashCdMult = (this.affixes.has('dashCd') ? 0.75 : 1) * (AE.Meta.has('dash') ? 0.92 : 1);
      this.dashMax = 1 + (this.affixes.has('dashCharge') ? 1 : 0);
      this.dashCharges = Math.min(this.dashCharges, this.dashMax);
      this.fervorMult = 1 + (this.affixes.has('fervorOver') ? 0.5 : 0);
    }

    addAffix(id) {
      if (!id || this.affixes.has(id)) return false;
      this.affixes.add(id);
      this.recompute();
      return true;
    }

    get dmgBonus() {
      let m = 1;
      if (this.affixes.has('berserk') && this.hp / this.maxHp < 0.4) m *= 1.25;
      return m;
    }

    heal(n) {
      const before = this.hp;
      this.hp = Math.min(this.maxHp, this.hp + n);
      return this.hp - before;
    }

    gainFervor(n) {
      this.fervor = AE.clamp(this.fervor + n * this.fervorMult, 0, 100);
    }

    moveWith(dx, dy, dt) {
      if (this.dashT > 0) return;
      const body = this.body;
      let tx = 0, ty = 0;
      const mag = Math.hypot(dx, dy);
      this.moveMag = mag;
      if (mag > 0.001) {
        const nx = dx / mag, ny = dy / mag;
        tx = nx * T.moveSpeed;
        ty = ny * T.moveSpeed;
        this.facing = Math.atan2(ny, nx);
      }
      const vx = body.velocity.x, vy = body.velocity.y;
      let rate = T.accel;
      if (mag < 0.001) rate = T.decel;
      else if (vx * tx + vy * ty < 0) rate = T.reverseDecel;
      const dvx = tx - vx, dvy = ty - vy;
      const dlen = Math.hypot(dvx, dvy);
      const maxDv = rate * dt;
      if (dlen <= maxDv) {
        body.setVelocity(tx, ty);
      } else {
        body.setVelocity(vx + (dvx / dlen) * maxDv, vy + (dvy / dlen) * maxDv);
      }
      // 八方向残影步频
      if (mag > 0.9) {
        this.stepT -= dt;
        if (this.stepT <= 0) {
          this.stepT = 0.22;
          this.scene.sparks.emit(this.x, this.y + 10, {
            count: 2, color: 0x5b544b, speed: 20, life: 0.35, size: 2.4, spread: 1
          });
        }
      }
    }

    startDash(dx, dy, offensive) {
      if (this.dashT > 0) return false;
      if (this.dashCharges < 1) return false;
      let nx = dx, ny = dy;
      const m = Math.hypot(nx, ny);
      if (m < 0.01) { nx = Math.cos(this.facing); ny = Math.sin(this.facing); }
      else { nx /= m; ny /= m; }
      this.dashCharges -= 1;
      this.dashCd = T.dashCooldown * this.dashCdMult;
      this.dashT = T.dashTime;
      this.dashDirX = nx; this.dashDirY = ny;
      this.invulnT = Math.max(this.invulnT, T.dashIFrame);
      this.body.setVelocity((nx * T.dashDistance) / T.dashTime, (ny * T.dashDistance) / T.dashTime);
      this.scene.onPlayerDash(this, nx, ny, !!offensive);
      return true;
    }

    tryAttack(aim) {
      if (this.attackCd > 0 || this.dashT > 0) return null;
      const now = this.scene.time.now;
      if (now > (this.comboUntil || 0)) this.combo = 0;
      this.combo = (this.combo % 3) + 1;
      this.comboUntil = now + T.comboWindow * 1000;
      this.attackCd = this.combo === 3 ? 0.42 : 0.30;
      const isHeavy = this.combo === 3;
      this.swing = {
        t: 0,
        hitAt: isHeavy ? 0.12 : 0.08,
        done: false,
        arc: isHeavy ? 130 : T.attackArc,
        range: isHeavy ? T.attackRange + 14 : T.attackRange,
        dmg: isHeavy ? 26 : this.combo === 2 ? 16 : 14,
        heavy: isHeavy,
        dir: aim
      };
      this.facing = aim;
      this.scene.onPlayerSwing(this, isHeavy);
      return this.swing;
    }

    takeDamage(n) {
      if (this.invulnT > 0 || this.hp <= 0) return false;
      if (this.shield > 0) {
        const absorb = Math.min(this.shield, n);
        this.shield -= absorb;
        n -= absorb;
        this.scene.sparks.emit(this.x, this.y, { count: 8, color: 0x57ffb0, speed: 150, life: 0.3, size: 2.4 });
        if (n <= 0) { this.invulnT = 0.25; this.scene.floatText(this.x, this.y - 26, '格挡', 0x57ffb0, 11); return true; }
      }
      this.hp -= n;
      this.invulnT = 0.7;
      this.hurtT = 0.18;
      this.scene.onPlayerHurt(n);
      if (this.hp <= 0) {
        this.hp = 0;
        this.scene.onPlayerDeath();
      }
      return true;
    }

    tick(dt) {
      if (this.dashCd > 0) {
        this.dashCd -= dt;
        if (this.dashCd <= 0) {
          this.dashCd = 0;
          this.dashCharges = Math.min(this.dashMax, this.dashCharges + 1);
        }
      }
      if (this.dashT > 0) {
        this.dashT -= dt;
        if (this.dashT <= 0) {
          this.dashT = 0;
          const m = Math.hypot(this.body.velocity.x, this.body.velocity.y) || 1;
          this.body.setVelocity((this.body.velocity.x / m) * T.moveSpeed * 0.8, (this.body.velocity.y / m) * T.moveSpeed * 0.8);
        } else {
          this.scene.spawnAfterimage(this.x, this.y);
        }
      }
      if (this.invulnT > 0) this.invulnT -= dt;
      if (this.shieldT > 0) { this.shieldT -= dt; if (this.shieldT <= 0) this.shield = 0; }
      if (this.hurtT > 0) this.hurtT -= dt;
      if (this.attackCd > 0) this.attackCd -= dt;
      for (const k of ['q', 'e', 'c']) if (this.skillCd[k] > 0) this.skillCd[k] -= dt;
      if (this.swing) {
        this.swing.t += dt;
        if (!this.swing.done && this.swing.t >= this.swing.hitAt) {
          this.swing.done = true;
          this.scene.resolveSwing(this, this.swing);
        }
        if (this.swing.t > 0.45) this.swing = null;
      }
      // 受击闪烁（≤80ms，仅角色；不使用全屏闪白）
      if (this.hurtT > 0) {
        this.setTint(0xff6b6b).setTintMode(Phaser.TintModes.FILL);
      } else {
        this.clearTint();
        this.setTintMode(Phaser.TintModes.MULTIPLY);
      }
      // 步行摆动
      const sp = Math.hypot(this.body.velocity.x, this.body.velocity.y);
      const bob = sp > 20 ? Math.sin(this.scene.time.now / 90) * 0.04 : 0;
      this.setScale(1 + bob, 1 - bob);
    }
  };

  /* ============================ 敌人 ============================ */
  const ENEMY_DEF = {
    husk:    { hp: 55,  speed: 92,  dmg: 8,  r: 12, xp: 2, color: 0xff6b5a, name: '烬尸' },
    archer:  { hp: 60,  speed: 70,  dmg: 9,  r: 12, xp: 2, color: 0xd06bff, name: '钟摆侍从' },
    bomber:  { hp: 46,  speed: 112, dmg: 20, r: 12, xp: 2, color: 0xffb03a, name: '无面信徒' },
    brute:   { hp: 190, speed: 56,  dmg: 18, r: 20, xp: 4, color: 0xff3b4e, name: '铁面修道士' },
    summoner:{ hp: 100, speed: 62,  dmg: 8,  r: 14, xp: 3, color: 0x8fe04a, name: '星触幼体' }
  };
  AE.ENEMY_DEF = ENEMY_DEF;

  AE.Enemy = class Enemy extends Phaser.Physics.Arcade.Sprite {
    constructor(scene, x, y, type, opts) {
      const def = ENEMY_DEF[type];
      super(scene, x, y, 'enemy_' + type);
      scene.add.existing(this);
      scene.physics.add.existing(this);
      const o = opts || {};
      this.type = type;
      this.def = def;
      this.maxHp = def.hp * (o.hpMult || 1);
      this.hp = this.maxHp;
      this.speed = def.speed * (o.speedMult || 1);
      this.dmg = def.dmg * (o.dmgMult || 1);
      this.radius = def.r;
      this.elite = !!o.elite;
      if (this.elite) {
        this.maxHp *= 2.3; this.hp = this.maxHp;
        this.speed *= 1.06; this.dmg *= 1.15;
        this.setScale(1.35);
        this.setTint(0xffd86b);
      }
      this.setDepth(11);
      this.body.setCircle(this.radius, this.width / 2 - this.radius, this.height / 2 - this.radius);
      this.state = 'idle';
      this.stateT = 0;
      this.atkCd = AE.randRange(0.6, 1.6);
      this.tele = null;
      this.slowT = 0;
      this.burn = null;
      this.flashT = 0;
      this.knockT = 0;
      this.dead = false;
      this.thorns = this.elite && o.thorns;
      this.sumT = 0;
      this.fuse = 0;
      this.phase = 1;
      this.invuln = false;
      this.isBoss = false;
    }

    get alive() { return !this.dead && this.hp > 0; }

    hurt(n, opts) {
      if (this.dead || this.invuln) return 0;
      const o = opts || {};
      let dmg = n;
      this.hp -= dmg;
      this.flashT = 0.06;
      this.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
      if (o.knockback && this.type !== 'brute') {
        const a = o.knockAngle == null ? 0 : o.knockAngle;
        this.body.velocity.x += Math.cos(a) * o.knockback;
        this.body.velocity.y += Math.sin(a) * o.knockback;
        this.knockT = 0.12;
      }
      if (this.hp <= 0) { this.die(); return dmg; }
      return dmg;
    }

    die() {
      if (this.dead) return;
      this.dead = true;
      this.scene.onEnemyDeath(this);
      this.scene.sparks.emit(this.x, this.y, {
        count: this.isBoss ? 90 : 16, color: this.isBoss ? 0xffc24a : 0xff5a4f,
        speed: this.isBoss ? 320 : 170, life: this.isBoss ? 0.9 : 0.5, size: this.isBoss ? 5 : 3.4
      });
      this.destroy();
    }

    tickStatus(dt) {
      if (this.flashT > 0) {
        this.flashT -= dt;
        if (this.flashT <= 0) {
          this.setTintMode(Phaser.TintModes.MULTIPLY);
          if (this.elite) this.setTint(0xffd86b); else this.clearTint();
        }
      }
      if (this.slowT > 0) this.slowT -= dt;
      if (this.burn) {
        this.burn.t -= dt;
        this.burn.tick -= dt;
        if (this.burn.tick <= 0) {
          this.burn.tick = 0.5;
          this.hurt(this.burn.dps * 0.5, { silent: true });
        }
        if (this.burn.t <= 0) this.burn = null;
      }
    }

    speedNow() { return this.speed * (this.slowT > 0 ? 0.65 : 1); }

    chase(player, dt, stopDist) {
      const d = AE.dist(this.x, this.y, player.x, player.y);
      const stop = stopDist || 0;
      if (d > stop + 4) {
        const a = Math.atan2(player.y - this.y, player.x - this.x);
        const s = this.speedNow();
        this.body.setVelocity(Math.cos(a) * s, Math.sin(a) * s);
      } else {
        this.body.setVelocity(this.body.velocity.x * 0.8, this.body.velocity.y * 0.8);
      }
    }

    update(dt, player) {
      if (this.dead) return;
      this.tickStatus(dt);
      if (this.knockT > 0) { this.knockT -= dt; return; }
      if (this.slowT > 0) this.setTint(0x9fe8ff);
      else if (this.elite && this.flashT <= 0) this.setTint(0xffd86b);
      else if (this.flashT <= 0) this.clearTint();

      if (this.type === 'husk') this.aiHusk(dt, player);
      else if (this.type === 'archer') this.aiArcher(dt, player);
      else if (this.type === 'bomber') this.aiBomber(dt, player);
      else if (this.type === 'brute') this.aiBrute(dt, player);
      else if (this.type === 'summoner') this.aiSummoner(dt, player);
    }

    aiHusk(dt, player) {
      const d = AE.dist(this.x, this.y, player.x, player.y);
      this.stateT -= dt;
      if (this.state === 'windup') {
        this.body.setVelocity(0, 0);
        if (this.stateT <= 0) {
          const a = Math.atan2(player.y - this.y, player.x - this.x);
          this.tele = null;
          this.body.setVelocity(Math.cos(a) * 430, Math.sin(a) * 430);
          this.state = 'lunge';
          this.stateT = 0.16;
        }
      } else if (this.state === 'lunge') {
        if (this.stateT <= 0) { this.state = 'recover'; this.stateT = 0.5; }
      } else if (this.state === 'recover') {
        this.body.setVelocity(this.body.velocity.x * 0.86, this.body.velocity.y * 0.86);
        if (this.stateT <= 0) { this.state = 'idle'; this.atkCd = 1.1; }
      } else {
        this.chase(player, dt, 34);
        if (d < 86 && this.atkCd <= 0) {
          this.state = 'windup'; this.stateT = 0.45; this.atkCd = 99;
          this.tele = { kind: 'line', x: this.x, y: this.y, angle: Math.atan2(player.y - this.y, player.x - this.x), len: 130, w: 40, color: AE.COL.enemy };
        } else this.atkCd -= dt;
      }
    }

    aiArcher(dt, player) {
      const d = AE.dist(this.x, this.y, player.x, player.y);
      if (this.state === 'windup') {
        this.body.setVelocity(0, 0);
        this.stateT -= dt;
        if (this.stateT <= 0) {
          const a = Math.atan2(player.y - this.y, player.x - this.x);
          this.tele = null;
          this.scene.spawnProjectile({
            x: this.x, y: this.y, angle: a, speed: 330, dmg: this.dmg,
            color: AE.COL.enemy, radius: 6, hostile: true, life: 3
          });
          this.state = 'idle'; this.atkCd = 2.1;
        }
        return;
      }
      if (d > 250) this.chase(player, dt, 210);
      else if (d < 150) {
        const a = Math.atan2(this.y - player.y, this.x - player.x);
        this.body.setVelocity(Math.cos(a) * this.speedNow(), Math.sin(a) * this.speedNow());
      } else this.body.setVelocity(this.body.velocity.x * 0.9, this.body.velocity.y * 0.9);

      this.atkCd -= dt;
      if (this.atkCd <= 0) {
        this.state = 'windup'; this.stateT = 0.9;
        this.tele = { kind: 'line', x: this.x, y: this.y, angle: Math.atan2(player.y - this.y, player.x - this.x), len: 480, w: 14, color: 0xff3b4e };
      }
    }

    aiBomber(dt, player) {
      const d = AE.dist(this.x, this.y, player.x, player.y);
      if (this.state === 'fuse') {
        this.body.setVelocity(this.body.velocity.x * 0.9, this.body.velocity.y * 0.9);
        this.stateT -= dt;
        this.tele = { kind: 'circle', x: this.x, y: this.y, r: 96, color: 0xff3b4e, prog: 1 - this.stateT / 1.1 };
        if (this.stateT <= 0) {
          this.tele = null;
          this.scene.aoeDamage(this.x, this.y, 96, this.dmg, { hostile: true, shake: 120 });
          this.die();
        }
        return;
      }
      this.chase(player, dt, 20);
      if (d < 74) {
        this.state = 'fuse'; this.stateT = 1.1;
      }
    }

    aiBrute(dt, player) {
      const d = AE.dist(this.x, this.y, player.x, player.y);
      this.stateT -= dt;
      if (this.state === 'windup') {
        this.body.setVelocity(0, 0);
        this.tele = { kind: 'circle', x: this.x, y: this.y, r: 112, color: 0xff3b4e, prog: 1 - this.stateT / 0.8 };
        if (this.stateT <= 0) {
          this.tele = null;
          this.scene.aoeDamage(this.x, this.y, 112, this.dmg, { hostile: true, shake: 140 });
          this.scene.sparks.emit(this.x, this.y, { count: 26, color: 0xff3b4e, speed: 240, life: 0.5, size: 4 });
          this.state = 'recover'; this.stateT = 0.9;
        }
      } else if (this.state === 'recover') {
        if (this.stateT <= 0) { this.state = 'idle'; this.atkCd = 1.4; }
      } else {
        this.chase(player, dt, 80);
        this.atkCd -= dt;
        if (d < 108 && this.atkCd <= 0) { this.state = 'windup'; this.stateT = 0.8; this.atkCd = 99; }
      }
    }

    aiSummoner(dt, player) {
      const d = AE.dist(this.x, this.y, player.x, player.y);
      this.sumT -= dt;
      if (d < 240) {
        const a = Math.atan2(this.y - player.y, this.x - player.x);
        this.body.setVelocity(Math.cos(a) * this.speedNow(), Math.sin(a) * this.speedNow());
      } else this.chase(player, dt, 230);
      if (this.sumT <= 0) {
        this.sumT = 4.2;
        for (let i = 0; i < 2; i++) {
          const a = Math.random() * Math.PI * 2;
          const sx = this.x + Math.cos(a) * 60, sy = this.y + Math.sin(a) * 60;
          this.scene.spawnEnemy('husk', sx, sy, { spawnDelay: 0.8 });
        }
        this.scene.floatText(this.x, this.y - 30, '召唤', 0x8fe04a);
      }
    }
  };

  /* ============================ Boss：钟摆主教 ============================ */
  AE.Boss = class Boss extends AE.Enemy {
    constructor(scene, x, y) {
      super(scene, x, y, 'brute', { hpMult: 1 });
      this.type = 'boss';
      this.isBoss = true;
      this.maxHp = 900;
      this.hp = 900;
      this.speed = 70;
      this.dmg = 16;
      this.radius = 30;
      this.setTexture('boss');
      this.setScale(1);
      this.setDepth(11);
      this.body.setCircle(30, this.width / 2 - 30, this.height / 2 - 30);
      this.state = 'idle';
      this.phase = 1;
      this.atkIndex = 0;
      this.atk = null;
      this.phaseT = 0;
      this.invuln = false;
      this.contactCd = 0;
    }

    hurt(n, opts) {
      if (this.invuln || this.dead) return 0;
      const d = super.hurt(n, opts);
      if (!this.dead) {
        const frac = this.hp / this.maxHp;
        const want = frac <= 0.33 ? 3 : frac <= 0.66 ? 2 : 1;
        if (want > this.phase && this.state !== 'transition') this.startTransition(want);
      }
      return d;
    }

    startTransition(next) {
      this.phase = next;
      this.state = 'transition';
      this.phaseT = 1.2;
      this.invuln = true;
      this.atk = null;
      this.tele = null;
      this.body.setVelocity(0, 0);
      this.scene.onBossPhase(this.phase);
    }

    update(dt, player) {
      if (this.dead) return;
      this.tickStatus(dt);
      if (this.state === 'transition') {
        this.phaseT -= dt;
        this.body.setVelocity(0, 0);
        if (this.phaseT <= 0) {
          this.state = 'idle';
          this.invuln = false;
          this.atkCd = 0.35;
        }
        return;
      }
      if (this.state === 'idle') {
        this.atkCd -= dt;
        // 缓慢逼近 / 侧移
        const a = Math.atan2(player.y - this.y, player.x - this.x);
        this.body.setVelocity(Math.cos(a) * this.speed * 0.6, Math.sin(a) * this.speed * 0.6);
        this.facing = a;
        if (this.atkCd <= 0) this.chooseAttack(player);
        return;
      }
      this.runAttack(dt, player);
    }

    chooseAttack(player) {
      const pool = this.phase === 1 ? [0, 1, 2] : this.phase === 2 ? [0, 1, 2, 3] : [0, 2, 3, 4];
      const idx = pool[this.atkIndex % pool.length];
      this.atkIndex++;
      const a = Math.atan2(player.y - this.y, player.x - this.x);
      this.facing = a;
      this.body.setVelocity(0, 0);
      if (idx === 0) {
        this.atk = { name: 'sweep', phase: 'tele', t: 0, dur: 0.95, data: { angle: a, arc: 200, r: 250 } };
        this.tele = { kind: 'cone', x: this.x, y: this.y, angle: a, arc: 200, r: 250, color: AE.COL.amber, prog: 0 };
      } else if (idx === 1) {
        this.atk = { name: 'ring', phase: 'tele', t: 0, dur: 0.85, data: { n: 14 } };
        this.tele = { kind: 'circle', x: this.x, y: this.y, r: 60, color: AE.COL.amber, prog: 0 };
      } else if (idx === 2) {
        this.atk = { name: 'charge', phase: 'tele', t: 0, dur: 0.9, data: { angle: a } };
        this.tele = { kind: 'line', x: this.x, y: this.y, angle: a, len: 420, w: 70, color: AE.COL.amber };
      } else if (idx === 3) {
        this.atk = { name: 'summon', phase: 'tele', t: 0, dur: 1.1, data: {} };
        this.tele = null;
        for (let i = 0; i < 3; i++) {
          const ang = (i / 3) * Math.PI * 2 + 0.4;
          this.scene.spawnEnemy('husk', this.x + Math.cos(ang) * 150, this.y + Math.sin(ang) * 120, { spawnDelay: 1.1 });
        }
      } else {
        this.atk = { name: 'lances', phase: 'tele', t: 0, dur: 0.75, data: { step: 0, base: a, targetX: player.x, targetY: player.y } };
        this.tele = { kind: 'line', x: player.x - Math.cos(a + Math.PI / 2) * 400, y: player.y - Math.sin(a + Math.PI / 2) * 400, angle: a + Math.PI / 2, len: 800, w: 44, color: AE.COL.amber };
      }
    }

    runAttack(dt, player) {
      const atk = this.atk;
      if (!atk) { this.state = 'idle'; return; }
      atk.t += dt;
      if (atk.phase === 'tele') {
        if (this.tele) this.tele.prog = AE.clamp(atk.t / atk.dur, 0, 1);
        if (atk.name === 'ring' && this.tele) this.tele.r = 60 + 220 * (atk.t / atk.dur);
        if (atk.t >= atk.dur) {
          atk.phase = 'act';
          atk.t = 0;
          this.tele = null;
          this.execAttack(atk, player);
        }
      } else if (atk.phase === 'act') {
        if (atk.name === 'charge' && atk.t < 0.42) {
          this.body.setVelocity(Math.cos(atk.data.angle) * 520, Math.sin(atk.data.angle) * 520);
        } else if (atk.name === 'charge') {
          this.body.setVelocity(this.body.velocity.x * 0.8, this.body.velocity.y * 0.8);
        }
        if (atk.name === 'lances' && atk.t > 0.18 && atk.data.step < 3) {
          atk.data.step++;
          if (atk.data.step < 3) {
            const ang = atk.data.base + (atk.data.step - 1) * 0.5 - 0.25;
            const ox = player.x + (Math.random() - 0.5) * 100;
            const oy = player.y + (Math.random() - 0.5) * 80;
            this.scene.lineStrike(ox, oy, ang + Math.PI / 2, 760, 46, this.dmg, 0.55);
            atk.t = -0.35;
          }
        }
        if (atk.t >= (atk.name === 'charge' ? 0.55 : atk.name === 'lances' ? 0.7 : 0.35)) {
          this.atk = null;
          this.state = 'idle';
          this.atkCd = this.phase === 3 ? 0.55 : 0.9;
          this.body.setVelocity(0, 0);
        }
      }
    }

    execAttack(atk, player) {
      if (atk.name === 'sweep') {
        this.scene.bossSweep(this, atk.data.angle, atk.data.arc, atk.data.r, 22);
      } else if (atk.name === 'ring') {
        const n = atk.data.n + (this.phase === 3 ? 4 : 0);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + 0.15;
          this.scene.spawnProjectile({
            x: this.x, y: this.y, angle: a, speed: 210, dmg: 12,
            color: AE.COL.amber, radius: 7, hostile: true, life: 4
          });
        }
        this.scene.cameras.main.shake(120, 0.005);
      } else if (atk.name === 'charge') {
        this.scene.lineStrike(this.x, this.y, atk.data.angle, 460, 60, 20, 0.4);
      } else if (atk.name === 'summon') {
        this.scene.shakeCam(100, 0.004);
      } else if (atk.name === 'lances') {
        this.scene.lineStrike(player.x + 40, player.y, atk.data.base + Math.PI / 2, 760, 46, this.dmg, 0.5);
      }
    }
  };
})();
