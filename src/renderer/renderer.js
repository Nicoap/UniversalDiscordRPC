'use strict';

const $ = (id) => document.getElementById(id);
const api = window.universalRpc;

// ── Иконки (inline SVG, Lucide-стиль) ──────────────────────────────────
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

// ── Интернационализация (i18n) ────────────────────────────────────────
// Два НЕЗАВИСИМЫХ языка: uiLanguage (интерфейс приложения, settings.language) и
// activityLanguage (язык активности Discord для Авто-режима, settings.activityLanguage).
// Раньше это было одно значение — разделено по итогам обратной связи (см. auto.languageHint).
const I18N_RU = {
  nav: { skip: 'Перейти к содержимому', sections: 'Разделы приложения', auto: 'Яндекс Музыка', manual: 'Ручной RPC', logs: 'Логи', settings: 'Настройки' },
  auto: {
    cardTitle: 'Яндекс Музыка', session: 'Медиа-сессия',
    sessionHint: '«Яндекс.Музыка» — рекомендуемый вариант. «Любая сессия» — текущая сессия Windows (SMTC), может оказаться YouTube.',
    activityType: 'Тип активности', buttons: 'Кнопки',
    btnBoth: 'Обе (браузер + приложение)', btnWeb: 'Только браузер', btnApp: 'Только приложение', btnNone: 'Без кнопок',
    language: 'Язык активности в Discord', languageHint: 'Определяет язык приложения Discord и подписей кнопок для Авто-режима. Язык интерфейса программы настраивается отдельно, во вкладке «Настройки».', oauth: 'Яндекс OAuth-токен', login: 'Войти / получить токен', clearToken: 'Сбросить токен',
    oauthHint: 'Нужен для регионов вне РФ / без VPN. Проходит OAuth в браузере и хранится зашифрованным (safeStorage).',
    coverAlt: 'Обложка трека', start: 'Включить Яндекс Музыку', refreshSessions: 'Обновить список сессий',
    nowPlaying: 'Сейчас играет', clearActivity: 'Очистить активность',
    startBtn: 'Включить Яндекс Музыку', stopBtn: 'Остановить',
    runningHint: 'Состояние: активен (обновление каждые 3 сек)', stoppedHint: 'Состояние: выключено',
    sessionDefault: 'Яндекс.Музыка (рекомендуется)', sessionAuto: 'Любая сессия (текущая — может оказаться YouTube)',
    statePlaying: 'Играет', statePaused: 'Пауза', pausedOn: 'На паузе · ', listenOn: 'Слушать на Яндекс.Музыке',
    account: 'Аккаунт', accountEmpty: 'Аккаунт не подключён', accountUnknown: 'Токен получен ✓', accountUnknownSub: 'Данные аккаунта недоступны',
    accountDecryptFailed: 'Не удалось расшифровать токен', accountDecryptFailedSub: 'Похоже, он сохранён на другом компьютере/учётке — войдите заново',
  },
  type: {
    playing: 'Играет в', listening: 'Слушает', watching: 'Смотрит', competing: 'Соревнуется в',
    playingLong: 'Играет (PLAYING)', listeningLong: 'Слушает (LISTENING)', watchingLong: 'Смотрит (WATCHING)', competingLong: 'Соревнуется (COMPETING)',
  },
  manual: {
    cardTitle: 'Активность', type: 'Тип активности',
    discordAppId: 'Свой Discord Application ID', discordAppIdPh: 'оставьте пустым — встроенный',
    discordAppIdHint: 'Только цифры (Discord Developer Portal → General Information → Application ID). Пусто = встроенное приложение YanMusDcRPC.',
    discordAppIdError: 'Должен быть числовым Discord Application ID (Developer Portal → General Information)',
    fallbackHint: 'Значение по умолчанию из Discord-приложения — так же подставится в реальной активности, если поле оставить пустым',
    appName: 'Имя активности (title)', appNamePh: 'например: CS2',
    appNameHint: 'Заголовок в Discord: «Играет в [имя]». Пусто = имя приложения',
    details: 'Название (details)', detailsPh: 'Вторая строка',
    state: 'Состояние (state)', statePh: 'Третья строка',
    images: 'Изображения', largeImage: 'Большое изображение (URL или ключ ассета)', largeImagePh: 'https://… или имя ассета',
    largeText: 'Текст при наведении', largeTextPh: 'Подпись большого изображения',
    smallImage: 'Маленькое изображение', smallImagePh: 'https://… или имя ассета',
    smallText: 'Текст при наведении', smallTextPh: 'Подпись маленького изображения',
    timer: 'Таймер', timerButtons: 'Таймер и кнопки', elapsed: 'Прошедшее время (сек, 0 = выкл)', left: 'До конца (сек, 0 = выкл)',
    buttons: 'Кнопки (макс. 2, label|url через перевод строки)',
    buttonsPh: 'Играть|https://example.com\nСмотреть|https://example.com',
    orchestration: 'Оркестрация (party & secrets)', partyId: 'Party ID', partyIdPh: 'например: party-1',
    partySize: 'Размер (size)', partyMax: 'Максимум (max)',
    matchSecret: 'Match secret', matchSecretPh: 'для «Присоединиться»',
    joinSecret: 'Join secret', joinSecretPh: 'для «Присоединиться»',
    spectateSecret: 'Spectate secret', spectateSecretPh: 'для «Наблюдать»',
    instance: 'Создать party (instance)', instanceHint: 'Показывать «Присоединиться» с party ID',
    partyButtonsClash: 'Если заданы свои кнопки (выше), Discord покажет только их — автокнопка «Присоединиться» из party/secrets не отобразится одновременно с ними.',
    buttonsFormatError: 'Формат кнопок: каждая строка вида Название|https://адрес',
    buttonsUrlError: 'Некорректная ссылка в кнопках — нужен http(s) адрес',
    buttonsMaxError: 'Максимум 2 кнопки',
    partyMaxError: 'Максимум не может быть меньше размера',
    preview: 'Превью', rpcOn: 'Включить ручной RPC',
    apply: 'Применить', clear: 'Очистить', clearFields: 'Очистить поля', clearFieldsConfirm: 'Очистить все поля ручной активности? Это действие нельзя отменить.', save: 'Сохранить настройки',
    startBtn: 'Включить ручной RPC', stopBtn: 'Выключить ручной RPC',
    emptyTitle: '— не заполнено —', leftFmt: ' · осталось ', leftOnly: 'осталось ', players: ' игроков',
  },
  logs: { cardTitle: 'Журнал приложения', open: 'Открыть файл лога', clearView: 'Очистить окно', loading: 'Загрузка лога…', empty: 'Лог ещё пуст…' },
  settings: {
    cardTitle: 'Запуск и поведение', autostart: 'Автозапуск при старте Windows',
    startMinimized: 'Запускать свёрнутым (в трей)', closeToTray: 'Закрытие окна — в трей',
    appearance: 'Внешний вид и логи', theme: 'Тема окна', themeDark: 'Тёмная', themeLight: 'Светлая',
    accent: 'Акцент', logLevel: 'Уровень логирования',
    logDebug: 'Отладка', logInfo: 'Информация', logWarn: 'Только предупреждения', logError: 'Только ошибки',
    language: 'Язык интерфейса', languageSegAria: 'Язык интерфейса',
    languageHint: 'Переключает язык интерфейса. Применяется сразу и сохраняется.',
    themePreset: 'Пресеты оформления', themePresetNone: '— свой вариант —',
    themePresetHint: 'Готовая связка «тема + акцент + фон». Применяется сразу; сохраняется кнопкой ниже.',
    bg: 'Фон окна', bgDefault: 'по умолчанию',
    openData: 'Открыть папку данных', save: 'Сохранить настройки',
    autoSaveHint: 'Изменения на этой вкладке применяются и сохраняются сразу — эта кнопка не обязательна.',
  },
  accent: { discord: 'Акцент: Discord синий', sunset: 'Акцент: Закат', deepPurple: 'Акцент: Глубокий фиолет', purple: 'Акцент: Фиолетовый', pink: 'Акцент: Розовый', green: 'Акцент: Зелёный', teal: 'Акцент: Бирюзовый', red: 'Акцент: Красный', custom: 'Свой цвет акцента' },
  bg: { coal: 'Фон: Уголь', midnight: 'Фон: Полночь', violetDark: 'Фон: Тёмный фиолет', forest: 'Фон: Лес', coffee: 'Фон: Эспрессо', graphite: 'Фон: Графит', indigo: 'Фон: Индиго', plum: 'Фон: Слива', custom: 'Свой цвет фона' },
  manualPresets: { cardTitle: 'Пресеты активности', name: 'Название пресета', namePh: 'например: CS2 мид', saveBtn: 'Сохранить текущую форму', apply: 'Применить', delete: 'Удалить', empty: 'Нет сохранённых пресетов',
    share: 'Поделиться', importLabel: 'Код пресета для импорта', importPh: 'Вставьте код, полученный через «Поделиться»', importBtn: 'Импортировать',
    shareHint: 'Кнопка «Поделиться» у пресета копирует код в буфер обмена — отправьте его другому, чтобы он импортировал ваш пресет через поле выше.' },
  status: { connecting: 'Подключение…', autoManualOk: 'Яндекс ✓ · Ручной ✓', autoOk: 'Яндекс ✓ · Ручной —', manualOk: 'Яндекс — · Ручной ✓', disconnected: 'Discord не подключён' },
  ya: { yes: 'Токен: получен ✓', no: 'Токен: не получен', unknown: 'Токен: неизвестно' },
  toast: {
    manualApplied: 'Активность применена ✓', discordError: 'Ошибка: Discord не подключён',
    manualOn: 'Ручной RPC включён ✓', manualOff: 'Ручной RPC выключен', stopError: 'Ошибка выключения',
    cleared: 'Активность очищена', error: 'Ошибка',
    settingsSaved: 'Настройки сохранены ✓', settingsApplied: 'Настройки применены ✓', saveError: 'Ошибка сохранения настроек',
    presetSaved: 'Пресет сохранён ✓', presetApplied: 'Пресет применён ✓', presetDeleted: 'Пресет удалён ✓', presetLimit: 'Максимум 10 пресетов', presetNameRequired: 'Введите название пресета',
    autoApplied: 'Настройки Яндекс Музыки применены ✓', saveFailed: 'Ошибка сохранения',
    autoStarted: 'Яндекс Музыка включена ✓', autoStartFailed: 'Не удалось включить Яндекс Музыку', autoStopped: 'Яндекс Музыка выключена',
    autoCleared: 'Активность Яндекс Музыки очищена', clearError: 'Ошибка очистки',
    fieldsCleared: 'Поля очищены ✓',
    browserOpen: 'Открываю браузер для входа…', tokenOk: 'Токен получен ✓', loginError: 'Ошибка входа', tokenCleared: 'Токен сброшен',
    initError: 'Ошибка инициализации: ', errorPrefix: 'Ошибка: ',
    validationError: 'Исправьте подсвеченное поле', presetCopied: 'Код пресета скопирован ✓', presetCopyError: 'Не удалось скопировать код',
    presetImportEmpty: 'Вставьте код пресета', presetImportError: 'Некорректный код пресета', presetImported: 'Пресет импортирован ✓',
  },
};

