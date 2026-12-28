// Contenu de l'appli, écrit pour Keys Quest.
// Étape « Joue » : { notes: [midi, ...] } (une note, ou un accord). Note « En rythme » : { t, d, m }
// (temps en battements, durée en battements, note MIDI). En Monde 0, toutes les octaves comptent.
import { parseNote as N } from '../music/notes.js';

const TEMPOS = [0.7, 0.85, 1];
const steps = (names) => names.map((s) => ({ notes: s.split('+').map(N) }));
const times = (n, list) => Array.from({ length: n }, () => list).flat();
const onBeats = (beats, note, d = 1) => beats.map((t) => ({ t, d, m: N(note) }));

const BASS = ['La2', 'Fa2', 'Do3', 'Sol2'].flatMap((n) => [n, n, n, n]).map((m, t) => ({ t, d: 1, m: N(m) }));

export const WORLDS = [
  {
    id: 'w0',
    title: 'Premiers pas',
    subtitle: 'Ton clavier, tes premières notes, ton premier beat',
    emoji: '🎹',
    levels: [
      {
        id: 'w0l1',
        title: 'Ton clavier',
        missions: [
          {
            id: 'w0-1', type: 'lesson', title: 'Ton GO:KEYS',
            intro: 'Trois choses à savoir avant de jouer.',
            cards: [
              { emoji: '🎹', text: 'Les touches noires vont par groupes de 2 et de 3. C\'est ton repère sur tout le clavier.' },
              { emoji: '🔊', text: 'Ton GO:KEYS fait son propre son. L\'appli écoute ce que tu joues.' },
              { emoji: '💡', text: 'Quand tu appuies sur une touche, elle s\'allume aussi à l\'écran. Essaie !' },
            ],
          },
          {
            id: 'w0-2', type: 'play', title: 'Les touches noires',
            intro: 'Appuie sur les 2 touches noires ensemble, puis sur les 3. Elles s\'allument à l\'écran.',
            steps: [...times(3, steps(['Do#4+Ré#4'])), ...times(3, steps(['Fa#4+Sol#4+La#4']))],
          },
          {
            id: 'w0-3', type: 'play', title: 'Trouve les Do', find: true,
            intro: 'Le Do est la touche blanche juste à gauche des 2 touches noires. Joue un Do différent à chaque fois.',
            steps: times(4, steps(['Do4'])),
          },
        ],
      },
      {
        id: 'w0l2',
        title: 'Les notes',
        missions: [
          {
            id: 'w0-4', type: 'lesson', title: 'Do Ré Mi = C D E',
            intro: 'Les notes ont deux noms. Tu verras les deux.',
            cards: [
              { emoji: '🎵', text: 'Do Ré Mi Fa Sol La Si : les 7 touches blanches, puis ça recommence.' },
              { emoji: '🌍', text: 'En anglais : C D E F G A B. Do = C, La = A.' },
              { emoji: '📱', text: 'Les fiches d\'accords en ligne utilisent les lettres. Am veut dire La mineur.' },
              { emoji: '🔁', text: 'Après Si revient Do, plus aigu. C\'est une octave.' },
            ],
          },
          {
            id: 'w0-5', type: 'play', title: 'Do Ré Mi Fa Sol',
            intro: 'Monte de Do à Sol, une touche blanche à la fois.',
            steps: steps(['Do4', 'Ré4', 'Mi4', 'Fa4', 'Sol4']),
          },
          {
            id: 'w0-6', type: 'play', title: 'Les 5 doigts', warmup: true,
            intro: 'Pouce sur Do, un doigt par touche. Monte jusqu\'à Sol, puis redescends.',
            steps: steps(['Do4', 'Ré4', 'Mi4', 'Fa4', 'Sol4', 'Fa4', 'Mi4', 'Ré4', 'Do4']),
          },
          {
            id: 'w0-7', type: 'ear', title: 'Répète la note',
            intro: 'Écoute la note, puis retrouve-la au clavier. C\'est Do, Mi ou Sol.',
            pool: [N('Do4'), N('Mi4'), N('Sol4')],
            rounds: 5,
          },
          {
            id: 'w0-8', type: 'play', title: 'La, Fa, Do, Sol',
            intro: 'Les quatre notes de ton futur premier morceau. Joue-les dans l\'ordre, deux fois.',
            steps: times(2, steps(['La2', 'Fa2', 'Do3', 'Sol2'])),
          },
        ],
      },
      {
        id: 'w0l3',
        title: 'Le beat',
        missions: [
          {
            id: 'w0-9', type: 'lesson', title: 'Le beat',
            intro: 'Ce qui fait bouger la tête.',
            cards: [
              { emoji: '🔢', text: 'La pop compte par 4 : 1 2 3 4, 1 2 3 4. Chaque chiffre est un temps.' },
              { emoji: '🥁', text: 'Grosse caisse sur 1 et 3, caisse claire sur 2 et 4. C\'est le beat de presque toutes les chansons.' },
              { emoji: '👂', text: 'Pour jouer en rythme, compte dans ta tête et appuie pile sur le temps.' },
            ],
          },
          {
            id: 'w0-10', type: 'rhythm', title: 'Sur chaque temps',
            intro: 'Joue un Do sur chaque temps. Le beat compte d\'abord 1 2 3 4 pour toi.',
            notes: onBeats(Array.from({ length: 16 }, (_, i) => i), 'Do3'),
            bpm: 80, beat: 'pop', tempos: TEMPOS,
          },
          {
            id: 'w0-11', type: 'rhythm', title: 'Un temps sur deux',
            intro: 'Joue La sur les temps 1 et 3 seulement. Laisse respirer.',
            notes: onBeats([0, 2, 4, 6, 8, 10, 12, 14], 'La2', 2),
            bpm: 84, beat: 'pop', tempos: TEMPOS,
          },
          {
            id: 'w0-12', type: 'rhythm', title: 'Ta première ligne de basse',
            intro: 'La, Fa, Do, Sol : quatre fois chacune, une par temps. Main gauche, notes graves.',
            notes: BASS,
            bpm: 88, beat: 'pop', tempos: TEMPOS,
          },
        ],
      },
      {
        id: 'w0l4',
        title: 'Boss',
        missions: [
          {
            id: 'w0-boss', type: 'boss', title: 'Ton premier beat', soon: true,
            intro: 'Ta première boucle : batterie et basse. Elle arrive avec le studio.',
          },
        ],
      },
    ],
  },
];

export const TEASERS = [
  { id: 'w1', emoji: '🎤', title: 'Les 4 accords', subtitle: 'Am, F, C, G : ton premier morceau pop' },
  { id: 'w2', emoji: '🪩', title: 'French Touch', subtitle: 'Basse funky et accords sur le contretemps' },
  { id: 'w3', emoji: '🌆', title: 'Synthwave', subtitle: 'Arpèges, nappes et mélodies années 80' },
  { id: 'w4', emoji: '🎧', title: 'Indie', subtitle: 'Accords riches et morceau complet' },
];

export function allMissions() {
  return WORLDS.flatMap((w) => w.levels.flatMap((l) => l.missions));
}

export function findMission(id) {
  return allMissions().find((m) => m.id === id) || null;
}
