export class AudioManager {
  private ctx: AudioContext | null = null;
  private muted = false;
  private volume = 0.65;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private multiballMode = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public startMusic(): void {
    if (this.musicTimer !== null || typeof window === 'undefined') return;
    const bassNotes = [55, 55, 65.41, 73.42, 55, 55, 82.41, 65.41];
    const multiNotes = [110, 130.81, 146.83, 164.81, 110, 146.83, 196, 164.81];
    this.musicTimer = window.setInterval(() => {
      if (this.muted) return;
      const seq = this.multiballMode ? multiNotes : bassNotes;
      const freq = seq[this.musicStep % seq.length];
      this.playTone(freq, freq * 0.98, 0.16, 'triangle', this.multiballMode ? 0.065 : 0.04);
      this.musicStep++;
    }, 240);
  }

  public setMultiballMusic(active: boolean): void {
    this.multiballMode = active;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
  }

  public getVolume(): number {
    return this.volume;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.22
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);

    gain.gain.setValueAtTime(gainPeak * this.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  public playFlipper(): void {
    // Layered mechanical solenoid thump + crisp click
    this.playTone(135, 48, 0.065, 'triangle', 0.28);
    this.playTone(950, 280, 0.024, 'square', 0.09);
  }

  public playPlunger(): void {
    this.playTone(120, 460, 0.16, 'sawtooth', 0.22);
    this.playTone(85, 45, 0.08, 'triangle', 0.2);
  }

  public playBumper(): void {
    this.playTone(220, 68, 0.095, 'triangle', 0.26);
    this.playTone(540, 290, 0.075, 'square', 0.13);
  }

  public playSlingshot(): void {
    this.playTone(260, 95, 0.075, 'triangle', 0.24);
    this.playTone(620, 310, 0.045, 'sawtooth', 0.1);
  }

  public playSpinnerTick(pitchBoost = 0): void {
    const f = 760 + Math.min(840, pitchBoost * 28);
    this.playTone(f, f * 1.18, 0.032, 'sine', 0.12);
  }

  public playRamp(): void {
    this.playTone(340, 1080, 0.28, 'sawtooth', 0.2);
    setTimeout(() => this.playTone(680, 1360, 0.18, 'triangle', 0.16), 90);
  }

  public playSkillShot(): void {
    [523, 659, 784, 1046, 1318].forEach((n, i) => {
      setTimeout(() => this.playTone(n, n * 1.03, 0.14, 'triangle', 0.22), i * 65);
    });
  }

  public playUfoHit(): void {
    this.playTone(480, 1280, 0.22, 'sine', 0.24);
    this.playTone(240, 640, 0.22, 'triangle', 0.14);
  }

  public playMultiball(): void {
    [330, 440, 554, 659, 880].forEach((n, i) => {
      setTimeout(() => this.playTone(n, n * 1.12, 0.2, 'sawtooth', 0.22), i * 85);
    });
  }

  public playDrain(): void {
    this.playTone(260, 75, 0.34, 'sawtooth', 0.2);
  }

  public playTilt(): void {
    this.playTone(130, 52, 0.48, 'sawtooth', 0.3);
  }

  public playHighScoreFanfare(): void {
    const notes = [523, 659, 784, 1046, 1318];
    notes.forEach((n, i) => {
      setTimeout(() => this.playTone(n, n * 1.02, 0.18, 'triangle', 0.24), i * 110);
    });
  }
}
