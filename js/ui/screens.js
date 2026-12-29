// Écrans : accueil, carte, séance du jour, jam, réglages (avec diagnostic).
import { h, clear, starsText } from './dom.js';
import { WORLDS, TEASERS, findMission } from '../content/worlds.js';
import { xpOf, levelOf, streakOf, dateKey, addPractice } from '../game/progress.js';
import { nextMission, isUnlocked, dailyPlan, planStatus } from '../game/session.js';
import { typeIcon, seanceState, saveSeancePlan, markSeance, sessionId } from './mission.js';
import { createKeyboard } from './keyboard.js';
import { midiText } from './setup.js';
import { KEYMAP, OCTAVE_DOWN, OCTAVE_UP } from '../input/qwerty.js';
import { pcName } from '../music/notes.js';
import { BeatPlayer } from '../audio/beat.js';
import { audioContext, ensureAudio, latencyMs, device } from '../audio/engine.js';

const KIND_LABEL = { warmup: 'Échauffement', main: 'Mission du moment', main2: 'Mission suivante', review: 'Révision', fun: 'Moment jam' };

const topbar = (ctx, title, backTo = '#/') => h('div', { class: 'topbar' },
  h('button', { class: 'icon-btn', 'aria-label': 'Retour', onclick: () => ctx.go(backTo) }, '‹'),
  h('h1', { text: title }));

const syncText = (ctx) => (ctx.store.status() === 'synced' ? '☁️ Sauvegardé sur tous tes appareils' : '📱 Sauvegardé sur cet appareil');

function midiChip(ctx) {
  const chip = h('button', { class: 'chip kbd-chip', onclick: () => ctx.go('#/reglages/branchement') });
  const render = (status) => {
    const on = status === 'connected';
    chip.classList.toggle('on', on);
    chip.textContent = on ? '🎹 Clavier branché' : "🎹 Clavier à l'écran";
  };
  render(ctx.input.midiStatus());
  return { chip, off: ctx.input.onMidiStatus(render) };
}

function todayPlan(ctx) {
  const p = ctx.store.get();
  const st = seanceState();
  const plan = dailyPlan(p, WORLDS, dateKey(), st.plan);
  if (plan !== st.plan) saveSeancePlan(plan);
  return planStatus(plan, p, WORLDS, new Set(st.done));
}

function worldPath(p, world) {
  const next = nextMission(p, WORLDS);
  const missions = world.levels.flatMap((l) => l.missions);
  const out = [];
  missions.forEach((m, i) => {
    const done = (p.missions[m.id]?.stars || 0) >= 1;
    if (i > 0) out.push(h('span', { class: 'seg' + (done ? ' done' : '') }));
    if (m.type === 'boss') out.push(h('span', { class: 'dot boss', title: m.soon ? 'bientôt' : m.title, text: '🎵' }));
    else out.push(h('span', { class: 'dot' + (done ? ' done' : m.id === next ? ' current' : ''), text: done ? '✓' : '' }));
  });
  return h('div', { class: 'path' }, out);
}

function dockKeyboard(root, ctx) {
  const dock = h('div', { class: 'kbd-dock' });
  root.append(dock);
  return createKeyboard(dock, { bus: ctx.input.bus });
}

