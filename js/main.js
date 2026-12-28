// Démarrage et navigation.
import { createStore, playerIdOf } from './sync/store.js';
import { home, carte, seance, reglages, jamScreen } from './ui/screens.js';
import { onboarding } from './ui/onboarding.js';
import { renderSetup } from './ui/setup.js';
import { renderMission } from './ui/mission.js';
import { appInput } from './app-input.js';

const VERSION = 'V1a-1 (28/12/2026)';
const app = document.getElementById('app');
const toastEl = document.getElementById('toast');
let cleanup = null;
let toastTimer = null;

const ctx = {
  store: null,
  version: VERSION,
  input: appInput(),
  go(path) {
    if (location.hash === path) route();
    else location.hash = path;
  },
  toast(msg, ms = 2400) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms);
  },
  setPlayer(name) {
    if (name) {
      localStorage.setItem('kq:player', name);
      ctx.store = createStore(name);
    } else {
      localStorage.removeItem('kq:player');
      ctx.store = null;
      ctx.go('#/');
    }
  },
};

function route() {
  if (cleanup) {
    try { cleanup(); } catch (e) { console.error(e); }
    cleanup = null;
  }
  document.querySelectorAll('.overlay').forEach((o) => o.remove());
  app.textContent = '';
  window.scrollTo(0, 0);
  const player = localStorage.getItem('kq:player');
  if (!player) {
    cleanup = onboarding(app, ctx);
    return;
  }
  if (!ctx.store || ctx.store.playerId !== playerIdOf(player)) ctx.store = createStore(player);
  const [path, query] = location.hash.replace(/^#/, '').split('?');
  const parts = path.split('/').filter(Boolean);
  const params = new URLSearchParams(query || '');
  const screens = {
    carte: () => carte(app, ctx),
    seance: () => seance(app, ctx),
    mission: () => renderMission(app, ctx, parts[1], params),
    jam: () => jamScreen(app, ctx, params),
    reglages: () => (parts[1] === 'branchement' ? renderSetup(app, ctx, params) : reglages(app, ctx)),
  };
  const fn = screens[parts[0]];
  cleanup = fn ? fn(app) : home(app, ctx);
}

window.addEventListener('hashchange', route);
route();

// Mise à jour de l'appli installée.
const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
if ('serviceWorker' in navigator && location.protocol !== 'file:' && !isLocal) {
  navigator.serviceWorker.register('sw.js').then((reg) => {
    const banner = document.getElementById('update');
    const offer = (worker) => {
      banner.hidden = false;
      document.getElementById('update-btn').onclick = () => worker.postMessage('skip-waiting');
    };
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w);
      });
    });
    setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
  }).catch(() => {});
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return;
    reloading = true;
    location.reload();
  });
}
