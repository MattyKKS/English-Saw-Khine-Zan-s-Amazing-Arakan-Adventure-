import Phaser from 'phaser';
import type { Question } from '../types';

interface QuizSceneData {
  question: Question;
  accentColor: number;
  onAnswer: (correct: boolean) => void;
}

const TIMER_SECONDS = 15;

export class QuizScene extends Phaser.Scene {
  private data_!: QuizSceneData;
  private timerBar!: Phaser.GameObjects.Rectangle;
  private timerBarBg!: Phaser.GameObjects.Rectangle;
  private timerEvent!: Phaser.Time.TimerEvent;
  private answered = false;
  private panel!: Phaser.GameObjects.Graphics;

  constructor() {
    super({ key: 'QuizScene' });
  }

  init(data: QuizSceneData) {
    this.data_ = data;
    this.answered = false;
  }

  create() {
    const { width, height } = this.scale;

    // Dark overlay behind panel
    this.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.6);

    // Panel
    const pw = Math.min(640, width - 48);
    const ph = 420;
    const px = (width - pw) / 2;
    const py = (height - ph) / 2;

    this.panel = this.add.graphics();
    this.panel.fillStyle(0x0d0d2e, 0.97);
    this.panel.fillRoundedRect(px, py, pw, ph, 16);
    this.panel.lineStyle(3, this.data_.accentColor, 1);
    this.panel.strokeRoundedRect(px, py, pw, ph, 16);

    // Accent top bar
    const topBar = this.add.graphics();
    topBar.fillStyle(this.data_.accentColor, 1);
    topBar.fillRoundedRect(px + 2, py + 2, pw - 4, 8, { tl: 14, tr: 14, bl: 0, br: 0 });

    // Timer bar
    const timerY = py + 22;
    this.timerBarBg = this.add.rectangle(px + pw / 2, timerY, pw - 32, 10, 0x333355).setOrigin(0.5);
    this.timerBar   = this.add.rectangle(px + 16, timerY, pw - 32, 10, this.data_.accentColor).setOrigin(0, 0.5);

    // Question image (if PHOTO_ID type and texture exists)
    const q = this.data_.question;
    let contentY = py + 48;

    if (q.type === 'PHOTO_ID' && q.imageKey && this.textures.exists(q.imageKey)) {
      const img = this.add.image(width / 2, contentY + 55, q.imageKey);
      const maxW = pw - 32;
      const scale = Math.min(maxW / img.width, 110 / img.height);
      img.setScale(scale).setOrigin(0.5);
      contentY += 130;
    }

    // Question text (bilingual)
    const isMM = (localStorage.getItem('arakan_lang') ?? 'en') === 'mm';
    const questionText = (isMM && q.questionMM) ? q.questionMM : q.question;
    this.add.text(width / 2, contentY + 18, questionText, {
      fontFamily: 'Georgia, serif',
      fontSize: '18px',
      color: '#ffffff',
      wordWrap: { width: pw - 40 },
      align: 'center',
    }).setOrigin(0.5, 0);

    contentY += 76;

    // Answer buttons (2 x 2 grid)
    const btnW = (pw - 48) / 2;
    const btnH = 52;
    const btnGap = 12;
    const gridX = px + 16;
    const correctIndex = q.options.indexOf(q.answer);

    q.options.forEach((opt, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const bx = gridX + col * (btnW + btnGap) + btnW / 2;
      const by = contentY + row * (btnH + btnGap) + btnH / 2;
      // Show Myanmar label if available; correctness is determined by index, not string match
      const displayLabel = (isMM && q.optionsMM?.[i]) ? q.optionsMM[i] : opt;
      this.buildAnswerButton(bx, by, btnW, btnH, displayLabel, i === correctIndex);
    });

