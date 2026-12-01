import { HighScoreEntry } from '../game/SaveSystem';

const INITIAL_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_!';

export class HoloDmd {
  private readonly el: HTMLElement;
  private calloutTimer = 0;
  private calloutTitle = '';
  private calloutSub = '';

  private attractTimer = 0;
  private highScores: HighScoreEntry[] = [];

  // 3-letter high score entry state
  private entryActive = false;
  private entryPlayerNum = 1;
  private entryScore = 0;
  private charIndices = [0, 0, 0];
  private cursorPos = 0;

  constructor(container: HTMLElement) {
    this.el = document.createElement('div');
    this.el.id = 'holo-dmd';
    this.el.style.cssText = `
      position: absolute;
      top: 16px;
      right: 16px;
      min-width: 320px;
      max-width: 400px;
      padding: 10px 18px;
      background:
        repeating-linear-gradient(0deg, rgba(0,240,255,0.03) 0px, rgba(0,240,255,0.03) 1px, transparent 1px, transparent 3px),
        rgba(4, 12, 24, 0.86);
      border: 1px solid rgba(57, 255, 20, 0.45);
      border-radius: 10px;
      box-shadow: 0 0 28px rgba(57, 255, 20, 0.18), inset 0 0 18px rgba(0, 240, 255, 0.08);
      backdrop-filter: blur(8px);
      text-align: center;
      pointer-events: none;
      z-index: 20;
      font-family: 'Consolas', 'Courier New', monospace;
    `;
    container.appendChild(this.el);
  }

  public setHighScores(entries: HighScoreEntry[]): void {
    this.highScores = entries;
  }

  public showCallout(title: string, subtitle = '', duration = 2.6): void {
    this.calloutTitle = title;
    this.calloutSub = subtitle;
    this.calloutTimer = duration;
  }

  public startHighScoreEntry(playerIndex: number, score: number): void {
    this.entryActive = true;
    this.entryPlayerNum = playerIndex + 1;
    this.entryScore = score;
    this.charIndices = [0, 0, 0];
    this.cursorPos = 0;
    this.renderEntry();
  }

  public cycleInitialChar(delta: -1 | 1): void {
    if (!this.entryActive) return;
    const len = INITIAL_CHARS.length;
    this.charIndices[this.cursorPos] = (this.charIndices[this.cursorPos] + delta + len) % len;
    this.renderEntry();
  }

  public confirmInitialChar(): string | null {
    if (!this.entryActive) return null;
    if (this.cursorPos < 2) {
      this.cursorPos++;
      this.renderEntry();
      return null;
    }
    const initials = this.charIndices.map((i) => INITIAL_CHARS[i]).join('');
    this.entryActive = false;
    return initials;
  }

  private renderEntry(): void {
    const slots = this.charIndices
      .map((ci, idx) => {
        const ch = INITIAL_CHARS[ci];
        const active = idx === this.cursorPos;
        return `<span style="display:inline-block;padding:2px 8px;margin:0 4px;border:1px solid ${
          active ? '#39ff14' : 'rgba(0,240,255,0.3)'
        };border-radius:4px;color:${active ? '#39ff14' : '#00f0ff'};background:${
          active ? 'rgba(57,255,20,0.16)' : 'transparent'
        };">${ch}</span>`;
      })
      .join('');

    this.el.innerHTML = `
      <div style="font-size:12px;color:#ff00aa;letter-spacing:0.14em;">NEW HIGH SCORE — PLAYER ${this.entryPlayerNum}</div>
      <div style="font-size:20px;font-weight:700;color:#fff;margin:4px 0;">${this.entryScore.toLocaleString()}</div>
      <div style="font-size:22px;font-weight:700;margin:6px 0;">${slots}</div>
      <div style="font-size:11px;color:#9dc5d6;">FLIPPERS: CHANGE LETTER &nbsp;|&nbsp; SPACE / ENTER: CONFIRM</div>
    `;
  }

  public update(dt: number, isAttract: boolean): void {
    if (this.entryActive) return;

    if (this.calloutTimer > 0) {
      this.calloutTimer = Math.max(0, this.calloutTimer - dt);
      this.el.innerHTML = `
        <div style="font-size:18px;font-weight:700;letter-spacing:0.12em;color:#39ff14;text-shadow:0 0 10px rgba(57,255,20,0.6);">${this.calloutTitle}</div>
        ${
          this.calloutSub
            ? `<div style="font-size:12px;color:#bfefff;letter-spacing:0.08em;margin-top:3px;">${this.calloutSub}</div>`
            : ''
        }
      `;
      return;
    }

    if (isAttract) {
      this.attractTimer += dt;
      const showBoard = Math.floor(this.attractTimer / 4.5) % 2 === 1;
      if (showBoard && this.highScores.length > 0) {
        const rows = this.highScores
          .map(
            (e, idx) =>
              `<div style="display:flex;justify-content:space-between;font-size:12px;color:${
                idx === 0 ? '#ffaa00' : '#cbeeff'
              };padding:1px 0;">
                <span>#${idx + 1} ${e.initials}${idx === 0 ? ' ★' : ''}</span>
                <span>${e.score.toLocaleString()}</span>
              </div>`
          )
          .join('');
        this.el.innerHTML = `
          <div style="font-size:12px;color:#00f0ff;letter-spacing:0.16em;margin-bottom:4px;">HIGH SCORES // GALACTIC LEADERBOARD</div>
          ${rows}
        `;
      } else {
        this.el.innerHTML = `
          <div style="font-size:18px;font-weight:700;letter-spacing:0.16em;color:#00f0ff;">ABDUCTION PROTOCOL</div>
          <div style="font-size:12px;color:#39ff14;margin-top:4px;letter-spacing:0.08em;">PRESS ENTER OR CLICK START TO PLAY (1-4P)</div>
        `;
      }
    } else {
      this.el.innerHTML = `
        <div style="font-size:13px;letter-spacing:0.14em;color:#00f0ff;">MOTHERSHIP SYSTEMS ONLINE</div>
        <div style="font-size:11px;color:#8bb4c9;margin-top:2px;">SHOOT RAMPS • LOCK 3 BALLS AT UFO • COMPLETE U-F-O</div>
      `;
    }
  }
}
