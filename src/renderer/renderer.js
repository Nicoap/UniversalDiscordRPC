'use strict';

// ── База ───────────────────────────────────────────────────────────────
const $ = (id) => document.getElementById(id);
const api = window.universalRpc;

const ICONS = {
  play: '<path d="M6 4.5l14 7.5-14 7.5z"/>',
  stop: '<rect x="4.5" y="4.5" width="15" height="15" rx="2"/>',
  pause: '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  gamepad:
    '<line x1="6" x2="10" y1="11" y2="11"/><line x1="8" x2="8" y1="9" y2="13"/><line x1="15" x2="15.01" y1="12" y2="12"/><line x1="18" x2="18.01" y1="10" y2="10"/><path d="M17.32 5H6.68a4 4 0 0 0-3.978 3.59c-.006.052-.01.101-.017.152C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.545-.604-6.584-.685-7.258-.007-.05-.011-.1-.017-.151A4 4 0 0 0 17.32 5Z"/>',
  trash:
    '<path d="M3 6h18"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  share:
    '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" x2="15.42" y1="13.51" y2="17.49"/><line x1="15.41" x2="8.59" y1="6.51" y2="10.49"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
};

function ic(name, size = 14, filled = false) {
  const body = ICONS[name] || '';
  return (
    '<svg class="ic" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="' +
    (filled ? 'currentColor' : 'none') +
    '" stroke="' + (filled ? 'none' : 'currentColor') + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    body +
    '</svg>'
  );
}

// ── Toast ──────────────────────────────────────────────────────────────
let toastTimer = null;
function toast(msg, isError = false) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.toggle('error', isError);
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2500);
}

// ── Языки ──────────────────────────────────────────────────────────────
const I18N_RU = {
  nav: { skip: 'Перейти к содержимому', auto: 'Яндекс Музыка', manual: 'Ручной RPC', logs: 'Логи', settings: 'Настройки' },
  status: {
    disconnected: 'Discord не запущен',
    connecting: 'Подключение…',
    autoOk: 'Discord подключён · Яндекс Музыка',
    manualOk: 'Discord подключён · Ручной RPC',
    autoManualOk: 'Discord подключён · оба режима',
  },
  type: { playing: 'Играет', listening: 'Слушает', watching: 'Смотрит', competing: 'Соревнуется' },
  auto: {
    cardTitle: 'Подключение',
    session: 'Медиа-сессия',
    sessionHint: '«Яндекс Музыка» — рекомендуемая сессия. «Любая сессия» берёт текущую сессию Windows и может показать YouTube.',
    sessionDefault: 'Яндекс Музыка',
    sessionAuto: 'Любая сессия (Windows)',
    buttonMode: 'Кнопки в активности',
    btnBoth: 'Веб и приложение',
    btnWeb: 'Только веб',
    btnApp: 'Только приложение',
    btnNone: 'Без кнопок',
    startBtn: 'Включить',
    stopBtn: 'Остановить',
    refreshSessions: 'Обновить сессии',
    stoppedHint: 'Отслеживание выключено',
    runningHint: 'Активность обновляется автоматически',
    nowPlaying: 'Сейчас играет',
    empty: 'Трек не обнаружен. Включите музыку в Яндекс Музыке.',
    clearActivity: 'Очистить активность',
    oauth: 'Аккаунт Яндекс Музыки',
    oauthHint: 'Нужен для обложек и точных названий треков, а также для Яндекса вне РФ или без VPN. Вход проходит в браузере, токен хранится зашифрованным.',
    login: 'Войти',
    clearToken: 'Выйти',
    listenOn: 'Слушать на Яндекс Музыке',
    pausedOn: 'Пауза · ',
    statePaused: 'Пауза',
    statePlaying: 'Играет',
    accountEmpty: 'Войдите в аккаунт',
    accountUnknown: 'Аккаунт подключён',
    accountUnknownSub: 'Не удалось загрузить данные профиля',
    accountDecryptFailed: 'Токен повреждён',
    accountDecryptFailedSub: 'Войдите в аккаунт заново',
  },
  ya: { login: 'Войдите в аккаунт', unknown: 'Аккаунт' },
  manual: {
    cardTitle: 'Своя активность',
    statusOn: 'Включено',
    statusOff: 'Выключено',
    paneBasic: 'Основное',
    paneImages: 'Изображения',
    paneTimer: 'Таймер',
    paneParty: 'Party',
    discordAppId: 'Discord App ID',
    appIdHint: 'ID приложения из Discord Developer Portal',
    type: 'Тип активности',
    appName: 'Название приложения',
    details: 'Строка 1',
    state: 'Строка 2',
    largeImage: 'Большое изображение',
    largeText: 'Текст большого изображения',
    smallImage: 'Маленькое изображение',
    smallText: 'Текст маленького изображения',
    imageHint: 'Имя ассета из приложения или ссылка https://',
    elapsed: 'Прошло, сек',
    left: 'Осталось, сек',
    buttons: 'Кнопки',
    buttonsPh: 'Название | https://example.com',
    buttonsHint: 'Одна кнопка на строку: Название | https://ссылка',
    timerHint: 'Таймеры и кнопки работают только с собственным Discord App ID.',
    partyId: 'ID группы',
    partySize: 'Текущий размер',
    partyMax: 'Максимум',
    matchSecret: 'Match secret',
    joinSecret: 'Join secret',
    spectateSecret: 'Spectate secret',
    partyInstance: 'Инстанс группы',
    partyHint: 'Секреты нужны только для приглашений и в обычной активности не используются.',
    startBtn: 'Включить',
    stopBtn: 'Остановить',
    apply: 'Применить',
    clear: 'Очистить',
    clearFields: 'Сбросить поля',
    save: 'Сохранить',
    preview: 'Предпросмотр',
    emptyTitle: 'Своя активность',
    leftFmt: ' осталось ',
    leftOnly: 'осталось ',
    players: ' участн.',
    clearFieldsConfirm: 'Сбросить все поля формы?',
    discordAppIdError: 'App ID должен состоять из 15–25 цифр',
    buttonsMaxError: 'Не больше двух кнопок',
    buttonsFormatError: 'Формат: Название | https://ссылка',
    buttonsUrlError: 'Ссылка должна начинаться с http:// или https://',
    partyMaxError: 'Максимум не может быть меньше текущего размера',
    fallbackHint: 'Подставлено из Discord-приложения',
    appSearch: 'Найти приложение',
    appSearchPh: 'Название игры или приложения',
    appSearchEmpty: 'Ничего не найдено',
  },
  manualPresets: {
    cardTitle: 'Пресеты',
    open: 'Открыть',
    close: 'Закрыть',
    namePh: 'Название пресета',
    saveBtn: 'Сохранить пресет',
    apply: 'Применить',
    share: 'Поделиться',
    delete: 'Удалить',
    empty: 'Пока нет сохранённых пресетов',
    importLabel: 'Код пресета',
    importPh: 'Вставьте код',
    importBtn: 'Импортировать',
    shareHint: 'Кнопка «Поделиться» копирует код пресета в буфер обмена.',
    limitHint: 'Название можно не указывать — подставится название приложения. Пресет с тем же именем перезаписывается.',
    searchPh: 'Поиск по названию',
    update: 'Перезаписать',
    emptySearch: 'Ничего не найдено',
    defaultName: 'Пресет',
  },
  logs: { cardTitle: 'Журнал', open: 'Открыть файл', clear: 'Очистить вид', empty: 'Журнал пуст', loading: 'Загрузка…' },
  settings: {
    behavior: 'Поведение',
    autostart: 'Запускать вместе с Windows',
    autostartHint: 'Автозапуск в системном трее',
    startMinimized: 'Запускать свёрнутым',
    startMinimizedHint: 'Старт в трее без создания окна',
    closeToTray: 'Закрывать в трей',
    closeToTrayHint: 'Крестик освобождает окно, приложение остаётся в трее',
    interface: 'Интерфейс и данные',
    language: 'Язык интерфейса и активности',
    logLevel: 'Уровень логирования',
    openData: 'Папка данных',
    openDataHint: 'Настройки, кэш и журналы',
    open: 'Открыть',
    autosaveHint: 'Изменения сохраняются автоматически.',
  },
  toast: {
    saved: 'Сохранено',
    settingsSaved: 'Настройки сохранены',
    cleared: 'Активность очищена',
    fieldsCleared: 'Поля сброшены',
    presetSaved: 'Пресет сохранён',
    presetUpdated: 'Пресет обновлён',
    presetDeleted: 'Пресет удалён',
    presetApplied: 'Пресет применён',
    presetImported: 'Пресет импортирован',
    presetImportEmpty: 'Введите код пресета',
    presetImportError: 'Некорректный код пресета',
    presetCopyError: 'Не удалось скопировать код',
    presetCopied: 'Код скопирован',
    manualApplied: 'Активность применена',
    manualOn: 'Ручная активность включена',
    manualOff: 'Ручная активность выключена',
    discordError: 'Discord отклонил активность',
    stopError: 'Не удалось остановить',
    saveFailed: 'Не удалось сохранить',
    autoStarted: 'Отслеживание включено',
    autoStopped: 'Отслеживание выключено',
    autoStartFailed: 'Не удалось включить отслеживание',
    autoCleared: 'Активность скрыта на 30 секунд',
    autoApplied: 'Настройки применены',
    clearError: 'Не удалось очистить активность',
    validationError: 'Проверьте выделенные поля',
    browserOpen: 'Открываем браузер для входа…',
    tokenOk: 'Токен получен',
    tokenCleared: 'Токен удалён',
    loginError: 'Не удалось получить токен',
    initError: 'Ошибка запуска: ',
    errorPrefix: 'Ошибка: ',
    error: 'Ошибка',
  },
};

