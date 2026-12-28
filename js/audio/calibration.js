// Calibrage du rythme : l'appli joue des clics, Noah tape une touche (GO:KEYS, écran ou
// clavier de l'ordinateur) sur chaque clic. L'écart médian devient le retard de l'appareil.
import { ensureAudio, device, latencyMs } from './engine.js';
import { click } from './synth.js';
import { medianOffset } from '../input/calib-math.js';

export async function calibrateByTaps(bus, { clicks = 8, interval = 0.6, onClick } = {}) {
  const ctx = await ensureAudio();
  const lat = latencyMs();
  const start = ctx.currentTime + 0.8;
  const clickTimes = [];
  for (let i = 0; i < clicks; i++) {
    const t = start + i * interval;
    click(t, true, 0.6);
    clickTimes.push(t * 1000);
    if (onClick) setTimeout(() => onClick(i), Math.max(0, (t - ctx.currentTime) * 1000));
  }
  const taps = [];
  const off = bus.on((ev) => { if (ev.type === 'on') taps.push(ev.timeMs + lat); });
  await new Promise((r) => setTimeout(r, (start - ctx.currentTime + clicks * interval + 0.4) * 1000));
  off();
  const offset = medianOffset(clickTimes, taps);
  if (offset === null) return null;
  const ms = Math.max(0, Math.round(offset));
  device.set({ latencyMs: ms, calibratedAt: Date.now() });
  return ms;
}
