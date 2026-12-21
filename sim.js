// Race simulation: 8 runs, each followed by a station, in the official HYROX order.
// Each station: [exercise id from exercises.js, amount in a full race, unit]
const STATIONS = {
  gym: [
    ['skierg', 1000, 'm'], ['sled-push', 50, 'm'], ['sled-pull', 50, 'm'], ['burpee-broad-jump', 80, 'm'],
    ['row-erg', 1000, 'm'], ['farmers-carry', 200, 'm'], ['sandbag-lunge', 100, 'm'], ['wall-ball', 100, 'reps'],
  ],
  out: [
    ['jump-rope', 4, 'min'], ['tire-push', 50, 'm'], ['tire-pull', 50, 'm'], ['burpee-broad-jump', 80, 'm'],
    ['tire-row', 40, 'reps'], ['tire-carry', 200, 'm'], ['walking-lunge', 100, 'm'], ['air-squat', 100, 'reps'],
  ],
};

export function steps(mode, size) {
  const part = size === 'half' ? 0.5 : 1;
  return STATIONS[mode].flatMap(([id, amount, unit]) => [
    { id: 'run', amount: `${1000 * part} m` },
    { id, amount: `${amount * part} ${unit}` },
  ]);
}

export const total = (splits) => splits.reduce((a, b) => a + b, 0);

// 3723000 -> "1:02:03"
export function clock(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const two = (n) => String(n).padStart(2, '0');
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}

// The start and every tap are saved as moments in time, so the race goes on while the app is closed.
export const toSplits = ({ start, marks }) => marks.map((t, i) => t - (i ? marks[i - 1] : start));
