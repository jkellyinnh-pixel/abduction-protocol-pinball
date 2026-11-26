export interface HighScoreEntry {
  initials: string;
  score: number;
  date: string;
  badge?: string;
}

export interface UserSettings {
  muted: boolean;
  volume: number;
  glassEnabled: boolean;
  bloomEnabled: boolean;
}

const HIGH_SCORES_KEY = 'abduction_protocol_high_scores_v1';
const SETTINGS_KEY = 'abduction_protocol_settings_v1';
const MAX_HIGH_SCORES = 5;

const DEFAULT_HIGH_SCORES: HighScoreEntry[] = [
  { initials: 'UFO', score: 2_500_000, date: '2026-01-01', badge: 'GRAND CHAMPION' },
  { initials: 'ALN', score: 1_800_000, date: '2026-01-01', badge: 'MULTIBALL' },
  { initials: 'XEN', score: 1_250_000, date: '2026-01-01' },
  { initials: 'ROS', score: 850_000, date: '2026-01-01' },
  { initials: 'ZAP', score: 500_000, date: '2026-01-01' },
];

const DEFAULT_SETTINGS: UserSettings = {
  muted: false,
  volume: 0.65,
  glassEnabled: true,
  bloomEnabled: true,
};

export class SaveSystem {
  public static loadHighScores(): HighScoreEntry[] {
    try {
      const raw = localStorage.getItem(HIGH_SCORES_KEY);
      if (!raw) return DEFAULT_HIGH_SCORES.map((e) => ({ ...e }));
      const parsed = JSON.parse(raw) as HighScoreEntry[];
      if (!Array.isArray(parsed) || parsed.length === 0) {
        return DEFAULT_HIGH_SCORES.map((e) => ({ ...e }));
      }
      return parsed
        .slice(0, MAX_HIGH_SCORES)
        .sort((a, b) => b.score - a.score);
    } catch {
      return DEFAULT_HIGH_SCORES.map((e) => ({ ...e }));
    }
  }

  public static qualifiesForHighScore(score: number, entries = SaveSystem.loadHighScores()): boolean {
    if (score <= 0) return false;
    if (entries.length < MAX_HIGH_SCORES) return true;
    return score > entries[entries.length - 1].score;
  }

  public static submitHighScore(initials: string, score: number, badge?: string): HighScoreEntry[] {
    const clean = (initials || 'AAA').toUpperCase().slice(0, 3).padEnd(3, 'A');
    const entries = SaveSystem.loadHighScores();
    const today = new Date().toISOString().slice(0, 10);
    entries.push({ initials: clean, score: Math.floor(score), date: today, badge });
    entries.sort((a, b) => b.score - a.score);
    const trimmed = entries.slice(0, MAX_HIGH_SCORES);
    if (trimmed[0]) {
      trimmed[0].badge = 'GRAND CHAMPION';
    }
    try {
      localStorage.setItem(HIGH_SCORES_KEY, JSON.stringify(trimmed));
    } catch {
      // Ignore storage quota errors
    }
    return trimmed;
  }

  public static resetHighScores(): HighScoreEntry[] {
    const defaults = DEFAULT_HIGH_SCORES.map((e) => ({ ...e }));
    try {
      localStorage.setItem(HIGH_SCORES_KEY, JSON.stringify(defaults));
    } catch {
      // Ignore
    }
    return defaults;
  }

  public static loadSettings(): UserSettings {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return { ...DEFAULT_SETTINGS };
      return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<UserSettings>) };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  public static saveSettings(settings: UserSettings): void {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore
    }
  }
}
