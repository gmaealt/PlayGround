export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();
    this.lookDX = 0;
    this.lookDY = 0;
    this.fire = false;
    this.locked = false;
    this.dragging = false;
    this.hasTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    this.stick = { x: 0, y: 0 };
    this.touchButtons = { gas: false, brake: false, fire: false };

    window.addEventListener('keydown', (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => { this.keys.delete(e.code); });
    window.addEventListener('blur', () => { this.keys.clear(); this.fire = false; this.dragging = false; });

    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) {
        this.fire = true;
        if (!this.locked && !this.hasTouch) this.requestLock();
      }
      if (e.button === 2) this.dragging = true;
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.fire = false;
      if (e.button === 2) this.dragging = false;
    });
    window.addEventListener('mousemove', (e) => {
      if (this.locked) {
        this.lookDX += e.movementX || 0;
        this.lookDY += e.movementY || 0;
      } else if (this.dragging) {
        this.lookDX += e.movementX || 0;
        this.lookDY += e.movementY || 0;
      }
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
    });

    this.setupTouch();
  }

  requestLock() {
    try {
      const p = this.canvas.requestPointerLock?.();
      if (p && p.catch) p.catch(() => {});
    } catch { /* ignore */ }
  }

  exitLock() {
    if (document.pointerLockElement) document.exitPointerLock?.();
  }

  setupTouch() {
    const stick = document.getElementById('stick');
    const knob = document.getElementById('stick-knob');
    if (stick) {
      let id = null, cx = 0, cy = 0;
      const move = (e) => {
        const dx = e.clientX - cx, dy = e.clientY - cy;
        const max = 44;
        const len = Math.hypot(dx, dy) || 1;
        const cl = Math.min(max, len);
        const nx = dx / len * cl, ny = dy / len * cl;
        knob.style.transform = `translate(${nx}px, ${ny}px)`;
        this.stick.x = nx / max;
        this.stick.y = ny / max;
      };
      stick.addEventListener('pointerdown', (e) => {
        id = e.pointerId;
        stick.setPointerCapture(id);
        const r = stick.getBoundingClientRect();
        cx = r.left + r.width / 2; cy = r.top + r.height / 2;
        move(e);
        e.preventDefault();
      });
      stick.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
      const end = (e) => {
        if (e.pointerId !== id) return;
        id = null;
        this.stick.x = 0; this.stick.y = 0;
        knob.style.transform = 'translate(0px, 0px)';
      };
      stick.addEventListener('pointerup', end);
      stick.addEventListener('pointercancel', end);
    }

    document.querySelectorAll('.tbtn').forEach(btn => {
      const key = btn.dataset.key;
      const down = (e) => {
        e.preventDefault();
        btn.classList.add('pressed');
        if (key === 'enter') this.pressed.add('KeyF');
        else if (key === 'radio') this.pressed.add('KeyR');
        else if (key === 'fire') { this.touchButtons.fire = true; this.fire = true; }
        else this.touchButtons[key] = true;
      };
      const up = (e) => {
        e.preventDefault();
        btn.classList.remove('pressed');
        if (key === 'fire') { this.touchButtons.fire = false; this.fire = false; }
        else if (key === 'gas' || key === 'brake') this.touchButtons[key] = false;
      };
      btn.addEventListener('pointerdown', down);
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
      btn.addEventListener('pointerleave', up);
    });

    // touch look on canvas
    let lid = null, lx = 0, ly = 0;
    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      lid = e.pointerId; lx = e.clientX; ly = e.clientY;
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'touch' || e.pointerId !== lid) return;
      this.lookDX += (e.clientX - lx) * 1.8;
      this.lookDY += (e.clientY - ly) * 1.8;
      lx = e.clientX; ly = e.clientY;
    });
    const lend = (e) => { if (e.pointerId === lid) lid = null; };
    this.canvas.addEventListener('pointerup', lend);
    this.canvas.addEventListener('pointercancel', lend);
  }

  down(...codes) { return codes.some(c => this.keys.has(c)); }
  justPressed(...codes) { return codes.some(c => this.pressed.has(c)); }

  endFrame() {
    this.pressed.clear();
    this.lookDX = 0;
    this.lookDY = 0;
  }
}
