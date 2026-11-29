// Log page: pick a day, then log weight and reps for each set.

import * as C from './calc.js';
import { esc, $, $$, toast, openSheet, confirmSheet } from './ui.js';
import { newId } from './store.js';

const BACKUP_REMINDER_DAYS = 30;

export function renderLogHome(ctx) {
  const { store } = ctx;
  const sessions = store.sessionList();
  const today = C.todayStr();
  const wk = C.weekStart(today);
  const open = sessions.find(s => !s.finished);
  const thisWeek = C.sessionsInWeek(sessions, wk);
  const lastByDay = {};
  for (const s of sessions) if (!lastByDay[s.dayId]) lastByDay[s.dayId] = s.date;

  const lastExport = store.settings.lastExportAt;
  const needBackup = sessions.length > 0 && (!lastExport || (Date.now() - new Date(lastExport)) / 864e5 > BACKUP_REMINDER_DAYS);

  const { goal, quote } = store.settings;
  const week = thisWeek.reduce((a, s) => { const st = C.sessionStats(s); a.sets += st.sets; a.kg += st.tonnage; return a; }, { sets: 0, kg: 0 });
  const kgText = week.kg >= 10000 ? C.fmtNum(week.kg / 1000) + 'K' : C.fmtNum(week.kg, 0);
  const html = `
    ${goal || quote ? `
      <a class="card motivation" href="#/settings">
        ${quote ? `<div class="quote">${esc(quote)}</div>` : ''}
        ${goal ? `<div class="goal"><span class="eyebrow">Goal</span> ${esc(goal)}</div>` : ''}
      </a>` : ''}
    <div class="score">
      <div><b>${String(thisWeek.length).padStart(2, '0')}</b><span>Workouts</span></div>
      <div><b class="g">${C.fmtNum(week.sets)}</b><span>Sets</span></div>
      <div><b>${kgText}</b><span>kg</span></div>
      <div><b>${C.fmtNum(C.cardioMinutes(thisWeek), 0)}</b><span>Cardio min</span></div>
    </div>
    ${needBackup ? `<a class="banner" href="#/settings">💾 Download a backup of your data (last: ${lastExport ? C.shortDate(lastExport.slice(0, 10)) : 'never'})</a>` : ''}
    ${open ? `
      <a class="card continue" href="#/log/${esc(open.id)}">
        <div><div class="eyebrow">In progress</div><div class="title">${esc(open.dayName)}</div>
        <div class="muted small">${C.longDate(open.date)} · ${C.sessionStats(open).sets} ${C.sessionStats(open).sets === 1 ? "set" : "sets"} done</div></div>
        <span class="chev">›</span>
      </a>` : ''}
    <h2 class="section">Start a workout</h2>
    <div class="day-grid">
      ${store.program.days.map(d => `
        <button class="day-btn" data-day="${esc(d.id)}">
          <span class="day-name">${esc(d.name)}${d.optional ? ' <span class="tag">optional</span>' : ''}</span>
          <span class="day-focus">${esc(d.focus || '')}</span>
          <span class="day-last">${lastByDay[d.id] ? 'Last: ' + C.shortDate(lastByDay[d.id]) : 'Not done yet'} · ${d.slots.length ? `${d.slots.length} exercises` : 'cardio only'}${d.slots.length && d.cardio ? ` + ${C.CARDIO_TYPES[d.cardio]}` : ''}</span>
        </button>`).join('')}
    </div>
    <h2 class="section">This week <span class="muted small">${C.weekLabel(wk)}</span></h2>
    ${thisWeek.length ? `<div class="card list">${thisWeek.map(s => sessionRow(s)).join('')}</div>`
      : `<p class="muted">No workouts yet this week.</p>`}
  `;
  return {
    html,
    mount(root) {
      $$('[data-day]', root).forEach(b => b.addEventListener('click', () => startSession(ctx, b.dataset.day, open)));
    },
  };
}

