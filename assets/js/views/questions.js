import { getSubject, getQuestions } from '../content.js';
import { store } from '../store.js';
import { esc, md, mdInline, progressBar, pct } from '../utils.js';

const STATUSES = [
  ['known', 'Знаю', 'ok'],
  ['review', 'Повторить', 'warn'],
  ['unknown', 'Не знаю', 'bad'],
];

export async function renderQuestions(app, subjectId, params) {
  const s = await getSubject(subjectId);
  const questions = await getQuestions(s);
  const byId = new Map(questions.map((q) => [String(q.id), q]));
  const topicTitle = Object.fromEntries(s.topics.map((t) => [t.id, t.title]));
  // Официальные билеты (если есть): [{ n, q: [id] }]
  const tickets = (s.tickets?.list || [])
    .map((t) => ({ n: t.n, qs: t.q.map((id) => byId.get(String(id))).filter(Boolean) }))
    .filter((t) => t.qs.length);
  const hasTickets = tickets.length > 0;
  // Подготовка по темам (сферам): [{ id, title, titleEn, intro, terms, q: [id] }]
  const spheres = (s.spheres || [])
    .map((sp) => ({ ...sp, qs: (sp.q || []).map((id) => byId.get(String(id))).filter(Boolean) }))
    .filter((sp) => sp.qs.length);
  const hasSpheres = spheres.length > 0;
  // «Билет 7, вопрос 2» — чтобы в темах было видно, откуда вопрос
  const ticketPos = new Map();
  tickets.forEach((t) => t.qs.forEach((q, i) => ticketPos.set(String(q.id), `${t.n}.${i + 1}`)));
  const openSpheres = new Set();

  let filter = 'all';
  const VIEWS = ['spheres', 'tickets', 'list'].filter((v) => (v === 'spheres' ? hasSpheres : v === 'tickets' ? hasTickets : true));
  let view = VIEWS[0];
  try { const v = localStorage.getItem('qa-view'); if (VIEWS.includes(v)) view = v; } catch { /* ignore */ }
  const ptopic = params?.get('topic');
  if (ptopic && spheres.some((sp) => sp.id === ptopic)) { view = 'spheres'; openSpheres.add(ptopic); }
  let drawn = null; // номер вытянутого билета
  let openId = null;
  let showAnswers = view !== 'list'; // в билетах и темах ответы раскрыты сразу
  // Язык кратких ответов: en / ru / both (рядом). Термины в русской версии — на английском.
  const hasRu = questions.some((q) => q.shortRu);
  let lang = 'both';
  try { lang = localStorage.getItem('qa-lang') || 'both'; } catch { /* ignore */ }
  if (!['en', 'ru', 'both'].includes(lang)) lang = 'both';
  const pn = Number(params?.get('t'));
  if (hasTickets && tickets.some((t) => t.n === pn)) drawn = pn;

  const statusOf = (q) => store.questionStatus(s.id, q.id) || 'none';
  const count = (st) => questions.filter((q) => statusOf(q) === st).length;
  const passes = (q) => filter === 'all' || statusOf(q) === filter;

  function shortHTML(q) {
    const en = `<div class="prose short-answer" lang="en">${md(q.short)}</div>`;
    if (!hasRu || !q.shortRu || lang === 'en') return en;
    const ru = `<div class="prose short-answer ru" lang="ru">${md(q.shortRu)}</div>`;
    if (lang === 'ru') return ru;
    return `<div class="answer-pair"><div><span class="lang-tag">EN</span>${en}</div><div><span class="lang-tag">RU · термины EN</span>${ru}</div></div>`;
  }

  function qaHTML(q, num) {
    const st = store.questionStatus(s.id, q.id);
    const stMeta = STATUSES.find(([k]) => k === st);
    return `<details class="qa" data-id="${esc(q.id)}" ${showAnswers || openId === q.id ? 'open' : ''}>
      <summary>
        <span class="row-num">${esc(num)}</span>
        <span class="grow"><span class="row-title" style="font-weight:500">${mdInline(hasRu && lang === 'ru' && q.qRu ? q.qRu : q.q)}</span>${hasRu && lang === 'both' && q.qRu ? `<div class="row-ru">${mdInline(q.qRu)}</div>` : ''}${q.topic && topicTitle[q.topic] ? `<div class="row-sub">${esc(topicTitle[q.topic])}</div>` : ''}</span>
        ${store.note(s.id, q.id) ? '<span class="tag">заметка</span>' : ''}
        ${stMeta ? `<span class="tag ${stMeta[2]}">${stMeta[1]}</span>` : ''}
        <span class="chev" aria-hidden="true">›</span>
      </summary>
      <div class="answer">
        ${q.short ? `${shortHTML(q)}
          ${q.a ? `<details class="full-answer"><summary>Подробный ответ</summary><div class="prose">${md(q.a)}</div></details>` : ''}`
        : q.a ? `<div class="prose">${md(q.a)}</div>` : '<p class="small muted">Ответ ещё не добавлен — подготовьте его сами и отметьте, насколько уверенно знаете.</p>'}
        ${q.topic && topicTitle[q.topic] ? `<p class="small" style="margin-top:var(--s3)"><a href="#/s/${esc(s.id)}/topic/${esc(q.topic)}">Открыть тему «${esc(topicTitle[q.topic])}»</a></p>` : ''}
        <div class="status-btns">
          ${STATUSES.map(([k, label, cls]) => `<button class="btn sm ${cls} ${st === k ? 'on' : ''}" type="button" data-set="${k}" data-q="${esc(q.id)}" aria-pressed="${st === k}">${label}</button>`).join('')}
        </div>
        <label class="note-box"><span class="label">Моя заметка</span>
          <textarea class="input" data-note="${esc(q.id)}" maxlength="5000" placeholder="Дополнение к ответу, что спросил преподаватель, что не забыть…">${esc(store.note(s.id, q.id))}</textarea>
        </label>
      </div>
    </details>`;
  }

  function ticketHTML(t, all = false) {
    const qs = all ? t.qs : t.qs.filter(passes);
    if (!qs.length) return '';
    const known = t.qs.filter((q) => statusOf(q) === 'known').length;
    return `<section class="ticket ${drawn === t.n ? 'drawn' : ''}" id="ticket-${t.n}">
      <div class="ticket-head">
        <h2>${all ? 'Вопросы билета' : `Билет № ${t.n}`}</h2>
        <span class="mono small ${known === t.qs.length ? 'ok-text' : 'muted'}">${known}/${t.qs.length} знаю</span>
      </div>
      ${qs.map((q) => qaHTML(q, `${t.qs.indexOf(q) + 1}`)).join('')}
    </section>`;
  }

  function sphereHTML(sp, i) {
    const qs = sp.qs.filter(passes);
    if (!qs.length) return '';
    const known = sp.qs.filter((q) => statusOf(q) === 'known').length;
    return `<details class="sphere" data-sphere="${esc(sp.id)}" ${openSpheres.has(sp.id) ? 'open' : ''}>
      <summary>
        <span class="row-num">${i + 1}</span>
        <span class="grow"><span class="sphere-title">${esc(sp.title)}</span>
          <span class="row-sub">${esc(sp.titleEn || '')} · ${sp.qs.length} вопр.</span></span>
        <span class="mono small ${known === sp.qs.length ? 'ok-text' : 'muted'}">${known}/${sp.qs.length}</span>
        <span class="chev" aria-hidden="true">›</span>
      </summary>
      <div class="sphere-body">
        ${sp.intro ? `<p class="small">${esc(sp.intro)}</p>` : ''}
        ${sp.terms?.length ? `<p class="sphere-terms"><span class="label">Термины</span> ${sp.terms.map((t) => `<span class="tag">${esc(t)}</span>`).join(' ')}</p>` : ''}
        ${qs.map((q) => qaHTML(q, ticketPos.get(String(q.id)) || String(q.id))).join('')}
      </div>
    </details>`;
  }

  const hasShort = questions.some((q) => q.short);
  function planHTML() {
    if (hasSpheres && !drawn && view === 'spheres') {
      const order = [...spheres].sort((a, b) => b.qs.length - a.qs.length).slice(0, 3).map((sp) => `${esc(sp.title)} (${sp.qs.length})`).join(', ');
      return `<details class="prep-plan" ${questions.every((q) => statusOf(q) === 'none') ? 'open' : ''}>
        <summary><b>Как готовиться по темам</b> <span class="small muted">· ${spheres.length} тем вместо ${tickets.length || questions.length} билетов</span></summary>
        <ol>
          <li><b>Начните с больших тем</b>: ${order}. Они дают больше половины вопросов.</li>
          <li><b>В каждой теме</b>: прочитайте вводную и термины, затем краткие ответы. Похожие вопросы отвечаются одними и теми же терминами и примерами. Отмечайте «Знаю» / «Повторить».</li>
          <li><b>Проверьте себя</b>: «Скрыть ответы» и вспомните ответы по теме, потом «Вытянуть билет» для смешанной проверки.</li>
          <li><b>Добейте слабые</b>: фильтр «Повторить» и «Не знаю».</li>
        </ol>
        <p class="small muted">Номер у вопроса — билет и вопрос в нём (7.2 = билет № 7, вопрос 2).</p>
      </details>`;
    }
    if (!hasTickets || drawn || view !== 'tickets') return '';
    const left = questions.filter((q) => statusOf(q) !== 'known').length;
    return `<details class="prep-plan" ${questions.every((q) => statusOf(q) === 'none') ? 'open' : ''}>
      <summary><b>Как быстро подготовиться ко всем билетам</b> <span class="small muted">· 2–3 часа</span></summary>
      <ol>
        <li><b>Прочитать все билеты кратко</b> (≈40 мин). ${hasShort ? 'У каждого вопроса краткий ответ: тезис, 3–4 пункта и пример. Подробный — по кнопке.' : ''} Сразу отмечайте «Знаю» / «Повторить» / «Не знаю».</li>
        <li><b>Вытянуть 8–10 билетов</b> (≈60 мин). На каждый 5 минут: напишите тезисы трёх ответов от руки, потом «Показать ответы» и сверьтесь.</li>
        <li><b>Добить слабые</b> (≈30 мин): фильтр «Повторить» и «Не знаю» ниже. Осталось: <span class="mono">${left}</span> из ${questions.length}.</li>
        <li><b>Утром</b> (≈15 мин): <a href="#/s/${esc(s.id)}/cheatsheet">шпаргалки лекций</a> и ещё 2–3 билета.</li>
      </ol>
      <p class="small muted">Схема письменного ответа: определение → 3 ключевых пункта → пример (лучше из Казахстана) → вывод одной фразой.</p>
    </details>`;
  }

  function bodyHTML() {
    if (!questions.length) return '<div class="empty">Вопросов пока нет.</div>';
    if (drawn) {
      const t = tickets.find((x) => x.n === drawn);
      return `<div class="drawn-bar">
          <p class="small">Ответьте на 3 вопроса вслух или письменно, потом нажмите «Показать ответы» и сверьтесь.</p>
          <div class="btn-row">
            <button class="btn sm ${showAnswers ? '' : 'primary'}" type="button" data-toggle-answers>${showAnswers ? 'Скрыть ответы' : 'Показать ответы'}</button>
            <button class="btn sm ${showAnswers ? 'primary' : ''}" type="button" data-draw>Другой билет</button>
            <button class="btn sm" type="button" data-all-tickets>Все билеты</button>
          </div>
        </div>
        ${ticketHTML(t, true)}`;
    }
    if (view === 'spheres') {
      const html = spheres.map((sp, i) => sphereHTML(sp, i)).join('');
      return html || '<div class="empty">В этой категории вопросов нет.</div>';
    }
    if (view === 'tickets') {
      const html = tickets.map((t) => ticketHTML(t)).join('');
      return html || '<div class="empty">В этой категории вопросов нет.</div>';
    }
    const visible = questions.filter(passes);
    return visible.length ? visible.map((q) => qaHTML(q, String(q.id).padStart(2, '0'))).join('')
      : '<div class="empty">В этой категории вопросов нет.</div>';
  }

  function draw() {
    const known = count('known');
    app.innerHTML = `
      <div class="breadcrumbs"><a href="#/">Предметы</a> / <a href="#/s/${esc(s.id)}">${esc(s.title)}</a></div>
      <div class="page-head" style="margin-bottom:var(--s5)">
        <span class="label">Билеты${hasTickets ? ` · ${tickets.length} билетов по ${tickets[0].qs.length} вопроса` : ''}</span>
        <h1>${drawn ? `Билет № ${drawn}` : 'Вопросы к экзамену'}</h1>
        ${hasTickets && s.tickets.source && !drawn ? `<p class="small muted">${esc(s.tickets.source)}</p>` : ''}
        ${drawn ? '' : `<div class="head-progress">${progressBar(pct(known, questions.length), `${known}/${questions.length}`)}</div>`}
      </div>
      ${planHTML()}
      ${hasRu ? `<div class="lang-switch" role="group" aria-label="Язык ответов"><span class="small muted">Ответы:</span>
        ${[['en', 'EN'], ['ru', 'RU'], ['both', 'EN + RU']].map(([k, l]) => `<button type="button" class="btn sm ${lang === k ? 'on' : ''}" aria-pressed="${lang === k}" data-lang="${k}">${l}</button>`).join('')}
      </div>` : ''}
      ${drawn ? '' : `<div class="toolbar">
        ${VIEWS.length > 1 ? `<div class="tabs" role="tablist">
          ${VIEWS.map((v) => `<button type="button" data-view="${v}" class="${view === v ? 'active' : ''}">${{ spheres: 'По темам', tickets: 'По билетам', list: 'Все подряд' }[v]}</button>`).join('')}
        </div>` : ''}
        <div class="btn-row">
          ${view !== 'list' ? `<button class="btn sm" type="button" data-toggle-answers>${showAnswers ? 'Скрыть ответы' : 'Показать ответы'}</button>` : ''}
          <button class="btn sm primary" type="button" data-draw>${hasTickets ? 'Вытянуть билет' : 'Случайный вопрос'}</button>
        </div>
      </div>
      <div class="tabs filter-tabs" role="tablist">
        <button type="button" data-filter="all" class="${filter === 'all' ? 'active' : ''}">Все<span class="count">${questions.length}</span></button>
        ${STATUSES.map(([k, label]) => `<button type="button" data-filter="${k}" class="${filter === k ? 'active' : ''}">${label}<span class="count">${count(k)}</span></button>`).join('')}
        <button type="button" data-filter="none" class="${filter === 'none' ? 'active' : ''}">Без отметки<span class="count">${count('none')}</span></button>
      </div>`}
      ${bodyHTML()}
    `;

    app.querySelectorAll('[data-filter]').forEach((b) => b.addEventListener('click', () => { filter = b.dataset.filter; draw(); }));
    app.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => {
      lang = b.dataset.lang;
      try { localStorage.setItem('qa-lang', lang); } catch { /* ignore */ }
      draw();
    }));
    app.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => { view = b.dataset.view; showAnswers = view !== 'list';
      try { localStorage.setItem('qa-view', view); } catch { /* ignore */ }
      draw();
    }));
    app.querySelectorAll('details.sphere').forEach((d) => d.addEventListener('toggle', () => {
      if (d.open) openSpheres.add(d.dataset.sphere); else openSpheres.delete(d.dataset.sphere);
    }));
    app.querySelectorAll('[data-toggle-answers]').forEach((b) => b.addEventListener('click', () => { showAnswers = !showAnswers; openId = null; draw(); }));
    app.querySelectorAll('[data-all-tickets]').forEach((b) => b.addEventListener('click', () => { drawn = null; openId = null; showAnswers = true; draw(); scrollTo(0, 0); }));
    app.querySelectorAll('[data-set]').forEach((b) => b.addEventListener('click', () => {
      const cur = store.questionStatus(s.id, b.dataset.q);
      store.setQuestionStatus(s.id, b.dataset.q, cur === b.dataset.set ? null : b.dataset.set);
      openId = b.dataset.q;
      draw();
    }));
    app.querySelectorAll('[data-note]').forEach((ta) => {
      let t;
      ta.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => store.setNote(s.id, ta.dataset.note, ta.value), 400); });
      ta.addEventListener('blur', () => { clearTimeout(t); if (ta.value !== store.note(s.id, ta.dataset.note)) store.setNote(s.id, ta.dataset.note, ta.value); });
    });
    app.querySelectorAll('details.qa').forEach((d) => d.addEventListener('toggle', () => {
      if (showAnswers) return; // все и так раскрыты
      if (d.open) openId = d.dataset.id;
      else if (openId === d.dataset.id) openId = null;
    }));
    app.querySelectorAll('[data-draw]').forEach((b) => b.addEventListener('click', () => {
      if (hasTickets) {
        // Сначала билеты, где ещё не всё «знаю»; не повторяем текущий
        const notDone = tickets.filter((t) => t.qs.some((q) => statusOf(q) !== 'known') && t.n !== drawn);
        const pool = notDone.length ? notDone : tickets.filter((t) => t.n !== drawn);
        const src = pool.length ? pool : tickets;
        drawn = src[Math.floor(Math.random() * src.length)].n;
        openId = null;
        showAnswers = false; // сначала ответить самому
        draw();
        scrollTo(0, 0);
        return;
      }
      const pool = questions.filter((q) => statusOf(q) !== 'known');
      const src = pool.length ? pool : questions;
      if (!src.length) return;
      const q = src[Math.floor(Math.random() * src.length)];
      filter = 'all';
      openId = q.id;
      draw();
      app.querySelector(`details.qa[data-id="${CSS.escape(q.id)}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }));
  }

  draw();
}