export function home(root, ctx) {
  const content = h('div');
  root.append(content);
  const kb = dockKeyboard(root, ctx);
  const { chip, off: offChip } = midiChip(ctx);
  const render = () => {
    clear(content);
    const p = ctx.store.get();
    const xp = xpOf(p);
    const lvl = levelOf(xp);
    const streak = streakOf(p, dateKey());
    const status = todayPlan(ctx);
    const left = status.items.filter((i) => !i.done).length;
    const world = WORLDS[0];
    content.append(
      h('div', { class: 'topbar' },
        h('h1', { class: 'brand', text: 'KEYS QUEST' }),
        h('button', { class: 'icon-btn', 'aria-label': 'Réglages', onclick: () => ctx.go('#/reglages') }, '⚙️')),
      h('div', { class: 'stats' },
        h('span', { class: 'chip flame', text: `🔥 ${streak} j` }),
        h('span', { class: 'chip xp', text: `⚡ ${xp} XP` }),
        h('span', { class: 'chip', text: `Niveau ${lvl.level}` }),
        chip),
      h('div', { class: 'level-meter' }, h('i', { style: { width: `${Math.round((lvl.into / lvl.next) * 100)}%` } })),
      h('div', { class: 'home-grid' },
        h('div', null,
          h('button', { class: 'hero', onclick: () => ctx.go('#/seance') },
            h('span', { class: 'big', text: status.allDone ? '✅ SÉANCE FAITE' : '▶ SÉANCE DU JOUR' }),
            h('span', { class: 'sub', text: status.allDone ? 'Bravo ! Rejoue ce que tu veux.' : `${left} étape${left > 1 ? 's' : ''} · 10 min environ` })),
          h('button', { class: 'card world-card', onclick: () => ctx.go('#/carte') },
            h('div', { class: 'muted small', text: 'Monde 0' }),
            h('h2', { text: `${world.emoji} ${world.title}` }),
            h('p', { text: world.subtitle }),
            worldPath(p, world))),
        h('div', null,
          h('div', { class: 'grid2' },
            h('button', { class: 'tool', onclick: () => ctx.go('#/jam') }, h('span', { class: 'e', text: '🎶' }), 'Jam'),
            h('button', { class: 'tool', onclick: () => ctx.go('#/carte') }, h('span', { class: 'e', text: '🗺️' }), 'La carte')),
          h('div', { class: 'card teaser-card' },
            h('h2', { text: '🎛️ Studio' }),
            h('p', { text: 'Ton premier beat arrive bientôt : batterie, basse, et ton morceau à partager.' })))),
      h('p', { class: 'muted small center', text: syncText(ctx) }));
  };
  render();
  const offStore = ctx.store.onChange(render);
  return () => { offStore(); offChip(); kb.destroy(); };
}

export function carte(root, ctx) {
  const render = () => {
    clear(root);
    const p = ctx.store.get();
    const next = nextMission(p, WORLDS);
    root.append(topbar(ctx, 'La carte'));
    for (const w of WORLDS) {
      const sec = h('section', { class: 'world' }, h('div', { class: 'world-head' },
        h('span', { class: 'e', text: w.emoji }),
        h('div', null, h('h2', { text: w.title }), h('div', { class: 'muted small', text: w.subtitle }))));
      for (const l of w.levels) {
        sec.append(h('div', { class: 'level-title', text: l.title }));
        for (const m of l.missions) {
          const st = p.missions[m.id]?.stars || 0;
          const open = isUnlocked(p, WORLDS, m.id);
          const msg = m.soon ? 'Le boss arrive avec le studio, très bientôt.' : 'Termine la mission précédente pour ouvrir celle-ci.';
          sec.append(h('button', {
            class: 'mission' + (open ? '' : ' locked') + (m.id === next ? ' next' : ''),
            onclick: () => (open ? ctx.go(`#/mission/${m.id}`) : ctx.toast(msg)),
          },
          h('span', { class: 'ico', text: m.soon ? '🎵' : open ? typeIcon(m) : '🔒' }),
          h('span', { class: 't', text: m.title }),
          m.soon ? h('span', { class: 'soon', text: 'bientôt' }) : st ? h('span', { class: 's', text: starsText(st) }) : null));
        }
      }
      root.append(sec);
    }
    for (const t of TEASERS) {
      root.append(h('section', { class: 'world teaser' }, h('div', { class: 'world-head' },
        h('span', { class: 'e', text: t.emoji }),
        h('div', null, h('h2', { text: t.title }), h('div', { class: 'muted small', text: `${t.subtitle} · bientôt` })))));
    }
  };
  render();
  return ctx.store.onChange(render);
}

