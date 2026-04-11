import Phaser from 'phaser';
import type { Question } from '../types';
import { SoundManager } from '../audio/SoundManager';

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
  question2?:  Question;  // boss second-phase question
  inCombat:    boolean;
  defeated:    boolean;
  patrolLeft:  number;
  patrolRight: number;
  patrolDir:   number;
  promptText?:  Phaser.GameObjects.Text;
  hpBg?:        Phaser.GameObjects.Rectangle;
  hpBar?:       Phaser.GameObjects.Rectangle;
  soundTimer:   number;   // ms timestamp after which patrol sound may play again
  wasAggro:     boolean;  // true while enemy is chasing — so aggro sound fires once per transition
}

interface GapDef { x: number; w: number; }
interface Coin   { circle: Phaser.GameObjects.Arc; ring: Phaser.GameObjects.Arc; starText: Phaser.GameObjects.Text; collected: boolean; }

// ── World constants ────────────────────────────────────────────────────────────
const BASE_WORLD_W     = 4000;   // stage-1 width; grows each stage
// Per-stage world widths: 4000, 5000, 6200, 7600, 9200 (px)
function stageWorldW(stage: number): number {
  const widths = [4000, 5000, 6200, 7600, 9200];
  return widths[Math.min(stage - 1, widths.length - 1)] ?? BASE_WORLD_W;
}
const GROUND_Y         = 520;
const PLAYER_SPD       = 240;
const JUMP_VEL         = -520;   // single jump
const DOUBLE_JUMP_VEL  = -450;   // second jump in air
const BOUNCE_VEL       = -860;   // spring-pad super jump
const GRAVITY          = 900;
const PROMPT_DIST      = 200;
const AGGRO_DIST  = 380;
const PATROL_SPD  = 72;
const CHASE_SPD   = 115;
const PIT_DEATH_Y = GROUND_Y + 180;

// spring: true → launch pad (green, coil visuals, triggers BOUNCE_VEL)
const PLATFORM_DEFS: { x: number; y: number; w: number; spring: boolean }[] = [
  // Chain 1
  { x: 450,  y: 370, w: 150, spring: false },
  { x: 680,  y: 310, w: 140, spring: false },
  { x: 920,  y: 370, w: 150, spring: false },

  // Spring 1
  { x: 1100, y: 360, w: 120, spring: true  },

  // Chain 2
  { x: 1320, y: 310, w: 145, spring: false },
  { x: 1540, y: 370, w: 140, spring: false },
  { x: 1760, y: 310, w: 145, spring: false },

  // Chain 3
  { x: 1980, y: 370, w: 140, spring: false },
  { x: 2180, y: 300, w: 135, spring: false },
  { x: 2380, y: 365, w: 140, spring: false },

  // Spring 2
  { x: 2580, y: 355, w: 120, spring: true  },

  // Chain 4
  { x: 2780, y: 305, w: 145, spring: false },
  { x: 2980, y: 365, w: 140, spring: false },
  { x: 3170, y: 310, w: 145, spring: false },

  // Final approach
  { x: 3380, y: 370, w: 150, spring: false },
  { x: 3590, y: 310, w: 140, spring: false },
  { x: 3800, y: 365, w: 150, spring: false },
];

export class GameScene extends Phaser.Scene {
  private data_!:      GameSceneData;
  private player!:     Phaser.GameObjects.Sprite;
  private playerBody!: Phaser.Physics.Arcade.Body;
  private bgTile!:     Phaser.GameObjects.TileSprite;
  private platforms!:  Phaser.Physics.Arcade.StaticGroup;
  private enemies:     EnemyObj[] = [];
  private coins:       Coin[]     = [];
  private gapDefs:     GapDef[]   = [];
  private springXs:   { x: number; y: number }[] = [];
  private worldW      = BASE_WORLD_W;
  private sfx!:       SoundManager;

  // Keyboard
  private cursors!:   Phaser.Types.Input.Keyboard.CursorKeys;
  private keyA!:      Phaser.Input.Keyboard.Key;
  private keyD!:      Phaser.Input.Keyboard.Key;
  private keyW!:      Phaser.Input.Keyboard.Key;
  private keyShift!:  Phaser.Input.Keyboard.Key;

  // Mobile
  private mobileLeft  = false;
  private mobileRight = false;

  // State
  private lives          = 3;
  private score          = 0;
  private scoreTarget    = 0;
  private bossDefeated   = false;
  private isQuizOpen     = false;
  private gameOver       = false;
  private stageWon       = false;
  private pitFalling     = false;
  private invincible     = false;
  private canDoubleJump  = false;

