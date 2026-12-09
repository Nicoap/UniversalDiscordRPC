// ─── Discord Application Client IDs ─────────────────────────────
// From WinYandexMusicRPC (FozerG/WinYandexMusicRPC)
export const DISCORD_CLIENT_IDS = {
  EN: '1269807014393942046',           // English
  RU: '1217562797999784007',           // Russian (Играет в)
  RU_DECLINED: '1269826362399522849',  // Russian (Слушает)
} as const;

// App ID мануального RPC живёт в src/secrets.ts (MANUAL_DISCORD_APP_ID).
// Параллельная активность с Яндекс Музыкой возможна именно потому, что это
// собственное приложение, а не клиент Яндекса.

// ─── Yandex Music ──────────────────────────────────────────────
export const YANDEX_MUSIC = {
  /** Yandex Music public client ID for OAuth */
  OAUTH_CLIENT_ID: '23cabbbdc6cd418abb4b39c32c41195d',
  /** OAuth authorize URL (response_type=token — токен приходит в фрагменте URL) */
  OAUTH_URL: 'https://oauth.yandex.ru/authorize?response_type=token&client_id=23cabbbdc6cd418abb4b39c32c41195d',
  /** Base URL for search API (web-handler search.jsx отдаёт 451 вне РФ — используем backend api.music.yandex.net) */
  SEARCH_URL: 'https://api.music.yandex.net/search',
  SEARCH_TRACK_URL: 'https://api.music.yandex.net/search',
  COVER_BASE: 'https://',
} as const;

// ─── RPC Defaults ──────────────────────────────────────────────
export const RPC_DEFAULTS = {
  /** Опрос SMTC: воспроизведение / пауза / нет сессии */
  POLL_PLAYING_MS: 4000,
  POLL_PAUSED_MS: 9000,
  POLL_IDLE_MS: 15000,
  PAUSE_CLEAR_MS: 5 * 60 * 1000,  // 5 minutes
  MEDIA_TIMEOUT_MS: 8000,
  MAX_BUTTON_BYTES: 32,
} as const;

// ─── Small Image URLs (from WinYandexMusicRPC assets) ──────────
export const SMALL_IMAGE_URLS = {
  PLAYING_EN: 'https://raw.githubusercontent.com/FozerG/WinYandexMusicRPC/main/assets/Playing.png',
  PAUSED_EN: 'https://raw.githubusercontent.com/FozerG/WinYandexMusicRPC/main/assets/Paused.png',
  PLAYING_RU: 'https://raw.githubusercontent.com/FozerG/WinYandexMusicRPC/main/assets/Playing.png',
  PAUSED_RU: 'https://raw.githubusercontent.com/FozerG/WinYandexMusicRPC/main/assets/Paused.png',
} as const;

// ─── Language-specific strings ──────────────────────────────────
// Подписи кнопок — ровно как в WinYandexMusicRPC build_buttons().
// ВАЖНО: текст кнопки ≤ 32 байт (кириллица = 2 байта), иначе активность
// не видна другим пользователям. Все подписи ниже укладываются в лимит.
export const LANG_STRINGS = {
  en: {
    playing: 'Playing',
    paused: 'On pause',
    listenWeb: 'Listen on Yandex Music',
    listenWebBoth: 'Listen on Yandex Music (Web)',
    listenApp: 'Listen on Yandex Music (in App)',
    listenAppBoth: 'Listen on Yandex Music (App)',
    openBrowser: 'Open in browser',
    openApp: 'Open in app',
  },
  ru: {
    playing: 'Проигрывается',
    paused: 'На паузе',
    listenWeb: 'Откр. в браузере',
    listenWebBoth: 'Откр. в браузере',
    listenApp: 'Откр. в прилож.',
    listenAppBoth: 'Откр. в прилож.',
    openBrowser: 'Откр. в браузере',
    openApp: 'Откр. в прилож.',
  },
} as const;

// ─── Tray strings ─────────────────────────────────────────────────
// Подписи контекстного меню трея (main process). Лимита 32 байта НЕТ —
// это системное меню, а не кнопки в активности Discord.
export const TRAY_STRINGS = {
  en: {
    open: 'Open Universal Discord RPC',
    autoMode: 'Yandex Music',
    manualRpc: 'Manual RPC',
    clearActivity: 'Clear activity',
    language: 'Language',
    noTrack: 'Nothing is playing',
    quit: 'Quit',
    minimizedHint: 'Still running in the tray. Click the tray icon to open it again.',
  },
  ru: {
    open: 'Открыть Universal Discord RPC',
    autoMode: 'Яндекс Музыка',
    manualRpc: 'Ручной RPC',
    clearActivity: 'Очистить активность',
    language: 'Язык',
    noTrack: 'Ничего не играет',
    quit: 'Выход',
    minimizedHint: 'Приложение продолжает работать в трее. Кликните по значку, чтобы открыть снова.',
  },
} as const;
