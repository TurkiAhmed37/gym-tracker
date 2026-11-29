// Run with: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/calc.js';
import { seedProgram, migrateProgram } from '../js/seed.js';

test('weeks start on Saturday', () => {
  assert.equal(C.weekStart('2026-10-10'), '2026-10-10'); // Saturday
  assert.equal(C.weekStart('2026-10-11'), '2026-10-10'); // Sunday
  assert.equal(C.weekStart('2026-10-16'), '2026-10-10'); // Friday
  assert.equal(C.weekStart('2026-10-17'), '2026-10-17'); // next Saturday
  assert.equal(C.weekStart('2027-01-01'), '2026-12-26'); // across a year
  assert.equal(C.addDays('2028-02-28', 1), '2028-02-29'); // leap year
});

test('planned volume matches the weekly table of plan v2', () => {
  const p = seedProgram();
  assert.deepEqual(C.plannedVolume(p), {
    Chest: 13, Biceps: 13, Triceps: 13, Forearms: 10.5, Back: 12, 'Side delts': 11.5,
    'Rear delts': 8, 'Front delts': 7.5, Quads: 6, Glutes: 10, Hamstrings: 6, Calves: 6, Abs: 12,
  });
  const daySets = Object.fromEntries(p.days.map(d => [d.id, d.slots.reduce((s, x) => s + x.sets, 0)]));
  assert.deepEqual(daySets, { 'upper-a': 21, 'upper-b': 30, 'upper-c': 24, 'legs-1': 20, cardio: 0 });
  for (const d of p.days) for (const s of d.slots) assert.ok(p.exercises[s.exId] && !p.exercises[s.exId].archived, s.exId);
});

test('old programs move to plan v2 once, keeping history and custom items', () => {
  const old = seedProgram();
  delete old.version;
  old.days = [{ id: 'legs-2', name: 'Legs 2', slots: [] }, { id: 'mine', name: 'My day', slots: [] }];
  old.exercises.custom = { id: 'custom', name: 'My curl', primary: ['Biceps'], secondary: [], archived: false };
  delete old.exercises['barbell-incline'];
  old.exercises['smith-incline'].archived = false;
  const m = migrateProgram(old);
  assert.equal(m.version, 2);
  assert.deepEqual(m.days.map(d => d.id), ['upper-a', 'upper-b', 'upper-c', 'legs-1', 'cardio', 'mine']);
  assert.equal(m.exercises['smith-incline'].archived, true);   // kept, only hidden
  assert.equal(m.exercises['hanging-leg-raise'].archived, true);
  assert.ok(m.exercises['barbell-incline']);
  assert.ok(m.exercises.custom);
  assert.deepEqual(m.exercises['lat-pulldown'].secondary, ['Biceps']); // straps: no forearms
  assert.equal(migrateProgram(m), null); // runs only once
});

test('drop sets add kg but not sets; old deload weeks map to Saturday weeks', () => {
  const e = { exId: 'x', name: 'x', primary: ['Chest'], secondary: [], sets: [
    { w: 20, r: 10, done: true, drops: [{ w: 14, r: 6 }, { w: 10, r: null }] },
    { w: 20, r: 8, done: false, drops: [{ w: 14, r: 6 }] },
  ] };
  assert.equal(C.countedSets(e).length, 1);
  assert.equal(C.entryTonnage(e), 200 + 84);
  const s = { id: 'd', date: '2026-11-29', entries: [e] };
  assert.deepEqual(C.muscleVolume([s]).Chest, { sets: 1, tonnage: 284 });
  assert.deepEqual(C.exerciseHistory([s], 'x')[0].sets, [{ w: 20, r: 10, drops: [{ w: 14, r: 6 }] }]);
  assert.equal(C.toCSV([s]).split('\n').length, 3);
  assert.deepEqual([...C.deloadSet({ deloadWeeks: ['2026-11-01'] })], ['2026-10-31']);
});

test('cardio: minutes, history and weekly totals', () => {
  const ss = [
    { id: 'a', date: '2026-11-28', entries: [], cardio: [{ type: 'hiit', min: 20, rounds: 4, run: 10, walk: 5.5, hr: 160 }] },
    { id: 'b', date: '2026-11-29', entries: [], cardio: [{ type: 'hiit', min: 23, rounds: 5, run: '10.5', hr: null }, { type: 'z2', min: null }] },
    { id: 'c', date: '2026-12-11', entries: [], cardio: [{ type: 'z2', min: 30, run: 6, hr: 135 }] },
  ];
  assert.equal(C.cardioMinutes(ss), 73);
  assert.equal(C.cardioMinutes(ss, 'hiit'), 43);
  const h = C.cardioHistory(ss, 'hiit');
  assert.deepEqual(h.map(x => [x.rounds, x.run, x.hr]), [[4, 10, 160], [5, 10.5, null]]);
  assert.deepEqual(C.weeklyCardio(ss, 'hiit', '2026-12-05').map(p => [p.week, p.value]), [['2026-11-28', 43], ['2026-12-05', 0]]);
  assert.deepEqual(C.weeklyCardio(ss, 'z2').map(p => p.value), [30]);
});

