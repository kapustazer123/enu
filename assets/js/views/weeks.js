// План курса по неделям: лекция, практика, СРО — из силлабуса (content/<id>/weeks.json).

import { getSubject, getWeeks, getTimetable } from '../content.js';
import { store } from '../store.js';
import { esc, md } from '../utils.js';
import { currentWeekNumber, weekMonday } from '../timetable.js';

const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];

function weekRange(tt, n) {
  if (!tt?.semesterStart) return '';
  const a = weekMonday(tt, n); const b = new Date(a); b.setDate(a.getDate() + 5);
  return a.getMonth() === b.getMonth()
    ? `${a.getDate()}–${b.getDate()} ${MONTHS[b.getMonth()]}`
    : `${a.getDate()} ${MONTHS[a.getMonth()]} – ${b.getDate()} ${MONTHS[b.getMonth()]}`;
}

/** Блок одной недели. Используется и на странице предмета («На этой неделе»). */
export function weekHTML(s, w, { tt, current, compact = false } = {}) {
  const state = current == null ? '' : w.week < current ? 'past' : w.week === current ? 'now' : '';
  const taskId = `siw-${w.week}`;
  const done = store.isTaskDone(s.id, taskId);
  const cell = (label, item, extra = '') => item ? `
    <div class="wk-cell">
      <span class="label">${label}</span>
      <div class="wk-title">${esc(item.title)}</div>
      ${!compact && item.details ? `<div class="small muted">${esc(item.details)}</div>` : ''}
      ${!compact && item.task ? `<div class="small">${esc(item.task)}</div>` : ''}
      ${!compact && item.format ? `<div class="small muted">Формат: ${esc(item.format)}</div>` : ''}
      ${extra}
    </div>` : '';
  const siwExtra = w.siw ? `
      ${w.siw.deadline || w.siw.points ? `<div class="small muted">${[w.siw.deadline && `Срок: ${esc(w.siw.deadline)}`, w.siw.points && `Баллы: ${esc(w.siw.points)}`].filter(Boolean).join(' · ')}</div>` : ''}
      <label class="check-field small"><input type="checkbox" data-task="${taskId}" ${done ? 'checked' : ''}> Сдано</label>` : '';
  return `
    <section class="wk ${state}" id="week-${w.week}">
      <div class="wk-head">
        <span class="wk-num mono">${String(w.week).padStart(2, '0')}</span>
        <span class="small muted mono">${esc(weekRange(tt, w.week))}</span>
        ${state === 'now' ? '<span class="hl small">эта неделя</span>' : ''}
        ${current != null && w.week === current + 1 ? '<span class="tag">следующая неделя</span>' : ''}
        ${w.control ? `<span class="tag warn">${esc(w.control.length > 60 ? 'контроль' : w.control)}</span>` : ''}
      </div>
      ${!compact && w.control && w.control.length > 60 ? `<div class="small" style="margin:0 0 var(--s2)">${md(w.control)}</div>` : ''}
      <div class="wk-grid">
        ${cell('Лекция', w.lecture)}
        ${cell('Практика', w.practice)}
        ${cell('СРО', w.siw, siwExtra)}
      </div>
    </section>`;
}

export function bindTaskChecks(root, s) {
  root.querySelectorAll('[data-task]').forEach((cb) => cb.addEventListener('change', () => store.setTaskDone(s.id, cb.dataset.task, cb.checked)));
}

export async function renderWeeks(app, subjectId) {
  const s = await getSubject(subjectId);
  const [plan, tt] = await Promise.all([getWeeks(s), getTimetable().catch(() => null)]);
  if (!plan) throw new Error('Для этого предмета нет плана по неделям');
  const current = currentWeekNumber(tt);
  const siwTotal = plan.weeks.filter((w) => w.siw).length;
  const siwDone = plan.weeks.filter((w) => w.siw && store.isTaskDone(s.id, `siw-${w.week}`)).length;

  app.innerHTML = `
    <div class="breadcrumbs"><a href="#/">Предметы</a> / <a href="#/s/${esc(s.id)}">${esc(s.title)}</a></div>
    <div class="page-head">
      <span class="label">План курса</span>
      <h1>По неделям</h1>
      <p class="lead">Лекции, практические занятия и СРО из силлабуса.${current ? ` Сейчас <a href="#week-${current}" data-jump>${current}-я неделя</a>.` : ' Семестр завершён — идёт сессия.'}${siwTotal ? ` СРО сдано: <span class="mono" id="siw-count">${siwDone}/${siwTotal}</span>.` : ''}</p>
      ${plan.source ? `<p class="hint" style="margin:0">Источник: ${esc(plan.source)}</p>` : ''}
    </div>
    <div class="wk-list">${plan.weeks.map((w) => weekHTML(s, w, { tt, current })).join('')}</div>
  `;
  bindTaskChecks(app, s);
  app.querySelectorAll('[data-task]').forEach((cb) => cb.addEventListener('change', () => {
    const n = plan.weeks.filter((w) => w.siw && store.isTaskDone(s.id, `siw-${w.week}`)).length;
    const el = app.querySelector('#siw-count'); if (el) el.textContent = `${n}/${siwTotal}`;
  }));
  // Ссылка «N-я неделя» прокручивает к ней, не меняя адрес страницы
  app.querySelector('[data-jump]')?.addEventListener('click', (e) => {
    e.preventDefault();
    app.querySelector(`#week-${current}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}
