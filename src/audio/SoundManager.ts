/**
 * SoundManager — procedural audio for Arakan Adventure.
 *
 * All sounds are generated in real-time with the Web Audio API so the game
 * has full audio immediately with no asset downloads required.
 *
 * When you are ready to upgrade to recorded audio:
 *   1. Drop mp3/ogg files into public/assets/audio/
 *   2. Load them in BootScene with this.load.audio(...)
 *   3. Replace the procedural method bodies with this.scene.sound.play(...)
 */

export class SoundManager {
  private ctx: AudioContext;
  private master: GainNode;
  private bgmPlaying = false;
  private bgmTimer: ReturnType<typeof setTimeout> | null = null;
  private bgmNodes: OscillatorNode[] = [];
  private bgmNoteIndex = 0;

  // ── Two BGM sequences ──────────────────────────────────────────────────────

  /** Menu — gentle, slower (60 bpm feel) */
  private readonly MENU_BGM: Array<[number, number]> = [
    [523, 0.5],[659, 0.25],[784, 0.5],[659, 0.25],[523, 0.5],
    [587, 0.5],[659, 0.75],[0, 0.25],
    [784, 0.5],[880, 0.25],[784, 0.5],[659, 0.25],[523, 0.5],
    [659, 0.5],[784, 1.0], [0, 0.5],
    [392, 0.5],[523, 0.25],[659, 0.5],[523, 0.25],[392, 0.5],
    [440, 0.5],[523, 0.75],[0, 0.25],
    [523, 0.25],[659, 0.25],[784, 0.25],[880, 0.25],
    [784, 0.5],[659, 0.5],[523, 1.0], [0, 0.5],
  ];

  /** Game — upbeat, slightly faster (88 bpm feel) */
  private readonly GAME_BGM: Array<[number, number]> = [
    [523, 0.3],[659, 0.15],[784, 0.3],[659, 0.15],[523, 0.3],
    [587, 0.3],[659, 0.45],[0, 0.15],
    [784, 0.3],[880, 0.15],[784, 0.3],[659, 0.15],[523, 0.3],
    [659, 0.3],[784, 0.6], [0, 0.3],
    [392, 0.3],[523, 0.15],[659, 0.3],[784, 0.3],[880, 0.3],
    [784, 0.15],[659, 0.3],[523, 0.45],[0, 0.15],
    [523, 0.2],[659, 0.2],[784, 0.2],[880, 0.2],
    [784, 0.2],[659, 0.2],[523, 0.6], [0, 0.4],
  ];

  private currentBgm: Array<[number, number]> = this.MENU_BGM;

  // ── Lifecycle ──────────────────────────────────────────────────────────────

  constructor(scene: Phaser.Scene) {
    const sm = scene.sound as Phaser.Sound.WebAudioSoundManager;
    this.ctx = sm.context;

    this.master = this.ctx.createGain();
    this.master.gain.value = 0.45;
    this.master.connect(this.ctx.destination);
  }

  destroy() {
    this.stopBgm();
  }

  // ── Pref helpers ───────────────────────────────────────────────────────────

  private isMusicOn() { return localStorage.getItem('arakan_music') !== '0'; }
  private isSfxOn()   { return localStorage.getItem('arakan_sfx')   !== '0'; }

