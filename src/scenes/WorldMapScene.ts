import Phaser from 'phaser';
import { WORLDS } from '../data/questionCorrect';
import type { World } from '../types';
import { SoundManager } from '../audio/SoundManager';

const CARD_W = 240;
const CARD_H = 200;
const CARD_GAP = 24;
const COLS = 3;

export class WorldMapScene extends Phaser.Scene {
  private sfx!: SoundManager;

  constructor() {
    super({ key: 'WorldMapScene' });
  }

  create() {
    this.sfx = new SoundManager(this);
    this.sfx.startMenuBgm();
    const { width, height } = this.scale;
    const isMM = (localStorage.getItem('arakan_lang') ?? 'en') === 'mm';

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
    this.add.text(width / 2, 48, isMM ? 'စောခိုင်ဇံ၏ အံ့ဖွယ် အာရကန်စွန့်စားခန်း' : "Saw Khine Zan's Amazing Arakan Adventure", {
      fontFamily: 'Georgia, serif',
      fontSize: '40px',
      color: '#f5a623',
      stroke: '#000000',
      strokeThickness: 4,
    }).setOrigin(0.5);

    this.add.text(width / 2, 94, isMM ? 'သင်၏ကမ္ဘာကို ရွေးချယ်ပါ' : 'Choose your world', {
      fontFamily: 'Arial',
      fontSize: '22px',
      color: '#ccccff',
      stroke: '#00000055',
      strokeThickness: 2,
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
      this.buildWorldCard(world, cx, cy, isMM);
    });

    // High score display
    const hs = parseInt(localStorage.getItem('arakan_highscore') ?? '0', 10);
    this.add.text(width / 2, height - 36, isMM ? `🏆 အမြင့်ဆုံးရမှတ်: ${hs}` : `🏆 Best Score: ${hs}`, {
      fontFamily: 'Arial Black, Arial',
      fontSize: '20px',
      color: '#f5a623',
      stroke: '#000000',
      strokeThickness: 3,
    }).setOrigin(0.5);

    // Language toggle button (top-right)
    this.buildLangToggle(width, height);

    // Settings button (beside language toggle)
    this.buildSettingsButton(width);

    // Fullscreen toggle button (beside settings)
    this.buildFullscreenButton(width);

    // Social login buttons (top-left)
    this.buildSocialButtons();

    // Privacy policy link — bottom centre (required for AdSense / kids game compliance)
    const privacyText = this.add.text(width / 2, height - 14,
      'Privacy Policy  |  No personal data collected. Ads are child-safe (COPPA/GDPR).',
      {
        fontFamily: 'Arial',
        fontSize: '11px',
        color: '#666688',
      }
    ).setOrigin(0.5, 1).setInteractive({ useHandCursor: true });

    privacyText.on('pointerover', () => privacyText.setColor('#f5a623'));
    privacyText.on('pointerout',  () => privacyText.setColor('#666688'));
    privacyText.on('pointerdown', () => {
      window.open('/privacy.html', '_blank', 'noopener');
    });
  }

  private buildSocialButtons() {
    const savedName = localStorage.getItem('arakan_player_name');

    if (savedName) {
      // Show logged-in state
      this.add.text(16, 20, `👤 ${savedName}`, {
        fontFamily: 'Arial', fontSize: '14px', color: '#f5a623',
        backgroundColor: '#00000066', padding: { x: 8, y: 4 },
      });
      return;
    }

    // Facebook
    const fbBtn = this.add.text(16, 16, '  f  Login', {
      fontFamily: 'Arial', fontSize: '13px', color: '#ffffff',
      backgroundColor: '#1877f2', padding: { x: 8, y: 5 },
    }).setInteractive({ useHandCursor: true });
    fbBtn.on('pointerdown', () => this.handleSocialLogin('facebook'));

    // Google
    const gBtn = this.add.text(16, 50, '  G  Login', {
      fontFamily: 'Arial', fontSize: '13px', color: '#333333',
      backgroundColor: '#ffffff', padding: { x: 8, y: 5 },
    }).setInteractive({ useHandCursor: true });
    gBtn.on('pointerdown', () => this.handleSocialLogin('google'));
  }