const I18N_EN = {
  nav: { skip: 'Skip to content', auto: 'Yandex Music', manual: 'Manual RPC', logs: 'Logs', settings: 'Settings' },
  status: {
    disconnected: 'Discord is not running',
    connecting: 'Connecting…',
    autoOk: 'Discord connected · Yandex Music',
    manualOk: 'Discord connected · Manual RPC',
    autoManualOk: 'Discord connected · both modes',
  },
  type: { playing: 'Playing', listening: 'Listening to', watching: 'Watching', competing: 'Competing in' },
  auto: {
    cardTitle: 'Connection',
    session: 'Media session',
    sessionHint: '“Yandex Music” is the recommended session. “Any session” follows the current Windows session and may pick up YouTube.',
    sessionDefault: 'Yandex Music',
    sessionAuto: 'Any session (Windows)',
    buttonMode: 'Activity buttons',
    btnBoth: 'Web and app',
    btnWeb: 'Web only',
    btnApp: 'App only',
    btnNone: 'No buttons',
    startBtn: 'Enable',
    stopBtn: 'Stop',
    refreshSessions: 'Refresh sessions',
    stoppedHint: 'Tracking is off',
    runningHint: 'Activity updates automatically',
    nowPlaying: 'Now playing',
    empty: 'No track found. Start playback in Yandex Music.',
    clearActivity: 'Clear activity',
    oauth: 'Yandex Music account',
    oauthHint: 'Used for covers and exact track titles, and required for Yandex outside Russia or without a VPN. Sign-in opens in the browser; the token is stored encrypted.',
    login: 'Sign in',
    clearToken: 'Sign out',
    listenOn: 'Listen on Yandex Music',
    pausedOn: 'Paused · ',
    statePaused: 'Paused',
    statePlaying: 'Playing',
    accountEmpty: 'Sign in to your account',
    accountUnknown: 'Account connected',
    accountUnknownSub: 'Could not load profile data',
    accountDecryptFailed: 'Token is damaged',
    accountDecryptFailedSub: 'Sign in again',
  },
  ya: { login: 'Sign in to your account', unknown: 'Account' },
  manual: {
    cardTitle: 'Custom activity',
    statusOn: 'Active',
    statusOff: 'Off',
    paneBasic: 'General',
    paneImages: 'Images',
    paneTimer: 'Timer',
    paneParty: 'Party',
    discordAppId: 'Discord App ID',
    appIdHint: 'Application ID from Discord Developer Portal',
    type: 'Activity type',
    appName: 'Application name',
    details: 'Line 1',
    state: 'Line 2',
    largeImage: 'Large image',
    largeText: 'Large image text',
    smallImage: 'Small image',
    smallText: 'Small image text',
    imageHint: 'An asset name from the app or an https:// link',
    elapsed: 'Elapsed, sec',
    left: 'Remaining, sec',
    buttons: 'Buttons',
    buttonsPh: 'Label | https://example.com',
    buttonsHint: 'One button per line: Label | https://link',
    timerHint: 'Timers and buttons require your own Discord App ID.',
    partyId: 'Party ID',
    partySize: 'Current size',
    partyMax: 'Max size',
    matchSecret: 'Match secret',
    joinSecret: 'Join secret',
    spectateSecret: 'Spectate secret',
    partyInstance: 'Party instance',
    partyHint: 'Secrets are only needed for invites and are unused in a regular activity.',
    startBtn: 'Enable',
    stopBtn: 'Stop',
    apply: 'Apply',
    clear: 'Clear',
    clearFields: 'Reset fields',
    save: 'Save',
    preview: 'Preview',
    emptyTitle: 'Custom activity',
    leftFmt: ' left ',
    leftOnly: 'left ',
    players: ' players',
    clearFieldsConfirm: 'Reset all form fields?',
    discordAppIdError: 'App ID must contain 15–25 digits',
    buttonsMaxError: 'Two buttons maximum',
    buttonsFormatError: 'Format: Label | https://link',
    buttonsUrlError: 'Link must start with http:// or https://',
    partyMaxError: 'Max size cannot be less than the current size',
    fallbackHint: 'Taken from the Discord application',
    appSearch: 'Find application',
    appSearchPh: 'Game or application name',
    appSearchEmpty: 'Nothing found',
  },
  manualPresets: {
    cardTitle: 'Presets',
    open: 'Open',
    close: 'Close',
    namePh: 'Preset name',
    saveBtn: 'Save preset',
    apply: 'Apply',
    share: 'Share',
    delete: 'Delete',
    empty: 'No saved presets yet',
    importLabel: 'Preset code',
    importPh: 'Paste a code',
    importBtn: 'Import',
    shareHint: 'The “Share” button copies the preset code to the clipboard.',
    limitHint: 'The name is optional — the application name is used. A preset with the same name is overwritten.',
    searchPh: 'Search by name',
    update: 'Overwrite',
    emptySearch: 'Nothing found',
    defaultName: 'Preset',
  },
  logs: { cardTitle: 'Log', open: 'Open file', clear: 'Clear view', empty: 'Log is empty', loading: 'Loading…' },
  settings: {
    behavior: 'Behavior',
    autostart: 'Launch with Windows',
    autostartHint: 'Start minimized to the tray',
    startMinimized: 'Start minimized',
    startMinimizedHint: 'Starts in the tray without creating a window',
    closeToTray: 'Close to tray',
    closeToTrayHint: 'Closing frees the window; the app keeps running in the tray',
    interface: 'Interface and data',
    language: 'Interface and activity language',
    logLevel: 'Log level',
    openData: 'Data folder',
    openDataHint: 'Settings, cache and logs',
    open: 'Open',
    autosaveHint: 'Changes are saved automatically.',
  },
  toast: {
    saved: 'Saved',
    settingsSaved: 'Settings saved',
    cleared: 'Activity cleared',
    fieldsCleared: 'Fields reset',
    presetSaved: 'Preset saved',
    presetUpdated: 'Preset updated',
    presetDeleted: 'Preset deleted',
    presetApplied: 'Preset applied',
    presetImported: 'Preset imported',
    presetImportEmpty: 'Enter a preset code',
    presetImportError: 'Invalid preset code',
    presetCopyError: 'Could not copy the code',
    presetCopied: 'Code copied',
    manualApplied: 'Activity applied',
    manualOn: 'Manual activity enabled',
    manualOff: 'Manual activity disabled',
    discordError: 'Discord rejected the activity',
    stopError: 'Could not stop',
    saveFailed: 'Could not save',
    autoStarted: 'Tracking enabled',
    autoStopped: 'Tracking disabled',
    autoStartFailed: 'Could not enable tracking',
    autoCleared: 'Activity hidden for 30 seconds',
    autoApplied: 'Settings applied',
    clearError: 'Could not clear the activity',
    validationError: 'Check the highlighted fields',
    browserOpen: 'Opening the browser for sign-in…',
    tokenOk: 'Token received',
    tokenCleared: 'Token removed',
    loginError: 'Could not get the token',
    initError: 'Startup error: ',
    errorPrefix: 'Error: ',
    error: 'Error',
  },
};

