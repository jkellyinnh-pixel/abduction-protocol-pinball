import { GamePhase, PlayerState } from '../game/RulesEngine';

export class HudOverlay {
  private readonly panel: HTMLElement;
  private readonly scoreEl: HTMLElement;
  private readonly metaEl: HTMLElement;
  private readonly startBar: HTMLElement;
  private readonly plungerBarWrap: HTMLElement;
  private readonly plungerBarFill: HTMLElement;
  private displayedScore = 0;

  constructor(
    container: HTMLElement,
    onStartGame: (playerCount: number) => void,
    onOpenSettings: () => void
  ) {
    this.panel = document.createElement('div');
    this.panel.style.cssText = `
      position: absolute;
      top: 16px;
      left: 16px;
      padding: 12px 16px;
      background: rgba(6, 12, 24, 0.84);
      border: 1px solid rgba(0, 240, 255, 0.38);
      border-radius: 10px;
      backdrop-filter: blur(8px);
      box-shadow: 0 0 24px rgba(0, 240, 255, 0.15);
      min-width: 260px;
      z-index: 20;
    `;

    this.panel.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
        <span style="font-size:11px;letter-spacing:0.14em;color:#00f0ff;font-weight:700;">ABDUCTION PROTOCOL</span>
        <button id="btn-settings" style="background:rgba(0,240,255,0.12);border:1px solid rgba(0,240,255,0.35);color:#00f0ff;border-radius:5px;padding:2px 7px;font-size:11px;cursor:pointer;">⚙ ESC</button>
      </div>
      <div id="hud-score" style="font-size:30px;font-weight:800;font-family:Consolas,monospace;color:#ffffff;letter-spacing:0.04em;text-shadow:0 0 14px rgba(0,240,255,0.5);">0</div>
      <div id="hud-meta" style="font-size:12px;color:#9dc5d6;margin-top:4px;line-height:1.45;"></div>
      <div id="hud-plunger-wrap" style="margin-top:8px;display:none;">
        <div style="font-size:10px;letter-spacing:0.12em;color:#ffaa00;margin-bottom:3px;">LAUNCH POWER</div>
        <div style="height:6px;background:rgba(255,255,255,0.1);border-radius:3px;overflow:hidden;">
          <div id="hud-plunger-fill" style="height:100%;width:0%;background:linear-gradient(90deg,#00f0ff,#39ff14,#ff00aa);transition:width 0.04s linear;"></div>
        </div>
      </div>
      <div id="hud-start-bar" style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap;"></div>
    `;

    container.appendChild(this.panel);
    this.scoreEl = this.panel.querySelector('#hud-score')!;
    this.metaEl = this.panel.querySelector('#hud-meta')!;
    this.startBar = this.panel.querySelector('#hud-start-bar')!;
    this.plungerBarWrap = this.panel.querySelector('#hud-plunger-wrap')!;
    this.plungerBarFill = this.panel.querySelector('#hud-plunger-fill')!;

    this.panel.querySelector('#btn-settings')!.addEventListener('click', onOpenSettings);

    for (const count of [1, 2, 3, 4]) {
      const btn = document.createElement('button');
      btn.textContent = `${count}P START`;
      btn.style.cssText = `
        background: rgba(57, 255, 20, 0.14);
        border: 1px solid rgba(57, 255, 20, 0.48);
        color: #39ff14;
        border-radius: 5px;
        padding: 4px 8px;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
      `;
      btn.addEventListener('click', () => onStartGame(count));
      this.startBar.appendChild(btn);
    }
  }

  public update(
    phase: GamePhase,
    player: PlayerState | undefined,
    allPlayers: PlayerState[],
    ballSaveActive: boolean,
    fps: number,
    camMode: string,
    plungerCharge = 0
  ): void {
    const showStart = phase === 'attract' || phase === 'gameOver';
    this.startBar.style.display = showStart ? 'flex' : 'none';
    this.plungerBarWrap.style.display = plungerCharge > 0.01 ? 'block' : 'none';
    if (plungerCharge > 0.01) {
      this.plungerBarFill.style.width = `${Math.round(plungerCharge * 100)}%`;
    }

    if (!player) {
      this.displayedScore = 0;
      this.scoreEl.textContent = '0';
      this.metaEl.textContent = `ATTRACT MODE | FPS: ${fps} | Cam: ${camMode}`;
      return;
    }

    // Smooth arcade score roll-up
    if (this.displayedScore !== player.score) {
      const diff = player.score - this.displayedScore;
      this.displayedScore =
        Math.abs(diff) < 40 ? player.score : Math.round(this.displayedScore + diff * 0.28);
    }
    this.scoreEl.textContent = this.displayedScore.toLocaleString();

    const ballPips = Array.from({ length: 3 }, (_, i) =>
      i < player.ballNumber ? '<span style="color:#00f0ff;">●</span>' : '<span style="color:#2b4159;">○</span>'
    ).join('');
    const saveBadge = ballSaveActive ? ' | <span style="color:#39ff14;font-weight:700;">BALL SAVE</span>' : '';
    const extraBadge = player.extraBalls > 0 ? ` | <span style="color:#ffaa00;">+${player.extraBalls} EB</span>` : '';
    const pList =
      allPlayers.length > 1
        ? `<div style="margin-top:4px;font-size:11px;color:#7ba4bc;">${allPlayers
            .map((p) => `P${p.playerIndex + 1}: ${p.score.toLocaleString()}`)
            .join(' &nbsp;|&nbsp; ')}</div>`
        : '';

    this.metaEl.innerHTML = `
      P${player.playerIndex + 1} &bull; BALL ${ballPips} &bull; ${player.bonusMultiplier}X &bull; LOCKS ${player.ufoLocks}/3${saveBadge}${extraBadge}
      <div style="font-size:11px;color:#6c92a8;margin-top:2px;">FPS: ${fps} | Cam: ${camMode}</div>
      ${pList}
    `;
  }
}