export function sessionRow(s) {
  const st = C.sessionStats(s);
  const cardio = C.sessionCardio(s).map(c => `${C.fmtNum(c.min, 0)} min ${C.CARDIO_TYPES[c.type] || ''}`).join(' · ');
  return `<a class="list-row" href="#/log/${esc(s.id)}">
    <div><div>${esc(s.dayName)}${s.finished ? '' : ' <span class="tag warn">open</span>'}</div>
    <div class="muted small">${C.longDate(s.date)}${cardio ? ' · ' + esc(cardio) : ''}</div></div>
    <div class="right">${st.sets || !cardio ? `<div>${st.sets} sets</div><div class="muted small">${C.fmtKg(st.tonnage)}</div>` : `<div>${esc(cardio.split(' · ')[0])}</div>`}</div>
  </a>`;
}

function newCardio(type) {
  return { type, min: null, rounds: null, run: null, walk: null, hr: null, km: null };
}

async function startSession(ctx, dayId, open) {
  const { store } = ctx;
  if (open) {
    const ok = await confirmSheet({
      title: `You have an open ${open.dayName} workout`,
      body: 'Start a new one anyway? The open one stays saved in History.',
      confirm: 'Start new',
    });
    if (!ok) return;
    store.saveSession({ ...open, finished: true });
  }
  const day = store.program.days.find(d => d.id === dayId);
  const session = {
    id: newId(),
    date: C.todayStr(),
    dayId: day.id,
    dayName: day.name,
    finished: false,
    createdAt: new Date().toISOString(),
    entries: day.slots.filter(sl => store.program.exercises[sl.exId]).map(sl => makeEntry(store.program.exercises[sl.exId], sl)),
    cardio: day.cardio ? [newCardio(day.cardio)] : [],
  };
  store.saveSession(session);
  ctx.go(`#/log/${session.id}`);
}

function makeEntry(ex, slot) {
  const n = slot?.sets || 3;
  return {
    exId: ex.id, name: ex.name, primary: [...ex.primary], secondary: [...ex.secondary],
    target: slot ? { sets: slot.sets, repMin: slot.repMin, repMax: slot.repMax, ss: slot.ss || '' } : null,
    ss: slot?.ss || '',
    notes: ex.notes || '',
    sets: Array.from({ length: n }, () => ({ w: null, r: null, done: false })),
  };
}

// ---------- session editor ----------