const I18N_EN = {
  nav: { skip: 'Skip to content', sections: 'App sections', auto: 'Yandex Music', manual: 'Manual RPC', logs: 'Logs', settings: 'Settings' },
  auto: {
    cardTitle: 'Yandex Music', session: 'Media session',
    sessionHint: '“Yandex.Music” is recommended. “Any session” — current Windows media session (SMTC), may be YouTube.',
    activityType: 'Activity type', buttons: 'Buttons',
    btnBoth: 'Both (browser + app)', btnWeb: 'Browser only', btnApp: 'App only', btnNone: 'No buttons',
    language: 'Discord activity language', languageHint: 'Sets the Discord application and button captions for Auto mode. The app’s own interface language is a separate setting in the Settings tab.', oauth: 'Yandex OAuth token', login: 'Sign in / get token', clearToken: 'Reset token',
    oauthHint: 'Required outside RU / without VPN. Runs OAuth in the browser and stores it encrypted (safeStorage).',
    coverAlt: 'Track cover', start: 'Enable Yandex Music', refreshSessions: 'Refresh session list',
    nowPlaying: 'Now playing', clearActivity: 'Clear activity',
    startBtn: 'Enable Yandex Music', stopBtn: 'Stop',
    runningHint: 'Status: active (updates every 3 s)', stoppedHint: 'Status: off',
    sessionDefault: 'Yandex.Music (recommended)', sessionAuto: 'Any session (current — may be YouTube)',
    statePlaying: 'Playing', statePaused: 'Paused', pausedOn: 'Paused · ', listenOn: 'Listen on Yandex.Music',
    account: 'Account', accountEmpty: 'Account not linked', accountUnknown: 'Token received ✓', accountUnknownSub: 'Account details unavailable',
    accountDecryptFailed: 'Couldn’t decrypt the saved token', accountDecryptFailedSub: 'It looks like it was saved on a different computer/account — sign in again',
  },
  type: {
    playing: 'Playing', listening: 'Listening to', watching: 'Watching', competing: 'Competing in',
    playingLong: 'Playing (PLAYING)', listeningLong: 'Listening (LISTENING)', watchingLong: 'Watching (WATCHING)', competingLong: 'Competing (COMPETING)',
  },
  manual: {
    cardTitle: 'Activity', type: 'Activity type',
    discordAppId: 'Custom Discord Application ID', discordAppIdPh: 'leave empty to use the built-in one',
    discordAppIdHint: 'Digits only (Discord Developer Portal → General Information → Application ID). Empty = the built-in YanMusDcRPC application.',
    discordAppIdError: 'Must be a numeric Discord Application ID (Developer Portal → General Information)',
    fallbackHint: 'Default value from the Discord application — used automatically in the real activity when the field is left empty',
    appName: 'Activity name (title)', appNamePh: 'e.g. CS2',
    appNameHint: 'Discord header: “Playing [name]”. Empty = app name',
    details: 'Name (details)', detailsPh: 'Second line',
    state: 'State', statePh: 'Third line',
    images: 'Images', largeImage: 'Large image (URL or asset key)', largeImagePh: 'https://… or asset name',
    largeText: 'Hover text', largeTextPh: 'Large image caption',
    smallImage: 'Small image', smallImagePh: 'https://… or asset name',
    smallText: 'Hover text', smallTextPh: 'Small image caption',
    timer: 'Timer', timerButtons: 'Timer & buttons', elapsed: 'Elapsed (sec, 0 = off)', left: 'Ends in (sec, 0 = off)',
    buttons: 'Buttons (max 2, label|url per line)',
    buttonsPh: 'Play|https://example.com\nWatch|https://example.com',
    orchestration: 'Orchestration (party & secrets)', partyId: 'Party ID', partyIdPh: 'e.g. party-1',
    partySize: 'Size', partyMax: 'Max',
    matchSecret: 'Match secret', matchSecretPh: 'for “Join”',
    joinSecret: 'Join secret', joinSecretPh: 'for “Join”',
    spectateSecret: 'Spectate secret', spectateSecretPh: 'for “Spectate”',
    instance: 'Create party (instance)', instanceHint: 'Show “Join” with party ID',
    partyButtonsClash: 'If you set your own buttons (above), Discord will show only those — the auto “Join” button from party/secrets won’t appear alongside them.',
    buttonsFormatError: 'Button format: each line should look like Label|https://address',
    buttonsUrlError: 'Invalid button link — needs an http(s) address',
    buttonsMaxError: 'Maximum 2 buttons',
    partyMaxError: 'Max cannot be smaller than size',
    preview: 'Preview', rpcOn: 'Enable manual RPC',
    apply: 'Apply', clear: 'Clear', clearFields: 'Clear fields', clearFieldsConfirm: 'Clear all manual activity fields? This can’t be undone.', save: 'Save settings',
    startBtn: 'Enable manual RPC', stopBtn: 'Disable manual RPC',
    emptyTitle: '— not filled —', leftFmt: ' · left ', leftOnly: 'left ', players: ' players',
  },
  logs: { cardTitle: 'App log', open: 'Open log file', clearView: 'Clear view', loading: 'Loading log…', empty: 'Log is empty yet…' },
  settings: {
    cardTitle: 'Startup & behavior', autostart: 'Auto-start with Windows',
    startMinimized: 'Start minimized (to tray)', closeToTray: 'Close to tray',
    appearance: 'Appearance & logs', theme: 'Window theme', themeDark: 'Dark', themeLight: 'Light',
    accent: 'Accent', logLevel: 'Log level',
    logDebug: 'Debug', logInfo: 'Info', logWarn: 'Warnings only', logError: 'Errors only',
    language: 'Interface language', languageSegAria: 'Interface language',
    languageHint: 'Switches the interface language. Applies immediately and is saved.',
    themePreset: 'Appearance presets', themePresetNone: '— custom —',
    themePresetHint: 'A ready combo of “theme + accent + background”. Applies immediately; saved by the button below.',
    bg: 'Window background', bgDefault: 'default',
    openData: 'Open data folder', save: 'Save settings',
    autoSaveHint: 'Changes on this tab apply and save immediately — this button isn’t required.',
  },
  accent: { discord: 'Accent: Discord blue', sunset: 'Accent: Sunset', deepPurple: 'Accent: Deep purple', purple: 'Accent: Purple', pink: 'Accent: Pink', green: 'Accent: Green', teal: 'Accent: Teal', red: 'Accent: Red', custom: 'Custom accent color' },
  bg: { coal: 'Background: Coal', midnight: 'Background: Midnight', violetDark: 'Background: Dark violet', forest: 'Background: Forest', coffee: 'Background: Espresso', graphite: 'Background: Graphite', indigo: 'Background: Indigo', plum: 'Background: Plum', custom: 'Custom background color' },
  manualPresets: { cardTitle: 'Activity presets', name: 'Preset name', namePh: 'e.g. CS2 mid', saveBtn: 'Save current form', apply: 'Apply', delete: 'Delete', empty: 'No saved presets',
    share: 'Share', importLabel: 'Preset code to import', importPh: 'Paste the code you got via “Share”', importBtn: 'Import',
    shareHint: 'The preset’s “Share” button copies a code to the clipboard — send it to someone else so they can import your preset via the field above.' },
  status: { connecting: 'Connecting…', autoManualOk: 'Yandex ✓ · Manual ✓', autoOk: 'Yandex ✓ · Manual —', manualOk: 'Yandex — · Manual ✓', disconnected: 'Discord not connected' },
  ya: { yes: 'Token: ready ✓', no: 'Token: not set', unknown: 'Token: unknown' },
  toast: {
    manualApplied: 'Activity applied ✓', discordError: 'Error: Discord not connected',
    manualOn: 'Manual RPC enabled ✓', manualOff: 'Manual RPC disabled', stopError: 'Error disabling',
    cleared: 'Activity cleared', error: 'Error',
    settingsSaved: 'Settings saved ✓', settingsApplied: 'Settings applied ✓', saveError: 'Error saving settings',
    presetSaved: 'Preset saved ✓', presetApplied: 'Preset applied ✓', presetDeleted: 'Preset deleted ✓', presetLimit: 'Maximum 10 presets', presetNameRequired: 'Enter a preset name',
    autoApplied: 'Yandex Music settings applied ✓', saveFailed: 'Error saving',
    autoStarted: 'Yandex Music enabled ✓', autoStartFailed: 'Failed to enable Yandex Music', autoStopped: 'Yandex Music disabled',
    autoCleared: 'Yandex Music activity cleared', clearError: 'Clear error',
    fieldsCleared: 'Fields cleared ✓',
    browserOpen: 'Opening browser to sign in…', tokenOk: 'Token received ✓', loginError: 'Sign-in error', tokenCleared: 'Token reset',
    initError: 'Init error: ', errorPrefix: 'Error: ',
    validationError: 'Fix the highlighted field', presetCopied: 'Preset code copied ✓', presetCopyError: 'Failed to copy code',
    presetImportEmpty: 'Paste a preset code', presetImportError: 'Invalid preset code', presetImported: 'Preset imported ✓',
  },
};

const I18N = { ru: I18N_RU, en: I18N_EN };
let uiLanguage = 'ru';
let lastStatus = null;