    // Timer countdown
    this.timerEvent = this.time.addEvent({
      delay: TIMER_SECONDS * 1000,
      callback: () => {
        if (!this.answered) this.resolveAnswer(false, null);
      },
    });
  }

  update() {
    if (this.answered) return;
    const elapsed = this.timerEvent.getElapsed() / 1000;
    const remaining = Math.max(0, TIMER_SECONDS - elapsed);
    const fraction = remaining / TIMER_SECONDS;
    const fullWidth = (this.timerBarBg.width);
    this.timerBar.width = fullWidth * fraction;

    // Color shift: green → orange → red
    if (fraction > 0.5) {
      this.timerBar.setFillStyle(this.data_.accentColor);
    } else if (fraction > 0.25) {
      this.timerBar.setFillStyle(0xe67e22);
    } else {
      this.timerBar.setFillStyle(0xe74c3c);
    }
  }

  private buildAnswerButton(
    cx: number, cy: number, w: number, h: number,
    label: string, isCorrect: boolean
  ) {
    const btn = this.add.rectangle(cx, cy, w, h, 0x1a1a4e, 1)
      .setInteractive({ useHandCursor: true })
      .setStrokeStyle(2, 0x444488);

    this.add.text(cx, cy, label, {
      fontFamily: 'Arial',
      fontSize: '14px',
      color: '#e0e0ff',
      wordWrap: { width: w - 20 },
      align: 'center',
    }).setOrigin(0.5);

    btn.on('pointerover', () => {
      if (!this.answered) btn.setFillStyle(0x2a2a6e);
    });
    btn.on('pointerout',  () => {
      if (!this.answered) btn.setFillStyle(0x1a1a4e);
    });
    btn.on('pointerdown', () => {
      if (this.answered) return;
      this.resolveAnswer(isCorrect, btn);
    });
  }

  private resolveAnswer(correct: boolean, clickedBtn: Phaser.GameObjects.Rectangle | null) {
    this.answered = true;
    this.timerEvent.remove();

    const { width, height } = this.scale;
    const py = (height - 420) / 2;

    if (clickedBtn) {
      clickedBtn.setFillStyle(correct ? 0x27ae60 : 0xc0392b);
    }

    const resultText = correct ? '✓ Correct!' : (clickedBtn ? '✗ Wrong!' : '⏱ Time\'s up!');
    const resultColor = correct ? '#2ecc71' : '#e74c3c';

    this.add.text(width / 2, py + 380, resultText, {
      fontFamily: 'Georgia', fontSize: '24px', color: resultColor,
      stroke: '#000', strokeThickness: 3,
    }).setOrigin(0.5);

    // Show fun fact (bilingual)
    this.time.delayedCall(600, () => {
      const isMM = (localStorage.getItem('arakan_lang') ?? 'en') === 'mm';
      const fact = (isMM && this.data_.question.factMM) ? this.data_.question.factMM : this.data_.question.fact;
      this.showFact(fact, correct);
    });
  }

  private showFact(fact: string, correct: boolean) {
    const { width, height } = this.scale;
    const pw = Math.min(640, width - 48);

    // Dim existing content slightly
    this.add.rectangle(width / 2, height / 2, pw, 420, 0x000000, 0.5);

    const icon = correct ? '💡' : '📖';
    this.add.text(width / 2, height / 2 - 80, `${icon} Did you know?`, {
      fontFamily: 'Georgia', fontSize: '22px', color: '#f5a623',
    }).setOrigin(0.5);

    this.add.text(width / 2, height / 2 - 20, fact, {
      fontFamily: 'Arial', fontSize: '16px', color: '#ffffff',
      wordWrap: { width: pw - 60 }, align: 'center',
    }).setOrigin(0.5, 0);

    // Continue button
    const contBtn = this.add.rectangle(width / 2, height / 2 + 130, 200, 48, this.data_.accentColor)
      .setInteractive({ useHandCursor: true });
    this.add.text(width / 2, height / 2 + 130, 'Continue →', {
      fontFamily: 'Arial', fontSize: '20px', color: '#ffffff',
    }).setOrigin(0.5);

    contBtn.on('pointerdown', () => {
      this.scene.stop();
      this.scene.resume('GameScene');
      this.data_.onAnswer(correct);
    });

    // Auto-continue after 8 seconds
    this.time.delayedCall(8000, () => {
      if (this.scene.isActive()) {
        this.scene.stop();
        this.scene.resume('GameScene');
        this.data_.onAnswer(correct);
      }
    });
  }
}
