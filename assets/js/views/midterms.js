// Рубежные контроли (subject.midterms): таблица на «Сессии», блок на странице предмета, напоминание на главной.

import { esc, md, daysUntil, daysShort, formatRange, rangeStatus, parseDate } from '../utils.js';

const isPast = (m) => (daysUntil(m.end || m.start) ?? 0) < 0;

/** Все рубежки всех предметов, по дате начала. */
export function allMidterms(subjects) {
  return subjects.flatMap((s) => (s.midterms || []).map((m) => ({ s, m })))
    .sort((a, b) => (parseDate(a.m.start) - parseDate(b.m.start)) || a.s.title.localeCompare(b.s.title));
}

/** Таблица для страницы «Сессия». */
export function midtermRowsHTML(subjects) {
  // Сначала предстоящие, прошедшие — в конце
  const items = allMidterms(subjects).sort((a, b) => isPast(a.m) - isPast(b.m));
  if (!items.length) return '';
  return `
    <section class="section">
      <div class="section-head"><h2>Рубежные контроли</h2><span class="aside">из силлабусов и академического календаря</span></div>
      <div class="table-wrap"><table class="table stack">
        <thead><tr><th>Даты</th><th>Предмет</th><th>Контроль</th><th class="num">Осталось</th></tr></thead>
        <tbody>${items.map(({ s, m }) => `
          <tr class="${isPast(m) ? 'past' : ''}">
            <td class="mono small hide-sm" style="white-space:nowrap">${esc(formatRange(m.start, m.end))}</td>
            <td class="cell-main"><div class="subject-name" style="--subject:${esc(s.color || '')}"><span class="swatch"></span><span>
              <a href="#/s/${esc(s.id)}">${esc(s.title)}</a>
              <div class="sm-only small muted" style="font-weight:400">
                <div><span class="mono">${esc(formatRange(m.start, m.end))}</span> · ${rangeStatus(m.start, m.end)}</div>
                <div>${esc(m.name)}: ${esc(m.form)}</div>
                ${m.due && !isPast({ end: m.due }) ? `<div><strong>${esc(m.dueLabel || `Сдать до ${formatRange(m.due)}`)}</strong></div>` : ''}
              </div>
            </span></div></td>
            <td class="hide-sm"><strong>${esc(m.name)}</strong><div class="small muted">${esc(m.form)}</div>${m.due && !isPast({ end: m.due }) ? `<div class="small"><span class="hl">${esc(m.dueLabel || `Сдать до ${formatRange(m.due)}`)}</span></div>` : ''}</td>
            <td class="num small hide-sm" style="white-space:nowrap">${rangeStatus(m.start, m.end)}</td>
          </tr>`).join('')}
        </tbody>
      </table></div>
    </section>`;
}

/** Блок «Рубежный контроль» на странице предмета. */
export function subjectMidtermsHTML(s) {
  const list = s.midterms || [];
  if (!list.length) return '';
  return `
    <section class="section" id="midterms">
      <div class="section-head"><h2>Рубежный контроль</h2></div>
      ${list.map((m) => {
        const past = isPast(m);
        const dueSoon = m.due && !isPast({ end: m.due });
        return `<details class="qa rk ${past ? 'past' : ''}" ${!past ? 'open' : ''}>
          <summary>
            <span class="row-num">РК${esc(String(m.name).replace(/\D/g, '') || '')}</span>
            <span class="grow">
              <span class="row-title">${esc(m.form)}</span>
              <div class="row-sub"><span class="mono">${esc(formatRange(m.start, m.end))}</span> · ${m.week ? `${m.week}-я неделя · ` : ''}${rangeStatus(m.start, m.end)}</div>
              ${dueSoon ? `<div class="small" style="margin-top:var(--s1)"><span class="hl">${esc(m.dueLabel || `Сдать до ${formatRange(m.due)}`)}</span> · ${daysShort(daysUntil(m.due))}</div>` : ''}
            </span>
            ${m.details ? '<span class="chev" aria-hidden="true">›</span>' : ''}
          </summary>
          ${m.details ? `<div class="answer"><div class="prose">${md(m.details)}</div>
            ${m.quiz ? `<p style="margin-top:var(--s3)"><a class="btn sm primary" href="#/s/${esc(s.id)}/quiz/${esc(m.quiz)}">Пройти тренировочный тест</a></p>` : ''}
            ${!m.source ? '<p class="small muted">Силлабуса этой дисциплины нет — даты из академического календаря, форму уточните у преподавателя.</p>' : ''}
          </div>` : (!m.source ? '<div class="answer"><p class="small muted" style="margin:0">Силлабуса этой дисциплины нет — даты из академического календаря, форму уточните у преподавателя.</p></div>' : '')}
        </details>`;
      }).join('')}
    </section>`;
}

/** Напоминание на главной: ближайшие рубежки и сроки сдачи в пределах `days` дней. */
export function upcomingMidtermsHTML(subjects, days = 21) {
  const soon = allMidterms(subjects).filter(({ m }) => {
    if (isPast(m)) return false;
    const start = daysUntil(m.start); const due = m.due ? daysUntil(m.due) : null;
    return (start != null && start <= days) || (due != null && due >= 0 && due <= days);
  });
  if (!soon.length) return '';
  const first = soon[0].m;
  const dues = soon.filter(({ m }) => m.due && (daysUntil(m.due) ?? -1) >= 0);
  return `
    <a class="notice rk-notice" href="#/schedule">
      <strong>${esc(first.name)}</strong> · <span class="mono">${esc(formatRange(first.start, first.end))}</span> · ${rangeStatus(first.start, first.end)}
      ${dues.map(({ s, m }) => `<div class="small">${esc(s.title)}: <span class="hl">${esc(m.dueLabel || `сдать до ${formatRange(m.due)}`)}</span> — ${daysShort(daysUntil(m.due))}</div>`).join('')}
      <div class="small muted">Формы контроля по всем предметам — на странице «Сессия»</div>
    </a>`;
}
