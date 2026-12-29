// Écran de mission : leçon, « Joue », « En rythme », « Oreille », résultat.
import { h, clear } from './dom.js';
import { WORLDS, findMission } from '../content/worlds.js';
import { isUnlocked, flatMissions } from '../game/session.js';
import { recordResult, addPractice, recordFeedback, xpOf, levelOf, dateKey } from '../game/progress.js';
import { StepMatcher, waitStars, scoreRhythm, pickRounds } from '../game/scoring.js';
import { pcName, letterName } from '../music/notes.js';
import { createKeyboard } from './keyboard.js';
import { createLane } from './lane.js';
import { audioContext, ensureAudio, device, heardBeat } from '../audio/engine.js';
import { keyTone, playSteps, playLine, soundGroup } from '../audio/synth.js';
import { BeatPlayer } from '../audio/beat.js';
import { createScope } from './scope.js';

const TYPE_ICON = { lesson: '📖', play: '🎹', rhythm: '🥁', ear: '👂', boss: '🎵' };
export const typeIcon = (m) => (m.warmup ? '🔥' : TYPE_ICON[m.type] || '🎹');
const PRAISE = ['Oui !', 'Nickel !', 'Bien !', 'Top !', 'Parfait !', 'Yes !'];
const praise = () => PRAISE[Math.floor(Math.random() * PRAISE.length)];
const GIVE_UP_AFTER = 3;

export function sessionId() {
  let { id } = device.get();
  if (!id) {
    id = Math.random().toString(36).slice(2, 8);
    device.set({ id });
  }
  return `${dateKey()}_${id}`;
}

// Séance du jour : { plan, done: [missionId | 'fun'] } dans kq:seance:<date>.
export function seanceState(dateISO = dateKey()) {
  try {
    const v = JSON.parse(localStorage.getItem(`kq:seance:${dateISO}`));
    if (v && Array.isArray(v.done)) return v;
  } catch { /* rien */ }
  return { plan: null, done: [] };
}

export function saveSeancePlan(plan, dateISO = dateKey()) {
  const st = seanceState(dateISO);
  localStorage.setItem(`kq:seance:${dateISO}`, JSON.stringify({ ...st, plan }));
}

export function markSeance(key, dateISO = dateKey()) {
  if (!key) return;
  const st = seanceState(dateISO);
  if (!st.done.includes(key)) st.done.push(key);
  localStorage.setItem(`kq:seance:${dateISO}`, JSON.stringify(st));
}

const stepLabel = (step) => step.notes.map((n) => `${pcName(n)} (${letterName(n)})`).join(' + ');

