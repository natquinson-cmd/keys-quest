// Déblocage des missions et séance du jour.
export function flatMissions(worlds) {
  return worlds.flatMap((w) => w.levels.flatMap((l) => l.missions));
}

const isDone = (p, id) => (p.missions?.[id]?.stars || 0) >= 1;

export function isUnlocked(p, worlds, missionId) {
  const list = flatMissions(worlds);
  const i = list.findIndex((m) => m.id === missionId);
  if (i < 0 || list[i].soon) return false;
  if (i === 0) return true;
  return isDone(p, list[i - 1].id) || isDone(p, missionId);
}

export function nextMission(p, worlds) {
  const m = flatMissions(worlds).find((x) => !x.soon && !isDone(p, x.id));
  return m ? m.id : null;
}

export function buildDailySession(p, worlds) {
  const list = flatMissions(worlds);
  const main = nextMission(p, worlds);
  const items = [];
  const warmups = list.filter((m) => m.warmup && m.id !== main && isDone(p, m.id));
  if (warmups.length) items.push({ kind: 'warmup', missionId: warmups[warmups.length - 1].id });
  let main2 = null;
  if (main) {
    items.push({ kind: 'main', missionId: main });
    const after = list[list.findIndex((m) => m.id === main) + 1];
    if (after && !after.soon && !isDone(p, after.id)) {
      main2 = after.id;
      items.push({ kind: 'main2', missionId: main2 });
    }
  }
  const reviewable = list.filter((m) => ['play', 'rhythm', 'ear'].includes(m.type) && !m.warmup && m.id !== main && m.id !== main2 && isDone(p, m.id));
  if (reviewable.length) {
    let best = reviewable[0];
    for (const m of reviewable) if ((p.missions[m.id].last || '') < (p.missions[best.id].last || '')) best = m;
    items.push({ kind: 'review', missionId: best.id });
  }
  items.push({ kind: 'fun' });
  return items;
}

// Séance du jour figée : construite une fois par jour puis gardée telle quelle, pour que les
// défis ne changent pas de place pendant que Noah les fait.
export function dailyPlan(p, worlds, todayISO, stored) {
  if (stored && stored.date === todayISO && Array.isArray(stored.items)) return stored;
  return { date: todayISO, items: buildDailySession(p, worlds) };
}

// done : missions finies aujourd'hui (et 'fun' pour la jam). Le « Défi suivant » reste fermé
// tant que le défi du moment n'est pas fait, comme sur la carte.
export function planStatus(plan, p, worlds, done) {
  const items = plan.items.map((it) => ({
    ...it,
    done: done.has(it.missionId || 'fun'),
    locked: it.missionId ? !isUnlocked(p, worlds, it.missionId) : false,
  }));
  return { items, allDone: items.every((i) => i.done) };
}
