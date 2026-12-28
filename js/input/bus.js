// Un seul flux pour toutes les entrées (MIDI, clavier à l'écran, clavier de l'ordinateur).
// ev = { type: 'on' | 'off', midi, velocity, timeMs, source: 'midi' | 'screen' | 'qwerty' }
export function createInputBus() {
  const listeners = new Set();
  const held = new Set();
  return {
    on(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    emit(ev) {
      if (ev.type === 'on') held.add(ev.midi);
      else if (ev.type === 'off') held.delete(ev.midi);
      for (const cb of [...listeners]) {
        try { cb(ev); } catch (err) { console.error(err); }
      }
    },
    held() {
      return new Set(held);
    },
  };
}