function t(key) {
  const dict = I18N[uiLanguage] || I18N.ru;
  return key.split('.').reduce((o, k) => (o == null ? o : o[k]), dict) || key;
}

// Рендер всех динамических надписей на текущем языке
function syncLanguageDynamic() {
  renderStatus(lastStatus);
  drawManualStatus(manualRunning);
  drawAutoStatus(autoRunning);
  refreshTokenStatus();
  renderManualPreview();
  drawTrackCard(lastTrackData);
  syncLogViewText();
}

// Заглушка лога перерисовывается под язык; реальные строки лога не трогаем
function syncLogViewText() {
  const view = $('log-view');
  if (!view) return;
  if (view.dataset.empty === '1') view.textContent = t('logs.empty');
  else if (view.dataset.loading === '1') view.textContent = t('logs.loading');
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
  // Синхронизация обоих контролов языка (сегмент в Настройках + select в Яндекс Музыке)
  const seg = $('settings-language-seg');
  if (seg) {
    seg.querySelectorAll('[data-lang-val]').forEach((btn) => {
      const on = btn.dataset.langVal === uiLanguage;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-checked', String(on));
    });
  }
  // Примечание: #auto-language больше НЕ синхронизируется с uiLanguage здесь — это язык активности
  // Discord (activityLanguage), он не связан с языком интерфейса и устанавливается только в loadSettings().
  // Статические опции сессии (yandex/auto) — динамические сессии из API не трогаем
  const sessionSel = $('auto-session');
  if (sessionSel) {
    const optY = sessionSel.querySelector('option[value="yandex"]');
    if (optY) optY.textContent = t('auto.sessionDefault');
    const optA = sessionSel.querySelector('option[value="auto"]');
    if (optA) optA.textContent = t('auto.sessionAuto');
  }
  syncLanguageDynamic();
  // Динамические подписи (hex-хинты фона/акцента) под новый язык
  syncThemeUI();
  // Кнопки пресетов и заглушка списка под новый язык
  renderPresets();
}

// ── Статус-пилл в шапке ────────────────────────────────────────────────
function setStatus(state, text) {
  const pill = $('status-pill');
  pill.className = 'status-pill ' + state;
  $('status-text').textContent = text;
}

function renderStatus(st) {
  lastStatus = st;
  const auto = st && st.auto;
  const manual = st && st.manual;
  const aOk = auto && auto.connected;
  const mOk = manual && manual.connected;
  if (!st) {
    setStatus('connecting', t('status.connecting'));
  } else if (aOk && mOk) {
    setStatus('connected', t('status.autoManualOk'));
  } else if (aOk) {
    setStatus('connected', t('status.autoOk'));
  } else if (mOk) {
    setStatus('connected', t('status.manualOk'));
  } else {
    setStatus('disconnected', t('status.disconnected'));
  }
}

// ── Вкладки ────────────────────────────────────────────────────────────
// Roving tabindex по WAI-ARIA APG: Tab входит/выходит только в активную
// вкладку, внутри — стрелки ←/→ и Home/End; по клику тоже переключаем.
const tabList = Array.from(document.querySelectorAll('.tab'));

function activateTab(tab, moveFocus = false) {
  tabList.forEach((t) => {
    const on = t === tab;
    t.classList.toggle('active', on);
    t.setAttribute('aria-selected', String(on));
    t.setAttribute('tabindex', on ? '0' : '-1');
  });
  document.querySelectorAll('.section').forEach((s) => s.classList.remove('active'));
  $('tab-' + tab.dataset.tab).classList.add('active');
  if (moveFocus) tab.focus();
  syncTabIndicator();
}

tabList.forEach((tab) => tab.addEventListener('click', () => activateTab(tab)));

document.querySelector('[role="tablist"]').addEventListener('keydown', (e) => {
  const idx = tabList.indexOf(document.activeElement);
  if (idx < 0 || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
  e.preventDefault();
  const next =
    e.key === 'Home' ? tabList[0] :
    e.key === 'End' ? tabList[tabList.length - 1] :
    tabList[(idx + (e.key === 'ArrowRight' ? 1 : -1) + tabList.length) % tabList.length];
  activateTab(next, true);
});

// «Жидкий» индикатор: плывёт к активной вкладке по глобальным координатам
const tabIndicator = document.querySelector('.tab-indicator');

function syncTabIndicator() {
  if (!tabIndicator) return;
  const active = tabList.find((t) => t.classList.contains('active')) || tabList[0];
  const tr = active.getBoundingClientRect();
  const lr = tabIndicator.parentElement.getBoundingClientRect();
  tabIndicator.style.width = tr.width + 'px';
  tabIndicator.style.transform = 'translateX(' + (tr.left - lr.left) + 'px)';
  tabIndicator.style.opacity = '1';
}

window.addEventListener('resize', () => syncTabIndicator());
if (document.fonts) document.fonts.ready.then(() => syncTabIndicator());

// ── Загрузка настроек ──────────────────────────────────────────────────
async function loadSettings() {
  const s = await api.settings.get();

  // Вкладка Яндекс Музыки
  $('auto-activity-type').value = String(s.autoActivityType ?? 2);
  $('auto-button-mode').value = s.buttonMode ?? 'both';
  // Язык активности Discord — НЕ язык интерфейса (s.language), отдельное поле.
  $('auto-language').value = s.activityLanguage ?? 'ru';

  // Мануал-вкладка — имена полей строго по схеме types.ts (общая логика с пресетами)
  fillManualForm(s);

  // Вкладка «Настройки»
  $('set-autostart').checked = !!s.autoStart;
  $('set-start-minimized').checked = !!s.startMinimized;
  $('set-close-to-tray').checked = !!s.closeToTray;
  $('set-log-level').value = s.logLevel || 'info';
  applyAppearance(s.accent, s.bg);

  // Состояние кнопки Яндекс Музыки
  drawAutoStatus(!!s.autoEnabled);
  // Состояние кнопки мануал
  drawManualStatus(!!s.manualEnabled);
  // Язык интерфейса (data-i18n + динамические узлы)
  applyLanguage(s.language ?? 'ru');

  // Пресеты мануальной активности
  manualPresets = Array.isArray(s.manualPresets) ? s.manualPresets : [];
  renderPresets();

  // Пользовательские пресеты цвета
  colorPresets = Array.isArray(s.colorPresets) ? s.colorPresets : [];
  renderColorPresets();
}

// ── Мануальный режим ───────────────────────────────────────────────────
// Усечение строки до N байт (UTF-8) — согласовано с RPC_DEFAULTS.MAX_BUTTON_BYTES (32)
function truncateLabel(text, maxBytes) {
  const s = String(text == null ? '' : text).trim();
  if (!maxBytes) return s;
  const enc = new TextEncoder();
  let bytes = 0;
  let out = '';
  for (const ch of s) {
    const bl = enc.encode(ch).length;
    if (bytes + bl > maxBytes) break;
    bytes += bl;
    out += ch;
  }
  return out === s ? s : out + '…';
}

function parseButtons(text) {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const idx = line.indexOf('|');
      if (idx === -1) return null;
      const label = truncateLabel(line.slice(0, idx), 32);
      let url = line.slice(idx + 1).trim();
      // Discord принимает только http(s): схема без http выпадала молча в main
      // (sanitizeManualButtons), поэтому «example.com/page» в кнопках не работал.
      if (url && !/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) url = 'https://' + url;
      return label && url ? { label, url } : null;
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

// Заполнение формы из снимка настроек — используется и при загрузке
// сохранённых настроек, и при применении пресета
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
  $('man-elapsed').value = s.manualStartTimestamp > 0 ? s.manualStartTimestamp : 0;
  $('man-left').value = s.manualEndTimestamp > 0 ? s.manualEndTimestamp : 0;
  $('man-buttons').value = (s.manualButtons || []).map((b) => b.label + '|' + b.url).join('\n');
  $('man-party-id').value = s.manualPartyId || '';
  $('man-party-size').value = s.manualPartySize || 1;
  $('man-party-max').value = s.manualPartyMax || 1;
  const sec = s.manualSecrets || {};
  $('man-match-secret').value = sec.match || '';
  $('man-join-secret').value = sec.join || '';
  $('man-spectate-secret').value = sec.spectate || '';
  $('man-party-instance').checked = !!s.manualInstance;
}

// Очистить все поля формы ручного RPC (кнопка «Очистить поля») — в отличие от man-clear,
// который только снимает текущую активность в Discord, эта кнопка сбрасывает саму форму.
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
  renderManualPreview();
}

// Разворачивает все выпадающие категории ручной настройки — вызывается при применении
// пресета, чтобы пользователь сразу увидел, какие поля заполнились, а не искал их вручную по свёрнутым категориям.
function expandAllManualAccordions() {
  document.querySelectorAll('#tab-manual details.acc').forEach((d) => { d.open = true; });
}

// Точки-индикаторы у заголовков аккордеона: показывают, в какой свёрнутой категории
// есть заполненные данные — чтобы не открывать каждую вкладку ради проверки.
function setDot(id, on) {
  const el = $(id);
  if (el) el.classList.toggle('filled', !!on);
}
function updateAccordionBadges() {
  const s = collectManualSnapshot();
  setDot('acc-dot-activity', !!(s.manualName || s.manualDetails || s.manualState || s.manualAppId));
  setDot('acc-dot-images', !!(s.manualLargeImage || s.manualLargeImageText || s.manualSmallImage || s.manualSmallImageText));
  setDot('acc-dot-timer', !!(s.manualStartTimestamp || s.manualEndTimestamp || (s.manualButtons && s.manualButtons.length)));
  const sec = s.manualSecrets || {};
  setDot('acc-dot-party', !!(s.manualPartyId || sec.match || sec.join || sec.spectate || s.manualInstance));
}

// ── Пресеты мануальной активности ───────────────────────────────────────
// Хранятся внутри AppSettings.manualPresets (массив {name, snapshot}) и
// персистятся тем же api.settings.save — отдельных IPC-каналов не нужно
let manualPresets = [];
const MANUAL_PRESET_MAX = 10;

