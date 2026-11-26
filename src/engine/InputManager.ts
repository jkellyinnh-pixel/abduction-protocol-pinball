export class InputManager {
  private held = new Set<string>();
  private pressedThisFrame = new Set<string>();
  private releasedThisFrame = new Set<string>();

  private touchLeft = false;
  private touchRight = false;
  private prevGpLeft = false;
  private prevGpRight = false;
  private prevGpPlunger = false;
  private prevGpStart = false;

  constructor() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('contextmenu', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    window.addEventListener('touchstart', this.onTouch, { passive: true });
    window.addEventListener('touchmove', this.onTouch, { passive: true });
    window.addEventListener('touchend', this.onTouch, { passive: true });
    window.addEventListener('touchcancel', this.onTouch, { passive: true });
  }

  private onTouch = (e: TouchEvent): void => {
    let left = false;
    let right = false;
    const halfW = window.innerWidth * 0.5;
    for (let i = 0; i < e.touches.length; i++) {
      const t = e.touches[i];
      if (t.clientX < halfW) left = true;
      else right = true;
    }
    if (left && !this.touchLeft) this.pressedThisFrame.add('TouchLeft');
    if (right && !this.touchRight) this.pressedThisFrame.add('TouchRight');
    this.touchLeft = left;
    this.touchRight = right;
  };

  public pollGamepad(): void {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return;
    const pads = navigator.getGamepads();
    const gp = pads[0];
    if (!gp) return;

    const gpLeft = Boolean(gp.buttons[4]?.pressed || gp.buttons[6]?.pressed || gp.buttons[14]?.pressed);
    const gpRight = Boolean(gp.buttons[5]?.pressed || gp.buttons[7]?.pressed || gp.buttons[15]?.pressed);
    const gpPlunger = Boolean(gp.buttons[0]?.pressed);
    const gpStart = Boolean(gp.buttons[9]?.pressed);

    if (gpLeft && !this.prevGpLeft) this.pressedThisFrame.add('GpLeft');
    if (gpRight && !this.prevGpRight) this.pressedThisFrame.add('GpRight');
    if (gpPlunger && !this.prevGpPlunger) this.pressedThisFrame.add('Space');
    if (!gpPlunger && this.prevGpPlunger) this.releasedThisFrame.add('Space');
    if (gpStart && !this.prevGpStart) this.pressedThisFrame.add('Enter');

    if (gpLeft) this.held.add('GpLeft');
    else this.held.delete('GpLeft');
    if (gpRight) this.held.add('GpRight');
    else this.held.delete('GpRight');
    if (gpPlunger) this.held.add('Space');
    else if (this.prevGpPlunger) this.held.delete('Space');

    this.prevGpLeft = gpLeft;
    this.prevGpRight = gpRight;
    this.prevGpPlunger = gpPlunger;
    this.prevGpStart = gpStart;
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowDown') {
      e.preventDefault();
    }
    if (!this.held.has(e.code)) {
      this.pressedThisFrame.add(e.code);
    }
    this.held.add(e.code);
    if (!e.shiftKey) {
      this.held.delete('ShiftLeft');
      this.held.delete('ShiftRight');
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    if (this.held.has(e.code)) {
      this.releasedThisFrame.add(e.code);
    }
    this.held.delete(e.code);
    if (e.key === 'Shift' || !e.shiftKey) {
      this.held.delete('ShiftLeft');
      this.held.delete('ShiftRight');
    }
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.onBlur();
    }
  };

  private onBlur = (): void => {
    this.held.clear();
    this.pressedThisFrame.clear();
    this.releasedThisFrame.clear();
    this.touchLeft = false;
    this.touchRight = false;
  };

  public isHeld(code: string): boolean {
    if (code === 'TouchLeft') return this.touchLeft;
    if (code === 'TouchRight') return this.touchRight;
    return this.held.has(code);
  }

  public justPressed(code: string): boolean {
    return this.pressedThisFrame.has(code);
  }

  public justReleased(code: string): boolean {
    return this.releasedThisFrame.has(code);
  }

  public endFrame(): void {
    this.pressedThisFrame.clear();
    this.releasedThisFrame.clear();
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('contextmenu', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('touchstart', this.onTouch);
    window.removeEventListener('touchmove', this.onTouch);
    window.removeEventListener('touchend', this.onTouch);
    window.removeEventListener('touchcancel', this.onTouch);
  }
}
