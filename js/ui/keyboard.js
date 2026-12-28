// Clavier à l'écran (SVG). Il s'allume pour toutes les entrées et se joue au doigt ou à la souris
// (plusieurs doigts à la fois). Une note hors de la plage affichée s'allume à la même place une
// octave plus haut ou plus bas.
import { s, clear } from './dom.js';
import { isBlack, pcName } from '../music/notes.js';
import { audioTimeMsAt } from '../audio/engine.js';

const WHITE_W = 24;
const WHITE_H = 100;
const BLACK_W = 14;
const BLACK_H = 62;

export const isNarrow = () => typeof window !== 'undefined' && window.innerWidth < 700;

export function createKeyboard(container, { from = 48, to, bus, labels = 'pc' } = {}) {
  let lo = from;
  let hi = to ?? from + (isNarrow() ? 24 : 36);
  let keys = new Map();
  const lit = new Map();
  const marks = new Set();
  const pointers = new Map();
  const timers = new Map();
  const svg = s('svg', { class: 'kbd', role: 'img', 'aria-label': 'Clavier' });
  container.append(svg);

  const fold = (midi) => {
    let m = midi;
    while (m < lo) m += 12;
    while (m > hi) m -= 12;
    return m >= lo ? m : null;
  };

  function build() {
    clear(svg);
    keys = new Map();
    const whites = [];
    for (let m = lo; m <= hi; m++) if (!isBlack(m)) whites.push(m);
    svg.setAttribute('viewBox', `0 0 ${whites.length * WHITE_W} ${WHITE_H}`);
    const xOf = new Map();
    whites.forEach((m, i) => xOf.set(m, i * WHITE_W));
    const gW = s('g');
    const gB = s('g');
    for (let m = lo; m <= hi; m++) {
      let el;
      if (!isBlack(m)) {
        const x = xOf.get(m);
        el = s('g', { class: 'kw', 'data-midi': m },
          s('rect', { x: x + 0.5, y: 0, width: WHITE_W - 1, height: WHITE_H, rx: 3 }),
          labels !== 'none' ? s('text', { x: x + WHITE_W / 2, y: WHITE_H - 8, class: m % 12 === 0 ? 'lbl c' : 'lbl' }, pcName(m)) : null);
        gW.append(el);
      } else {
        const left = xOf.get(m - 1);
        if (left === undefined) continue;
        el = s('g', { class: 'kb', 'data-midi': m },
          s('rect', { x: left + WHITE_W - BLACK_W / 2, y: 0, width: BLACK_W, height: BLACK_H, rx: 2 }));
        gB.append(el);
      }
      keys.set(m, el);
    }
    svg.append(gW, gB);
    refresh();
  }

  function refresh() {
    for (const [m, el] of keys) {
      el.classList.toggle('on', (lit.get(m) || 0) > 0);
      el.classList.toggle('mark', marks.has(m));
    }
  }

  function light(midi, delta) {
    const m = fold(midi);
    if (m === null) return;
    const n = Math.max(0, (lit.get(m) || 0) + delta);
    if (n) lit.set(m, n); else lit.delete(m);
    keys.get(m)?.classList.toggle('on', n > 0);
  }

  const off = bus ? bus.on((ev) => {
    if (ev.type === 'on') light(ev.midi, 1);
    else if (ev.type === 'off') light(ev.midi, -1);
  }) : () => {};

  const midiAt = (x, y) => {
    const el = document.elementFromPoint(x, y)?.closest?.('[data-midi]');
    return el && svg.contains(el) ? Number(el.getAttribute('data-midi')) : null;
  };
  const emit = (type, midi, e) => bus?.emit({ type, midi, velocity: type === 'on' ? 90 : 0, timeMs: audioTimeMsAt(e.timeStamp || performance.now()), source: 'screen' });

  const down = (e) => {
    const midi = midiAt(e.clientX, e.clientY);
    if (midi === null) return;
    e.preventDefault();
    try { svg.setPointerCapture(e.pointerId); } catch { /* rien */ }
    pointers.set(e.pointerId, midi);
    emit('on', midi, e);
  };
  const move = (e) => {
    if (!pointers.has(e.pointerId)) return;
    const midi = midiAt(e.clientX, e.clientY);
    const prev = pointers.get(e.pointerId);
    if (midi === null || midi === prev) return;
    emit('off', prev, e);
    pointers.set(e.pointerId, midi);
    emit('on', midi, e);
  };
  const up = (e) => {
    const prev = pointers.get(e.pointerId);
    if (prev === undefined) return;
    pointers.delete(e.pointerId);
    emit('off', prev, e);
  };
  svg.addEventListener('pointerdown', down);
  svg.addEventListener('pointermove', move);
  svg.addEventListener('pointerup', up);
  svg.addEventListener('pointercancel', up);
  svg.addEventListener('lostpointercapture', up);
  svg.addEventListener('contextmenu', (e) => e.preventDefault());

  build();

  return {
    mark(midis) {
      marks.clear();
      for (const m of midis) {
        const f = fold(m);
        if (f !== null) marks.add(f);
      }
      refresh();
    },
    clearMarks() {
      marks.clear();
      refresh();
    },
    flash(midi, kind) {
      const m = fold(midi);
      const el = keys.get(m);
      if (!el) return;
      el.classList.remove('ok', 'miss');
      void el.getBoundingClientRect();
      el.classList.add(kind);
      clearTimeout(timers.get(m));
      timers.set(m, setTimeout(() => el.classList.remove(kind), 450));
    },
    setRange(f, t) {
      lo = f;
      hi = t;
      lit.clear();
      build();
    },
    destroy() {
      off();
      for (const [id, midi] of pointers) emit('off', midi, { timeStamp: performance.now(), pointerId: id });
      pointers.clear();
      for (const t of timers.values()) clearTimeout(t);
      svg.remove();
    },
  };
}