  private handleSocialLogin(provider: string) {
    // Facebook Instant Games native auth
    if (provider === 'facebook' && typeof FBInstant !== 'undefined') {
      FBInstant.player.getSignedPlayerInfoAsync('arakan_quest')
        .then((_result: { getPlayerID: () => string; getSignature: () => string }) => {
          const name = FBInstant.player.getName() ?? 'Player';
          localStorage.setItem('arakan_player_name', name);
          this.scene.restart();
        }).catch(() => {/* ignore */});
      return;
    }
    // Web fallback — prompt name
    const name = window.prompt('Enter your display name:');
    if (name && name.trim()) {
      localStorage.setItem('arakan_player_name', name.trim());
      this.scene.restart();
    }
  }

  private buildSettingsButton(width: number) {
    // 44×44 circle button, sits just left of the lang toggle
    // Lang toggle center: width - 12 - 76 = width - 88; its left edge: width - 164
    // Settings circle: gap 10px, radius 22 → center at width - 164 - 10 - 22 = width - 196
    const R  = 22;
    const bx = width - 196;
    const by = 28;

    const getMusicOn = () => localStorage.getItem('arakan_music') !== '0';
    const getSfxOn   = () => localStorage.getItem('arakan_sfx')   !== '0';

    // ── Circle button ────────────────────────────────────────────────────────
    const circleBg = this.add.graphics();
    const drawCircle = (hover: boolean) => {
      circleBg.clear();
      // Shadow
      circleBg.fillStyle(0x000000, 0.35);
      circleBg.fillCircle(bx + 2, by + 3, R);
      // Body
      circleBg.fillStyle(hover ? 0x2e2e7e : 0x12123a, 1);
      circleBg.fillCircle(bx, by, R);
      // Border
      circleBg.lineStyle(2, 0xf5a623, 1);
      circleBg.strokeCircle(bx, by, R);
      // Top shine
      circleBg.fillStyle(0xffffff, 0.10);
      circleBg.fillCircle(bx - 4, by - 6, R * 0.55);
    };
    drawCircle(false);

    this.add.text(bx, by, '⚙', {
      fontFamily: 'Arial', fontSize: '22px', color: '#f5a623',
    }).setOrigin(0.5);

    const hitZone = this.add.circle(bx, by, R, 0x000000, 0)
      .setInteractive({ useHandCursor: true });

    // ── Settings panel ───────────────────────────────────────────────────────
    const panelW = 240;
    const panelH = 148;
    const panelX = bx - panelW + R + 8;   // align panel right edge near button
    const panelY = by + R + 8;

    const panelGfx = this.add.graphics().setDepth(50).setVisible(false);
    const drawPanel = () => {
      panelGfx.clear();
      panelGfx.fillStyle(0x0d0d2e, 0.97);
      panelGfx.fillRoundedRect(panelX, panelY, panelW, panelH, 12);
      panelGfx.lineStyle(2, 0xf5a623, 0.6);
      panelGfx.strokeRoundedRect(panelX, panelY, panelW, panelH, 12);
    };
    drawPanel();

    // Panel title
    const panelTitle = this.add.text(panelX + panelW / 2, panelY + 18, 'Settings', {
      fontFamily: 'Georgia, serif', fontSize: '16px', color: '#f5a623',
    }).setDepth(51).setOrigin(0.5).setVisible(false);

    // Row helper
    const makeRow = (
      label: string,
      rowY: number,
      isOn: () => boolean,
      storageKey: string,
    ) => {
      const lbl = this.add.text(panelX + 16, rowY, label, {
        fontFamily: 'Arial', fontSize: '15px', color: '#ddddff',
      }).setDepth(51).setVisible(false);

      const pillW = 50, pillH = 24, pillR = 12;
      const pillX = panelX + panelW - 16 - pillW;

      const pill = this.add.graphics().setDepth(51).setVisible(false);
      const dot  = this.add.circle(0, 0, 9, 0xffffff).setDepth(52).setVisible(false);

      const drawPill = () => {
        const on = isOn();
        pill.clear();
        pill.fillStyle(on ? 0x27ae60 : 0x444466, 1);
        pill.fillRoundedRect(pillX, rowY - pillH / 2, pillW, pillH, pillR);
        dot.setPosition(
          on ? pillX + pillW - 14 : pillX + 14,
          rowY,
        );
        dot.setFillStyle(on ? 0xffffff : 0x888899);
      };
      drawPill();

      const hit = this.add.rectangle(
        pillX + pillW / 2, rowY, pillW + 8, pillH + 8, 0x000000, 0,
      ).setDepth(53).setInteractive({ useHandCursor: true }).setVisible(false);

      hit.on('pointerdown', () => {
        const next = !isOn();
        localStorage.setItem(storageKey, next ? '1' : '0');
        drawPill();
        if (storageKey === 'arakan_music') {
          if (next) this.sfx.startMenuBgm(); else this.sfx.stopBgm();
        }
      });

      return { lbl, pill, dot, hit };
    };

    const musicRow = makeRow('🎵  Music',    panelY + 58, getMusicOn, 'arakan_music');
    const sfxRow   = makeRow('🔊  Sound FX', panelY + 108, getSfxOn,   'arakan_sfx');

    const allPanelItems: Phaser.GameObjects.GameObject[] = [
      panelGfx, panelTitle,
      musicRow.lbl, musicRow.pill, musicRow.dot, musicRow.hit,
      sfxRow.lbl,   sfxRow.pill,   sfxRow.dot,   sfxRow.hit,
    ];

    let open = false;
    const setPanelVisible = (v: boolean) => {
      open = v;
      allPanelItems.forEach(o => (o as unknown as Phaser.GameObjects.Components.Visible).setVisible(v));
      drawPanel();
    };

    hitZone.on('pointerover', () => drawCircle(true));
    hitZone.on('pointerout',  () => drawCircle(false));
    hitZone.on('pointerdown', () => setPanelVisible(!open));

    this.input.on('pointerdown', (_ptr: Phaser.Input.Pointer, targets: Phaser.GameObjects.GameObject[]) => {
      if (open && !targets.includes(hitZone) && !allPanelItems.some(o => targets.includes(o))) {
        setPanelVisible(false);
      }
    });
  }

