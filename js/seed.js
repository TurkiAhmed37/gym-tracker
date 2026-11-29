// Starting program, taken from Training_Plan_v2.pdf (Nov 2026; first version: Hypertrophy_Training_Plan.pdf).
// Only used the first time a user signs in (or when they reset the program).
// After that, the program lives in the user's data and is edited from the Program page.

export const MUSCLES = [
  'Chest', 'Back', 'Front delts', 'Side delts', 'Rear delts',
  'Biceps', 'Triceps', 'Forearms',
  'Quads', 'Hamstrings', 'Glutes', 'Calves', 'Abs',
];

// primary = counts as 1 set, secondary = counts as 0.5 set (rules from the plan)
// [id, name, primary, secondary, notes, compound, archived]
// Plan v2 (Nov 2026): pulls no longer count for forearms because Turki uses lifting straps.
const EX = [
  ['flat-db-bench', 'Flat Dumbbell Bench Press', ['Chest'], ['Triceps', 'Front delts'], 'Alt: chest press machine or barbell bench press.', true],
  ['lat-pulldown', 'Lat Pulldown (medium grip)', ['Back'], ['Biceps'], 'Alt: pull-ups or assisted pull-ups.', true],
  ['smith-incline', 'Smith Machine Incline Press', ['Chest'], ['Triceps', 'Front delts'], 'Bench at about 30°. Alt: incline press machine.', true, true],
  ['barbell-incline', 'Barbell Incline Bench Press', ['Chest'], ['Triceps', 'Front delts'], 'Bench at about 30°. Start 10–15% lighter than your Smith weight. Alt: incline dumbbell press.', true],
  ['cs-row', 'Chest-Supported Row', ['Back'], ['Biceps', 'Rear delts'], 'Row machine with chest pad, or chest-supported T-bar row.', true],
  ['pec-deck', 'Pec Deck Fly', ['Chest'], [], 'Alt: cable fly.', false],
  ['db-lateral', 'Dumbbell Lateral Raise', ['Side delts'], [], 'Alt: lateral raise machine.', false],
  ['standing-calf', 'Standing Calf Raise', ['Calves'], [], 'Alt: calf raise on the leg press.', false],
  ['leg-press', 'Leg Press', ['Quads'], ['Glutes'], 'Main lift of the day. Lower under control.', true, true],
  ['rdl', 'Romanian Deadlift (barbell)', ['Hamstrings', 'Glutes'], [], 'Hips back, knees slightly bent, bar close to the legs.', true],
  ['reverse-lunge', 'Reverse Lunge', ['Quads', 'Glutes'], [], 'Bodyweight (enter 0 kg). One set per leg to failure. Reps are per leg.', true],
  ['seated-leg-curl', 'Seated Leg Curl', ['Hamstrings'], [], 'Both sets to failure. Alt: lying leg curl.', false],
  ['leg-extension', 'Leg Extension', ['Quads'], [], 'Both sets to failure. First exercise of the day.', false],
  ['wrist-curl', 'Barbell Wrist Curl', ['Forearms'], [], 'Palms up, forearms on thighs.', false],
  ['reverse-wrist-curl', 'Reverse Wrist Curl', ['Forearms'], [], 'Same setup, palms down. Lighter bar or dumbbells.', false],
  ['cable-crunch', 'Cable Crunch', ['Abs'], [], 'Kneeling, rope held beside the head.', false],
  ['ab-crunch-machine', 'Ab Crunch Machine', ['Abs'], [], 'Any seated crunch machine. Alt: cable crunch.', false],
  ['db-shoulder-press', 'Seated Dumbbell Shoulder Press', ['Front delts'], ['Side delts', 'Triceps'], 'Alt: shoulder press machine.', true],
  ['cable-lateral', 'Cable Lateral Raise', ['Side delts'], [], 'Stuck? Add reps up to 20 on every set before adding weight. Alt: lateral raise machine.', false],
  ['preacher-curl', 'Preacher Curl (EZ bar or machine)', ['Biceps'], ['Forearms'], '', false],
  ['pushdown', 'Triceps Pushdown (cable)', ['Triceps'], [], 'Bar or rope.', false],
  ['reverse-pec-deck', 'Reverse Pec Deck', ['Rear delts'], [], 'Alt: cable rear delt fly.', false],
  ['hammer-curl', 'Hammer Curl', ['Biceps', 'Forearms'], [], 'Palms face each other.', false],
  ['overhead-ext', 'Overhead Cable Triceps Extension', ['Triceps'], [], 'Rope, facing away from the pulley.', false],
  ['hanging-leg-raise', 'Hanging Leg Raise', ['Abs'], [], "Alt: captain's chair leg raise.", false, true],
  ['incline-db-press', 'Incline Dumbbell Press', ['Chest'], ['Triceps', 'Front delts'], 'Alt: incline press machine.', true],
  ['neutral-pulldown', 'Close Neutral-Grip Pulldown', ['Back'], ['Biceps'], 'V-bar handle, pull to the upper chest.', true],
  ['cable-row', 'Seated Cable Row', ['Back'], ['Biceps', 'Rear delts'], 'Alt: any row machine.', true],
  ['cable-fly', 'Cable Fly', ['Chest'], [], 'Alt: pec deck.', false],
  ['cs-rear-delt', 'Chest-Supported Rear Delt Raise', ['Rear delts'], [], 'Dumbbells, face down on an incline bench. Stuck? Reach 20 reps on both sets before going heavier.', false],
  ['incline-curl', 'Incline Dumbbell Curl', ['Biceps'], ['Forearms'], '', false],
  ['lying-db-ext', 'Lying Dumbbell Triceps Extension', ['Triceps'], [], 'Same bench, set flat or low.', false],
  ['squat', 'Barbell Squat', ['Quads', 'Glutes'], [], 'Main lift. Lighter than usual because the isolation work comes first.', true],
  ['back-extension', '45° Back Extension (weighted)', ['Hamstrings', 'Glutes'], [], 'Hold a plate against the chest.', true, true],
  ['lying-leg-curl', 'Lying Leg Curl', ['Hamstrings'], [], '', false, true],
  ['hip-thrust', 'Barbell Hip Thrust', ['Glutes'], [], 'Upper back on a bench. Alt: hip thrust machine.', true],
  ['seated-calf', 'Seated Calf Raise', ['Calves'], [], 'Works the soleus, the main calf muscle in running.', false],
];

