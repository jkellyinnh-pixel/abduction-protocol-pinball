export type GamePhase = 'attract' | 'playing' | 'multiball' | 'highScoreEntry' | 'gameOver';

export interface PlayerState {
  playerIndex: number;
  score: number;
  ballNumber: number;
  extraBalls: number;
  bonusBase: number;
  bonusMultiplier: number;
  ufoLocks: number;
  nextMilestoneIndex: number;
  multiballReached: boolean;
}

export interface RulesCallbacks {
  onCallout: (title: string, subtitle?: string) => void;
  onStartMultiball: () => void;
  onBallSaveTrigger: () => void;
  onHighScoreQualified: (playerIndex: number, score: number, badge?: string) => void;
  onGameOver: () => void;
}

const EXTRA_BALL_MILESTONES = [1_000_000, 5_000_000, 15_000_000];
const BALLS_PER_GAME = 3;

export class RulesEngine {
  public phase: GamePhase = 'attract';
  public players: PlayerState[] = [];
  public activePlayerIndex = 0;

  private comboCount = 0;
  private comboTimer = 0;
  private ballSaveTimer = 0;
  private skillShotTimer = 0;
  private ballInPlay = false;

  constructor(private readonly callbacks: RulesCallbacks) {}

  public startNewGame(playerCount: number): void {
    const count = Math.max(1, Math.min(4, playerCount));
    this.players = Array.from({ length: count }, (_, i) => ({
      playerIndex: i,
      score: 0,
      ballNumber: 1,
      extraBalls: 0,
      bonusBase: 0,
      bonusMultiplier: 1,
      ufoLocks: 0,
      nextMilestoneIndex: 0,
      multiballReached: false,
    }));
    this.activePlayerIndex = 0;
    this.phase = 'playing';
    this.resetBallTimers();
    this.callbacks.onCallout(`PLAYER 1 — BALL 1`, 'SHOOT ABDUCTION RAMP FOR SKILL SHOT');
  }

  public get activePlayer(): PlayerState | undefined {
    return this.players[this.activePlayerIndex];
  }

  public resetBallTimers(): void {
    this.comboCount = 0;
    this.comboTimer = 0;
    this.ballSaveTimer = 0;
    this.skillShotTimer = 0;
    this.ballInPlay = false;
  }

  public onBallLaunched(): void {
    if (!this.ballInPlay) {
      this.ballInPlay = true;
      this.ballSaveTimer = 12.0;
      this.skillShotTimer = 6.5;
    }
  }

  public isBallSaveActive(): boolean {
    return this.ballSaveTimer > 0;
  }

