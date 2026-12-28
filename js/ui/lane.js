// Piste « En rythme » : un bloc par note, nommé en français, et un curseur qui avance.
import { h, s } from './dom.js';
import { pcName } from '../music/notes.js';

const H = 70;

export function createLane(container, notes, { beats } = {}) {
  const total = beats ?? Math.ceil(Math.max(...notes.map((n) => n.t + n.d)) / 4) * 4;
  // Toute la piste tient à l'écran quand c'est possible ; sinon elle défile.
  const avail = container.clientWidth || 700;
  const BEAT_W = Math.max(34, Math.min(56, Math.floor((avail - 10) / total)));
  const width = total * BEAT_W + 8;
  const svg = s('svg', { class: 'lane', viewBox: `0 0 ${width} ${H}`, width, height: H });
  for (let b = 0; b <= total; b++) {
    svg.append(s('line', { class: b % 4 === 0 ? 'lane-bar' : 'lane-beat', x1: 4 + b * BEAT_W, x2: 4 + b * BEAT_W, y1: 4, y2: H - 4 }));
  }
  const blocks = notes.map((n) => {
    const g = s('g', { class: 'lane-note' },
      s('rect', { x: 4 + n.t * BEAT_W + 3, y: 14, width: n.d * BEAT_W - 6, height: H - 28, rx: 8 }),
      s('text', { x: 4 + n.t * BEAT_W + 12, y: H / 2 }, pcName(n.m)));
    svg.append(g);
    return g;
  });
  const cursor = s('line', { class: 'lane-cursor', x1: 4, x2: 4, y1: 2, y2: H - 2 });
  svg.append(cursor);
  const wrap = h('div', { class: 'lane-wrap' }, svg);
  container.append(wrap);

  return {
    setCursor(beat) {
      const x = 4 + Math.max(0, Math.min(total, beat)) * BEAT_W;
      cursor.setAttribute('x1', x);
      cursor.setAttribute('x2', x);
      const view = wrap.clientWidth;
      if (view && (x < wrap.scrollLeft + 40 || x > wrap.scrollLeft + view - 80)) wrap.scrollLeft = Math.max(0, x - 60);
    },
    mark(index, status) {
      const g = blocks[index];
      if (!g) return;
      g.setAttribute('class', `lane-note ${status || ''}`.trim());
    },
    reset() {
      blocks.forEach((g) => g.setAttribute('class', 'lane-note'));
      this.setCursor(0);
      wrap.scrollLeft = 0;
    },
    destroy() {
      wrap.remove();
    },
  };
}
