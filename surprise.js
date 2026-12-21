// Surprise workout: a random HYROX-style session.
// Each line is [exercise id from exercises.js, amount for one round, unit]. Add or remove lines freely.
const CORE = [['plank', 30, 'sec'], ['side-plank', 20, 'sec'], ['dead-bug', 12, 'reps'], ['mountain-climber', 30, 'sec'], ['russian-twist', 20, 'reps']];
const MOVES = {
  gym: {
    cardio: [['run', 0.4, 'km'], ['skierg', 250, 'm'], ['row-erg', 250, 'm'], ['bike', 1, 'km']],
    legs: [['sled-push', 25, 'm'], ['goblet-squat', 12, 'reps'], ['sandbag-lunge', 20, 'm'], ['split-squat', 8, 'reps']],
    full: [['wall-ball', 15, 'reps'], ['farmers-carry', 50, 'm'], ['burpee-broad-jump', 15, 'm'], ['kb-swing', 15, 'reps'], ['thruster', 10, 'reps']],
    upper: [['sled-pull', 25, 'm'], ['db-row', 10, 'reps'], ['cable-row', 12, 'reps'], ['lat-pulldown', 10, 'reps'], ['release-push-up', 10, 'reps']],
    core: [...CORE, ['hanging-knee', 10, 'reps']],
  },
  out: {
    cardio: [['run', 0.4, 'km'], ['jump-rope', 1, 'min']],
    legs: [['walking-lunge', 20, 'm'], ['air-squat', 20, 'reps'], ['step-up', 12, 'reps'], ['tire-push', 20, 'm']],
    full: [['burpee', 8, 'reps'], ['burpee-broad-jump', 15, 'm'], ['tire-carry', 50, 'm'], ['tire-drag', 30, 'm'], ['bear-crawl', 15, 'm']],
    upper: [['push-up', 12, 'reps'], ['release-push-up', 10, 'reps'], ['tire-row', 10, 'reps'], ['tire-press', 8, 'reps'], ['tire-pull', 15, 'm']],
    core: CORE,
  },
};
export const ALL_MOVES = MOVES;

const pick = (list) => list[Math.floor(Math.random() * list.length)];

export function surprise(mode) {
  const from = (group, times = 1) => {
    const [id, amount, unit] = pick(MOVES[mode][group]);
    return { id, amount: amount * times, unit };
  };
  if (Math.random() < 0.35) {
    // One long pass between two runs, three times the amount of each
    const run = { id: 'run', amount: 1, unit: 'km' };
    return { mode, rounds: 1, items: [run, from('legs', 3), from('full', 3), from('upper', 3), from('core', 3), run] };
  }
  return { mode, rounds: pick([3, 4]), items: [from('cardio'), from('legs'), from('full'), from(pick(['upper', 'core']))] };
}
