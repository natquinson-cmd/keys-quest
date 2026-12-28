// Entrées de toute l'appli : un seul flux pour le GO:KEYS, le clavier à l'écran et celui de
// l'ordinateur. Les notes du GO:KEYS ne sont jamais rejouées (le clavier fait son propre son).
import { createInputBus } from './input/bus.js';
import { connectMidi, createMidiLog } from './input/midi.js';
import { attachQwerty } from './input/qwerty.js';
import { audioContext, audioTimeMsAt, device, setAudioSession } from './audio/engine.js';
import { keyTone } from './audio/synth.js';

let instance = null;

export const midiSupported = () => typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';

async function permissionGranted() {
  try {
    const st = await navigator.permissions.query({ name: 'midi', sysex: false });
    return st.state === 'granted';
  } catch {
    return false;
  }
}

// Statuts : 'idle' (jamais demandé), 'connected', 'none', 'unsupported', 'denied'.
export function appInput() {
  if (instance) return instance;
  const bus = createInputBus();
  const listeners = new Set();
  const log = createMidiLog(10);
  let status = midiSupported() ? 'idle' : 'unsupported';
  let names = [];
  let midi = null;
  let connecting = null;

  const setStatus = (s, n = []) => {
    status = s;
    names = n;
    for (const cb of [...listeners]) cb(s, n);
  };
  const onRaw = (data) => log.push(data);

  // Demande l'accès au clavier (le navigateur peut poser la question à Noah).
  function connect() {
    if (!midiSupported()) {
      setStatus('unsupported');
      return Promise.resolve(status);
    }
    if (connecting) return connecting;
    device.set({ midiAsked: true });
    connecting = connectMidi(bus, {
      access: navigator.requestMIDIAccess({ sysex: false }),
      toTimeMs: audioTimeMsAt,
      onStatus: setStatus,
      onRaw,
    }).then((m) => {
      midi = m;
      if (status === 'denied') connecting = null;
      return status;
    });
    return connecting;
  }

  setAudioSession('playback');
  attachQwerty(bus, { toTimeMs: audioTimeMsAt });
  bus.on((ev) => {
    if (ev.type !== 'on' || ev.source === 'midi') return;
    const ctx = audioContext();
    keyTone(ev.midi, ctx.currentTime + 0.005, 0.6, ev.velocity);
  });

  // Reconnexion automatique quand Noah a déjà autorisé le clavier une fois.
  if (midiSupported()) {
    permissionGranted().then((ok) => { if (ok || device.get().midiAsked) connect(); });
  }

  instance = {
    bus,
    connect,
    midiStatus: () => status,
    inputNames: () => (midi ? midi.inputNames() : names),
    lastMessages: () => log.entries(),
    systemMessages: () => log.systemCount(),
    onMidiStatus(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
  };
  return instance;
}
