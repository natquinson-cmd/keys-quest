// Web MIDI : tous les canaux, branchement et débranchement en cours de route.
export function parseMidiMessage(data) {
  if (!data || data.length < 1) return null;
  const status = data[0];
  const kind = status & 0xf0;
  const channel = status & 0x0f;
  if (status >= 0xf0 || data.length < 3) return null;
  if (kind === 0x90 || kind === 0x80) {
    const velocity = data[2];
    const type = kind === 0x90 && velocity > 0 ? 'on' : 'off';
    return { type, midi: data[1], velocity, channel };
  }
  if (kind === 0xb0 && data[1] === 64) return { type: 'pedal', down: data[2] >= 64, channel };
  return null;
}

const NONE = { stop() {}, inputNames: () => [] };

// access : promesse de MIDIAccess (par défaut navigator.requestMIDIAccess), null si absent.
// onRaw(data) reçoit chaque message brut (pour le diagnostic).
export async function connectMidi(bus, { access, toTimeMs = (t) => t, onStatus = () => {}, onRaw = () => {} } = {}) {
  if (access === undefined) {
    const nav = typeof navigator !== 'undefined' ? navigator : null;
    access = nav && typeof nav.requestMIDIAccess === 'function' ? nav.requestMIDIAccess({ sysex: false }) : null;
  }
  if (!access) {
    onStatus('unsupported', []);
    return NONE;
  }
  let ma;
  try {
    ma = await access;
  } catch {
    onStatus('denied', []);
    return NONE;
  }

  const now = () => (typeof performance !== 'undefined' ? performance.now() : 0);
  // Notes tenues par clavier : relâchées si le câble est débranché pendant qu'une touche est enfoncée.
  const heldBy = new Map();
  const handlerFor = (id) => (e) => {
    onRaw(e.data);
    const msg = parseMidiMessage(e.data);
    if (!msg || msg.type === 'pedal') return;
    if (!heldBy.has(id)) heldBy.set(id, new Set());
    if (msg.type === 'on') heldBy.get(id).add(msg.midi);
    else heldBy.get(id).delete(msg.midi);
    const stamp = e.timeStamp || now();
    bus.emit({ type: msg.type, midi: msg.midi, velocity: msg.velocity, timeMs: toTimeMs(stamp), source: 'midi' });
  };
  const connected = () => [...ma.inputs.values()].filter((i) => i.state !== 'disconnected');
  const inputNames = () => connected().map((i) => i.name || 'Clavier MIDI');
  const releaseGone = () => {
    const live = new Set(connected().map((i) => i.id));
    for (const [id, notes] of heldBy) {
      if (live.has(id)) continue;
      heldBy.delete(id);
      for (const midi of notes) bus.emit({ type: 'off', midi, velocity: 0, timeMs: toTimeMs(now()), source: 'midi' });
    }
  };
  const refresh = () => {
    for (const input of connected()) input.onmidimessage = handlerFor(input.id);
    releaseGone();
    const names = inputNames();
    onStatus(names.length ? 'connected' : 'none', names);
  };
  ma.onstatechange = refresh;
  refresh();
  return {
    stop() {
      ma.onstatechange = null;
      for (const input of ma.inputs.values()) input.onmidimessage = null;
    },
    inputNames,
  };
}

// Journal du diagnostic : les derniers messages musicaux ; l'horloge (F8) et le signal de
// présence (FE, envoyé en continu par beaucoup de claviers Roland) sont seulement comptés.
export function createMidiLog(size = 10) {
  const items = [];
  let system = 0;
  return {
    push(data) {
      const bytes = [...data];
      if (!bytes.length) return;
      if (bytes[0] >= 0xf8) { system++; return; }
      items.push({ at: Date.now(), bytes: bytes.map((b) => b.toString(16).padStart(2, '0')).join(' ') });
      if (items.length > size) items.shift();
    },
    entries: () => [...items],
    systemCount: () => system,
  };
}
