import Phaser from 'phaser';
import { WORLDS } from '../data/questions';
import type { World } from '../types';

const CARD_W = 200;
const CARD_H = 140;
const CARD_GAP = 24;
const COLS = 3;

export class WorldMapScene extends Phaser.Scene {
  constructor() {
    super({ key: 'WorldMapScene' });
  }

  create() {
    const { width, height } = this.scale;

    // Background gradient
    const bg = this.add.graphics();
    bg.fillGradientStyle(0x0a0a2e, 0x0a0a2e, 0x1a0a3e, 0x1a0a3e, 1);
    bg.fillRect(0, 0, width, height);

    // Stars (simple scattered dots)
    for (let i = 0; i < 120; i++) {
      const sx = Phaser.Math.Between(0, width);
      const sy = Phaser.Math.Between(0, height * 0.7);
      const sr = Phaser.Math.FloatBetween(0.5, 2);
      this.add.circle(sx, sy, sr, 0xffffff, Phaser.Math.FloatBetween(0.3, 1));
    }

    // Title
    this.add.text(width / 2, 48, 'ARAKAN QUEST', {
      fontFamily: 'Georgia, serif',
      fontSize: '40px',
      color: '#f5a623',
      stroke: '#000000',
      strokeThickness: 4,
    }).setOrigin(0.5);

    this.add.text(width / 2, 94, 'Choose your world', {
      fontFamily: 'Arial',
      fontSize: '18px',
      color: '#aaaaaa',
    }).setOrigin(0.5);

    // World cards
    const gridW = COLS * CARD_W + (COLS - 1) * CARD_GAP;
    const startX = (width - gridW) / 2;
    const startY = 140;

    WORLDS.forEach((world, idx) => {
      const col = idx % COLS;
      const row = Math.floor(idx / COLS);
      const cx = startX + col * (CARD_W + CARD_GAP);
      const cy = startY + row * (CARD_H + CARD_GAP);
      this.buildWorldCard(world, cx, cy);
    });

    // High score display
    const hs = parseInt(localStorage.getItem('arakan_highscore') ?? '0', 10);
    this.add.text(width / 2, height - 32, `Best Score: ${hs}`, {
      fontFamily: 'Arial',
      fontSize: '16px',
      color: '#f5a623',
    }).setOrigin(0.5);
  }

  private buildWorldCard(world: World, x: number, y: number) {
    const isUnlocked = world.id === 1 || !!localStorage.getItem(`world_${world.id}_unlocked`);

    // Card background
    const card = this.add.graphics();
    card.fillStyle(isUnlocked ? 0x1a1a3e : 0x111122, 1);
    card.fillRoundedRect(x, y, CARD_W, CARD_H, 12);
    card.lineStyle(2, isUnlocked ? world.accentColor : 0x333355, 1);
    card.strokeRoundedRect(x, y, CARD_W, CARD_H, 12);

    // World accent bar at top
    if (isUnlocked) {
      const bar = this.add.graphics();
      bar.fillStyle(world.accentColor, 1);
      bar.fillRoundedRect(x + 2, y + 2, CARD_W - 4, 8, { tl: 10, tr: 10, bl: 0, br: 0 });
    }

    // World number circle
    this.add.circle(x + 30, y + 36, 18, isUnlocked ? world.accentColor : 0x333355);
    this.add.text(x + 30, y + 36, String(world.id), {
      fontFamily: 'Georgia',
      fontSize: '20px',
      color: '#ffffff',
    }).setOrigin(0.5);

    // World name & subtitle
    this.add.text(x + 56, y + 24, world.name, {
      fontFamily: 'Georgia',
      fontSize: '13px',
      color: isUnlocked ? '#ffffff' : '#666688',
      wordWrap: { width: CARD_W - 64 },
    });

    this.add.text(x + 56, y + 44, world.subtitle, {
      fontFamily: 'Arial',
      fontSize: '11px',
      color: isUnlocked ? '#aaaaaa' : '#444466',
    });

    // Stage dots
    const dotY = y + CARD_H - 28;
    world.stages.forEach((stage, si) => {
      const stageUnlocked = isUnlocked && (si === 0 || !!localStorage.getItem(`stage_${world.id}_${stage.stage}_unlocked`));
      const dotX = x + 24 + si * 52;
      const dot = this.add.circle(dotX, dotY, 14, stageUnlocked ? world.accentColor : 0x333355);
      this.add.text(dotX, dotY, stage.label, {
        fontFamily: 'Arial',
        fontSize: '11px',
        color: stageUnlocked ? '#ffffff' : '#555577',
      }).setOrigin(0.5);

      if (stageUnlocked) {
        dot.setInteractive({ useHandCursor: true });
        dot.on('pointerover', () => dot.setFillStyle(Phaser.Display.Color.ValueToColor(world.accentColor).lighten(20).color));
        dot.on('pointerout',  () => dot.setFillStyle(world.accentColor));
        dot.on('pointerdown', () => {
          this.scene.start('GameScene', {
            world: world.id,
            stage: stage.stage,
            questions: stage.questions,
            accentColor: world.accentColor,
            bgKey: world.bgKey,
          });
        });
      }
    });

    // Lock icon overlay for locked worlds
    if (!isUnlocked) {
      this.add.text(x + CARD_W / 2, y + CARD_H / 2 - 8, '🔒', {
        fontSize: '24px',
      }).setOrigin(0.5);
    }
  }
}
