// ─── Activity Types (Discord RPC) ───────────────────────────────
export enum ActivityType {
  PLAYING = 0,
  STREAMING = 1,
  LISTENING = 2,
  WATCHING = 3,
  COMPETING = 5,
}

// ─── Track Info (from Media Session API) ────────────────────────
export interface TrackInfo {
  title: string;
  artist: string;
  album: string;
  coverArtUrl: string | null;
  isPaused: boolean;
  durationMs: number;
  positionMs: number;
  /** Windows Media Session source app ID (e.g. "YandexMusic.exe") */
  sourceAppId: string;
  /** Raw session title from SMTC */
  sessionTitle: string;
}

// ─── Yandex Music Search Result ─────────────────────────────────
export interface YandexTrackResult {
  id: number;
  title: string;
  artists: string[];
  albumTitle: string;
  albumId: number;
  /** Нормализованная обложка (og_image → 400x400, открытый URL) */
  coverUrl: string;
  durationMs: number;
  /** Продолжительность "m:ss" — как format_duration() в WinYandexMusicRPC */
  formattedDuration: string;
  /** Секунды полной длительности трека (duration_ms // 1000) */
  durationSec: number;
  /** Ссылка на трек https://music.yandex.ru/album/{album}/track/{track}/ */
  trackUrl: string;
  /** Raw og_image from Yandex */
  rawOgImage: string;
}

// ─── Secrets (кнопки Match/Join/Spectate, Discord RPC) ─────────
export interface RPCSecrets {
  match: string;
  join: string;
  spectate: string;
}

// ─── Discord RPC Presence Payload ───────────────────────────────
export interface RPCPresence {
  /** Имя активности — заголовок «Играет в …» вместо имени приложения */
  name?: string;
  /** Опционально: мануальный режим может не задавать details/state */
  details?: string;
  state?: string;
  /** activity type (0..5) — произвольный тип активности */
  type?: ActivityType;
  largeImageKey?: string;
  largeImageText?: string;
  smallImageKey?: string;
  smallImageText?: string;
  startTimestamp?: number;
  endTimestamp?: number;
  buttons?: Array<{ label: string; url: string }>;
  party?: { id: string; size: [number, number] };
  instance?: boolean;
  matchSecret?: string;
  joinSecret?: string;
  spectateSecret?: string;
}

// ─── Settings (persisted to JSON) ──────────────────────────────
export type ButtonMode = 'none' | 'web' | 'app' | 'both';
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface AppSettings {
  // Legacy: одиночный режим (мигрируется в autoEnabled/manualEnabled)
  mode?: 'auto' | 'manual';

  // Главные переключатели режимов (могут работать ОДНОВРЕМЕННО —
  // Яндекс Музыка на clientId Яндекса, мануал на собственном App ID из src/secrets.ts)
  autoEnabled: boolean;
  manualEnabled: boolean;

  // Language: язык ИНТЕРФЕЙСА приложения (подписи кнопок/лейблов, трей). Язык АКТИВНОСТИ
  // Discord для Авто-режима — отдельное поле activityLanguage ниже, они БОЛЬШЕ не связаны.
  language: 'en' | 'ru';

  // ── Yandex Music ──
  // На каком языке должна быть АКТИВНОСТЬ в Discord для Авто-режима (Яндекс Музыка):
  // выбирает Discord Application (clientId) и подписи кнопок/текста паузы в присутствии.
  // Не влияет на язык интерфейса приложения (см. language выше).
  activityLanguage: 'en' | 'ru';
  autoActivityType: ActivityType;       // PLAYING или LISTENING
  autoSessionId: string;                // 'yandex' | 'auto' | конкретный SMTC id
  buttonMode: ButtonMode;
  /** Яндекс OAuth токен; пусто = анонимно */
  yandexToken: string;

  // ── Manual mode ──
  // Встроенный по умолчанию App ID живёт в src/secrets.ts — пользователь может
  // переопределить его через manualAppId (пусто = встроенный).
  manualActivityType: ActivityType;
  /** Свой Discord Application ID для ручного режима; пусто/невалидное значение →
   *  используется MANUAL_DISCORD_APP_ID из secrets.ts. */
  manualAppId: string;
  /** Имя активности мануального RPC; пусто = имя приложения (App ID из secrets.ts) */
  manualName: string;
  manualDetails: string;
  manualState: string;
  manualLargeImage: string;
  manualLargeImageText: string;
  manualSmallImage: string;
  manualSmallImageText: string;
  manualStartTimestamp: number;     // 0 = none, >0 = прошло, <0 = осталось
  manualEndTimestamp: number;       // 0 = none, >0 = до конца
  manualButtons: Array<{ label: string; url: string }>;
  manualSecrets: RPCSecrets;
  manualInstance: boolean;          // instance: true (видно как «invite to play»)
  manualPartyId: string;
  manualPartySize: number;
  manualPartyMax: number;

  // ── App (окно/трей/лог) ──
  autoStart: boolean;               // автозапуск с Windows
  startMinimized: boolean;          // старт в трее
  closeToTray: boolean;             // закрытие окна → трей
  logLevel: LogLevel;
  /** Тема окна: 'dark' (по умолчанию) или 'light' */
  theme: 'dark' | 'light';
  /** Акцент приложения: hex-цвет (например '#5865f2'); влияет на кнопки, табы,
   *  фокус-кольца и декоративный фон. Валидируется в renderer (applyTheme). */
  accent: string;
  /** Фон окна: hex-цвет или null (CSS-дефолт). Производные поверхности выводятся
   *  в CSS через color-mix; направление текста (bgTheme) по яркости фона. */
  bg: string | null;
  /** Сохранённые пресеты мануальной активности (UI-фича, хранится как часть настроек) */
  manualPresets: ManualPreset[];
  /** Сохранённые пользовательские пресеты оформления (акцент + фон), UI-фича */
  colorPresets: ColorPreset[];
  /** Показано ли уже одноразовое уведомление о том, что приложение продолжает
   *  работать в трее после закрытия окна (Notification, показывается один раз). */
  trayHintShown: boolean;
}