const I18N = { ru: I18N_RU, en: I18N_EN };
let uiLanguage = 'ru';
let lastStatus = null;

function t(key) {
  const dict = I18N[uiLanguage] || I18N.ru;
  return key.split('.').reduce((o, k) => (o == null ? o : o[k]), dict) || key;
}

function applyLanguage(lang) {
  uiLanguage = lang === 'en' ? 'en' : 'ru';
  document.documentElement.lang = uiLanguage;
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    el.placeholder = t(el.dataset.i18nPlaceholder);
  });
  document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
    el.setAttribute('aria-label', t(el.dataset.i18nAria));
  });
  const seg = $('settings-language-seg');
  if (seg) {
    seg.querySelectorAll('[data-lang-val]').forEach((btn) => {
      const on = btn.dataset.langVal === uiLanguage;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', String(on));
    });
  }
  const sessionSel = $('auto-session');
  if (sessionSel) {
    const optY = sessionSel.querySelector('option[value="yandex"]');
    if (optY) optY.textContent = t('auto.sessionDefault');
    const optA = sessionSel.querySelector('option[value="auto"]');
    if (optA) optA.textContent = t('auto.sessionAuto');
    sessionSel.querySelectorAll('option[data-session-label]').forEach((opt) => {
      opt.textContent = opt.dataset.sessionLabel;
    });
  }
  syncLanguageDynamic();
  renderPresets();
  syncTabPill();
}

function syncLanguageDynamic() {
  renderStatus(lastStatus);
  drawAutoStatus(autoRunning);
  drawManualStatus(manualRunning);
  refreshTokenStatus();
  renderManualPreview();
  drawTrackCard(lastTrackData);
  syncLogViewText();
}

function syncLogViewText() {
  const view = $('log-view');
  if (!view) return;
  if (view.dataset.empty === '1') view.textContent = t('logs.empty');
  else if (view.dataset.loading === '1') view.textContent = t('logs.loading');
}

// ── Статус в шапке ─────────────────────────────────────────────────────
function setStatus(state, text) {
  $('status-pill').className = 'status-pill ' + state;
  $('status-text').textContent = text;
}

function renderStatus(st) {
  lastStatus = st;
  const aOk = !!(st && st.auto && st.auto.connected);
  const mOk = !!(st && st.manual && st.manual.connected);
  if (!st) setStatus('connecting', t('status.connecting'));
  else if (aOk && mOk) setStatus('connected', t('status.autoManualOk'));
  else if (aOk) setStatus('connected', t('status.autoOk'));
  else if (mOk) setStatus('connected', t('status.manualOk'));
  else setStatus('disconnected', t('status.disconnected'));
}

async function refreshStatus() {
  try {
    const st = await api.status.get();
    if (JSON.stringify(st) !== JSON.stringify(lastStatus)) renderStatus(st);
  } catch {
    /* следующий опрос обновит статус */
  }
}

// ── Вкладки ────────────────────────────────────────────────────────────
const tabList = Array.from(document.querySelectorAll('.tab'));

function syncTabPill() {
  const nav = document.querySelector('.tabs');
  const pill = nav && nav.querySelector('.tab-pill');
  const active = nav && nav.querySelector('.tab.active');
  if (!pill || !active) return;
  pill.style.width = active.offsetWidth + 'px';
  pill.style.transform = 'translateX(' + active.offsetLeft + 'px)';
}

function activateTab(tab, moveFocus = false) {
  tabList.forEach((item) => {
    const on = item === tab;
    item.classList.toggle('active', on);
    item.setAttribute('aria-selected', String(on));
    item.setAttribute('tabindex', on ? '0' : '-1');
  });
  document.querySelectorAll('.section').forEach((section) => section.classList.remove('active'));
  $('tab-' + tab.dataset.tab).classList.add('active');
  syncTabPill();
  if (moveFocus) tab.focus();
}

tabList.forEach((tab) => tab.addEventListener('click', () => activateTab(tab)));
window.addEventListener('resize', syncTabPill);

