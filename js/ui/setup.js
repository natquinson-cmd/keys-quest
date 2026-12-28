// Assistant de branchement : clavier, son, rythme. Chaque étape peut être passée : rien ne
// bloque Noah, le GO:KEYS fait toujours son propre son.
import { h, clear } from './dom.js';
import { createKeyboard } from './keyboard.js';
import { BeatPlayer } from '../audio/beat.js';
import { ensureAudio, device } from '../audio/engine.js';
import { calibrateByTaps } from '../audio/calibration.js';
import { LATENCY_WARN_MS } from '../input/calib-math.js';

export const MIDI_TEXT = {
  idle: '',
  connected: (names) => `Clavier trouvé : ${names.join(', ')}. Appuie sur une touche du GO:KEYS.`,
  none: 'Je ne vois pas encore de clavier. Vérifie le câble USB-C et que le GO:KEYS est allumé. Il apparaîtra tout seul.',
  denied: "L'accès au clavier a été refusé. Clique sur le cadenas à gauche de l'adresse pour l'autoriser. En attendant, joue avec le clavier à l'écran ou celui de l'ordinateur.",
  unsupported: "Ce navigateur ne sait pas écouter un clavier branché. Sur l'ordinateur, ouvre l'appli dans Edge ou Chrome. En attendant, le clavier à l'écran marche.",
};

export const midiText = (status, names) => {
  const t = MIDI_TEXT[status];
  return typeof t === 'function' ? t(names) : t || '';
};

export function renderSetup(root, ctx, params) {
  const first = params.get('first') === '1';
  const phone = params.get('phone') === '1';
  const steps = phone ? ['phone', 'rythme'] : ['clavier', 'son', 'rythme'];
  let index = 0;
  let stepCleanup = null;

  const top = h('div', { class: 'topbar' },
    h('button', { class: 'icon-btn', 'aria-label': 'Retour', onclick: () => ctx.go(first ? '#/' : '#/reglages') }, '‹'),
    h('h1', { text: first ? 'On s\'installe' : 'Branchement' }));
  const progress = h('div', { class: 'pager' });
  const body = h('div');
  root.append(top, progress, body);

  const finish = () => {
    device.set({ setupDone: true });
    ctx.go(first ? '#/' : '#/reglages');
  };
  const next = () => {
    if (index >= steps.length - 1) finish();
    else show(index + 1);
  };
  const footer = (...buttons) => h('div', { class: 'row setup-foot' },
    h('button', { class: 'btn ghost small', onclick: next }, 'Passer'), ...buttons);

  function show(i) {
    if (stepCleanup) { try { stepCleanup(); } catch (e) { console.error(e); } }
    stepCleanup = null;
    index = i;
    clear(progress).append(...steps.map((_, j) => h('i', { class: j === i ? 'on' : '' })));
    clear(body);
    const fn = { clavier: stepKeyboard, son: stepSound, rythme: stepRhythm, phone: stepPhone }[steps[i]];
    stepCleanup = fn(body, ctx, { next, footer, number: i + 1 });
  }
  show(0);
  return () => { if (stepCleanup) stepCleanup(); };
}

function stepKeyboard(body, ctx, { next, footer, number }) {
  const input = ctx.input;
  const status = h('p', { class: 'status-line' });
  const ok = h('div', { class: 'banner info', hidden: true, text: 'Ça marche ! Ton GO:KEYS est branché.' });
  const allow = h('button', { class: 'btn primary', onclick: () => { allow.disabled = true; input.connect().finally(() => { allow.disabled = false; }); } }, 'Autoriser le clavier');
  const kbBox = h('div', { class: 'kbd-box' });
  const nextBtn = h('button', { class: 'btn small', onclick: next }, 'Suivant');
  body.append(
    h('div', { class: 'card' },
      h('h2', { text: `${number}. Ton clavier` }),
      h('p', { text: 'Branche ton GO:KEYS à l\'ordinateur avec un câble USB-C (le port USB-C est à l\'arrière du clavier). Allume-le.' }),
      h('p', { text: 'Puis clique sur « Autoriser le clavier ». Le navigateur va te demander la permission : accepte.' })),
    allow, status, ok, kbBox, footer(nextBtn));
  const kb = createKeyboard(kbBox, { bus: input.bus });
  const render = (s, names) => {
    status.textContent = midiText(s, names);
    allow.hidden = s === 'connected' || s === 'unsupported';
    if (s === 'denied' || s === 'unsupported') nextBtn.classList.add('primary');
  };
  render(input.midiStatus(), input.inputNames());
  const offStatus = input.onMidiStatus(render);
  const offBus = input.bus.on((ev) => {
    if (ev.type === 'on' && ev.source === 'midi') {
      ok.hidden = false;
      nextBtn.classList.add('primary');
    }
  });
  return () => { offStatus(); offBus(); kb.destroy(); };
}

