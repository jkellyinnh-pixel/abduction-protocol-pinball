import { UserSettings } from '../game/SaveSystem';

export interface SettingsCallbacks {
  onChange: (settings: UserSettings) => void;
  onResetHighScores: () => void;
  onCycleCamera: () => void;
}

export class SettingsMenu {
  private readonly overlay: HTMLElement;
  private open = false;
  private settings: UserSettings;

  constructor(
    container: HTMLElement,
    initial: UserSettings,
    private readonly callbacks: SettingsCallbacks
  ) {
    this.settings = { ...initial };
    this.overlay = document.createElement('div');
    this.overlay.style.cssText = `
      position: absolute;
      inset: 0;
      background: rgba(2, 6, 14, 0.72);
      backdrop-filter: blur(6px);
      display: none;
      align-items: center;
      justify-content: center;
      z-index: 50;
    `;
    container.appendChild(this.overlay);
    this.render();
  }

  public isOpen(): boolean {
    return this.open;
  }

  public toggle(): void {
    this.open = !this.open;
    this.overlay.style.display = this.open ? 'flex' : 'none';
    if (this.open) this.render();
  }

  private render(): void {
    this.overlay.innerHTML = `
      <div style="width:340px;padding:20px;background:#081020;border:1px solid rgba(0,240,255,0.45);border-radius:12px;box-shadow:0 0 32px rgba(0,240,255,0.2);color:#d8f8ff;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
          <h2 style="font-size:15px;letter-spacing:0.12em;color:#00f0ff;margin:0;">SYSTEM SETTINGS</h2>
          <button id="set-close" style="background:none;border:none;color:#9dc5d6;font-size:16px;cursor:pointer;">✕</button>
        </div>
        <label style="display:flex;justify-content:space-between;align-items:center;margin:10px 0;font-size:13px;">
          <span>Mute Audio (M)</span>
          <input id="set-mute" type="checkbox" ${this.settings.muted ? 'checked' : ''} />
        </label>
        <label style="display:flex;justify-content:space-between;align-items:center;margin:10px 0;font-size:13px;">
          <span>Master Volume</span>
          <input id="set-vol" type="range" min="0" max="100" value="${Math.round(this.settings.volume * 100)}" style="width:130px;accent-color:#00f0ff;" />
        </label>
        <label style="display:flex;justify-content:space-between;align-items:center;margin:10px 0;font-size:13px;">
          <span>Playfield Glass Glare (G)</span>
          <input id="set-glass" type="checkbox" ${this.settings.glassEnabled ? 'checked' : ''} />
        </label>
        <label style="display:flex;justify-content:space-between;align-items:center;margin:10px 0;font-size:13px;">
          <span>High Bloom Post-FX</span>
          <input id="set-bloom" type="checkbox" ${this.settings.bloomEnabled ? 'checked' : ''} />
        </label>
        <div style="margin-top:16px;display:flex;gap:8px;flex-direction:column;">
          <button id="set-resume" style="padding:8px;background:rgba(57,255,20,0.16);border:1px solid rgba(57,255,20,0.5);color:#39ff14;border-radius:6px;font-weight:700;cursor:pointer;">Resume Game (Esc)</button>
          <button id="set-cam" style="padding:8px;background:rgba(0,240,255,0.14);border:1px solid rgba(0,240,255,0.4);color:#00f0ff;border-radius:6px;cursor:pointer;">Cycle Camera View (C)</button>
          <button id="set-reset-hs" style="padding:8px;background:rgba(255,0,170,0.14);border:1px solid rgba(255,0,170,0.45);color:#ff4dc4;border-radius:6px;cursor:pointer;">Reset High Scores</button>
        </div>
      </div>
    `;

    this.overlay.querySelector('#set-close')!.addEventListener('click', () => this.toggle());
    this.overlay.querySelector('#set-resume')!.addEventListener('click', () => this.toggle());
    this.overlay.querySelector('#set-mute')!.addEventListener('change', (e) => {
      this.settings.muted = (e.target as HTMLInputElement).checked;
      this.callbacks.onChange({ ...this.settings });
    });
    this.overlay.querySelector('#set-vol')!.addEventListener('input', (e) => {
      this.settings.volume = Number((e.target as HTMLInputElement).value) / 100;
      this.callbacks.onChange({ ...this.settings });
    });
    this.overlay.querySelector('#set-glass')!.addEventListener('change', (e) => {
      this.settings.glassEnabled = (e.target as HTMLInputElement).checked;
      this.callbacks.onChange({ ...this.settings });
    });
    this.overlay.querySelector('#set-bloom')!.addEventListener('change', (e) => {
      this.settings.bloomEnabled = (e.target as HTMLInputElement).checked;
      this.callbacks.onChange({ ...this.settings });
    });
    this.overlay.querySelector('#set-cam')!.addEventListener('click', () => this.callbacks.onCycleCamera());
    this.overlay.querySelector('#set-reset-hs')!.addEventListener('click', () => {
      this.callbacks.onResetHighScores();
    });
  }
}