document.querySelector('.tabs').addEventListener('keydown', (e) => {
  const idx = tabList.indexOf(document.activeElement);
  if (idx < 0 || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
  e.preventDefault();
  const next =
    e.key === 'Home' ? tabList[0] :
    e.key === 'End' ? tabList[tabList.length - 1] :
    tabList[(idx + (e.key === 'ArrowRight' ? 1 : -1) + tabList.length) % tabList.length];
  activateTab(next, true);
});

// ── Загрузка настроек ──────────────────────────────────────────────────
let preferredSessionId = 'yandex';

async function loadSettings() {
  const s = await api.settings.get();

  $('auto-button-mode').value = s.buttonMode ?? 'both';
  preferredSessionId = s.autoSessionId || 'yandex';

  fillManualForm(s);

  $('set-autostart').checked = !!s.autoStart;
  $('set-start-minimized').checked = !!s.startMinimized;
  $('set-close-to-tray').checked = !!s.closeToTray;
  $('set-log-level').value = s.logLevel || 'info';

  drawAutoStatus(!!s.autoEnabled);
  drawManualStatus(!!s.manualEnabled);
  applyLanguage(s.language ?? 'ru');

  manualPresets = Array.isArray(s.manualPresets) ? s.manualPresets : [];
  renderPresets();
}

// ── Форма ручного RPC ──────────────────────────────────────────────────
function parseButtons(raw) {
  return String(raw || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const idx = line.indexOf('|');
      if (idx === -1) {
        const url = /^https?:\/\//i.test(line) ? line : '';
        return url ? { label: url.replace(/^https?:\/\//i, '').slice(0, 32), url } : null;
      }
      let label = line.slice(0, idx).trim();
      let url = line.slice(idx + 1).trim();
      if (!label || !url) return null;
      if (label.length > 32) label = label.slice(0, 32);
      if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) url = 'https://' + url;
      return { label, url };
    })
    .filter(Boolean)
    .slice(0, 2);
}

function collectManualSnapshot() {
  const size = Number($('man-party-size').value) || 1;
  const max = Math.max(Number($('man-party-max').value) || size, size);
  const pid = $('man-party-id').value.trim();
  const join = $('man-join-secret').value.trim();
  const match = $('man-match-secret').value.trim();
  const spectate = $('man-spectate-secret').value.trim();

  return {
    manualAppId: $('man-discord-app-id').value.trim(),
    manualActivityType: Number($('man-type').value),
    manualName: $('man-app-name').value,
    manualDetails: $('man-name').value,
    manualState: $('man-state').value,
    manualLargeImage: $('man-large-image').value.trim(),
    manualLargeImageText: $('man-large-text').value,
    manualSmallImage: $('man-small-image').value.trim(),
    manualSmallImageText: $('man-small-text').value,
    manualStartTimestamp: Number($('man-elapsed').value) || 0,
    manualEndTimestamp: Number($('man-left').value) || 0,
    manualButtons: parseButtons($('man-buttons').value),
    manualPartyId: pid,
    manualPartySize: size,
    manualPartyMax: max,
    manualSecrets: { match, join, spectate },
    manualInstance: $('man-party-instance').checked,
  };
}

function fillManualForm(s) {
  $('man-discord-app-id').value = s.manualAppId || '';
  $('man-type').value = String(s.manualActivityType ?? 0);
  $('man-app-name').value = s.manualName || '';
  $('man-name').value = s.manualDetails || '';
  $('man-state').value = s.manualState || '';
  $('man-large-image').value = s.manualLargeImage || '';
  $('man-large-text').value = s.manualLargeImageText || '';
  $('man-small-image').value = s.manualSmallImage || '';
  $('man-small-text').value = s.manualSmallImageText || '';
  $('man-elapsed').value = s.manualStartTimestamp > 0 ? s.manualStartTimestamp : '';
  $('man-left').value = s.manualEndTimestamp > 0 ? s.manualEndTimestamp : '';
  $('man-buttons').value = (s.manualButtons || []).map((b) => b.label + ' | ' + b.url).join('\n');
  $('man-party-id').value = s.manualPartyId || '';
  $('man-party-size').value = s.manualPartySize || 1;
  $('man-party-max').value = s.manualPartyMax || 1;
  const sec = s.manualSecrets || {};
  $('man-match-secret').value = sec.match || '';
  $('man-join-secret').value = sec.join || '';
  $('man-spectate-secret').value = sec.spectate || '';
  $('man-party-instance').checked = !!s.manualInstance;
}

function clearManualForm() {
  fillManualForm({
    manualAppId: '',
    manualActivityType: 0,
    manualName: '',
    manualDetails: '',
    manualState: '',
    manualLargeImage: '',
    manualLargeImageText: '',
    manualSmallImage: '',
    manualSmallImageText: '',
    manualStartTimestamp: 0,
    manualEndTimestamp: 0,
    manualButtons: [],
    manualPartyId: '',
    manualPartySize: 1,
    manualPartyMax: 1,
    manualSecrets: { match: '', join: '', spectate: '' },
    manualInstance: false,
  });
  clearAllManualFieldErrors();
  activePresetName = null;
  renderManualPreview();
}

// ── Панели формы ───────────────────────────────────────────────────────
function activatePane(name) {
  document.querySelectorAll('#tab-manual .seg-btn[data-pane]').forEach((btn) => {
    const on = btn.dataset.pane === name;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-selected', String(on));
  });
  document.querySelectorAll('#tab-manual .pane').forEach((pane) => {
    pane.classList.toggle('active', pane.id === 'pane-' + name);
  });
}

document.querySelectorAll('#tab-manual .seg-btn[data-pane]').forEach((btn) => {
  btn.addEventListener('click', () => activatePane(btn.dataset.pane));
});

function updatePaneBadges() {
  const s = collectManualSnapshot();
  const filled = {
    basic: !!(s.manualAppId || s.manualName || s.manualDetails || s.manualState),
    images: !!(s.manualLargeImage || s.manualLargeImageText || s.manualSmallImage || s.manualSmallImageText),
    timer: !!(s.manualStartTimestamp || s.manualEndTimestamp || s.manualButtons.length),
    party: !!(s.manualPartyId || s.manualSecrets.match || s.manualSecrets.join || s.manualSecrets.spectate || s.manualInstance),
  };
  document.querySelectorAll('#tab-manual .seg-btn[data-pane]').forEach((btn) => {
    btn.classList.toggle('filled', !!filled[btn.dataset.pane]);
  });
}

// ── Валидация ──────────────────────────────────────────────────────────
function setFieldError(id, msg) {
  const el = $(id);
  if (!el) return;
  const field = el.closest('.field') || el.parentElement;
  if (!field) return;
  el.classList.add('is-invalid');
  let msgEl = field.querySelector('.field-error');
  if (!msgEl) {
    msgEl = document.createElement('div');
    msgEl.className = 'field-error is-visible';
    field.appendChild(msgEl);
  }
  msgEl.textContent = msg;
  msgEl.classList.add('is-visible');
}

function clearFieldError(id) {
  const el = $(id);
  if (!el) return;
  el.classList.remove('is-invalid');
  const field = el.closest('.field') || el.parentElement;
  const msgEl = field && field.querySelector('.field-error');
  if (msgEl) msgEl.remove();
}

const MANUAL_VALIDATE_IDS = ['man-buttons', 'man-party-max', 'man-large-image', 'man-small-image', 'man-discord-app-id'];

function clearAllManualFieldErrors() {
  MANUAL_VALIDATE_IDS.forEach(clearFieldError);
}

function focusInvalidField(id) {
  const el = $(id);
  if (!el) return;
  const pane = el.closest('.pane');
  if (pane) activatePane(pane.id.replace('pane-', ''));
  el.focus();
  el.scrollIntoView({ block: 'center' });
}

function validateManualForm() {
  clearAllManualFieldErrors();
  let firstId = null;
  const fail = (id, msg) => {
    setFieldError(id, msg);
    if (!firstId) firstId = id;
  };

  const appId = $('man-discord-app-id').value.trim();
  if (appId && !/^\d{15,25}$/.test(appId)) fail('man-discord-app-id', t('manual.discordAppIdError'));

  const rawLines = $('man-buttons').value.split('\n').map((l) => l.trim()).filter(Boolean);
  if (rawLines.length > 2) fail('man-buttons', t('manual.buttonsMaxError'));
  for (const line of rawLines.slice(0, 2)) {
    const idx = line.indexOf('|');
    if (idx === -1) { fail('man-buttons', t('manual.buttonsFormatError')); break; }
    const label = line.slice(0, idx).trim();
    const rawUrl = line.slice(idx + 1).trim();
    if (!label || !rawUrl) { fail('man-buttons', t('manual.buttonsFormatError')); break; }
    let url = rawUrl;
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) url = 'https://' + url;
    try {
      const u = new URL(url);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('scheme');
    } catch {
      fail('man-buttons', t('manual.buttonsUrlError'));
      break;
    }
  }

  const pid = $('man-party-id').value.trim();
  if (pid) {
    const size = Number($('man-party-size').value) || 1;
    const max = Number($('man-party-max').value) || 0;
    if (max > 0 && max < size) fail('man-party-max', t('manual.partyMaxError'));
  }

  return { ok: !firstId, firstId };
}

// ── Поиск приложения Discord по названию ───────────────────────────────
let appSearchTimer = null;
let appSearchSeq = 0;

function hideAppResults() {
  const box = $('man-app-results');
  if (!box) return;
  box.hidden = true;
  box.innerHTML = '';
}

function renderAppResults(list) {
  const box = $('man-app-results');
  if (!box) return;
  box.innerHTML = '';
  if (!list.length) {
    const empty = document.createElement('div');
    empty.className = 'app-result-empty';
    empty.textContent = t('manual.appSearchEmpty');
    box.appendChild(empty);
  } else {
    list.forEach((app) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'app-result';

      const icon = document.createElement('span');
      icon.className = 'app-result-icon';
      icon.innerHTML = previewIconHtml(app.iconUrl, 'gamepad');

      const name = document.createElement('span');
      name.className = 'app-result-name';
      name.textContent = app.name;

      const id = document.createElement('span');
      id.className = 'app-result-id';
      id.textContent = app.id;

      btn.append(icon, name, id);
      btn.addEventListener('click', () => applyAppChoice(app));
      box.appendChild(btn);
    });
  }
  box.hidden = false;
}

function applyAppChoice(app) {
  $('man-discord-app-id').value = app.id;
  $('man-app-name').value = app.name || '';
  $('man-app-search').value = app.name || '';
  clearFieldError('man-discord-app-id');
  updatePaneBadges();
  renderManualPreview();
  hideAppResults();
  clearTimeout(appSearchTimer);
  appSearchSeq += 1;
}

function setupAppSearch() {
  const input = $('man-app-search');
  const box = $('man-app-results');
  if (!input || !box) return;

  input.addEventListener('input', () => {
    clearTimeout(appSearchTimer);
    const query = input.value.trim();
    if (query.length < 2) {
      hideAppResults();
      return;
    }
    appSearchTimer = setTimeout(async () => {
      const seq = ++appSearchSeq;
      try {
        const list = await api.manual.searchApps(query);
        if (seq !== appSearchSeq) return;
        renderAppResults(Array.isArray(list) ? list : []);
      } catch {
        hideAppResults();
      }
    }, 220);
  });

  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      hideAppResults();
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      const first = box.querySelector('.app-result');
      if (first instanceof HTMLElement) first.click();
    }
  });

  document.addEventListener('click', (event) => {
    if (!(event.target instanceof Node)) return;
    if (event.target === input || box.contains(event.target)) return;
    hideAppResults();
  });
}
setupAppSearch();

// ── Пресеты ────────────────────────────────────────────────────────────
let manualPresets = [];
let activePresetName = null;

const manualAppInfoCache = new Map();

function isManualAppInfoResolved(rawAppId) {
  const key = (rawAppId || '').trim();
  const v = manualAppInfoCache.get(key);
  return v !== undefined && !(v && typeof v.then === 'function');
}

function peekManualAppInfo(rawAppId) {
  const v = manualAppInfoCache.get((rawAppId || '').trim());
  return v && typeof v.then !== 'function' ? v : null;
}

function getManualAppInfo(rawAppId) {
  const key = (rawAppId || '').trim();
  if (isManualAppInfoResolved(key)) return Promise.resolve(peekManualAppInfo(key));
  let pending = manualAppInfoCache.get(key);
  if (!pending || typeof pending.then !== 'function') {
    pending = api.manual
      .appInfo(key)
      .catch(() => null)
      .then((info) => {
        manualAppInfoCache.set(key, info || null);
        return info || null;
      });
    manualAppInfoCache.set(key, pending);
  }
  return pending;
}

