// Modèle de progression (copié de Riff Quest). XP et série sont calculés, jamais stockés :
// fusionner deux appareils revient à une union / un maximum.

export function dateKey(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// La base Firebase est ouverte : tout ce qui en vient est borné, pour qu'une valeur abîmée
// ou malveillante ne puisse ni casser l'affichage ni bloquer l'appli.
const num = (v, lo, hi) => {
  const n = typeof v === 'number' ? v : Number.NaN;
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo;
};
const day = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const text = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');

function normMission(m) {
  m = m && typeof m === 'object' ? m : {};
  return {
    stars: Math.round(num(m.stars, 0, 3)),
    best: num(m.best, 0, 1),
    attempts: Math.round(num(m.attempts, 0, 100000)),
    first: day(m.first),
    last: day(m.last),
  };
}

function normSession(s) {
  s = s && typeof s === 'object' ? s : {};
  return { date: day(s.date) || '', minutes: num(s.minutes, 0, 1440), missions: Math.round(num(s.missions, 0, 1000)) };
}

function mapValues(obj, fn) {
  const out = {};
  for (const k of Object.keys(obj || {})) out[k] = fn(obj[k]);
  return out;
}

export function normalize(p) {
  p = p || {};
  return {
    v: 1,
    player: text(p.player, 40),
    missions: mapValues(p.missions, normMission),
    sessions: mapValues(p.sessions, normSession),
    feedback: mapValues(p.feedback, (f) => ({ value: text(f && f.value, 20), at: num(f && f.at, 0, 8.64e15) })),
    createdAt: num(p.createdAt, 0, 8.64e15) || null,
  };
}

export function emptyProgress(player) {
  return normalize({ player, createdAt: Date.now() });
}

export function recordResult(p, id, { stars, accuracy = 0 }, now = new Date()) {
  const n = normalize(p);
  const m = normMission(n.missions[id]);
  const today = dateKey(now);
  n.missions[id] = {
    stars: Math.max(m.stars, stars || 0),
    best: Math.max(m.best, accuracy || 0),
    attempts: m.attempts + 1,
    first: m.first || today,
    last: today,
  };
  return n;
}

export function addPractice(p, sessionId, dateISO, minutes, missionsDone = 0) {
  const n = normalize(p);
  const s = normSession(n.sessions[sessionId] || { date: dateISO });
  n.sessions[sessionId] = { date: s.date || dateISO, minutes: s.minutes + minutes, missions: s.missions + missionsDone };
  return n;
}

export function recordFeedback(p, id, value, now = new Date()) {
  const n = normalize(p);
  n.feedback[id] = { value, at: now.getTime() };
  return n;
}

export function xpOf(p) {
  const n = normalize(p);
  let xp = 0;
  for (const m of Object.values(n.missions)) if (m.stars >= 1) xp += 20 + 15 * m.stars;
  for (const s of Object.values(n.sessions)) xp += Math.floor(s.minutes) + 5;
  return xp;
}

export function levelOf(xp) {
  xp = num(xp, 0, 1e7); // environ 630 niveaux au plus : la boucle reste courte
  let level = 1;
  let start = 0;
  let step = 100;
  while (xp >= start + step) {
    start += step;
    step += 50;
    level++;
  }
  return { level, into: xp - start, next: step };
}

function prevDay(iso) {
  return new Date(Date.parse(iso + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10);
}

export function isoWeekKey(iso) {
  const d = new Date(iso + 'T00:00:00Z');
  const dayNum = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - dayNum + 3);
  const year = d.getUTCFullYear();
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const week = 1 + Math.round((d - jan4) / 86400000 / 7 - ((((jan4.getUTCDay() + 6) % 7) - 3) / 7));
  return `${year}-W${week}`;
}

export function practiceDates(p) {
  const n = normalize(p);
  const set = new Set();
  for (const s of Object.values(n.sessions)) if (s.date && (s.minutes > 0 || s.missions > 0)) set.add(s.date);
  return set;
}

// Jours consécutifs jusqu'à aujourd'hui (ou hier) ; un jour manqué par semaine est rattrapé par un joker.
export function streakOf(p, todayISO) {
  const dates = practiceDates(p);
  let d = dates.has(todayISO) ? todayISO : prevDay(todayISO);
  let count = 0;
  const jokers = new Set();
  for (let guard = 0; guard < 4000; guard++) {
    if (dates.has(d)) {
      count++;
      d = prevDay(d);
      continue;
    }
    const wk = isoWeekKey(d);
    // Le joker peut aussi couvrir hier quand Noah n'a pas encore joué aujourd'hui.
    if ((count > 0 || d === prevDay(todayISO)) && !jokers.has(wk) && dates.has(prevDay(d))) {
      jokers.add(wk);
      d = prevDay(d);
      continue;
    }
    break;
  }
  return count;
}

const minDate = (a, b) => (!a ? b : !b ? a : a < b ? a : b);
const maxDate = (a, b) => (!a ? b : !b ? a : a > b ? a : b);

export function mergeProgress(a, b) {
  const x = normalize(a);
  const y = normalize(b);
  const missions = { ...x.missions };
  for (const [id, m] of Object.entries(y.missions)) {
    const o = missions[id];
    missions[id] = !o ? m : {
      stars: Math.max(o.stars, m.stars),
      best: Math.max(o.best, m.best),
      attempts: Math.max(o.attempts, m.attempts),
      first: minDate(o.first, m.first),
      last: maxDate(o.last, m.last),
    };
  }
  const sessions = { ...x.sessions };
  for (const [id, s] of Object.entries(y.sessions)) {
    const o = sessions[id];
    sessions[id] = !o ? s : { date: o.date || s.date, minutes: Math.max(o.minutes, s.minutes), missions: Math.max(o.missions, s.missions) };
  }
  const feedback = { ...x.feedback };
  for (const [id, f] of Object.entries(y.feedback)) if (!feedback[id] || f.at > feedback[id].at) feedback[id] = f;
  const createdAt = x.createdAt && y.createdAt ? Math.min(x.createdAt, y.createdAt) : x.createdAt || y.createdAt;
  return { v: 1, player: x.player || y.player, missions, sessions, feedback, createdAt };
}

function canonical(v) {
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
  return JSON.stringify(v ?? null);
}

// Égalité insensible à l'ordre des clés (Firebase renvoie les clés triées).
export function progressEquals(a, b) {
  return canonical(normalize(a)) === canonical(normalize(b));
}
