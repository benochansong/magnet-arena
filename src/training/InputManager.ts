import { action, prefs } from './command/Language.ts';
import { pullModes } from './GameConfig.ts';
import { profiles } from './burst/BurstConfig.ts';
import { modes } from './shield/ShieldConfig.ts';
const wheels: Record<string, readonly string[]> = {
  KeyG: pullModes,
  KeyV: modes.map((m) => m.name),
  KeyB: profiles.slice(0, 4).map((m) => m.name),
  KeyT: Array(8).fill(''),
};
import type { Command } from './PlayerController.ts';
export class InputManager {
  pointer: { x: number; y: number } | null = null;
  tStart = -1;
  ring = 'KeyT';
  moved = false;
  private panel = document.createElement('div');
  draw() {
    const p = this.panel;
    p.hidden = !this.wheel || this.ring === 'KeyT';
    if (p.hidden) return;
    if (p.dataset.key !== this.ring) {
      p.dataset.key = this.ring;
      const list = wheels[this.ring];
      p.innerHTML =
        list
          .map(
            (name, i) =>
              '<b style="left:' +
              (50 + 38 * Math.sin((i * 2 * Math.PI) / list.length)) +
              '%;top:' +
              (50 - 38 * Math.cos((i * 2 * Math.PI) / list.length)) +
              '%">' +
              name +
              '</b>'
          )
          .join('') + '<small>ESC　 /　 CANCEL</small>';
    }
    const selected = this.selection;
    Array.from(p.children).forEach((b, i) =>
      b.classList.toggle('chosen', i === selected)
    );
  }
  get wheel() {
    return this.tStart >= 0 && performance.now() - this.tStart >= 340;
  }
  get selection() {
    const p = this.pointer;
    const n = wheels[this.ring].length;
    if (
      !this.moved ||
      !p ||
      Math.hypot(p.x - innerWidth / 2, p.y - innerHeight / 2) < 32
    )
      return undefined;
    return (
      (Math.round(
        (Math.atan2(p.x - innerWidth / 2, innerHeight / 2 - p.y) * n) /
          (2 * Math.PI)
      ) +
        n) %
      n
    );
  }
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
    this.panel.id = 'selector';
    this.panel.hidden = true;
    canvas.parentElement!.append(this.panel);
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
      'KeyR',
      'KeyT',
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
      const code = action(e.code);
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (code === 'Escape' && !e.repeat) {
        e.preventDefault();
        if (this.tStart >= 0) this.clear();
        else pause();
        return;
      }
      if (!active() || !keys.includes(code)) return;
      e.preventDefault();
      this.keys.add(code);
      if (e.repeat) return;
      if (wheels[code] && this.tStart < 0) {
        this.tStart = performance.now();
        this.ring = code;
        this.moved = false;
        return;
      }
      if (this.wheel) return;
      if (code === 'KeyR') this.queue.assemble = true;
      if (code === 'KeyQ') this.queue.burstStart = true;
      if (code === 'KeyE') this.queue.shield = true;
      if (code === 'KeyC') this.queue.vault = true;
      if (code === 'Space') this.queue.dash = true;
      if (code === 'ShiftLeft' || code === 'ShiftRight')
        this.queue.grapple = true;
      if (code.startsWith('Digit'))
        this.queue.attack = Number(code.slice(-1)) - 1;
    });
    window.addEventListener('keyup', (e) => {
      const code = action(e.code);
      if (code === 'KeyQ' && this.keys.has(code) && active())
        this.queue.burstEnd = true;
      if (code === this.ring && active() && this.tStart >= 0) {
        if (this.wheel) {
          const i = this.selection;
          this.clear();
          if (i !== undefined) {
            if (code === 'KeyT') this.queue.choose = i;
            else if (code === 'KeyG') this.queue.pickPull = i;
            else if (code === 'KeyV') this.queue.pickGuard = i;
            else this.queue.pickBurst = i;
          }
        } else if (code === 'KeyT') this.queue.blueprint = true;
        else if (code === 'KeyG') this.queue.cycle = true;
        else if (code === 'KeyV') this.queue.shieldMode = true;
        else this.queue.burstMode = true;
        this.tStart = -1;
      }
      this.keys.delete(code);
    });
    canvas.addEventListener('pointermove', (e) => {
      this.moved = true;
      this.pointer = { x: e.clientX, y: e.clientY };
    });
    canvas.addEventListener('mousedown', (e) => {
      if (!active() || this.wheel) return;
      e.preventDefault();
      this.pointer = { x: e.clientX, y: e.clientY };
      if (e.button === (prefs.swap === true ? 2 : 0)) this.left = true;
      if (e.button === (prefs.swap === true ? 0 : 2)) {
        this.right = true;
        this.queue.repel = true;
      }
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === (prefs.swap === true ? 2 : 0)) this.left = false;
      if (e.button === (prefs.swap === true ? 0 : 2) && this.right) {
        this.queue.released = true;
        this.right = false;
      }
    });
    window.addEventListener('pointercancel', () => this.clear());
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  clear() {
    this.tStart = -1;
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
    if (this.wheel) return { mx: cmd.mx, mz: cmd.mz, pull: false, aim };
    return cmd;
  }
}
