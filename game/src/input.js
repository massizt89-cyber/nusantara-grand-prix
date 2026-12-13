// Input: keyboard driving + mouse menu clicks.
// One job: turn keys and clicks into a single input state the game reads.

export class Input {
  constructor() {
    this.keys = new Set();
    this.onKey = null; // (code, down) hook for menu keys (Enter, P, M, R...)
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!e.repeat) {
        this.keys.add(e.code);
        if (this.onKey) this.onKey(e.code, true);
      }
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (this.onKey) this.onKey(e.code, false);
    });
    window.addEventListener('blur', () => this.keys.clear());
  }

  get down() { return this.keys.has('KeyS') || this.keys.has('ArrowDown'); }
  get up() { return this.keys.has('KeyW') || this.keys.has('ArrowUp'); }
  get left() { return this.keys.has('KeyA') || this.keys.has('ArrowLeft'); }
  get right() { return this.keys.has('KeyD') || this.keys.has('ArrowRight'); }
  get drift() { return this.keys.has('Space'); }

  // Driving input for one frame.
  drive() {
    return {
      throttle: this.up ? 1 : 0,
      brake: this.down ? 1 : 0,
      steer: (this.left ? -1 : 0) + (this.right ? 1 : 0),
      drift: this.drift,
    };
  }
}