  // HUD
  private livesText!:  Phaser.GameObjects.Text;
  private scoreText!:  Phaser.GameObjects.Text;
  private goalText!:   Phaser.GameObjects.Text;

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
    this.pitFalling     = false;
    this.invincible     = false;
    this.canDoubleJump  = false;
    this.bossDefeated   = false;
    this.scoreTarget    = 0;
    this.enemies        = [];
    this.coins       = [];
    this.gapDefs     = [];
    this.springXs    = [];
    this.worldW      = stageWorldW(data.stage);
    this.mobileLeft  = false;
    this.mobileRight = false;
  }

  create() {
    // Phaser 3.90 auto-boots all scenes — guard against no data
    if (!this.data_?.questions) return;

    const { width, height } = this.scale;

    // ── Camera & physics world ─────────────────────────────────────────────────
    // ── Audio ─────────────────────────────────────────────────────────────────
    this.sfx = new SoundManager(this);
    this.sfx.startGameBgm();

    // Extra height so player can fall into pits before world-bounds stops them
    this.cameras.main.setBounds(0, 0, this.worldW, height);
    this.physics.world.setBounds(0, -300, this.worldW, height + 900);

    // ── Background ────────────────────────────────────────────────────────────
    this.bgTile = this.add.tileSprite(0, 0, width, height, this.data_.bgKey)
      .setOrigin(0, 0).setScrollFactor(0).setDepth(0);
    // Scale tile so the image covers the full viewport with no black bars
    {
      const src = this.textures.get(this.data_.bgKey).getSourceImage() as HTMLImageElement;
      const tileScale = Math.max(width / src.naturalWidth, height / src.naturalHeight);
      this.bgTile.setTileScale(tileScale);
    }

    // ── Ground with pits + floating platforms ─────────────────────────────────
    this.gapDefs = this.getGapDefs();
    this.platforms = this.physics.add.staticGroup();
    this.buildGround(height);
    this.buildPlatforms();

    // ── Coins ─────────────────────────────────────────────────────────────────
    this.spawnCoins();

    // ── Player ────────────────────────────────────────────────────────────────
    this.buildPlayer();

    // ── Enemies ───────────────────────────────────────────────────────────────
    this.placeEnemies();

    // Score target: defeat the boss (200) + ~half the small enemies (100 each)
    // Enemy count = questions.length - 1; small enemies = that minus 1 for the boss
    const enemyCount = Math.max(1, this.data_.questions.length - 1);
    const smallCount = enemyCount - 1;
    this.scoreTarget = 200 + Math.ceil(smallCount * 0.5) * 100;

    // ── Goal flag ─────────────────────────────────────────────────────────────
    this.buildGoal();

    // ── HUD ───────────────────────────────────────────────────────────────────
    this.buildHUD(width);

    // ── Mobile controls ───────────────────────────────────────────────────────
    this.buildMobileControls(width, height);

    // ── Keyboard ─────────────────────────────────────────────────────────────
    this.cursors  = this.input.keyboard!.createCursorKeys();
    this.keyA     = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.A);
    this.keyD     = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.D);
    this.keyW     = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.W);
    this.keyShift = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT);

    // ── Camera follow ─────────────────────────────────────────────────────────
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // UPDATE
  // ─────────────────────────────────────────────────────────────────────────────

  update() {
    if (this.gameOver || this.stageWon) return;

    this.bgTile.tilePositionX = this.cameras.main.scrollX * 0.4;

    this.handlePlayerMovement();
    this.updateEnemies();
    this.checkCoins();
    this.checkPitFall();
    this.checkSpringBounce();
    this.checkStageComplete();

    this.livesText.setText('❤️'.repeat(Math.max(0, this.lives)));
    this.scoreText.setText(`Score: ${this.score}`);

    const bossOk  = this.bossDefeated;
    const scoreOk = this.score >= this.scoreTarget;
    const bossStr  = bossOk  ? '⚔️✓' : '⚔️ Boss!';
    const scoreStr = scoreOk ? `📊✓` : `📊${this.score}/${this.scoreTarget}`;
    this.goalText.setText(`${bossStr}  ${scoreStr}`);
    this.goalText.setColor((bossOk && scoreOk) ? '#00ff88' : '#ffaa44');
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // MOVEMENT
  // ─────────────────────────────────────────────────────────────────────────────

  private handlePlayerMovement() {
    if (this.isQuizOpen) return;

    const goLeft   = this.cursors.left.isDown  || this.keyA.isDown || this.mobileLeft;
    const goRight  = this.cursors.right.isDown || this.keyD.isDown || this.mobileRight;
    const justJump = Phaser.Input.Keyboard.JustDown(this.cursors.up)
                  || Phaser.Input.Keyboard.JustDown(this.cursors.space)
                  || Phaser.Input.Keyboard.JustDown(this.keyW);
    const justShift = Phaser.Input.Keyboard.JustDown(this.keyShift);

    // Shift = attack key: trigger quiz on nearest enemy within PROMPT_DIST
    if (justShift && !this.isQuizOpen) {
      this.tryAttackNearbyEnemy();
    }

    if (goLeft) {
      this.playerBody.setVelocityX(-PLAYER_SPD);
      this.player.setFlipX(true);
    } else if (goRight) {
      this.playerBody.setVelocityX(PLAYER_SPD);
      this.player.setFlipX(false);
    } else {
      this.playerBody.setVelocityX(0);
    }

    if (justJump) {
      if (this.playerBody.blocked.down) {
        // First jump — grant a double jump charge
        this.playerBody.setVelocityY(JUMP_VEL);
        this.canDoubleJump = true;
        this.spawnDust(this.player.x, GROUND_Y);
        this.sfx.jump();
      } else if (this.canDoubleJump) {
        // Second jump in air — spend the charge
        this.playerBody.setVelocityY(DOUBLE_JUMP_VEL);
        this.canDoubleJump = false;
        this.floatText(this.player.x, this.player.y - 30, '✦', 0x88ddff);
        this.sfx.doubleJump();
      }
    }
    // NOTE: canDoubleJump is intentionally NOT reset on landing here.
    // It resets naturally: first jump sets it true, double jump spends it.
    // If the player never double-jumped, the charge carries into the next jump cycle.
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // SPRING BOUNCE
  // ─────────────────────────────────────────────────────────────────────────────

  private checkSpringBounce() {
    if (!this.playerBody.blocked.down) return;
    for (const sp of this.springXs) {
      // Player must be horizontally over the pad AND near its surface.
      // Spring pads are ~150-180px above ground (GROUND_Y=520); a player
      // standing on the ground directly below would have a much higher Y
      // value and would fail the surface check, preventing accidental triggers.
      const onSurface = this.player.y < sp.y + 40;
      if (Math.abs(this.player.x - sp.x) < 65 && onSurface) {
        this.playerBody.setVelocityY(BOUNCE_VEL);
        this.canDoubleJump = true;
        this.floatText(this.player.x, this.player.y - 50, '🌟 SUPER JUMP!', 0xf5a623);
        this.cameras.main.shake(120, 0.006);
        this.sfx.spring();
        break;
      }
    }
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // PIT FALL
  // ─────────────────────────────────────────────────────────────────────────────

  private checkPitFall() {
    if (this.player.y < PIT_DEATH_Y || this.pitFalling || this.isQuizOpen) return;
    this.onPitFall();
  }

  private onPitFall() {
    this.pitFalling = true;
    this.lives--;
    this.sfx.playerHit();

    // Red flash
    const flash = this.add.rectangle(
      this.cameras.main.scrollX + this.scale.width / 2,
      this.scale.height / 2,
      this.scale.width, this.scale.height,
      0xff0000, 0.55,
    ).setScrollFactor(0).setDepth(28);
    this.cameras.main.shake(220, 0.014);
    this.time.delayedCall(350, () => flash.destroy());

    this.floatText(this.player.x, GROUND_Y - 60, '💀 FELL!', 0xe74c3c);

    if (this.lives <= 0) {
      this.time.delayedCall(900, () => this.finishStage(false));
      return;
    }

    // Respawn at nearest safe ground segment before player's X
    const respawnX = this.findRespawnX(this.player.x);
    this.player.setPosition(respawnX, GROUND_Y - 80);
    this.playerBody.setVelocity(0, 0);

    // Brief invincibility
    this.invincible = true;
    this.tweens.add({
      targets: this.player,
      alpha: 0.25, yoyo: true, repeat: 7, duration: 110,
      onComplete: () => {
        this.player.setAlpha(1);
        this.pitFalling  = false;
        this.invincible  = false;
      },
    });
  }

  private findRespawnX(playerX: number): number {
    // Find the nearest ground segment whose END is before playerX
    // Segments are between [0..gap[0].x], [gap[0].x+gap[0].w .. gap[1].x], etc.
    const segEnds: number[] = [];
    for (const gap of this.gapDefs) {
      if (gap.x > 0) segEnds.push(gap.x);   // end of each segment before a gap
    }

    // Walk backwards to find a segment that ends before playerX
    for (let i = segEnds.length - 1; i >= 0; i--) {
      const segEnd = segEnds[i];
      const segStart = i === 0 ? 0 : (this.gapDefs[i - 1].x + this.gapDefs[i - 1].w);
      const midpoint = (segStart + segEnd) / 2;
      if (midpoint < playerX - 50) {
        return Math.max(200, midpoint);
      }
    }
    return 200; // fallback to start
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // COINS
  // ─────────────────────────────────────────────────────────────────────────────

  private spawnCoins() {
    // Place coins on each ground segment (not in pits) and on platforms
    const segments = this.getGroundSegments();
    for (const seg of segments) {
      const segW = seg.end - seg.start;
      if (segW < 200) continue;
      const count = Math.floor(segW / 180);
      for (let i = 0; i < count; i++) {
        const cx = seg.start + 90 + i * 180 + Phaser.Math.Between(-30, 30);
        this.addCoin(cx, GROUND_Y - 40);
      }
    }
    // Extra coins on platforms (scale X to match world width)
    const platScale = this.worldW / BASE_WORLD_W;
    for (const plat of PLATFORM_DEFS) {
      if (Math.random() > 0.4) this.addCoin(Math.round(plat.x * platScale), plat.y - 30);
    }
  }

  private addCoin(x: number, y: number) {
    const circle   = this.add.arc(x, y, 11, 0, 360, false, 0xffd700).setDepth(3);
    const ring     = this.add.arc(x, y, 11, 0, 360, false, 0x000000, 0).setStrokeStyle(2, 0xffa500).setDepth(3);
    const starText = this.add.text(x, y, '★', { fontSize: '12px', color: '#fff' }).setOrigin(0.5).setDepth(4);
    // Gentle float tween
    this.tweens.add({
      targets: [circle, ring, starText], y: y - 7, yoyo: true,
      repeat: -1, duration: 700 + Phaser.Math.Between(0, 300),
      ease: 'Sine.easeInOut',
    });
    this.coins.push({ circle, ring, starText, collected: false });
  }

  private checkCoins() {
    for (const coin of this.coins) {
      if (coin.collected) continue;
      const dist = Phaser.Math.Distance.Between(
        this.player.x, this.player.y, coin.circle.x, coin.circle.y,
      );
      if (dist < 30) {
        coin.collected = true;
        this.score += 10;
        this.sfx.coin();
        this.floatText(coin.circle.x, coin.circle.y - 20, '+10 ★', 0xffd700);
        coin.ring.destroy();
        coin.starText.destroy();
        // Pop tween then destroy circle
        this.tweens.add({
          targets: coin.circle, scaleX: 2, scaleY: 2, alpha: 0,
          duration: 250,
          onComplete: () => coin.circle.destroy(),
        });
      }
    }
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // ENEMY AI
  // ─────────────────────────────────────────────────────────────────────────────

  private updateEnemies() {
    for (const enemy of this.enemies) {
      // Keep boss HP bar tracked above sprite
      if (enemy.hpBg && enemy.hpBar && enemy.sprite.active) {
        const barY = enemy.sprite.y - (enemy.type === 'big' ? 74 : 55);
        enemy.hpBg.setPosition(enemy.sprite.x, barY);
        enemy.hpBar.setPosition(enemy.sprite.x - 30, barY);
        // Scale bar width proportionally to remaining HP
        enemy.hpBar.setSize(Math.max(0, (enemy.hp / enemy.maxHp) * 60), 8);
      }

      if (enemy.defeated || enemy.inCombat) {
        // Clean up any lingering prompt text
        if (enemy.promptText) { enemy.promptText.destroy(); enemy.promptText = undefined; }
        continue;
      }

      const dx   = this.player.x - enemy.sprite.x;
      const dist = Math.abs(dx);
      const dir  = dx > 0 ? 1 : -1;

      // Helper: move enemy in a direction but never past its patrol boundary
      const clampedChase = (speed: number) => {
        const wouldMoveRight = dir > 0;
        if (wouldMoveRight && enemy.sprite.x >= enemy.patrolRight) {
          enemy.body.setVelocityX(0);
        } else if (!wouldMoveRight && enemy.sprite.x <= enemy.patrolLeft) {
          enemy.body.setVelocityX(0);
        } else {
          enemy.body.setVelocityX(dir * speed);
          enemy.sprite.setFlipX(dir < 0);
        }
      };

      // Auto-trigger on literal body overlap (mobile fallback / run-into contact)
      const pb = this.playerBody;
      const eb = enemy.body;
      const touching = Phaser.Geom.Intersects.RectangleToRectangle(
        new Phaser.Geom.Rectangle(pb.x, pb.y, pb.width, pb.height),
        new Phaser.Geom.Rectangle(eb.x, eb.y, eb.width, eb.height),
      );
      if (touching && this.playerBody.blocked.down) {
        if (enemy.promptText) { enemy.promptText.destroy(); enemy.promptText = undefined; }
        enemy.inCombat = true;
        enemy.body.setVelocityX(0);
        this.triggerCombat(enemy);
      } else if (dist < PROMPT_DIST && this.playerBody.blocked.down) {
        // Show prompt above enemy
        if (!enemy.promptText) {
          enemy.promptText = this.add.text(enemy.sprite.x, enemy.sprite.y - 90, '⚔️ SHIFT to fight!', {
            fontFamily: 'Arial', fontSize: '14px', color: '#ffffff',
            stroke: '#000000', strokeThickness: 3,
            backgroundColor: '#00000066', padding: { x: 6, y: 3 },
          }).setOrigin(0.5).setDepth(12);
        }
        enemy.promptText.setPosition(enemy.sprite.x, enemy.sprite.y - 90);

        if (dist < AGGRO_DIST) {
          if (!enemy.wasAggro) { enemy.wasAggro = true; this.sfx.enemyAggro(); }
          clampedChase(CHASE_SPD);
        } else {
          enemy.wasAggro = false;
          if (enemy.sprite.x >= enemy.patrolRight) enemy.patrolDir = -1;
          if (enemy.sprite.x <= enemy.patrolLeft)  enemy.patrolDir = 1;
          enemy.body.setVelocityX(enemy.patrolDir * PATROL_SPD);
          enemy.sprite.setFlipX(enemy.patrolDir < 0);
          if (this.time.now > enemy.soundTimer) {
            enemy.soundTimer = this.time.now + 3000 + Math.random() * 2000;
            this.sfx.enemyPatrol();
          }
        }
      } else {
        // Out of prompt range — hide prompt
        if (enemy.promptText) { enemy.promptText.destroy(); enemy.promptText = undefined; }

        if (dist < AGGRO_DIST) {
          if (!enemy.wasAggro) { enemy.wasAggro = true; this.sfx.enemyAggro(); }
          clampedChase(CHASE_SPD);
        } else {
          enemy.wasAggro = false;
          if (enemy.sprite.x >= enemy.patrolRight) enemy.patrolDir = -1;
          if (enemy.sprite.x <= enemy.patrolLeft)  enemy.patrolDir = 1;
          enemy.body.setVelocityX(enemy.patrolDir * PATROL_SPD);
          enemy.sprite.setFlipX(enemy.patrolDir < 0);
          if (this.time.now > enemy.soundTimer) {
            enemy.soundTimer = this.time.now + 3000 + Math.random() * 2000;
            this.sfx.enemyPatrol();
          }
        }
      }
    }
  }

  private tryAttackNearbyEnemy() {
    for (const enemy of this.enemies) {
      if (enemy.defeated || enemy.inCombat) continue;
      const dist = Math.abs(this.player.x - enemy.sprite.x);
      if (dist < PROMPT_DIST && this.playerBody.blocked.down) {
        if (enemy.promptText) { enemy.promptText.destroy(); enemy.promptText = undefined; }
        enemy.inCombat = true;
        enemy.body.setVelocityX(0);
        this.triggerCombat(enemy);
        return;
      }
    }
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // STAGE COMPLETE
  // ─────────────────────────────────────────────────────────────────────────────

  private checkStageComplete() {
    const goalX = this.worldW - 220;
    if (this.stageWon || this.player.x < goalX - 60) return;

    const meetsScore = this.score >= this.scoreTarget;
    const meetsBoss  = this.bossDefeated;

    if (meetsScore && meetsBoss) {
      this.stageWon = true;
      this.sfx.stageComplete();
      this.cameras.main.shake(180, 0.01);
      this.time.delayedCall(500, () => this.finishStage(true));
    } else {
      // Tell the player what's missing (once per second to avoid spam)
      if (!this._flagWarnCooldown) {
        this._flagWarnCooldown = true;
        const lines: string[] = [];
        if (!meetsBoss)  lines.push('⚔️ Defeat the boss!');
        if (!meetsScore) lines.push(`📊 Need ${this.scoreTarget} pts (have ${this.score})`);
        this.floatText(this.player.x, this.player.y - 80, lines.join('  '), 0xff4444);
        this.time.delayedCall(1800, () => { this._flagWarnCooldown = false; });
      }
    }
  }
  private _flagWarnCooldown = false;

  // ─────────────────────────────────────────────────────────────────────────────
  // BUILD HELPERS
  // ─────────────────────────────────────────────────────────────────────────────

  private getGapDefs(): GapDef[] {
    const stage    = this.data_.stage;
    const numGaps  = stage + 2;                   // 3 → 7 gaps
    const gapW     = 150 + stage * 26;            // 176px → 280px
    const available = this.worldW - 800;              // usable stretch (leave 400px each end)
    const spacing  = available / (numGaps + 1);
    return Array.from({ length: numGaps }, (_, i) => ({
      x: Math.round(400 + spacing * (i + 1)),
      w: gapW,
    }));
  }

  private getGroundSegments(): Array<{start: number; end: number}> {
    const segs: Array<{start: number; end: number}> = [];
    let segCursor = 0;
    for (const gap of this.gapDefs) {
      segs.push({ start: segCursor, end: gap.x });
      segCursor = gap.x + gap.w;
    }
    segs.push({ start: segCursor, end: this.worldW });
    return segs;
  }

  private buildGround(height: number) {
    const gfx  = this.add.graphics().setDepth(1);
    const segs = this.getGroundSegments();

    for (const seg of segs) {
      const segW = seg.end - seg.start;
      const cx   = (seg.start + seg.end) / 2;

      // Green top strip
      gfx.fillStyle(0x4a7c3f, 1);
      gfx.fillRect(seg.start, GROUND_Y, segW, 10);
      // Brown body
      gfx.fillStyle(0x6b4c2a, 1);
      gfx.fillRect(seg.start, GROUND_Y + 10, segW, height - GROUND_Y);
      // Grass tufts
      for (let x = seg.start + 4; x < seg.end - 20; x += 48) {
        gfx.fillStyle(0x3a6c2f, 1);
        gfx.fillTriangle(x, GROUND_Y, x + 10, GROUND_Y - 13, x + 20, GROUND_Y);
      }

      // Physics body
      const g = this.physics.add.staticImage(cx, GROUND_Y + 16, 'platform');
      g.setDisplaySize(segW, 32).setVisible(false).refreshBody();
      this.platforms.add(g);
    }

    // ── Pit visuals (edges only — gap itself is transparent, background shows through) ──
    for (const gap of this.gapDefs) {
      // Danger stripes on left edge
      for (let dy = 0; dy < 60; dy += 18) {
        gfx.fillStyle(dy % 36 === 0 ? 0xf5a623 : 0x000000, 0.8);
        gfx.fillRect(gap.x - 14, GROUND_Y + dy, 14, 14);
      }
      // Danger stripes on right edge
      for (let dy = 0; dy < 60; dy += 18) {
        gfx.fillStyle(dy % 36 === 0 ? 0xf5a623 : 0x000000, 0.8);
        gfx.fillRect(gap.x + gap.w, GROUND_Y + dy, 14, 14);
      }

      // Warning arrows above pit edges
      gfx.fillStyle(0xff4444, 0.9);
      gfx.fillTriangle(gap.x - 8, GROUND_Y - 2, gap.x - 22, GROUND_Y - 22, gap.x + 6, GROUND_Y - 2);
      gfx.fillTriangle(gap.x + gap.w + 8, GROUND_Y - 2, gap.x + gap.w + 22, GROUND_Y - 22, gap.x + gap.w - 6, GROUND_Y - 2);
    }
  }

  private buildPlatforms() {
    const gfx   = this.add.graphics().setDepth(1);
    const scale = this.worldW / BASE_WORLD_W;  // stretch platforms to match world width

    for (const d of PLATFORM_DEFS) {
      const px        = Math.round(d.x * scale);
      const isSpring  = d.spring;
      const topColor  = isSpring ? 0x00e676 : 0x4a7c3f;
      const bodyColor = isSpring ? 0x006b3a : 0x6b4c2a;

      gfx.fillStyle(bodyColor, 1);
      gfx.fillRoundedRect(px - d.w / 2, d.y, d.w, 22, 4);
      gfx.fillStyle(topColor, 1);
      gfx.fillRect(px - d.w / 2, d.y, d.w, 8);

      if (isSpring) {
        // Coil visuals
        gfx.fillStyle(0xffd700, 1);
        for (let cx = px - 24; cx <= px + 24; cx += 16) {
          gfx.fillRect(cx - 5, d.y + 8, 10, 12);
        }
        this.add.text(px, d.y - 14, '🌟', { fontSize: '18px' }).setOrigin(0.5).setDepth(2);
        this.springXs.push({ x: px, y: d.y });
      } else {
        for (let tx = px - d.w / 2 + 8; tx < px + d.w / 2; tx += 20) {
          gfx.fillStyle(0x3a6c2f, 1);
          gfx.fillTriangle(tx, d.y, tx + 6, d.y - 8, tx + 12, d.y);
        }
      }

      const plat = this.physics.add.staticImage(px, d.y + 11, 'platform');
      plat.setDisplaySize(d.w, 22).setVisible(false).refreshBody();
      this.platforms.add(plat);
    }
  }

  private buildPlayer() {
    const scale = 90 / 128;
    this.player = this.add.sprite(180, GROUND_Y - 50, 'player')
      .setScale(scale).setDepth(5);
    this.player.play('run');

    this.physics.add.existing(this.player);
    this.playerBody = this.player.body as Phaser.Physics.Arcade.Body;
    this.playerBody.setGravityY(GRAVITY);
    this.playerBody.setCollideWorldBounds(true);
    this.playerBody.setSize(40, 110).setOffset(12, 10);
    this.physics.add.collider(this.player, this.platforms);
  }

  private placeEnemies() {
    const qs      = this.data_.questions;
    const total   = qs.length;
    // Boss uses the last 2 questions; small enemies each use 1.
    // Total enemies = total - 1  (indices 0 .. total-2, boss = total-2)
    const count   = Math.max(1, total - 1);
    const step    = (this.worldW - 600) / (count + 1);
    const segs    = this.getGroundSegments();

    for (let i = 0; i < count; i++) {
      const rawX  = 400 + step * (i + 1);
      const isBig = (i === count - 1);

      // Find which ground segment this enemy spawns in; if in a gap, snap to nearest segment midpoint
      let seg = segs.find(s => rawX >= s.start && rawX <= s.end);
      if (!seg) {
        seg = segs.reduce((best, s) => {
          const sDist = Math.min(Math.abs(rawX - s.start), Math.abs(rawX - s.end));
          const bDist = Math.min(Math.abs(rawX - best.start), Math.abs(rawX - best.end));
          return sDist < bDist ? s : best;
        });
      }

      // Spawn X: keep rawX if inside segment, otherwise use segment midpoint
      const x = (rawX >= seg.start && rawX <= seg.end) ? rawX : (seg.start + seg.end) / 2;
      const patrolLeft  = Math.max(seg.start + 60, x - 180);
      const patrolRight = Math.min(seg.end   - 60, x + 180);

      // Boss gets questions[count-1] (first fight) and questions[count] (second fight)
      const q2 = isBig && total > count ? qs[count] : undefined;
      this.createEnemy(x, qs[i], isBig ? 'big' : 'small', patrolLeft, patrolRight, q2);
    }
  }

  private createEnemy(worldX: number, question: Question, type: 'small' | 'big', patrolLeft: number, patrolRight: number, question2?: Question) {
    const targetH  = type === 'big' ? 120 : 82;
    const srcScale = targetH / 768;
    const spawnY   = GROUND_Y - targetH / 2;
    const key      = type === 'big' ? 'enemy_big' : 'enemy_small';

    const sprite = this.add.image(worldX, spawnY, key)
      .setScale(srcScale).setDepth(4);

    this.physics.add.existing(sprite);
    const body = sprite.body as Phaser.Physics.Arcade.Body;
    body.setGravityY(GRAVITY);
    body.setCollideWorldBounds(true);

    const hitW = type === 'big' ? 260 : 200;
    const hitH = type === 'big' ? 620 : 580;
    body.setSize(hitW, hitH).setOffset((1344 - hitW) / 2, (768 - hitH) / 2);
    this.physics.add.collider(sprite, this.platforms);

    // HP bars only for boss enemies
    let hpBg: Phaser.GameObjects.Rectangle | undefined;
    let hpBar: Phaser.GameObjects.Rectangle | undefined;
    if (type === 'big') {
      hpBg  = this.add.rectangle(worldX, spawnY - targetH / 2 - 14, 64, 10, 0x222222).setDepth(6);
      hpBar = this.add.rectangle(worldX - 30, spawnY - targetH / 2 - 14, 60, 8, 0xe74c3c).setOrigin(0, 0.5).setDepth(7);
    }

    this.enemies.push({
      sprite, body,
      hp: type === 'big' ? 2 : 1,
      maxHp: type === 'big' ? 2 : 1,
      type, question, question2,
      inCombat: false, defeated: false,
      patrolLeft, patrolRight, patrolDir: -1,
      hpBg, hpBar,
      soundTimer: 0, wasAggro: false,
    });
  }

  private buildGoal() {
    const gfx = this.add.graphics().setDepth(2);
    const px  = this.worldW - 220;
    gfx.fillStyle(0xf5a623, 1);
    gfx.fillRect(px, GROUND_Y - 240, 10, 240);
    gfx.fillStyle(0xf5a623, 0.9);
    gfx.fillRect(px + 10, GROUND_Y - 240, 70, 45);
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

    const back = this.add.text(16, 60, '← Map', {
      fontSize: '16px', color: '#fff',
      backgroundColor: '#00000077', padding: { x: 7, y: 3 },
    }).setInteractive({ useHandCursor: true }).setScrollFactor(0).setDepth(10);
    back.on('pointerdown', () => this.scene.start('WorldMapScene'));

    // Score / goal tracker — large enough to read at a glance
    this.goalText = this.add.text(width / 2, 60, '', {
      fontFamily: 'Arial', fontSize: '18px', color: '#ffaa44',
      stroke: '#000000', strokeThickness: 3,
    }).setOrigin(0.5, 0).setScrollFactor(0).setDepth(10);
  }

  private buildMobileControls(width: number, height: number) {
    // Responsive radius: clamp between 54–72px — bigger for mobile/iPad readability
    const R    = Math.min(72, Math.max(54, Math.round(height * 0.14)));
    const btnY = height - R - 16;

    // ── Helper: draw filled circle button (graphics + icon) ──────────────────
    const makeBtn = (cx: number, cy: number, fillColor: number, fillAlpha: number, icon: string, iconSize: number) => {
      const gfx = this.add.graphics().setScrollFactor(0).setDepth(15);
      // Shadow
      gfx.fillStyle(0x000000, 0.4);
      gfx.fillCircle(cx + 3, cy + 4, R);
      // Body
      gfx.fillStyle(fillColor, fillAlpha);
      gfx.fillCircle(cx, cy, R);
      // Border
      gfx.lineStyle(3, 0xffffff, 0.35);
      gfx.strokeCircle(cx, cy, R);
      // Top shine
      gfx.fillStyle(0xffffff, 0.18);
      gfx.fillCircle(cx - R * 0.25, cy - R * 0.3, R * 0.5);

      this.add.text(cx, cy, icon, { fontSize: `${iconSize}px`, color: '#ffffff' })
        .setOrigin(0.5).setScrollFactor(0).setDepth(16);

      // Invisible hit rectangle (slightly larger than circle for easier tapping)
      return this.add.rectangle(cx, cy, R * 2 + 8, R * 2 + 8, 0x000000, 0)
        .setScrollFactor(0).setDepth(17).setInteractive();
    };

    // ── Left ─────────────────────────────────────────────────────────────────
    const lHit = makeBtn(R + 10, btnY, 0x2255bb, 0.65, '◀', Math.round(R * 0.70));
    lHit.on('pointerdown', () => { this.mobileLeft = true; });
    lHit.on('pointerup',   () => { this.mobileLeft = false; });
    lHit.on('pointerout',  () => { this.mobileLeft = false; });

    // ── Right ─────────────────────────────────────────────────────────────────
    const rHit = makeBtn(R * 3 + 20, btnY, 0x2255bb, 0.65, '▶', Math.round(R * 0.70));
    rHit.on('pointerdown', () => { this.mobileRight = true; });
    rHit.on('pointerup',   () => { this.mobileRight = false; });
    rHit.on('pointerout',  () => { this.mobileRight = false; });

    // ── Fight ─────────────────────────────────────────────────────────────────
    const aHit = makeBtn(width - R * 3 - 20, btnY, 0xcc5500, 0.75, '⚔️', Math.round(R * 0.65));
    aHit.on('pointerdown', () => {
      if (!this.isQuizOpen && !this.gameOver) this.tryAttackNearbyEnemy();
    });

    // ── Jump ──────────────────────────────────────────────────────────────────
    const jHit = makeBtn(width - R - 10, btnY, 0x1a8a3a, 0.75, '▲', Math.round(R * 0.70));
    jHit.on('pointerdown', () => {
      if (!this.isQuizOpen && !this.gameOver) {
        if (this.playerBody.blocked.down) {
          this.playerBody.setVelocityY(JUMP_VEL);
          this.canDoubleJump = true;
          this.spawnDust(this.player.x, GROUND_Y);
        } else if (this.canDoubleJump) {
          this.playerBody.setVelocityY(DOUBLE_JUMP_VEL);
          this.canDoubleJump = false;
          this.floatText(this.player.x, this.player.y - 30, '✦', 0x88ddff);
        }
      }
    });
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // COMBAT
  // ─────────────────────────────────────────────────────────────────────────────

  private triggerCombat(enemy: EnemyObj) {
    if (this.invincible) {
      enemy.inCombat = false;
      return;
    }
    this.isQuizOpen = true;

    const bang = this.add.text(enemy.sprite.x, enemy.sprite.y - 80, '❗', { fontSize: '40px' })
      .setOrigin(0.5).setDepth(8);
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
      this.sfx.correct();
      const pts = enemy.type === 'big' ? 200 : 100;
      this.score += pts;
      this.floatText(enemy.sprite.x, enemy.sprite.y - 40, `💥 +${pts}`, 0xf5a623);
      this.cameras.main.shake(120, 0.008);

      enemy.hp--;
      if (enemy.hp <= 0) {
        enemy.defeated = true;
        if (enemy.type === 'big') {
          this.bossDefeated = true;
          this.sfx.bossDefeat();
        } else {
          this.sfx.enemyDefeat();
        }
        enemy.hpBg?.destroy();  enemy.hpBg  = undefined;
        enemy.hpBar?.destroy(); enemy.hpBar = undefined;
        // Explosion particles
        for (let i = 0; i < 8; i++) {
          const px = enemy.sprite.x + Phaser.Math.Between(-40, 40);
          const py = enemy.sprite.y + Phaser.Math.Between(-40, 20);
          const star = this.add.text(px, py, '★', {
            fontSize: '20px', color: '#ffd700',
          }).setOrigin(0.5).setDepth(15);
          this.tweens.add({
            targets: star,
            x: px + Phaser.Math.Between(-80, 80),
            y: py - Phaser.Math.Between(40, 120),
            alpha: 0, duration: 600,
            onComplete: () => star.destroy(),
          });
        }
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
        // Switch boss to its dedicated second-phase question
        if (enemy.question2) {
          enemy.question = enemy.question2;
          enemy.question2 = undefined;
        }
        enemy.sprite.x += 180;
        enemy.inCombat = false;
        this.floatText(enemy.sprite.x, enemy.sprite.y - 50, 'Hit again!', 0xe67e22);
      }
    } else {
      this.sfx.wrong();
      this.lives--;
      this.floatText(this.player.x, this.player.y - 60, '💢 OUCH!', 0xe74c3c);
      this.cameras.main.shake(200, 0.012);
      this.playerBody.setVelocityX(enemy.sprite.x < this.player.x ? 340 : -340);
      this.playerBody.setVelocityY(-300);
      this.tweens.add({ targets: this.player, alpha: 0.2, yoyo: true, repeat: 5, duration: 90 });
      enemy.inCombat = false;
      // Knock enemy back but keep it within its patrol segment so it can't fall into a pit
      const knockDir = enemy.sprite.x < this.player.x ? -1 : 1;
      const newX = enemy.sprite.x + knockDir * 180;
      enemy.sprite.x = Phaser.Math.Clamp(newX, enemy.patrolLeft + 20, enemy.patrolRight - 20);

      if (this.lives <= 0) {
        this.time.delayedCall(900, () => this.finishStage(false));
      }
    }
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // EFFECTS
  // ─────────────────────────────────────────────────────────────────────────────

  private spawnDust(x: number, y: number) {
    for (let i = 0; i < 5; i++) {
      const puff = this.add.circle(
        x + Phaser.Math.Between(-18, 18),
        y,
        Phaser.Math.Between(4, 9),
        0xddddbb,
      ).setDepth(3).setAlpha(0.7);
      this.tweens.add({
        targets: puff,
        y: y - Phaser.Math.Between(20, 50),
        alpha: 0, scaleX: 0.2, scaleY: 0.2,
        duration: 350,
        onComplete: () => puff.destroy(),
      });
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

  // ─────────────────────────────────────────────────────────────────────────────
  // STAGE END
  // ─────────────────────────────────────────────────────────────────────────────

  private finishStage(won: boolean) {
    if (this.gameOver) return;
    this.gameOver = true;
    this.sfx.stopBgm();

    if (won) {
      const nextStage = this.data_.stage + 1;
      if (nextStage <= 5) {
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

    if (won) {
      // Coin/star burst on win
      for (let i = 0; i < 20; i++) {
        this.time.delayedCall(i * 60, () => {
          const sx = Phaser.Math.Between(100, width - 100);
          const sy = Phaser.Math.Between(50, height / 2);
          const star = this.add.text(sx, sy, '★', {
            fontSize: `${Phaser.Math.Between(18, 40)}px`, color: '#ffd700',
          }).setOrigin(0.5).setScrollFactor(0).setDepth(32);
          this.tweens.add({
            targets: star, y: sy + 80, alpha: 0, duration: 800,
            onComplete: () => star.destroy(),
          });
        });
      }
    }

    this.buildBtn(width / 2 - 115, height / 2 + 72, 'Retry',     0xc0392b, () => this.scene.restart(this.data_));
    this.buildBtn(width / 2 + 115, height / 2 + 72, 'World Map', 0x2980b9, () => this.scene.start('WorldMapScene'));
  }

  private buildBtn(x: number, y: number, label: string, color: number, cb: () => void) {
    const W = 220, H = 62, R = 20;
    const lite = Phaser.Display.Color.ValueToColor(color).lighten(18).color;

    const gfx = this.add.graphics().setScrollFactor(0).setDepth(31);
    const draw = (hover: boolean) => {
      gfx.clear();
      gfx.fillStyle(0x000000, 0.35);
      gfx.fillRoundedRect(x - W / 2 + 4, y - H / 2 + 6, W, H, R);
      gfx.fillStyle(hover ? lite : color, 1);
      gfx.fillRoundedRect(x - W / 2, y - H / 2, W, H, R);
      gfx.fillStyle(0xffffff, 0.18);
      gfx.fillRoundedRect(x - W / 2 + 6, y - H / 2 + 4, W - 12, H / 2 - 4, { tl: R - 4, tr: R - 4, bl: 0, br: 0 });
    };
    draw(false);

    const hit = this.add.rectangle(x, y, W, H, 0x000000, 0)
      .setScrollFactor(0).setDepth(32).setInteractive({ useHandCursor: true });
    this.add.text(x, y + 1, label, {
      fontFamily: 'Arial Black, Arial', fontSize: '22px', color: '#ffffff',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(33);

    hit.on('pointerdown', cb);
    hit.on('pointerover',  () => draw(true));
    hit.on('pointerout',   () => draw(false));
  }
}
