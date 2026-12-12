export class InputManager {
  constructor(canvas, settings) {
    this.canvas = canvas;
    this.settings = settings;
    this.keys = new Set();
    this.justPressed = new Set();
    this.mouseDeltaX = 0;
    this.mouseDeltaY = 0;
    this.wheelDelta = 0;
    this.isPointerLocked = false;
    this.isDragging = false;
    this.enabled = false;

    this._onKeyDown = (e) => {
      const code = e.code;
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code) && this.enabled) {
        e.preventDefault();
      }
      if (!this.keys.has(code)) {
        this.justPressed.add(code);
      }
      this.keys.add(code);
    };

    this._onKeyUp = (e) => {
      this.keys.delete(e.code);
    };

    this._onMouseMove = (e) => {
      if (!this.enabled) return;
      if (this.isPointerLocked || this.isDragging) {
        const sens = (this.settings.sensitivity || 100) / 100;
        this.mouseDeltaX += (e.movementX || 0) * sens;
        this.mouseDeltaY += (e.movementY || 0) * sens;
      }
    };

    this._onMouseDown = (e) => {
      if (!this.enabled) return;
      if (e.target !== this.canvas) return;
      this.isDragging = true;
      if (!this.isPointerLocked && this.canvas.requestPointerLock) {
        try {
          const p = this.canvas.requestPointerLock();
          if (p && p.catch) p.catch(() => {});
        } catch {
          // Fallback to drag-orbit
        }
      }
    };

    this._onMouseUp = () => {
      this.isDragging = false;
    };

    this._onWheel = (e) => {
      if (!this.enabled) return;
      this.wheelDelta += Math.sign(e.deltaY);
    };

    this._onPointerLockChange = () => {
      this.isPointerLocked = document.pointerLockElement === this.canvas;
      const hint = document.getElementById('hud-pointer-hint');
      if (hint) {
        hint.classList.toggle('hidden', this.isPointerLocked);
      }
    };

    this._onBlur = () => {
      this.keys.clear();
      this.isDragging = false;
    };

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('mousemove', this._onMouseMove);
    window.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mouseup', this._onMouseUp);
    window.addEventListener('wheel', this._onWheel, { passive: true });
    document.addEventListener('pointerlockchange', this._onPointerLockChange);
    window.addEventListener('blur', this._onBlur);
  }

  setEnabled(flag) {
    this.enabled = flag;
    if (!flag) {
      this.keys.clear();
      this.justPressed.clear();
      this.isDragging = false;
      if (document.pointerLockElement === this.canvas && document.exitPointerLock) {
        try {
          document.exitPointerLock();
        } catch {
          // Ignore
        }
      }
    }
  }

  isDown(code) {
    return this.enabled && this.keys.has(code);
  }

  consumePress(code) {
    if (!this.enabled) return false;
    if (this.justPressed.has(code)) {
      this.justPressed.delete(code);
      return true;
    }
    return false;
  }

  consumeMouse() {
    const dx = this.mouseDeltaX;
    const dy = this.mouseDeltaY;
    const wheel = this.wheelDelta;
    this.mouseDeltaX = 0;
    this.mouseDeltaY = 0;
    this.wheelDelta = 0;
    return { dx, dy, wheel };
  }

  endFrame() {
    this.justPressed.clear();
  }
}
