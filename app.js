const state = { modules: [], selectedModule: -1, selectedLesson: -1, exactSearchModule: -1 };

const elements = {
  search: document.querySelector('#module-search'),
  list: document.querySelector('#module-list'),
  panel: document.querySelector('#lesson-panel'),
  moduleCount: document.querySelector('#module-count'),
  lessonTotal: document.querySelector('#lesson-total'),
};

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

function lessonHeading(lesson) {
  return lesson.group
    ? `Урок ${lesson.number} (${lesson.group}): ${lesson.title}`
    : `Урок ${lesson.number}: ${lesson.title}`;
}

function normalizeSearch(value) {
  return value.toLocaleLowerCase('ru-RU').trim().replace(/\s+/g, ' ');
}

function findExactLesson(query) {
  const normalized = normalizeSearch(query);
  for (const [moduleIndex, module] of state.modules.entries()) {
    const prefix = `${normalizeSearch(module.name)} `;
    if (!normalized.startsWith(prefix)) continue;
    const lessonNumber = normalized.slice(prefix.length);
    if (!/^\d+$/.test(lessonNumber)) continue;
    const lessonIndex = module.lessons.findIndex((lesson) => lesson.number === Number(lessonNumber));
    if (lessonIndex !== -1) return { moduleIndex, lessonIndex };
  }
  return null;
}

function renderModules() {
  const query = elements.search.value.trim().toLocaleLowerCase('ru-RU');
  const filtered = state.modules
    .map((module, index) => ({ module, index }))
    .filter(({ module }, index) => state.exactSearchModule >= 0
      ? index === state.exactSearchModule
      : !query || module.name.toLocaleLowerCase('ru-RU').includes(query)
      || module.lessons.some((lesson) => lesson.title.toLocaleLowerCase('ru-RU').includes(query)));

  elements.moduleCount.textContent = filtered.length;
  if (!filtered.length) {
    elements.list.innerHTML = '<div class="empty-list">Ничего не найдено. Попробуйте другой запрос.</div>';
    return;
  }

  elements.list.innerHTML = filtered.map(({ module, index }) => {
    const selected = index === state.selectedModule;
    return `<button class="module-card${selected ? ' selected' : ''}" type="button" data-module="${index}" aria-pressed="${selected}">
      <span class="module-name">${escapeHtml(module.name)}</span>
      <span class="module-lessons">${module.lessons.length} ур.</span>
    </button>`;
  }).join('');
}

function renderLessonPanel() {
  const module = state.modules[state.selectedModule];
  const lesson = module?.lessons[state.selectedLesson];
  if (!module || !lesson) {
    elements.panel.innerHTML = '<div class="panel-empty">Выберите модуль, чтобы посмотреть уроки и текст отчёта.</div>';
    return;
  }

  const lessonButtons = module.lessons.map((item, index) => {
    const group = item.group ? `<span class="lesson-track">${escapeHtml(item.group.replace(/\s*группа$/i, ''))}</span>` : '';
    return `<button class="lesson-chip${index === state.selectedLesson ? ' active' : ''}" type="button" data-lesson="${index}" aria-label="Урок ${item.number}${item.group ? `, ${escapeHtml(item.group)}` : ''}" title="${escapeHtml(item.title)}">${item.number}${group}</button>`;
  }).join('');

  elements.panel.innerHTML = `<header class="panel-header">
      <div class="panel-kicker">${escapeHtml(module.name)}</div>
      <h2>${escapeHtml(lesson.title)}</h2>
      <div class="panel-meta">${escapeHtml(lesson.group || 'Урок')} · № ${lesson.number}</div>
      <div class="lesson-chips" aria-label="Уроки модуля">${lessonButtons}</div>
    </header>
    <div class="report-preview">
      <div class="report-label">Текст отчёта</div>
      <div class="report-body">${escapeHtml(lesson.body || 'Для этого урока описание пока не добавлено.')}</div>
    </div>
    <footer class="panel-actions">
      <button class="module-action" type="button" data-copy="title">Копировать название урока</button>
      <button class="module-action primary" type="button" data-copy="report">Копировать отчёт</button>
      <div class="copy-feedback" id="copy-feedback" role="status" aria-live="polite"></div>
    </footer>`;
}

async function copy(text, successMessage) {
  const feedback = elements.panel.querySelector('#copy-feedback');
  try {
    await navigator.clipboard.writeText(text);
    feedback.textContent = successMessage;
    feedback.classList.remove('error');
  } catch {
    feedback.textContent = 'Не удалось скопировать';
    feedback.classList.add('error');
  }
}

elements.search.addEventListener('input', () => {
  const exact = findExactLesson(elements.search.value);
  state.exactSearchModule = exact?.moduleIndex ?? -1;
  if (exact) {
    state.selectedModule = exact.moduleIndex;
    state.selectedLesson = exact.lessonIndex;
  }
  renderModules();
  renderLessonPanel();
});

elements.list.addEventListener('click', (event) => {
  const moduleButton = event.target.closest('[data-module]');
  if (!moduleButton) return;
  state.selectedModule = Number(moduleButton.dataset.module);
  state.selectedLesson = state.modules[state.selectedModule].lessons.length ? 0 : -1;
  renderModules();
  renderLessonPanel();
});

elements.panel.addEventListener('click', (event) => {
  const lessonButton = event.target.closest('[data-lesson]');
  if (lessonButton) {
    state.selectedLesson = Number(lessonButton.dataset.lesson);
    renderLessonPanel();
    return;
  }

  const copyButton = event.target.closest('[data-copy]');
  if (!copyButton) return;
  const module = state.modules[state.selectedModule];
  const lesson = module.lessons[state.selectedLesson];
  const report = lesson.body ? `${lessonHeading(lesson)}\n${lesson.body}` : lessonHeading(lesson);
  const isTitle = copyButton.dataset.copy === 'title';
  copy(
    isTitle ? `${module.name} ${lesson.number} урок` : report,
    isTitle ? 'Название урока скопировано' : 'Отчёт скопирован',
  );
});

document.addEventListener('keydown', (event) => {
  if (event.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
    event.preventDefault();
    elements.search.focus();
  }
});

fetch('./data/reports.json')
  .then((response) => {
    if (!response.ok) throw new Error('Не удалось загрузить базу отчетов');
    return response.json();
  })
  .then((modules) => {
    state.modules = modules;
    elements.lessonTotal.textContent = modules.reduce((sum, module) => sum + module.lessons.length, 0);
    renderModules();
    renderLessonPanel();
  })
  .catch(() => {
    elements.list.innerHTML = '<div class="empty-list">Не удалось загрузить список модулей.</div>';
    elements.panel.innerHTML = '<div class="panel-empty">Не удалось загрузить текст отчёта.</div>';
  });