  private buildFullscreenButton(width: number) {
    // 44×44 circle button, sits just left of the settings button
    // Settings center: width - 196; its left edge: width - 218
    // Fullscreen circle: gap 10px, radius 22 → center at width - 218 - 10 - 22 = width - 250
    const R  = 22;
    const bx = width - 250;
    const by = 28;

    const bg = this.add.graphics();
    const drawBg = (hover: boolean) => {
      bg.clear();
      bg.fillStyle(0x000000, 0.35);
      bg.fillCircle(bx + 2, by + 3, R);
      bg.fillStyle(hover ? 0x2e2e7e : 0x12123a, 1);
      bg.fillCircle(bx, by, R);
      bg.lineStyle(2, 0x8888cc, 1);
      bg.strokeCircle(bx, by, R);
      bg.fillStyle(0xffffff, 0.10);
      bg.fillCircle(bx - 4, by - 6, R * 0.55);
    };
    drawBg(false);

    const getLabel = () => document.fullscreenElement ? '✕⛶' : '⛶';
    const iconText = this.add.text(bx, by, getLabel(), {
      fontFamily: 'Arial', fontSize: '20px', color: '#ccccff',
    }).setOrigin(0.5);

    const toggle = () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
      } else {
        document.exitFullscreen().catch(() => {});
      }
    };

    const hitZone = this.add.circle(bx, by, R, 0x000000, 0)
      .setInteractive({ useHandCursor: true });

    hitZone.on('pointerover', () => drawBg(true));
    hitZone.on('pointerout',  () => drawBg(false));
    hitZone.on('pointerdown', () => { toggle(); });

    const onFsChange = () => iconText.setText(getLabel());
    document.addEventListener('fullscreenchange', onFsChange);
    this.events.once('shutdown', () => document.removeEventListener('fullscreenchange', onFsChange));

    this.input.keyboard!.on('keydown-F', () => {
      if (!document.fullscreenElement) toggle();
    });
  }

  private buildLangToggle(width: number, _height: number) {
    const lang = localStorage.getItem('arakan_lang') ?? 'en';
    const isMM = lang === 'mm';

    // Larger pill toggle — 152×44, right-aligned with 12px margin
    const BW = 152, BH = 44, R = 22;
    const btnX = width - 12 - BW / 2;
    const btnY = 28;

    const bg = this.add.graphics();
    bg.fillStyle(0x12123a, 1);
    bg.fillRoundedRect(btnX - BW / 2, btnY - BH / 2, BW, BH, R);
    bg.lineStyle(2, 0x6666bb, 1);
    bg.strokeRoundedRect(btnX - BW / 2, btnY - BH / 2, BW, BH, R);

    // Active half highlight
    const hw = BW / 2 - 4;
    const activeHighlight = this.add.graphics();
    activeHighlight.fillStyle(0xf5a623, 0.3);
    activeHighlight.fillRoundedRect(
      isMM ? btnX + 2 : btnX - BW / 2 + 2,
      btnY - BH / 2 + 2, hw, BH - 4, R - 2,
    );

    this.add.text(btnX - BW / 4, btnY, 'EN', {
      fontFamily: 'Arial Black, Arial', fontSize: '16px',
      color: isMM ? '#666688' : '#f5a623',
    }).setOrigin(0.5);

    this.add.text(btnX + BW / 4, btnY, 'မြန်မာ', {
      fontFamily: 'Arial', fontSize: '15px',
      color: isMM ? '#f5a623' : '#666688',
    }).setOrigin(0.5);

    this.add.rectangle(btnX, btnY, BW, BH, 0x000000, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        const cur = localStorage.getItem('arakan_lang') ?? 'en';
        localStorage.setItem('arakan_lang', cur === 'mm' ? 'en' : 'mm');
        this.scene.restart();
      });
  }

  private buildWorldCard(world: World, x: number, y: number, isMM = false) {
    const isUnlocked = true;

    // ── Card background ───────────────────────────────────────────────────────
    const card = this.add.graphics();
    const drawCard = (hover: boolean) => {
      card.clear();
      card.fillStyle(hover ? 0x252560 : (isUnlocked ? 0x1a1a3e : 0x111122), 1);
      card.fillRoundedRect(x, y, CARD_W, CARD_H, 12);
      card.lineStyle(hover ? 3 : 2, isUnlocked ? world.accentColor : 0x333355, 1);
      card.strokeRoundedRect(x, y, CARD_W, CARD_H, 12);
    };
    drawCard(false);

    if (isUnlocked) {
      const bar = this.add.graphics();
      bar.fillStyle(world.accentColor, 1);
      bar.fillRoundedRect(x + 2, y + 2, CARD_W - 4, 8, { tl: 10, tr: 10, bl: 0, br: 0 });
    }

    // World number circle
    this.add.circle(x + 34, y + 42, 22, isUnlocked ? world.accentColor : 0x333355);
    this.add.text(x + 34, y + 42, String(world.id), {
      fontFamily: 'Georgia', fontSize: '24px', color: '#ffffff',
    }).setOrigin(0.5);

    // World name & subtitle
    const displayName     = (isMM && world.nameMM)     ? world.nameMM     : world.name;
    const displaySubtitle = (isMM && world.subtitleMM) ? world.subtitleMM : world.subtitle;

    this.add.text(x + 64, y + 24, displayName, {
      fontFamily: 'Georgia', fontSize: '16px',
      color: isUnlocked ? '#ffffff' : '#666688',
      wordWrap: { width: CARD_W - 74 }, lineSpacing: 3,
    });

    this.add.text(x + 64, y + 68, displaySubtitle, {
      fontFamily: 'Arial', fontSize: '12px',
      color: isUnlocked ? '#aaaaaa' : '#444466',
      wordWrap: { width: CARD_W - 74 },
    });

    // ── Stage dots (original design) ──────────────────────────────────────────
    const dotCount   = world.stages.length;
    const dotRadius  = 14;
    const dotSpacing = (CARD_W - 28) / dotCount;
    const dotRowY    = y + CARD_H - 30;

    world.stages.forEach((stage, si) => {
      const stageUnlocked = si === 0 || !!localStorage.getItem(`stage_${world.id}_${stage.stage}_unlocked`);
      const dotX = x + 12 + dotSpacing * si + dotSpacing / 2;

      if (si < dotCount - 1) {
        const lineGfx = this.add.graphics();
        lineGfx.lineStyle(2, stageUnlocked ? world.accentColor : 0x333355, 0.4);
        lineGfx.beginPath();
        lineGfx.moveTo(dotX + dotRadius, dotRowY);
        lineGfx.lineTo(dotX + dotSpacing - dotRadius, dotRowY);
        lineGfx.strokePath();
      }

      const dot = this.add.circle(dotX, dotRowY, dotRadius, stageUnlocked ? world.accentColor : 0x2a2a4a);

      if (stageUnlocked && si < dotCount - 1) {
        this.add.text(dotX, dotRowY, '★', {
          fontFamily: 'Arial', fontSize: '13px', color: '#ffffff',
        }).setOrigin(0.5);
      } else {
        this.add.text(dotX, dotRowY, String(stage.stage), {
          fontFamily: 'Arial', fontSize: '13px',
          color: stageUnlocked ? '#ffffff' : '#444466',
        }).setOrigin(0.5);
      }

      // Individual dot → go directly to that stage (depth 6 so it sits above the card hit zone)
      if (stageUnlocked) {
        dot.setInteractive({ useHandCursor: true }).setDepth(6);
        dot.on('pointerover', () => dot.setFillStyle(Phaser.Display.Color.ValueToColor(world.accentColor).lighten(20).color));
        dot.on('pointerout',  () => dot.setFillStyle(world.accentColor));
        dot.on('pointerdown', () => {
          this.sfx.coin();
          this.sfx.stopBgm();
          this.scene.start('GameScene', {
            world: world.id, stage: stage.stage,
            questions: stage.questions,
            accentColor: world.accentColor, bgKey: world.bgKey,
          });
        });
      }
    });

    // ── Whole card hit zone (depth 5, under dots) → opens stage picker ────────
    if (isUnlocked) {
      const hitArea = this.add.rectangle(x + CARD_W / 2, y + CARD_H / 2, CARD_W, CARD_H, 0x000000, 0)
        .setDepth(5).setInteractive({ useHandCursor: true });
      hitArea.on('pointerover', () => drawCard(true));
      hitArea.on('pointerout',  () => drawCard(false));
      hitArea.on('pointerdown', () => {
        this.sfx.coin();
        this.showStagePicker(world, isMM);
      });
    } else {
      this.add.text(x + CARD_W / 2, y + CARD_H / 2 - 8, '🔒', { fontSize: '24px' }).setOrigin(0.5);
    }
  }

  private showStagePicker(world: World, isMM: boolean) {
    const { width, height } = this.scale;

    // ── Dim overlay ──────────────────────────────────────────────────────────
    const overlay = this.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.7)
      .setDepth(80).setInteractive(); // blocks clicks behind

    // ── Modal panel ──────────────────────────────────────────────────────────
    const MW = Math.min(560, width - 40);
    const stageCount = world.stages.length;
    const btnH = 72;
    const btnGap = 14;
    const MH = 90 + stageCount * (btnH + btnGap) + 20;
    const MX = (width - MW) / 2;
    const MY = (height - MH) / 2;

    const panel = this.add.graphics().setDepth(81);
    panel.fillStyle(0x0d0d2e, 0.98);
    panel.fillRoundedRect(MX, MY, MW, MH, 16);
    panel.lineStyle(3, world.accentColor, 1);
    panel.strokeRoundedRect(MX, MY, MW, MH, 16);

    // Accent bar
    panel.fillStyle(world.accentColor, 1);
    panel.fillRoundedRect(MX + 2, MY + 2, MW - 4, 8, { tl: 14, tr: 14, bl: 0, br: 0 });

    // Title
    const displayName = (isMM && world.nameMM) ? world.nameMM : world.name;
    this.add.text(width / 2, MY + 34, displayName, {
      fontFamily: 'Georgia, serif', fontSize: '22px', color: '#f5a623',
      stroke: '#000', strokeThickness: 2,
    }).setOrigin(0.5).setDepth(82);

    this.add.text(width / 2, MY + 58, isMM ? 'အဆင့်ရွေးချယ်ပါ' : 'Choose a Stage', {
      fontFamily: 'Arial', fontSize: '15px', color: '#aaaacc',
    }).setOrigin(0.5).setDepth(82);

    // ── Stage buttons ────────────────────────────────────────────────────────
    const allItems: Phaser.GameObjects.GameObject[] = [overlay, panel];

    world.stages.forEach((stage, si) => {
      const stageUnlocked = si === 0 || !!localStorage.getItem(`stage_${world.id}_${stage.stage}_unlocked`);
      const bx = width / 2;
      const by = MY + 82 + si * (btnH + btnGap) + btnH / 2;
      const bw = MW - 40;

      const btnGfx = this.add.graphics().setDepth(82);
      const drawBtn = (hover: boolean) => {
        btnGfx.clear();
        if (!stageUnlocked) {
          btnGfx.fillStyle(0x222244, 1);
          btnGfx.fillRoundedRect(bx - bw / 2, by - btnH / 2, bw, btnH, 12);
          btnGfx.lineStyle(1, 0x333366, 1);
          btnGfx.strokeRoundedRect(bx - bw / 2, by - btnH / 2, bw, btnH, 12);
          return;
        }
        const fill = hover
          ? Phaser.Display.Color.ValueToColor(world.accentColor).lighten(20).color
          : world.accentColor;
        // Shadow
        btnGfx.fillStyle(0x000000, 0.35);
        btnGfx.fillRoundedRect(bx - bw / 2 + 3, by - btnH / 2 + 5, bw, btnH, 12);
        // Body
        btnGfx.fillStyle(fill, 1);
        btnGfx.fillRoundedRect(bx - bw / 2, by - btnH / 2, bw, btnH, 12);
        // Shine
        btnGfx.fillStyle(0xffffff, 0.15);
        btnGfx.fillRoundedRect(bx - bw / 2 + 8, by - btnH / 2 + 5, bw - 16, btnH * 0.38, 8);
      };
      drawBtn(false);

      const label = stageUnlocked
        ? (isMM ? `အဆင့် ${stage.stage}` : `Stage ${stage.stage}`)
        : (isMM ? `🔒 အဆင့် ${stage.stage}` : `🔒 Stage ${stage.stage}`);

      const btnText = this.add.text(bx, by, label, {
        fontFamily: 'Arial Black, Arial', fontSize: '22px',
        color: stageUnlocked ? '#ffffff' : '#555577',
      }).setOrigin(0.5).setDepth(83);

      allItems.push(btnGfx, btnText);

      if (stageUnlocked) {
        const hit = this.add.rectangle(bx, by, bw, btnH, 0x000000, 0)
          .setDepth(84).setInteractive({ useHandCursor: true });
        hit.on('pointerover', () => drawBtn(true));
        hit.on('pointerout',  () => drawBtn(false));
        hit.on('pointerdown', () => {
          this.sfx.stopBgm();
          this.scene.start('GameScene', {
            world: world.id,
            stage: stage.stage,
            questions: stage.questions,
            accentColor: world.accentColor,
            bgKey: world.bgKey,
          });
        });
        allItems.push(hit);
      }
    });

    // ── Close button ─────────────────────────────────────────────────────────
    const closeY = MY + MH - 30;
    const closeTxt = this.add.text(width / 2, closeY, isMM ? '✕ ပိတ်မည်' : '✕ Close', {
      fontFamily: 'Arial Black, Arial', fontSize: '16px', color: '#aaaacc',
    }).setOrigin(0.5).setDepth(84).setInteractive({ useHandCursor: true });

    closeTxt.on('pointerover', () => closeTxt.setColor('#ffffff'));
    closeTxt.on('pointerout',  () => closeTxt.setColor('#aaaacc'));
    closeTxt.on('pointerdown', () => allItems.forEach(o => o.destroy()));

    overlay.on('pointerdown', () => allItems.forEach(o => o.destroy()));

    allItems.push(closeTxt);
  }
}
