import Phaser from 'phaser';
import { WORLDS } from '../data/questionCorrect';
import type { World } from '../types';
import { SoundManager } from '../audio/SoundManager';

const CARD_W = 200;
const CARD_H = 168;   // taller to accommodate 2-line world names in Myanmar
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
      this.buildWorldCard(world, cx, cy, isMM);
    });

    // High score display
    const hs = parseInt(localStorage.getItem('arakan_highscore') ?? '0', 10);
    this.add.text(width / 2, height - 32, isMM ? `အမြင့်ဆုံးရမှတ်: ${hs}` : `Best Score: ${hs}`, {
      fontFamily: 'Arial',
      fontSize: '16px',
      color: '#f5a623',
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
    // ⚙ icon sits to the left of the lang toggle (lang is at width-80, we go width-210)
    const bx = width - 210;
    const by = 32;

    // Read saved prefs
    const getMusicOn = () => localStorage.getItem('arakan_music') !== '0';
    const getSfxOn   = () => localStorage.getItem('arakan_sfx')   !== '0';

    // ── Gear button ───────────────────────────────────────────────────────────
    const gearBg = this.add.graphics();
    const drawGearBg = (hover: boolean) => {
      gearBg.clear();
      gearBg.fillStyle(hover ? 0x2a2a6e : 0x1a1a4e, 1);
      gearBg.fillRoundedRect(bx - 18, by - 16, 36, 32, 8);
      gearBg.lineStyle(1, 0x6666aa, 1);
      gearBg.strokeRoundedRect(bx - 18, by - 16, 36, 32, 8);
    };
    drawGearBg(false);

    const gearIcon = this.add.text(bx, by, '⚙', {
      fontFamily: 'Arial', fontSize: '18px', color: '#f5a623',
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    // ── Settings panel (hidden by default) ───────────────────────────────────
    const panelW = 220;
    const panelH = 120;
    const panelX = bx - panelW / 2 + 18;
    const panelY = by + 24;

    const panelGfx = this.add.graphics().setDepth(50).setVisible(false);
    const drawPanel = () => {
      panelGfx.clear();
      panelGfx.fillStyle(0x0d0d2e, 0.96);
      panelGfx.fillRoundedRect(panelX, panelY, panelW, panelH, 10);
      panelGfx.lineStyle(1, 0x6666aa, 1);
      panelGfx.strokeRoundedRect(panelX, panelY, panelW, panelH, 10);
    };
    drawPanel();

    // Row helper — draws one toggle row and returns the hit zone
    const makeRow = (
      label: string,
      rowY: number,
      isOn: () => boolean,
      storageKey: string,
      onToggle: (on: boolean) => void,
    ) => {
      const lbl = this.add.text(panelX + 14, rowY, label, {
        fontFamily: 'Arial', fontSize: '13px', color: '#cccccc',
      }).setDepth(51).setVisible(false);

      const pill = this.add.graphics().setDepth(51).setVisible(false);
      const dot  = this.add.circle(0, 0, 7, 0xffffff).setDepth(52).setVisible(false);

      const drawPill = () => {
        const on = isOn();
        pill.clear();
        pill.fillStyle(on ? 0x27ae60 : 0x555577, 1);
        pill.fillRoundedRect(panelX + panelW - 56, rowY - 1, 42, 18, 9);
        dot.setPosition(
          on ? panelX + panelW - 56 + 42 - 12 : panelX + panelW - 56 + 12,
          rowY + 8,
        );
        dot.setFillStyle(on ? 0xffffff : 0x999999);
      };
      drawPill();

      // Hit zone over the pill
      const hit = this.add.rectangle(
        panelX + panelW - 35, rowY + 8, 46, 22, 0x000000, 0,
      ).setDepth(53).setInteractive({ useHandCursor: true }).setVisible(false);

      hit.on('pointerdown', () => {
        const next = !isOn();
        localStorage.setItem(storageKey, next ? '1' : '0');
        onToggle(next);
        drawPill();
        // Apply immediately to running BGM/SFX
        if (storageKey === 'arakan_music') {
          if (next) this.sfx.startMenuBgm(); else this.sfx.stopBgm();
        }
      });

      return { lbl, pill, dot, hit };
    };

    const musicRow = makeRow(
      '🎵 Music',
      panelY + 22,
      getMusicOn,
      'arakan_music',
      () => {},
    );
    const sfxRow = makeRow(
      '🔊 Sound FX',
      panelY + 62,
      getSfxOn,
      'arakan_sfx',
      () => {},
    );

    const allPanelItems = [
      panelGfx,
      musicRow.lbl, musicRow.pill, musicRow.dot, musicRow.hit,
      sfxRow.lbl,   sfxRow.pill,   sfxRow.dot,   sfxRow.hit,
    ];

    let open = false;
    const setPanelVisible = (v: boolean) => {
      open = v;
      allPanelItems.forEach(o => o.setVisible(v));
      drawPanel();
    };

    gearIcon.on('pointerover', () => drawGearBg(true));
    gearIcon.on('pointerout',  () => drawGearBg(false));
    gearIcon.on('pointerdown', () => setPanelVisible(!open));

    // Close panel when clicking elsewhere
    this.input.on('pointerdown', (_ptr: Phaser.Input.Pointer, targets: Phaser.GameObjects.GameObject[]) => {
      if (open && !targets.includes(gearIcon) && !allPanelItems.some(o => targets.includes(o))) {
        setPanelVisible(false);
      }
    });
  }

  private buildFullscreenButton(width: number) {
    // Sits to the left of the settings button (settings is at width-210, we go width-258)
    const bx = width - 258;
    const by = 32;

    const bg = this.add.graphics();
    const drawBg = (hover: boolean) => {
      bg.clear();
      bg.fillStyle(hover ? 0x2a2a6e : 0x1a1a4e, 1);
      bg.fillRoundedRect(bx - 18, by - 16, 36, 32, 8);
      bg.lineStyle(1, 0x6666aa, 1);
      bg.strokeRoundedRect(bx - 18, by - 16, 36, 32, 8);
    };
    drawBg(false);

    const icon = this.add.text(bx, by,
      document.fullscreenElement ? '⊡' : '⊞',
      { fontFamily: 'Arial', fontSize: '16px', color: '#f5a623' }
    ).setOrigin(0.5).setInteractive({ useHandCursor: true });

    const updateIcon = () => {
      icon.setText(document.fullscreenElement ? '⊡' : '⊞');
    };

    const toggle = () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
      } else {
        document.exitFullscreen().catch(() => {});
      }
    };

    icon.on('pointerover', () => drawBg(true));
    icon.on('pointerout',  () => drawBg(false));
    icon.on('pointerdown', () => toggle());

    // Update icon when fullscreen state changes externally (e.g. user presses Esc)
    document.addEventListener('fullscreenchange', updateIcon);
    this.events.once('shutdown', () =>
      document.removeEventListener('fullscreenchange', updateIcon)
    );

    // Keyboard: F = enter fullscreen, Esc is handled natively by browser
    this.input.keyboard!.on('keydown-F', () => {
      if (!document.fullscreenElement) toggle();
    });
  }

  private buildLangToggle(width: number, _height: number) {
    const lang = localStorage.getItem('arakan_lang') ?? 'en';
    const isMM = lang === 'mm';

    const btnX = width - 80;
    const btnY = 32;

    // Button background
    const bg = this.add.graphics();
    bg.fillStyle(0x1a1a4e, 1);
    bg.fillRoundedRect(btnX - 52, btnY - 16, 104, 32, 8);
    bg.lineStyle(1, 0x6666aa, 1);
    bg.strokeRoundedRect(btnX - 52, btnY - 16, 104, 32, 8);

    // Active side highlight
    const activeX = isMM ? btnX + 2 : btnX - 50;
    const activeHighlight = this.add.graphics();
    activeHighlight.fillStyle(0xf5a623, 0.25);
    activeHighlight.fillRoundedRect(activeX, btnY - 14, 48, 28, 6);

    // Labels
    this.add.text(btnX - 26, btnY, 'EN', {
      fontFamily: 'Arial', fontSize: '13px',
      color: isMM ? '#888888' : '#f5a623',
      fontStyle: isMM ? 'normal' : 'bold',
    }).setOrigin(0.5);

    this.add.text(btnX + 28, btnY, 'မြန်မာ', {
      fontFamily: 'Arial', fontSize: '13px',
      color: isMM ? '#f5a623' : '#888888',
      fontStyle: isMM ? 'bold' : 'normal',
    }).setOrigin(0.5);

    // Invisible hit zone
    const hitZone = this.add.rectangle(btnX, btnY, 104, 32, 0x000000, 0)
      .setInteractive({ useHandCursor: true });

    hitZone.on('pointerdown', () => {
      const current = localStorage.getItem('arakan_lang') ?? 'en';
      localStorage.setItem('arakan_lang', current === 'mm' ? 'en' : 'mm');
      this.scene.restart();
    });
  }

  private buildWorldCard(world: World, x: number, y: number, isMM = false) {
    // World card is "open" (shows accent colours) when any stage is reachable
    const isUnlocked = true; // All worlds show stage 1 from the start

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
    const displayName     = (isMM && world.nameMM)     ? world.nameMM     : world.name;
    const displaySubtitle = (isMM && world.subtitleMM) ? world.subtitleMM : world.subtitle;

    // Name: 2 lines max at 13px ≈ 32px tall; subtitle sits 34px below name top
    this.add.text(x + 56, y + 20, displayName, {
      fontFamily: 'Georgia',
      fontSize: '13px',
      color: isUnlocked ? '#ffffff' : '#666688',
      wordWrap: { width: CARD_W - 64 },
      lineSpacing: 2,
    });

    this.add.text(x + 56, y + 58, displaySubtitle, {
      fontFamily: 'Arial',
      fontSize: '11px',
      color: isUnlocked ? '#aaaaaa' : '#444466',
      wordWrap: { width: CARD_W - 64 },
    });

    // Stage dots — 5 per world, evenly spaced inside the card
    const dotCount  = world.stages.length;
    const dotRadius = 11;
    const dotSpacing = (CARD_W - 24) / dotCount;   // ~35px for 5 dots in 200px card
    const dotRowY = y + CARD_H - 26;

    world.stages.forEach((stage, si) => {
      // Stage 1 always open; later stages require progression save
      const stageUnlocked = si === 0 || !!localStorage.getItem(`stage_${world.id}_${stage.stage}_unlocked`);
      const dotX = x + 12 + dotSpacing * si + dotSpacing / 2;

      // Connector line between dots
      if (si < dotCount - 1) {
        const lineGfx = this.add.graphics();
        lineGfx.lineStyle(2, stageUnlocked ? world.accentColor : 0x333355, 0.4);
        lineGfx.beginPath();
        lineGfx.moveTo(dotX + dotRadius, dotRowY);
        lineGfx.lineTo(dotX + dotSpacing - dotRadius, dotRowY);
        lineGfx.strokePath();
      }

      const dot = this.add.circle(dotX, dotRowY, dotRadius, stageUnlocked ? world.accentColor : 0x2a2a4a);

      // Completed stages get a star inside
      if (stageUnlocked && si < dotCount - 1) {
        this.add.text(dotX, dotRowY, '★', {
          fontFamily: 'Arial', fontSize: '10px',
          color: '#ffffff',
        }).setOrigin(0.5);
      } else {
        this.add.text(dotX, dotRowY, String(stage.stage), {
          fontFamily: 'Arial', fontSize: '10px',
          color: stageUnlocked ? '#ffffff' : '#444466',
        }).setOrigin(0.5);
      }

      if (stageUnlocked) {
        dot.setInteractive({ useHandCursor: true });
        dot.on('pointerover', () => dot.setFillStyle(Phaser.Display.Color.ValueToColor(world.accentColor).lighten(20).color));
        dot.on('pointerout',  () => dot.setFillStyle(world.accentColor));
        dot.on('pointerdown', () => {
          this.sfx.coin();
          this.sfx.stopBgm();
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
