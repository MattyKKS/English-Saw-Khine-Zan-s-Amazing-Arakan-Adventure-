import Phaser from 'phaser';
import type { Question } from '../types';

interface GameSceneData {
  world: number;
  stage: number;
  questions: Question[];
  accentColor: number;
  bgKey: string;
}

interface EnemyObj {
  sprite:      Phaser.GameObjects.Image;
  body:        Phaser.Physics.Arcade.Body;
  hp:          number;
  maxHp:       number;
  type:        'small' | 'big';
  question:    Question;
  inCombat:    boolean;
  defeated:    boolean;
  patrolLeft:  number;
  patrolRight: number;
  patrolDir:   number; // 1 = right, -1 = left
}

// ── World constants ────────────────────────────────────────────────────────────
const WORLD_W      = 4000;
const GROUND_Y     = 520;
const PLAYER_SPD   = 230;
const JUMP_VEL     = -720;
const GRAVITY      = 850;
const COMBAT_DIST  = 140;   // quiz triggers when enemy this close on ground
const AGGRO_DIST   = 380;   // enemy chases player when within this range
const PATROL_SPD   = 72;
const CHASE_SPD    = 115;

// Platform layout — spread across the world (x = center, y = top surface, w = width)
const PLATFORM_DEFS = [
  { x: 420,  y: 420, w: 180 },
  { x: 680,  y: 355, w: 150 },
  { x: 980,  y: 400, w: 165 },
  { x: 1280, y: 330, w: 145 },
  { x: 1580, y: 390, w: 170 },
  { x: 1880, y: 345, w: 155 },
  { x: 2200, y: 405, w: 165 },
  { x: 2520, y: 340, w: 145 },
  { x: 2820, y: 385, w: 175 },
  { x: 3140, y: 355, w: 150 },
  { x: 3450, y: 415, w: 180 },
  { x: 3750, y: 370, w: 160 },
];

export class GameScene extends Phaser.Scene {
  private data_!:      GameSceneData;
  private player!:     Phaser.GameObjects.Sprite;
  private playerBody!: Phaser.Physics.Arcade.Body;
  private bgTile!:     Phaser.GameObjects.TileSprite;
  private platforms!:  Phaser.Physics.Arcade.StaticGroup;
  private enemies:     EnemyObj[] = [];

  // Keyboard
  private cursors!:  Phaser.Types.Input.Keyboard.CursorKeys;
  private keyA!:     Phaser.Input.Keyboard.Key;
  private keyD!:     Phaser.Input.Keyboard.Key;
  private keyW!:     Phaser.Input.Keyboard.Key;

  // Mobile touch state
  private mobileLeft  = false;
  private mobileRight = false;

  // Game state
  private lives      = 3;
  private score      = 0;
  private isQuizOpen = false;
  private gameOver   = false;
  private stageWon   = false;

  // HUD refs (need setScrollFactor 0)
  private livesText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;

  constructor() {
    super({ key: 'GameScene' });
  }

  init(data: GameSceneData) {
    this.data_       = data;
    this.lives       = 3;
    this.score       = 0;
    this.isQuizOpen  = false;
    this.gameOver    = false;
    this.stageWon    = false;
    this.enemies     = [];
    this.mobileLeft  = false;
    this.mobileRight = false;
  }

