// The shame meter: how long since the last workout, and what the app has to say about it.
// Add your own lines freely. The app picks one per day.
const LINES = [
  ['No shame today.', 'Clean conscience. Enjoy it.', 'Look at you, being an athlete.'],
  ['Two days off. We call that recovery. For now.', 'Resting? Sure. Resting.', 'The rower asked about you.'],
  ['Three days. The sled is getting comfortable.', 'Your running shoes think you moved out.', 'Wall balls miss you. Nobody else misses wall balls.'],
  ['Your spare tires get out more than you do.', 'Is this a taper? The race would like to know.', 'Your jump rope is now just a rope.'],
  ['About a week. Your water bottle filed a missing person report.', 'The burpees are laughing. Burpees never laugh.', 'You could have walked the 8 km by now.'],
  ['Full shame. Even the calendar looked away.', 'Congratulations, you invented the zero-station HYROX.', 'The app is called NoShamen. Read it again.'],
];

export function shame(daysOff, dayNumber) {
  const level = daysOff <= 1 ? 0 : daysOff === 2 ? 1 : daysOff === 3 ? 2 : daysOff <= 5 ? 3 : daysOff <= 8 ? 4 : 5;
  const lines = LINES[level];
  return { level, line: lines[dayNumber % lines.length] };
}