// Кэш данных Discord-приложения (имя/иконка) по client id — используется ТОЛЬКО для
// более понятного превью в самом приложении (и живого, и у пресетов): если поле
// названия/картинки не заполнено вручную — показываем то, что реально покажется само собой — имя/иконку
// Discord-приложения, которое реально будет использовано (свой App ID или встроенный). В самую
// активность Discord это НЕ подмешивается — там это и так подтягивается самим Discord.
const manualAppInfoCache = new Map();

function isManualAppInfoResolved(rawAppId) {
  const key = (rawAppId || '').trim();
  const v = manualAppInfoCache.get(key);
  return v !== undefined && !(v && typeof v.then === 'function');
}

function peekManualAppInfo(rawAppId) {
  const key = (rawAppId || '').trim();
  const v = manualAppInfoCache.get(key);
  if (!v || typeof v.then === 'function') return null;
  return v;
}

async function getManualAppInfo(rawAppId) {
  const key = (rawAppId || '').trim();
  const cached = manualAppInfoCache.get(key);
  if (cached !== undefined) return cached;
  const promise = api.manual.appInfo(key).then(
    (res) => {
      const value = res && res.name ? { name: res.name, iconUrl: res.iconUrl || null } : null;
      manualAppInfoCache.set(key, value);
      return value;
    },
    () => {
      manualAppInfoCache.set(key, null);
      return null;
    },
  );
  manualAppInfoCache.set(key, promise);
  return promise;
}

// Код пресета для шаринга между пользователями — base64 от JSON {name, snapshot}, без сети
// и без сервера: копируется в буфер обмена и вставляется в поле импорта у другого человека.
function encodePreset(preset) {
  try {
    return btoa(unescape(encodeURIComponent(JSON.stringify({ name: preset.name, snapshot: preset.snapshot }))));
  } catch {
    return '';
  }
}

function decodePreset(code) {
  try {
    const json = decodeURIComponent(escape(atob(code.trim())));
    const obj = JSON.parse(json);
    if (!obj || typeof obj !== 'object' || !obj.snapshot || typeof obj.snapshot !== 'object') return null;
    return { name: String(obj.name || '').slice(0, 40) || t('manualPresets.namePh'), snapshot: obj.snapshot };
  } catch {
    return null;
  }
}

function renderPresets() {
  const list = $('preset-list');
  if (!list) return;
  list.innerHTML = '';
  if (!manualPresets.length) {
    const empty = document.createElement('span');
    empty.className = 'hint';
    empty.textContent = t('manualPresets.empty');
    list.appendChild(empty);
    return;
  }
  manualPresets.forEach((p, i) => {
    const row = document.createElement('div');
    row.className = 'preset-item';
    const name = document.createElement('span');
    name.className = 'pname';
    name.textContent = p.name;
    name.title = p.name;
    const applyBtn = document.createElement('button');
    applyBtn.className = 'btn small';
    applyBtn.textContent = t('manualPresets.apply');
    applyBtn.setAttribute('aria-label', (p.name || '') + ' — ' + t('manualPresets.apply'));
    applyBtn.addEventListener('click', () => {
      fillManualForm(p.snapshot);
      expandAllManualAccordions();
      renderManualPreview();
      toast(t('toast.presetApplied'));
    });
    const delBtn = document.createElement('button');
    delBtn.className = 'btn small secondary';
    delBtn.innerHTML = ic('trash', 13);
    delBtn.setAttribute('aria-label', (p.name || '') + ' — ' + t('manualPresets.delete'));
    delBtn.addEventListener('click', async () => {
      manualPresets.splice(i, 1);
      await api.settings.save({ manualPresets });
      renderPresets();
      toast(t('toast.presetDeleted'));
    });
    const shareBtn = document.createElement('button');
    shareBtn.className = 'btn small secondary';
    shareBtn.innerHTML = ic('share', 13);
    shareBtn.setAttribute('aria-label', (p.name || '') + ' — ' + t('manualPresets.share'));
    shareBtn.addEventListener('click', async () => {
      const code = encodePreset(p);
      if (!code) { toast(t('toast.presetCopyError'), true); return; }
      try {
        await navigator.clipboard.writeText(code);
        toast(t('toast.presetCopied'));
      } catch {
        toast(t('toast.presetCopyError'), true);
      }
    });
    row.append(name, shareBtn, applyBtn, delBtn);
    const previewPop = document.createElement('div');
    previewPop.className = 'preset-preview-pop';
    previewPop.innerHTML = '<div class="activity">' + buildActivityPreviewHtml(p.snapshot, peekManualAppInfo(p.snapshot.manualAppId)) + '</div>';
    row.appendChild(previewPop);
    list.appendChild(row);
  });

  // Прогреваем данные Discord-приложений для пресетов, у которых их ещё нет в кэше — после
  // загрузки перерисовываем список, чтобы превью сразу показало имя/иконку приложения. Проверка
  // на isManualAppInfoResolved не даёт зациклиться в бесконечный renderPresets() — после того как
  // ключ разрешён (даже в null), повторный вызов ничего не запустит.
  const uniqueAppIds = new Set(manualPresets.map((p) => (p.snapshot.manualAppId || '').trim()));
  const pending = [...uniqueAppIds].filter((id) => !isManualAppInfoResolved(id));
  if (pending.length) {
    Promise.allSettled(pending.map((id) => getManualAppInfo(id))).then(() => renderPresets());
  }
}

$('preset-save').addEventListener('click', async () => {
  const name = $('preset-name').value.trim();
  if (!name) {
    toast(t('toast.presetNameRequired'), true);
    return;
  }
  if (manualPresets.length >= MANUAL_PRESET_MAX) {
    toast(t('toast.presetLimit'), true);
    return;
  }
  manualPresets.push({ name, snapshot: collectManualSnapshot() });
  await api.settings.save({ manualPresets });
  $('preset-name').value = '';
  renderPresets();
  toast(t('toast.presetSaved'));
});

const presetImportBtn = $('preset-import-btn');
if (presetImportBtn) {
  presetImportBtn.addEventListener('click', async () => {
    const code = $('preset-import-code').value.trim();
    if (!code) {
      toast(t('toast.presetImportEmpty'), true);
      return;
    }
    const decoded = decodePreset(code);
    if (!decoded) {
      toast(t('toast.presetImportError'), true);
      return;
    }
    if (manualPresets.length >= MANUAL_PRESET_MAX) {
      toast(t('toast.presetLimit'), true);
      return;
    }
    // Избегаем коллизий имён — если пресет с таким именем уже есть, добавляем номер
    const existingNames = new Set(manualPresets.map((p) => p.name));
    let finalName = decoded.name;
    let n = 2;
    while (existingNames.has(finalName)) finalName = decoded.name + ' (' + n++ + ')';
    manualPresets.push({ name: finalName, snapshot: decoded.snapshot });
    await api.settings.save({ manualPresets });
    $('preset-import-code').value = '';
    renderPresets();
    toast(t('toast.presetImported'));
  });
}

// Валидация формы ручного RPC ПЕРЕД отправкой в Discord. Раньше невалидные строки кнопок
// (без "|", с пустым label/url) молча отбрасывались parseButtons() без объяснения пользователю,
// поэтому человек не понимал, почему активность выглядит не так, как ожидалось — теперь
// конкретное поле подсвечивается красным и отправка блокируется до исправления.
function setFieldError(id, msg) {
  const el = $(id);
  if (!el) return;
  const field = el.closest('.field') || el.parentElement;
  if (!field) return;
  field.classList.add('has-error');
  let msgEl = field.querySelector('.field-error-msg');
  if (!msgEl) {
    msgEl = document.createElement('span');
    msgEl.className = 'field-error-msg';
    field.appendChild(msgEl);
  }
  msgEl.textContent = msg;
}

function clearFieldError(id) {
  const el = $(id);
  if (!el) return;
  const field = el.closest('.field') || el.parentElement;
  if (!field) return;
  field.classList.remove('has-error');
  const msgEl = field.querySelector('.field-error-msg');
  if (msgEl) msgEl.remove();
}

const MANUAL_VALIDATE_IDS = ['man-buttons', 'man-party-max', 'man-large-image', 'man-small-image', 'man-discord-app-id'];
function clearAllManualFieldErrors() {
  MANUAL_VALIDATE_IDS.forEach(clearFieldError);
}

// Проверяет форму на ошибки, которые раньше молча роняли SET_ACTIVITY или тихо отбрасывались.
// Возвращает { ok, firstId } — при ok:false первое невалидное поле уже подсвечено и его нужно
// только сфокусировать.
function validateManualForm() {
  clearAllManualFieldErrors();
  let firstId = null;
  const fail = (id, msg) => {
    setFieldError(id, msg);
    if (!firstId) firstId = id;
  };

  // Свой Discord Application ID: либо пусто, либо чисто-числовой snowflake — согласовано с проверкой в main.ts (manualClientId()).
  const appId = $('man-discord-app-id').value.trim();
  if (appId && !/^\d{15,25}$/.test(appId)) {
    fail('man-discord-app-id', t('manual.discordAppIdError'));
  }

  // Кнопки: каждая непустая строка должна иметь вид label|url с валидным http(s) URL
  const rawLines = $('man-buttons').value.split('\n').map((l) => l.trim()).filter(Boolean);
  if (rawLines.length > 2) {
    fail('man-buttons', t('manual.buttonsMaxError'));
  }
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

  // Party: max не может быть меньше size (раньше молча подправлялось на бэкенде)
  const pid = $('man-party-id').value.trim();
  if (pid) {
    const size = Number($('man-party-size').value) || 1;
    const max = Number($('man-party-max').value) || 0;
    if (max > 0 && max < size) fail('man-party-max', t('manual.partyMaxError'));
  }

  return { ok: !firstId, firstId };
}

function focusInvalidField(id) {
  const el = $(id);
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.focus();
}

$('man-apply').addEventListener('click', async () => {
  const v = validateManualForm();
  if (!v.ok) {
    toast(t('toast.validationError'), true);
    focusInvalidField(v.firstId);
    return;
  }
  const res = await api.manual.set(collectManualSnapshot());
  if (res && res.ok) {
    toast(t('toast.manualApplied'));
  } else {
    toast((res && res.error) || t('toast.discordError'), true);
  }
});

