export class AudioManager {
  private ctx: AudioContext | null = null;
  private muted = false;
  private volume = 0.65;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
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
    this.playTone(180, 65, 0.055, 'triangle', 0.25);
  }

  public playPlunger(): void {
    this.playTone(140, 420, 0.14, 'sawtooth', 0.22);
  }

  public playBumper(): void {
    this.playTone(320, 90, 0.09, 'square', 0.2);
  }

  public playSlingshot(): void {
    this.playTone(260, 110, 0.07, 'triangle', 0.22);
  }

  public playSpinnerTick(pitchBoost = 0): void {
    const f = 740 + Math.min(800, pitchBoost * 25);
    this.playTone(f, f * 1.15, 0.032, 'sine', 0.12);
  }

  public playRamp(): void {
    this.playTone(340, 980, 0.26, 'sawtooth', 0.2);
  }

  public playUfoHit(): void {
    this.playTone(520, 1240, 0.22, 'sine', 0.26);
  }

  public playMultiball(): void {
    this.playTone(440, 880, 0.18, 'sawtooth', 0.24);
    setTimeout(() => this.playTone(660, 1320, 0.25, 'sawtooth', 0.24), 120);
  }

  public playTilt(): void {
    this.playTone(130, 55, 0.45, 'sawtooth', 0.3);
  }

  public playHighScoreFanfare(): void {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, i) => {
      setTimeout(() => this.playTone(n, n * 1.02, 0.18, 'triangle', 0.24), i * 110);
    });
  }
}