function toBase64Utf8(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function fromBase64Utf8(code) {
  const binary = atob(code);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function encodePreset(preset) {
  try {
    return toBase64Utf8(JSON.stringify({ v: 1, name: preset.name || '', snapshot: preset.snapshot || {} }));
  } catch {
    return '';
  }
}

function decodePreset(code) {
  try {
    const data = JSON.parse(fromBase64Utf8(code.trim()));
    if (!data || typeof data !== 'object' || !data.snapshot || typeof data.snapshot !== 'object') return null;
    return { name: String(data.name || 'Preset').slice(0, 40), snapshot: data.snapshot };
  } catch {
    return null;
  }
}

function renderPresets() {
  const list = $('preset-list');
  if (!list) return;
  list.innerHTML = '';

  const searchEl = $('preset-search');
  const query = searchEl ? searchEl.value.trim().toLowerCase() : '';
  const visible = manualPresets
    .map((preset, index) => ({ preset, index }))
    .filter(({ preset }) => !query || (preset.name || '').toLowerCase().includes(query));

  if (!visible.length) {
    const empty = document.createElement('div');
    empty.className = 'preset-empty';
    empty.textContent = manualPresets.length ? t('manualPresets.emptySearch') : t('manualPresets.empty');
    list.appendChild(empty);
    return;
  }

  visible.forEach(({ preset, index }, order) => {
    const snap = preset.snapshot || {};
    const info = peekManualAppInfo(snap.manualAppId);
    const type = Number(snap.manualActivityType) || 0;

    const row = document.createElement('div');
    row.className = 'preset-item';
    row.style.setProperty('--i', String(order));
    row.classList.toggle('is-active', preset.name === activePresetName);

    const top = document.createElement('div');
    top.className = 'preset-top';

    const icon = document.createElement('div');
    icon.className = 'preset-icon';
    const iconSrc = (snap.manualLargeImage || '').trim() || (snap.manualSmallImage || '').trim() || (info && info.iconUrl) || '';
    icon.innerHTML = previewIconHtml(iconSrc, type === 2 ? 'music' : 'gamepad');

    const meta = document.createElement('div');
    meta.className = 'preset-meta';
    const nameEl = document.createElement('div');
    nameEl.className = 'preset-name';
    nameEl.textContent = preset.name || '';
    const subEl = document.createElement('div');
    subEl.className = 'preset-sub';
    const appName = (snap.manualName || '').trim() || (info && info.name) || '';
    subEl.textContent = typeLabel(type) + (appName ? ' · ' + appName : '');
    meta.append(nameEl, subEl);

    const actions = document.createElement('div');
    actions.className = 'preset-actions';

    const applyBtn = document.createElement('button');
    applyBtn.className = 'btn primary small';
    applyBtn.textContent = t('manualPresets.apply');
    applyBtn.addEventListener('click', () => {
      fillManualForm(preset.snapshot || {});
      clearAllManualFieldErrors();
      activatePane('basic');
      activePresetName = preset.name || null;
      $('preset-name').value = preset.name || '';
      renderManualPreview();
      renderPresets();
      closeDrawer();
      toast(t('toast.presetApplied'));
    });

    const updateBtn = document.createElement('button');
    updateBtn.className = 'btn secondary small';
    updateBtn.innerHTML = ic('refresh', 13);
    updateBtn.title = t('manualPresets.update');
    updateBtn.setAttribute('aria-label', (preset.name || '') + ' — ' + t('manualPresets.update'));
    updateBtn.addEventListener('click', async () => {
      manualPresets[index] = { name: preset.name, snapshot: collectManualSnapshot() };
      await api.settings.save({ manualPresets });
      activePresetName = preset.name || null;
      $('preset-name').value = preset.name || '';
      renderPresets();
      toast(t('toast.presetUpdated'));
    });

    const shareBtn = document.createElement('button');
    shareBtn.className = 'btn secondary small';
    shareBtn.textContent = t('manualPresets.share');
    shareBtn.addEventListener('click', async () => {
      const code = encodePreset(preset);
      if (!code) { toast(t('toast.presetCopyError'), true); return; }
      try {
        await navigator.clipboard.writeText(code);
        toast(t('toast.presetCopied'));
      } catch {
        toast(t('toast.presetCopyError'), true);
      }
    });

    const delBtn = document.createElement('button');
    delBtn.className = 'btn ghost small';
    delBtn.innerHTML = ic('trash', 13);
    delBtn.setAttribute('aria-label', (preset.name || '') + ' — ' + t('manualPresets.delete'));
    delBtn.addEventListener('click', async () => {
      manualPresets.splice(index, 1);
      if (preset.name === activePresetName) activePresetName = null;
      await api.settings.save({ manualPresets });
      renderPresets();
      toast(t('toast.presetDeleted'));
    });

    actions.append(applyBtn, updateBtn, shareBtn, delBtn);
    row.append(top, actions);
    top.append(icon, meta);
    list.appendChild(row);
  });

  const pending = [...new Set(manualPresets.map((p) => ((p.snapshot || {}).manualAppId || '').trim()))]
    .filter((id) => !isManualAppInfoResolved(id));
  if (pending.length) {
    Promise.allSettled(pending.map((id) => getManualAppInfo(id))).then(() => renderPresets());
  }
}

// ── Выезжающая панель пресетов ─────────────────────────────────────────
let drawerOpen = false;

function setDrawer(open) {
  drawerOpen = open;
  const drawer = $('preset-drawer');
  const overlay = $('drawer-overlay');
  drawer.classList.toggle('open', open);
  overlay.classList.toggle('open', open);
  drawer.setAttribute('aria-hidden', String(!open));
  if (open) {
    renderPresets();
    $('preset-close').focus();
  } else {
    $('preset-open').focus();
  }
}

const closeDrawer = () => { if (drawerOpen) setDrawer(false); };

$('preset-open').addEventListener('click', () => setDrawer(true));
$('preset-close').addEventListener('click', () => setDrawer(false));
$('drawer-overlay').addEventListener('click', () => setDrawer(false));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && drawerOpen) setDrawer(false);
});

// Если имя не введено — подставляем название приложения из формы (или из Discord-каталога).
function defaultPresetName(snapshot) {
  const manual = $('man-app-name').value.trim();
  if (manual) return manual;
  const info = peekManualAppInfo(snapshot && snapshot.manualAppId);
  if (info && info.name) return info.name;
  const details = ((snapshot && snapshot.manualDetails) || '').trim();
  return details || t('manualPresets.defaultName');
}

$('preset-save').addEventListener('click', async () => {
  const snapshot = collectManualSnapshot();
  const typedName = $('preset-name').value.trim();
  const name = (typedName || defaultPresetName(snapshot)).slice(0, 40);
  const existing = manualPresets.findIndex((p) => (p.name || '').toLowerCase() === name.toLowerCase());
  if (existing >= 0) {
    manualPresets[existing] = { name: manualPresets[existing].name || name, snapshot };
    await api.settings.save({ manualPresets });
    activePresetName = manualPresets[existing].name || name;
    renderPresets();
    toast(t('toast.presetUpdated'));
    return;
  }
  manualPresets.push({ name, snapshot });
  await api.settings.save({ manualPresets });
  activePresetName = name;
  $('preset-name').value = '';
  renderPresets();
  toast(t('toast.presetSaved'));
});

const presetSearchEl = $('preset-search');
if (presetSearchEl) presetSearchEl.addEventListener('input', () => renderPresets());

$('preset-import-btn').addEventListener('click', async () => {
  const code = $('preset-import-code').value.trim();
  if (!code) { toast(t('toast.presetImportEmpty'), true); return; }
  const decoded = decodePreset(code);
  if (!decoded) { toast(t('toast.presetImportError'), true); return; }
  const existing = new Set(manualPresets.map((p) => p.name));
  const baseName = (decoded.name || defaultPresetName(decoded.snapshot) || t('manualPresets.defaultName')).slice(0, 40);
  let finalName = baseName;
  let n = 2;
  while (existing.has(finalName)) finalName = baseName + ' (' + n++ + ')';
  manualPresets.push({ name: finalName, snapshot: decoded.snapshot });
  await api.settings.save({ manualPresets });
  $('preset-import-code').value = '';
  renderPresets();
  toast(t('toast.presetImported'));
});

// ── Превью: общие хелперы ──────────────────────────────────────────────
const TYPE_KEYS = { 0: 'type.playing', 2: 'type.listening', 3: 'type.watching', 5: 'type.competing' };

function typeLabel(type) {
  return t(TYPE_KEYS[type] || 'type.playing');
}

