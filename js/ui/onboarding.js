// Premier lancement : « Qui joue ? », puis l'assistant de branchement (ou, sur téléphone,
// une courte présentation et le calibrage du rythme).
import { h } from './dom.js';
import { midiSupported } from '../app-input.js';

export function onboarding(root, ctx) {
  const input = h('input', { class: 'field', placeholder: 'Ton prénom', maxlength: '30', autocomplete: 'given-name', 'aria-label': 'Ton prénom' });
  const start = () => {
    const name = input.value.trim();
    if (!name) {
      ctx.toast('Écris ton prénom pour commencer');
      input.focus();
      return;
    }
    ctx.setPlayer(name);
    ctx.go(midiSupported() ? '#/reglages/branchement?first=1' : '#/reglages/branchement?first=1&phone=1');
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') start(); });
  root.append(
    h('div', { class: 'onboard' },
      h('h1', { class: 'brand', text: 'KEYS QUEST' }),
      h('div', { class: 'big-emoji', text: '🎹' }),
      h('h2', { class: 'center', text: 'Qui joue ?' }),
      h('p', { class: 'muted center', text: 'Ton prénom, une seule fois sur cet appareil. Il garde ta progression sur tous tes appareils.' }),
      input,
      h('div', { style: { height: '12px' } }),
      h('button', { class: 'btn primary', onclick: start }, "C'est parti")));
  setTimeout(() => input.focus(), 50);
  return null;
}