export function renderSession(ctx, id) {
  const { store } = ctx;
  const stored = store.getSession(id);
  if (!stored) return { html: `<p class="muted">This workout no longer exists.</p><a class="btn" href="#/log">Back</a>` };
  const s = JSON.parse(JSON.stringify(stored));
  const all = store.sessionList();
  const st = C.sessionStats(s);

  const html = `
    <div class="session-head">
      <div>
        <div class="title">${esc(s.dayName)}</div>
        <input type="date" class="date-input" value="${esc(s.date)}" data-date aria-label="Workout date">
      </div>
      <div class="right">
        <div class="big">${st.sets}</div><div class="muted small">sets · ${C.fmtKg(st.tonnage)}</div>
      </div>
    </div>
    ${s.entries.map((e, i) => entryCard(e, i, s, all)).join('')}
    <button class="btn ghost wide" data-add-ex>＋ Add exercise</button>
    ${cardioCard(s, all)}
    <div class="session-actions">
      <button class="btn danger ghost" data-delete>Delete workout</button>
      <button class="btn primary" data-finish>${s.finished ? 'Done' : 'Finish workout'}</button>
    </div>
  `;

  return {
    html,
    mount(root) {
      const save = () => store.saveSession(s);
      const rerender = () => ctx.render();
      const updateHead = () => {
        const st = C.sessionStats(s);
        $('.session-head .big', root).textContent = st.sets;
        $('.session-head .right .small', root).textContent = `sets · ${C.fmtKg(st.tonnage)}`;
      };

      $('[data-date]', root).addEventListener('change', e => {
        if (!e.target.value) return;
        s.date = e.target.value; save(); toast('Date changed');
      });

      root.addEventListener('change', e => {
        const num = el => { const v = el.value === '' ? null : Number(el.value.replace(',', '.')); return v != null && !isNaN(v) ? v : null; };
        const cf = e.target.closest('[data-cfield]');
        if (cf) { s.cardio[+cf.dataset.c][cf.dataset.cfield] = num(cf); save(); return; }
        const inp = e.target.closest('[data-field]');
        if (!inp) return;
        let set = s.entries[+inp.dataset.e].sets[+inp.dataset.s];
        if (inp.dataset.d != null) set = set.drops[+inp.dataset.d];
        set[inp.dataset.field] = num(inp);
        save(); updateHead();
      });

      root.addEventListener('click', async e => {
        const t = e.target.closest('button');
        if (!t) return;
        if (t.dataset.tick != null) {
          const [ei, si] = t.dataset.tick.split(':').map(Number);
          const set = s.entries[ei].sets[si];
          if (!set.done) {
            const row = t.closest('.set-row');
            const wIn = $('[data-field="w"]', row), rIn = $('[data-field="r"]', row);
            const w = wIn.value !== '' ? Number(wIn.value.replace(',', '.')) : (wIn.placeholder !== '' ? Number(wIn.placeholder) : 0);
            const r = rIn.value !== '' ? Number(rIn.value) : (rIn.placeholder !== '' ? Number(rIn.placeholder) : null);
            if (!r || r <= 0 || isNaN(r)) { rIn.focus(); toast('Enter reps first'); return; }
            set.w = isNaN(w) ? 0 : w; set.r = r; set.done = true;
            wIn.value = set.w; rIn.value = set.r;
          } else {
            set.done = false;
          }
          // update in place (no full redraw, so nothing jumps while logging)
          t.closest('.set-row').classList.toggle('done', set.done);
          save(); updateHead();
        } else if (t.dataset.ssToggle != null) {
          const en = s.entries[+t.dataset.ssToggle];
          const cur = en.ss ?? en.target?.ss ?? '';
          en.ss = cur ? '' : (en.target?.ss || 'SS');
          save(); rerender();
        } else if (t.dataset.addDrop != null) {
          const en = s.entries[+t.dataset.addDrop];
          if (!en.sets.length) return;
          // add to the last ticked set, or the last set if none is ticked yet
          let si = en.sets.map(x => x.done).lastIndexOf(true);
          if (si < 0) si = en.sets.length - 1;
          const set = en.sets[si];
          set.drops = [...(set.drops || []), { w: null, r: null }];
          save(); rerender();
        } else if (t.dataset.delDrop != null) {
          const [ei, si, di] = t.dataset.delDrop.split(':').map(Number);
          s.entries[ei].sets[si].drops.splice(di, 1);
          save(); rerender();
        } else if (t.dataset.addCardio) {
          s.cardio = [...(s.cardio || []), newCardio(t.dataset.addCardio)];
          save(); rerender();
        } else if (t.dataset.delCardio != null) {
          s.cardio.splice(+t.dataset.delCardio, 1);
          save(); rerender();
        } else if (t.dataset.addSet != null) {
          const en = s.entries[+t.dataset.addSet];
          en.sets.push({ w: null, r: null, done: false });
          save(); rerender();
        } else if (t.dataset.delSet != null) {
          const en = s.entries[+t.dataset.delSet];
          if (en.sets.length) { en.sets.pop(); save(); rerender(); }
        } else if (t.dataset.removeEx != null) {
          const i = +t.dataset.removeEx;
          const en = s.entries[i];
          if (C.countedSets(en).length && !(await confirmSheet({ title: `Remove ${en.name}?`, body: 'Its logged sets in this workout will be deleted.', confirm: 'Remove', danger: true }))) return;
          s.entries.splice(i, 1); save(); rerender();
        } else if (t.dataset.info != null) {
          t.closest('.ex-card').classList.toggle('show-notes');
        } else if (t.hasAttribute('data-add-ex')) {
          pickExercise(store, ex => { s.entries.push(makeEntry(ex, null)); save(); rerender(); });
        } else if (t.hasAttribute('data-finish')) {
          if (!C.sessionStats(s).sets && !C.sessionCardio(s).length) {
            store.deleteSession(s.id); toast('Nothing logged, workout discarded'); ctx.go('#/log'); return;
          }
          s.finished = true; save();
          const cm = C.cardioMinutes([s]);
          toast(`Saved · ${C.sessionStats(s).sets} sets${cm ? ` · ${C.fmtNum(cm, 0)} min cardio` : ''}`);
          ctx.go('#/log');
        } else if (t.hasAttribute('data-delete')) {
          if (await confirmSheet({ title: 'Delete this workout?', body: 'All sets logged in it will be removed. This cannot be undone.', confirm: 'Delete', danger: true })) {
            store.deleteSession(s.id); toast('Workout deleted'); ctx.go('#/log');
          }
        }
      });
    },
  };
}

