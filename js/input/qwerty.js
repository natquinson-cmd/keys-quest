// Clavier de l'ordinateur joué comme un piano. e.code ne dépend pas de la disposition :
// la rangée du milieu reste la rangée du milieu en AZERTY comme en QWERTY.
export const KEYMAP = {
  KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6,
  KeyG: 7, KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11, KeyK: 12,
};
export const OCTAVE_DOWN = 'KeyZ';
export const OCTAVE_UP = 'KeyX';
const BASE = 60;

export function keyToMidi(code, octaveShift = 0) {
  return code in KEYMAP ? BASE + 12 * octaveShift + KEYMAP[code] : null;
}

function typing(t) {
  if (!t) return false;
  return t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName);
}

export function attachQwerty(bus, { toTimeMs = (t) => t, target = window } = {}) {
  let shift = 0;
  const pressed = new Map();
  const down = (e) => {
    if (e.repeat || typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === OCTAVE_DOWN || e.code === OCTAVE_UP) {
      shift = Math.max(-2, Math.min(2, shift + (e.code === OCTAVE_UP ? 1 : -1)));
      return;
    }
    const midi = keyToMidi(e.code, shift);
    if (midi === null || pressed.has(e.code)) return;
    pressed.set(e.code, midi);
    bus.emit({ type: 'on', midi, velocity: 90, timeMs: toTimeMs(e.timeStamp), source: 'qwerty' });
  };
  const up = (e) => {
    const midi = pressed.get(e.code);
    if (midi === undefined) return;
    pressed.delete(e.code);
    bus.emit({ type: 'off', midi, velocity: 0, timeMs: toTimeMs(e.timeStamp), source: 'qwerty' });
  };
  const releaseAll = (e) => {
    for (const code of [...pressed.keys()]) up({ code, timeStamp: e?.timeStamp || 0 });
  };
  target.addEventListener('keydown', down);
  target.addEventListener('keyup', up);
  target.addEventListener('blur', releaseAll);
  return () => {
    releaseAll();
    target.removeEventListener('keydown', down);
    target.removeEventListener('keyup', up);
    target.removeEventListener('blur', releaseAll);
  };
}
