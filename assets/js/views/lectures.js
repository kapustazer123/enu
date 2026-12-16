// Конспекты лекций: список и страница лекции с вкладками «Конспект» / «Слайды».

import { getSubject, getLectures } from '../content.js';
import { store } from '../store.js';
import { esc, md } from '../utils.js';

const readId = (l) => `lec-${l.id}`;
const label = (l) => (l.number ? `Лекция ${l.number}` : 'Лекция');

/** Строки списка лекций — используются и на странице предмета. */
export function lectureRowsHTML(s, lectures) {
  return `<ul class="rows">${lectures.map((l, i) => {
    const read = store.isTaskDone(s.id, readId(l));
    return `<li><a class="row" href="#/s/${esc(s.id)}/lecture/${esc(l.id)}">
      <span class="row-num">${l.number ? `Л${l.number}` : String(i + 1).padStart(2, '0')}</span>
      <span class="grow"><span class="row-title">${esc(l.title)}</span>${l.subtitle ? `<div class="row-sub">${esc(l.subtitle)}${l.slidesCount ? ` · ${l.slidesCount} слайдов` : ''}</div>` : ''}</span>
      <span class="row-end">${read ? '<span class="tick">✓ прочитано</span>' : ''}</span>
    </a></li>`;
  }).join('')}</ul>`;
}

export async function renderLectures(app, subjectId) {
  const s = await getSubject(subjectId);
  const data = await getLectures(s);
  if (!data) throw new Error('Для этого предмета нет конспектов лекций');
  const read = data.lectures.filter((l) => store.isTaskDone(s.id, readId(l))).length;
  app.innerHTML = `
    <div class="breadcrumbs"><a href="#/">Предметы</a> / <a href="#/s/${esc(s.id)}">${esc(s.title)}</a></div>
    <div class="page-head">
      <span class="label">Конспекты лекций</span>
      <h1>Лекции курса</h1>
      <p class="lead">Шпаргалка, конспект и текст презентации к каждой лекции. Прочитано: <span class="mono">${read}/${data.lectures.length}</span>.</p>
      ${data.lectures.some((l) => l.short) ? `<div class="btn-row"><a class="btn primary" href="#/s/${esc(s.id)}/cheatsheet">Все шпаргалки одной страницей</a></div>` : ''}
    </div>
    ${lectureRowsHTML(s, data.lectures)}
  `;
}

export async function renderLecture(app, subjectId, lectureId, params) {
  const s = await getSubject(subjectId);
  const data = await getLectures(s);
  if (!data) throw new Error('Для этого предмета нет конспектов лекций');
  const idx = data.lectures.findIndex((l) => l.id === lectureId);
  if (idx < 0) throw new Error(`Лекция «${lectureId}» не найдена`);
  const l = data.lectures[idx];
  const prev = data.lectures[idx - 1];
  const next = data.lectures[idx + 1];
  const want = params?.get('tab');
  let tab = want === 'slides' || !l.notes ? 'slides' : want === 'short' && l.short ? 'short' : 'notes';
  // Вкладка запоминается при листании лекций
  try { const saved = sessionStorage.getItem('lecture-tab'); if (!want && saved && (saved !== 'short' || l.short)) tab = saved; } catch { /* ignore */ }

  const draw = () => {
    const read = store.isTaskDone(s.id, readId(l));
    app.innerHTML = `
      <div class="breadcrumbs"><a href="#/">Предметы</a> / <a href="#/s/${esc(s.id)}">${esc(s.title)}</a> / <a href="#/s/${esc(s.id)}/lectures">Конспекты</a></div>
      <span class="label" style="display:block;margin-bottom:var(--s2)">${esc(label(l))} · ${idx + 1} из ${data.lectures.length}</span>
      <h1>${esc(l.title)}</h1>
      ${l.subtitle ? `<p class="lead" style="margin-top:0">${esc(l.subtitle)}</p>` : ''}
      <div class="tabs" role="tablist">
        ${l.short ? `<button type="button" role="tab" data-tab="short" class="${tab === 'short' ? 'active' : ''}" aria-selected="${tab === 'short'}">Шпаргалка</button>` : ''}
        ${l.notes ? `<button type="button" role="tab" data-tab="notes" class="${tab === 'notes' ? 'active' : ''}" aria-selected="${tab === 'notes'}">Конспект</button>` : ''}
        ${l.slides ? `<button type="button" role="tab" data-tab="slides" class="${tab === 'slides' ? 'active' : ''}" aria-selected="${tab === 'slides'}">Слайды<span class="count">${l.slidesCount || ''}</span></button>` : ''}
      </div>
      <article class="prose sheet ${tab === 'slides' ? 'slides-text' : 'konspekt'} ${tab === 'short' ? 'cheat' : ''}">${md(tab === 'short' ? l.short : tab === 'notes' ? l.notes : l.slides)}</article>
      ${tab === 'notes' && l.notesRu ? `<details class="orig-notes"><summary>Оригинал конспекта (RU)</summary><div class="prose konspekt-ru">${md(l.notesRu)}</div></details>` : ''}
      <div class="btn-row">
        <button class="btn ${read ? 'ok on' : 'primary'}" id="toggle-read" type="button">${read ? '✓ Прочитано' : 'Отметить как прочитанное'}</button>
      </div>
      <nav class="pager" aria-label="Лекции">
        ${prev ? `<a href="#/s/${esc(s.id)}/lecture/${esc(prev.id)}"><span class="label">← Предыдущая</span><span class="pager-title">${esc(prev.title)}</span></a>` : ''}
        ${next
          ? `<a class="next" href="#/s/${esc(s.id)}/lecture/${esc(next.id)}"><span class="label">Следующая →</span><span class="pager-title">${esc(next.title)}</span></a>`
          : `<a class="next" href="#/s/${esc(s.id)}/lectures"><span class="label">Это последняя лекция</span><span class="pager-title">Все конспекты →</span></a>`}
      </nav>
    `;
    app.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
      tab = b.dataset.tab;
      try { sessionStorage.setItem('lecture-tab', tab); } catch { /* ignore */ }
      draw();
    }));
    app.querySelector('#toggle-read').addEventListener('click', () => { store.setTaskDone(s.id, readId(l), !read); draw(); });
  };
  draw();
}

/** Все шпаргалки курса на одной странице — для быстрого повторения перед экзаменом. */
export async function renderCheatsheet(app, subjectId) {
  const s = await getSubject(subjectId);
  const data = await getLectures(s);
  const list = (data?.lectures || []).filter((l) => l.short);
  if (!list.length) throw new Error('Для этого предмета нет шпаргалок');
  app.innerHTML = `
    <div class="breadcrumbs"><a href="#/">Предметы</a> / <a href="#/s/${esc(s.id)}">${esc(s.title)}</a> / <a href="#/s/${esc(s.id)}/lectures">Конспекты</a></div>
    <div class="page-head">
      <span class="label">Шпаргалки · ${list.length} лекций</span>
      <h1>Весь курс коротко</h1>
      <p class="lead">Самое главное из каждой лекции. Подробнее — по ссылке на лекцию.</p>
    </div>
    ${list.map((l) => `
      <section class="cheat-item">
        <h2><a href="#/s/${esc(s.id)}/lecture/${esc(l.id)}">${l.number ? `<span class="mono muted small">Л${l.number}</span> ` : ''}${esc(l.title)}</a></h2>
        <div class="prose konspekt cheat">${md(l.short)}</div>
      </section>`).join('')}
  `;
}
