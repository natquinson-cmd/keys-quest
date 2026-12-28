// Sauvegarde : d'abord sur l'appareil, puis fusion avec Firebase (jamais de perte).
import { emptyProgress, normalize, mergeProgress, progressEquals } from '../game/progress.js';

// Même projet Firebase que MathQuest et le dashboard (configuration publique côté client).
const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyA2QeMTVgKgHaeyGYXcs-AXpi1rO7GikIo',
  authDomain: 'portfolio-dashboard-f0c69.firebaseapp.com',
  databaseURL: 'https://portfolio-dashboard-f0c69-default-rtdb.firebaseio.com',
  projectId: 'portfolio-dashboard-f0c69',
};
const ROOT = 'keysquest';

export function playerIdOf(name) {
  const id = String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return id || 'joueur';
}

function firebaseDb() {
  const fb = window.firebase;
  if (!fb || !fb.database) return null;
  const app = fb.apps && fb.apps.length ? fb.app() : fb.initializeApp(FIREBASE_CONFIG);
  return fb.database(app);
}

export function createStore(name) {
  const playerId = playerIdOf(name);
  const key = `kq:progress:${playerId}`;
  let data = null;
  try { data = JSON.parse(localStorage.getItem(key)); } catch { data = null; }
  data = data ? normalize(data) : emptyProgress(name);
  if (!data.player) data.player = name;

  const listeners = new Set();
  let status = 'local';
  let ref = null;
  let db = null;
  let pushing = false;
  let again = false;

  const save = () => {
    try { localStorage.setItem(key, JSON.stringify(data)); } catch { /* stockage plein */ }
  };
  const emit = () => listeners.forEach((cb) => { try { cb(data); } catch (e) { console.error(e); } });

  function push() {
    if (!ref) return;
    if (pushing) { again = true; return; }
    pushing = true;
    status = 'syncing';
    ref.transaction((remote) => mergeProgress(remote, data))
      .then(() => { status = 'synced'; })
      .catch(() => { status = 'local'; })
      .finally(() => {
        pushing = false;
        if (again) { again = false; push(); }
      });
  }

  function connect() {
    if (ref) return;
    try {
      db = firebaseDb();
      if (!db) return;
      ref = db.ref(`${ROOT}/joueurs/${playerId}`);
      ref.on('value', (snap) => {
        const remote = snap.val();
        const merged = mergeProgress(data, remote);
        const changed = !progressEquals(merged, data);
        data = merged;
        save();
        status = 'synced';
        if (changed) emit();
        if (!remote || !progressEquals(remote, merged)) push();
      }, () => { status = 'local'; ref = null; });
    } catch {
      status = 'local';
      ref = null;
    }
  }

  if (window.firebase) connect();
  else window.addEventListener('load', connect, { once: true });
  window.addEventListener('online', () => { if (!ref) connect(); else push(); });

  return {
    playerId,
    name,
    get: () => data,
    update(fn) {
      data = normalize(fn(data));
      save();
      emit();
      push();
    },
    onChange(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    status: () => status,
    sendDiagnostic(payload) {
      try {
        if (!db) return false;
        db.ref(`${ROOT}/diagnostics`).push({ ...payload, player: playerId, at: Date.now() });
        return true;
      } catch {
        return false;
      }
    },
  };
}
