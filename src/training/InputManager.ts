import type { Command } from './PlayerController.ts';
export class InputManager {
  pointer: { x: number; y: number } | null = null;
  keys = new Set<string>();
  anchor?: number;
  left = false;
  right = false;
  queue: Partial<Command> = {};
  constructor(
    canvas: HTMLCanvasElement,
    active: () => boolean,
    pause: () => void
  ) {
    const keys = [
      'KeyW',
      'KeyA',
      'KeyS',
      'KeyD',
      'ArrowUp',
      'ArrowLeft',
      'ArrowDown',
      'ArrowRight',
      'KeyG',
      'KeyE',
      'KeyQ',
      'KeyB',
      'KeyV',
      'KeyF',
      'KeyC',
      'Space',
      'ShiftLeft',
      'ShiftRight',
      'Digit1',
      'Digit2',
      'Digit3',
      'Digit4',
      'Digit5',
    ];
    window.addEventListener('keydown', (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.code === 'Escape' && !e.repeat) {
        e.preventDefault();
        pause();
        return;
      }
      if (!active() || !keys.includes(e.code)) return;
      e.preventDefault();
      this.keys.add(e.code);
      if (e.repeat) return;
      if (e.code === 'KeyG') this.queue.cycle = true;
      if (e.code === 'KeyB') this.queue.burstMode = true;
      if (e.code === 'KeyQ') this.queue.burstStart = true;
      if (e.code === 'KeyE') this.queue.shield = true;
      if (e.code === 'KeyV') this.queue.shieldMode = true;
      if (e.code === 'KeyC') this.queue.vault = true;
      if (e.code === 'Space') this.queue.dash = true;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight')
        this.queue.grapple = true;
      if (e.code.startsWith('Digit'))
        this.queue.attack = Number(e.code.slice(-1)) - 1;
    });
    window.addEventListener('keyup', (e) => {
      if (e.code === 'KeyQ' && this.keys.has(e.code) && active())
        this.queue.burstEnd = true;
      this.keys.delete(e.code);
    });
    canvas.addEventListener('pointermove', (e) => {
      this.pointer = { x: e.clientX, y: e.clientY };
    });
    canvas.addEventListener('mousedown', (e) => {
      if (!active()) return;
      e.preventDefault();
      this.pointer = { x: e.clientX, y: e.clientY };
      if (e.button === 0) this.left = true;
      if (e.button === 2) {
        this.right = true;
        this.queue.repel = true;
      }
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.left = false;
      if (e.button === 2 && this.right) {
        this.queue.released = true;
        this.right = false;
      }
    });
    window.addEventListener('pointercancel', () => this.clear());
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  clear() {
    this.keys.clear();
    this.left = false;
    this.right = false;
    this.queue = {};
  }
  sample(aim: { x: number; z: number }, selected?: number): Command {
    const key = (a: string, b: string) =>
      Number(this.keys.has(a) || this.keys.has(b));
    const cmd = {
      aim,
      selected,
      anchor: this.anchor,
      mx: key('KeyD', 'ArrowRight') - key('KeyA', 'ArrowLeft'),
      mz: key('KeyS', 'ArrowDown') - key('KeyW', 'ArrowUp'),
      sprint: this.keys.has('KeyF'),
      pull: this.left,
      right: this.right,
      ...this.queue,
    };
    this.queue = {};
    return cmd;
  }
}