// ── Переключатель ручного режима (вкл/выкл) ────────────────────────────
let manualRunning = false;
function drawManualStatus(running) {
  manualRunning = running;
  const btn = $('man-start');
  if (!btn) return;
  btn.innerHTML = ic(running ? 'stop' : 'play', 14, true) +
    '<span>' + (running ? t('manual.stopBtn') : t('manual.startBtn')) + '</span>';
  btn.classList.toggle('secondary', running);
}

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
  toast(t('toast.fieldsCleared'));
});

$('man-save').addEventListener('click', async () => {
  const snap = collectManualSnapshot();
  // Всё из формы уже в схеме types.ts — сохраняем как есть; кнопки/party
  // применяются к RPC только нажатием «Применить»
  await api.settings.save(snap);
  toast(t('toast.settingsSaved'));
});

// ── Оформление: акцент и фон ─────────────────────────────────────────────
// Отдельного переключателя «Тёмная/Светлая» больше нет — контрастность (тёмный/светлый
// текст и поверхности) выводится АВТОМАТИЧЕСКИ из яркости выбранного фона
// (body[data-bg-theme] в CSS). Выбираете тёмный фон — получаете тёмную тему, выбираете светлый
// (например вводите #ffffff в hex-поле) — получаете светлую. Отдельного тумблера не нужно.
const ACCENT_PRESETS = [
  { value: '#5865f2', label: 'Discord синий' },
  { value: '#ffb347', label: 'Закат' },
  { value: '#2e1a47', label: 'Глубокий фиолет' },
  { value: '#a855f7', label: 'Фиолетовый' },
  { value: '#e84393', label: 'Розовый' },
  { value: '#23a55a', label: 'Зелёный' },
  { value: '#14b8a6', label: 'Бирюзовый' },
  { value: '#f23f43', label: 'Красный' },
];
// Стандартная тема приложения: акцент «Закат» (#ffb347) — не первый в палитре выше,
// чтобы не менять порядок отображения свотчей — поэтому задан явно, а не через PRESETS[0].
const ACCENT_DEFAULT = '#ffb347';

// Пресеты фона окна — и тёмные, и светлые (контраст выводится автоматически по яркости)
const BG_PRESETS = [
  { value: '#14161b', label: 'Уголь' },
  { value: '#0f1b2d', label: 'Полночь' },
  { value: '#1b0f2b', label: 'Тёмный фиолет' },
  { value: '#101c17', label: 'Лес' },
  { value: '#2a1a12', label: 'Эспрессо' },
  { value: '#1f1d20', label: 'Графит' },
  { value: '#1a1a2e', label: 'Индиго' },
  { value: '#2b2030', label: 'Слива' },
  { value: '#eef0f3', label: 'Бумага' },
  { value: '#ffffff', label: 'Белый' },
];
// См. комментарий у ACCENT_DEFAULT выше — тот же принцип для фона («Тёмный фиолет», #1b0f2b).
const BG_DEFAULT = '#1b0f2b';

// Текущий выбор UI-контролов. Применяется ЖИВЬЁМ И АВТОСОХРАНЯЕТСЯ через
// persistSettingsTab() ниже.
const uiState = { accent: ACCENT_DEFAULT, bg: BG_DEFAULT };

// Относительная яркость (WCAG-стиль): > 0.5 → тёмный текст на акценте/фоне
function relLuminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  const ch = [n >> 16, (n >> 8) & 0xff, n & 0xff].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

function isValidHex(value) {
  return /^#[0-9a-f]{6}$/i.test(String(value == null ? '' : value).trim());
}

function normalizeAccent(value) {
  const v = String(value == null ? '' : value).trim().toLowerCase();
  return isValidHex(v) ? v : ACCENT_DEFAULT;
}

function normalizeBg(value) {
  const v = String(value == null ? '' : value).trim().toLowerCase();
  return isValidHex(v) ? v : BG_DEFAULT;
}

// Применение фона окна: bg — всегда валидный hex. Производные поверхности
// (--bg2/--panel/--border/--border-strong) выводятся из него через CSS color-mix по
// body[data-bg-theme] с мягкими шагами сдвига (5–18%) — один источник правды, цвета не
// «выбеляются» и не искажаются сильно относительно выбранного цвета.
function applyBg(bg) {
  document.body.dataset.bg = bg;
  document.body.dataset.bgTheme = relLuminance(bg) > 0.5 ? 'light' : 'dark';
  document.body.style.setProperty('--bg', bg);
}

// Синхронизация контролов с текущим выбором (палитры акцента/фона + hex-поля)
function syncThemeUI() {
  document.querySelectorAll('.swatch[data-accent-val]').forEach((sw) => {
    const isCustom = sw.dataset.accentVal === 'custom';
    const on =
      uiState.accent === sw.dataset.accentVal ||
      (isCustom && !ACCENT_PRESETS.some((p) => p.value === uiState.accent));
    sw.classList.toggle('active', on);
  });
  const custom = $('set-accent-custom');
  if (custom) {
    custom.value = uiState.accent;
    const wrap = custom.closest('.swatch');
    if (wrap) wrap.style.setProperty('--sw', uiState.accent);
  }
  const accentHex = $('set-accent-hex');
  if (accentHex && document.activeElement !== accentHex) {
    accentHex.value = uiState.accent;
    accentHex.classList.remove('invalid');
  }

  document.querySelectorAll('.swatch[data-bg-val]').forEach((sw) => {
    const isCustom = sw.dataset.bgVal === 'custom';
    const on =
      uiState.bg === sw.dataset.bgVal ||
      (isCustom && !BG_PRESETS.some((p) => p.value === uiState.bg));
    sw.classList.toggle('active', on);
  });
  const bgCustom = $('set-bg-custom');
  if (bgCustom) {
    bgCustom.value = uiState.bg;
    const wrap = bgCustom.closest('.swatch');
    if (wrap) wrap.style.setProperty('--sw', uiState.bg);
  }
  const bgHex = $('set-bg-hex');
  if (bgHex && document.activeElement !== bgHex) {
    bgHex.value = uiState.bg;
    bgHex.classList.remove('invalid');
  }

  syncPresetSelect();
}

// Держит выпадающий список пресетов в синхроне с текущими акцентом/фоном: если пара точно
// совпадает с одним из готовых пресетов — показываем его имя в списке (не сбрасываем
// на плейсхолдер сразу после выбора, как было раньше — это выглядело так, будто пресет
// не применился). Плейсхолдер «— свой вариант —» показываем ТОЛЬКО когда текущие
// акцент/фон действительно не совпадают ни с одним готовым пресетом — то есть это реально
// свой подобранный/сохранённый вариант, а не один из предложенных.
function syncPresetSelect() {
  const sel = $('set-theme-preset');
  if (!sel) return;
  const match = THEME_PRESETS.find((p) => p.accent === uiState.accent && p.bg === uiState.bg);
  sel.value = match ? match.id : '';
}

function applyAppearance(accent, bg) {
  uiState.accent = normalizeAccent(accent !== undefined ? accent : uiState.accent);
  uiState.bg = normalizeBg(bg !== undefined ? bg : uiState.bg);
  document.body.dataset.accent = uiState.accent;
  document.body.style.setProperty('--accent', uiState.accent);
  document.body.style.setProperty('--on-accent', relLuminance(uiState.accent) > 0.5 ? '#1c1e24' : '#ffffff');
  applyBg(uiState.bg);
  syncThemeUI();
}

// Палитра акцента — применяем сразу и автосохраняем
document.querySelectorAll('.swatch[data-accent-val]').forEach((sw) => {
  sw.addEventListener('click', () => {
    if (sw.dataset.accentVal === 'custom') return;
    applyAppearance(sw.dataset.accentVal, undefined);
    persistSettingsTab();
  });
});
const accentCustom = $('set-accent-custom');
if (accentCustom) {
  accentCustom.addEventListener('input', () => {
    applyAppearance(accentCustom.value, undefined);
    persistSettingsTab(400);
  });
}

// Фон окна: пресеты + произвольный цвет — тоже применяем сразу и автосохраняем
document.querySelectorAll('.swatch[data-bg-val]').forEach((sw) => {
  sw.addEventListener('click', () => {
    if (sw.dataset.bgVal === 'custom') return;
    applyAppearance(undefined, sw.dataset.bgVal);
    persistSettingsTab();
  });
});
const bgCustom = $('set-bg-custom');
if (bgCustom) {
  bgCustom.addEventListener('input', () => {
    applyAppearance(undefined, bgCustom.value);
    persistSettingsTab(400);
  });
}

// Текстовые hex-поля — точный ввод вроде #1b0f2b
function wireHexInput(inputId, apply) {
  const el = $(inputId);
  if (!el) return;
  el.addEventListener('input', () => {
    let v = el.value.trim();
    if (v && !v.startsWith('#')) v = '#' + v;
    if (isValidHex(v)) {
      el.classList.remove('invalid');
      apply(v.toLowerCase());
      persistSettingsTab(400);
    } else {
      el.classList.toggle('invalid', v.length > 0);
    }
  });
  el.addEventListener('blur', () => {
    el.classList.remove('invalid');
    syncThemeUI();
  });
}
wireHexInput('set-accent-hex', (v) => applyAppearance(v, undefined));
wireHexInput('set-bg-hex', (v) => applyAppearance(undefined, v));