  create() {
    const { width, height } = this.scale;

    // ── Camera & world bounds ─────────────────────────────────────────────────
    this.cameras.main.setBounds(0, 0, WORLD_W, height);
    this.physics.world.setBounds(0, 0, WORLD_W, height);

    // ── Background (parallax tileSprite fixed to camera) ─────────────────────
    this.bgTile = this.add.tileSprite(0, 0, width, height, this.data_.bgKey)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(0);

    // ── Ground & platforms ────────────────────────────────────────────────────
    this.platforms = this.physics.add.staticGroup();
    this.buildGround(height);
    this.buildPlatforms();

    // ── Player ────────────────────────────────────────────────────────────────
    this.buildPlayer();

    // ── Enemies (pre-placed based on questions) ───────────────────────────────
    this.placeEnemies();

    // ── Goal flag ─────────────────────────────────────────────────────────────
    this.buildGoal();

    // ── HUD (scroll-factor 0 = fixed to screen) ───────────────────────────────
    this.buildHUD(width);

    // ── Mobile on-screen controls ─────────────────────────────────────────────
    this.buildMobileControls(width, height);

    // ── Keyboard ─────────────────────────────────────────────────────────────
    this.cursors = this.input.keyboard!.createCursorKeys();
    this.keyA    = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.A);
    this.keyD    = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.D);
    this.keyW    = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.W);

    // ── Camera follow ─────────────────────────────────────────────────────────
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
  }

  update() {
    if (this.gameOver || this.stageWon) return;

    // Parallax: background scrolls at 40% of camera movement
    this.bgTile.tilePositionX = this.cameras.main.scrollX * 0.4;

    this.handlePlayerMovement();
    this.updateEnemies();
    this.checkStageComplete();

    this.livesText.setText('❤️'.repeat(Math.max(0, this.lives)));
    this.scoreText.setText(`Score: ${this.score}`);
  }

  // ── Player movement ────────────────────────────────────────────────────────

  private handlePlayerMovement() {
    if (this.isQuizOpen) return;

    const goLeft  = this.cursors.left.isDown  || this.keyA.isDown  || this.mobileLeft;
    const goRight = this.cursors.right.isDown || this.keyD.isDown  || this.mobileRight;
    const doJump  = Phaser.Input.Keyboard.JustDown(this.cursors.up)
                 || Phaser.Input.Keyboard.JustDown(this.cursors.space)
                 || Phaser.Input.Keyboard.JustDown(this.keyW);

    if (goLeft) {
      this.playerBody.setVelocityX(-PLAYER_SPD);
      this.player.setFlipX(true);
    } else if (goRight) {
      this.playerBody.setVelocityX(PLAYER_SPD);
      this.player.setFlipX(false);
    } else {
      this.playerBody.setVelocityX(0);
    }

    if (doJump && this.playerBody.blocked.down) {
      this.playerBody.setVelocityY(JUMP_VEL);
    }
  }

  // ── Enemy AI ───────────────────────────────────────────────────────────────

  private updateEnemies() {
    for (const enemy of this.enemies) {
      if (enemy.defeated || enemy.inCombat) continue;

      const dx   = this.player.x - enemy.sprite.x;
      const dist = Math.abs(dx);
      const dir  = dx > 0 ? 1 : -1;

      if (dist < COMBAT_DIST && this.playerBody.blocked.down) {
        // ── Enter combat ──────────────────────────────────────────────────────
        enemy.inCombat = true;
        enemy.body.setVelocityX(0);
        this.triggerCombat(enemy);

      } else if (dist < AGGRO_DIST) {
        // ── Chase player, face toward them ────────────────────────────────────
        enemy.body.setVelocityX(dir * CHASE_SPD);
        enemy.sprite.setFlipX(dir < 0);

      } else {
        // ── Patrol ───────────────────────────────────────────────────────────
        if (enemy.sprite.x >= enemy.patrolRight) enemy.patrolDir = -1;
        if (enemy.sprite.x <= enemy.patrolLeft)  enemy.patrolDir = 1;
        enemy.body.setVelocityX(enemy.patrolDir * PATROL_SPD);
        enemy.sprite.setFlipX(enemy.patrolDir < 0);
      }
    }
  }

  // ── Stage complete check ───────────────────────────────────────────────────

  private checkStageComplete() {
    const allDone = this.enemies.length > 0 &&
                    this.enemies.every(e => e.defeated);
    if (allDone && !this.stageWon) {
      this.stageWon = true;
      this.time.delayedCall(700, () => this.finishStage(true));
    }
  }

  // ── Build helpers ──────────────────────────────────────────────────────────

  private buildGround(height: number) {
    const gfx = this.add.graphics().setDepth(1);
    gfx.fillStyle(0x4a7c3f, 1);
    gfx.fillRect(0, GROUND_Y, WORLD_W, 10);
    gfx.fillStyle(0x6b4c2a, 1);
    gfx.fillRect(0, GROUND_Y + 10, WORLD_W, height - GROUND_Y);
    // Grass tufts
    for (let x = 0; x < WORLD_W; x += 64) {
      gfx.fillStyle(0x3a6c2f, 1);
      gfx.fillTriangle(x + 4, GROUND_Y, x + 14, GROUND_Y - 14, x + 24, GROUND_Y);
    }

    const ground = this.physics.add.staticImage(WORLD_W / 2, GROUND_Y + 16, 'platform');
    ground.setDisplaySize(WORLD_W, 32).setVisible(false).refreshBody();
    this.platforms.add(ground);
  }

  private buildPlatforms() {
    const gfx = this.add.graphics().setDepth(1);
    for (const d of PLATFORM_DEFS) {
      // Visual
      gfx.fillStyle(0x6b4c2a, 1);
      gfx.fillRoundedRect(d.x - d.w / 2, d.y, d.w, 22, 4);
      gfx.fillStyle(0x4a7c3f, 1);
      gfx.fillRect(d.x - d.w / 2, d.y, d.w, 8);
      // Grass tufts on platform
      for (let tx = d.x - d.w / 2 + 8; tx < d.x + d.w / 2; tx += 20) {
        gfx.fillStyle(0x3a6c2f, 1);
        gfx.fillTriangle(tx, d.y, tx + 6, d.y - 8, tx + 12, d.y);
      }
      // Physics body
      const plat = this.physics.add.staticImage(d.x, d.y + 11, 'platform');
      plat.setDisplaySize(d.w, 22).setVisible(false).refreshBody();
      this.platforms.add(plat);
    }
  }

  private buildPlayer() {
    // 64×128 frame, scale to ~90px tall
    const scale = 90 / 128;
    this.player = this.add.sprite(180, GROUND_Y - 50, 'player')
      .setScale(scale)
      .setDepth(5);
    this.player.play('run');

    this.physics.add.existing(this.player);
    this.playerBody = this.player.body as Phaser.Physics.Arcade.Body;
    this.playerBody.setGravityY(GRAVITY);
    this.playerBody.setCollideWorldBounds(true);
    this.playerBody.setSize(40, 110).setOffset(12, 10);

    this.physics.add.collider(this.player, this.platforms);
  }

  private placeEnemies() {
    const qs     = this.data_.questions;
    const count  = qs.length;
    const step   = (WORLD_W - 600) / (count + 1);

    qs.forEach((q, i) => {
      const x     = 400 + step * (i + 1);
      const isBig = (i === count - 1); // last enemy is always the big one
      this.createEnemy(x, q, isBig ? 'big' : 'small');
    });
  }

  private createEnemy(worldX: number, question: Question, type: 'small' | 'big') {
    const targetH  = type === 'big' ? 120 : 82;
    const srcScale = targetH / 768;  // source images are 1344×768
    const spawnY   = GROUND_Y - targetH / 2;
    const key      = type === 'big' ? 'enemy_big' : 'enemy_small';

    const sprite = this.add.image(worldX, spawnY, key)
      .setScale(srcScale)
      .setDepth(4);

    this.physics.add.existing(sprite);
    const body = sprite.body as Phaser.Physics.Arcade.Body;
    body.setGravityY(GRAVITY);
    body.setCollideWorldBounds(true);

    // Physics hitbox in unscaled coords
    const hitW = type === 'big' ? 260 : 200;
    const hitH = type === 'big' ? 620 : 580;
    body.setSize(hitW, hitH)
        .setOffset((1344 - hitW) / 2, (768 - hitH) / 2);

    this.physics.add.collider(sprite, this.platforms);

    // Patrol range ±200px around spawn
    this.enemies.push({
      sprite, body,
      hp: type === 'big' ? 2 : 1,
      maxHp: type === 'big' ? 2 : 1,
      type, question,
      inCombat: false, defeated: false,
      patrolLeft:  worldX - 200,
      patrolRight: worldX + 200,
      patrolDir: -1,
    });
  }

  private buildGoal() {
    // Flag pole at end of world — visual only, completion is enemy-based
    const gfx = this.add.graphics().setDepth(2);
    const px  = WORLD_W - 220;
    gfx.fillStyle(0xf5a623, 1);
    gfx.fillRect(px, GROUND_Y - 240, 10, 240); // pole
    gfx.fillStyle(0xf5a623, 0.9);
    gfx.fillRect(px + 10, GROUND_Y - 240, 70, 45); // flag
    this.add.text(px + 12, GROUND_Y - 228, '🏆', { fontSize: '28px' }).setDepth(2);
  }

  private buildHUD(width: number) {
    const hudBg = this.add.graphics().setScrollFactor(0).setDepth(9);
    hudBg.fillStyle(0x000000, 0.45);
    hudBg.fillRect(0, 0, width, 50);

    this.livesText = this.add.text(16, 12, '❤️❤️❤️', { fontSize: '22px' })
      .setScrollFactor(0).setDepth(10);

    this.scoreText = this.add.text(width / 2, 12, 'Score: 0', {
      fontFamily: 'Arial', fontSize: '22px', color: '#f5a623',
    }).setOrigin(0.5, 0).setScrollFactor(0).setDepth(10);

    this.add.text(width - 16, 12, `${this.data_.world}-${this.data_.stage}`, {
      fontFamily: 'Arial', fontSize: '18px', color: '#aaaaaa',
    }).setOrigin(1, 0).setScrollFactor(0).setDepth(10);

    // Back button
    const back = this.add.text(16, 60, '← Map', {
      fontSize: '16px', color: '#fff',
      backgroundColor: '#00000077', padding: { x: 7, y: 3 },
    }).setInteractive({ useHandCursor: true }).setScrollFactor(0).setDepth(10);
    back.on('pointerdown', () => this.scene.start('WorldMapScene'));
  }

  private buildMobileControls(width: number, height: number) {
    const btnY  = height - 65;
    const alpha = 0.3;
    const style = { fontSize: '30px', color: '#ffffff' };

    // ── Left button ──────────────────────────────────────────────────────────
    const lBtn = this.add.rectangle(70, btnY, 110, 90, 0xffffff, alpha)
      .setScrollFactor(0).setDepth(15).setInteractive();
    this.add.text(70, btnY, '◀', style)
      .setOrigin(0.5).setScrollFactor(0).setDepth(16);
    lBtn.on('pointerdown',  () => { this.mobileLeft = true; });
    lBtn.on('pointerup',    () => { this.mobileLeft = false; });
    lBtn.on('pointerout',   () => { this.mobileLeft = false; });

    // ── Right button ─────────────────────────────────────────────────────────
    const rBtn = this.add.rectangle(200, btnY, 110, 90, 0xffffff, alpha)
      .setScrollFactor(0).setDepth(15).setInteractive();
    this.add.text(200, btnY, '▶', style)
      .setOrigin(0.5).setScrollFactor(0).setDepth(16);
    rBtn.on('pointerdown',  () => { this.mobileRight = true; });
    rBtn.on('pointerup',    () => { this.mobileRight = false; });
    rBtn.on('pointerout',   () => { this.mobileRight = false; });

    // ── Jump button ───────────────────────────────────────────────────────────
    const jBtn = this.add.rectangle(width - 80, btnY, 110, 90, 0xffffff, alpha)
      .setScrollFactor(0).setDepth(15).setInteractive();
    this.add.text(width - 80, btnY, '▲', style)
      .setOrigin(0.5).setScrollFactor(0).setDepth(16);
    jBtn.on('pointerdown', () => {
      if (this.playerBody.blocked.down && !this.isQuizOpen && !this.gameOver) {
        this.playerBody.setVelocityY(JUMP_VEL);
      }
    });
  }

  // ── Combat ─────────────────────────────────────────────────────────────────

  private triggerCombat(enemy: EnemyObj) {
    this.isQuizOpen = true;

    // Exclamation pop
    const bang = this.add.text(enemy.sprite.x, enemy.sprite.y - 80, '❗', {
      fontSize: '40px',
    }).setOrigin(0.5).setDepth(8);
    this.tweens.add({ targets: bang, y: bang.y - 24, duration: 280, yoyo: true });

    this.time.delayedCall(520, () => {
      bang.destroy();
      this.scene.launch('QuizScene', {
        question:    enemy.question,
        accentColor: this.data_.accentColor,
        onAnswer:    (correct: boolean) => this.resolveAnswer(correct, enemy),
      });
      this.scene.pause();
    });
  }

  private resolveAnswer(correct: boolean, enemy: EnemyObj) {
    this.scene.resume();
    this.isQuizOpen = false;

    if (correct) {
      const pts = enemy.type === 'big' ? 200 : 100;
      this.score += pts;
      this.floatText(enemy.sprite.x, enemy.sprite.y - 40, `💥 +${pts}`, 0xf5a623);

      enemy.hp--;
      if (enemy.hp <= 0) {
        enemy.defeated = true;
        this.tweens.add({
          targets:  enemy.sprite,
          x:        enemy.sprite.x + 280,
          y:        enemy.sprite.y - 220,
          angle:    400,
          alpha:    0,
          duration: 650,
          onComplete: () => enemy.sprite.destroy(),
        });
      } else {
        // Big enemy — push it back, needs one more hit
        enemy.sprite.x += 180;
        enemy.inCombat = false;
        this.floatText(enemy.sprite.x, enemy.sprite.y - 50, 'Hit again!', 0xe67e22);
      }
    } else {
      this.lives--;
      this.floatText(this.player.x, this.player.y - 60, '💢 OUCH!', 0xe74c3c);
      // Knock player back
      this.playerBody.setVelocityX(
        enemy.sprite.x < this.player.x ? 320 : -320,
      );
      this.playerBody.setVelocityY(-280);
      // Flash player
      this.tweens.add({ targets: this.player, alpha: 0.2, yoyo: true, repeat: 5, duration: 90 });
      // Enemy resets — player must fight again
      enemy.inCombat = false;
      enemy.sprite.x += (enemy.sprite.x < this.player.x ? -200 : 200);

      if (this.lives <= 0) {
        this.time.delayedCall(900, () => this.finishStage(false));
      }
    }
  }

  private floatText(x: number, y: number, msg: string, color: number) {
    const hex = '#' + color.toString(16).padStart(6, '0');
    const t = this.add.text(x, y, msg, {
      fontFamily: 'Georgia', fontSize: '26px', color: hex,
      stroke: '#000', strokeThickness: 4,
    }).setOrigin(0.5).setDepth(20);
    this.tweens.add({
      targets: t, y: y - 90, alpha: 0, duration: 1300,
      onComplete: () => t.destroy(),
    });
  }

  // ── Stage end ──────────────────────────────────────────────────────────────

  private finishStage(won: boolean) {
    if (this.gameOver) return;
    this.gameOver = true;

    if (won) {
      const nextStage = this.data_.stage + 1;
      if (nextStage <= 3) {
        localStorage.setItem(`stage_${this.data_.world}_${nextStage}_unlocked`, '1');
      } else {
        const nextWorld = this.data_.world + 1;
        if (nextWorld <= 5) {
          localStorage.setItem(`world_${nextWorld}_unlocked`, '1');
          localStorage.setItem(`stage_${nextWorld}_1_unlocked`, '1');
        }
      }
    }

    const prev = parseInt(localStorage.getItem('arakan_highscore') ?? '0', 10);
    if (this.score > prev) localStorage.setItem('arakan_highscore', String(this.score));

    this.showEndScreen(won);
  }

  private showEndScreen(won: boolean) {
    const { width, height } = this.scale;

    const overlay = this.add.graphics().setScrollFactor(0).setDepth(30);
    overlay.fillStyle(0x000000, 0.78);
    overlay.fillRect(0, 0, width, height);

    this.add.text(width / 2, height / 2 - 90, won ? '✓ Stage Clear!' : '✗ Game Over', {
      fontFamily: 'Georgia', fontSize: '48px',
      color: won ? '#2ecc71' : '#e74c3c',
      stroke: '#000', strokeThickness: 5,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(31);

    this.add.text(width / 2, height / 2 - 18, `Score: ${this.score}`, {
      fontFamily: 'Arial', fontSize: '28px', color: '#ffffff',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(31);

    this.buildBtn(width / 2 - 115, height / 2 + 72, 'Retry',     0xc0392b, () => this.scene.restart(this.data_));
    this.buildBtn(width / 2 + 115, height / 2 + 72, 'World Map', 0x2980b9, () => this.scene.start('WorldMapScene'));
  }

  private buildBtn(x: number, y: number, label: string, color: number, cb: () => void) {
    const btn = this.add.rectangle(x, y, 190, 50, color)
      .setScrollFactor(0).setDepth(31).setInteractive({ useHandCursor: true });
    this.add.text(x, y, label, { fontFamily: 'Arial', fontSize: '20px', color: '#fff' })
      .setOrigin(0.5).setScrollFactor(0).setDepth(32);
    btn.on('pointerdown', cb);
    btn.on('pointerover',  () => btn.setFillStyle(Phaser.Display.Color.ValueToColor(color).lighten(15).color));
    btn.on('pointerout',   () => btn.setFillStyle(color));
  }
}