function escapeHtml(text) {
  return String(text == null ? '' : text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtClock(totalSec) {
  totalSec = Math.max(0, Math.floor(Number(totalSec) || 0));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return h + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  return m + ':' + String(s).padStart(2, '0');
}

function previewButtonsHtml(buttons) {
  const list = (buttons || []).slice(0, 2);
  if (!list.length) return '';
  return (
    '<div class="a-btns">' +
    list.map((b) => `<span class="a-btn">${ic('link', 13)} ${escapeHtml(b.label || b.url || '')}</span>`).join('') +
    '</div>'
  );
}

function previewIconHtml(src, fallback) {
  if (src && /^https?:|^data:/.test(src)) return `<img src="${escapeHtml(src)}" alt="" />`;
  return ic(fallback || 'music', 22);
}

function soundwaveHtml() {
  const N = 18;
  let html = '';
  for (let i = 0; i < N; i += 1) {
    const h = 0.35 + 0.55 * Math.abs(Math.sin(i * 0.62) * Math.cos(i * 0.31));
    const delay = ((i % 7) * 0.09).toFixed(2);
    const dur = (0.7 + (i % 5) * 0.09).toFixed(2);
    html += '<span class="sw-b" style="--sw-h:' + h.toFixed(3) + ';--sw-delay:' + delay + 's;--sw-dur:' + dur + 's"></span>';
  }
  return '<div class="soundwave" id="auto-soundwave">' + html + '</div>';
}

function setSoundwavePaused(paused) {
  const el = $('auto-soundwave');
  if (el) el.classList.toggle('is-paused', !!paused);
}

// ── Превью Яндекс Музыки ───────────────────────────────────────────────
let lastTrackData = null;
let previewLastSig = null;

function renderAutoPreview(data) {
  const wrap = $('auto-preview');
  const empty = $('auto-empty');
  if (!data || !data.track) {
    previewTickData = null;
    previewLastSig = null;
    if (wrap) wrap.style.display = 'none';
    if (empty) empty.hidden = false;
    return;
  }
  lastTrackData = data;
  updatePreviewAnchor(data);
  if (empty) empty.hidden = true;
  if (wrap) wrap.style.display = '';

  const track = data.track;
  const search = data.searchResult;
  const title = search?.title || track.title || '—';
  const artist = search?.artists?.[0] || track.artist || '—';
  const album = search?.albumTitle || track.album || '';
  const cover = search?.coverUrl || (track.coverArtUrl ? 'data:image/png;base64,' + track.coverArtUrl : '');
  const typeText = t('type.listening');
  const headerName = artist && artist !== title ? title + ' — ' + artist : title;

  let buttonsHtml = '';
  if ($('auto-button-mode').value !== 'none' && search?.trackUrl) {
    buttonsHtml = previewButtonsHtml([{ label: t('auto.listenOn'), url: search.trackUrl }]);
  }

  const sig = [headerName, title, artist, album, cover.slice(0, 48) + cover.length, buttonsHtml, typeText, track.isPaused ? 1 : 0].join('\u0000');
  if (sig !== previewLastSig) {
    previewLastSig = sig;
    wrap.innerHTML =
      '<div class="dc-head">' +
      '<span class="dc-type">' + typeText + '</span>' +
      '<span class="dc-name">' + escapeHtml(headerName) + '</span>' +
      '<div class="dc-wave" aria-hidden="true">' + soundwaveHtml() + '</div>' +
      '</div>' +
      '<div class="dc-body">' +
      '<div class="a-icon">' + previewIconHtml(cover, 'music') +
      '<span class="a-badge">' + ic('music', 14) + '</span>' +
      '</div>' +
      '<div class="dc-info">' +
      '<div class="a-title">' + escapeHtml(title) + '</div>' +
      '<div class="a-sub">' + escapeHtml(artist) + '</div>' +
      (album && album !== title ? '<div class="a-album">' + escapeHtml(album) + '</div>' : '') +
      '<div class="dc-progress">' +
      '<span class="dc-elapsed"></span>' +
      '<span class="dc-bar"><i></i></span>' +
      '<span class="dc-total"></span>' +
      '</div>' +
      '</div>' +
      '</div>' + buttonsHtml;
    setSoundwavePaused(track.isPaused);
  }

  updateAutoTimerText();
  ensurePreviewTickerRunning();
}

function updateAutoTimerText() {
  const elapsedEl = document.querySelector('#auto-preview .dc-elapsed');
  const totalEl = document.querySelector('#auto-preview .dc-total');
  const fill = document.querySelector('#auto-preview .dc-bar i');
  const progress = document.querySelector('#auto-preview .dc-progress');
  if (!elapsedEl || !previewTickData || !previewTickData.track) return;
  const tr = previewTickData.track;
  const durMs = Math.max(0, tr.durationMs || previewTickData.searchResult?.durationMs || 0);
  const elapsedMs = computePreviewElapsedMs(tr);
  elapsedEl.textContent = (tr.isPaused ? t('auto.pausedOn') : '') + fmtClock(elapsedMs / 1000);
  if (totalEl) totalEl.textContent = fmtClock(durMs / 1000);
  if (progress) progress.style.display = durMs > 0 ? '' : 'none';
  if (fill) fill.style.width = durMs > 0 ? Math.min(100, (elapsedMs / durMs) * 100).toFixed(2) + '%' : '0%';
}

// Тикер: позиция в SMTC приходит редко, между опросами досчитываем по Date.now()
let previewTickData = null;
let previewAnchorMs = 0;
let previewAnchorAt = 0;
let previewTickerTimer = null;
let previewTrackKey = null;

function trackKeyOf(data) {
  const tr = data && data.track;
  if (!tr) return null;
  const title = data.searchResult?.title || tr.title || '';
  const artist = data.searchResult?.artists?.[0] || tr.artist || '';
  return title + '\u0000' + artist;
}

function updatePreviewAnchor(data) {
  const tr = data.track;
  const key = trackKeyOf(data);
  const trackChanged = key !== previewTrackKey;
  previewTrackKey = key;
  previewTickData = data;
  const rawBaseMs = Math.max(0, tr.positionMs || 0);

  if (tr.isPaused) {
    previewAnchorMs = rawBaseMs;
    previewAnchorAt = Date.now();
  } else if (trackChanged || !previewTickerTimer) {
    previewAnchorMs = rawBaseMs;
    previewAnchorAt = Date.now();
  } else {
    const expectedNowMs = previewAnchorMs + (Date.now() - previewAnchorAt);
    if (rawBaseMs >= expectedNowMs - 1500) {
      previewAnchorMs = rawBaseMs;
      previewAnchorAt = Date.now();
    }
  }
}

function computePreviewElapsedMs(tr) {
  if (!tr) return 0;
  if (tr.isPaused) return previewAnchorMs;
  const durMs = Math.max(0, tr.durationMs || 0);
  const cap = durMs > 0 ? durMs : Number.POSITIVE_INFINITY;
  return Math.min(previewAnchorMs + (Date.now() - previewAnchorAt), cap);
}

function stopPreviewTicker() {
  if (!previewTickerTimer) return;
  clearInterval(previewTickerTimer);
  previewTickerTimer = null;
}

function ensurePreviewTickerRunning() {
  if (previewTickerTimer) return;
  if (document.hidden || document.body.classList.contains('is-window-hidden')) return;
  previewTickerTimer = setInterval(() => {
    if (!previewTickData || !previewTickData.track) {
      stopPreviewTicker();
      return;
    }
    setSoundwavePaused(previewTickData.track.isPaused);
    updateAutoTimerText();
  }, 1000);
}

function drawTrackCard(data) {
  if (!data || !data.track) {
    lastTrackData = null;
    renderAutoPreview(null);
    return;
  }
  renderAutoPreview(data);
}

// Окно снова видно — пересаживаем якорь и тянем свежую позицию
// Скрытое/свёрнутое окно: гасим анимации и тикер, чтобы CPU в трее был почти нулевым.
function setWindowHidden(hidden) {
  document.body.classList.toggle('is-window-hidden', !!hidden);
  if (hidden) {
    stopPreviewTicker();
    return;
  }
  if (previewTickData) {
    updatePreviewAnchor(previewTickData);
    ensurePreviewTickerRunning();
    updateAutoTimerText();
  }
  api.status
    .track()
    .then((data) => drawTrackCard(data))
    .catch(() => { /* остаёмся на последних данных */ });
  api.log
    .get(200)
    .then((text) => {
      const view = $('log-view');
      if (!view) return;
      view.textContent = typeof text === 'string' && text ? text : t('logs.empty');
      view.classList.toggle('log-empty', !(typeof text === 'string' && text));
      view.scrollTop = view.scrollHeight;
    })
    .catch(() => { /* лог не критичен */ });
}

api.app.onWindowState((visible) => setWindowHidden(!visible));

document.addEventListener('visibilitychange', () => {
  setWindowHidden(document.hidden);
});

// ── Превью ручного RPC ─────────────────────────────────────────────────
function renderManualPreview() {
  const wrap = $('manual-preview');
  if (!wrap) return;
  const snapshot = collectManualSnapshot();
  const appIdKey = (snapshot.manualAppId || '').trim();
  if (!isManualAppInfoResolved(appIdKey)) {
    void getManualAppInfo(appIdKey).then(() => {
      if ($('man-discord-app-id').value.trim() === appIdKey) renderManualPreview();
    });
  }
  wrap.innerHTML = buildActivityPreviewHtml(snapshot, peekManualAppInfo(appIdKey));
  updatePaneBadges();
}

function buildActivityPreviewHtml(s, appInfo) {
  s = s || {};
  const type = Number(s.manualActivityType) || 0;
  const appName = (s.manualName || '').trim();
  const details = (s.manualDetails || '').trim();
  const state = (s.manualState || '').trim();
  const large = (s.manualLargeImage || '').trim();
  const small = (s.manualSmallImage || '').trim();
  const elapsed = Math.max(0, Number(s.manualStartTimestamp) || 0);
  const leftSec = Math.max(0, Number(s.manualEndTimestamp) || 0);
  const pid = (s.manualPartyId || '').trim();
  const partySize = pid ? Math.max(1, Number(s.manualPartySize) || 1) : 0;
  const partyMax = pid ? Math.max(partySize, Number(s.manualPartyMax) || partySize) : 0;

  let timer = '';
  if (elapsed > 0 && leftSec > 0) timer = fmtClock(elapsed) + t('manual.leftFmt') + fmtClock(leftSec);
  else if (elapsed > 0) timer = fmtClock(elapsed);
  else if (leftSec > 0) timer = t('manual.leftOnly') + fmtClock(leftSec);

  const party = partySize > 0 ? partySize + '/' + partyMax + t('manual.players') : '';

  const fallbackName = appInfo && appInfo.name ? appInfo.name : '';
  const fallbackIcon = appInfo && appInfo.iconUrl ? appInfo.iconUrl : '';
  const effectiveAppName = appName || fallbackName;
  const usingFallbackName = !appName && !!fallbackName;
  const iconSrc = large || small || fallbackIcon;
  const usingFallbackIcon = !large && !small && !!fallbackIcon;

  const badgeHtml = /^https?:|^data:/.test(small) ? '<span class="a-badge">' + previewIconHtml(small, 'gamepad') + '</span>' : '';
  const largeText = (s.manualLargeImageText || '').trim();

  return (
    '<div class="dc-head">' +
    '<span class="dc-type">' + escapeHtml(typeLabel(type)) + '</span>' +
    (effectiveAppName
      ? '<span class="dc-name a-eyebrow-app' + (usingFallbackName ? ' is-fallback' : '') + '">' + escapeHtml(effectiveAppName) + '</span>'
      : '') +
    '</div>' +
    '<div class="dc-body">' +
    '<div class="a-icon">' + previewIconHtml(iconSrc, type === 2 ? 'music' : 'gamepad') + badgeHtml + '</div>' +
    '<div class="dc-info">' +
    '<div class="a-title">' + escapeHtml(details || t('manual.emptyTitle')) + '</div>' +
    (state ? '<div class="a-sub">' + escapeHtml(state) + '</div>' : '') +
    (largeText ? '<div class="a-album">' + escapeHtml(largeText) + '</div>' : '') +
    (timer ? '<div class="a-timer">' + ic('play', 12) + '<span>' + escapeHtml(timer) + '</span></div>' : '') +
    (party ? '<div class="a-party">' + escapeHtml(party) + '</div>' : '') +
    '</div>' +
    '</div>' +
    previewButtonsHtml(s.manualButtons)
  );
}

// ── Кнопки ручного режима ──────────────────────────────────────────────
let manualRunning = false;

function drawManualStatus(running) {
  manualRunning = !!running;
  const badge = $('manual-status');
  if (badge) {
    badge.textContent = running ? t('manual.statusOn') : t('manual.statusOff');
    badge.classList.toggle('on', !!running);
  }
  const btn = $('man-start');
  if (btn) {
    btn.innerHTML = ic(running ? 'stop' : 'play', 14, true) +
      '<span>' + (running ? t('manual.stopBtn') : t('manual.startBtn')) + '</span>';
    btn.classList.toggle('is-stop', !!running);
  }
}

$('man-apply').addEventListener('click', async () => {
  const v = validateManualForm();
  if (!v.ok) {
    toast(t('toast.validationError'), true);
    focusInvalidField(v.firstId);
    return;
  }
  const res = await api.manual.set(collectManualSnapshot());
  toast(res && res.ok ? t('toast.manualApplied') : (res && res.error) || t('toast.discordError'), !(res && res.ok));
});

$('man-start').addEventListener('click', async () => {
  try {
    if (!manualRunning) {
      const v = validateManualForm();
      if (!v.ok) {
        toast(t('toast.validationError'), true);
        focusInvalidField(v.firstId);
        return;
      }
      const res = await api.manual.set(collectManualSnapshot());
      if (res && res.ok) {
        drawManualStatus(true);
        toast(t('toast.manualOn'));
      } else {
        toast((res && res.error) || t('toast.discordError'), true);
      }
    } else {
      const res = await api.manual.stop();
      if (res && res.ok) {
        drawManualStatus(false);
        toast(t('toast.manualOff'));
      } else {
        toast((res && res.error) || t('toast.stopError'), true);
      }
    }
  } catch (e) {
    toast(t('toast.errorPrefix') + (e && e.message ? e.message : e), true);
  }
});

$('man-clear').addEventListener('click', async () => {
  const res = await api.manual.clear();
  toast(res && res.ok ? t('toast.cleared') : t('toast.error'), !(res && res.ok));
});

$('man-clear-fields').addEventListener('click', () => {
  if (!window.confirm(t('manual.clearFieldsConfirm'))) return;
  clearManualForm();
  activatePane('basic');
  toast(t('toast.fieldsCleared'));
});

$('man-save').addEventListener('click', async () => {
  await api.settings.save(collectManualSnapshot());
  toast(t('toast.settingsSaved'));
});

// ── Настройки ──────────────────────────────────────────────────────────
function collectSettingsTab() {
  return {
    autoStart: $('set-autostart').checked,
    startMinimized: $('set-start-minimized').checked,
    closeToTray: $('set-close-to-tray').checked,
    logLevel: $('set-log-level').value,
    language: uiLanguage,
  };
}

let settingsPersistTimer = null;

async function persistSettingsTab(debounceMs = 0) {
  const doSave = async () => {
    try {
      const res = await api.settings.save(collectSettingsTab());
      if (res && !res.ok) toast(res.error || t('toast.saveFailed'), true);
    } catch (e) {
      toast(t('toast.errorPrefix') + (e && e.message ? e.message : e), true);
    }
  };
  if (debounceMs > 0) {
    clearTimeout(settingsPersistTimer);
    settingsPersistTimer = setTimeout(doSave, debounceMs);
  } else {
    clearTimeout(settingsPersistTimer);
    await doSave();
  }
}

['set-autostart', 'set-start-minimized', 'set-close-to-tray'].forEach((id) => {
  const el = $(id);
  if (el) el.addEventListener('change', () => persistSettingsTab());
});
$('set-log-level').addEventListener('change', () => persistSettingsTab());

$('settings-language-seg').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-lang-val]');
  if (!btn) return;
  applyLanguage(btn.dataset.langVal);
  void persistSettingsTab();
});