export function renderMission(root, ctx, id, params) {
  const m = findMission(id);
  const from = params.get('from');
  const back = () => ctx.go(from === 'seance' ? '#/seance' : '#/carte');
  root.append(h('div', { class: 'topbar' },
    h('button', { class: 'icon-btn', 'aria-label': 'Retour', onclick: back }, '‹'),
    h('h1', null, m ? m.title : 'Mission')));
  if (!m) {
    root.append(h('p', { class: 'muted', text: 'Mission introuvable.' }));
    return null;
  }
  if (m.soon) {
    root.append(h('div', { class: 'card center' },
      h('div', { class: 'big-emoji', text: '🎵' }),
      h('h2', { text: 'Bientôt' }),
      h('p', { text: m.intro }),
      h('button', { class: 'btn primary', onclick: () => ctx.go('#/carte') }, 'Voir la carte')));
    return null;
  }
  const store = ctx.store;
  if (!isUnlocked(store.get(), WORLDS, id)) {
    root.append(h('div', { class: 'card center' },
      h('div', { class: 'big-emoji', text: '🔒' }),
      h('p', { text: "Cette mission s'ouvre quand tu as fini la précédente." }),
      h('button', { class: 'btn primary', onclick: () => ctx.go('#/carte') }, 'Voir la carte')));
    return null;
  }

  const body = h('div', { class: 'mission-body' });
  root.append(body);
  const cleanups = [];
  const scope = createScope();
  cleanups.push(() => scope.close());
  let lastLog = performance.now();
  let resultShown = false;

  const minutesSinceLog = () => {
    const mins = Math.min(20, (performance.now() - lastLog) / 60000);
    lastLog = performance.now();
    return Math.round(mins * 10) / 10;
  };
  cleanups.push(() => {
    const mins = minutesSinceLog();
    if (mins >= 0.3) store.update((p) => addPractice(p, sessionId(), dateKey(), mins, 0));
  });

  function nextTarget() {
    if (from === 'seance') return '#/seance';
    const list = flatMissions(WORLDS);
    const nxt = list[list.findIndex((x) => x.id === id) + 1];
    return nxt && !nxt.soon ? `#/mission/${nxt.id}` : '#/carte';
  }

  function finish({ stars, accuracy = 0, tip = '', onReplay = null }) {
    if (resultShown) return;
    resultShown = true;
    const xpBefore = xpOf(store.get());
    const lvlBefore = levelOf(xpBefore).level;
    const mins = minutesSinceLog();
    store.update((p) => addPractice(recordResult(p, id, { stars, accuracy }), sessionId(), dateKey(), mins, stars >= 1 ? 1 : 0));
    // La séance se coche quelle que soit la porte d'entrée (séance, carte ou suivant).
    if (stars >= 1) markSeance(id);
    const xpAfter = xpOf(store.get());
    const lvl = levelOf(xpAfter).level;
    const titles = ['Presque !', 'Validé !', 'Bien joué !', 'Énorme !'];
    const fb = store.get().feedback[id]?.value;

    const overlay = h('div', { class: 'overlay' });
    const close = () => { overlay.remove(); resultShown = false; };
    const feedbackBtn = (value, label) => h('button', {
      class: fb === value ? 'on' : '',
      onclick: (e) => {
        store.update((p) => recordFeedback(p, id, value));
        e.currentTarget.parentNode.querySelectorAll('button').forEach((b) => b.classList.remove('on'));
        e.currentTarget.classList.add('on');
        ctx.toast("Merci, c'est noté !");
      },
    }, label);
    overlay.append(h('div', { class: 'sheet' },
      h('div', { class: 'stars' }, [0, 1, 2].map((i) => h('span', { class: i < stars ? '' : 'off' }, '★'))),
      h('h2', { text: titles[Math.max(0, Math.min(3, stars))] }),
      h('p', { class: 'tip', text: stars === 0 && !tip ? 'Rejoue-la, ça va venir.' : tip }),
      h('div', { class: 'xp-gain', text: (xpAfter > xpBefore ? `+${xpAfter - xpBefore} XP` : 'Entraînement en plus 💪') + (lvl > lvlBefore ? ` · Niveau ${lvl} !` : '') }),
      h('div', { class: 'stack' },
        stars >= 1 ? h('button', { class: 'btn primary', onclick: () => { overlay.remove(); ctx.go(nextTarget()); } }, 'Suivant ➜') : null,
        h('button', { class: 'btn ghost', onclick: () => { close(); if (onReplay) onReplay(); } }, 'Rejouer')),
      h('div', { class: 'mini-row' }, feedbackBtn('dur', 'Trop dur'), feedbackBtn('facile', 'Trop facile'))));
    document.body.append(overlay);
    cleanups.push(() => overlay.remove());
  }

  // « Je l'ai réussi » : dernier recours, après plusieurs essais.
  const giveUp = h('button', { class: 'btn ghost small give-up', hidden: true, onclick: () => finish({ stars: 1, accuracy: 0, tip: 'Validé. Tu pourras revenir la rejouer quand tu veux.' }) }, "Je l'ai réussi");
  let attempts = 0;
  const countAttempt = () => {
    attempts++;
    if (attempts >= GIVE_UP_AFTER) giveUp.hidden = false;
  };

  const kit = { ctx, m, finish, countAttempt, giveUp, cleanups, scope };
  if (m.type === 'lesson') renderLesson(body, kit);
  else if (m.type === 'play') renderPlay(body, kit);
  else if (m.type === 'rhythm') renderRhythm(body, kit);
  else if (m.type === 'ear') renderEar(body, kit);

  return () => cleanups.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
}

