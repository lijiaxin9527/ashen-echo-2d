/* 余烬回廊 — 启动场景 / 菜单 / 配置 */
(function () {
  'use strict';
  const AE = window.AE;

  class BootScene extends Phaser.Scene {
    constructor() { super('boot'); }

    create() {
      this.makeTextures();
      const hint = document.getElementById('boot-hint');
      if (hint) hint.classList.add('hide');
      this.scene.start('menu');
    }

    gfx() { return this.make.graphics({ x: 0, y: 0, add: false }); }

    makeTextures() {
      const g = this.gfx();
      g.fillStyle(0xffffff, 1).fillRect(0, 0, 4, 4);
      g.generateTexture('pixel', 4, 4);
      g.clear();

      // 柔和光点
      const spark = this.textures.createCanvas('spark', 16, 16);
      let ctx = spark.getContext();
      let grd = ctx.createRadialGradient(8, 8, 0, 8, 8, 8);
      grd.addColorStop(0, 'rgba(255,255,255,1)');
      grd.addColorStop(0.45, 'rgba(255,255,255,.75)');
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grd; ctx.fillRect(0, 0, 16, 16);
      spark.refresh();

      const glow = this.textures.createCanvas('glow', 128, 128);
      ctx = glow.getContext();
      grd = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      grd.addColorStop(0, 'rgba(255,255,255,.85)');
      grd.addColorStop(0.35, 'rgba(255,255,255,.28)');
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grd; ctx.fillRect(0, 0, 128, 128);
      glow.refresh();

      const vig = this.textures.createCanvas('vignette', AE.W, AE.H);
      ctx = vig.getContext();
      grd = ctx.createRadialGradient(AE.W / 2, AE.H / 2, AE.H * 0.28, AE.W / 2, AE.H / 2, AE.H * 0.78);
      grd.addColorStop(0, 'rgba(0,0,0,0)');
      grd.addColorStop(0.7, 'rgba(0,0,0,.35)');
      grd.addColorStop(1, 'rgba(0,0,0,.85)');
      ctx.fillStyle = grd; ctx.fillRect(0, 0, AE.W, AE.H);
      vig.refresh();

      // 玩家 30x36
      g.clear();
      g.fillStyle(0x101a1d, 1); g.fillEllipse(15, 26, 22, 16);
      g.fillStyle(0x1d3a42, 1); g.fillEllipse(15, 22, 18, 18);
      g.fillStyle(0x2b6f7d, 1); g.fillRect(9, 10, 12, 14);
      g.fillStyle(0x9fe8ff, 1); g.fillCircle(15, 10, 6);
      g.fillStyle(0x0b1416, 1); g.fillRect(12, 9, 6, 2);
      g.fillStyle(0xe8e2d6, 1); g.fillRect(22, 18, 7, 2);
      g.fillStyle(0xffd86b, 1); g.fillRect(26, 18, 3, 2);
      g.generateTexture('player', 30, 36);

      // 方向楔形
      g.clear();
      g.fillStyle(0xffffff, 1);
      g.beginPath(); g.moveTo(0, 2); g.lineTo(12, 8); g.lineTo(0, 14); g.closePath(); g.fillPath();
      g.generateTexture('wedge', 14, 16);

      // 阴影
      g.clear();
      g.fillStyle(0x000000, 0.5); g.fillEllipse(14, 5, 24, 10);
      g.generateTexture('shadow', 28, 10);

      // 烬尸
      g.clear();
      g.fillStyle(0x3a1418, 1); g.fillEllipse(12, 14, 16, 12);
      g.fillStyle(0xff6b5a, 1); g.fillCircle(12, 11, 7);
      g.fillStyle(0x1b0a0a, 1); g.fillRect(8, 10, 2, 2); g.fillRect(14, 10, 2, 2);
      g.fillStyle(0xffb03a, 1); g.fillRect(5, 4, 2, 5); g.fillRect(17, 4, 2, 5);
      g.generateTexture('enemy_husk', 24, 24);

      // 弓手
      g.clear();
      g.fillStyle(0x2a1636, 1); g.fillTriangle(13, 2, 3, 32, 23, 32);
      g.fillStyle(0xd06bff, 1); g.fillCircle(13, 10, 6);
      g.fillStyle(0x1b0a22, 1); g.fillRect(10, 9, 2, 2); g.fillRect(14, 9, 2, 2);
      g.fillStyle(0xe8e2d6, 1); g.fillRect(22, 14, 2, 10);
      g.generateTexture('enemy_archer', 26, 34);

      // 自爆
      g.clear();
      g.fillStyle(0x3a2a10, 1); g.fillCircle(12, 12, 11);
      g.fillStyle(0xffb03a, 1); g.fillCircle(12, 12, 8);
      g.fillStyle(0x2a1a08, 1); g.fillCircle(9, 10, 1.6); g.fillCircle(15, 10, 1.6);
      g.fillStyle(0xff3b4e, 1); g.fillRect(11, 0, 2, 5);
      g.generateTexture('enemy_bomber', 24, 24);

      // 修士
      g.clear();
      g.fillStyle(0x1b0a0d, 1); g.fillEllipse(24, 36, 40, 26);
      g.fillStyle(0x8e1b2a, 1); g.fillRoundedRect(8, 8, 32, 34, 6);
      g.fillStyle(0x2a0e12, 1); g.fillRect(16, 6, 16, 12);
      g.fillStyle(0xff3b4e, 1); g.fillRect(19, 12, 3, 3); g.fillRect(26, 12, 3, 3);
      g.fillStyle(0xc9b08a, 1); g.fillRect(6, 30, 36, 4);
      g.generateTexture('enemy_brute', 48, 52);

      // 召唤者
      g.clear();
      g.fillStyle(0x14260e, 1); g.fillEllipse(15, 22, 24, 20);
      g.fillStyle(0x8fe04a, 1); g.fillCircle(15, 12, 7);
      g.fillStyle(0x0a1406, 1); g.fillRect(11, 11, 2, 2); g.fillRect(17, 11, 2, 2);
      g.fillStyle(0x8fe04a, 1); g.fillRect(4, 24, 3, 8); g.fillRect(23, 24, 3, 8);
      g.generateTexture('enemy_summoner', 30, 34);

      // Boss
      g.clear();
      g.fillStyle(0x120d0a, 1); g.fillEllipse(42, 78, 74, 30);
      g.fillStyle(0x2a1517, 1); g.fillTriangle(42, 8, 8, 88, 76, 88);
      g.fillStyle(0x8e1b2a, 1); g.fillRect(22, 40, 40, 40);
      g.fillStyle(0xffd86b, 1); g.fillRect(28, 30, 28, 6);
      g.fillStyle(0x0b0908, 1); g.fillCircle(42, 30, 13);
      g.fillStyle(0xffc24a, 1); g.fillCircle(37, 30, 3); g.fillCircle(47, 30, 3);
      g.fillStyle(0xffc24a, 1); g.fillRect(68, 18, 4, 56); g.fillCircle(70, 76, 7);
      g.generateTexture('boss', 84, 96);

      // 刀刃
      g.clear();
      g.fillStyle(0xe8e2d6, 1);
      g.beginPath(); g.moveTo(2, 5); g.lineTo(26, 2); g.lineTo(20, 9); g.closePath(); g.fillPath();
      g.fillStyle(0x9fe8ff, 0.8); g.fillRect(2, 5, 12, 1);
      g.generateTexture('blade', 28, 12);

      // 弹丸
      const orb = this.textures.createCanvas('orb', 16, 16);
      ctx = orb.getContext();
      grd = ctx.createRadialGradient(8, 8, 0, 8, 8, 8);
      grd.addColorStop(0, 'rgba(255,255,255,1)');
      grd.addColorStop(0.5, 'rgba(255,255,255,.8)');
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grd; ctx.fillRect(0, 0, 16, 16);
      ctx.fillStyle = 'rgba(255,255,255,.95)';
      ctx.beginPath(); ctx.arc(8, 8, 3, 0, 7); ctx.fill();
      orb.refresh();

      // 余烬 / 心 / 遗物 / 冰刺
      g.clear();
      g.fillStyle(0xffd86b, 1); g.fillTriangle(6, 0, 12, 8, 6, 14); g.fillTriangle(6, 0, 0, 8, 6, 14);
      g.generateTexture('ember', 12, 14);

      g.clear();
      g.fillStyle(0xff5a6a, 1);
      g.beginPath();
      g.arc(4, 4, 4, Math.PI, 0); g.arc(10, 4, 4, Math.PI, 0);
      g.lineTo(7, 14); g.closePath(); g.fillPath();
      g.fillStyle(0xffb0b8, 0.7); g.fillCircle(4, 4, 2);
      g.generateTexture('heart', 14, 15);

      g.clear();
      g.fillStyle(0xb36bff, 1);
      g.beginPath(); g.moveTo(7, 0); g.lineTo(14, 7); g.lineTo(7, 14); g.lineTo(0, 7); g.closePath(); g.fillPath();
      g.fillStyle(0xe0b3ff, 0.9); g.fillTriangle(7, 2, 12, 7, 7, 12);
      g.generateTexture('relic', 14, 14);

      g.clear();
      g.fillStyle(0x57c8ff, 1);
      g.beginPath(); g.moveTo(6, 0); g.lineTo(12, 26); g.lineTo(6, 20); g.lineTo(0, 26); g.closePath(); g.fillPath();
      g.fillStyle(0xffffff, 0.85); g.fillTriangle(6, 2, 8, 18, 6, 12);
      g.generateTexture('shard', 12, 26);

      // 门栅
      g.clear();
      for (let i = 0; i < 6; i++) {
        g.fillStyle(i % 2 ? 0xffc24a : 0xff8a3a, 0.55 + (i % 2) * 0.2);
        g.fillRect(3 + i * 2.4, 0, 1.2, 96);
      }
      g.fillStyle(0xffc24a, 0.16); g.fillRect(0, 0, 20, 96);
      g.generateTexture('gate', 20, 96);

      // 地砖
      g.clear();
      g.fillStyle(0x2b2520, 1); g.fillRect(0, 0, 40, 40);
      g.fillStyle(0x211c18, 1); g.fillRect(0, 0, 40, 2); g.fillRect(0, 0, 2, 40);
      g.fillStyle(0x2a2420, 1); g.fillRect(3, 3, 34, 1);
      for (let i = 0; i < 10; i++) {
        g.fillStyle(i % 2 ? 0x1e1916 : 0x2c2521, 1);
        g.fillRect(Math.random() * 38, Math.random() * 38, 2, 1);
      }
      g.fillStyle(0x191411, 1); g.fillRect(26, 10, 1, 12); g.fillRect(12, 28, 8, 1);
      g.generateTexture('floor', 40, 40);

      g.destroy();
    }
  }

  /* ------------------------------ 菜单 ------------------------------ */
  class MenuScene extends Phaser.Scene {
    constructor() { super('menu'); }

    create() {
      this._starting = false;
      this.cameras.main.setBackgroundColor(0x0b0908);
      // 背景余烬
      this.add.tileSprite(0, 0, AE.W, AE.H, 'floor').setOrigin(0).setAlpha(0.5);
      this.add.image(AE.W / 2, AE.H / 2, 'vignette').setAlpha(0.9);
      for (let i = 0; i < 26; i++) {
        const x = Math.random() * AE.W, y = AE.H + Math.random() * 100;
        const s = this.add.image(x, y, 'spark').setTint(0xff8a3a).setAlpha(0.15 + Math.random() * 0.3).setScale(0.4 + Math.random() * 0.8).setBlendMode(Phaser.BlendModes.ADD);
        this.tweens.add({ targets: s, y: -20, alpha: 0, duration: 5000 + Math.random() * 6000, repeat: -1, delay: Math.random() * 3000 });
      }

      this.add.text(AE.W / 2, 104, '灰 烬 回 响', {
        fontFamily: '"Noto Serif CJK SC",serif', fontSize: '52px', color: '#f3ece0',
        stroke: '#0b0908', strokeThickness: 8
      }).setOrigin(0.5);
      this.add.text(AE.W / 2, 152, 'A S H E N   E C H O', {
        fontFamily: 'Georgia,serif', fontSize: '13px', color: '#9a6b2f', letterSpacing: 6
      }).setOrigin(0.5);
      this.add.text(AE.W / 2, 194, '把 Boss 的心脏挖出来，嵌进你的技能里。', {
        fontFamily: '"Noto Serif CJK SC",serif', fontSize: '15px', color: '#c9b08a'
      }).setOrigin(0.5);

      const btnBg = this.add.rectangle(AE.W / 2, 262, 250, 54, 0x1a1208, 0.9).setStrokeStyle(2, 0xffc24a);
      const btnTx = this.add.text(AE.W / 2, 262, '点燃余烬 · 开始', {
        fontFamily: '"Noto Serif CJK SC",serif', fontSize: '20px', color: '#ffd86b'
      }).setOrigin(0.5);
      btnBg.setInteractive({ useHandCursor: true });
      btnBg.on('pointerover', () => btnBg.setFillStyle(0x2a1c0c, 0.95));
      btnBg.on('pointerout', () => btnBg.setFillStyle(0x1a1208, 0.9));
      btnBg.on('pointerdown', () => this.startRun());
      this.add.text(AE.W / 2, 298, 'Enter / 空格　·　垂直切片 v0.1', {
        fontFamily: 'Georgia,serif', fontSize: '11px', color: '#6e655b'
      }).setOrigin(0.5);

      // 操作
      const ctrl = [
        ['WASD / 左摇杆', '八方向移动（斜向已归一化）'],
        ['鼠标 / 右摇杆', '独立瞄准'],
        ['左键 / J / RT', '三段挥砍'],
        ['空格 / B', '冲刺（0.16s 无敌帧）'],
        ['Q E C', '烬火突进 / 扇刃 / 冰刺'],
        ['R', '终末审判（100 战意）']
      ];
      ctrl.forEach((row, i) => {
        const y = 344 + i * 22;
        this.add.text(232, y, row[0], { fontFamily: '"Noto Sans CJK SC",sans-serif', fontSize: '12px', color: '#8fd8e8', align: 'right' }).setOrigin(1, 0);
        this.add.text(252, y, row[1], { fontFamily: '"Noto Sans CJK SC",sans-serif', fontSize: '12px', color: '#8a8175' }).setOrigin(0, 0);
      });

      // 局外成长
      this.metaLayer = this.add.container(0, 0);
      this.buildMeta();

      const muteTx = this.add.text(AE.W - 20, 16, '音效 ' + (AE.Sfx.muted ? '关' : '开'), {
        fontFamily: '"Noto Sans CJK SC",sans-serif', fontSize: '11px', color: '#6e655b'
      }).setOrigin(1, 0).setInteractive({ useHandCursor: true });
      muteTx.on('pointerdown', () => {
        AE.Sfx.muted = !AE.Sfx.muted;
        muteTx.setText('音效 ' + (AE.Sfx.muted ? '关' : '开'));
      });
      if (AE.Meta.data.best) {
        this.add.text(AE.W - 20, 34, '最高抵达 第 ' + AE.Meta.data.best + ' 厅', {
          fontFamily: '"Noto Sans CJK SC",sans-serif', fontSize: '11px', color: '#6e655b'
        }).setOrigin(1, 0);
      }

      this.input.keyboard.on('keydown-ENTER', () => this.startRun());
      this.input.keyboard.on('keydown-SPACE', () => this.startRun());
      window.__GAME_READY__ = true;
    }

    buildMeta() {
      this.metaLayer.removeAll(true);
      const x0 = 640, y0 = 338;
      this.metaLayer.add(this.add.text(x0, y0 - 22, '圣所 · 余烬 ' + AE.Meta.data.embers, {
        fontFamily: '"Noto Serif CJK SC",serif', fontSize: '15px', color: '#ffd86b'
      }));
      AE.META_DEF.forEach((d, i) => {
        const owned = AE.Meta.has(d.id);
        const afford = AE.Meta.data.embers >= d.cost;
        const y = y0 + i * 42;
        const bg = this.add.rectangle(x0, y, 288, 34, 0x14100d, 0.9).setOrigin(0, 0.5)
          .setStrokeStyle(1, owned ? 0x57ffb0 : afford ? 0xffc24a : 0x3a332a);
        const nm = this.add.text(x0 + 10, y - 11, d.name, {
          fontFamily: '"Noto Sans CJK SC",sans-serif', fontSize: '12px', color: owned ? '#57ffb0' : '#e8e2d6'
        });
        const ds = this.add.text(x0 + 10, y + 2, d.desc, {
          fontFamily: '"Noto Sans CJK SC",sans-serif', fontSize: '9px', color: '#8a8175'
        });
        const cost = this.add.text(x0 + 278, y, owned ? '已解锁' : '◆ ' + d.cost, {
          fontFamily: 'Georgia,serif', fontSize: '11px', color: owned ? '#57ffb0' : afford ? '#ffd86b' : '#5b544b'
        }).setOrigin(1, 0.5);
        bg.setInteractive({ useHandCursor: true }).on('pointerdown', () => {
          if (AE.Meta.buy(d.id)) { AE.Sfx.play('choose'); this.buildMeta(); }
          else AE.Sfx.play('hurt');
        });
        this.metaLayer.add([bg, nm, ds, cost]);
      });
      // 强度预算提示
      this.metaLayer.add(this.add.text(x0, y0 + AE.META_DEF.length * 42 + 2, '永久强度预算 18% / 上限 20%（只影响开局，不替代操作）', {
        fontFamily: '"Noto Sans CJK SC",sans-serif', fontSize: '9px', color: '#5b544b'
      }));
    }

    startRun() {
      if (this._starting) return;
      this._starting = true;
      AE.Sfx.ensure();
      AE.Sfx.play('choose');
      this.scene.start('game');
    }
  }

  /* ------------------------------ 启动 ------------------------------ */
  const config = {
    type: Phaser.AUTO,
    parent: 'game',
    width: AE.W,
    height: AE.H,
    backgroundColor: '#0b0908',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    physics: { default: 'arcade', arcade: { debug: false, gravity: { x: 0, y: 0 } } },
    input: { gamepad: true, activePointers: 2 },
    scene: [BootScene, MenuScene, AE.GameScene],
    render: { antialias: true, pixelArt: false, roundPixels: false }
  };

  const game = new Phaser.Game(config);
  window.game = game;
  window.__GAME__ = game;
  window.onerror = function (msg, src, line, col, err) {
    window.__ERRORS__ = window.__ERRORS__ || [];
    window.__ERRORS__.push(String(msg) + ' @' + line + ':' + col);
    document.title = 'ERR: ' + msg;
  };
})();