export function seance(root, ctx) {
  const render = () => {
    clear(root);
    const status = todayPlan(ctx);
    root.append(topbar(ctx, 'Séance du jour'));
    if (status.allDone) {
      root.append(h('div', { class: 'card center' },
        h('div', { class: 'big-emoji', text: '🎉' }),
        h('h2', { text: 'Séance terminée !' }),
        h('p', { text: 'Reviens demain pour garder ta série 🔥. Tu peux rejouer ce que tu veux en attendant.' })));
    } else {
      root.append(h('p', { class: 'intro muted', text: 'Quelques étapes courtes, dans l\'ordre.' }));
    }
    if (!status.items.some((i) => i.kind === 'main')) {
      root.append(h('div', { class: 'banner info', text: 'Tu as fini tout le Monde 0 disponible. Le studio et ton premier beat arrivent très bientôt !' }));
    }
    for (const it of status.items) {
      const m = it.missionId ? findMission(it.missionId) : null;
      root.append(h('button', {
        class: 'session-item' + (it.done ? ' done' : '') + (it.locked ? ' locked' : ''),
        onclick: () => {
          if (it.locked) { ctx.toast("Fais d'abord la mission du moment."); return; }
          ctx.go(m ? `#/mission/${m.id}?from=seance` : '#/jam?from=seance');
        },
      },
      h('span', { class: 'ico', text: m ? typeIcon(m) : '🎶' }),
      h('span', null, h('div', { class: 'k', text: KIND_LABEL[it.kind] }), h('div', { class: 't', text: m ? m.title : 'Joue librement sur le beat' })),
      h('span', { class: 'chk', text: it.done ? '✅' : it.locked ? '🔒' : '›' })));
    }
  };
  render();
  return ctx.store.onChange(render);
}

export function jamScreen(root, ctx, params) {
  const fromSeance = params.get('from') === 'seance';
  root.append(topbar(ctx, 'Jam', fromSeance ? '#/seance' : '#/'));
  const beat = new BeatPlayer();
  let bpm = 90;
  let playedMs = 0;
  let since = 0;
  let validated = false;
  const bpmLabel = h('div', { class: 'bpm', text: String(bpm) });
  const slider = h('input', { type: 'range', min: '70', max: '110', value: String(bpm), 'aria-label': 'Tempo' });
  const toggle = h('button', { class: 'btn primary' }, '▶ Lancer le beat');
  const dots = h('div', { class: 'beats' }, [0, 1, 2, 3].map(() => h('i')));
  root.append(
    h('p', { class: 'intro muted', text: 'Joue ce que tu veux sur le beat. Pas de note, pas de jugement.' }),
    bpmLabel, h('div', { class: 'muted center small', text: 'bpm' }), slider, dots, toggle);
  const kb = dockKeyboard(root, ctx);

  const check = () => {
    if (!since) return;
    playedMs += performance.now() - since;
    since = beat.running ? performance.now() : 0;
    if (fromSeance && !validated && playedMs >= 45000) {
      validated = true;
      markSeance('fun');
      ctx.toast('Moment jam validé ✅');
    }
  };
  const timer = setInterval(check, 1000);
  slider.addEventListener('input', () => {
    bpm = Number(slider.value);
    bpmLabel.textContent = String(bpm);
    beat.setBpm(bpm);
  });
  toggle.addEventListener('click', async () => {
    if (beat.running) {
      check();
      beat.stop();
      since = 0;
      toggle.textContent = '▶ Lancer le beat';
      dots.querySelectorAll('i').forEach((d) => d.classList.remove('on'));
      return;
    }
    await ensureAudio();
    beat.start(bpm, {
      pattern: 'pop',
      countIn: 0,
      onBeat: (b) => dots.querySelectorAll('i').forEach((d, i) => d.classList.toggle('on', i === ((b % 4) + 4) % 4)),
    });
    since = performance.now();
    toggle.textContent = '■ Arrêter';
  });
  const opened = performance.now();
  return () => {
    check();
    clearInterval(timer);
    beat.stop();
    kb.destroy();
    const mins = Math.min(30, (performance.now() - opened) / 60000);
    if (mins >= 0.3) ctx.store.update((p) => addPractice(p, sessionId(), dateKey(), Math.round(mins * 10) / 10, 0));
  };
}

const AZERTY = { KeyA: 'Q', KeyW: 'Z', KeyS: 'S', KeyE: 'E', KeyD: 'D', KeyF: 'F', KeyT: 'T', KeyG: 'G', KeyY: 'Y', KeyH: 'H', KeyU: 'U', KeyJ: 'J', KeyK: 'K', KeyZ: 'W', KeyX: 'X' };

async function keyLabels() {
  try {
    const map = await navigator.keyboard.getLayoutMap();
    const out = {};
    for (const code of Object.keys(AZERTY)) out[code] = (map.get(code) || AZERTY[code]).toUpperCase();
    return out;
  } catch {
    return AZERTY;
  }
}