  public update(dt: number): void {
    if (this.phase !== 'playing' && this.phase !== 'multiball') return;

    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0) this.comboCount = 0;
    }
    if (this.ballSaveTimer > 0) {
      this.ballSaveTimer = Math.max(0, this.ballSaveTimer - dt);
    }
    if (this.skillShotTimer > 0) {
      this.skillShotTimer = Math.max(0, this.skillShotTimer - dt);
    }
  }

  private addPoints(basePoints: number, bonusAdd = 0): number {
    const p = this.activePlayer;
    if (!p) return 0;

    const gained = Math.floor(basePoints);
    p.score += gained;
    p.bonusBase += bonusAdd;

    // Check Extra Ball score milestones
    while (
      p.nextMilestoneIndex < EXTRA_BALL_MILESTONES.length &&
      p.score >= EXTRA_BALL_MILESTONES[p.nextMilestoneIndex]
    ) {
      p.extraBalls++;
      p.nextMilestoneIndex++;
      this.callbacks.onCallout('EXTRA BALL AWARDED!', `MILESTONE REACHED`);
    }

    return gained;
  }

  private advanceCombo(): number {
    this.comboCount = Math.min(4, this.comboCount + 1);
    this.comboTimer = 5.0;
    return this.comboCount;
  }

  public onBumperHit(): number {
    return this.addPoints(1_500, 500);
  }

  public onSlingshotHit(): number {
    return this.addPoints(750, 250);
  }

  public onSpinnerTick(): number {
    const mult = this.phase === 'multiball' ? 2 : 1;
    return this.addPoints(600 * mult, 100);
  }

  public onMultiplierChanged(newMult: number): void {
    const p = this.activePlayer;
    if (!p) return;
    p.bonusMultiplier = newMult;
    this.addPoints(10_000, 1_000);
    this.callbacks.onCallout(`BONUS ${newMult}X`, 'U-F-O LANES COMPLETED');
  }

  public onRampShot(): void {
    const p = this.activePlayer;
    if (!p) return;

    if (this.skillShotTimer > 0) {
      this.skillShotTimer = 0;
      this.addPoints(50_000, 5_000);
      this.callbacks.onCallout('SKILL SHOT! +50,000', 'ABDUCTION RAMP');
      return;
    }

    const combo = this.advanceCombo();
    if (this.phase === 'multiball') {
      this.addPoints(100_000, 10_000);
      this.callbacks.onCallout('MOTHERSHIP JACKPOT!', '+100,000');
      return;
    }

    const pts = 15_000 * combo;
    this.addPoints(pts, 4_000);
    this.callbacks.onCallout(
      combo > 1 ? `${combo}X RAMP COMBO!` : 'ABDUCTION RAMP!',
      `+${pts.toLocaleString()}`
    );
  }

  public onUfoHit(): void {
    const p = this.activePlayer;
    if (!p) return;

    if (this.phase === 'multiball') {
      this.addPoints(75_000, 8_000);
      this.callbacks.onCallout('MOTHERSHIP HIT!', '+75,000');
      return;
    }

    p.ufoLocks++;
    if (p.ufoLocks >= 3) {
      p.ufoLocks = 0;
      p.multiballReached = true;
      this.phase = 'multiball';
      this.ballSaveTimer = 15.0;
      this.addPoints(50_000, 10_000);
      this.callbacks.onCallout('MOTHERSHIP MULTIBALL!', '3 BALLS DEPLOYED — JACKPOTS LIT');
      this.callbacks.onStartMultiball();
    } else {
      this.addPoints(20_000, 3_000);
      this.callbacks.onCallout(`TRACTOR LOCK ${p.ufoLocks}/3`, 'HIT UFO TO UNLEASH MULTIBALL');
    }
  }

  public onKickbackSave(): void {
    this.addPoints(5_000);
    this.callbacks.onCallout('FORCE FIELD SAVE!', 'LEFT OUTLANE KICKBACK');
  }

  public onBallDrained(activeBallCountAfterDrain: number, wasTilted: boolean): 'ballSaved' | 'multiballContinue' | 'nextBall' | 'gameOver' {
    const p = this.activePlayer;
    if (!p) return 'gameOver';

    // If still in multiball with >= 1 ball remaining
    if (this.phase === 'multiball' && activeBallCountAfterDrain >= 1) {
      if (activeBallCountAfterDrain === 1) {
        this.phase = 'playing';
        this.callbacks.onCallout('SINGLE BALL PLAY', 'LOCK 3 FOR MULTIBALL');
      }
      return 'multiballContinue';
    }

    // Ball save check (ignored if tilted)
    if (!wasTilted && this.ballSaveTimer > 0) {
      this.ballSaveTimer = 0;
      this.callbacks.onCallout('BALL SAVED!', 'SHOOT AGAIN');
      this.callbacks.onBallSaveTrigger();
      return 'ballSaved';
    }

    // End-of-ball bonus tally
    if (!wasTilted && p.bonusBase > 0) {
      const bonus = p.bonusBase * p.bonusMultiplier;
      p.score += bonus;
      this.callbacks.onCallout(
        `BONUS: +${bonus.toLocaleString()}`,
        `${p.bonusBase.toLocaleString()} × ${p.bonusMultiplier}X`
      );
    } else if (wasTilted) {
      this.callbacks.onCallout('TILT — BONUS LOST', '');
    }

    p.bonusBase = 0;
    p.bonusMultiplier = 1;
    this.phase = 'playing';
    this.resetBallTimers();

    // Extra ball check
    if (p.extraBalls > 0) {
      p.extraBalls--;
      this.callbacks.onCallout(`PLAYER ${p.playerIndex + 1} — EXTRA BALL!`, 'SHOOT AGAIN');
      return 'nextBall';
    }

    // Advance player / ball
    if (this.activePlayerIndex + 1 < this.players.length) {
      this.activePlayerIndex++;
      const nextP = this.activePlayer!;
      this.callbacks.onCallout(`PLAYER ${nextP.playerIndex + 1} — BALL ${nextP.ballNumber}`, 'PREPARE TO LAUNCH');
      return 'nextBall';
    }

    if (p.ballNumber < BALLS_PER_GAME) {
      for (const pl of this.players) {
        pl.ballNumber++;
      }
      this.activePlayerIndex = 0;
      const nextP = this.activePlayer!;
      this.callbacks.onCallout(`PLAYER 1 — BALL ${nextP.ballNumber}`, 'PREPARE TO LAUNCH');
      return 'nextBall';
    }

    // Game Over — find highest qualifying score among players
    this.phase = 'gameOver';
    const best = [...this.players].sort((a, b) => b.score - a.score)[0];
    this.callbacks.onHighScoreQualified(
      best.playerIndex,
      best.score,
      best.multiballReached ? 'MULTIBALL' : undefined
    );
    this.callbacks.onGameOver();
    return 'gameOver';
  }
}
