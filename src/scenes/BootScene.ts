import Phaser from 'phaser';

/**
 * BootScene — preloads all assets, then hands off to WorldMapScene.
 * Placeholder colored rectangles are generated in code so the game
 * runs before real art assets are ready. Replace the graphics.generate()
 * calls with this.load.image() once you have real PNGs.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  preload() {
    const { width, height } = this.scale;

    // ── Loading bar ──────────────────────────────────────────────────────────
    this.add.rectangle(width / 2, height / 2 + 40, 400, 20, 0x333333);
    const bar   = this.add.rectangle(width / 2 - 200, height / 2 + 40, 0, 20, 0xf5a623).setOrigin(0, 0.5);
    this.add.text(width / 2, height / 2, "Saw Khine Zan's Amazing Arakan Adventure", {
      fontFamily: 'Georgia, serif',
      fontSize: '28px',
      color: '#f5a623',
    }).setOrigin(0.5);
    this.add.text(width / 2, height / 2 - 40, 'Loading…', {
      fontFamily: 'Arial',
      fontSize: '18px',
      color: '#ffffff',
    }).setOrigin(0.5);

    this.load.on('progress', (value: number) => {
      bar.width = 400 * value;
    });

    // ── Quiz photo images — uncomment when you drop the files in ────────────
    // this.load.image('shitthaung',   'assets/images/shitthaung.jpg');
    // this.load.image('dukkanthein',  'assets/images/dukkanthein.jpg');
    // this.load.image('andaw_thein',  'assets/images/andaw_thein.jpg');
    // this.load.image('ngapali',      'assets/images/ngapali.jpg');
    // this.load.image('mote_ti',      'assets/images/mote_ti.jpg');

    // ── Background images ────────────────────────────────────────────────────
    this.load.image('bg_world1', 'assets/images/bg_world1.jpg');
    this.load.image('bg_world2', 'assets/images/bg_world2.jpg');
    this.load.image('bg_world3', 'assets/images/bg_world3.png');
    this.load.image('bg_world4', 'assets/images/bg_world4.jpg');
    this.load.image('bg_world5', 'assets/images/bg_world5.jpg');

    // ── Player spritesheet — 3 frames in 1 row, each 64×128 ─────────────────
    this.load.spritesheet('player', 'assets/images/player.png', {
      frameWidth: 64,
      frameHeight: 128,
    });

    // ── Enemy images (full Leonardo size, scaled down in GameScene) ───────────
    this.load.image('enemy_small', 'assets/images/enemy_small.png');
    this.load.image('enemy_big',   'assets/images/enemy_big.png');

    // ── Audio ────────────────────────────────────────────────────────────────
    // this.load.audio('bgm_menu',    'assets/audio/menu_theme.mp3');
    // this.load.audio('sfx_correct', 'assets/audio/correct.mp3');
    // this.load.audio('sfx_wrong',   'assets/audio/wrong.mp3');
    // this.load.audio('sfx_jump',    'assets/audio/jump.mp3');
  }

  create() {
    // Generate placeholder textures in code (white/colored rectangles).
    // These keep the game visual even before real art exists.
    this.generatePlaceholders();
    this.scene.start('WorldMapScene');
  }

  private generatePlaceholders() {
    // Quiz photo placeholders — used until real photos are dropped in
    const photoPlaceholders: Record<string, number> = {
      shitthaung:  0x8b6914,
      dukkanthein: 0x6b4c0e,
      andaw_thein: 0xc8a24b,
      ngapali:     0x56ccf2,
      mote_ti:     0xe84343,
    };

    for (const [key, color] of Object.entries(photoPlaceholders)) {
      if (!this.textures.exists(key)) {
        const gfx = this.make.graphics({ x: 0, y: 0 });
        gfx.fillStyle(color, 1);
        gfx.fillRect(0, 0, 320, 220);
        gfx.fillStyle(0xffffff, 0.15);
        gfx.fillRect(10, 10, 300, 200);
        gfx.generateTexture(key, 320, 220);
        gfx.destroy();
      }
    }

    // Running animation — 3 frames in 1 row
    this.anims.create({
      key: 'run',
      frames: this.anims.generateFrameNumbers('player', { start: 0, end: 2 }),
      frameRate: 8,
      repeat: -1,
    });

    // Real enemy images loaded in preload() — no placeholders needed

    // Question block placeholder
    if (!this.textures.exists('question_block')) {
      const gfx = this.make.graphics({ x: 0, y: 0 });
      gfx.fillStyle(0xf5a623, 1);
      gfx.fillRect(0, 0, 48, 48);
      gfx.fillStyle(0xffffff, 1);
      gfx.fillRect(4, 4, 40, 40);
      gfx.fillStyle(0x2c3e50, 1);
      gfx.fillRect(18, 10, 12, 28);
      gfx.fillRect(10, 10, 28, 10);
      gfx.generateTexture('question_block', 48, 48);
      gfx.destroy();
    }

    // Platform tile placeholder
    if (!this.textures.exists('platform')) {
      const gfx = this.make.graphics({ x: 0, y: 0 });
      gfx.fillStyle(0x7d5a3c, 1);
      gfx.fillRect(0, 0, 64, 32);
      gfx.fillStyle(0x5d8c3c, 1);
      gfx.fillRect(0, 0, 64, 8);
      gfx.lineStyle(1, 0x000000, 0.2);
      for (let i = 0; i < 4; i++) gfx.strokeRect(i * 16, 0, 16, 32);
      gfx.generateTexture('platform', 64, 32);
      gfx.destroy();
    }
  }
}
