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
  private scene: Phaser.Scene;
  private bgmTrack: Phaser.Sound.BaseSound | null = null;

  // ── Lifecycle ──────────────────────────────────────────────────────────────

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    const sm = scene.sound as Phaser.Sound.WebAudioSoundManager;
    this.ctx = sm.context;

    this.master = this.ctx.createGain();
    // SFX baseline louder than BGM — default 0.72
    this.master.gain.value = parseFloat(localStorage.getItem('arakan_sfx_vol') ?? '0.72');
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

  // ── Background music (MP3) ────────────────────────────────────────────────

  startMenuBgm() {
    this.playBgm('bgm_menu');
  }

  startGameBgm() {
    this.playBgm('bgm_game');
  }

  private playBgm(key: string) {
    if (!this.isMusicOn()) return;
    if (this.bgmTrack) {
      if ((this.bgmTrack as Phaser.Sound.WebAudioSound).key === key && this.bgmTrack.isPlaying) return;
      this.stopBgm();
    }
    // BGM default 0.38 — quieter baseline so SFX cuts through
    const bgmVol = parseFloat(localStorage.getItem('arakan_bgm_vol') ?? '0.38');
    this.bgmTrack = this.scene.sound.add(key, { loop: true, volume: bgmVol });
    this.bgmTrack.play();
  }

  stopBgm() {
    if (this.bgmTrack) {
      this.bgmTrack.stop();
      this.bgmTrack.destroy();
      this.bgmTrack = null;
    }
  }

  /** Adjust BGM volume (0–1). Persists to localStorage. */
  setBgmVolume(v: number) {
    localStorage.setItem('arakan_bgm_vol', String(v));
    if (this.bgmTrack) {
      (this.bgmTrack as Phaser.Sound.WebAudioSound).setVolume(v);
    }
  }

  /** Adjust SFX volume (0–1). Persists to localStorage. */
  setSfxVolume(v: number) {
    localStorage.setItem('arakan_sfx_vol', String(v));
    this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }
}