function entry(exId, primary, secondary, sets) {
  return { exId, name: exId, primary, secondary, sets: sets.map(([w, r, done = true]) => ({ w, r, done })) };
}

const sessions = [
  { id: 's1', date: '2026-10-11', dayName: 'Upper A', entries: [
    entry('bench', ['Chest'], ['Triceps', 'Front delts'], [[24, 10], [24, 9], [24, 8], [24, 12, false]]),
    entry('row', ['Back'], ['Biceps'], [[50, 10], [50, null], [0, 0]]),
  ] },
  { id: 's2', date: '2026-10-13', dayName: 'Upper B', entries: [
    entry('leg-raise', ['Abs'], [], [[0, 12], [0, 10]]),
    entry('bench', ['Chest'], ['Triceps', 'Front delts'], [[26, 8]]),
  ] },
  { id: 's3', date: '2026-10-19', dayName: 'Upper A', entries: [
    entry('bench', ['Chest'], ['Triceps', 'Front delts'], [[26, 10], [26, 9]]),
  ] },
];

test('only ticked sets with reps count', () => {
  assert.equal(C.countedSets(sessions[0].entries[0]).length, 3);
  assert.equal(C.countedSets(sessions[0].entries[1]).length, 1); // null reps and 0 reps ignored
  assert.deepEqual(C.sessionStats(sessions[0]), { sets: 4, tonnage: 24 * 27 + 500 });
});

test('muscle volume: primary full, secondary half, bodyweight counts sets with 0 kg', () => {
  const week = C.sessionsInWeek(sessions, '2026-10-10');
  assert.equal(week.length, 2);
  const v = C.muscleVolume(week);
  assert.equal(v.Chest.sets, 4);
  assert.equal(v.Chest.tonnage, 24 * 27 + 26 * 8);
  assert.equal(v.Triceps.sets, 2);
  assert.equal(v.Triceps.tonnage, (24 * 27 + 26 * 8) / 2);
  assert.equal(v.Back.sets, 1);
  assert.equal(v.Biceps.sets, 0.5);
  assert.equal(v.Abs.sets, 2);
  assert.equal(v.Abs.tonnage, 0);
});

test('weekly series fills empty weeks with 0', () => {
  const extra = [...sessions, { id: 's4', date: '2026-11-03', entries: [entry('bench', ['Chest'], [], [[30, 5]])] }];
  const series = C.weeklySeries(extra, { muscle: 'Chest', metric: 'sets' });
  assert.deepEqual(series.map(x => x.week), ['2026-10-10', '2026-10-17', '2026-10-24', '2026-10-31']);
  assert.deepEqual(series.map(x => x.value), [4, 2, 0, 1]);
  const total = C.weeklySeries(sessions, { metric: 'sets', untilWeek: '2026-10-24' });
  assert.deepEqual(total.map(x => x.value), [7, 2, 0]);
});

test('records and last performance per exercise', () => {
  const r = C.exerciseRecords(sessions, 'bench');
  assert.deepEqual(r.heaviest, { w: 26, r: 10, date: '2026-10-19' });
  assert.deepEqual(r.bestTonnage, { tonnage: 648, date: '2026-10-11' });
  assert.equal(r.sessions, 3);
  const last = C.lastPerformance(sessions, 'bench', 's3');
  assert.equal(last.date, '2026-10-13');
  assert.deepEqual(last.sets, [{ w: 26, r: 8 }]);
  assert.equal(C.exerciseRecords(sessions, 'nothing'), null);
});

test('backup round trip and validation', () => {
  const program = seedProgram();
  const b = C.makeBackup({ program, settings: { targetMin: 10 }, sessions });
  const parsed = JSON.parse(JSON.stringify(b));
  assert.equal(C.validateBackup(parsed), true);
  assert.equal(parsed.sessions.length, 3);
  assert.throws(() => C.validateBackup({ app: 'other' }), /not exported from this app/);
  assert.throws(() => C.validateBackup({ ...parsed, sessions: [{ id: 'x', date: 'bad', entries: [] }] }), /session x/);
  assert.throws(() => C.validateBackup({ ...parsed, version: 99 }), /version/);
});

test('CSV has one row per counted set', () => {
  const csv = C.toCSV(sessions).split('\n');
  assert.equal(csv.length, 1 + 4 + 3 + 2);
  assert.equal(csv[1], '2026-10-11,2026-10-10,Upper A,bench,Chest,Triceps | Front delts,1,24,10,240');
});
