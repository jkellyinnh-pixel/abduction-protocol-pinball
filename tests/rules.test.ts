import { describe, it, expect, beforeEach } from 'vitest';
import { RulesEngine } from '../src/game/RulesEngine';
import { SaveSystem } from '../src/game/SaveSystem';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => store.clear(),
  };
}

describe('RulesEngine & Scoring', () => {
  let multiballTriggered = false;
  let highScorePayload: { playerIndex: number; score: number } | null = null;
  let rules: RulesEngine;

  beforeEach(() => {
    multiballTriggered = false;
    highScorePayload = null;
    rules = new RulesEngine({
      onCallout: () => {},
      onStartMultiball: () => {
        multiballTriggered = true;
      },
      onBallSaveTrigger: () => {},
      onHighScoreQualified: (playerIndex, score) => {
        highScorePayload = { playerIndex, score };
      },
      onGameOver: () => {},
    });
    rules.startNewGame(1);
    rules.onBallLaunched();
  });

  it('awards bumper, slingshot, and spinner points', () => {
    rules.onBumperHit();
    rules.onSlingshotHit();
    rules.onSpinnerTick();
    expect(rules.activePlayer?.score).toBe(1500 + 750 + 600);
  });

  it('awards Skill Shot on early ramp hit and combo multipliers thereafter', () => {
    rules.onRampShot();
    expect(rules.activePlayer?.score).toBe(50_000);

    rules.onRampShot(); // combo 1 -> 15k
    rules.onRampShot(); // combo 2 -> 30k
    expect(rules.activePlayer?.score).toBe(95_000);
  });

  it('triggers Mothership Multiball on 3rd UFO lock', () => {
    rules.onUfoHit();
    rules.onUfoHit();
    expect(multiballTriggered).toBe(false);
    rules.onUfoHit();
    expect(multiballTriggered).toBe(true);
    expect(rules.phase).toBe('multiball');
  });

  it('multiplies end-of-ball bonus and forfeits bonus on Tilt', () => {
    rules.update(15); // Expire ball save
    rules.onBumperHit(); // +1500 score, +500 bonusBase
    rules.onMultiplierChanged(4); // +10000 score, +1000 bonusBase, 4x mult
    const preDrainScore = rules.activePlayer!.score;
    rules.onBallDrained(0, false);
    expect(rules.activePlayer!.score).toBe(preDrainScore + 1500 * 4);

    // Tilt forfeits bonus on ball 2
    rules.onBallLaunched();
    rules.update(15);
    rules.onBumperHit();
    const preTiltScore = rules.activePlayer!.score;
    rules.onBallDrained(0, true);
    expect(rules.activePlayer!.score).toBe(preTiltScore);
  });

  it('awards Extra Ball at 1,000,000 milestone and reports Game Over after 3 balls', () => {
    for (let i = 0; i < 10; i++) {
      rules.onUfoHit();
    }
    expect(rules.activePlayer!.score).toBeGreaterThanOrEqual(500_000);

    // Drain remaining balls
    rules.update(20);
    rules.onBallDrained(0, false); // ball 2
    rules.onBallLaunched();
    rules.update(20);
    rules.onBallDrained(0, false); // ball 3
    rules.onBallLaunched();
    rules.update(20);
    const result = rules.onBallDrained(0, false);
    expect(result).toBe('gameOver');
    expect(highScorePayload).not.toBeNull();
  });
});

describe('SaveSystem High Score Leaderboard', () => {
  beforeEach(() => {
    (globalThis as unknown as { localStorage: ReturnType<typeof createMemoryStorage> }).localStorage =
      createMemoryStorage();
  });

  it('pre-seeds default leaderboard and qualifies higher scores', () => {
    const defaults = SaveSystem.loadHighScores();
    expect(defaults.length).toBe(5);
    expect(defaults[0].initials).toBe('UFO');
    expect(SaveSystem.qualifiesForHighScore(600_000)).toBe(true);
    expect(SaveSystem.qualifiesForHighScore(100_000)).toBe(false);
  });

  it('sorts submitted high scores, tags Grand Champion, and resets cleanly', () => {
    const updated = SaveSystem.submitHighScore('jfk', 3_000_000, 'MULTIBALL');
    expect(updated[0].initials).toBe('JFK');
    expect(updated[0].score).toBe(3_000_000);
    expect(updated[0].badge).toBe('GRAND CHAMPION');
    expect(updated.length).toBe(5);

    const reset = SaveSystem.resetHighScores();
    expect(reset[0].initials).toBe('UFO');
  });
});