// Готовые пресеты оформления: связка «акцент + фон» (и тёмные, и светлые — контраст
// выводится автоматически по яркости фона). Применяем и сразу сохраняем.
const THEME_PRESETS = [
  { id: 'discord', accent: '#5865f2', bg: '#14161b' },
  { id: 'midnight', accent: '#a855f7', bg: '#0f1b2d' },
  { id: 'forest', accent: '#23a55a', bg: '#101c17' },
  { id: 'sunset', accent: '#ffb347', bg: '#2a1a12' },
  { id: 'paper', accent: '#5865f2', bg: '#eef0f3' },
  { id: 'candy', accent: '#e84393', bg: '#fff0f6' },
  { id: 'ocean', accent: '#22d3ee', bg: '#0b1e2d' },
  { id: 'rosequartz', accent: '#fb7185', bg: '#2b1620' },
  { id: 'amber', accent: '#f59e0b', bg: '#1f1607' },
  { id: 'cyberpunk', accent: '#ff2ec4', bg: '#0d0221' },
  { id: 'mono', accent: '#6b7280', bg: '#f5f5f5' },
  { id: 'nord', accent: '#88c0d0', bg: '#2e3440' },
  { id: 'dracula', accent: '#bd93f9', bg: '#282a36' },
  { id: 'solarized', accent: '#268bd2', bg: '#002b36' },
  { id: 'mint', accent: '#10b981', bg: '#eafff5' },
  { id: 'blossom', accent: '#f472b6', bg: '#fff5f8' },
];
const presetSel = $('set-theme-preset');
if (presetSel) {
  presetSel.addEventListener('change', () => {
    const p = THEME_PRESETS.find((x) => x.id === presetSel.value);
    if (!p) return; // плейсхолдер выбран вручную — ничего не меняем
    applyAppearance(p.accent, p.bg); // вызовет syncThemeUI() → syncPresetSelect(), он сам поставит правильное значение
    persistSettingsTab();
  });
}

// ── Мои пресеты цвета (пользовательские, хранятся в AppSettings.colorPresets) ────
let colorPresets = [];
const COLOR_PRESET_MAX = 20;

function renderColorPresets() {
  const list = $('colorpreset-list');
  if (!list) return;
  list.innerHTML = '';
  if (!colorPresets.length) return;
  colorPresets.forEach((p, i) => {
    const row = document.createElement('div');
    row.className = 'preset-item';
    const sw = document.createElement('span');
    sw.style.cssText = 'width:16px;height:16px;border-radius:5px;flex:0 0 auto;border:1px solid var(--border-strong);background:' + p.bg;
    sw.style.boxShadow = 'inset 0 0 0 3px ' + p.accent;
    const name = document.createElement('span');
    name.className = 'pname';
    name.textContent = p.name;
    name.title = p.name;
    const applyBtn = document.createElement('button');
    applyBtn.className = 'btn small';
    applyBtn.textContent = t('manualPresets.apply');
    applyBtn.setAttribute('aria-label', (p.name || '') + ' — ' + t('manualPresets.apply'));
    applyBtn.addEventListener('click', () => {
      applyAppearance(p.accent, p.bg);
      persistSettingsTab();
      toast(t('toast.presetApplied'));
    });
    const delBtn = document.createElement('button');
    delBtn.className = 'btn small secondary';
    delBtn.innerHTML = ic('trash', 13);
    delBtn.setAttribute('aria-label', (p.name || '') + ' — ' + t('manualPresets.delete'));
    delBtn.addEventListener('click', async () => {
      colorPresets.splice(i, 1);
      await api.settings.save({ colorPresets });
      renderColorPresets();
      toast(t('toast.presetDeleted'));
    });
    row.append(sw, name, applyBtn, delBtn);
    list.appendChild(row);
  });
}

const colorPresetSaveBtn = $('colorpreset-save');
if (colorPresetSaveBtn) {
  colorPresetSaveBtn.addEventListener('click', async () => {
    const nameEl = $('colorpreset-name');
    const name = nameEl.value.trim();
    if (!name) {
      toast(t('toast.presetNameRequired'), true);
      return;
    }
    if (colorPresets.length >= COLOR_PRESET_MAX) {
      toast(t('toast.presetLimit'), true);
      return;
    }
    colorPresets.push({ name, accent: uiState.accent, bg: uiState.bg });
    await api.settings.save({ colorPresets });
    nameEl.value = '';
    renderColorPresets();
    toast(t('toast.presetSaved'));
  });
}

// Языковой сегмент в настройках — применяем сразу и персистим
document.querySelectorAll('#settings-language-seg [data-lang-val]').forEach((btn) => {
  btn.addEventListener('click', async () => {
    applyLanguage(btn.dataset.langVal);
    try {
      const res = await api.settings.save({ language: uiLanguage });
      if (res && !res.ok) toast(res.error || t('toast.saveFailed'), true);
    } catch (e) {
      toast(t('toast.errorPrefix') + (e && e.message ? e.message : e), true);
    }
  });
});
// ── Превью активности (в стиле Discord-карточки) ───────────────────────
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
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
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
  return ic(fallback || 'music', 20);
}

function autoTypeLabel() {
  const isListening = Number($('auto-activity-type').value) === 2;
  return t(isListening ? 'type.listening' : 'type.playing');
}

let lastTrackData = null;
let previewLastSig = null;

function renderAutoPreview(data) {
  const wrap = $('auto-preview');
  if (!data || !data.track) {
    previewTickData = null;
    previewLastSig = null;
    if (wrap) wrap.style.display = 'none';
    return;
  }
  lastTrackData = data;
  previewTickData = data;
  // Якорь ОБЯЗАТЕЛЬНО обновляем ДО построения HTML — иначе начальный текст таймера брался
  // бы напрямую из track.positionMs (сырое значение SMTC) и на мгновение показывал 0:00,
  // когда SMTC отдавал positionMs равным 0/undefined на отдельном полле (баг из сообщения:
  // «периодически высвечивается 0:00 и вновь нормальное время»). Сам текст таймера
  // всегда считается отдельно ниже через computePreviewElapsedMs — одна и та же формула для первого
  // рендера и для тикера, без «сырых» значений.
  updatePreviewAnchor(data);
  wrap.style.display = '';
  const track = data.track;
  const search = data.searchResult;

  const title = search?.title || track.title || '—';
  const artist = search?.artists?.[0] || track.artist || '—';
  const album = search?.albumTitle || track.album || '';
  const sub = album && album !== title ? artist + ' — ' + album : artist;
  const cover = search?.coverUrl || (track.coverArtUrl ? 'data:image/png;base64,' + track.coverArtUrl : '');

  let buttonsHtml = '';
  if ($('auto-button-mode').value !== 'none' && search?.trackUrl) {
    const label = t('auto.listenOn');
    buttonsHtml = previewButtonsHtml([{ label, url: search.trackUrl }]);
  }

  // Перестраиваем innerHTML ЦЕЛИКОМ ТОЛЬКО когда видимая часть реально изменилась — раньше это
  // происходило на КАЖДОМ полле (~раз в 3с), даже когда менялась только позиция — лишний DOM-чёрновый
  // рефлоу/репарс и именно он был второй причиной моргания 0:00 (новый <span> для таймера
  // создавался с текстом из этого же сырого значения каждые 3с, пока его не поправлял следующий
  // тик тикера до секунды позже).
  const sig = title + '\u0000' + artist + '\u0000' + sub + '\u0000' + cover + '\u0000' + buttonsHtml + '\u0000' + autoTypeLabel() + '\u0000' + (track.isPaused ? 1 : 0);
  if (sig !== previewLastSig) {
    previewLastSig = sig;
    wrap.innerHTML =
      '<div class="activity-main">' +
      '<div class="a-icon">' + previewIconHtml(cover, 'music') +
        '<span class="a-badge">' + ic('music', 14) + '</span>' +
      '</div>' +
      '<div class="a-body">' +
      '<div class="a-eyebrow">' + autoTypeLabel() + '</div>' +
      '<div class="a-title">' + escapeHtml(title) + '</div>' +
      '<div class="a-sub">' + escapeHtml(sub) + '</div>' +
      '<div class="a-timer">' + (track.isPaused ? ic('pause', 12) : ic('play', 12)) + '<span></span></div>' +
      '</div>' +
      '</div>' +
      buttonsHtml;
  }

  // Текст таймера — всегда отдельно, через единую anchor-формулу (никогда сырое значение).
  const durMs = Math.max(0, track.durationMs || search?.durationMs || 0);
  const timerEl = wrap.querySelector('.a-timer span');
  if (timerEl) {
    const elapsedMs = computePreviewElapsedMs(track);
    timerEl.textContent =
      (track.isPaused ? t('auto.pausedOn') : '') +
      fmtClock(elapsedMs / 1000) + ' / ' +
      fmtClock(durMs / 1000);
  }

  ensurePreviewTickerRunning();
}

// ── Тикер таймера превью ──
// Позиция из SMTC приходит раз в ~3с (поллинг) и «замирает» между ними; таймер в
// приложении должен идти плавно. Между апдейтами досчитываем позицию по Date.now()
// (как это делает сам Discord от startTimestamp), а каждый новый поллинг даёт свежую
// базовую позицию и обновляет tickAt.
let previewTickData = null;
let previewAnchorMs = 0;
let previewAnchorAt = 0;
let previewTickerTimer = null;
let previewTrackKey = null;

// Ключ трека для определения «это тот же трек или новый» — при смене трека якорь всегда
// переставляется без проверок на регресс.
function trackKeyOf(data) {
  const tr = data && data.track;
  if (!tr) return null;
  const title = data.searchResult?.title || tr.title || '';
  const artist = data.searchResult?.artists?.[0] || tr.artist || '';
  return title + '\u0000' + artist;
}

// Анкер-таймер: позиция из SMTC приходит раз в ~3с (поллинг) и часто «замирает» между
// опросами или даже кратковременно откатывается назад к позиции последней паузы при
// возобновлении воспроизведения (см. комментарий в mediaControl.ts). Раньше каждый поллинг
// безусловно переставлял якорь на эту «замёрзшую» позицию — таймер доходил до текущего значения
// и откатывался назад на каждом опросе (баг из сообщения). Теперь якорь переставляется только
// вперёд (или при смене трека/паузе) — регрессные значения из SMTC игнорируются как шум.
function updatePreviewAnchor(data) {
  const tr = data.track;
  const key = trackKeyOf(data);
  const trackChanged = key !== previewTrackKey;
  previewTrackKey = key;

  const rawBaseMs = Math.max(0, tr.positionMs || 0);

  if (tr.isPaused) {
    // На паузе SMTC отдаёт точную позицию — просто фиксируем её без экстраполяции.
    previewAnchorMs = rawBaseMs;
    previewAnchorAt = Date.now();
  } else if (trackChanged || !previewTickerTimer) {
    // Новый трек или первый запуск тикера — берём позицию как есть.
    previewAnchorMs = rawBaseMs;
    previewAnchorAt = Date.now();
  } else {
    // Продолжаем играть тот же трек: если новая позиция от SMTC меньше того, что мы уже
    // показываем (экстраполировано от предыдущего якоря) — это шум/лаг источника, а не
    // реальный откат назад — игнорируем регресс и продолжаем считать от текущего якоря.
    const expectedNowMs = previewAnchorMs + (Date.now() - previewAnchorAt);
    if (rawBaseMs >= expectedNowMs - 1500) {
      // Новая позиция согласуется с ожиданием (или ушла вперёд, например перемотка) — принимаем.
      previewAnchorMs = rawBaseMs;
      previewAnchorAt = Date.now();
    }
    // иначе — оставляем старый якорь, тикер продолжит считать плавно от него
  }
}

