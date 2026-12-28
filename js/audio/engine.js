// Contexte audio partagé, réveil après verrouillage (iOS), réglages propres à l'appareil.
let ctx = null;
let masterGain = null;

export function audioContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC({ latencyHint: 'interactive' });
    masterGain = ctx.createGain();
    masterGain.gain.value = 0.9;
    masterGain.connect(ctx.destination);
  }
  return ctx;
}

export function master() {
  audioContext();
  return masterGain;
}

export async function ensureAudio() {
  const c = audioContext();
  if (c.state !== 'running') {
    try { await c.resume(); } catch { /* reprise au prochain appui */ }
  }
  return c;
}

export function audioRunning() {
  return !!ctx && ctx.state === 'running';
}

// Sur iPhone, le son ne se débloque que pendant un appui : le premier appui crée le contexte
// audio et le réveille, pour que la première note d'une mission ne soit pas muette.
function wake(create) {
  const c = create ? audioContext() : ctx;
  if (c && c.state !== 'running') c.resume().catch(() => {});
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(false); });
for (const ev of ['pointerdown', 'touchend', 'click', 'keydown']) window.addEventListener(ev, () => wake(true), { passive: true });

export function setAudioSession(type) {
  // iOS 17+ : joue même en mode silencieux, et garde le micro actif.
  try { if (navigator.audioSession) navigator.audioSession.type = type; } catch { /* non pris en charge */ }
}

export const device = {
  get() {
    try { return JSON.parse(localStorage.getItem('kq:device')) || {}; } catch { return {}; }
  },
  set(patch) {
    const d = { ...device.get(), ...patch };
    localStorage.setItem('kq:device', JSON.stringify(d));
    return d;
  },
};

// Retard total du son (sortie + clavier + oreille), mesuré au calibrage, sinon estimé.
export function latencyMs() {
  const saved = device.get().latencyMs;
  if (typeof saved === 'number' && Number.isFinite(saved)) return saved;
  const c = audioContext();
  return Math.round((c.outputLatency || c.baseLatency || 0) * 1000);
}

// Convertit un instant performance.now() (horodatage d'un événement) en temps de l'horloge
// audio, en millisecondes, corrigé du retard mesuré.
export function audioTimeMsAt(perfMs) {
  const c = audioContext();
  return c.currentTime * 1000 - (performance.now() - perfMs) - latencyMs();
}

// Position (en temps) de ce qu'on entend à l'instant now : l'horloge audio moins le retard.
// Le curseur et les touches allumées suivent le son entendu, pas le son programmé.
export function heardBeat(now, firstBeatTime, secondsPerBeat) {
  return (now - firstBeatTime - latencyMs() / 1000) / secondsPerBeat;
}