function entryCard(e, i, session, all) {
  const last = C.lastPerformance(all, e.exId, session.id);
  const rec = C.exerciseRecords(all.filter(x => x.id !== session.id), e.exId);
  const t = e.target;
  const ss = e.ss ?? t?.ss ?? '';
  const muscles = [...e.primary.map(m => `<span class="chip">${esc(m)}</span>`), ...e.secondary.map(m => `<span class="chip sec">${esc(m)} ½</span>`)].join('');
  return `
  <div class="card ex-card">
    <div class="ex-head">
      <div class="ex-title">
        ${ss ? `<span class="ss">${ss === 'SS' ? 'SS' : 'SS ' + esc(ss)}</span>` : ''}
        <span>${esc(e.name)}</span>
      </div>
      <div class="ex-tools">
        <button class="icon-btn ss-btn ${ss ? 'on' : ''}" data-ss-toggle="${i}" aria-label="Superset">SS</button>
        ${e.notes ? `<button class="icon-btn" data-info="${i}" aria-label="Notes">ⓘ</button>` : ''}
        <button class="icon-btn" data-remove-ex="${i}" aria-label="Remove exercise">✕</button>
      </div>
    </div>
    <div class="ex-meta">
      ${t ? `<span class="target">${t.sets} × ${t.repMin}–${t.repMax}</span>` : ''}
      ${muscles}
    </div>
    ${e.notes ? `<div class="notes small muted">${esc(e.notes)}</div>` : ''}
    <div class="ex-hist small">
      ${last ? `<div><span class="muted">Last ${C.shortDate(last.date)}:</span> ${last.sets.map(x => `${C.fmtNum(x.w)}×${x.r}${(x.drops || []).map(d => `<span class="drop-txt">↓${C.fmtNum(d.w)}×${d.r}</span>`).join('')}`).join(' · ')}</div>` : `<div class="muted">First time: no previous numbers.</div>`}
      ${rec ? `<div><span class="muted">Best:</span> ${C.fmtNum(rec.heaviest.w)} kg × ${rec.heaviest.r} · top volume ${C.fmtKg(rec.bestTonnage.tonnage)}</div>` : ''}
    </div>
    <div class="sets">
      <div class="set-row head small muted"><span>Set</span><span>kg</span><span>Reps</span><span></span></div>
      ${e.sets.map((set, si) => {
        const prev = last?.sets[si] || last?.sets[last.sets.length - 1];
        return `<div class="set-row ${set.done ? 'done' : ''}">
          <span class="set-n">${si + 1}</span>
          <input data-field="w" data-e="${i}" data-s="${si}" inputmode="decimal" type="text" autocomplete="off"
            value="${set.w ?? ''}" placeholder="${prev ? prev.w : ''}" aria-label="Weight set ${si + 1}">
          <input data-field="r" data-e="${i}" data-s="${si}" inputmode="numeric" type="text" autocomplete="off"
            value="${set.r ?? ''}" placeholder="${prev ? prev.r : ''}" aria-label="Reps set ${si + 1}">
          <button class="tick" data-tick="${i}:${si}" aria-label="Done set ${si + 1}">✓</button>
        </div>${(set.drops || []).map((d, di) => `<div class="set-row drop ${set.done ? 'done' : ''}">
          <span class="set-n" title="Drop set">↳</span>
          <input data-field="w" data-e="${i}" data-s="${si}" data-d="${di}" inputmode="decimal" type="text" autocomplete="off"
            value="${d.w ?? ''}" placeholder="kg" aria-label="Drop weight">
          <input data-field="r" data-e="${i}" data-s="${si}" data-d="${di}" inputmode="numeric" type="text" autocomplete="off"
            value="${d.r ?? ''}" placeholder="reps" aria-label="Drop reps">
          <button class="drop-del" data-del-drop="${i}:${si}:${di}" aria-label="Remove drop">✕</button>
        </div>`).join('')}`;
      }).join('')}
      <div class="set-tools">
        <button class="btn small ghost" data-add-drop="${i}">↓ Drop</button>
        <button class="btn small ghost" data-del-set="${i}">− Set</button>
        <button class="btn small ghost" data-add-set="${i}">＋ Set</button>
      </div>
    </div>
  </div>`;
}

