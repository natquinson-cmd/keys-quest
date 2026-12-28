// Noms des notes. MIDI 60 = Do4 (octave = floor(midi/12) - 1), comme Riff Quest.
const NAMES = ['Do', 'Do#', 'Ré', 'Ré#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];
const LETTERS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const BLACK = new Set([1, 3, 6, 8, 10]);

export function pitchClass(midi) {
  return ((Math.round(midi) % 12) + 12) % 12;
}

export function pcName(midi) {
  return NAMES[pitchClass(midi)];
}

export function letterName(midi) {
  return LETTERS[pitchClass(midi)];
}

export function noteName(midi) {
  return pcName(midi) + (Math.floor(Math.round(midi) / 12) - 1);
}

export function parseNote(name) {
  const m = /^(Do|Ré|Re|Mi|Fa|Sol|La|Si)(#?)(-?\d+)$/.exec(String(name).trim());
  if (!m) throw new Error(`Note inconnue : ${name}`);
  const base = NAMES.indexOf(m[1] === 'Re' ? 'Ré' : m[1]);
  return base + (m[2] ? 1 : 0) + (Number(m[3]) + 1) * 12;
}

export function samePitchClass(a, b) {
  return pitchClass(a) === pitchClass(b);
}

export function isBlack(midi) {
  return BLACK.has(pitchClass(midi));
}

export function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}