$('set-open-data').addEventListener('click', async () => {
  await api.app.openDataDir();
});

// ── Яндекс Музыка ──────────────────────────────────────────────────────
let autoRunning = false;

function drawAutoStatus(running) {
  autoRunning = !!running;
  const hint = $('auto-status-hint');
  if (hint) hint.textContent = running ? t('auto.runningHint') : t('auto.stoppedHint');
  const dot = $('auto-dot');
  if (dot) dot.classList.toggle('on', !!running);
  const btn = $('auto-start');
  if (btn) {
    btn.innerHTML = ic(running ? 'stop' : 'play', 14, true) +
      '<span>' + (running ? t('auto.stopBtn') : t('auto.startBtn')) + '</span>';
    btn.classList.toggle('is-stop', !!running);
  }
}

$('auto-start').addEventListener('click', async () => {
  try {
    if (!autoRunning) {
      const res = await api.auto.start({
        buttonMode: $('auto-button-mode').value,
        autoSessionId: $('auto-session').value || 'yandex',
      });
      if (res && res.ok) {
        drawAutoStatus(true);
        toast(t('toast.autoStarted'));
      } else {
        drawAutoStatus(false);
        toast((res && res.error) || t('toast.autoStartFailed'), true);
      }
    } else {
      await api.auto.stop();
      drawAutoStatus(false);
      toast(t('toast.autoStopped'));
    }
  } catch (e) {
    drawAutoStatus(false);
    toast(t('toast.errorPrefix') + (e && e.message ? e.message : e), true);
  }
});