// Единая формула «позиция сейчас» по текущему якорю — используется И для первого рендера
// (renderAutoPreview), И для каждого тика тикера ниже — чтобы после перестройки DOM таймер
// никогда не показывал сырое/нулевое значение даже на долю секунды.
function computePreviewElapsedMs(tr) {
  if (!tr) return 0;
  if (tr.isPaused) return previewAnchorMs;
  const durMs = Math.max(0, tr.durationMs || 0);
  const cap = durMs > 0 ? durMs : Number.POSITIVE_INFINITY;
  return Math.min(previewAnchorMs + (Date.now() - previewAnchorAt), cap);
}

function ensurePreviewTickerRunning() {
  if (previewTickerTimer) return;
  previewTickerTimer = setInterval(() => {
    if (!previewTickData || !previewTickData.track) return;
    const el = document.querySelector('#auto-preview .a-timer span');
    if (!el) return;
    const trNow = previewTickData.track;
    setSoundwavePaused(trNow.isPaused);
    const durMs = Math.max(0, trNow.durationMs || previewTickData.searchResult?.durationMs || 0);
    const elapsedMs = computePreviewElapsedMs(trNow);
    el.textContent =
      (trNow.isPaused ? t('auto.pausedOn') : '') +
      fmtClock(elapsedMs / 1000) + ' / ' +
      fmtClock(durMs / 1000);
  }, 1000);
}

// Окно скрыто в трей / свёрнуто — Chromium может тормозить или замораживать
// интервалы. backgroundThrottling:false в main не даёт замораживаться совсем,
// но при возврате видимости пересаживаем базовую позицию тикера и тянем свежую
// позицию трека, чтобы UI-таймер не «застывал» на старом значении.
// Попутно: также ставит на паузу все декоративные CSS-анимации (блобы фона, soundwave и т.д.),
// пока окно скрыто/свёрнуто в трей — оптимизация ресурсов: backgroundThrottling:false в main.ts
// намеренно не даёт Chromium замораживать setInterval-таймер выше, но это же самое
// свойство держит на полной частоте и CSS-анимации, которые никто не видит, бесполезно грузя CPU/GPU.
document.addEventListener('visibilitychange', () => {
  const hidden = document.visibilityState !== 'visible';
  document.body.classList.toggle('bg-paused', hidden);
  if (hidden) return;
  if (previewTickData) { updatePreviewAnchor(previewTickData); ensurePreviewTickerRunning(); }
  api.status.track()
    .then((data) => { if (data && data.track) drawTrackCard(data); })
    .catch(() => { /* статус недоступен — тикер продолжит по previewTickData */ });
});

function renderManualPreview() {
  const wrap = $('manual-preview');
  if (!wrap) return;
  wrap.style.display = '';
  const snapshot = collectManualSnapshot();
  const appIdKey = (snapshot.manualAppId || '').trim();
  if (!isManualAppInfoResolved(appIdKey)) {
    void getManualAppInfo(appIdKey).then(() => {
      // Перерисовываем, ТОЛЬКО если поле App ID тем временем не сменилось — иначе устаревший
      // fetch переписал бы актуальный кадр превью.
      if ($('man-discord-app-id').value.trim() === appIdKey) renderManualPreview();
    });
  }
  wrap.innerHTML = buildActivityPreviewHtml(snapshot, peekManualAppInfo(appIdKey));
  updateAccordionBadges();
}

// Строит HTML превью Discord-активности из снимка со структурой manual-полей —
// используется как для живого превью формы, так и для ховер-превью сохранённых пресетов,
// чтобы оба места всегда выглядели одинаково.
// appInfo (может быть null) — {name, iconUrl} того Discord-приложения, которое реально будет
// использовано (свой App ID из s.manualAppId или встроенный) — подставляется в незаполненные
// вручную поля имени/картинки, чтобы превью не было пустым плейсхолдером — так же покажетсять
// само в Discord, когда поле оставлено пустым.
function buildActivityPreviewHtml(s, appInfo) {
  s = s || {};
  const type = Number(s.manualActivityType) || 0;
  const tl = typeLabel(type);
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

  const timerIcon = ic('play', 12);
  let timer = '';
  if (elapsed > 0 && leftSec > 0) timer = fmtClock(elapsed) + t('manual.leftFmt') + fmtClock(leftSec);
  else if (elapsed > 0) timer = fmtClock(elapsed);
  else if (leftSec > 0) timer = t('manual.leftOnly') + fmtClock(leftSec);

  const party = partySize > 0 ? partySize + '/' + partyMax + t('manual.players') : '';

  // Незаполненные вручную название/картинка подставляются с Discord-приложения (свой App ID или
  // встроенный) — только для понятности ЭТОГО превью; в реальную активность Discord и так
  // подставляет их сам, когда поле не задано.
  const fallbackName = appInfo && appInfo.name ? appInfo.name : '';
  const fallbackIcon = appInfo && appInfo.iconUrl ? appInfo.iconUrl : '';
  const effectiveAppName = appName || fallbackName;
  const usingFallbackName = !appName && !!fallbackName;
  const iconSrc = large || small || fallbackIcon;
  const usingFallbackIcon = !large && !small && !!fallbackIcon;

  const iconHtml = previewIconHtml(iconSrc, type === 2 ? 'music' : 'gamepad');
  const badgeHtml = /^https?:|^data:/.test(small) ? '<span class="a-badge">' + previewIconHtml(small, 'gamepad') + '</span>' : '';
  const btnHtml = previewButtonsHtml(s.manualButtons);

  const fallbackTitle = usingFallbackName || usingFallbackIcon ? ' title="' + escapeHtml(t('manual.fallbackHint')) + '"' : '';
  const eyebrowAppHtml = effectiveAppName
    ? ' <span class="a-eyebrow-app' + (usingFallbackName ? ' is-fallback' : '') + '"' + (usingFallbackName ? fallbackTitle : '') + '>' +
      escapeHtml(effectiveAppName) + '</span>'
    : '';

  return (
    '<div class="activity-main">' +
    '<div class="a-icon' + (usingFallbackIcon ? ' is-fallback' : '') + '"' + (usingFallbackIcon ? fallbackTitle : '') + '>' + iconHtml + badgeHtml + '</div>' +
    '<div class="a-body">' +
    '<div class="a-eyebrow">' + escapeHtml(tl) + eyebrowAppHtml + '</div>' +
    '<div class="a-title">' + escapeHtml(details || t('manual.emptyTitle')) + '</div>' +
    (state ? '<div class="a-sub">' + escapeHtml(state) + '</div>' : '') +
    (timer ? '<div class="a-timer">' + timerIcon + '<span>' + escapeHtml(timer) + '</span></div>' : '') +
    (party ? '<div class="a-party">' + escapeHtml(party) + '</div>' : '') +
    '</div>' +
    '</div>' +
    btnHtml
  );
}

// ── Вкладка «Настройки» ────────────────────────────────────────────────
function collectSettingsTab() {
  return {
    autoStart: $('set-autostart').checked,
    startMinimized: $('set-start-minimized').checked,
    closeToTray: $('set-close-to-tray').checked,
    logLevel: $('set-log-level').value,
    accent: uiState.accent,
    bg: uiState.bg,
    language: uiLanguage,
  };
}