  // ── Internal primitives ────────────────────────────────────────────────────

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    vol = 0.3,
    delay = 0,
  ) {
    if (!this.isSfxOn()) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  private sweep(
    fromF: number,
    toF: number,
    duration: number,
    type: OscillatorType = 'sine',
    vol = 0.3,
    delay = 0,
  ) {
    if (!this.isSfxOn()) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(fromF, t);
    osc.frequency.exponentialRampToValueAtTime(toF, t + duration);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  // ── Sound effects ──────────────────────────────────────────────────────────

  jump() {
    this.sweep(260, 520, 0.12, 'sine', 0.22);
  }

  doubleJump() {
    this.sweep(340, 680, 0.1, 'sine', 0.18);
    this.sweep(440, 880, 0.1, 'sine', 0.14, 0.07);
  }

  spring() {
    this.sweep(160, 1400, 0.22, 'sine', 0.28);
    this.tone(1760, 0.15, 'sine', 0.15, 0.18);
  }

  coin() {
    this.tone(1046, 0.07, 'sine', 0.22);       // C6
    this.tone(1319, 0.12, 'sine', 0.22, 0.07); // E6
  }

  correct() {
    // Bright ascending fanfare: C5 → E5 → G5
    this.tone(523, 0.14, 'sine', 0.28);
    this.tone(659, 0.14, 'sine', 0.28, 0.14);
    this.tone(784, 0.30, 'sine', 0.32, 0.28);
  }

  wrong() {
    // Descending buzzy groan
    this.sweep(300, 160, 0.3, 'square', 0.18);
    this.sweep(240, 120, 0.2, 'square', 0.12, 0.18);
  }

  enemyDefeat() {
    this.sweep(440, 200, 0.18, 'sawtooth', 0.22);
    this.tone(660, 0.1, 'sine', 0.18, 0.06);
  }

  bossDefeat() {
    // 4-note victory fanfare
    [523, 659, 784, 1046].forEach((f, i) => {
      this.tone(f, i === 3 ? 0.55 : 0.17, 'sine', 0.32, i * 0.17);
    });
    // shimmer on top
    this.tone(2093, 0.4, 'sine', 0.12, 0.52);
  }

  stageComplete() {
    // Rising scale
    [523, 587, 659, 698, 784, 880, 988, 1046].forEach((f, i) => {
      this.tone(f, 0.14, 'sine', 0.22, i * 0.09);
    });
  }

  playerHit() {
    this.sweep(380, 190, 0.28, 'square', 0.2);
  }

  /** Quiet growl emitted periodically while an enemy patrols */
  enemyPatrol() {
    this.sweep(140, 100, 0.25, 'sawtooth', 0.06);
    this.tone(80, 0.2, 'square', 0.04, 0.12);
  }

  /** Alarmed snarl when an enemy first spots the player and starts chasing */
  enemyAggro() {
    this.sweep(200, 420, 0.12, 'sawtooth', 0.14);
    this.sweep(420, 260, 0.15, 'sawtooth', 0.10, 0.12);
  }

  // ── Background music ───────────────────────────────────────────────────────

  startMenuBgm() {
    this.currentBgm = this.MENU_BGM;
    this._startBgm();
  }

  startGameBgm() {
    this.currentBgm = this.GAME_BGM;
    this._startBgm();
  }

  private _startBgm() {
    if (!this.isMusicOn()) return;
    if (this.bgmPlaying) this.stopBgm();
    this.bgmPlaying = true;
    this.bgmNoteIndex = 0;
    this._scheduleBgmNote(this.ctx.currentTime + 0.1);
  }

  private _scheduleBgmNote(startTime: number) {
    if (!this.bgmPlaying) return;

    const [freq, dur] = this.currentBgm[this.bgmNoteIndex];

    if (freq > 0) {
      const osc   = this.ctx.createOscillator();
      const gain  = this.ctx.createGain();
      const filt  = this.ctx.createBiquadFilter();

      filt.type = 'lowpass';
      filt.frequency.value = 1800;

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, startTime);

      const attack = 0.02;
      const release = Math.min(0.06, dur * 0.25);
      const sustain = dur - attack - release;

      gain.gain.setValueAtTime(0.001, startTime);
      gain.gain.linearRampToValueAtTime(0.16, startTime + attack);
      if (sustain > 0) gain.gain.setValueAtTime(0.16, startTime + attack + sustain);
      gain.gain.linearRampToValueAtTime(0.001, startTime + dur);

      osc.connect(filt);
      filt.connect(gain);
      gain.connect(this.master);

      osc.start(startTime);
      osc.stop(startTime + dur + 0.02);
      this.bgmNodes.push(osc);
    }

    this.bgmNoteIndex = (this.bgmNoteIndex + 1) % this.currentBgm.length;
    const nextStart = startTime + dur;
    const delayMs   = Math.max(0, (nextStart - this.ctx.currentTime) * 1000 - 30);

    this.bgmTimer = setTimeout(() => this._scheduleBgmNote(nextStart), delayMs);
  }

  stopBgm() {
    this.bgmPlaying = false;
    if (this.bgmTimer) { clearTimeout(this.bgmTimer); this.bgmTimer = null; }
    this.bgmNodes.forEach(o => { try { o.stop(); } catch (_) {/* already stopped */} });
    this.bgmNodes = [];
  }

  setMasterVolume(v: number) {
    this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }
}
