import Phaser from 'phaser';
import type { Question } from '../types';

interface QuizSceneData {
  question: Question;
  accentColor: number;
  onAnswer: (correct: boolean) => void;
}

const TIMER_SECONDS = 15;
const BTN_COLORS = [0x2ecc40, 0x0074d9, 0xff851b, 0xb10dc9];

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
    // Phaser 3.90 boots ALL scenes at startup — guard against being called with no data
    if (!this.data_?.question) return;

    const { width, height } = this.scale;

    // Dark overlay behind panel
    this.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.6);

    // Panel — wider + taller so text and buttons are comfortable on mobile/iPad
    const pw = Math.min(780, width - 40);
    const ph = Math.min(530, height - 40);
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
      fontSize: '24px',
      color: '#ffffff',
      wordWrap: { width: pw - 40 },
      align: 'center',
      lineSpacing: 4,
    }).setOrigin(0.5, 0);

    contentY += 90;

    // Answer buttons (2 x 2 grid)
    const btnW = (pw - 52) / 2;
    const btnH = 72;
    const btnGap = 14;
    const gridX = px + 16;
    const correctIndex = q.options.indexOf(q.answer);

    q.options.forEach((opt, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const bx = gridX + col * (btnW + btnGap) + btnW / 2;
      const by = contentY + row * (btnH + btnGap) + btnH / 2;
      // Show Myanmar label if available; correctness is determined by index, not string match
      const displayLabel = (isMM && q.optionsMM?.[i]) ? q.optionsMM[i] : opt;
      this.buildAnswerButton(bx, by, btnW, btnH, displayLabel, i === correctIndex, i);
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
    if (!this.data_?.question || this.answered) return;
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
    label: string, isCorrect: boolean, colorIdx: number
  ) {
    const R     = Math.floor(h / 2);  // full pill shape
    const color = BTN_COLORS[colorIdx % BTN_COLORS.length]!;
    const lite  = Phaser.Display.Color.ValueToColor(color).lighten(22).color;

    const gfx = this.add.graphics();
    const draw = (state: 'idle' | 'hover' | 'correct' | 'wrong') => {
      gfx.clear();
      const fill = state === 'correct' ? 0x27ae60
                 : state === 'wrong'   ? 0xc0392b
                 : state === 'hover'   ? lite : color;
      // Drop shadow
      gfx.fillStyle(0x000000, 0.3);
      gfx.fillRoundedRect(cx - w / 2 + 3, cy - h / 2 + 6, w, h, R);
      // Button body
      gfx.fillStyle(fill, 1);
      gfx.fillRoundedRect(cx - w / 2, cy - h / 2, w, h, R);
      // Top shine (only on upper arc, clipped to top 40%)
      gfx.fillStyle(0xffffff, 0.18);
      gfx.fillRoundedRect(cx - w / 2 + 8, cy - h / 2 + 5, w - 16, h * 0.38, R);
    };
    draw('idle');

    this.add.text(cx, cy, label, {
      fontFamily: 'Arial Black, Arial',
      fontSize: '20px',
      color: '#ffffff',
      wordWrap: { width: w - 24 },
      align: 'center',
    }).setOrigin(0.5);

    const hit = this.add.rectangle(cx, cy, w, h, 0x000000, 0)
      .setInteractive({ useHandCursor: true });

    hit.on('pointerover', () => { if (!this.answered) draw('hover'); });
    hit.on('pointerout',  () => { if (!this.answered) draw('idle'); });
    hit.on('pointerdown', () => {
      if (this.answered) return;
      draw(isCorrect ? 'correct' : 'wrong');
      this.resolveAnswer(isCorrect, hit);
    });
  }

  private resolveAnswer(correct: boolean, clickedBtn: Phaser.GameObjects.Rectangle | null) {
    this.answered = true;
    this.timerEvent.remove();

    const { width, height } = this.scale;
    const ph = Math.min(530, height - 40);
    const py = (height - ph) / 2;

    const resultText = correct ? '✓ Correct!' : (clickedBtn ? '✗ Wrong!' : '⏱ Time\'s up!');
    const resultColor = correct ? '#2ecc71' : '#e74c3c';

    this.add.text(width / 2, py + ph - 20, resultText, {
      fontFamily: 'Georgia', fontSize: '28px', color: resultColor,
      stroke: '#000', strokeThickness: 3,
    }).setOrigin(0.5, 1);

    // Show fun fact (bilingual)
    this.time.delayedCall(600, () => {
      const isMM = (localStorage.getItem('arakan_lang') ?? 'en') === 'mm';
      const fact = (isMM && this.data_.question.factMM) ? this.data_.question.factMM : this.data_.question.fact;
      this.showFact(fact, correct);
    });
  }

  private showFact(fact: string, correct: boolean) {
    const { width, height } = this.scale;
    const pw = Math.min(780, width - 40);
    const ph = Math.min(530, height - 40);

    // Dim existing content slightly
    this.add.rectangle(width / 2, height / 2, pw, ph, 0x000000, 0.5);

    const icon = correct ? '💡' : '📖';
    this.add.text(width / 2, height / 2 - 100, `${icon} Did you know?`, {
      fontFamily: 'Georgia', fontSize: '26px', color: '#f5a623',
      stroke: '#000', strokeThickness: 2,
    }).setOrigin(0.5);

    this.add.text(width / 2, height / 2 - 50, fact, {
      fontFamily: 'Arial', fontSize: '20px', color: '#ffffff',
      wordWrap: { width: pw - 60 }, align: 'center', lineSpacing: 4,
    }).setOrigin(0.5, 0);

    // Continue button — rounded, kid-friendly
    const bx = width / 2, by = height / 2 + 130;
    const bw = 260, bh = 60, br = 30;  // pill shape
    const btnGfx = this.add.graphics();
    const drawCont = (hover: boolean) => {
      btnGfx.clear();
      btnGfx.fillStyle(0x000000, 0.3);
      btnGfx.fillRoundedRect(bx - bw / 2 + 3, by - bh / 2 + 5, bw, bh, br);
      btnGfx.fillStyle(hover ? 0x27ae60 : this.data_.accentColor, 1);
      btnGfx.fillRoundedRect(bx - bw / 2, by - bh / 2, bw, bh, br);
      btnGfx.fillStyle(0xffffff, 0.15);
      btnGfx.fillRoundedRect(bx - bw / 2 + 6, by - bh / 2 + 4, bw - 12, bh / 2 - 4,
        { tl: br - 4, tr: br - 4, bl: 0, br: 0 });
    };
    drawCont(false);
    this.add.text(bx, by, 'Continue →', {
      fontFamily: 'Arial Black, Arial', fontSize: '22px', color: '#ffffff',
    }).setOrigin(0.5);
    const contHit = this.add.rectangle(bx, by, bw, bh, 0x000000, 0)
      .setInteractive({ useHandCursor: true });
    contHit.on('pointerover', () => drawCont(true));
    contHit.on('pointerout',  () => drawCont(false));
    contHit.on('pointerdown', () => {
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
