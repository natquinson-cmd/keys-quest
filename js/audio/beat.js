// Beat à planification précise (horloge audio, 25 ms de tic, 120 ms d'avance), repris du
// métronome de Riff Quest. « pop » : grosse caisse sur 1 et 3, caisse claire sur 2 et 4,
// charleston sur chaque croche. Une mesure de décompte en clics avant le temps 0.
import { audioContext, latencyMs } from './engine.js';
import { click, drum } from './synth.js';

export class BeatPlayer {
  constructor() {
    this.timer = null;
    this.running = false;
  }

  start(bpm, { pattern = 'pop', countIn = 1, onBeat, startAt } = {}) {
    this.stop();
    const ctx = audioContext();
    this.bpm = bpm;
    this.pattern = pattern;
    this.onBeat = onBeat;
    this.beat = -4 * countIn;
    this.next = startAt ?? ctx.currentTime + 0.15;
    this.firstBeatTime = this.next + 4 * countIn * (60 / bpm);
    this.running = true;
    this.timer = setInterval(() => this.tick(), 25);
    this.tick();
    return this.firstBeatTime;
  }

  tick() {
    const ctx = audioContext();
    while (this.running && this.next < ctx.currentTime + 0.12) {
      const b = this.beat;
      const t = this.next;
      const spb = 60 / this.bpm;
      if (b < 0 || this.pattern === 'click') click(t, ((b % 4) + 4) % 4 === 0);
      else if (this.pattern === 'pop') {
        drum(b % 2 === 0 ? 'kick' : 'snare', t, 0.6);
        drum('hat', t, 0.45);
        drum('hat', t + spb / 2, 0.3);
      }
      if (this.onBeat) {
        // Allumé quand le temps s'entend (retard mesuré au calibrage), pas quand il est programmé.
        const delay = (t - ctx.currentTime) * 1000 + latencyMs();
        setTimeout(() => this.running && this.onBeat(b), Math.max(0, delay));
      }
      this.next += spb;
      this.beat++;
    }
  }

  setBpm(bpm) {
    this.bpm = bpm;
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
    this.running = false;
  }
}