function stepSound(body, _ctx, { next, footer, number }) {
  const beat = new BeatPlayer();
  const help = h('div');
  const toggle = h('button', { class: 'btn cyan' }, '▶ Lancer le beat');
  const playing = () => beat.running;
  toggle.addEventListener('click', async () => {
    if (playing()) {
      beat.stop();
      toggle.textContent = '▶ Lancer le beat';
      return;
    }
    await ensureAudio();
    beat.start(90, { pattern: 'pop', countIn: 0 });
    toggle.textContent = '■ Arrêter le beat';
  });
  const step2 = () => {
    clear(help).append(h('div', { class: 'card' },
      h('h2', { text: 'Deux autres solutions' }),
      h('p', { text: 'Connecte le GO:KEYS en Bluetooth comme une enceinte : active le Bluetooth sur le clavier (voir sa notice), puis dans Windows : Paramètres, Bluetooth et appareils, Ajouter un appareil.' }),
      h('p', { text: 'Ou branche un casque sur l\'ordinateur : tu entendras l\'appli dans le casque, et ton clavier dans ses haut-parleurs.' }),
      h('p', { text: 'Le Bluetooth ajoute un peu de retard. L\'étape suivante le mesure et le compense.' }),
      h('button', { class: 'btn primary small', onclick: next }, 'Continuer')));
  };
  const step1 = () => {
    clear(help).append(h('div', { class: 'card' },
      h('h2', { text: 'Choisir le GO:KEYS dans Windows' }),
      h('ol', { class: 'steps' },
        h('li', { text: 'En bas à droite de l\'écran, clique sur l\'icône du son 🔊.' }),
        h('li', { text: 'Clique sur la petite flèche à côté du volume.' }),
        h('li', { text: 'Choisis « GO:KEYS » (ou un nom avec « Roland »).' }),
        h('li', { text: 'Relance le beat.' })),
      h('div', { class: 'row' },
        h('button', { class: 'btn small ghost', onclick: step2 }, 'Toujours rien'),
        h('button', { class: 'btn small primary', onclick: next }, 'Ça marche'))));
  };
  body.append(
    h('div', { class: 'card' },
      h('h2', { text: `${number}. Le son` }),
      h('p', { text: 'L\'ordinateur n\'a pas d\'enceintes : le son de l\'appli (le beat, les exemples) doit sortir par ton GO:KEYS.' })),
    toggle,
    h('p', { class: 'center question', text: 'Tu l\'entends dans le clavier ?' }),
    h('div', { class: 'row' },
      h('button', { class: 'btn ghost', onclick: step1 }, 'Non'),
      h('button', { class: 'btn primary', onclick: next }, 'Oui')),
    help,
    footer());
  return () => beat.stop();
}

function stepRhythm(body, ctx, { next, footer, number }) {
  const dots = h('div', { class: 'beats' }, Array.from({ length: 8 }, () => h('i')));
  const result = h('div');
  const startBtn = h('button', { class: 'btn primary' }, 'Commencer');
  const kbBox = h('div', { class: 'kbd-box' });
  let alive = true;
  startBtn.addEventListener('click', async () => {
    startBtn.disabled = true;
    clear(result);
    dots.querySelectorAll('i').forEach((d) => d.classList.remove('on'));
    const ms = await calibrateByTaps(ctx.input.bus, {
      onClick: (i) => dots.children[i]?.classList.add('on'),
    });
    if (!alive) return;
    startBtn.disabled = false;
    startBtn.textContent = 'Recommencer';
    let text;
    if (ms === null) text = 'On réessaiera plus tard. Ce n\'est pas grave, tout marche quand même.';
    else if (ms >= LATENCY_WARN_MS) text = 'Le son arrive avec du retard (souvent le Bluetooth). Je le compense. Le câble USB-C donne un meilleur résultat.';
    else text = `Réglé ! Ton rythme sera jugé au plus juste (retard mesuré : ${ms} ms).`;
    result.append(h('div', { class: 'banner info', text }), h('button', { class: 'btn primary small', onclick: next }, 'Terminer'));
  });
  body.append(
    h('div', { class: 'card' },
      h('h2', { text: `${number}. Ton rythme` }),
      h('p', { text: 'L\'appli va jouer 8 clics. Appuie sur une touche, n\'importe laquelle, pile sur chaque clic.' }),
      h('p', { text: 'Ça mesure le petit retard du son sur cet appareil.' })),
    dots, startBtn, result, kbBox, footer());
  const kb = createKeyboard(kbBox, { bus: ctx.input.bus });
  return () => { alive = false; kb.destroy(); };
}

function stepPhone(body, _ctx, { next, number }) {
  body.append(
    h('div', { class: 'card' },
      h('h2', { text: `${number}. Sur ton téléphone` }),
      h('p', { text: 'Ici, tu joues sur le clavier à l\'écran. Plusieurs doigts à la fois pour les accords.' }),
      h('p', { text: 'Ta série et tes XP sont les mêmes que sur l\'ordinateur. Pour jouer sur le GO:KEYS, ouvre l\'appli sur l\'ordinateur.' }),
      h('p', { text: '🔊 Monte le son du téléphone.' })),
    h('button', { class: 'btn primary', onclick: next }, 'Suivant'));
  return null;
}