// ─── Manual mode: сохранённый пресет формы ──────────────────────
export interface ManualPreset {
  /** Имя пресета, задаёт пользователь */
  name: string;
  /** Снимок полей мануальной формы (ключи manual*), применяется в форму */
  snapshot: Partial<AppSettings>;
}

// ─── Пользовательский пресет оформления (акцент + фон) ───────────────────
export interface ColorPreset {
  /** Имя пресета, задаёт пользователь */
  name: string;
  /** hex-цвет акцента */
  accent: string;
  /** hex-цвет фона */
  bg: string;
}

// ─── Yandex account info (для отображения в UI рядом со статусом токена) ────
export interface YandexAccountInfo {
  /** Логин Яндекс-аккаунта (login.yandex.ru/info) */
  login: string;
  /** Отображаемое имя (display_name/real_name, fallback — login) */
  displayName: string;
  /** URL аватара (avatars.yandex.net) или null, если аватар не задан */
  avatarUrl: string | null;
}

// ─── IPC Events (main ↔ renderer) ──────────────────────────────
export interface RpcStatus {
  auto: { connected: boolean; clientId: string };
  manual: { connected: boolean; clientId: string };
}

export interface IPCAPI {
  // Manual
  manualSetPresence: (settings: Partial<AppSettings>) => Promise<{ ok: boolean; error?: string }>;
  manualClearPresence: () => Promise<{ ok: boolean }>;
  // Auto
  autoStart: (settings: Partial<AppSettings>) => Promise<{ ok: boolean; error?: string }>;
  autoStop: () => Promise<{ ok: boolean }>;
  autoGetTrack: () => Promise<{ track: TrackInfo | null; searchResult: YandexTrackResult | null }>;
  // Status
  getRpcStatus: () => Promise<RpcStatus>;
  onRpcStatus: (callback: (status: RpcStatus) => void) => void;
  onAutoTrackUpdate: (callback: (data: { track: TrackInfo | null; searchResult: YandexTrackResult | null }) => void) => void;
  // Settings
  getSettings: () => Promise<AppSettings>;
  saveSettings: (settings: Partial<AppSettings>) => Promise<{ ok: boolean; error?: string }>;
  // Sessions
  getSessions: () => Promise<Array<{ id: string; name: string }>>;
  // Log
  getLog: (maxLines?: number) => Promise<string>;
  openLogFile: () => Promise<void>;
  onLogUpdate: (callback: (entry: string) => void) => void;
  // Yandex token
  yaLogin: () => Promise<{ ok: boolean; token?: string; error?: string }>;
  yaTokenStatus: () => Promise<{ hasToken: boolean; account?: YandexAccountInfo | null; decryptFailed?: boolean }>;
  yaClearToken: () => Promise<{ ok: boolean }>;
  manualAppInfo: (appId?: string) => Promise<{ clientId: string; name: string | null; iconUrl: string | null }>;
}