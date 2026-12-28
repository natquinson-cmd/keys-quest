// Calibrage : écart médian entre les clics joués et les touches tapées.
export const LATENCY_WARN_MS = 100;

export function medianOffset(clickTimesMs, tapTimesMs, { maxMs = 400 } = {}) {
  const used = new Set();
  const offsets = [];
  for (const c of clickTimesMs) {
    const j = tapTimesMs.findIndex((t, k) => !used.has(k) && t >= c - 150 && t <= c + maxMs);
    if (j < 0) continue;
    used.add(j);
    offsets.push(tapTimesMs[j] - c);
  }
  if (!offsets.length || offsets.length < clickTimesMs.length / 2) return null;
  offsets.sort((a, b) => a - b);
  const mid = offsets.length >> 1;
  return offsets.length % 2 ? offsets[mid] : (offsets[mid - 1] + offsets[mid]) / 2;
}
