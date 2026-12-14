/* 余烬回廊 — GameScene：房间 / 战斗 / 掉落 / HUD */
(function () {
  'use strict';
  const AE = window.AE;
  const T = AE.TUNE;
  const C = AE.COL;

  const ROOM_W = 760, ROOM_H = 520, GAP = 140, DOOR = 96, WALL = 24;
  const N_ROOMS = 7;
  const WORLD_W = N_ROOMS * ROOM_W + (N_ROOMS - 1) * GAP;
  const WORLD_H = ROOM_H + 80;
  const MID_Y = 300;
  const ROOM_TYPES = ['tutorial', 'combat', 'combat', 'choice', 'elite', 'combat', 'boss'];
  const ROOM_NAMES = ['余烬中庭', '钟声回廊', '溺亡市集', '低语神龛', '断钟礼拜堂', '星骸阶梯', '钟摆圣所'];

  const AFFIX_DEF = {
    split:      { name: '分裂弹', desc: '扇刃 +2 枚刀刃', tag: '形' },
    burn:       { name: '灼痕', desc: '命中附加 3s 点燃', tag: '触发' },
    chain:      { name: '导电', desc: '25% 概率连锁闪电', tag: '触发' },
    frostCore:  { name: '霜核', desc: '冰刺 +1 段，冰面更强', tag: '形' },
    dashCharge: { name: '相位冲刺', desc: '冲刺充能 +1', tag: '资源' },
    thorns:     { name: '荆棘', desc: '反弹 30% 近战伤害', tag: '触发' },
    berserk:    { name: '狂怒', desc: '生命 <40% 时伤害 +25%', tag: '风险' },
    lifesteal:  { name: '吸血', desc: '造成伤害的 8% 转为治疗', tag: '资源' },
    glass:      { name: '玻璃大炮', desc: '伤害 +35%，最大生命 -25%', tag: '风险' },
    execute:    { name: '处决', desc: '对 <25% 生命目标伤害 +50%', tag: '触发' },
    fervorOver: { name: '超载', desc: '战意获取 +50%', tag: '资源' },
    vampire:    { name: '嗜血', desc: '击杀回复 2 生命', tag: '资源' },
    magnet:     { name: '拾取', desc: '拾取半径 +70', tag: '质' },
    pierce:     { name: '弹射', desc: '投射物穿透 +1', tag: '形' },
    dashCd:     { name: '余烬回收', desc: '冲刺冷却 -25%', tag: '资源' }
  };
  AE.AFFIX_DEF = AFFIX_DEF;

  AE.GameScene = class GameScene extends Phaser.Scene {
    constructor() { super('game'); }

    create() {
      this.run = { kills: 0, embers: 0, start: this.time.now, rerolls: 1 + (AE.Meta.has('reroll') ? 1 : 0), cause: '' };
      this.hitstop = 0;
      this.uiOpen = false;
      this.over = false;
      this.projectiles = [];
      this.zones = [];
      this.loot = [];
      this.roomEnemies = [];
      this.currentRoom = null;
      this.boss = null;
      this.fireDashT = 0;
      this.fireHit = new Set();

      this.physics.world.setBounds(0, 0, WORLD_W, WORLD_H);
      this.cameras.main.setBounds(0, 0, WORLD_W, WORLD_H);
      this.cameras.main.setBackgroundColor(C.bg);

      this.buildRooms();
      this.buildPlayer();
      this.enemyGroup = this.physics.add.group();
      this.physics.add.collider(this.enemyGroup, this.wallGroup);
      this.physics.add.collider(this.enemyGroup, this.enemyGroup);
      this.buildHud();
      this.bindInput();
      this.sparks = new AE.Sparks(this, 700);

      this.enterRoom(this.rooms[0], true);
      this.showMessage('余烬回廊', 'WASD 移动 · 鼠标瞄准 · 左键挥砍');

      this.events.once('shutdown', () => {
        this.projectiles.forEach((p) => p.sprite && p.sprite.destroy());
        this.sparks.clear();
      });
    }

    /* ---------------- 世界构建 ---------------- */
    buildRooms() {
      this.rooms = [];
      this.wallGroup = this.physics.add.staticGroup();
      const floorG = this.add.graphics().setDepth(0);
      const wallG = this.add.graphics().setDepth(1);

      for (let i = 0; i < N_ROOMS; i++) {
        const x0 = i * (ROOM_W + GAP);
        const y0 = 40;
        const room = {
          i, type: ROOM_TYPES[i], name: ROOM_NAMES[i],
          x0, y0, x1: x0 + ROOM_W, y1: y0 + ROOM_H,
          cx: x0 + ROOM_W / 2, cy: y0 + ROOM_H / 2,
          entered: false, cleared: false, locked: false,
          enemies: [], pending: 0, gates: []
        };
        this.rooms.push(room);

        // 地板
        this.add.tileSprite(x0, y0, ROOM_W, ROOM_H, 'floor').setOrigin(0).setDepth(0);
        // 房间墙
        wallG.fillStyle(C.wall, 1);
        wallG.fillRect(x0, y0 - WALL, ROOM_W, WALL);
        wallG.fillRect(x0, room.y1, ROOM_W, WALL);
        // 左右墙（门洞上下两段）
        const seg = (ROOM_H - DOOR) / 2;
        wallG.fillRect(x0 - WALL, y0, WALL, seg);
        wallG.fillRect(x0 - WALL, y0 + seg + DOOR, WALL, seg);
        wallG.fillRect(room.x1, y0, WALL, seg);
        wallG.fillRect(room.x1, y0 + seg + DOOR, WALL, seg);
        // 墙顶高光
        wallG.fillStyle(0x4a3d33, 1);
        wallG.fillRect(x0, y0 - WALL, ROOM_W, 4);
        wallG.fillStyle(0x1b1512, 1);
        wallG.fillRect(x0, room.y1 + WALL - 4, ROOM_W, 4);

        // 物理墙
        this.addWall(x0 + ROOM_W / 2, y0 - WALL / 2, ROOM_W + WALL * 2, WALL);
        this.addWall(x0 + ROOM_W / 2, room.y1 + WALL / 2, ROOM_W + WALL * 2, WALL);
        this.addWall(x0 - WALL / 2, y0 + seg / 2, WALL, seg);
        this.addWall(x0 - WALL / 2, y0 + seg + DOOR + seg / 2, WALL, seg);
        this.addWall(room.x1 + WALL / 2, y0 + seg / 2, WALL, seg);
        this.addWall(room.x1 + WALL / 2, y0 + seg + DOOR + seg / 2, WALL, seg);

        // 门（能量栅栏）
        if (i > 0) room.gates.push(this.makeGate(x0 - 2, MID_Y));
        if (i < N_ROOMS - 1) room.gates.push(this.makeGate(room.x1 + 2, MID_Y));

        // 火把
        for (const tx of [x0 + 140, room.x1 - 140]) {
          const glow = this.add.image(tx, y0 + 34, 'glow').setDepth(3).setScale(1.6).setTint(0xff8a3a).setAlpha(0.35).setBlendMode(Phaser.BlendModes.ADD);
          this.tweens.add({ targets: glow, alpha: 0.18, duration: 700 + Math.random() * 500, yoyo: true, repeat: -1 });
        }
      }

      // 走廊
      for (let i = 0; i < N_ROOMS - 1; i++) {
        const x0 = this.rooms[i].x1;
        this.add.tileSprite(x0, MID_Y - DOOR / 2, GAP, DOOR, 'floor').setOrigin(0).setDepth(0);
        this.addWall(x0 + GAP / 2, MID_Y - DOOR / 2 - WALL / 2 - 1, GAP, WALL);
        this.addWall(x0 + GAP / 2, MID_Y + DOOR / 2 + WALL / 2 + 1, GAP, WALL);
      }

      this.physics.world.setBounds(0, 0, WORLD_W, WORLD_H);
      this.floorRects = this.rooms.map((r) => ({ x0: r.x0 + 10, y0: r.y0 + 10, x1: r.x1 - 10, y1: r.y1 - 10 }));
      for (let i = 0; i < N_ROOMS - 1; i++) {
        this.floorRects.push({ x0: this.rooms[i].x1 - 4, y0: MID_Y - DOOR / 2, x1: this.rooms[i + 1].x0 + 4, y1: MID_Y + DOOR / 2 });
      }
    }

    addWall(cx, cy, w, h) {
      const s = this.wallGroup.create(cx, cy, 'pixel');
      s.setDisplaySize(w, h).refreshBody().setVisible(false);
      return s;
    }

    makeGate(x, y) {
      const g = this.physics.add.staticImage(x, y, 'gate').setDepth(4).setAlpha(0.85);
      g.body.setSize(18, DOOR);
      g.disableBody(true, true);
      return g;
    }

    buildPlayer() {
      this.player = new AE.Player(this, this.rooms[0].cx, this.rooms[0].cy);
      this.physics.add.collider(this.player, this.wallGroup);
      this.player.recompute();
      this.player.body.setVelocity(0, 0);
      this.player.setDepth(12);

      this.playerGlow = this.add.image(this.player.x, this.player.y, 'glow').setDepth(8).setAlpha(0.16).setScale(0.55).setTint(C.player).setBlendMode(Phaser.BlendModes.ADD);
      this.aimWedge = this.add.image(this.player.x, this.player.y, 'wedge').setDepth(13).setAlpha(0.9).setTint(C.player);
      this.shadow = this.add.image(this.player.x, this.player.y + 12, 'shadow').setDepth(9).setAlpha(0.4);

      this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
      this.cameras.main.setDeadzone(140, 90);
      this.cameras.main.setZoom(1);

      this.input.on('pointerdown', (p) => {
        if (this.uiOpen || this.over) return;
        if (p.leftButtonDown()) this.wantAttack = true;
      });
    }

    bindInput() {
      this.keys = this.input.keyboard.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,J,Q,E,C,R,SPACE,ESC,ONE,TWO,THREE');
      this.input.keyboard.on('keydown-SPACE', () => this.queueDash());
      this.input.keyboard.on('keydown-Q', () => this.castSkill('q'));
      this.input.keyboard.on('keydown-E', () => this.castSkill('e'));
      this.input.keyboard.on('keydown-C', () => this.castSkill('c'));
      this.input.keyboard.on('keydown-R', () => this.castSkill('r'));
      this.input.keyboard.on('keydown-ESC', () => this.togglePause());
      this.wantAttack = false;
      this.dashBuffer = 0;
    }

    /* ---------------- HUD ---------------- */
    buildHud() {
      this.hudGfx = this.add.graphics().setScrollFactor(0).setDepth(100);
      this.hpText = this.add.text(28, 20, '', { fontFamily: '"Noto Serif CJK SC",serif', fontSize: '13px', color: '#e8e2d6' }).setScrollFactor(0).setDepth(101);
      this.fervorLabel = this.add.text(28, 48, '战意', { fontFamily: 'serif', fontSize: '10px', color: '#ffd86b' }).setScrollFactor(0).setDepth(101).setAlpha(0.8);
      this.roomText = this.add.text(AE.W - 24, 20, '', { fontFamily: '"Noto Serif CJK SC",serif', fontSize: '13px', color: '#c9b08a' }).setOrigin(1, 0).setScrollFactor(0).setDepth(101);
      this.emberText = this.add.text(AE.W - 24, 40, '', { fontFamily: 'serif', fontSize: '12px', color: '#ffd86b' }).setOrigin(1, 0).setScrollFactor(0).setDepth(101);
      this.msgTitle = this.add.text(AE.W / 2, 92, '', { fontFamily: '"Noto Serif CJK SC",serif', fontSize: '24px', color: '#f3ece0', stroke: '#000', strokeThickness: 4 }).setOrigin(0.5).setScrollFactor(0).setDepth(102).setAlpha(0);
      this.msgSub = this.add.text(AE.W / 2, 122, '', { fontFamily: '"Noto Serif CJK SC",serif', fontSize: '13px', color: '#c9b08a' }).setOrigin(0.5).setScrollFactor(0).setDepth(102).setAlpha(0);
      this.hint = this.add.text(24, AE.H - 26, 'WASD 移动 · 鼠标瞄准 · 左键/J 挥砍 · 空格 冲刺 · Q/E/C 技能 · R 大招', {
        fontFamily: '"Noto Sans CJK SC",sans-serif', fontSize: '11px', color: '#6e655b'
      }).setScrollFactor(0).setDepth(101);

      this.slots = [];
      const names = ['烬火突进', '扇刃回响', '霜棱穿刺', '终末审判'];
      const keys = ['Q', 'E', 'C', 'R'];
      const x0 = AE.W / 2 - 4 * 56 + 8;
      for (let i = 0; i < 4; i++) {
        const x = x0 + i * 108;
        const y = AE.H - 58;
        const box = this.add.rectangle(x, y, 96, 40, 0x120e0c, 0.72).setStrokeStyle(1, 0x5b544b).setScrollFactor(0).setDepth(100);
        const key = this.add.text(x - 38, y - 16, keys[i], { fontFamily: 'serif', fontSize: '11px', color: '#ffd86b' }).setScrollFactor(0).setDepth(101);
        const name = this.add.text(x - 24, y - 14, names[i], { fontFamily: '"Noto Sans CJK SC",sans-serif', fontSize: '11px', color: '#e8e2d6' }).setScrollFactor(0).setDepth(101);
        const cd = this.add.text(x, y + 4, '', { fontFamily: 'serif', fontSize: '13px', color: '#ff6b6b' }).setOrigin(0.5).setScrollFactor(0).setDepth(102);
        this.slots.push({ box, key, name, cd });
      }

      this.bossBar = this.add.graphics().setScrollFactor(0).setDepth(100);
      this.bossName = this.add.text(AE.W / 2, 22, '', { fontFamily: '"Noto Serif CJK SC",serif', fontSize: '14px', color: '#ffc24a', stroke: '#000', strokeThickness: 3 }).setOrigin(0.5, 0).setScrollFactor(0).setDepth(102).setAlpha(0);

      // 暗角
      this.add.image(AE.W / 2, AE.H / 2, 'vignette').setScrollFactor(0).setDepth(90).setAlpha(0.75);
      this.hurtVig = this.add.image(AE.W / 2, AE.H / 2, 'vignette').setScrollFactor(0).setDepth(91).setAlpha(0).setTint(0xff2b2b);
      this.lowVig = this.add.image(AE.W / 2, AE.H / 2, 'vignette').setScrollFactor(0).setDepth(91).setAlpha(0).setTint(0x7a0f12);
    }

    showMessage(title, sub) {
      this.msgTitle.setText(title).setAlpha(1);
      this.msgSub.setText(sub).setAlpha(1);
      this.tweens.killTweensOf([this.msgTitle, this.msgSub]);
      this.tweens.add({ targets: [this.msgTitle, this.msgSub], alpha: 0, delay: 1800, duration: 900 });
    }

    /* ---------------- 输入 / 八方向 ---------------- */
    readInput(dt) {
      const k = this.keys;
      let dx = 0, dy = 0;
      if (k.A.isDown || k.LEFT.isDown) dx -= 1;
      if (k.D.isDown || k.RIGHT.isDown) dx += 1;
      if (k.W.isDown || k.UP.isDown) dy -= 1;
      if (k.S.isDown || k.DOWN.isDown) dy += 1;

      const pad = this.input.gamepad && this.input.gamepad.getPad(0);
      this.padRT = false;
      let aimFromStick = false;
      if (pad && pad.leftStick) {
        const lx = pad.leftStick.x, ly = pad.leftStick.y;
        const m = Math.hypot(lx, ly);
        if (m > 0.15) {
          const norm = Math.pow((m - 0.15) / 0.85, 1.15);
          dx += (lx / m) * norm;
          dy += (ly / m) * norm;
        }
        const rx = pad.rightStick.x, ry = pad.rightStick.y;
        const rm = Math.hypot(rx, ry);
        if (rm > 0.12) {
          this.player.aim = Math.atan2(ry, rx);
          aimFromStick = true;
          this.aimHeldT = 1.2;
        }
        if (pad.buttons[7] && pad.buttons[7].pressed) { this.wantAttack = true; this.padRT = true; }
        if (pad.buttons[0] && pad.buttons[0].pressed) this.queueDash();
        if (pad.buttons[5] && pad.buttons[5].pressed) this.castSkill('q');
        if (pad.buttons[4] && pad.buttons[4].pressed) this.castSkill('e');
        if (pad.buttons[2] && pad.buttons[2].pressed) this.castSkill('c');
        if (pad.buttons[3] && pad.buttons[3].pressed) this.castSkill('r');
      }

      const mag = Math.hypot(dx, dy);
      if (mag > 1) { dx /= mag; dy /= mag; }

      // 瞄准：鼠标优先；手柄右摇杆最近有输入时覆盖
      if (!aimFromStick) {
        const p = this.input.activePointer;
        this.player.aim = Math.atan2(p.worldY - this.player.y, p.worldX - this.player.x);
      }
      this.moveX = dx; this.moveY = dy;
      if (mag < 0.05 && this.aimHeldT > 0) {
        this.aimHeldT -= dt;
        if (this.aimHeldT <= 0) this.player.aim = this.player.facing;
      }
    }

    queueDash() {
      if (this.uiOpen || this.over) return;
      this.dashBuffer = T.dashBuffer;
    }

    /* ---------------- 主循环 ---------------- */
    update(time, delta) {
      if (this.uiOpen) { this.drawHud(); return; }
      if (this.over) { this.drawHud(); return; }

      let dt = Math.min(delta / 1000, 0.05);
      if (this.hitstop > 0) {
        this.hitstop -= delta;
        this.sparks.update(dt * 0.15);
        this.drawHud();
        return;
      }

      this.readInput(dt);
      this.player.tick(dt);
      this.player.moveWith(this.moveX, this.moveY, dt);

      if (this.dashBuffer > 0) {
        this.dashBuffer -= dt;
        if (this.player.dashCharges > 0 && this.player.dashT <= 0) {
          this.player.startDash(this.moveX, this.moveY, false);
          this.dashBuffer = 0;
        }
      }

      const holding = this.input.activePointer.isDown || this.keys.J.isDown || this.padRT;
      if ((holding || this.wantAttack) && !this.player.swing && this.player.attackCd <= 0) {
        this.player.tryAttack(this.player.aim);
        this.wantAttack = false;
      }

      // 火径冲刺
      if (this.fireDashT > 0) {
        this.fireDashT -= dt;
        this.sparks.emit(this.player.x, this.player.y, { count: 2, color: C.fireLight, speed: 50, life: 0.3, size: 3 });
        if (Math.random() < 0.6) this.addFireZone(this.player.x, this.player.y, 30, 2200, 0);
      }

      this.updateEnemies(dt);
      this.updateProjectiles(dt);
      this.updateZones(dt);
      this.updateLoot(dt);
      this.sparks.update(dt);
      this.updateRoomState();
      this.drawTelegraphs();
      this.updateAimVisual();
      this.drawHud();
      this.drawBossBar();
      if (this.hurtVig.alpha > 0) this.hurtVig.setAlpha(Math.max(0, this.hurtVig.alpha - dt * 3));
      if (this.player.hp / this.player.maxHp < 0.3) {
        this.lowVig.setAlpha(0.10 + Math.sin(this.time.now / 220) * 0.045);
      } else this.lowVig.setAlpha(0);
    }

    updateAimVisual() {
      const a = this.player.aim;
      const d = 20;
      this.aimWedge.setPosition(this.player.x + Math.cos(a) * d, this.player.y + Math.sin(a) * d);
      this.aimWedge.setRotation(a);
      this.playerGlow.setPosition(this.player.x, this.player.y + 2);
      this.shadow.setPosition(this.player.x, this.player.y + 12);
      this.player.setFlipX(Math.cos(a) < -0.2);
    }

    /* ---------------- 敌人 ---------------- */
    spawnEnemy(type, x, y, opts) {
      const o = opts || {};
      const room = this.roomAt(x, y);
      if (room) room.pending++;
      const delay = o.spawnDelay == null ? 0.6 : o.spawnDelay;
      this.spawnMarker(x, y, delay);
      this.time.delayedCall(delay * 1000, () => {
        if (this.over || !this.scene.isActive()) return;
        if (room) room.pending = Math.max(0, room.pending - 1);
        const e = type === 'boss' ? new AE.Boss(this, x, y) : new AE.Enemy(this, x, y, type, {
          hpMult: o.hpMult || 1, elite: o.elite, speedMult: o.speedMult, thorns: o.thorns
        });
        e.room = room;
        if (room) room.enemies.push(e);
        this.roomEnemies.push(e);
        this.enemyGroup.add(e);
        if (type === 'boss') {
          this.boss = e;
          this.time.delayedCall(600, () => { if (this.boss && this.boss.alive) this.showMessage('钟摆主教', '三阶段 · 每个致命技能都有安全带'); });
        }
        if (room) this.checkRoomClear(room);
      });
      if (room) this.checkRoomClear(room);
    }

    spawnMarker(x, y, delay) {
      const g = this.add.graphics().setDepth(2);
      g.lineStyle(2, C.amber, 0.9);
      g.strokeCircle(x, y, 26);
      g.setScale(0.4);
      this.tweens.add({ targets: g, scale: 1, alpha: 0.25, duration: delay * 1000, ease: 'Sine.easeIn', onComplete: () => g.destroy() });
    }

    updateEnemies(dt) {
      for (let i = this.roomEnemies.length - 1; i >= 0; i--) {
        const e = this.roomEnemies[i];
        if (!e || !e.active || e.dead) { this.roomEnemies.splice(i, 1); continue; }
        if (e.state === 'transition') { e.update(dt, this.player); continue; }
        e.update(dt, this.player);
        // 接触伤害
        const d = AE.dist(e.x, e.y, this.player.x, this.player.y);
        if (d < e.radius + 14 && this.player.invulnT <= 0) {
          this.damageCause = e.def ? e.def.name : '钟摆主教';
          this.player.takeDamage(e.dmg * 0.55);
        }
      }
    }

    enemyTouch(e) { /* 接触伤害在 updateEnemies 统一处理 */ }

    onEnemyDeath(e) {
      this.run.kills++;
      if (e.room) {
        const idx = e.room.enemies.indexOf(e);
        if (idx >= 0) e.room.enemies.splice(idx, 1);
      }
      const idx = this.roomEnemies.indexOf(e);
      if (idx >= 0) this.roomEnemies.splice(idx, 1);

      this.floatText(e.x, e.y - 20, '击杀', 0xffc24a, 11);
      this.sparks.emit(e.x, e.y, { count: e.isBoss ? 90 : 14, color: e.isBoss ? 0xffc24a : 0xff5a4f, speed: e.isBoss ? 300 : 150, life: 0.6, size: e.isBoss ? 5 : 3 });
      if (e.isBoss) {
        this.onVictory();
        return;
      }
      // 掉落
      if (Math.random() < 0.4) this.dropEmber(e.x, e.y, 1);
      if (Math.random() < 0.09) this.dropHeart(e.x, e.y);
      if (this.player.affixes.has('vampire')) this.player.heal(2);
      if (e.room) this.checkRoomClear(e.room);
    }

    checkRoomClear(room) {
      if (!room || room.cleared || room.type === 'choice' || room.type === 'boss') return;
      if (room.enemies.length === 0 && room.pending === 0) this.clearRoom(room);
    }

    clearRoom(room) {
      if (room.cleared) return;
      room.cleared = true;
      room.locked = false;
      room.gates.forEach((g) => g.disableBody(true, true));
      this.showMessage(room.name + ' · 已净化', '门开了');
      const n = room.type === 'elite' ? 2 : 1;
      for (let i = 0; i < n; i++) this.dropRelic(room.cx + (i - 0.5) * 46, room.cy + 30);
      if (room.type === 'elite') this.dropHeart(room.cx, room.cy + 70);
      this.sparks.emit(room.cx, room.cy, { count: 30, color: C.gold, speed: 120, life: 0.7, size: 3 });
    }

    /* ---------------- 房间 / 关卡 ---------------- */
    roomAt(x, y) {
      for (const r of this.rooms) if (x >= r.x0 - 20 && x <= r.x1 + 20 && y >= r.y0 - 20 && y <= r.y1 + 20) return r;
      return null;
    }

    enterRoom(room, silent) {
      if (!room || room.entered) return;
      room.entered = true;
      this.currentRoom = room;
      room.gates.forEach((g) => { g.enableBody(false, g.x, g.y, true, true); g.setAlpha(0.8); });
      room.locked = true;

      if (!silent) this.showMessage('第 ' + (room.i + 1) + ' 厅 · ' + room.name, this.roomHint(room));

      if (room.type === 'choice') {
        room.locked = false;
        room.gates.forEach((g) => g.disableBody(true, true));
        this.time.delayedCall(500, () => this.showChoice('core'));
        return;
      }
      if (room.type === 'boss') {
        this.cameras.main.shake(400, 0.004);
        AE.Sfx.play('boss');
        this.spawnEnemy('boss', room.cx, room.cy - 40, { spawnDelay: 1.4 });
        return;
      }
      this.spawnWave(room);
    }

    roomHint(room) {
      if (room.type === 'tutorial') return '先试试冲刺：空格，无敌帧能穿过敌人';
      if (room.type === 'elite') return '精英 · 正面压制，绕后或远程';
      if (room.type === 'combat') return '清场后门才会打开';
      return '';
    }

    spawnWave(room) {
      const i = room.i;
      const list = [];
      if (i === 0) list.push('husk', 'husk');
      else if (i === 1) list.push('husk', 'husk', 'archer');
      else if (i === 2) list.push('husk', 'bomber', 'archer', 'husk');
      else if (i === 4) list.push('brute', 'husk', 'husk');
      else if (i === 5) list.push('archer', 'bomber', 'husk', 'husk', 'brute');
      const hpMult = 1 + i * 0.10;
      list.forEach((type, k) => {
        const pos = this.randomSpawnPoint(room, 150);
        this.spawnEnemy(type, pos.x, pos.y, {
          hpMult, spawnDelay: 0.5 + k * 0.22,
          elite: i === 4 && k === 0, thorns: i === 4 && k === 0
        });
      });
      this.checkRoomClear(room);
    }

    randomSpawnPoint(room, minDist) {
      for (let t = 0; t < 30; t++) {
        const x = AE.randRange(room.x0 + 90, room.x1 - 90);
        const y = AE.randRange(room.y0 + 90, room.y1 - 80);
        if (AE.dist(x, y, this.player.x, this.player.y) > minDist) return { x, y };
      }
      return { x: room.cx, y: room.cy };
    }

    updateRoomState() {
      const r = this.roomAt(this.player.x, this.player.y);
      if (r && r !== this.currentRoom) {
        if (!r.entered) this.enterRoom(r);
        else this.currentRoom = r;
      }
    }

    /* ---------------- 玩家战斗 ---------------- */
    onPlayerSwing(p, heavy) {
      AE.Sfx.play('slash');
      const g = this.add.graphics().setDepth(20);
      g.lineStyle(heavy ? 5 : 3, heavy ? 0xfff3c4 : 0xe8e2d6, 0.85);
      const a = p.facing;
      const r = heavy ? 104 : 88;
      const half = (heavy ? 130 : 100) * Math.PI / 360;
      g.beginPath();
      g.arc(p.x, p.y, r, a - half, a + half, false);
      g.strokePath();
      if (heavy) {
        g.lineStyle(10, 0xffb03a, 0.4);
        g.beginPath(); g.arc(p.x, p.y, r - 6, a - half, a + half, false); g.strokePath();
      }
      this.tweens.add({ targets: g, alpha: 0, duration: 160, onComplete: () => g.destroy() });
      this.sparks.emit(p.x + Math.cos(a) * 40, p.y + Math.sin(a) * 40, {
        count: heavy ? 10 : 4, color: heavy ? 0xfff3c4 : 0xe8e2d6, speed: 150, life: 0.25, size: 2.6, angle: a, spread: 1.4
      });
    }

    resolveSwing(p, swing) {
      for (const e of this.roomEnemies.slice()) {
        if (!e.alive) continue;
        const d = AE.dist(p.x, p.y, e.x, e.y);
        if (d > swing.range + e.radius) continue;
        const ang = Math.atan2(e.y - p.y, e.x - p.x);
        if (Math.abs(AE.angleDiff(ang, swing.dir)) > (swing.arc * Math.PI / 360) + 0.12) continue;
        this.dealDamage(e, swing.dmg, { knock: swing.heavy ? 240 : 110, angle: ang });
        if (e.thorns) {
          this.player.takeDamage(Math.round(swing.dmg * 0.3));
          this.floatText(p.x, p.y - 30, '荆棘', 0xff6b6b, 10);
        }
      }
    }

    dealDamage(e, base, opts) {
      if (!e || !e.alive) return 0;
      const o = opts || {};
      const crit = Math.random() < 0.08;
      let dmg = base * this.player.damageMult * this.player.dmgBonus;
      if (this.player.affixes.has('execute') && e.hp / e.maxHp < 0.25) dmg *= 1.5;
      if (crit) dmg *= 1.6;
      dmg = Math.round(dmg);
      const applied = e.hurt(dmg, { knockback: o.knock, knockAngle: o.angle });
      if (!applied) return 0;

      this.floatText(e.x + AE.randRange(-8, 8), e.y - e.radius - 8, (crit ? '暴击 ' : '') + applied, crit ? 0xffd86b : 0xf3ece0, crit ? 15 : 12);
      this.sparks.emit(e.x, e.y, { count: crit ? 10 : 5, color: crit ? 0xffd86b : 0xff9a5a, speed: 170, life: 0.3, size: crit ? 3 : 2, angle: o.angle || 0, spread: 1.2 });
      this.hitstop = Math.max(this.hitstop, crit ? T.hitstopCrit : T.hitstopLight);
      this.shakeCam(crit ? 90 : 60, crit ? 0.004 : 0.0025);
      AE.Sfx.play(crit ? 'crit' : 'hit');
      this.player.gainFervor(crit ? 5 : 3);

      if (this.player.affixes.has('lifesteal')) this.player.heal(dmg * 0.08);
      if (this.player.affixes.has('burn')) e.burn = { t: 3, tick: 0.5, dps: 8 };
      if (this.player.affixes.has('chain') && Math.random() < 0.25) this.chainFrom(e, Math.round(dmg * 0.45));
      return applied;
    }

    chainFrom(src, dmg) {
      let best = null, bd = 1e9;
      for (const e of this.roomEnemies) {
        if (e === src || !e.alive) continue;
        const d = AE.dist(src.x, src.y, e.x, e.y);
        if (d < 190 && d < bd) { bd = d; best = e; }
      }
      if (!best) return;
      AE.Sfx.play('lightning');
      this.drawBolt(src.x, src.y, best.x, best.y, C.lightning);
      best.hurt(dmg, {});
      this.floatText(best.x, best.y - 18, '' + dmg, C.lightning, 11);
      this.sparks.emit(best.x, best.y, { count: 10, color: C.lightning, speed: 180, life: 0.3, size: 2.4 });
    }

    drawBolt(x1, y1, x2, y2, color) {
      const g = this.add.graphics().setDepth(22).setBlendMode(Phaser.BlendModes.ADD);
      g.lineStyle(3, color, 0.9);
      g.beginPath();
      g.moveTo(x1, y1);
      const seg = 6;
      for (let i = 1; i <= seg; i++) {
        const t = i / seg;
        g.lineTo(AE.lerp(x1, x2, t) + AE.randRange(-12, 12), AE.lerp(y1, y2, t) + AE.randRange(-12, 12));
      }
      g.strokePath();
      this.tweens.add({ targets: g, alpha: 0, duration: 120, onComplete: () => g.destroy() });
    }

    onPlayerDash(p, nx, ny, offensive) {
      AE.Sfx.play('dash');
      this.shakeCam(70, 0.003);
      this.sparks.emit(p.x, p.y, { count: 12, color: offensive ? C.fire : 0x8fd8e8, speed: 120, life: 0.3, size: 2.6, angle: Math.atan2(-ny, -nx), spread: 0.9 });
    }

    spawnAfterimage(x, y) {
      if (this.time.now - (this._lastAfter || 0) < 30) return;
      this._lastAfter = this.time.now;
      const img = this.add.image(x, y, 'player').setDepth(8).setAlpha(0.32).setTint(C.player);
      this.tweens.add({ targets: img, alpha: 0, duration: 180, onComplete: () => img.destroy() });
    }

    onPlayerHurt(n) {
      AE.Sfx.play('hurt');
      this.hitstop = Math.max(this.hitstop, 60);
      this.shakeCam(120, 0.006);
      this.hurtVig.setAlpha(0.5);
      this.floatText(this.player.x, this.player.y - 26, '-' + Math.round(n), 0xff6b6b, 14);
      this.cameras.main.flash(80, 120, 10, 10);
      if (this.player.affixes.has('thorns')) {
        // 近战反伤在 resolveSwing 处理；此处只做提示
      }
    }

    /* ---------------- 技能 ---------------- */
    castSkill(id) {
      if (this.uiOpen || this.over) return;
      const p = this.player;
      if (id === 'r') {
        if (p.fervor < 100) { this.floatText(p.x, p.y - 34, '战意不足', 0xb98cff, 11); return; }
        p.fervor = 0;
        this.ultNova();
        return;
      }
      if (p.skillCd[id] > 0) return;
      if (id === 'q') this.skillEmberDash();
      else if (id === 'e') this.skillFanBlade();
      else if (id === 'c') this.skillFrostSpike();
    }

    skillEmberDash() {
      const p = this.player;
      p.skillCd.q = p.skillMax.q;
      const a = p.aim;
      p.dashT = 0.16;
      p.invulnT = Math.max(p.invulnT, 0.2);
      p.body.setVelocity(Math.cos(a) * 1250, Math.sin(a) * 1250);
      this.fireDashT = 0.16;
      this.fireHit.clear();
      AE.Sfx.play('fire');
      this.shakeCam(80, 0.003);
      this.sparks.emit(p.x, p.y, { count: 22, color: C.fire, speed: 200, life: 0.5, size: 3.4, angle: a + Math.PI, spread: 1.2 });
      this.addFireZone(p.x, p.y, 30, 2400, 14);
    }

    addFireZone(x, y, r, lifeMs, dmg) {
      this.zones.push({ kind: 'fire', x, y, r, until: this.time.now + lifeMs, tick: 0, dmg: dmg || 8, color: C.fire });
    }

    skillFanBlade() {
      const p = this.player;
      p.skillCd.e = p.skillMax.e;
      const n = 3 + (p.affixes.has('split') ? 2 : 0);
      const spread = n > 3 ? Math.PI * 0.36 : Math.PI * 0.22;
      const a0 = p.aim - spread / 2;
      for (let i = 0; i < n; i++) {
        const a = n === 1 ? p.aim : a0 + (spread * i) / (n - 1);
        this.spawnProjectile({
          x: p.x, y: p.y, angle: a, speed: 560, dmg: 22, color: 0xe8e2d6,
          radius: 9, hostile: false, life: 1.1, pierce: 1 + (p.affixes.has('pierce') ? 1 : 0), tex: 'blade', spin: true
        });
      }
      AE.Sfx.play('slash');
      this.sparks.emit(p.x + Math.cos(p.aim) * 26, p.y + Math.sin(p.aim) * 26, { count: 14, color: 0xffffff, speed: 180, life: 0.3, size: 2.4, angle: p.aim, spread: 1.4 });
      this.shakeCam(60, 0.002);
    }

    skillFrostSpike() {
      const p = this.player;
      p.skillCd.c = p.skillMax.c;
      const a = p.aim;
      const segs = 5 + (p.affixes.has('frostCore') ? 1 : 0);
      const hits = new Set();
      for (let i = 0; i < segs; i++) {
        const d = 42 + i * 34;
        const x = p.x + Math.cos(a) * d;
        const y = p.y + Math.sin(a) * d;
        for (const e of this.roomEnemies) {
          if (!e.alive || hits.has(e)) continue;
          if (AE.dist(x, y, e.x, e.y) < 30 + e.radius) {
            hits.add(e);
            this.dealDamage(e, 20, { knock: 60, angle: a });
            e.slowT = Math.max(e.slowT, p.affixes.has('frostCore') ? 3.5 : 2.4);
          }
        }
        const shard = this.add.image(x, y, 'shard').setDepth(18).setRotation(a).setScale(0.5).setTint(C.ice).setAlpha(0.95);
        this.tweens.add({ targets: shard, scale: 1.15, alpha: 0, duration: 320 + i * 30, onComplete: () => shard.destroy() });
      }
      this.zones.push({ kind: 'ice', x: p.x + Math.cos(a) * (segs * 20), y: p.y + Math.sin(a) * (segs * 20), r: 70, until: this.time.now + 2600, color: C.ice, slow: true });
      this.sparks.emit(p.x + Math.cos(a) * 80, p.y + Math.sin(a) * 80, { count: 26, color: C.ice, speed: 220, life: 0.5, size: 2.8, angle: a, spread: 1 });
      AE.Sfx.play('ice');
      this.shakeCam(70, 0.0025);
    }

    ultNova() {
      const p = this.player;
      AE.Sfx.play('ult');
      this.hitstop = Math.max(this.hitstop, T.hitstopUlt);
      this.shakeCam(150, 0.006);
      this.cameras.main.flash(80, 255, 220, 150, false);
      const R = 240;
      const ring = this.add.circle(p.x, p.y, R, 0xffd86b, 0.18).setDepth(19).setStrokeStyle(4, 0xffd86b, 0.9);
      this.tweens.add({ targets: ring, scaleX: 1.25, scaleY: 1.25, alpha: 0, duration: 420, onComplete: () => ring.destroy() });
      this.sparks.emit(p.x, p.y, { count: 120, color: 0xffd86b, speed: 380, life: 0.8, size: 4 });
      for (const e of this.roomEnemies.slice()) {
        if (!e.alive) continue;
        if (AE.dist(p.x, p.y, e.x, e.y) < R + e.radius) {
          this.dealDamage(e, 120, { knock: 260, angle: Math.atan2(e.y - p.y, e.x - p.x) });
          if (e.active) e.hurt(1, {}); // 确保 boss 阶段检查
        }
      }
      p.shield = 30;
      p.shieldT = 4;
      this.floatText(p.x, p.y - 30, '护盾 30', 0x57ffb0, 12);
    }

    /* ---------------- 投射物 ---------------- */
    spawnProjectile(o) {
      const tex = o.tex || 'orb';
      const s = this.add.image(o.x, o.y, tex).setDepth(16).setTint(o.color == null ? 0xffffff : o.color);
      s.setBlendMode(Phaser.BlendModes.ADD);
      if (o.spin) s.setRotation(o.angle);
      s.setScale(o.tex === 'blade' ? 1 : 1.2);
      const pr = {
        sprite: s, x: o.x, y: o.y, vx: Math.cos(o.angle) * o.speed, vy: Math.sin(o.angle) * o.speed,
        dmg: o.dmg, hostile: !!o.hostile, radius: o.radius || 7, life: o.life || 2,
        pierce: o.pierce || 0, hit: new Set(), angle: o.angle
      };
      this.projectiles.push(pr);
      return pr;
    }

    updateProjectiles(dt) {
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const pr = this.projectiles[i];
        pr.x += pr.vx * dt; pr.y += pr.vy * dt;
        pr.life -= dt;
        pr.sprite.setPosition(pr.x, pr.y);
        if (pr.pierce !== undefined) pr.sprite.rotation += dt * 14;

        let dead = pr.life <= 0;
        if (!dead && !this.isFloor(pr.x, pr.y)) {
          dead = true;
          this.sparks.emit(pr.x, pr.y, { count: 5, color: pr.hostile ? C.enemy : 0xffffff, speed: 90, life: 0.25, size: 2 });
        }

        if (!dead && pr.hostile) {
          if (AE.dist(pr.x, pr.y, this.player.x, this.player.y) < pr.radius + 13) {
            this.damageCause = '钟摆侍从的箭';
            this.player.takeDamage(pr.dmg);
            this.sparks.emit(pr.x, pr.y, { count: 8, color: C.enemy, speed: 120, life: 0.3, size: 2.4 });
            dead = true;
          }
        } else if (!dead) {
          for (const e of this.roomEnemies) {
            if (!e.alive || pr.hit.has(e)) continue;
            if (AE.dist(pr.x, pr.y, e.x, e.y) < pr.radius + e.radius) {
              pr.hit.add(e);
              this.dealDamage(e, pr.dmg, { knock: 60, angle: pr.angle });
              if (pr.pierce > 0) pr.pierce--;
              else { dead = true; break; }
            }
          }
        }

        if (dead) {
          pr.sprite.destroy();
          this.projectiles.splice(i, 1);
        }
      }
    }

    isFloor(x, y) {
      for (const r of this.floorRects) if (x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1) return true;
      return false;
    }

    /* ---------------- 区域 / 掉落 ---------------- */
    updateZones(dt) {
      const now = this.time.now;
      for (let i = this.zones.length - 1; i >= 0; i--) {
        const z = this.zones[i];
        if (now > z.until) { this.zones.splice(i, 1); continue; }
        z.tick -= dt;
        if (z.kind === 'fire' && z.tick <= 0) {
          z.tick = 0.5;
          for (const e of this.roomEnemies) {
            if (e.alive && AE.dist(z.x, z.y, e.x, e.y) < z.r + e.radius) {
              e.hurt(z.dmg, {});
              this.floatText(e.x, e.y - 14, '' + z.dmg, C.fire, 10);
            }
          }
        }
        if (z.kind === 'ice') {
          for (const e of this.roomEnemies) {
            if (e.alive && AE.dist(z.x, z.y, e.x, e.y) < z.r + e.radius) e.slowT = Math.max(e.slowT, 0.4);
          }
        }
      }
    }

    drawZones() {
      // 由 drawTelegraphs 统一绘制
    }

    dropEmber(x, y, n) {
      const s = this.add.image(x, y, 'ember').setDepth(9).setScale(0.9);
      this.tweens.add({ targets: s, y: y - 10, duration: 260, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.loot.push({ sprite: s, x, y, kind: 'ember', val: n || 1, born: this.time.now });
    }

    dropHeart(x, y) {
      const s = this.add.image(x, y, 'heart').setDepth(9);
      this.tweens.add({ targets: s, scale: 1.15, duration: 500, yoyo: true, repeat: -1 });
      this.loot.push({ sprite: s, x, y, kind: 'heart', val: 12, born: this.time.now });
    }

    dropRelic(x, y, affixId) {
      const s = this.add.image(x, y, 'relic').setDepth(9).setTint(0xb36bff);
      this.add.image(x, y, 'glow').setDepth(2).setTint(0xb36bff).setAlpha(0.35).setBlendMode(Phaser.BlendModes.ADD).setScale(0.8);
      this.tweens.add({ targets: s, y: y - 8, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      const pool = Object.keys(AE.AFFIX_DEF).filter((id) => !this.player.affixes.has(id));
      const id = affixId || (pool.length ? AE.pick(pool) : null);
      this.loot.push({ sprite: s, x, y, kind: 'relic', affix: id, born: this.time.now });
    }

    updateLoot(dt) {
      const mag = this.player.affixes.has('magnet') ? 96 : 26;
      for (let i = this.loot.length - 1; i >= 0; i--) {
        const l = this.loot[i];
        if (!l.sprite.active) { this.loot.splice(i, 1); continue; }
        // 吸附
        const d = AE.dist(l.x, l.y, this.player.x, this.player.y);
        if (d < mag + 40) {
          l.x = AE.lerp(l.x, this.player.x, 0.18);
          l.y = AE.lerp(l.y, this.player.y, 0.18);
          l.sprite.setPosition(l.x, l.y);
        }
        if (d < 26) {
          this.pickup(l);
          l.sprite.destroy();
          this.loot.splice(i, 1);
        }
      }
    }

    pickup(l) {
      if (l.kind === 'ember') {
        this.run.embers += l.val;
        AE.Sfx.play('pickup');
        this.floatText(this.player.x, this.player.y - 28, '+' + l.val + ' 余烬', C.gold, 11);
      } else if (l.kind === 'heart') {
        const h = this.player.heal(l.val);
        AE.Sfx.play('heal');
        this.floatText(this.player.x, this.player.y - 28, '+' + Math.round(h), C.heal, 12);
      } else if (l.kind === 'relic') {
        if (l.affix) this.grantAffix(l.affix);
        else this.player.heal(10);
      }
    }

    grantAffix(id) {
      if (!AE.AFFIX_DEF[id]) return;
      if (this.player.addAffix(id)) {
        AE.Sfx.play('choose');
        const d = AE.AFFIX_DEF[id];
        this.showMessage('获得烙印 · ' + d.name, d.desc);
        this.sparks.emit(this.player.x, this.player.y, { count: 26, color: 0xb36bff, speed: 160, life: 0.6, size: 3 });
      } else {
        this.player.heal(10);
        this.floatText(this.player.x, this.player.y - 30, '+10', C.heal, 11);
      }
    }

    /* ---------------- 选项 UI ---------------- */
    showChoice(kind) {
      if (this.uiOpen) return;
      this.uiOpen = true;
      this.physics.pause();
      this.player.body.setVelocity(0, 0);
      const layer = this.add.container(0, 0).setScrollFactor(0).setDepth(200);
      const dim = this.add.rectangle(AE.W / 2, AE.H / 2, AE.W, AE.H, 0x050403, 0.82);
      layer.add(dim);
      const title = this.add.text(AE.W / 2, 84, kind === 'core' ? '选择你的核心烙印' : 'Boss 的遗物', {
        fontFamily: '"Noto Serif CJK SC",serif', fontSize: '26px', color: '#f3ece0'
      }).setOrigin(0.5);
      const sub = this.add.text(AE.W / 2, 116, kind === 'core' ? '它决定这一局怎么玩。10 分钟内你会感觉到它。' : '从三件中取一件', {
        fontFamily: '"Noto Sans CJK SC",sans-serif', fontSize: '13px', color: '#c9b08a'
      }).setOrigin(0.5);
      layer.add([title, sub]);

      const pool = kind === 'core'
        ? ['split', 'burn', 'chain', 'frostCore', 'dashCharge', 'thorns', 'berserk', 'lifesteal']
        : Object.keys(AE.AFFIX_DEF);
      let opts = AE.shuffle(pool.filter((id) => !this.player.affixes.has(id))).slice(0, 3);
      if (opts.length === 0) opts = ['vampire', 'magnet', 'pierce'];

      const cardW = 240, cardH = 220;
      const cards = [];
      const drawCards = () => {
        cards.forEach((c) => c.destroy());
        cards.length = 0;
        opts.forEach((id, i) => {
          const x = AE.W / 2 + (i - 1) * (cardW + 26);
          const y = 300;
          const d = AE.AFFIX_DEF[id];
          const c = this.add.container(x, y);
          const bg = this.add.rectangle(0, 0, cardW, cardH, 0x171310, 0.96).setStrokeStyle(2, 0x5b544b);
          const tag = this.add.text(0, -cardH / 2 + 18, d.tag, { fontFamily: 'serif', fontSize: '11px', color: '#ffd86b' }).setOrigin(0.5);
          const nm = this.add.text(0, -42, d.name, { fontFamily: '"Noto Serif CJK SC",serif', fontSize: '22px', color: '#f3ece0' }).setOrigin(0.5);
          const ds = this.add.text(0, 34, d.desc, { fontFamily: '"Noto Sans CJK SC",sans-serif', fontSize: '13px', color: '#c9b08a', align: 'center', wordWrap: { width: cardW - 36 } }).setOrigin(0.5);
          const key = this.add.text(0, cardH / 2 - 20, '[' + (i + 1) + ']', { fontFamily: 'serif', fontSize: '12px', color: '#6e655b' }).setOrigin(0.5);
          c.add([bg, tag, nm, ds, key]);
          c.setSize(cardW, cardH);
          c.setInteractive(new Phaser.Geom.Rectangle(-cardW / 2, -cardH / 2, cardW, cardH), Phaser.Geom.Rectangle.Contains);
          c.on('pointerover', () => bg.setStrokeStyle(2, 0xffc24a));
          c.on('pointerout', () => bg.setStrokeStyle(2, 0x5b544b));
          c.on('pointerdown', () => choose(i));
          layer.add(c);
          cards.push(c);
          c.setAlpha(0);
          c.y = y + 24;
          this.tweens.add({ targets: c, alpha: 1, y, duration: 220, delay: i * 70 });
        });
        const rb = this.add.text(AE.W / 2, 470, '重掷（剩余 ' + this.run.rerolls + '）  [R]', {
          fontFamily: '"Noto Sans CJK SC",sans-serif', fontSize: '13px', color: this.run.rerolls > 0 ? '#ffd86b' : '#5b544b'
        }).setOrigin(0.5).setInteractive({ useHandCursor: true });
        rb.on('pointerdown', () => { if (this.run.rerolls > 0) { this.run.rerolls--; opts = AE.shuffle(pool.filter((id) => !this.player.affixes.has(id) && !opts.includes(id))).slice(0, 3); if (!opts.length) opts = AE.shuffle(pool).slice(0, 3); drawCards(); } });
        layer.add(rb);
        cards.push(rb);
      };

      const choose = (i) => {
        if (!this.uiOpen) return;
        const id = opts[i];
        this.uiOpen = false;
        this.physics.resume();
        layer.destroy(true);
        if (id) this.grantAffix(id);
        else this.player.heal(15);
        this.onChoiceDone(kind);
      };

      drawCards();
      this._choiceLayer = layer;
      this._choose = choose;
      this._keyChoice = (n) => { if (this.uiOpen && n <= opts.length) choose(n - 1); };
      this.input.keyboard.on('keydown-ONE', this._keyOne = () => this._keyChoice(1));
      this.input.keyboard.on('keydown-TWO', this._keyTwo = () => this._keyChoice(2));
      this.input.keyboard.on('keydown-THREE', this._keyThree = () => this._keyChoice(3));
      this.input.keyboard.on('keydown-R', this._keyR = () => {
        if (this.run.rerolls > 0) { this.run.rerolls--; opts = AE.shuffle(pool.filter((id) => !opts.includes(id))).slice(0, 3); drawCards(); }
      });
    }

    onChoiceDone(kind) {
      if (this._keyOne) this.input.keyboard.off('keydown-ONE', this._keyOne);
      if (this._keyTwo) this.input.keyboard.off('keydown-TWO', this._keyTwo);
      if (this._keyThree) this.input.keyboard.off('keydown-THREE', this._keyThree);
      if (this._keyR) this.input.keyboard.off('keydown-R', this._keyR);
      if (kind === 'core') {
        const r = this.rooms[3];
        r.cleared = true;
        this.showMessage('烙印已嵌入', '继续深入 · 下一厅是精英');
      } else {
        this.onVictory();
      }
    }

    /* ---------------- Boss / 胜负 ---------------- */
    onBossPhase(phase) {
      AE.Sfx.play('boss');
      this.cameras.main.shake(150, 0.008);
      this.showMessage('阶段 ' + phase, phase === 2 ? '钟摆开始加速' : '终末十二钟');
      const p = this.boss;
      if (p) this.sparks.emit(p.x, p.y, { count: 50, color: 0xffd86b, speed: 260, life: 0.7, size: 4 });
    }

    bossSweep(boss, angle, arcDeg, r, dmg) {
      const half = (arcDeg * Math.PI / 180) / 2;
      this.sparks.emit(boss.x + Math.cos(angle) * 80, boss.y + Math.sin(angle) * 80, { count: 40, color: C.amber, speed: 300, life: 0.5, size: 3.4, angle, spread: arcDeg * Math.PI / 180 });
      this.shakeCam(140, 0.005);
      if (AE.dist(boss.x, boss.y, this.player.x, this.player.y) < r + 14) {
        const a = Math.atan2(this.player.y - boss.y, this.player.x - boss.x);
        if (Math.abs(AE.angleDiff(a, angle)) < half) {
          this.damageCause = '钟摆横扫';
          this.player.takeDamage(dmg);
        }
      }
    }

    lineStrike(x, y, angle, len, w, dmg, dur) {
      const g = this.add.graphics().setDepth(19).setBlendMode(Phaser.BlendModes.ADD);
      g.lineStyle(w, C.amber, 0.35);
      g.beginPath();
      g.moveTo(x - Math.cos(angle) * len / 2, y - Math.sin(angle) * len / 2);
      g.lineTo(x + Math.cos(angle) * len / 2, y + Math.sin(angle) * len / 2);
      g.strokePath();
      g.lineStyle(4, 0xfff3c4, 0.9);
      g.strokePath();
      this.tweens.add({ targets: g, alpha: 0, duration: 260, onComplete: () => g.destroy() });
      // 判定：点到线段距离
      const dx = Math.cos(angle), dy = Math.sin(angle);
      const px = this.player.x - x, py = this.player.y - y;
      const t = AE.clamp(px * dx + py * dy, -len / 2, len / 2);
      const cx = x + dx * t, cy = y + dy * t;
      if (AE.dist(this.player.x, this.player.y, cx, cy) < w / 2 + 12) {
        this.damageCause = '钟摆光束';
        this.player.takeDamage(dmg);
      }
      this.shakeCam(120, 0.004);
    }

    aoeDamage(x, y, r, dmg, opts) {
      const o = opts || {};
      if (o.hostile) {
        if (AE.dist(x, y, this.player.x, this.player.y) < r + 12) {
          this.damageCause = '敌人的爆炸';
          this.player.takeDamage(dmg);
        }
      } else {
        for (const e of this.roomEnemies) if (e.alive && AE.dist(x, y, e.x, e.y) < r + e.radius) this.dealDamage(e, dmg, { knock: 140, angle: Math.atan2(e.y - y, e.x - x) });
      }
      this.sparks.emit(x, y, { count: 30, color: C.fire, speed: 260, life: 0.5, size: 4 });
      this.shakeCam(120, 0.005);
    }

    onVictory() {
      if (this.over) return;
      this.over = true;
      this.physics.pause();
      AE.Sfx.play('win');
      this.awardEmbers(60);
      const layer = this.add.container(0, 0).setScrollFactor(0).setDepth(210);
      layer.add(this.add.rectangle(AE.W / 2, AE.H / 2, AE.W, AE.H, 0x050403, 0.85));
      layer.add(this.add.text(AE.W / 2, 150, '钟摆已停', { fontFamily: '"Noto Serif CJK SC",serif', fontSize: '42px', color: '#ffd86b' }).setOrigin(0.5));
      layer.add(this.add.text(AE.W / 2, 208, '你走完了余烬回廊的第一层。', { fontFamily: '"Noto Sans CJK SC",sans-serif', fontSize: '15px', color: '#c9b08a' }).setOrigin(0.5));
      layer.add(this.add.text(AE.W / 2, 300, this.runSummary(), { fontFamily: '"Noto Sans CJK SC",sans-serif', fontSize: '15px', color: '#e8e2d6', align: 'center', lineSpacing: 10 }).setOrigin(0.5));
      layer.add(this.add.text(AE.W / 2, 400, '按 R 重新点燃 · 按 Esc 返回圣所', { fontFamily: '"Noto Sans CJK SC",sans-serif', fontSize: '13px', color: '#6e655b' }).setOrigin(0.5));
      this.finishLayer = layer;
      this.input.keyboard.once('keydown-R', () => this.scene.restart());
      this.input.keyboard.once('keydown-ESC', () => this.scene.start('menu'));
    }

    awardEmbers(base) {
      const earned = base + Math.floor(this.run.embers * 0.6) + this.run.kills;
      this.earned = earned;
      AE.Meta.addEmbers(earned);
      AE.Meta.data.best = Math.max(AE.Meta.data.best || 0, this.rooms.filter((r) => r.entered).length);
      AE.Meta.save();
      return earned;
    }

    onPlayerDeath() {
      if (this.over) return;
      this.over = true;
      this.physics.pause();
      AE.Sfx.play('death');
      this.cameras.main.shake(200, 0.006);
      this.awardEmbers(24 + this.rooms.filter((r) => r.cleared).length * 6);
      const layer = this.add.container(0, 0).setScrollFactor(0).setDepth(210);
      layer.add(this.add.rectangle(AE.W / 2, AE.H / 2, AE.W, AE.H, 0x050403, 0.86));
      layer.add(this.add.text(AE.W / 2, 132, '余烬熄灭', { fontFamily: '"Noto Serif CJK SC",serif', fontSize: '40px', color: '#ff6b6b' }).setOrigin(0.5));
      layer.add(this.add.text(AE.W / 2, 180, '死因：' + (this.damageCause || '回廊的敌人'), { fontFamily: '"Noto Sans CJK SC",sans-serif', fontSize: '14px', color: '#c9b08a' }).setOrigin(0.5));
      layer.add(this.add.text(AE.W / 2, 268, this.runSummary(), { fontFamily: '"Noto Sans CJK SC",sans-serif', fontSize: '15px', color: '#e8e2d6', align: 'center', lineSpacing: 10 }).setOrigin(0.5));
      layer.add(this.add.text(AE.W / 2, 340, '下一步：' + this.nextGoal(), { fontFamily: '"Noto Sans CJK SC",sans-serif', fontSize: '14px', color: '#ffd86b', align: 'center', wordWrap: { width: 520 } }).setOrigin(0.5));
      layer.add(this.add.text(AE.W / 2, 410, '按 R 重新点燃 · 按 Esc 返回圣所', { fontFamily: '"Noto Sans CJK SC",sans-serif', fontSize: '13px', color: '#6e655b' }).setOrigin(0.5));
      this.finishLayer = layer;
      this.input.keyboard.once('keydown-R', () => this.scene.restart());
      this.input.keyboard.once('keydown-ESC', () => this.scene.start('menu'));
    }

    runSummary() {
      const mins = Math.max(1, Math.round((this.time.now - this.run.start) / 60000));
      return '抵达第 ' + this.rooms.filter((r) => r.entered).length + ' 厅 / 7　·　击杀 ' + this.run.kills + '　·　用时 ' + mins + ' 分钟\n本次回收余烬 +' + (this.earned || 0);
    }

    nextGoal() {
      const un = AE.META_DEF.find((d) => !AE.Meta.has(d.id));
      if (un) {
        const need = Math.max(0, un.cost - AE.Meta.data.embers);
        return '再攒 ' + need + ' 余烬，解锁【' + un.name + '】：' + un.desc;
      }
      return '尝试全程不死亡，或挑战更高契约（下一版本）。';
    }

    togglePause() {
      if (this.over || this.uiOpen) return;
      this.uiOpen = true;
      this.physics.pause();
      const layer = this.add.container(0, 0).setScrollFactor(0).setDepth(205);
      layer.add(this.add.rectangle(AE.W / 2, AE.H / 2, AE.W, AE.H, 0x050403, 0.7));
      layer.add(this.add.text(AE.W / 2, 240, '暂停', { fontFamily: '"Noto Serif CJK SC",serif', fontSize: '34px', color: '#f3ece0' }).setOrigin(0.5));
      layer.add(this.add.text(AE.W / 2, 300, 'Esc 继续 · 关闭页面即退出', { fontFamily: '"Noto Sans CJK SC",sans-serif', fontSize: '14px', color: '#c9b08a' }).setOrigin(0.5));
      this.pauseLayer = layer;
      this.input.keyboard.once('keydown-ESC', () => {
        layer.destroy(true);
        this.uiOpen = false;
        this.physics.resume();
      });
    }

    /* ---------------- 绘制 ---------------- */
    drawTelegraphs() {
      const g = this.teleGfx || (this.teleGfx = this.add.graphics().setDepth(2));
      g.clear();
      for (const e of this.roomEnemies) {
        const t = e.tele;
        if (!t) continue;
        if (t.kind === 'circle') {
          g.lineStyle(2, C.amber, 0.9);
          g.strokeCircle(t.x, t.y, t.r);
          g.fillStyle(C.amber, 0.10 + 0.10 * (t.prog || 0));
          g.fillCircle(t.x, t.y, t.r * ((t.prog || 0) * 0.9 + 0.1));
        } else if (t.kind === 'line') {
          g.fillStyle(C.amber, 0.10);
          g.lineStyle(2, C.amber, 0.8);
          const dx = Math.cos(t.angle), dy = Math.sin(t.angle);
          const x2 = t.x + dx * t.len, y2 = t.y + dy * t.len;
          const px = -dy * t.w / 2, py = dx * t.w / 2;
          g.beginPath();
          g.moveTo(t.x + px, t.y + py);
          g.lineTo(x2 + px, y2 + py);
          g.lineTo(x2 - px, y2 - py);
          g.lineTo(t.x - px, t.y - py);
          g.closePath();
          g.fillPath();
          g.strokePath();
        } else if (t.kind === 'cone') {
          const half = (t.arc * Math.PI / 180) / 2;
          g.fillStyle(C.amber, 0.10);
          g.beginPath();
          g.moveTo(t.x, t.y);
          g.arc(t.x, t.y, t.r, t.angle - half, t.angle + half, false);
          g.closePath();
          g.fillPath();
          g.lineStyle(2, C.amber, 0.85);
          g.beginPath();
          g.arc(t.x, t.y, t.r, t.angle - half, t.angle + half, false);
          g.strokePath();
        }
      }
      // 火/冰区域
      for (const z of this.zones) {
        if (z.kind === 'fire') {
          g.fillStyle(C.fire, 0.10 + Math.random() * 0.04);
          g.fillCircle(z.x, z.y, z.r);
          g.lineStyle(1, C.fireLight, 0.4);
          g.strokeCircle(z.x, z.y, z.r);
        } else if (z.kind === 'ice') {
          g.fillStyle(C.ice, 0.12);
          g.fillCircle(z.x, z.y, z.r);
          g.lineStyle(1, 0xa8ecff, 0.4);
          g.strokeCircle(z.x, z.y, z.r);
        }
      }
    }

    drawHud() {
      const g = this.hudGfx;
      const p = this.player;
      g.clear();
      // HP
      const x = 24, y = 28, w = 220, h = 14;
      g.fillStyle(0x000000, 0.6); g.fillRect(x - 2, y - 2, w + 4, h + 4);
      g.fillStyle(0x2a1517, 1); g.fillRect(x, y, w, h);
      const hpw = Math.max(0, w * (p.hp / p.maxHp));
      g.fillStyle(0xd94b4b, 1); g.fillRect(x, y, hpw, h);
      g.fillStyle(0xff8a6b, 0.55); g.fillRect(x, y, hpw, 4);
      // 护盾
      if (p.shield > 0) {
        g.fillStyle(0x57ffb0, 0.65);
        g.fillRect(x, y + h + 2, w * (p.shield / 30), 3);
      }
      // 战意
      const fy = y + h + 8;
      g.fillStyle(0x000000, 0.5); g.fillRect(x, fy, w, 7);
      g.fillStyle(0xffc24a, 0.9); g.fillRect(x, fy, w * (p.fervor / 100), 7);
      // 冲刺
      for (let i = 0; i < p.dashMax; i++) {
        const dx = x + i * 18;
        g.fillStyle(i < p.dashCharges ? 0x9fe8ff : 0x3a3a3a, 0.95);
        g.fillRect(dx, fy + 12, 14, 5);
      }
      this.hpText.setText(Math.ceil(p.hp) + ' / ' + Math.round(p.maxHp));
      this.roomText.setText('回廊 ' + this.rooms.filter((r) => r.entered).length + ' / 7');
      this.emberText.setText('◆ ' + this.run.embers + '　余烬 ' + AE.Meta.data.embers);

      const cds = [p.skillCd.q, p.skillCd.e, p.skillCd.c, p.fervor < 100 ? -1 : 0];
      this.slots.forEach((s, i) => {
        const cd = cds[i];
        if (i === 3) {
          s.cd.setText(cd === -1 ? '战意 ' + Math.floor(p.fervor) : '就绪');
          s.cd.setColor(cd === -1 ? '#8a7a5a' : '#57ffb0');
        } else if (cd > 0) {
          s.cd.setText(Math.ceil(cd).toString());
          s.cd.setColor('#ff6b6b');
        } else {
          s.cd.setText('');
        }
        s.box.setFillStyle(0x120e0c, 0.72);
        s.box.setStrokeStyle(1, cd > 0 ? 0x3a2a22 : 0x5b544b);
      });
    }

    drawBossBar() {
      const g = this.bossBar;
      g.clear();
      if (!this.boss || !this.boss.alive) { this.bossName.setAlpha(0); return; }
      const w = 460, x = (AE.W - w) / 2, y = 44;
      g.fillStyle(0x000000, 0.6); g.fillRect(x - 3, y - 3, w + 6, 14);
      g.fillStyle(0x2a1517, 1); g.fillRect(x, y, w, 8);
      g.fillStyle(0xff3b4e, 1); g.fillRect(x, y, w * (this.boss.hp / this.boss.maxHp), 8);
      g.fillStyle(0xffd86b, 0.6); g.fillRect(x, y, w * (this.boss.hp / this.boss.maxHp), 2);
      this.bossName.setAlpha(1).setText('钟摆主教 · 阶段 ' + this.boss.phase);
    }

    floatText(x, y, str, color, size) {
      if (this._ftCount > 24) return;
      this._ftCount = (this._ftCount || 0) + 1;
      const t = this.add.text(x, y, str, {
        fontFamily: '"Noto Sans CJK SC",sans-serif', fontSize: (size || 12) + 'px',
        color: '#' + (color || 0xffffff).toString(16).padStart(6, '0'), stroke: '#000', strokeThickness: 3
      }).setOrigin(0.5).setDepth(40);
      this.tweens.add({
        targets: t, y: y - 28, alpha: 0, duration: 680, ease: 'Cubic.easeOut',
        onComplete: () => { t.destroy(); this._ftCount--; }
      });
    }

    shakeCam(ms, intensity) {
      this.cameras.main.shake(Math.min(ms, T.shakeMaxMs), Math.min(intensity, 0.008));
    }

    onMagic() {}
  };
})();