export function reglages(root, ctx) {
  root.append(topbar(ctx, 'Réglages'));
  const input = ctx.input;
  root.append(
    h('div', { class: 'card' },
      h('div', { class: 'kv' }, h('span', { text: 'Joueur' }), h('b', { text: ctx.store.name })),
      h('div', { class: 'kv' }, h('span', { text: 'Sauvegarde' }), h('b', { text: syncText(ctx) }))),
    h('div', { class: 'stack' },
      h('button', { class: 'btn primary', onclick: () => ctx.go('#/reglages/branchement') }, '🔌 Refaire le branchement'),
      h('button', { class: 'btn ghost small', onclick: () => { if (confirm('Changer de joueur sur cet appareil ?')) ctx.setPlayer(null); } }, 'Changer de joueur')));

  const keysCard = h('div', { class: 'card' }, h('h2', { text: '⌨️ Le clavier de l\'ordinateur' }), h('p', { text: 'Sans le GO:KEYS, joue avec ces touches :' }));
  const keysRow = h('div', { class: 'keymap' });
  keysCard.append(keysRow);
  keyLabels().then((labels) => {
    for (const [code, semi] of Object.entries(KEYMAP)) {
      keysRow.append(h('span', { class: 'keycap' + ([1, 3, 6, 8, 10].includes(semi) ? ' black' : '') }, h('b', { text: labels[code] }), h('small', { text: pcName(60 + semi) })));
    }
    keysCard.append(h('p', { class: 'small muted', text: `${labels[OCTAVE_DOWN]} et ${labels[OCTAVE_UP]} : une octave plus bas ou plus haut.` }));
  });
  root.append(keysCard);

  const diag = h('div', { class: 'diag' });
  const sendBtn = h('button', { class: 'btn small' }, 'Envoyer un rapport');
  const diagCard = h('details', { class: 'card' }, h('summary', { text: '🔧 Diagnostic' }), diag, sendBtn);
  root.append(diagCard, h('p', { class: 'muted small center', text: `Keys Quest ${ctx.version}` }));

  const snapshot = () => {
    let ac = null;
    try { ac = audioContext(); } catch { /* rien */ }
    return {
      version: ctx.version,
      midiStatus: input.midiStatus(),
      midiInputs: input.inputNames(),
      lastMidi: input.lastMessages().map((x) => x.bytes),
      midiSystemMessages: input.systemMessages(),
      latencyMs: latencyMs(),
      calibratedAt: device.get().calibratedAt || null,
      outputLatencyMs: ac ? Math.round((ac.outputLatency || 0) * 1000) : null,
      baseLatencyMs: ac ? Math.round((ac.baseLatency || 0) * 1000) : null,
      audioState: ac ? ac.state : 'absent',
      sync: ctx.store.status(),
      userAgent: navigator.userAgent,
    };
  };
  const renderDiag = () => {
    const d = snapshot();
    const line = (k, v) => h('div', { class: 'kv' }, h('span', { text: k }), h('b', { text: String(v) }));
    clear(diag).append(
      line('Clavier MIDI', d.midiStatus === 'idle' ? 'pas encore autorisé' : midiText(d.midiStatus, d.midiInputs)),
      line('Entrées', d.midiInputs.join(', ') || 'aucune'),
      line('Retard utilisé', `${d.latencyMs} ms${d.calibratedAt ? ' (calibré)' : ' (estimé)'}`),
      line('Sortie audio', `${d.outputLatencyMs} ms (base ${d.baseLatencyMs} ms)`),
      line('Audio', d.audioState),
      line('Sauvegarde', d.sync),
      line('Messages horloge et présence', d.midiSystemMessages),
      line('Version', d.version),
      h('div', { class: 'small muted', text: 'Derniers messages MIDI :' }),
      h('pre', { class: 'midi-log', text: d.lastMidi.length ? d.lastMidi.join('\n') : '(aucun)' }));
  };
  renderDiag();
  const offBus = input.bus.on(() => { if (diagCard.open) renderDiag(); });
  const offStatus = input.onMidiStatus(renderDiag);
  diagCard.addEventListener('toggle', renderDiag);
  sendBtn.addEventListener('click', async () => {
    sendBtn.disabled = true;
    sendBtn.textContent = 'Envoi…';
    const sent = await ctx.store.sendDiagnostic(snapshot());
    sendBtn.textContent = sent ? 'Envoyé, merci !' : 'Pas envoyé, réessaie plus tard';
    sendBtn.disabled = sent;
  });
  return () => { offBus(); offStatus(); };
}
