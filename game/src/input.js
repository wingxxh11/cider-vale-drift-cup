// Keyboard + mouse + touch input. Arrows/WASD drive, Shift or Space drifts,
// E / Enter / click uses the item, P pauses, M mutes, R restarts.
export class Input {
  constructor(canvas, hooks) {
    this.keys = new Set();
    this.touch = { steer: 0, throttle: false, brake: false, drift: false };
    this.hooks = hooks;
    window.addEventListener("keydown", (e) => {
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
      if (!e.repeat) {
        if (e.code === "KeyE" || e.code === "Enter") hooks.onItem();
        if (e.code === "KeyP" || e.code === "Escape") hooks.onPause();
        if (e.code === "KeyM") hooks.onMute();
        if (e.code === "KeyR") hooks.onRestart();
        if (e.code === "Digit1") hooks.onTrack(0);
        if (e.code === "Digit2") hooks.onTrack(1);
      }
      this.keys.add(e.code);
      hooks.onAnyInput();
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.code));
    canvas.addEventListener("pointerdown", (e) => {
      hooks.onAnyInput();
      const r = canvas.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      if (e.pointerType === "touch") {
        if (x < 0.3) this.touch.steer = -1;
        else if (x > 0.7) this.touch.steer = 1;
        else if (y > 0.55) this.touch.throttle = true;
        else hooks.onItem();
      } else {
        hooks.onClick(x, y);
      }
    });
    const clearTouch = () => { this.touch = { steer: 0, throttle: false, brake: false, drift: false }; };
    canvas.addEventListener("pointerup", clearTouch);
    canvas.addEventListener("pointercancel", clearTouch);
  }
  read() {
    const k = this.keys;
    const left = k.has("ArrowLeft") || k.has("KeyA");
    const right = k.has("ArrowRight") || k.has("KeyD");
    return {
      steer: (right ? 1 : 0) - (left ? 1 : 0) + this.touch.steer,
      throttle: k.has("ArrowUp") || k.has("KeyW") || this.touch.throttle,
      brake: k.has("ArrowDown") || k.has("KeyS") || this.touch.brake,
      drift: k.has("ShiftLeft") || k.has("ShiftRight") || k.has("Space") || this.touch.drift,
    };
  }
}