const CARDIO_FIELDS = {
  hiit: [['min', 'Minutes', 'decimal'], ['rounds', 'Rounds', 'numeric'], ['run', 'Run km/h', 'decimal'], ['walk', 'Walk km/h', 'decimal'], ['hr', 'Avg HR', 'numeric']],
  z2: [['min', 'Minutes', 'decimal'], ['run', 'Speed km/h', 'decimal'], ['hr', 'Avg HR', 'numeric'], ['km', 'km (optional)', 'decimal']],
};

function cardioCard(session, all) {
  const list = session.cardio || [];
  const others = all.filter(x => x.id !== session.id);
  const blocks = list.map((c, ci) => {
    const prev = C.cardioHistory(others, c.type).pop();
    const fields = CARDIO_FIELDS[c.type] || CARDIO_FIELDS.z2;
    const hint = prev ? [prev.rounds != null && c.type === 'hiit' ? `${prev.rounds} rounds` : '', prev.run != null ? `${C.fmtNum(prev.run)} km/h` : '',
      `${C.fmtNum(prev.min, 0)} min`, prev.hr != null ? `${prev.hr} bpm` : ''].filter(Boolean).join(' · ') : '';
    return `<div class="cardio-block">
      <div class="ex-head"><div class="ex-title"><span class="ss">${C.CARDIO_TYPES[c.type] || c.type}</span>
        <span class="muted small">${c.type === 'hiit' ? '1 min run + 2 min walk' : 'You can talk in full sentences'}</span></div>
        <div class="ex-tools"><button class="icon-btn" data-del-cardio="${ci}" aria-label="Remove cardio">✕</button></div></div>
      <div class="ex-hist small">${prev ? `<span class="muted">Last ${C.shortDate(prev.date)}:</span> ${esc(hint)}` : '<span class="muted">First time: no previous numbers.</span>'}</div>
      <div class="cardio-grid">${fields.map(([f, label, mode]) => `<label><span class="muted small">${label}</span>
        <input data-cfield="${f}" data-c="${ci}" inputmode="${mode}" type="text" autocomplete="off" value="${c[f] ?? ''}"
          placeholder="${prev && prev[f] != null ? prev[f] : ''}" aria-label="${label}"></label>`).join('')}</div>
    </div>`;
  }).join('');
  return `<div class="card cardio-card">
    <div class="card-head"><h3>Cardio</h3></div>
    ${blocks || '<p class="muted small">No cardio in this workout.</p>'}
    <div class="set-tools">
      <button class="btn small ghost" data-add-cardio="hiit">＋ HIIT</button>
      <button class="btn small ghost" data-add-cardio="z2">＋ Zone 2</button>
    </div>
  </div>`;
}

// Bottom sheet listing all exercises, with search. Calls onPick(exercise).
export function pickExercise(store, onPick, { title = 'Add exercise' } = {}) {
  const list = Object.values(store.program.exercises).filter(x => !x.archived).sort((a, b) => a.name.localeCompare(b.name));
  openSheet(`
    <h2>${esc(title)}</h2>
    <input class="search" placeholder="Search…" data-q>
    <div class="pick-list">
      ${list.map(x => `<button class="pick-row" data-pick="${esc(x.id)}"><span>${esc(x.name)}</span><span class="muted small">${esc(x.primary.join(', '))}</span></button>`).join('')}
    </div>
    <p class="muted small">New exercises are created on the Program page.</p>
  `, (sheet, close) => {
    $('[data-q]', sheet).addEventListener('input', e => {
      const q = e.target.value.toLowerCase();
      $$('[data-pick]', sheet).forEach(b => { b.hidden = !b.textContent.toLowerCase().includes(q); });
    });
    sheet.addEventListener('click', e => {
      const b = e.target.closest('[data-pick]');
      if (!b) return;
      close();
      onPick(store.program.exercises[b.dataset.pick]);
    });
  });
}