// [exerciseId, sets, repMin, repMax, superset label]
// cardio: 'hiit' = a HIIT block is added after the lifts; 'z2' = cardio-only day.
const DAYS = [
  ['upper-a', 'Upper A', 'Sat · Chest + back, side delts, abs', 'hiit', [
    ['flat-db-bench', 3, 6, 10], ['lat-pulldown', 3, 8, 12], ['barbell-incline', 3, 6, 10],
    ['cs-row', 3, 8, 12], ['pec-deck', 2, 10, 15], ['db-lateral', 3, 10, 20], ['cable-crunch', 4, 10, 15],
  ]],
  ['upper-b', 'Upper B', 'Sun · Shoulders + arms, forearms, abs', 'hiit', [
    ['db-shoulder-press', 3, 6, 10], ['cable-lateral', 4, 10, 20], ['preacher-curl', 3, 8, 12, 'A'], ['pushdown', 3, 8, 12, 'A'],
    ['reverse-pec-deck', 3, 12, 20], ['hammer-curl', 2, 10, 15, 'B'], ['overhead-ext', 2, 10, 15, 'B'],
    ['wrist-curl', 3, 12, 20, 'C'], ['reverse-wrist-curl', 3, 12, 20, 'C'], ['ab-crunch-machine', 4, 10, 15],
  ]],
  ['upper-c', 'Upper C', 'Tue · Full upper body, abs', '', [
    ['incline-db-press', 3, 8, 12], ['neutral-pulldown', 3, 8, 12], ['cable-row', 3, 8, 12], ['cable-fly', 2, 10, 15],
    ['db-lateral', 3, 10, 20, 'A'], ['cs-rear-delt', 2, 12, 20, 'A'], ['incline-curl', 2, 8, 12, 'B'], ['lying-db-ext', 2, 8, 12, 'B'],
    ['cable-crunch', 4, 10, 15],
  ]],
  ['legs-1', 'Legs', 'Wed · Quads, hamstrings, glutes, calves', '', [
    ['leg-extension', 2, 10, 15], ['seated-leg-curl', 2, 10, 15], ['squat', 3, 6, 10], ['rdl', 4, 8, 12],
    ['hip-thrust', 2, 8, 12], ['reverse-lunge', 1, 10, 20], ['standing-calf', 3, 10, 15], ['seated-calf', 3, 12, 20],
  ]],
  ['cardio', 'Cardio', 'Fri · Zone 2', 'z2', []],
];

export const PROGRAM_VERSION = 2;

function buildExercises() {
  const out = {};
  for (const [id, name, primary, secondary, notes, compound, archived] of EX) {
    out[id] = { id, name, primary, secondary, notes, compound, archived: !!archived };
  }
  return out;
}
function buildDays() {
  return DAYS.map(([id, name, focus, cardio, slots]) => ({
    id, name, focus, optional: false, cardio,
    slots: slots.map(([exId, sets, repMin, repMax, ss]) => ({ exId, sets, repMin, repMax, ss: ss || '' })),
  }));
}

// One-time move of a saved program to plan v2. Past workouts are separate documents and are not touched.
// Exercises are never deleted: removed ones are archived, so their history, charts and records stay.
// Days and exercises the user created themselves are kept.
export function migrateProgram(program) {
  if (!program || program.version >= PROGRAM_VERSION) return null;
  const planEx = buildExercises();
  const exercises = { ...program.exercises };
  for (const id in planEx) exercises[id] = { ...(exercises[id] || {}), ...planEx[id] };
  const planDays = buildDays();
  const oldSeedDays = new Set(['upper-a', 'legs-1', 'upper-b', 'upper-c', 'legs-2']);
  const custom = (program.days || []).filter(d => !oldSeedDays.has(d.id) && !planDays.some(p => p.id === d.id));
  return { ...program, version: PROGRAM_VERSION, exercises, days: [...planDays, ...custom] };
}

export function seedProgram() {
  return { version: PROGRAM_VERSION, exercises: buildExercises(), days: buildDays() };
}

export function defaultSettings() {
  return { targetMin: 10, targetMax: 20, lastExportAt: null, deloadWeeks: [], accent: 'yellow', goal: '', quote: '' };
}