// Автосохранение всей вкладки «Настройки» (тема/акцент/фон/автозапуск/трей/логи).
// Раньше эти контролы менялись ТОЛЬКО визуально и сбрасывались без явного клика по
// «Сохранить настройки» — именно поэтому переключение темы выглядело как «настройка ничего
// не делает» — визуально всё менялось, но после перезапуска сбрасывалось.
let settingsPersistTimer = null;
async function persistSettingsTab(debounceMs = 0) {
  const doSave = async () => {
    const next = collectSettingsTab();
    try {
      const res = await api.settings.save(next);
      if (res && !res.ok) toast(res.error || t('toast.saveError'), true);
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

$('set-save').addEventListener('click', async () => {
  const next = collectSettingsTab();
  const res = await api.settings.save(next);
  if (res && res.ok) {
    applyAppearance(next.accent, next.bg);
    toast(t('toast.settingsApplied'));
  } else {
    toast((res && res.error) || t('toast.saveError'), true);
  }
});

// Автозапуск/трей/уровень логов — тоже автосохраняются при изменении, а не только при
// явном нажатии «Сохранить» — раньше эти чекбоксы вообще не имели собственных слушателей.
['set-autostart', 'set-start-minimized', 'set-close-to-tray'].forEach((id) => {
  const el = $(id);
  if (el) el.addEventListener('change', () => persistSettingsTab());
});
const setLogLevel = $('set-log-level');
if (setLogLevel) setLogLevel.addEventListener('change', () => persistSettingsTab());

$('set-open-data').addEventListener('click', async () => {
  await api.app.openDataDir();
});

// Живое превью и валидация
// Настройки Яндекс Музыки применяются мгновенно: раньше change здесь только перерисовывал
// превью — смена языка/типа/кнопок не сохранялась и не доходила до работающего
// режима Яндекс Музыки. Теперь пишем в main (applySettings сам перезапустит контроллер,
// если от языка поменялся clientId).
['auto-activity-type', 'auto-button-mode', 'auto-language'].forEach((id) => {
  const el = $(id);
  if (!el) return;
  el.addEventListener('change', async () => {
    renderAutoPreview(lastTrackData);
    try {
      const res = await api.settings.save({
        activityLanguage: $('auto-language').value,
        autoActivityType: Number($('auto-activity-type').value),
        buttonMode: $('auto-button-mode').value,
      });
      if (res && !res.ok) toast(res.error || t('toast.saveFailed'), true);
      else toast(t('toast.autoApplied'));
    } catch (e) {
      toast(t('toast.errorPrefix') + (e && e.message ? e.message : e), true);
    }
  });
});
// Переключение устройства (сессии Я.Музыки) тоже персистим: фильтр сессий в main
// читает настройку на каждом полле, так что перезапуск не нужен.
$('auto-session').addEventListener('change', async () => {
  try {
    const res = await api.settings.save({ autoSessionId: $('auto-session').value || 'yandex' });
    if (res && !res.ok) toast(res.error || t('toast.saveFailed'), true);
  } catch (e) {
    toast(t('toast.errorPrefix') + (e && e.message ? e.message : e), true);
  }
});
const refreshManualPreview = () => {
  renderManualPreview();
};
document.querySelectorAll('#tab-manual input, #tab-manual select, #tab-manual textarea').forEach((el) => {
  el.addEventListener('input', refreshManualPreview);
  el.addEventListener('change', refreshManualPreview);
});
// Сброс подсвечки ошибки при редактировании поля — чтобы красная рамка не висела после того,
// как пользователь уже исправил значение (полная проверка всё равно идёт заново при отправке).
MANUAL_VALIDATE_IDS.forEach((id) => {
  const el = $(id);
  if (el) el.addEventListener('input', () => clearFieldError(id));
});

// ── Яндекс Музыка ────────────────────────────────────────────────────────
let autoRunning = false;

function drawAutoStatus(running) {
  autoRunning = running;
  $('auto-status-hint').textContent = running ? t('auto.runningHint') : t('auto.stoppedHint');
  $('auto-start').innerHTML = ic(running ? 'stop' : 'play', 14, true) +
    '<span>' + (running ? t('auto.stopBtn') : t('auto.startBtn')) + '</span>';
  $('auto-start').classList.toggle('secondary', running);
}

$('auto-start').addEventListener('click', async () => {
  try {
    if (!autoRunning) {
      const payload = {
        autoActivityType: Number($('auto-activity-type').value),
        buttonMode: $('auto-button-mode').value,
        activityLanguage: $('auto-language').value,
        autoSessionId: $('auto-session').value || 'yandex', // по умолчанию только Яндекс.Музыка
      };
      const res = await api.auto.start(payload);
      if (res && res.ok) {
        drawAutoStatus(true);
        toast(t('toast.autoStarted'));
      } else {
        drawAutoStatus(false);
        toast(t('toast.autoStartFailed'), true);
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
    const res = await api.auto.clear(); // auto:clear + супрессия на 30 сек
    toast(res && res.ok ? t('toast.autoCleared') : t('toast.clearError'), !(res && res.ok));
  } catch (e) {
    toast(t('toast.errorPrefix') + (e && e.message ? e.message : e), true);
  }
});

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

$('auto-refresh-sessions').addEventListener('click', loadSessions);

async function loadSessions() {
  const sel = $('auto-session');
  const selected = sel.value;
  sel.innerHTML = '';
  // «Яндекс.Музыка» — первый и рекомендуемый вариант (по умолчанию),
  // избавляет от YouTube-активности при смене окна
  const optDefault = document.createElement('option');
  optDefault.value = 'yandex';
  optDefault.textContent = t('auto.sessionDefault');
  sel.appendChild(optDefault);
  const optAuto = document.createElement('option');
  optAuto.value = 'auto';
  optAuto.textContent = t('auto.sessionAuto');
  sel.appendChild(optAuto);

  try {
    const sessions = await api.auto.sessions();
    for (const s of sessions) {
      const opt = document.createElement('option');
      opt.value = s.id;
      opt.textContent = `${s.name} (${s.id})`;
      sel.appendChild(opt);
    }
    if (
      selected !== '' &&
      (selected === 'yandex' || selected === 'auto' || sessions.some((s) => s.id === selected))
    ) {
      sel.value = selected;
    }
  } catch {
    // список сессий недоступен — остаётся «Яндекс.Музыка»
  }
}

// ── Soundwave: анимация «сейчас играет» в карточке трека ─────────────────
let soundwaveReady = false;
function buildSoundwave() {
  const el = $('auto-soundwave');
  if (!el || soundwaveReady) return;
  soundwaveReady = true;
  // Бары детерминированы (без Math.random при каждом ререндере): высота из
  // sin*cos-паттерна, задержка и длительность — цикл по остаткам, чтобы волна
  // выглядела «музыкальной», а не равномерным гулом.
  const N = 36;
  let html = '';
  for (let i = 0; i < N; i++) {
    const h = 0.35 + 0.55 * Math.abs(Math.sin(i * 0.62) * Math.cos(i * 0.31));
    const delay = ((i % 7) * 0.09).toFixed(2);
    const dur = (0.7 + (i % 5) * 0.09).toFixed(2);
    html += '<span class="sw-b" style="--sw-h:' + h.toFixed(3) + ';--sw-delay:' + delay +
      's;--sw-dur:' + dur + 's"></span>';
  }
  el.innerHTML = html;
}
function setSoundwavePaused(paused) {
  const el = $('auto-soundwave');
  if (!el) return;
  el.classList.toggle('paused', !!paused);
  el.classList.toggle('running', !paused);
}

// ── Карточка «Сейчас играет» ───────────────────────────────────────────
function drawTrackCard(data) {
  const card = $('auto-track-card');
  if (!data || !data.track) {
    lastTrackData = null;
    card.style.display = 'none';
    renderAutoPreview(null);
    return;
  }
  lastTrackData = data;
  card.style.display = '';
  $('auto-title').textContent = data.searchResult?.title || data.track.title || '—';
  $('auto-artist').textContent = data.searchResult?.artists?.[0] || data.track.artist || '—';
  const cover = $('auto-cover');
  if (data.searchResult?.coverUrl) {
    cover.src = data.searchResult.coverUrl;
    cover.style.display = '';
  } else {
    cover.style.display = 'none';
  }
  const paused = data.track.isPaused;
  setSoundwavePaused(paused);
  $('auto-state').innerHTML = ic(paused ? 'pause' : 'play', 12) + '<span>' + (paused ? t('auto.statePaused') : t('auto.statePlaying')) + '</span>';
  renderAutoPreview(data);
}

// ── Токен-статус ───────────────────────────────────────────────────────
async function refreshTokenStatus() {
  try {
    const st = await api.yandex.tokenStatus();
    renderYaAccount(st && st.hasToken ? (st.account || null) : null, !!(st && st.hasToken), false, !!(st && st.decryptFailed));
  } catch {
    renderYaAccount(null, false, true, false);
  }
}

// Карточка аккаунта в правой части строки OAuth: если токен есть — показываем, в какой
// аккаунт вошёл пользователь (login.yandex.ru через IPC); если токен есть, но данные
// аккаунта получить не удалось — показываем нейтральное «токен получен» вместо ошибки. decryptFailed —
// токен есть в settings.json, но safeStorage не смог его расшифровать (перенесли на другой ПК/
// учётку, переустановили Windows) — это НЕ то же самое, что просто «нет токена».
function renderYaAccount(account, hasToken, unknown, decryptFailed) {
  const card = $('ya-account');
  if (!card) return;
  const avatarEl = $('ya-account-avatar');
  const nameEl = $('ya-account-name');
  const loginEl = $('ya-account-login');
  card.classList.toggle('is-connected', !!hasToken);
  card.classList.toggle('is-empty', !hasToken);
  if (!hasToken) {
    if (avatarEl) avatarEl.innerHTML = ic('user', 16);
    if (nameEl) {
      nameEl.removeAttribute('data-i18n');
      nameEl.textContent = decryptFailed ? t('auto.accountDecryptFailed') : (unknown ? t('ya.unknown') : t('auto.accountEmpty'));
    }
    if (loginEl) loginEl.textContent = decryptFailed ? t('auto.accountDecryptFailedSub') : '';
    return;
  }
  if (!account) {
    // Токен есть, но login.yandex.ru не ответил (сеть/регион) — не выдаём это за отсутствие токена.
    if (avatarEl) avatarEl.innerHTML = ic('user', 16);
    if (nameEl) { nameEl.removeAttribute('data-i18n'); nameEl.textContent = t('auto.accountUnknown'); }
    if (loginEl) loginEl.textContent = t('auto.accountUnknownSub');
    return;
  }
  if (avatarEl) {
    avatarEl.innerHTML = account.avatarUrl ? `<img src="${escapeHtml(account.avatarUrl)}" alt="" />` : ic('user', 16);
  }
  if (nameEl) { nameEl.removeAttribute('data-i18n'); nameEl.textContent = account.displayName || account.login || t('auto.accountUnknown'); }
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
  view.dataset.empty = '1';
});

// ── Init ───────────────────────────────────────────────────────────────
(async function init() {
  try {
    await loadSettings();
    renderManualPreview();
    // Двойной rAF: индикатор встаёт в позицию после первого рендера разметки
    requestAnimationFrame(() => requestAnimationFrame(() => syncTabIndicator()));
    await loadSessions();
    buildSoundwave();
    refreshTokenStatus();
    renderStatus(await api.status.get());

    drawTrackCard(await api.status.track());
    api.status.onUpdate(renderStatus);
    api.auto.onTrackUpdate(drawTrackCard);
    // Трей → UI: переключение режимов из трей-меню пушится сюда (settings-update),
    // чтобы кнопки старт/стоп не расходились с фактическим состоянием main.
    api.settings.onUpdate((flags) => {
      if (!flags) return;
      drawAutoStatus(!!flags.autoEnabled);
      drawManualStatus(!!flags.manualEnabled);
    });

    $('log-view').textContent = t('logs.loading');
    $('log-view').dataset.loading = '1';
    $('log-view').dataset.empty = '';
    const log = await api.log.get(200);
    // AppLogger.getLog возвращает строку (не массив) — «join» сломал бы логи
    $('log-view').dataset.loading = '';
    $('log-view').textContent = typeof log === 'string' && log ? log : t('logs.empty');
    $('log-view').dataset.empty = typeof log === 'string' && log ? '' : '1';
    api.log.onUpdate(appendLog);
  } catch (e) {
    toast(t('toast.initError') + (e && e.message ? e.message : e), true);
  }
})();
