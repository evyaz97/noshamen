// The exercise pool. To add one, copy a line and give it a new id.
// Never change an existing id: saved workouts point to it.
//
// place:  'gym' | 'out' (no gym needed) | 'both'
// fields: what you write down per set, any of: reps, kg, m, km, min, sec
// race:   set only on the eight HYROX stations and the run

export const PARTS = ['Legs', 'Back', 'Chest', 'Shoulders', 'Arms', 'Core', 'Full body', 'Cardio'];

const ex = (id, name, part, place, fields, how, race) => ({ id, name, part, place, fields: fields.split(' '), how, race });

export const EXERCISES = [
  // Legs
  ex('back-squat', 'Back squat', 'Legs', 'gym', 'reps kg', 'Bar on upper back. Sit down until thighs are at least level, then drive up.'),
  ex('leg-press', 'Leg press', 'Legs', 'gym', 'reps kg', 'Feet shoulder width. Lower with control, and keep your lower back on the pad.'),
  ex('rdl', 'Romanian deadlift', 'Legs', 'gym', 'reps kg', 'Soft knees, push hips back, bar close to the legs. Stop when the hamstrings are tight.'),
  ex('sled-push', 'Sled push', 'Legs', 'gym', 'm kg', 'Arms locked, body low, short quick steps. Log each length as a set.', '50 m'),
  ex('sandbag-lunge', 'Sandbag lunges', 'Legs', 'both', 'm kg', 'Bag across the shoulders. Back knee touches the floor on every step.', '100 m'),
  ex('goblet-squat', 'Goblet squat', 'Legs', 'both', 'reps kg', 'Hold a dumbbell, kettlebell or loaded backpack at the chest and squat deep.'),
  ex('split-squat', 'Bulgarian split squat', 'Legs', 'both', 'reps kg', 'Back foot on a bench or chair. Log reps per leg.'),
  ex('walking-lunge', 'Walking lunges', 'Legs', 'out', 'm', 'No weight. Long steps, back knee to the floor. Good practice for the sandbag station.'),
  ex('air-squat', 'Air squats', 'Legs', 'out', 'reps', 'High reps at a steady pace, to build up for wall balls.'),
  ex('step-up', 'Step-ups', 'Legs', 'out', 'reps kg', 'Use a bench or a sturdy box. Drive through the top foot. Log reps per leg.'),
  ex('calf-raise', 'Calf raises', 'Legs', 'both', 'reps kg', 'On the edge of a step. Pause at the top. Helps your calves cope with running.'),
  ex('tire-push', 'Tire push', 'Legs', 'out', 'm kg', 'Tire flat on grass or dirt. Hands on it, hips low, and push. Stands in for the sled push.'),

  // Back
  ex('deadlift', 'Deadlift', 'Back', 'gym', 'reps kg', 'Bar over mid-foot, flat back. Push the floor away and stand tall.'),
  ex('lat-pulldown', 'Lat pulldown', 'Back', 'gym', 'reps kg', 'Pull to the upper chest with your elbows. No swinging.'),
  ex('cable-row', 'Seated cable row', 'Back', 'gym', 'reps kg', 'Sit tall, pull to the stomach, squeeze the shoulder blades.'),
  ex('sled-pull', 'Sled pull', 'Back', 'gym', 'm kg', 'Sit the hips back and pull hand over hand, using the whole body.', '50 m'),
  ex('pull-up', 'Pull-ups', 'Back', 'both', 'reps kg', 'From a dead hang, chin over the bar. Leave kg empty for bodyweight.'),
  ex('db-row', 'One-arm row', 'Back', 'both', 'reps kg', 'Dumbbell, kettlebell or loaded bag. Pull to the hip. Log reps per arm.'),
  ex('tire-row', 'Tire bent-over row', 'Back', 'out', 'reps kg', 'Hinge at the hips with a flat back, grab the rim and pull the tire to your stomach.'),
  ex('tire-pull', 'Tire rope pull', 'Back', 'out', 'm kg', 'Tie a rope to the tire, stand still and pull it to you. Stands in for the sled pull.'),

  // Chest
  ex('bench', 'Bench press', 'Chest', 'gym', 'reps kg', 'Shoulder blades squeezed, bar to mid-chest, press up.'),
  ex('db-bench', 'Dumbbell bench press', 'Chest', 'gym', 'reps kg', 'Log the weight of one dumbbell.'),
  ex('push-up', 'Push-ups', 'Chest', 'out', 'reps', 'Body in one line, chest to the floor.'),
  ex('release-push-up', 'Hand-release push-ups', 'Chest', 'out', 'reps', 'Lift your hands off the floor at the bottom of each rep. Helps with burpees.'),
  ex('dip', 'Dips', 'Chest', 'both', 'reps kg', 'Lean slightly forward and go down until the elbows are at 90 degrees.'),

  // Shoulders
  ex('ohp', 'Overhead press', 'Shoulders', 'gym', 'reps kg', 'Squeeze glutes, press straight up, head through at the top.'),
  ex('push-press', 'Push press', 'Shoulders', 'both', 'reps kg', 'Small dip, then use the legs to drive the weight up. Same drive as a wall ball.'),
  ex('lateral-raise', 'Lateral raise', 'Shoulders', 'both', 'reps kg', 'Light weight, slight elbow bend, up to shoulder height.'),
  ex('pike-push-up', 'Pike push-ups', 'Shoulders', 'out', 'reps', 'Hips high, lower your head towards the floor between your hands.'),
  ex('tire-press', 'Tire overhead press', 'Shoulders', 'out', 'reps kg', 'Hold the tire by the sides at chest height and press it up. Start light.'),

  // Arms
  ex('curl', 'Biceps curl', 'Arms', 'both', 'reps kg', 'Elbows still, slow on the way down.'),
  ex('triceps-pushdown', 'Triceps pushdown', 'Arms', 'gym', 'reps kg', 'Elbows by your sides, straighten the arms fully.'),
  ex('close-push-up', 'Close-grip push-ups', 'Arms', 'out', 'reps', 'Hands under the chest, elbows close to the body.'),
  ex('dead-hang', 'Dead hang', 'Arms', 'both', 'sec', 'Hang from a bar. Builds grip for the farmers carry and sled pull.'),

  // Core
  ex('plank', 'Plank', 'Core', 'out', 'sec', 'Elbows under shoulders, squeeze glutes, no sagging.'),
  ex('side-plank', 'Side plank', 'Core', 'out', 'sec', 'Log seconds per side.'),
  ex('dead-bug', 'Dead bug', 'Core', 'out', 'reps', 'On your back, lower the opposite arm and leg. Lower back stays on the floor.'),
  ex('hanging-knee', 'Hanging knee raise', 'Core', 'both', 'reps', 'Hang from a bar and bring the knees to the chest without swinging.'),
  ex('russian-twist', 'Russian twist', 'Core', 'out', 'reps kg', 'Lean back, feet up if you can, turn side to side.'),
  ex('mountain-climber', 'Mountain climbers', 'Core', 'out', 'sec', 'Fast knees to chest from a push-up position.'),

  // Full body
  ex('wall-ball', 'Wall balls', 'Full body', 'gym', 'reps kg', 'Squat below parallel, throw to the target, catch and go straight down again.', '100 reps'),
  ex('farmers-carry', 'Farmers carry', 'Full body', 'both', 'm kg', 'Kettlebells or dumbbells. Tall posture, quick steps. Log kg per hand.', '200 m'),
  ex('burpee-broad-jump', 'Burpee broad jumps', 'Full body', 'out', 'm', 'Chest to the floor, step or jump up, then jump forward with both feet.', '80 m'),
  ex('tire-carry', 'Tire farmers walk', 'Full body', 'out', 'm kg', 'One spare tire in each hand. Tall posture, quick steps. Log kg per tire.'),
  ex('tire-drag', 'Tire drag', 'Full body', 'out', 'm kg', 'Rope around the waist or in the hands, drag the tire behind you.'),
  ex('kb-swing', 'Kettlebell swing', 'Full body', 'both', 'reps kg', 'Snap the hips. The arms only guide the bell.'),
  ex('thruster', 'Thrusters', 'Full body', 'both', 'reps kg', 'Front squat straight into an overhead press. Very close to wall balls.'),
  ex('burpee', 'Burpees', 'Full body', 'out', 'reps', 'Chest to the floor, then a small jump at the top. Find a pace you can hold.'),
  ex('bear-crawl', 'Bear crawl', 'Full body', 'out', 'm', 'Knees just off the floor, opposite hand and foot together.'),

  // Cardio
  ex('run', 'Run', 'Cardio', 'both', 'km min', 'Easy or steady run. More than half of a HYROX race is running.', '8 × 1 km'),
  ex('run-intervals', '1 km run repeats', 'Cardio', 'both', 'km min', 'Run 1 km at race pace, rest 1 to 2 minutes, repeat. One set per kilometre.'),
  ex('hill-sprint', 'Hill sprints', 'Cardio', 'out', 'sec', 'Sprint up, walk down. One set per sprint.'),
  ex('skierg', 'SkiErg', 'Cardio', 'gym', 'm min', 'Arms high, then crunch down and hinge. Long, relaxed pulls.', '1000 m'),
  ex('row-erg', 'Rowing machine', 'Cardio', 'gym', 'm min', 'Legs, then back, then arms. Reverse it on the way in.', '1000 m'),
  ex('bike', 'Bike', 'Cardio', 'both', 'km min', 'Outdoors or on a machine. Easy on the legs after hard running days.'),
  ex('swim', 'Swimming', 'Cardio', 'out', 'm min', 'Good for fitness without the impact of running.'),
  ex('jump-rope', 'Jump rope', 'Cardio', 'out', 'min', 'Small jumps, turn the rope with the wrists. One set per round.'),
];
