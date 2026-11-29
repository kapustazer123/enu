import { getSubject, getWeeks, getTimetable } from '../content.js';
import { weekHTML, bindTaskChecks } from './weeks.js';
import { subjectMidtermsHTML } from './midterms.js';
import { currentWeekNumber } from '../timetable.js';
import { subjectStats } from '../progress.js';
import { store } from '../store.js';
import { esc, md, formatDate, daysUntil, daysBadge, progressBar, pct } from '../utils.js';
import { isWeak } from './quiz.js';
import { getLessonLinks } from '../links.js';
import { dayIndex } from '../timetable.js';

export async function renderSubject(app, id) {
  const s = await getSubject(id);
  const [st, linkData, plan, tt] = await Promise.all([subjectStats(s), getLessonLinks(), getWeeks(s).catch(() => null), getTimetable().catch(() => null)]);
  const curWeek = currentWeekNumber(tt);
  const thisWeek = plan && curWeek ? plan.weeks.find((w) => w.week === curWeek) : null;
  const nextWeek = plan && curWeek ? plan.weeks.find((w) => w.week === curWeek + 1) : null;
  const myLinks = linkData.links.filter((l) => l.subject === s.id).sort((a, b) => dayIndex(a.day) - dayIndex(b.day) || a.start.localeCompare(b.start));
  const days = daysUntil(s.exam?.date);
  const weakCount = Object.values(store.allAnswerStats(s.id)).filter(isWeak).length;

  app.innerHTML = `
    <div class="breadcrumbs"><a href="#/">Предметы</a></div>
    <div class="page-head" style="--subject:${esc(s.color || '')}">
      <span class="label">${esc(s.exam?.type || 'Экзамен')} · ${esc(formatDate(s.exam?.date))}</span>
      <h1>${esc(s.title)}</h1>
      <div class="meta">
        ${s.code ? `<span class="mono">${esc(s.code)}</span>` : ''}
        ${daysBadge(days)}
        ${s.exam?.place ? `<span>${esc(s.exam.place)}</span>` : ''}
        ${s.teacher ? `<span>${esc(s.teacher)}</span>` : ''}
      </div>
      ${s.description ? `<div class="lead" style="margin-top:var(--s4)">${md(s.description)}</div>` : ''}
      <div class="head-progress">${progressBar(st.readiness, `${st.readiness}% готов`)}</div>
    </div>

    ${myLinks.length ? `<section class="section">
      <div class="section-head"><h2>Онлайн-занятия</h2></div>
      <ul class="rows">${myLinks.map((l) => `<li><a class="row" href="${esc(l.url)}" target="_blank" rel="noopener">
        <span class="row-num">${['', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'][dayIndex(l.day)]}</span>
        <span class="grow"><span class="row-title">${esc(l.type || 'Занятие')}</span><div class="row-sub mono">${esc(l.start)}${l.end ? `–${esc(l.end)}` : ''}${l.platform ? ` · ${esc(l.platform)}` : ''}</div></span>
        <span class="row-end"><strong style="color:var(--primary)">подключиться ↗</strong></span>
      </a></li>`).join('')}</ul>
    </section>` : ''}

    ${thisWeek ? `<section class="section this-week">
      <div class="section-head" style="border-bottom:0"><h2>${nextWeek ? 'Эта и следующая неделя' : 'На этой неделе'}</h2><span class="aside"><a href="#/s/${esc(s.id)}/weeks">весь план по неделям</a></span></div>
      ${weekHTML(s, thisWeek, { tt, current: curWeek, compact: true })}
      ${nextWeek ? weekHTML(s, nextWeek, { tt, current: curWeek, compact: true }) : ''}
    </section>` : ''}

    ${subjectMidtermsHTML(s)}

    <section class="section">
      <div class="section-head"><h2>Материалы</h2><span class="aside mono">${st.topics.done} из ${st.topics.total} изучено</span></div>
      ${s.topics.length ? `<ul class="rows">${s.topics.map((t, i) => {
        const done = store.isTopicDone(s.id, t.id);
        return `<li><a class="row" href="#/s/${esc(s.id)}/topic/${esc(t.id)}">
          <span class="row-num">${String(i + 1).padStart(2, '0')}</span>
          <span class="grow"><span class="row-title">${esc(t.title)}</span>${t.summary ? `<div class="row-sub">${esc(t.summary)}</div>` : ''}</span>
          <span class="row-end">${done ? '<span class="tick">✓ изучено</span>' : ''}</span>
        </a></li>`;
      }).join('')}</ul>` : '<div class="empty">Материалы ещё не добавлены.</div>'}
    </section>

    <section class="section">
      <div class="section-head"><h2>Квизы</h2>${st.quizzes.total ? `<span class="aside">средний лучший результат <span class="mono">${st.quizzes.avgBest}%</span></span>` : ''}</div>
      ${s.quizzes.length ? `<ul class="rows">${s.quizzes.map((q, i) => {
        const r = store.quizResult(s.id, q.id);
        const cls = !r ? '' : r.best >= 80 ? 'ok' : r.best >= 50 ? 'warn' : 'bad';
        return `<li><a class="row" href="#/s/${esc(s.id)}/quiz/${esc(q.id)}">
          <span class="row-num">К${i + 1}</span>
          <span class="grow"><span class="row-title">${esc(q.title)}</span>${q.description ? `<div class="row-sub">${esc(q.description)}</div>` : ''}</span>
          <span class="row-end">${r ? `<span class="tag ${cls}">лучший ${r.best}%</span>` : 'не пройден'}</span>
        </a></li>`;
      }).join('')}${weakCount ? `<li><a class="row" href="#/s/${esc(s.id)}/quiz/weak">
          <span class="row-num" style="color:var(--bad)">!</span>
          <span class="grow"><span class="row-title">Мои слабые места</span><div class="row-sub">Вопросы, в которых вы ошибались. Вопрос уходит из списка после двух верных ответов подряд.</div></span>
          <span class="row-end"><span class="tag bad">${weakCount}</span></span>
        </a></li>` : ''}</ul>` : '<div class="empty">Квизов пока нет.</div>'}
    </section>

    <div class="sheet-grid">
      ${plan ? `<a class="sheet" href="#/s/${esc(s.id)}/weeks">
        <span class="label">Силлабус</span>
        <h3>План по неделям</h3>
        <p class="small muted">Лекции, практика и СРО на каждую неделю${plan.weeks.some((w) => w.siw) ? ', отметки «сдано»' : ''}.</p>
        <span class="small mono muted">${plan.weeks.length} недель${curWeek ? ` · сейчас ${curWeek}-я` : ''}</span>
      </a>` : ''}
      <a class="sheet" href="#/s/${esc(s.id)}/questions">
        <span class="label">Билеты</span>
        <h3>Вопросы к экзамену</h3>
        <p class="small muted">Ответы на билеты и отметки «знаю / повторить / не знаю».</p>
        ${st.questions.total ? progressBar(pct(st.questions.known, st.questions.total), `${st.questions.known}/${st.questions.total}`) : '<span class="small muted">Вопросов пока нет</span>'}
      </a>
      <a class="sheet" href="#/s/${esc(s.id)}/cards">
        <span class="label">Карточки</span>
        <h3>Термины и формулы</h3>
        <p class="small muted">Повторение по принципу «знаю / ещё раз».</p>
        ${st.cards.total ? progressBar(pct(st.cards.known, st.cards.total), `${st.cards.known}/${st.cards.total}`) : '<span class="small muted">Карточек пока нет</span>'}
      </a>
    </div>

    ${s.links.length ? `
      <section class="section">
        <div class="section-head"><h2>Ссылки</h2></div>
        <ul class="rows">${s.links.map((l) => `<li><a class="row" href="${esc(l.url)}" target="_blank" rel="noopener"><span class="grow row-title">${esc(l.title)}</span><span class="row-end">↗</span></a></li>`).join('')}</ul>
      </section>
    ` : ''}

    <div class="btn-row" style="margin-top:var(--s7)">
      <button class="btn quiet sm" id="reset" type="button">Сбросить прогресс по предмету</button>
    </div>
  `;

  bindTaskChecks(app, s);
  app.querySelector('#reset').addEventListener('click', () => {
    if (confirm(`Сбросить весь прогресс по предмету «${s.title}»?`)) {
      store.resetSubject(s.id);
      renderSubject(app, id);
    }
  });
}