$('auto-clear').addEventListener('click', async () => {
  try {
    const res = await api.auto.clear();
    toast(res && res.ok ? t('toast.autoCleared') : t('toast.clearError'), !(res && res.ok));
  } catch (e) {
    toast(t('toast.errorPrefix') + (e && e.message ? e.message : e), true);
  }
});

$('auto-button-mode').addEventListener('change', async () => {
  try {
    const res = await api.settings.save({ buttonMode: $('auto-button-mode').value });
    if (res && !res.ok) toast(res.error || t('toast.saveFailed'), true);
    else toast(t('toast.autoApplied'));
    renderAutoPreview(lastTrackData);
  } catch (e) {
    toast(t('toast.errorPrefix') + (e && e.message ? e.message : e), true);
  }
});

$('auto-session').addEventListener('change', async () => {
  try {
    const res = await api.settings.save({ autoSessionId: $('auto-session').value || 'yandex' });
    if (res && !res.ok) toast(res.error || t('toast.saveFailed'), true);
  } catch (e) {
    toast(t('toast.errorPrefix') + (e && e.message ? e.message : e), true);
  }
});

$('auto-refresh-sessions').addEventListener('click', () => loadSessions());

async function loadSessions() {
  const sel = $('auto-session');
  const selected = sel.value || preferredSessionId;

  const optDefault = document.createElement('option');
  optDefault.value = 'yandex';
  optDefault.textContent = t('auto.sessionDefault');
  const optAuto = document.createElement('option');
  optAuto.value = 'auto';
  optAuto.textContent = t('auto.sessionAuto');
  sel.replaceChildren(optDefault, optAuto);

  try {
    const sessions = await api.auto.sessions();
    for (const s of sessions) {
      if (s.id === 'yandex' || s.id === 'auto') continue;
      const opt = document.createElement('option');
      opt.value = s.id;
      const label = `${s.name} (${s.id})`;
      opt.dataset.sessionLabel = label;
      opt.textContent = label;
      sel.appendChild(opt);
    }
    if (selected === 'yandex' || selected === 'auto' || sessions.some((s) => s.id === selected)) {
      sel.value = selected;
    }
  } catch {
    /* список сессий недоступен — остаются базовые варианты */
  }
}

// Живое превью формы
document.querySelectorAll('#tab-manual input, #tab-manual select, #tab-manual textarea').forEach((el) => {
  el.addEventListener('input', renderManualPreview);
  el.addEventListener('change', renderManualPreview);
});
MANUAL_VALIDATE_IDS.forEach((id) => {
  const el = $(id);
  if (el) el.addEventListener('input', () => clearFieldError(id));
});

// ── Аккаунт Яндекс Музыки ──────────────────────────────────────────────
$('ya-login').addEventListener('click', async () => {
  try {
    toast(t('toast.browserOpen'));
    const res = await api.yandex.login();
    if (res && res.ok) {
      toast(t('toast.tokenOk'));
      refreshTokenStatus();
    } else {
      toast((res && (res.error || res.code)) || t('toast.loginError'), true);
    }
  } catch (e) {
    toast(t('toast.errorPrefix') + (e && e.message ? e.message : e), true);
  }
});

$('ya-clear').addEventListener('click', async () => {
  await api.yandex.clearToken();
  refreshTokenStatus();
  toast(t('toast.tokenCleared'));
});

async function refreshTokenStatus() {
  try {
    const st = await api.yandex.tokenStatus();
    renderYaAccount(st && st.hasToken ? st.account || null : null, !!(st && st.hasToken), !!(st && st.decryptFailed));
  } catch {
    renderYaAccount(null, false, false);
  }
}

function renderYaAccount(account, hasToken, decryptFailed) {
  const card = $('ya-account');
  if (!card) return;
  const avatarEl = $('ya-account-avatar');
  const nameEl = $('ya-account-name');
  const loginEl = $('ya-account-login');
  card.classList.toggle('is-empty', !hasToken);
  // В карточке всегда одна актуальная кнопка: «Войти» без токена, «Выйти» с токеном.
  const loginBtn = $('ya-login');
  const clearBtn = $('ya-clear');
  if (loginBtn) loginBtn.hidden = !!hasToken;
  if (clearBtn) clearBtn.hidden = !hasToken;

  if (!hasToken) {
    if (avatarEl) avatarEl.innerHTML = ic('user', 16);
    if (nameEl) nameEl.textContent = decryptFailed ? t('auto.accountDecryptFailed') : t('auto.accountEmpty');
    if (loginEl) loginEl.textContent = decryptFailed ? t('auto.accountDecryptFailedSub') : t('ya.login');
    return;
  }
  if (!account) {
    if (avatarEl) avatarEl.innerHTML = ic('user', 16);
    if (nameEl) nameEl.textContent = t('auto.accountUnknown');
    if (loginEl) loginEl.textContent = t('auto.accountUnknownSub');
    return;
  }
  if (avatarEl) {
    avatarEl.innerHTML = account.avatarUrl ? `<img src="${escapeHtml(account.avatarUrl)}" alt="" />` : ic('user', 16);
  }
  if (nameEl) nameEl.textContent = account.displayName || account.login || t('auto.accountUnknown');
  if (loginEl) loginEl.textContent = account.login && account.login !== account.displayName ? '@' + account.login : '';
}

// ── Логи ───────────────────────────────────────────────────────────────
const MAX_LOG_LINES = 500;

function appendLog(line) {
  const view = $('log-view');
  if (view.dataset.empty === '1' || view.dataset.loading === '1') {
    view.dataset.empty = '';
    view.dataset.loading = '';
    view.textContent = '';
  }
  view.textContent += line + '\n';
  const lines = view.textContent.split('\n');
  if (lines.length > MAX_LOG_LINES) view.textContent = lines.slice(-MAX_LOG_LINES).join('\n');
  view.scrollTop = view.scrollHeight;
}

$('log-open').addEventListener('click', async () => {
  await api.log.open();
});

$('log-clear-view').addEventListener('click', () => {
  const view = $('log-view');
  view.textContent = t('logs.empty');
  view.classList.add('log-empty');
  view.dataset.empty = '1';
});

// ── Init ───────────────────────────────────────────────────────────────
(async function init() {
  try {
    await loadSettings();
    activatePane('basic');
    renderManualPreview();
    await loadSessions();
    refreshTokenStatus();
    renderStatus(await api.status.get());
    drawTrackCard(await api.status.track());
    syncTabPill();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(syncTabPill).catch(() => {});

    api.status.onUpdate(renderStatus);
    // Страховка от потерянного события статуса: раз в 8 секунд сверяем состояние.
    setInterval(refreshStatus, 8000);
    api.auto.onTrackUpdate(drawTrackCard);
    api.settings.onUpdate((flags) => {
      if (!flags) return;
      drawAutoStatus(!!flags.autoEnabled);
      drawManualStatus(!!flags.manualEnabled);
    });

    $('log-view').textContent = t('logs.loading');
    $('log-view').dataset.loading = '1';
    const log = await api.log.get(200);
    $('log-view').dataset.loading = '';
    $('log-view').textContent = typeof log === 'string' && log ? log : t('logs.empty');
    $('log-view').classList.toggle('log-empty', !(typeof log === 'string' && log));
    api.log.onUpdate(appendLog);
  } catch (e) {
    toast(t('toast.initError') + (e && e.message ? e.message : e), true);
  }
})();