function keyboardDock(body, ctx, cleanups) {
  const dock = h('div', { class: 'kbd-dock' });
  body.append(dock);
  const kb = createKeyboard(dock, { bus: ctx.input.bus });
  cleanups.push(() => kb.destroy());
  return kb;
}

function renderLesson(body, { ctx, m, finish, cleanups }) {
  let i = 0;
  const card = h('div', { class: 'card lesson-card' });
  const pager = h('div', { class: 'pager' });
  const btn = h('button', { class: 'btn primary' });
  const prev = h('button', { class: 'btn ghost small' }, 'Retour');
  body.append(h('p', { class: 'intro', text: m.intro }), card, pager, h('div', { class: 'row' }, prev, btn));
  const show = () => {
    const c = m.cards[i];
    clear(card).append(h('div', { class: 'e', text: c.emoji }), h('div', { class: 'txt', text: c.text }));
    clear(pager).append(...m.cards.map((_, j) => h('i', { class: j === i ? 'on' : '' })));
    btn.textContent = i === m.cards.length - 1 ? "J'ai compris !" : 'Suivant';
    prev.style.visibility = i === 0 ? 'hidden' : '';
  };
  btn.addEventListener('click', () => {
    if (i < m.cards.length - 1) { i++; show(); } else finish({ stars: 3, accuracy: 1, tip: 'Leçon terminée. À toi de jouer !', onReplay: () => { i = 0; show(); } });
  });
  prev.addEventListener('click', () => { if (i > 0) { i--; show(); } });
  show();
  keyboardDock(body, ctx, cleanups);
}

function renderPlay(body, { ctx, m, finish, countAttempt, giveUp, cleanups, scope }) {
  let matcher = new StepMatcher(m.steps);
  let missRun = 0;
  const counter = h('div', { class: 'muted small center' });
  const target = h('div', { class: 'target' });
  const fb = h('div', { class: 'feedback info', text: 'À toi !' });
  const listen = h('button', { class: 'btn small' }, '🔊 Écouter');
  const restart = h('button', { class: 'btn small ghost' }, '↺ Recommencer');
  body.append(h('p', { class: 'intro', text: m.intro }), counter, target, fb, h('div', { class: 'row' }, listen, restart), giveUp);
  const kb = keyboardDock(body, ctx, cleanups);

  const show = () => {
    if (matcher.done) return;
    const step = m.steps[matcher.index];
    counter.textContent = `Étape ${matcher.index + 1} sur ${m.steps.length}`;
    target.textContent = stepLabel(step);
    // « Trouve » : les touches ne s'allument qu'après deux essais, et à toutes les octaves.
    if (!m.find) kb.mark(step.notes);
    else if (missRun >= 2) kb.mark(step.notes.flatMap((n) => [-36, -24, -12, 0, 12, 24, 36].map((d) => n + d)));
    else kb.clearMarks();
  };
  const onResult = (res, midi) => {
    if (res.result === 'ok') {
      kb.flash(midi, 'ok');
      fb.className = 'feedback ok';
      fb.textContent = praise();
      missRun = 0;
      if (matcher.done) {
        kb.clearMarks();
        const errors = matcher.errors;
        const stars = waitStars(errors, m.steps.length);
        finish({
          stars,
          accuracy: m.steps.length / (m.steps.length + errors),
          tip: errors === 0 ? 'Sans une seule fausse note !' : stars === 3 ? 'Très propre !' : 'Rejoue-la pour viser 3 étoiles.',
          onReplay: reset,
        });
      } else show();
    } else if (res.result === 'miss') {
      kb.flash(midi, 'miss');
      fb.className = 'feedback miss';
      fb.textContent = res.hint;
      missRun++;
      if (missRun % 3 === 0) countAttempt();
      show();
    }
  };
  const off = ctx.input.bus.on((ev) => {
    if (ev.type === 'on') onResult(matcher.noteOn(ev.midi, ctx.input.bus.held()), ev.midi);
    else if (ev.type === 'off') onResult(matcher.noteOff(ev.midi, ctx.input.bus.held()), ev.midi);
  });
  cleanups.push(off);
  function reset() {
    matcher = new StepMatcher(m.steps);
    missRun = 0;
    fb.className = 'feedback info';
    fb.textContent = 'À toi !';
    show();
  }
  const voice = soundGroup();
  cleanups.push(() => voice.stop());
  listen.addEventListener('click', async () => {
    const c = await ensureAudio();
    if (!scope.alive) return;
    playSteps(m.steps.slice(matcher.done ? 0 : matcher.index), 80, c.currentTime + 0.1, voice.fresh());
  });
  restart.addEventListener('click', () => { countAttempt(); reset(); });
  show();
}

