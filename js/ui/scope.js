// Durée de vie d'un écran : les étapes différées sont annulées quand Noah quitte l'écran,
// et les suites d'une attente (son qui se réveille) savent qu'il n'y a plus personne.
export function createScope() {
  const timers = new Set();
  let open = true;
  return {
    get alive() { return open; },
    later(fn, ms) {
      if (!open) return 0;
      const id = setTimeout(() => {
        timers.delete(id);
        if (open) fn();
      }, ms);
      timers.add(id);
      return id;
    },
    close() {
      open = false;
      for (const id of timers) clearTimeout(id);
      timers.clear();
    },
  };
}