function renderRhythm(body, { ctx, m, finish, countAttempt, giveUp, cleanups, scope }) {
  const done = (ctx.store.get().missions[m.id]?.stars || 0) >= 1;
  let ratio = done ? 1 : m.tempos[0];
  const beat = new BeatPlayer();
  const voice = soundGroup();
  let raf = 0;
  let offBus = () => {};
  const totalBeats = Math.ceil(Math.max(...m.notes.map((n) => n.t + n.d)) / 4) * 4;
  const tempos = h('div', { class: 'tempos' });
  const fb = h('div', { class: 'feedback info', text: 'Écoute, puis joue sur le beat.' });
  const listenBtn = h('button', { class: 'btn small' }, '🔊 Écouter');
  const playBtn = h('button', { class: 'btn primary' }, '▶ Jouer');
  const laneBox = h('div');
  body.append(h('p', { class: 'intro', text: m.intro }), tempos, laneBox, fb, h('div', { class: 'row' }, listenBtn, playBtn), giveUp);
  const lane = createLane(laneBox, m.notes, { beats: totalBeats });
  const kb = keyboardDock(body, ctx, cleanups);

  const renderTempos = () => {
    clear(tempos).append(...m.tempos.map((r) => h('button', {
      class: r === ratio ? 'on' : '',
      onclick: () => { if (!beat.running) { ratio = r; renderTempos(); } },
    }, `${Math.round(m.bpm * r)} bpm`)));
  };
  renderTempos();

  const stop = () => {
    beat.stop();
    voice.stop();
    cancelAnimationFrame(raf);
    offBus();
    offBus = () => {};
    kb.clearMarks();
    listenBtn.disabled = false;
    playBtn.disabled = false;
  };
  cleanups.push(stop);

  const noteAt = (b) => m.notes.find((n) => b >= n.t && b < n.t + n.d);

  // mode 'listen' : l'appli joue la ligne ; mode 'play' : Noah joue, l'appli juge.
  async function run(mode) {
    stop();
    await ensureAudio();
    if (!scope.alive) return; // écran quitté pendant que le son se réveillait
    lane.reset();
    listenBtn.disabled = true;
    playBtn.disabled = true;
    const bpm = m.bpm * ratio;
    const spb = 60 / bpm;
    const events = [];
    const first = beat.start(bpm, {
      pattern: m.beat,
      countIn: 1,
      onBeat: (b) => {
        if (b < 0) {
          fb.className = 'feedback count-in';
          fb.textContent = String(b + 5);
          return;
        }
        if (b === 0) {
          fb.className = 'feedback info';
          fb.textContent = mode === 'play' ? 'À toi !' : 'Écoute…';
        }
        const n = noteAt(b);
        if (n) kb.mark([n.m]); else kb.clearMarks();
      },
    });
    if (mode === 'listen') playLine(m.notes, bpm, first, voice.fresh());
    else {
      offBus = ctx.input.bus.on((ev) => {
        if (ev.type === 'on') events.push({ timeMs: ev.timeMs - first * 1000, midi: ev.midi });
      });
    }
    const ac = audioContext();
    const frame = () => {
      const b = heardBeat(ac.currentTime, first, spb);
      lane.setCursor(b);
      if (b >= totalBeats + 0.4) {
        stop();
        if (mode === 'play') judge(events);
        else {
          fb.className = 'feedback info';
          fb.textContent = 'À toi de jouer !';
        }
        return;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  }

  function judge(events) {
    const r = scoreRhythm(m.notes, events, { bpm: m.bpm, tempoRatio: ratio, slowest: ratio === Math.min(...m.tempos) });
    r.perNote.forEach((p, i) => lane.mark(i, p.status));
    countAttempt();
    fb.className = r.stars >= 1 ? 'feedback ok' : 'feedback info';
    fb.textContent = r.tip;
    finish({
      stars: r.stars,
      accuracy: r.accuracy,
      tip: r.tip,
      onReplay: () => {
        const i = m.tempos.indexOf(ratio);
        if (r.stars >= 2 && i < m.tempos.length - 1) { ratio = m.tempos[i + 1]; renderTempos(); }
        lane.reset();
      },
    });
  }

  listenBtn.addEventListener('click', () => run('listen'));
  playBtn.addEventListener('click', () => run('play'));
}

function renderEar(body, { ctx, m, finish, countAttempt, giveUp, cleanups, scope }) {
  let rounds = pickRounds(m.pool, m.rounds);
  let round = 0;
  let errors = 0;
  let roundMisses = 0;
  let matcher = null;
  let waiting = false;
  const counter = h('div', { class: 'muted small center' });
  const fb = h('div', { class: 'feedback info' });
  const replay = h('button', { class: 'btn cyan' }, '🔊 Réécouter');
  body.append(
    h('p', { class: 'intro', text: m.intro }),
    h('div', { class: 'pool' }, m.pool.map((n) => h('span', { class: 'chip', text: `${pcName(n)} (${letterName(n)})` }))),
    counter, fb, replay, giveUp);
  const kb = keyboardDock(body, ctx, cleanups);

  const voice = soundGroup();
  cleanups.push(() => voice.stop());
  const playTarget = async () => {
    const c = await ensureAudio();
    if (!scope.alive) return;
    keyTone(rounds[round], c.currentTime + 0.05, 0.9, 100, voice.fresh());
  };
  const startRound = () => {
    matcher = new StepMatcher([{ notes: [rounds[round]] }]);
    roundMisses = 0;
    waiting = false;
    kb.clearMarks();
    counter.textContent = `Note ${round + 1} sur ${rounds.length}`;
    fb.className = 'feedback info';
    fb.textContent = 'Écoute…';
    playTarget();
  };
  const off = ctx.input.bus.on((ev) => {
    if (ev.type !== 'on' || waiting || !matcher) return;
    const res = matcher.noteOn(ev.midi, ctx.input.bus.held());
    if (res.result === 'ok') {
      kb.flash(ev.midi, 'ok');
      fb.className = 'feedback ok';
      fb.textContent = `${praise()} C'était ${pcName(rounds[round])}.`;
      waiting = true;
      scope.later(() => {
        round++;
        if (round < rounds.length) startRound();
        else {
          const stars = waitStars(errors, rounds.length);
          finish({
            stars,
            accuracy: rounds.length / (rounds.length + errors),
            tip: errors === 0 ? 'Quelle oreille !' : 'Ton oreille progresse à chaque essai.',
            onReplay: () => { rounds = pickRounds(m.pool, m.rounds); round = 0; errors = 0; startRound(); },
          });
        }
      }, 900);
    } else if (res.result === 'miss') {
      kb.flash(ev.midi, 'miss');
      errors++;
      roundMisses++;
      if (roundMisses % 3 === 0) countAttempt();
      fb.className = 'feedback miss';
      if (roundMisses >= 2) {
        kb.mark([rounds[round]]);
        fb.textContent = `C'est ${pcName(rounds[round])}, la touche qui brille.`;
      } else {
        fb.textContent = 'Pas encore. Réécoute et réessaie.';
        scope.later(playTarget, 500);
      }
    }
  });
  cleanups.push(off);
  replay.addEventListener('click', playTarget);
  startRound();
}
