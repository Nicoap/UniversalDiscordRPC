import { app, BrowserWindow, Tray, Menu, nativeImage, nativeTheme, ipcMain, shell, safeStorage, Notification, type NativeImage } from 'electron';
import { autoUpdater } from 'electron-updater';
import path from 'path';
import fs from 'fs';
import { RpcManager, clientIdFor } from './rpc';
import {
  getPlaybackInfoWithTimeout,
  listSessions,
  MediaPlaybackInfo,
  MediaSessionInfo,
} from './mediaControl';
import {
  searchTrack,
  formatDuration,
  singleChar,
  trimChars,
  trackLabel,
  extractDeepLink,
  truncateString,
} from './yandexMusic';
import { requestYandexToken, fetchYandexAccountInfo } from './yandexOAuth';
import {
  ActivityType,
  AppSettings,
  LogLevel,
  RpcStatus,
  RPCPresence,
  TrackInfo,
  YandexAccountInfo,
  YandexTrackResult,
} from './types';
import {
  LANG_STRINGS,
  RPC_DEFAULTS,
  SMALL_IMAGE_URLS,
  TRAY_STRINGS,
} from './config';
import { MANUAL_DISCORD_APP_ID } from './secrets';
import { DiscordAppCatalog } from './discordApps';

// Стабильный каталог данных, не зависящий от способа запуска:
//   dev  — `electron dist/main.js` дал бы userData = %APPDATA%\Electron
//          (имя приложения по умолчанию), в котором лежат чужие данные;
//   packaged — userData = %APPDATA%\<имя из package.json> и зависел бы от переименования.
// Пин фиксирует %APPDATA%\yanmusdcrpc для обоих режимов.
app.setPath('userData', path.join(app.getPath('appData'), 'yanmusdcrpc'));

// ─────────────────────────────────────────────────────────────────────────
// YanMusDcRPC — main process
// Порт WinYandexMusicRPC (FozerG) на Electron/TypeScript.
//   - Два независимых RPC: Яндекс Музыка и ручная активность; Discord допускает
//     две активности с разных App ID одновременно.
//   - Цикл Яндекс Музыки повторяет оригинальную логику присутствия: поля,
//     таймстампы, пауза с очисткой через 5 минут, кнопки.
// ─────────────────────────────────────────────────────────────────────────

const LOG_LEVEL_RANK: Record<LogLevel, number> = { debug: 0, info: 1, warn: 2, error: 3 };

/** Не перезаполнять presence Яндекс Музыки в течение этого времени после ручной очистки (auto:clear) */
const MANUAL_CLEAR_SUPPRESS_MS = 30_000;
/** Если поиск трека на Яндекс.Музыке упал (сеть/451/403), не долбим API на каждом
 *  полле для ЭТОГО ЖЕ трека — но и НЕ блокируем навсегда: по истечении этого времени пробуем
 *  снова — если сбой был временным сетевым сбоем, а не сменой трека, активность сама
 *  восстановится без необходимости смены трека. */
const SEARCH_RETRY_COOLDOWN_MS = 60_000;

const DEFAULT_SETTINGS: AppSettings = {
  autoEnabled: true,
  manualEnabled: false,
  language: 'ru',
  autoSessionId: 'yandex',
  buttonMode: 'both',
  yandexToken: '',
  manualActivityType: ActivityType.PLAYING,
  manualAppId: '',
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
  manualSecrets: { match: '', join: '', spectate: '' },
  manualInstance: false,
  manualPartyId: '',
  manualPartySize: 0,
  manualPartyMax: 0,
  autoStart: false,
  startMinimized: false,
  closeToTray: false,
  logLevel: 'info',
  manualPresets: [],
  trayHintShown: false,
};

// ── IPC-каналы (main ↔ preload) ───────────────────────────────────────────
const CH = {
  settingsGet: 'settings:get',
  settingsSave: 'settings:save',
  logGet: 'log:get',
  logOpen: 'log:open',
  yaLogin: 'ya:login',
  yaTokenStatus: 'ya:token-status',
  yaClearToken: 'ya:clear-token',
  manualAppInfo: 'manual:app-info',
  manualSearchApps: 'manual:search-apps',
  statusGet: 'status:get',
  statusTrack: 'status:track',
  sessionsList: 'sessions:list',
  autoStart: 'auto:start',
  autoStop: 'auto:stop',
  manualSet: 'manual:set',
  manualClear: 'manual:clear',
  manualStop: 'manual:stop',
  autoClear: 'auto:clear',
  dataOpenDir: 'data:open-dir',
  appClose: 'app:close',
} as const;

// Push-события main → renderer
const EV = {
  rpcStatus: 'rpc-status',
  trackUpdate: 'track-update',
  logUpdate: 'log-update',
  settingsUpdate: 'settings-update',
  windowState: 'window-state',
} as const;

interface SearchCacheEntry {
  result: YandexTrackResult | null;
  at: number;
}

// ─── Логгер (файл + буфер + поток в окно) ──────────────────────────────────
class AppLogger {
  private level: LogLevel = 'info';
  private filePath: string | null = null;
  private readonly buffer: string[] = [];
  private readonly maxLines = 500;
  /** При превышении этого размера rpc.log переносится в rpc.log.old (заменяя предыдущий)
   *  и начинается заново — иначе файл рос бы бесконечно за месяцы работы приложения. */
  private static readonly MAX_LOG_FILE_BYTES = 2 * 1024 * 1024;
  onLine: ((line: string) => void) | null = null;

  configure(level: LogLevel, filePath: string | null): void {
    this.level = level;
    this.filePath = filePath;
  }

  private rotateIfNeeded(): void {
    if (!this.filePath) return;
    let size = 0;
    try {
      size = fs.statSync(this.filePath).size;
    } catch {
      return; // файла ещё нет — ротировать нечего
    }
    if (size < AppLogger.MAX_LOG_FILE_BYTES) return;
    try {
      fs.renameSync(this.filePath, `${this.filePath}.old`);
    } catch {
      // Не критично — просто продолжим дописывать в текущий файл.
    }
  }

  private write(level: LogLevel, msg: string): void {
    if (LOG_LEVEL_RANK[level] < LOG_LEVEL_RANK[this.level]) return;
    const line = `[${new Date().toISOString()}] [${level.toUpperCase()}] ${msg}`;
    this.buffer.push(line);
    if (this.buffer.length > this.maxLines) this.buffer.splice(0, this.buffer.length - this.maxLines);
    if (this.filePath) {
      try {
        this.rotateIfNeeded();
        fs.appendFileSync(this.filePath, line + '\n');
      } catch {
        // лог не должен ронять приложение
      }
    }
    this.onLine?.(line);
  }

  debug(msg: string): void { this.write('debug', msg); }
  info(msg: string): void { this.write('info', msg); }
  warn(msg: string): void { this.write('warn', msg); }
  error(msg: string): void { this.write('error', msg); }

  getLog(maxLines = 200): string {
    return this.buffer.slice(-maxLines).join('\n');
  }
}

export class AppController {
  private settings: AppSettings = { ...DEFAULT_SETTINGS };
  private readonly logger = new AppLogger();
  private readonly autoRpc = new RpcManager();
  private readonly manualRpc = new RpcManager();

  // ── Цикл Яндекс Музыки ──
  private autoRunning = false;
  private autoTimer: NodeJS.Timeout | null = null;
  private pollInFlight = false;
  private currentLabel: string | null = null;
  /** Снят сразу после того, как autoRpc вернулся в строй (регистрируется в registerIpc()) —
   *  заставляет очередной autoPoll переотправить presence даже если трек уже был на
   *  паузе до разрыва связи (иначе ветка паузы гейтит только по wasPaused и ничего не пошлёт,
   *  пока трек не сменится или пауза не снимется). */
  private autoReconnected = false;
  private wasPaused = false;
  private pausedSinceMs: number | null = null;
  /** Пауза > 5 минут уже очищена — не перезаполнять пока трек не сменится/не возобновится */
  private pauseCleared = false;
  /** После ручной очистки (auto:clear) присутствие не восстанавливать до истечения супрессии или смены трека */
  private clearSuppressedUntilMs = 0;
  /** Гейт «один поиск на трек» (аналог name_prev из WinYandexMusicRPC): если поиск
   *  по текущему треку уже упал (регион 451 / токен 403 / сеть), не долбим API на
   *  каждом полле — RPC держится очищенным, пока трек не сменится. */
  private failedSearchKey: string | null = null;
  /** Время последнего сбоя поиска по треку из failedSearchKey — используется для
   *  cooldown-перепроверки (SEARCH_RETRY_COOLDOWN_MS), чтобы гейт не держал активность
   *  очищенной навсегда из-за одного транзиентного сбоя. */
  private failedSearchAt = 0;
  /** Зафиксированные таймстампы присутствия. Обновляются ТОЛЬКО при смене трека
   *  и при выходе из паузы (anchorTimestamps); как trackTime в WinYandexMusicRPC.
   *  Discord сам ведёт прогресс-бар от startTimestamp — пересчёт с КАЖДЫМ
   *  поллингом дёргал бы его из-за лагающихся positionMs из SMTC.
   *  null → таймстампов нет. */
  private timestamps: { start: number; end: number } | null = null;
  /** Снимок последней РЕАЛЬНО отправленной в Discord presence (авто-режим). Discord показывает только
   *  ОДНУ локальную RPC-активность за раз — если параллельно работает другая
   *  программа со своим Rich Presence (игра, расширение VS Code и т.п.), они
   *  «спорят» за этот слот, и побеждает тот, кто последним вызвал SET_ACTIVITY.
   *  Раньше autoPoll слал SET_ACTIVITY КАЖДЫЙ поллинг (~каждые 3с), даже
   *  если трек и позиция не изменились — это значило, что наше приложение
   *  практически всегда отвоёвывало слот обратно в течение 3 секунд и жёстко
   *  перекрывало чужие активности. Теперь шлём только когда presence реально
   *  отличается от последней отправленной. */
  private lastSentAutoPresenceKey: string | null = null;
  /** То же самое, но для ручного RPC — см. комментарий в applyManualMode(). */
  private lastSentManualPresenceKey: string | null = null;

  // ── UI-состояние ──
  private lastMedia: MediaPlaybackInfo | null = null;
  private lastSearch: YandexTrackResult | null = null;
  /** Подпись последнего отправленного в renderer трека — не гоняем один и тот же
   *  payload (с base64-обложкой) по IPC на каждом поллинге. */
  private lastTrackSig: string | null = null;
  /** Последний отправленный в renderer статус — шапка не перерисовывается на каждый поллинг. */
  private lastStatusJson = '';
  /** Обложка текущего трека из SMTC. Читается один раз на трек (дорогой PowerShell-вызов). */
  private thumbKey: string | null = null;
  private lastThumbBase64 = '';
  private readonly searchCache = new Map<string, SearchCacheEntry>();
  private static readonly SEARCH_CACHE_MAX_AGE = 30_000;
  /** Кэш данных аккаунта Яндекса по текущему токену — не долбим login.yandex.ru
   *  на каждый ya:token-status (дёргается из renderer при каждой смене языка/вкладки). */
  private accountInfoCache: { token: string; info: YandexAccountInfo | null } | null = null;
  /** Стал ли последний вызов getYandexToken() расшифровать токен — safeStorage привязан к DPAPI
   *  текущего пользователя/машины: если settings.json перенесли на другой ПК или
   *  переустановили Windows, расшифровка тихо падает — без этого флага UI показал бы
   *  обычное «не авторизован» вместо понятной причины. */
  private tokenDecryptFailed = false;
  /** Кэш имени/иконки Discord-приложения по client id — используется только для понятного
   *  превью в ручном режиме (незаполненные поля подтягивают имя/иконку приложения) —
   *  не влияет на то, что реально отправляется в Discord. */
  private readonly appInfoCache = new Map<string, { name: string; iconUrl: string | null; at: number }>();
  private readonly appCatalog = new DiscordAppCatalog(path.join(app.getPath('userData'), 'discord-apps.json'));
  private static readonly APP_INFO_MAX_AGE_MS = 60 * 60_000;

  private window: BrowserWindow | null = null;
  private tray: Tray | null = null;
  private isQuitting = false;

  // ── Настройки ──
  private get settingsPath(): string {
    return path.join(app.getPath('userData'), 'settings.json');
  }

  /** Резервная копия settings.json — обновляется при каждом успешном saveSettings().
   *  Служит страховкой на случай, если сам settings.json повреждён (например,
   *  битые секторы диска или ручное редактирование вне приложения). */
  private get settingsBackupPath(): string {
    return this.settingsPath + '.bak';
  }

  /** Читает и парсит JSON-файл настроек; null при любой ошибке (нет файла,
   *  пустой/обрезанный файл, битый JSON) — никогда не бросает исключение дальше. */
  private readSettingsFile(filePath: string): (Partial<AppSettings> & { mode?: 'auto' | 'manual' }) | null {
    try {
      const raw = fs.readFileSync(filePath, 'utf8');
      if (!raw.trim()) return null;
      return JSON.parse(raw) as Partial<AppSettings> & { mode?: 'auto' | 'manual' };
    } catch {
      return null;
    }
  }

  /** Загружает настройки из settings.json. Возвращает true, если нашлись легаси-поля
   *  старой схемы или настройки были восстановлены из бэкапа (тогда файл желательно переписать). */
  loadSettings(): boolean {
    // Перенос settings.json из каталогов ранних версий (dev-сборка Electron и старый productName).
    const LEGACY_USERDATA_DIRS = ['universal-discord-rpc', 'Electron'];
    if (!fs.existsSync(this.settingsPath)) {
      for (const legacyDir of LEGACY_USERDATA_DIRS) {
        const legacyFile = path.join(app.getPath('appData'), legacyDir, 'settings.json');
        if (!fs.existsSync(legacyFile)) continue;
        try {
          fs.mkdirSync(path.dirname(this.settingsPath), { recursive: true });
          fs.copyFileSync(legacyFile, this.settingsPath);
          this.logger.info(`Migrated settings.json from legacy userData dir (${legacyDir})`);
        } catch (mErr) {
          this.logger.error(`Legacy settings migration failed: ${mErr instanceof Error ? mErr.message : String(mErr)}`);
        }
        break;
      }
    }
    const defaults = JSON.parse(JSON.stringify(DEFAULT_SETTINGS)) as AppSettings;
    let migrated = false;

    // Основной файл. Если он существует, но не читается/не парсится — вероятнее всего обрыв
    // записи из-за краша приложения/ПК посередине записи. Сохраняем битую копию для
    // возможного ручного восстановления и пытаемся восстановиться из резервной копии.
    let stored = this.readSettingsFile(this.settingsPath);
    let needsResave = false;
    if (!stored && fs.existsSync(this.settingsPath)) {
      try {
        fs.copyFileSync(this.settingsPath, `${this.settingsPath}.corrupted-${Date.now()}`);
      } catch {
        // не критично — главное попытаться восстановиться из бэкапа
      }
      this.logger.error('settings.json повреждён или не читается — пробую восстановить из settings.json.bak');
    }
    if (!stored) {
      stored = this.readSettingsFile(this.settingsBackupPath);
      if (stored) {
        this.logger.warn('Настройки восстановлены из settings.json.bak');
        needsResave = true;
      }
    }
    if (!stored) {
      // Ни основной файл, ни бэкап не читаются (первый запуск либо оба файла повреждены) —
      // только в этом случае действительно откатываемся к дефолтам.
      this.settings = { ...defaults };
      return false;
    }

    this.settings = { ...defaults, ...stored };
    // Валидация значений из файла: settings.json может быть отредактирован вручную
    // или остаться от старой версии. Невалидный language привёл бы к
    // LANG_STRINGS[language] === undefined → TypeError в autoPoll → крах main.
    if (this.settings.language !== 'ru' && this.settings.language !== 'en') this.settings.language = 'ru';
    // Миграция легаси-поля mode → независимые флаги
    if (stored.mode === 'auto') {
      this.settings.autoEnabled = true;
      migrated = true;
    } else if (stored.mode === 'manual') {
      this.settings.manualEnabled = true;
      migrated = true;
    }
    delete (this.settings as Partial<AppSettings> & { mode?: 'auto' | 'manual' }).mode;

    // Миграция полей ручного RPC из схемы v1:
    // manualParty.{id,size,max} → manualPartyId/Size/Max,
    // manual{Join,Match,Spectate}Secret → manualSecrets.{join,match,spectate}
    const legacy = stored as Partial<AppSettings> & {
      manualParty?: { id?: string; size?: number; max?: number };
      manualJoinSecret?: string;
      manualMatchSecret?: string;
      manualSpectateSecret?: string;
    };
    if (legacy.manualParty) {
      if (!this.settings.manualPartyId) this.settings.manualPartyId = legacy.manualParty.id || '';
      if (!this.settings.manualPartySize) this.settings.manualPartySize = legacy.manualParty.size || 1;
      if (!this.settings.manualPartyMax) this.settings.manualPartyMax = legacy.manualParty.max || 1;
      migrated = true;
    }
    const legacySecrets: Array<[keyof AppSettings['manualSecrets'], string | undefined]> = [
      ['join', legacy.manualJoinSecret],
      ['match', legacy.manualMatchSecret],
      ['spectate', legacy.manualSpectateSecret],
    ];
    for (const [k, v] of legacySecrets) {
      if (v && !this.settings.manualSecrets[k]) {
        this.settings.manualSecrets[k] = v;
        migrated = true;
      }
    }
    // Зачистка устаревших ключей схемы. manualAppId — реальное поле, его не удаляем.
    const s = this.settings as unknown as Record<string, unknown>;
    const removedKeys = [
      'manualParty',
      'manualJoinSecret',
      'manualMatchSecret',
      'manualSpectateSecret',
      'discordAppId',
      'manualUseAutoApp',
      'activityLanguage',
      'autoActivityType',
      'theme',
      'accent',
      'bg',
      'colorPresets',
    ];
    for (const key of removedKeys) {
      if (key in s) {
        delete s[key];
        migrated = true;
      }
    }
    return migrated || needsResave;
  }

  /** Атомарная запись: временный файл в той же папке, затем rename поверх целевого.
   *  При падении процесса файл остаётся либо старым, либо новым целиком.
   *  Резервная копия settings.json.bak пишется так же. */
  saveSettings(): void {
    try {
      const data = { ...this.settings } as Partial<AppSettings> & { mode?: string };
      delete data.mode;
      const json = JSON.stringify(data, null, 2);

      const tmpPath = `${this.settingsPath}.tmp`;
      fs.writeFileSync(tmpPath, json, 'utf8');
      fs.renameSync(tmpPath, this.settingsPath);

      try {
        const bakTmpPath = `${this.settingsBackupPath}.tmp`;
        fs.writeFileSync(bakTmpPath, json, 'utf8');
        fs.renameSync(bakTmpPath, this.settingsBackupPath);
      } catch (bakErr) {
        // Резервная копия не критична для текущей сессии — основной файл уже цел.
        this.logger.warn(`settings.json.bak не обновлён: ${bakErr instanceof Error ? bakErr.message : String(bakErr)}`);
      }
    } catch (err) {
      this.logger.error(`Failed to save settings: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // ── Яндекс-токен через safeStorage ──
  private tokenEncryptionAvailable(): boolean {
    try {
      return safeStorage.isEncryptionAvailable();
    } catch {
      return false;
    }
  }

  getYandexToken(): string {
    const raw = this.settings.yandexToken || '';
    if (!raw) {
      this.tokenDecryptFailed = false;
      return '';
    }
    if (raw.startsWith('enc:v1:')) {
      try {
        const decrypted = safeStorage.decryptString(Buffer.from(raw.slice(7), 'base64'));
        this.tokenDecryptFailed = false;
        return decrypted;
      } catch {
        this.tokenDecryptFailed = true;
        return '';
      }
    }
    this.tokenDecryptFailed = false;
    return raw;
  }

  setYandexToken(token: string): void {
    if (!token) {
      this.settings.yandexToken = '';
    } else if (this.tokenEncryptionAvailable()) {
      this.settings.yandexToken = 'enc:v1:' + safeStorage.encryptString(token).toString('base64');
    } else {
      this.settings.yandexToken = token;
    }
    // Токен сменился/сброшен — старые данные аккаунта больше не актуальны.
    this.accountInfoCache = null;
    this.saveSettings();
  }

  /** Данные аккаунта, в который пользователь вошёл для получения текущего токена.
   *  Кэш по значению токена: смена токена (см. setYandexToken) сбрасывает кэш,
   *  тот же токен — переиспользуем последний успешный (или неуспешный, чтобы не
   *  долбить login.yandex.ru при временной сетевой ошибке) результат. */
  private async resolveYandexAccountInfo(): Promise<YandexAccountInfo | null> {
    const token = this.getYandexToken();
    if (!token) {
      this.accountInfoCache = null;
      return null;
    }
    if (this.accountInfoCache && this.accountInfoCache.token === token) {
      return this.accountInfoCache.info;
    }
    const info = await fetchYandexAccountInfo(token).catch(() => null);
    this.accountInfoCache = { token, info };
    return info;
  }

  // ── Яндекс Музыка ─────────────────────────────────────────────────────────
  private sessionFilter(): string {
    const id = this.settings.autoSessionId || 'yandex';
    if (id === 'yandex' || id === 'auto') return id;
    return id;
  }

  private async searchForTrack(media: MediaPlaybackInfo): Promise<YandexTrackResult | null> {
    const key = `${media.title}\u0000${media.artist}`;
    const cached = this.searchCache.get(key);
    if (cached && Date.now() - cached.at < AppController.SEARCH_CACHE_MAX_AGE) {
      return cached.result;
    }
    const result = await searchTrack(media.title, media.artist, this.getYandexToken() || null);
    this.searchCache.set(key, { result, at: Date.now() });
    this.pruneSearchCache();
    return result;
  }

  private static readonly SEARCH_CACHE_MAX_ENTRIES = 100;
  /** Ограничивает размер searchCache — без этого он был ограничен только TTL при
   *  чтении, а записи по давно сменённым трекам никто не вычищал активно — за долгую сессию
   *  копились бы в памяти на всю историю прослушанных треков. */
  private pruneSearchCache(): void {
    if (this.searchCache.size <= AppController.SEARCH_CACHE_MAX_ENTRIES) return;
    const excess = this.searchCache.size - AppController.SEARCH_CACHE_MAX_ENTRIES;
    const it = this.searchCache.keys();
    for (let i = 0; i < excess; i++) {
      const k = it.next().value;
      if (k === undefined) break;
      this.searchCache.delete(k);
    }
  }

  startAutoController(): void {
    if (this.autoRunning) return;
    this.autoRunning = true;
    void this.autoRpc.start(clientIdFor(this.settings.language));
    this.scheduleAutoPoll(0);
  }

  async stopAutoController(): Promise<void> {
    this.autoRunning = false;
    if (this.autoTimer) {
      clearTimeout(this.autoTimer);
      this.autoTimer = null;
    }
    await this.autoRpc.stop();
    // Полный сброс состояния: иначе после «Скрыть активность» → stop → start
    // в окне супрессии тот же трек посчитался бы новым (label !== null) и рванул супрессию.
    this.currentLabel = null;
    this.clearSuppressedUntilMs = 0;
    this.wasPaused = false;
    this.pausedSinceMs = null;
    this.pauseCleared = false;
    this.failedSearchKey = null;
    this.timestamps = null;
    this.lastSentAutoPresenceKey = null;
    this.updateAutoTrack(null, null);
  }

  /** Интервал следующего опроса: реже на паузе и без медиа-сессии */
  private nextPollDelay(): number {
    const media = this.lastMedia;
    if (!media) return RPC_DEFAULTS.POLL_IDLE_MS;
    return media.isPaused ? RPC_DEFAULTS.POLL_PAUSED_MS : RPC_DEFAULTS.POLL_PLAYING_MS;
  }

  private scheduleAutoPoll(delayMs: number): void {
    if (this.autoTimer) clearTimeout(this.autoTimer);
    if (!this.autoRunning) return;
    this.autoTimer = setTimeout(() => { void this.autoPoll(); }, delayMs);
  }

  /** Следующий опрос планируется только после завершения текущего — без наложения */
  private async autoPoll(): Promise<void> {
    if (!this.autoRunning || this.pollInFlight) return;
    this.pollInFlight = true;
    try {
      await this.pollPlayback();
      // Дешёвая самокоррекция статуса в шапке: даже если событие смены соединения
      // потерялось, UI не залипнет в «Discord не запущен».
      this.pushStatus();
    } catch (err) {
      this.logger.error(`Auto poll failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      this.pollInFlight = false;
      this.scheduleAutoPoll(this.nextPollDelay());
    }
  }

  /** Один цикл Яндекс Музыки — порт Presence.update() из WinYandexMusicRPC */
  private async pollPlayback(): Promise<void> {
    if (!this.autoRunning) return;
    // Снимаем флаг реконнекта РОВНО ОДИН раз за полл — независимо от того, какая ветка
    // ниже его реально использует (иначе флаг мог бы остаться висеть и ложно сработать повторно).
    const wasReconnected = this.autoReconnected;
    this.autoReconnected = false;

    // 1. Трек из SMTC (таймаут 10с как оригинал)
    let media: MediaPlaybackInfo | null = null;
    try {
      media = await getPlaybackInfoWithTimeout(this.sessionFilter(), RPC_DEFAULTS.MEDIA_TIMEOUT_MS);
    } catch (err) {
      this.logger.error(`SMTC read failed: ${err instanceof Error ? err.message : String(err)}`);
    }

    if (!media) {
      // Нет релевантной медиа-сессии → очищаем RPC (как закрытие оригинала).
      // Во время супрессии currentLabel сохраняем: иначе первый же успешный poll
      // после транзиентной пустой сессии посчитал бы тот же трек «новым»
      // (label !== currentLabel === null) и сбросил clearSuppressedUntilMs в шаге 3.
      if (Date.now() >= this.clearSuppressedUntilMs) this.currentLabel = null;
      this.wasPaused = false;
      this.pausedSinceMs = null;
      this.pauseCleared = false;
      await this.autoRpc.clearPresence();
      this.lastSentAutoPresenceKey = null;
      this.updateAutoTrack(null, null);
      return;
    }
    this.lastMedia = media;

    // 2. Поиск на Яндексе (обложка, ссылка, альбом) с кэшем 30с.
    //    Фатальные ошибки (регион 451/404, истёкший токен 403, сеть) → успех=False
    //    в терминах оригинала → ОЧИСТКА RPC. «Нет совпадений» → SMTC-fallback.
    let search: YandexTrackResult | null = null;
    // Гейт «уже падали по этому треку» (аналог name_prev из WinYandexMusicRPC), с cooldown:
    // не долбим API на каждом полле для ЭТОГО ЖЕ трека, но по истечении
    // SEARCH_RETRY_COOLDOWN_MS пробуем снова — вдруг сбой был временным (сеть/регион), а не сменой трека.
    const searchFailKey = `${media.title}|${media.artist}`.toLowerCase();
    const searchGateActive =
      this.failedSearchKey === searchFailKey && Date.now() - this.failedSearchAt < SEARCH_RETRY_COOLDOWN_MS;
    if (!searchGateActive) {
      try {
        search = await this.searchForTrack(media);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.error(`Search failed, clearing RPC: ${msg}`);
        // То же, что и для !media: транзиентный сбой поиска внутри супрессии не должен
        // обнулять currentLabel и тем самым рвать супрессию следующим успешным poll.
        if (Date.now() >= this.clearSuppressedUntilMs) this.currentLabel = null;
        this.wasPaused = false;
        this.pausedSinceMs = null;
        this.pauseCleared = false;
        this.failedSearchKey = searchFailKey;
        this.failedSearchAt = Date.now();
        await this.autoRpc.clearPresence();
        this.lastSentAutoPresenceKey = null;
        await this.ensureThumbnail(media, false);
        this.updateAutoTrack(media, null);
        return;
      }
    } else {
      // Сбой по этому же треку уже зафиксирован (451/403): считаем успех=False
      // как в оригинале — активность очищена; на повторный запрос в этом полле
      // не тратимся. Кэш searchForTrack всё равно покрыл бы 30с, но гейт держит
      // всю супрессию до смены трека.
      if (Date.now() >= this.clearSuppressedUntilMs) this.currentLabel = null;
      this.wasPaused = false;
      this.pausedSinceMs = null;
      this.pauseCleared = false;
      await this.autoRpc.clearPresence();
      this.lastSentAutoPresenceKey = null;
      await this.ensureThumbnail(media, false);
      this.updateAutoTrack(media, null);
      return;
    }
    this.lastSearch = search;
    await this.ensureThumbnail(media, !!search?.coverUrl);

    // 3. Смена трека → лог (в оригинале label-change гейтит только лог;
    //    presence обновляется каждый поллинг, т.к. позиция меняет dict)
    const label = search
      ? trackLabel(search.artists, search.title)
      : trackLabel(media.artist.split(';').map((s) => s.trim()).filter(Boolean), media.title);
    if (label !== this.currentLabel) {
      this.currentLabel = label;
      this.logger.info(`Changed track to ${label}`);
      // Новый трек — сбрасываем флаги очистки (как trackTime=0 в оригинале)
      this.pauseCleared = false;
      this.clearSuppressedUntilMs = 0;
      // Якорь таймстампов на момент смены трека (старт прогресс-бара в Discord)
      this.anchorTimestamps(media, search);
    }

    // 4. Пауза / проигрывание
    if (Date.now() < this.clearSuppressedUntilMs) {
      // Ручная очистка (auto:clear): не восстанавливаем присутствие до конца супрессии
      this.updateAutoTrack(media, search);
      return;
    }
    // Пауза — строго по статусу проигрывателя Windows (SMTC PlaybackStatus).
    // Эвристик по «замершей» позиции больше НЕТ: WinUI-клиент Яндекса обновляет
    // SMTC Position дёргано (целые секунды, простой до ~10с при реальном
    // проигрывании), из-за чего любой детектор по позиции давал ложные паузы.
    // При снятии паузы бар выравнивается пере-якорем таймстампов ниже (wasPaused).
    const paused = media.isPaused;
    if (paused) {
      this.pausedSinceMs ??= Date.now();
      const pausedMs = Date.now() - this.pausedSinceMs;
      if (pausedMs > RPC_DEFAULTS.PAUSE_CLEAR_MS) {
        // Пауза > 5 минут → clear один раз; дальше остаёмся очищенными
        if (!this.pauseCleared) {
          this.pauseCleared = true;
          this.pausedSinceMs = null;
          await this.autoRpc.clearPresence();
          this.lastSentAutoPresenceKey = null;
          this.logger.info('Clear RPC due to paused for more than 5 minutes.');
        }
      } else if (!this.wasPaused || wasReconnected) {
        this.wasPaused = true;
        await this.autoRpc.setPresence(this.buildAutoPausePresence(media, search));
      }
    } else {
      if (this.wasPaused) {
        this.wasPaused = false;
        this.pausedSinceMs = null;
        this.pauseCleared = false;
        this.logger.info(`Track ${label} off pause.`);
        // Пере-якорь таймстампов: прогресс-бар стартует от позиции возобновления
        this.anchorTimestamps(media, search);
      }
      // Отправляем SET_ACTIVITY ТОЛЬКО когда presence реально изменилась (см. комментарий
      // у lastSentAutoPresenceKey) — иначе каждые 3с мы без надобности отвоёвывали бы у Discord
      // его единственный слот локальной активности, перекрывая то, что успела показать другая программа.
      const presence = this.buildAutoPresence(media, search);
      const key = JSON.stringify(presence);
      if (key !== this.lastSentAutoPresenceKey || wasReconnected) {
        const ok = await this.autoRpc.setPresence(presence);
        if (ok) this.lastSentAutoPresenceKey = key;
      }
    }

    this.updateAutoTrack(media, search, paused);
  }

  /** Строки интерфейса по language. Невалидное значение из settings.json/IPC
   *  (например вручную «de») не должно ронять цикл Яндекс Музыки: LANG_STRINGS['de'] === undefined,
   *  а lang.playing выбрасывал бы TypeError вне try/catch → крах main-процесса. */
  private langStrings(): (typeof LANG_STRINGS)[keyof typeof LANG_STRINGS] {
    return LANG_STRINGS[this.settings.language] ?? LANG_STRINGS.ru;
  }

  /** Строки контекстного меню трея по language (аналог langStrings). */
  private trayStrings(): (typeof TRAY_STRINGS)[keyof typeof TRAY_STRINGS] {
    return TRAY_STRINGS[this.settings.language] ?? TRAY_STRINGS.ru;
  }

  /** Якорь таймстампов присутствия: start = now - прослушано, end = start + длительность.
   *  Длительность берём из результата поиска (SMTC часто отдаёт 0); если она неизвестна —
   *  таймстампы не ставим (Discord не покажет прогресс-бар). Вызов: только при смене трека
   *  и при выходе из паузы — как trackTime в WinYandexMusicRPC. */
  private anchorTimestamps(media: MediaPlaybackInfo, search: YandexTrackResult | null): void {
    const durationSec = Math.max(0, Math.floor((search?.durationMs || media.durationMs) / 1000));
    if (durationSec <= 0) {
      this.timestamps = null;
      return;
    }
    const nowSec = Math.floor(Date.now() / 1000);
    const positionSec = Math.max(0, Math.floor(media.positionMs / 1000));
    this.timestamps = { start: nowSec - positionSec, end: nowSec - positionSec + durationSec };
  }

  /** Playing-presence — точный порт ветки оригинала */
  private buildAutoPresence(media: MediaPlaybackInfo, search: YandexTrackResult | null): RPCPresence {
    const lang = this.langStrings();

    const title = search?.title ?? media.title;
    const artistLine = search && search.artists.length > 0 ? search.artists.join(', ') : media.artist;
    const album = search?.albumTitle ?? '';

    // Таймстампы — зафиксированные при смене трека / выходе из паузы (anchorTimestamps).
    // Пересчёт с КАЖДЫМ поллингом (start = now - positionMs) дёргал прогресс-бар из-за
    // лагающихся/замирающих значений SMTC; Discord сам отсчитывает от startTimestamp.
    // null → таймстампов нет (длительность неизвестна).
    const presence: RPCPresence = {
      type: ActivityType.LISTENING,
      // Заголовок активности: «трек — артист» вместо имени приложения
      name: truncateString(`${title} — ${artistLine}`, 128),
      details: singleChar(trimChars(title, 40)),
      state: singleChar(trimChars(artistLine, 40)),
    };
    if (this.timestamps) {
      presence.startTimestamp = this.timestamps.start;
      presence.endTimestamp = this.timestamps.end;
    }

    // Обложка; large_text = альбом только если ≠ названию (оригинал)
    if (search?.coverUrl) {
      presence.largeImageKey = search.coverUrl;
      if (album && album !== title) {
        presence.largeImageText = singleChar(trimChars(album, 25));
      }
    }

    // Кнопки (как build_buttons() оригинала; только если есть ссылка)
    const buttons = this.buildAutoButtons(search);
    if (buttons.length > 0) presence.buttons = buttons;

    // Small-иконка Playing (активность всегда LISTENING)
    presence.smallImageKey = this.settings.language === 'ru' ? SMALL_IMAGE_URLS.PLAYING_RU : SMALL_IMAGE_URLS.PLAYING_EN;
    presence.smallImageText = lang.playing;

    return presence;
  }

  /** Pause-presence — точный порт ветки паузы оригинала (таймстампов нет) */
  private buildAutoPausePresence(media: MediaPlaybackInfo, search: YandexTrackResult | null): RPCPresence {
    const lang = this.langStrings();

    const title = search?.title ?? media.title;
    const artistLine = search && search.artists.length > 0 ? search.artists.join(', ') : media.artist;
    const album = search?.albumTitle ?? '';

    const presence: RPCPresence = {
      type: ActivityType.LISTENING,
      name: truncateString(`${title} — ${artistLine}`, 128),
      details: singleChar(trimChars(title, 40)),
      state: singleChar(trimChars(artistLine, 40)),
    };

    if (search?.coverUrl) {
      presence.largeImageKey = search.coverUrl;
      // В паузе large_text = альбом безусловно (оригинал, строка 318)
      presence.largeImageText = singleChar(trimChars(album, 25));
    }

    // Paused.png для обоих языков в оригинале; выбор по языку интерфейса
    presence.smallImageKey = this.settings.language === 'ru' ? SMALL_IMAGE_URLS.PAUSED_RU : SMALL_IMAGE_URLS.PAUSED_EN;
    presence.smallImageText = lang.paused;

    const buttons = this.buildAutoButtons(search);
    if (buttons.length > 0) presence.buttons = buttons;

    // Позиция на паузе: LISTENING → large_text = pauseText; position>0 → small_text = pauseText
    if (media.positionMs > 0) {
      const pauseText = `${lang.paused} ${formatDuration(media.positionMs)} / ${formatDuration(media.durationMs)}`.slice(0, 128);
      presence.largeImageText = pauseText;
      presence.smallImageText = pauseText;
    }

    return presence;
  }

  private buildAutoButtons(search: YandexTrackResult | null): NonNullable<RPCPresence['buttons']> {
    if (!search?.trackUrl) return [];
    const s = this.settings;
    const lang = this.langStrings();
    const mode = s.buttonMode || 'none';
    const buttons: NonNullable<RPCPresence['buttons']> = [];

    if (mode === 'web' || mode === 'both') {
      const label = mode === 'both' ? lang.listenWebBoth : lang.listenWeb;
      buttons.push({ label: truncateString(label, 32), url: search.trackUrl });
    }
    if (mode === 'app' || mode === 'both') {
      // Discord глушит кнопки с не-http(s) URL — yandexmusic:// не проходит,
      // поэтому для app-режима отдаём https-ссылку трека (откроется в браузере).
      const deepLink = extractDeepLink(search.trackUrl);
      const url = deepLink && /^https?:\/\//i.test(deepLink) ? deepLink : search.trackUrl;
      const label = mode === 'both' ? lang.listenAppBoth : lang.listenApp;
      buttons.push({ label: truncateString(label, 32), url });
    }
    return buttons.slice(0, 2);
  }

  // ── Мануальный режим ──────────────────────────────────────────────────────
  private manualClientId(): string {
    // Собственный App ID пользователя (вкладка Ручной RPC в UI) имеет приоритет над встроенным.
    // Discord Application ID всегда чисто-числовой snowflake — мусор/пустое значение
    // тихо откатывается к встроенному вместо того чтобы ронять попытку логина в Discord RPC.
    const custom = (this.settings.manualAppId || '').trim();
    return /^\d{15,25}$/.test(custom) ? custom : MANUAL_DISCORD_APP_ID;
  }

  /** Имя/иконка Discord-приложения по client id — публичный, неавторизованный эндпоинт,
   *  им же пользуются официальные библиотеки discord-rpc для валидации App ID. Используется
   *  ТОЛЬКО для понятного превью в самом приложении — в реальной активности Discord и так
   *  подставляет имя/иконку приложения сам, когда поле не задано. */
  private async fetchDiscordAppInfo(clientId: string): Promise<{ name: string; iconUrl: string | null } | null> {
    const cached = this.appInfoCache.get(clientId);
    if (cached && Date.now() - cached.at < AppController.APP_INFO_MAX_AGE_MS) {
      return { name: cached.name, iconUrl: cached.iconUrl };
    }
    try {
      const resp = await fetch(`https://discord.com/api/v10/applications/${clientId}/rpc`, {
        signal: AbortSignal.timeout(8000),
      });
      if (!resp.ok) return null;
      const data = (await resp.json().catch(() => null)) as { id?: string; name?: string; icon?: string } | null;
      if (!data || !data.id || !data.name) return null;
      const iconUrl = data.icon ? `https://cdn.discordapp.com/app-icons/${data.id}/${data.icon}.png` : null;
      this.appInfoCache.set(clientId, { name: data.name, iconUrl, at: Date.now() });
      // Кэш маленький по смыслу, но список App ID ничем не ограничен — держим не больше 50.
      if (this.appInfoCache.size > 50) {
        const oldest = this.appInfoCache.keys().next().value;
        if (oldest !== undefined) this.appInfoCache.delete(oldest);
      }
      return { name: data.name, iconUrl };
    } catch {
      return null;
    }
  }

  private buildManualPresence(): RPCPresence {
    const s = this.settings;
    // Discord отклоняет SET_ACTIVITY целиком, если details/state/подписи к картинкам
    // превышают 128 символов, поэтому обрезаем их до отправки.
    const details = s.manualDetails ? truncateString(s.manualDetails, 128) : '';
    // Если заполнено только state без details — в старых клиентах Discord вторая строка
    // без первой иногда не отрисовывается (активность «выглядит некорректно»).
    // Защитно дублируем state в details, чтобы верхняя строка точно была заполнена.
    const state = s.manualState ? truncateString(s.manualState, 128) : '';
    const p: RPCPresence = {
      type: s.manualActivityType,
      // Пустое имя → Discord показывает имя приложения (App ID из secrets.ts)
      name: s.manualName ? truncateString(s.manualName, 128) : undefined,
      details: details || (state ? state : undefined),
      state: details ? state || undefined : undefined,
    };

    if (s.manualLargeImage) {
      p.largeImageKey = s.manualLargeImage;
      if (s.manualLargeImageText) p.largeImageText = truncateString(s.manualLargeImageText, 128);
    }
    if (s.manualSmallImage) {
      p.smallImageKey = s.manualSmallImage;
      if (s.manualSmallImageText) p.smallImageText = truncateString(s.manualSmallImageText, 128);
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (s.manualStartTimestamp > 0) p.startTimestamp = nowSec - s.manualStartTimestamp;
    else if (s.manualStartTimestamp < 0) p.startTimestamp = nowSec + s.manualStartTimestamp;
    if (s.manualEndTimestamp > 0) p.endTimestamp = nowSec + s.manualEndTimestamp;

    const buttons = this.sanitizeManualButtons(s.manualButtons || []);
    if (buttons.length > 0) p.buttons = buttons;

    const secrets = s.manualSecrets || {};
    if (secrets.match) p.matchSecret = secrets.match;
    if (secrets.join) p.joinSecret = secrets.join;
    if (secrets.spectate) p.spectateSecret = secrets.spectate;

    // Party: size должен быть ≥ 1, max ≥ size (иначе Discord отклоняет)
    if (s.manualPartyId) {
      const size = Math.max(1, Math.floor(s.manualPartySize || 1));
      const max = Math.max(size, Math.floor(s.manualPartyMax || size));
      p.party = { id: s.manualPartyId, size: [size, max] };
      p.instance = true;
    } else if (s.manualInstance) {
      p.instance = true;
    }

    return p;
  }

  /** Кнопки ручного режима: label ≤ 32 байта (лимит Discord), URL только http(s),
   *  максимум 2. Сырые данные из settings.json могут прийти с пробелами — чистим. */
  private sanitizeManualButtons(raw: Array<{ label?: string; url?: string }>): Array<{ label: string; url: string }> {
    const out: Array<{ label: string; url: string }> = [];
    for (const b of raw.slice(0, 2)) {
      if (!b || typeof b !== 'object') continue;
      const label = truncateString((b.label || '').trim(), RPC_DEFAULTS.MAX_BUTTON_BYTES);
      const url = (b.url || '').trim();
      if (!label) {
        this.logger.warn('Manual button skipped: empty label');
        continue;
      }
      if (!url) {
        this.logger.warn(`Manual button skipped: empty URL (${label})`);
        continue;
      }
      try {
        const parsed = new URL(url);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          this.logger.warn(`Manual button skipped: not http(s) URL (${label})`);
          continue;
        }
      } catch {
        this.logger.warn(`Manual button skipped: invalid URL (${label})`);
        continue;
      }
      if (label !== (b.label || '').trim()) {
        this.logger.warn(`Manual button label truncated to 32 bytes: "${(b.label || '').trim()}"`);
      }
      out.push({ label, url });
    }
    return out;
  }

  async applyManualMode(): Promise<{ ok: boolean; error?: string }> {
    if (!this.settings.manualEnabled) {
      await this.manualRpc.stop();
      this.lastSentManualPresenceKey = null;
      return { ok: true };
    }
    // start() сам перезапустится при смене clientId (схема RpcManager);
    // активность отложится в pendingActivity до логина.
    void this.manualRpc.start(this.manualClientId());
    const presence = this.buildManualPresence();
    const key = JSON.stringify(presence);
    // Дедупликация: applyManualMode() вызывается из любого applySettings(), а лишняя
    // переотправка отвоёвывает слот локальной активности у других приложений.
    if (key === this.lastSentManualPresenceKey) return { ok: true };
    // Возвращаем реальный результат: UI не должен показывать «применено», если Discord отклонил запрос.
    const ok = await this.manualRpc.setPresence(presence);
    if (ok) {
      this.lastSentManualPresenceKey = key;
      return { ok: true };
    }
    return { ok: false, error: this.manualRpc.lastError || 'Discord отклонил активность (SET_ACTIVITY отклонён)' };
  }

  // ── Применение настроек ───────────────────────────────────────────────────
  /** reportManualResult=true — вернуть реальный результат applyManualMode() (для manual:set/manual:stop,
   *  где пользователю действительно важно знать, применилась ли активность). Без флага
   *  (авто-вкладка/тема/автозапуск и т.п.) applySettings всё равно переприменяет ручной
   *  режим под капотом (если он включён), но отвечает просто ok:true — иначе несвязанная
   *  ошибка ручного RPC показывалась бы как «ошибка сохранения настроек» при любом несвязанном сохранении. */
  async applySettings(next: Partial<AppSettings>, reportManualResult = false): Promise<{ ok: boolean; error?: string }> {
    const prev = { ...this.settings };
    this.settings = { ...this.settings, ...next };
    delete (this.settings as Partial<AppSettings> & { mode?: string }).mode;
    // Санитарная валидация из IPC/файла: мусорный language не должен ни ронять
    // цикл в autoPoll, ни закрепляться в settings.json.
    if (this.settings.language !== 'ru' && this.settings.language !== 'en') this.settings.language = 'ru';

    this.saveSettings();

    this.logger.configure(this.settings.logLevel || 'info', path.join(app.getPath('userData'), 'rpc.log'));

    if (this.settings.autoStart !== prev.autoStart) {
      app.setLoginItemSettings({ openAtLogin: !!this.settings.autoStart });
    }

    const autoIdNow = clientIdFor(this.settings.language);
    const autoIdPrev = clientIdFor(prev.language ?? 'ru');

    if (this.settings.autoEnabled) {
      if (!this.autoRunning) {
        this.startAutoController();
      } else if (autoIdNow !== autoIdPrev) {
        // Client ID меняется с языком: RpcManager сам переподключится, поллинг и
        // последняя активность при этом сохраняются (без полного stop/start).
        this.autoRpc.start(autoIdNow);
        this.lastSentAutoPresenceKey = null;
        this.scheduleAutoPoll(0);
      }
    } else if (this.autoRunning) {
      await this.stopAutoController();
    }

    this.refreshTrayMenu();

    const manual = await this.applyManualMode();
    this.pushStatus();
    // Трей → UI: чекбоксы трея переключают режимы через applySettings — окно должно
    // увидеть это немедленно, а не после ре-открытия (иначе кнопки старт/стоп врут).
    this.pushSettings();
    return reportManualResult ? manual : { ok: true };
  }

  // ── Push в renderer ───────────────────────────────────────────────────────
  private rpcStatus(): RpcStatus {
    return {
      auto: { connected: this.autoRpc.connected, clientId: this.autoRpc.clientId },
      manual: { connected: this.manualRpc.connected, clientId: this.manualRpc.clientId },
    };
  }

  private pushStatus(): void {
    if (!this.window || this.window.isDestroyed()) return;
    const status = this.rpcStatus();
    const json = JSON.stringify(status);
    if (json === this.lastStatusJson) return;
    this.lastStatusJson = json;
    this.window.webContents.send(EV.rpcStatus, status);
  }

  /** Push флагов режимов. Отправляется из applySettings — любой путь переключения
   *  (трей-чекбоксы, IPC, автосохранение) синхронизирует кнопки старт/стоп в UI. */
  private pushSettings(): void {
    if (!this.window || this.window.isDestroyed()) return;
    this.window.webContents.send(EV.settingsUpdate, {
      autoEnabled: !!this.settings.autoEnabled,
      manualEnabled: !!this.settings.manualEnabled,
    });
  }

  private pushLog(line: string): void {
    if (!this.window || this.window.isDestroyed()) return;
    // Скрытое окно не должно тратить CPU на DOM-лог: буфер логгера и файл всё равно
    // хранят последние строки, renderer перечитает их при показе.
    if (!this.window.isVisible()) return;
    this.window.webContents.send(EV.logUpdate, line);
  }

  /** Эффективная пауза из autoPoll (вкл. «тихую» по замиранию позиции) пробрасывается
   *  в UI, чтобы карточка трека не показывала «Играет» во время паузы. */
  private toTrackInfo(media: MediaPlaybackInfo, effectivePaused?: boolean): TrackInfo {
    return {
      title: media.title,
      artist: media.artist,
      album: media.album,
      coverArtUrl: media.thumbnailBase64,
      isPaused: effectivePaused ?? media.isPaused,
      durationMs: media.durationMs,
      positionMs: media.positionMs,
      sourceAppId: media.sourceAppId,
      sessionTitle: media.sessionTitle,
    };
  }

  /** Обложка для UI: SMTC-снимок дорогой (PowerShell + base64), поэтому читается
   *  только когда Яндекс не дал coverUrl и только при смене трека. */
  private async ensureThumbnail(media: MediaPlaybackInfo, hasCover: boolean): Promise<void> {
    const key = `${media.title}|${media.artist}`;
    if (hasCover) {
      if (this.thumbKey !== key) {
        this.thumbKey = key;
        this.lastThumbBase64 = '';
      }
      media.thumbnailBase64 = '';
      return;
    }
    if (key !== this.thumbKey) {
      this.thumbKey = key;
      this.lastThumbBase64 = '';
      try {
        const detailed = await getPlaybackInfoWithTimeout(this.sessionFilter(), RPC_DEFAULTS.MEDIA_TIMEOUT_MS, { thumbnail: true });
        this.lastThumbBase64 = detailed?.thumbnailBase64 ?? '';
      } catch (err) {
        this.logger.warn(`SMTC thumbnail read failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    media.thumbnailBase64 = this.lastThumbBase64;
  }

  private updateAutoTrack(media: MediaPlaybackInfo | null, search: YandexTrackResult | null, isPausedOverride?: boolean): void {
    if (!this.window || this.window.isDestroyed()) return;
    const track = media ? this.toTrackInfo(media, isPausedOverride) : null;
    // Обложка в base64 может быть сотнями килобайт: в подпись кладём только её
    // длину и начало, иначе каждый поллинг копировал бы всю строку в JSON.
    const coverKey = track?.coverArtUrl ? `${track.coverArtUrl.length}:${track.coverArtUrl.slice(0, 24)}` : '';
    const sig = `${track ? JSON.stringify({ ...track, coverArtUrl: coverKey, positionMs: 0 }) : 'null'}|${search ? JSON.stringify(search) : ''}`;
    if (sig === this.lastTrackSig) return;
    this.lastTrackSig = sig;
    this.refreshTrayMenu();
    // Скрытое окно не рисует превью; актуальное состояние оно запросит при показе.
    if (!this.window.isVisible()) return;
    this.window.webContents.send(EV.trackUpdate, {
      track,
      searchResult: search ? { ...search } : null,
    });
  }

  // ── Окно / трей ───────────────────────────────────────────────────────────
  createWindow(forceShow = false): void {
    if (this.window && !this.window.isDestroyed()) {
      this.showWindow();
      return;
    }
    const appIcon = this.loadAppIcon();
    const win = new BrowserWindow({
      width: 1000,
      height: 760,
      minWidth: 880,
      minHeight: 620,
      title: 'YanMusDcRPC',
      icon: appIcon.isEmpty() ? undefined : appIcon,
      backgroundColor: '#241D36',
      show: false,
      webPreferences: {
        preload: path.join(__dirname, 'renderer', 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        spellcheck: false,
        // Таймер превью пересчитывается от якоря при каждом тике, поэтому
        // троттлинг скрытого/перекрытого окна не ломает позицию, но экономит CPU.
        backgroundThrottling: true,
      },
    });
    this.window = win;
    this.lastTrackSig = null;

    win.once('ready-to-show', () => {
      if (forceShow || !this.settings.startMinimized) win.show();
    });

    win.on('minimize', () => {
      if (!win.isDestroyed()) win.webContents.send(EV.windowState, false);
    });
    win.on('restore', () => {
      if (!win.isDestroyed()) win.webContents.send(EV.windowState, true);
    });
    win.on('show', () => {
      if (!win.isDestroyed()) win.webContents.send(EV.windowState, true);
    });

    win.on('close', (e) => {
      if (this.settings.closeToTray && !this.isQuitting) {
        e.preventDefault();
        if (!this.settings.trayHintShown) {
          this.settings.trayHintShown = true;
          this.saveSettings();
          try {
            new Notification({ title: 'YanMusDcRPC', body: this.trayStrings().minimizedHint }).show();
          } catch {
            // Notification недоступен на некоторых системах — не критично.
          }
        }
        // Полное уничтожение окна вместо hide(): трей-режим освобождает память
        // рендерера и GPU-процесса, оставляя только лёгкий main-процесс.
        win.destroy();
      }
    });

    win.on('closed', () => {
      this.window = null;
    });

    win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
    this.createTray();
  }

  private createTray(): void {
    if (this.tray) return;
    this.tray = new Tray(this.createTrayIcon());
    this.tray.setToolTip('YanMusDcRPC');
    this.refreshTrayMenu();
    this.tray.on('click', () => this.showWindow());
    this.tray.on('double-click', () => this.showWindow());
  }

  /** Иконка приложения из assets/icon.png; пустая NativeImage, если файла нет.
 *  Путь от __dirname (dist/), а не app.getAppPath(): при запуске
 *  `electron dist/main.js` app path указывает на dist/, а не на корень проекта. */
  private loadAppIcon(): NativeImage {
    // Сначала assets/icon.png относительно __dirname (в asar), затем копия вне asar
    // через extraResources (electron-builder.json).
    const candidates = [path.join(__dirname, '..', 'assets', 'icon.png')];
    if (app.isPackaged) candidates.push(path.join(process.resourcesPath, 'assets', 'icon.png'));
    for (const p of candidates) {
      const img = nativeImage.createFromPath(p);
      if (!img.isEmpty()) return img;
    }
    return nativeImage.createEmpty();
  }

  /** Программная иконка трея 32×32 (BGRA): скруглённый квадрат + белая двойная нота */
  private createTrayIcon(): NativeImage {
    // Приоритет — assets/icon.png (32×32); процедурная нота остаётся fallback'ом
    const fileIcon = this.loadAppIcon().resize({ width: 32, height: 32 });
    if (!fileIcon.isEmpty()) return fileIcon;
    const S = 32;
    const buf = Buffer.alloc(S * S * 4);
    const put = (x: number, y: number, r: number, g: number, b: number) => {
      if (x < 0 || y < 0 || x >= S || y >= S) return;
      const i = (y * S + x) * 4;
      buf[i] = b;
      buf[i + 1] = g;
      buf[i + 2] = r;
      buf[i + 3] = 255;
    };
    const fillRect = (x0: number, y0: number, x1: number, y1: number, r: number, g: number, b: number) => {
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, r, g, b);
    };
    const fillCircle = (cx: number, cy: number, rad: number, r: number, g: number, b: number) => {
      for (let y = Math.floor(cy - rad); y <= Math.ceil(cy + rad); y++) {
        for (let x = Math.floor(cx - rad); x <= Math.ceil(cx + rad); x++) {
          const dx = x - cx;
          const dy = y - cy;
          if (dx * dx + dy * dy <= rad * rad) put(x, y, r, g, b);
        }
      }
    };
    const fillRoundRect = (x0: number, y0: number, x1: number, y1: number, rad: number, r: number, g: number, b: number) => {
      const cx0 = x0 + rad;
      const cx1 = x1 - rad;
      const cy0 = y0 + rad;
      const cy1 = y1 - rad;
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          if (x >= cx0 && x <= cx1 || y >= cy0 && y <= cy1) {
            put(x, y, r, g, b);
          } else {
            const cornerX = x < cx0 ? cx0 : cx1;
            const cornerY = y < cy0 ? cy0 : cy1;
            const dx = x - cornerX;
            const dy = y - cornerY;
            if (dx * dx + dy * dy <= rad * rad) put(x, y, r, g, b);
          }
        }
      }
    };

    // Фон — blurple Discord (#5865F2), скругление 7
    fillRoundRect(0, 0, 31, 31, 7, 88, 101, 242);
    // Бим + два стержня + две головки
    fillRect(10, 9, 22, 12, 255, 255, 255);
    fillRect(13, 10, 15, 20, 255, 255, 255);
    fillRect(19, 10, 21, 20, 255, 255, 255);
    fillCircle(14, 22, 3.4, 255, 255, 255);
    fillCircle(20, 22, 3.4, 255, 255, 255);

    const img = nativeImage.createFromBitmap(buf, { width: S, height: S });
    img.setTemplateImage(false);
    return img;
  }

  /** Контекстное меню трея: текущий трек, режимы, очистка и язык */
  private refreshTrayMenu(): void {
    if (!this.tray) return;
    const t = this.trayStrings();
    const statusLabel = this.settings.autoEnabled
      ? (this.currentLabel ?? t.noTrack)
      : (this.settings.manualEnabled ? t.manualRpc : t.noTrack);
    this.tray.setToolTip(statusLabel === t.noTrack ? 'YanMusDcRPC' : `YanMusDcRPC — ${statusLabel}`);
    this.tray.setContextMenu(Menu.buildFromTemplate([
      { label: truncateString(statusLabel, 60), enabled: false },
      { type: 'separator' },
      { label: t.open, click: () => this.showWindow() },
      { type: 'separator' },
      {
        label: t.autoMode,
        type: 'checkbox',
        checked: !!this.settings.autoEnabled,
        click: (item) => void this.applySettings({ autoEnabled: item.checked }),
      },
      {
        label: t.manualRpc,
        type: 'checkbox',
        checked: !!this.settings.manualEnabled,
        click: (item) => void this.applySettings({ manualEnabled: item.checked }),
      },
      {
        label: t.clearActivity,
        enabled: !!this.settings.autoEnabled || !!this.settings.manualEnabled,
        click: () => void this.clearAllPresence(),
      },
      { type: 'separator' },
      {
        label: t.language,
        submenu: [
          { label: 'Русский', type: 'radio', checked: this.settings.language === 'ru', click: () => void this.applySettings({ language: 'ru' }) },
          { label: 'English', type: 'radio', checked: this.settings.language === 'en', click: () => void this.applySettings({ language: 'en' }) },
        ],
      },
      { type: 'separator' },
      {
        label: t.quit,
        click: () => {
          void this.shutdown().finally(() => app.quit());
        },
      },
    ]));
  }

  /** Очистка обеих активностей (трей) — авто-режим замолкает до смены трека */
  private async clearAllPresence(): Promise<void> {
    await this.autoRpc.clearPresence();
    await this.manualRpc.clearPresence();
    this.lastSentAutoPresenceKey = null;
    this.lastSentManualPresenceKey = null;
    this.wasPaused = false;
    this.pausedSinceMs = null;
    this.pauseCleared = false;
    this.clearSuppressedUntilMs = Date.now() + MANUAL_CLEAR_SUPPRESS_MS;
    this.updateAutoTrack(this.lastMedia, this.lastSearch);
    this.logger.info('All presences cleared (tray)');
  }

  showWindow(): void {
    if (!this.window || this.window.isDestroyed()) {
      this.createWindow(true);
      return;
    }
    if (this.window.isMinimized()) this.window.restore();
    this.window.show();
    this.window.focus();
  }

  requestQuit(): void {
    this.isQuitting = true;
  }

  /** Грациозное завершение: СНАЧАЛА останавливаем RPC (stop() сам снимает активность
   *  через SET_ACTIVITY:null ПЕРЕД отключениеm клиента), ПОТОМ выходим. Раньше
   *  requestQuit() просто ставил флаг и app.quit() убивал процесс до того, как асинхронный
   *  SET_ACTIVITY:null успевал дойти до Discord — отсюда активность могла «зависать» после закрытия.
   */
  private shutdownDone = false;
  async shutdown(): Promise<void> {
    if (this.shutdownDone) return;
    this.shutdownDone = true;
    this.isQuitting = true;
    this.logger.info('Shutting down: clearing RPC presences before exit…');
    await Promise.allSettled([this.autoRpc.stop(), this.manualRpc.stop()]);
  }

  isShutdownComplete(): boolean {
    return this.shutdownDone;
  }

  /** Окно закрыто: остаёмся в трее только если так настроено. */
  shouldKeepInTray(): boolean {
    return !!this.settings.closeToTray && !this.isQuitting;
  }

  /** Логирует неожиданную ошибку верхнего уровня (uncaughtException/unhandledRejection) —
   *  раньше такие ошибки молча роняли весь процесс без единой записи в rpc.log, и пользователь
   *  просто видел, что приложение «закрылось само по себе» без какой-либо зацепки для диагностики. */
  logFatal(context: string, err: unknown): void {
    const msg = err instanceof Error ? `${err.message}\n${err.stack || ''}` : String(err);
    try {
      this.logger.error(`[FATAL:${context}] ${msg}`);
    } catch {
      // даже если логгер сам недоступен — не даём этому утянуть за собой обработчик
    }
  }

  // ── IPC ───────────────────────────────────────────────────────────────────
  registerIpc(): void {
    this.logger.onLine = (line) => this.pushLog(line);
    // После разрыва связи с Discord (перезапуск/выключение) новая сессия ничего не знает
    // о прошлой активности, а дедуп по ключу presence не даст отправить её повторно.
    // При каждом восстановлении сбрасываем ключи и переопрашиваем трек сразу, не дожидаясь
    // следующего опроса, — активность возвращается без ручного переключения.
    this.autoRpc.onStatus((connected) => {
      if (connected) {
        this.lastSentAutoPresenceKey = null;
        this.autoReconnected = true;
        // Авто-режим включён — опрашиваем трек сразу, не ожидая конца текущего интервала.
        if (this.autoRunning) void this.autoPoll();
      }
      this.pushStatus();
    });
    this.manualRpc.onStatus((connected) => {
      if (connected) {
        this.lastSentManualPresenceKey = null;
        // Аналогично авто-режиму: ручной RPC не опрашивается периодически — без явного
        // вызова applyManualMode() здесь активность так и не вернётся после реконнекта.
        if (this.settings.manualEnabled) void this.applyManualMode();
      }
      this.pushStatus();
    });

    ipcMain.handle(CH.settingsGet, async () => ({ ...this.settings }));

    ipcMain.handle(CH.settingsSave, async (_ev, next: Partial<AppSettings>) => {
      return this.applySettings(next || {});
    });

    ipcMain.handle(CH.logGet, async (_ev, maxLines?: number) => this.logger.getLog(maxLines ?? 200));

    ipcMain.handle(CH.logOpen, async () => {
      const p = path.join(app.getPath('userData'), 'rpc.log');
      void shell.openPath(p);
      return p;
    });

    ipcMain.handle(CH.yaLogin, async () => {
      const result = await requestYandexToken(this.window);
      if (result.ok && result.token) {
        this.setYandexToken(result.token);
        this.logger.info('Yandex token obtained and saved securely');
      }
      return result;
    });

    ipcMain.handle(CH.yaTokenStatus, async () => {
      const hasToken = !!this.getYandexToken();
      const account = hasToken ? await this.resolveYandexAccountInfo() : null;
      return { hasToken, account, decryptFailed: this.tokenDecryptFailed };
    });

    ipcMain.handle(CH.yaClearToken, async () => {
      this.setYandexToken('');
      this.logger.info('Yandex token removed');
      return { ok: true };
    });

    ipcMain.handle(CH.manualAppInfo, async (_ev, rawAppId?: string) => {
      const custom = (rawAppId ?? this.settings.manualAppId ?? '').trim();
      const id = /^\d{15,25}$/.test(custom) ? custom : MANUAL_DISCORD_APP_ID;
      const info = await this.fetchDiscordAppInfo(id).catch(() => null);
      return { clientId: id, name: info?.name || null, iconUrl: info?.iconUrl || null };
    });

    ipcMain.handle(CH.manualSearchApps, async (_ev, query?: string) => {
      const q = typeof query === 'string' ? query : '';
      return this.appCatalog.search(q, 8).catch(() => []);
    });

    ipcMain.handle(CH.statusGet, async () => this.rpcStatus());

    ipcMain.handle(CH.statusTrack, async () => ({
      track: this.lastMedia ? this.toTrackInfo(this.lastMedia) : null,
      searchResult: this.lastSearch ? { ...this.lastSearch } : null,
    }));

    ipcMain.handle(CH.sessionsList, async (): Promise<Array<{ id: string; name: string }>> => {
      const sessions = await listSessions();
      return sessions.map((s: MediaSessionInfo) => ({ id: s.id, name: s.title || s.name || s.id || 'Unknown' }));
    });

    ipcMain.handle(CH.autoStart, async (_ev, settings: Partial<AppSettings>) => {
      return this.applySettings({ ...(settings || {}), autoEnabled: true });
    });

    ipcMain.handle(CH.autoStop, async () => {
      return this.applySettings({ autoEnabled: false });
    });

    ipcMain.handle(CH.manualSet, async (_ev, snapshot: Partial<AppSettings>) => {
      return this.applySettings({ ...(snapshot || {}), manualEnabled: true }, true);
    });

    ipcMain.handle(CH.manualClear, async () => {
      await this.manualRpc.clearPresence();
      this.lastSentManualPresenceKey = null;
      return { ok: true };
    });

    ipcMain.handle(CH.manualStop, async () => {
      return this.applySettings({ manualEnabled: false }, true);
    });

    ipcMain.handle(CH.autoClear, async () => {
      await this.autoRpc.clearPresence();
      this.lastSentAutoPresenceKey = null;
      // Сброс состояния цикла Яндекс Музыки: присутствие вернётся после супрессии
      // (MANUAL_CLEAR_SUPPRESS_MS) или при смене трека.
      // ВАЖНО: currentLabel НЕ обнуляем — иначе первый же autoPoll (~3с) увидит
      // «новый трек» (label !== currentLabel === null) и в шаге 3 сбросит
      // clearSuppressedUntilMs, и «Скрыть активность» продержится ~3с вместо 30с.
      this.wasPaused = false;
      this.pausedSinceMs = null;
      this.pauseCleared = false;
      this.clearSuppressedUntilMs = Date.now() + MANUAL_CLEAR_SUPPRESS_MS;
      this.updateAutoTrack(this.lastMedia, this.lastSearch);
      this.logger.info('Auto RPC cleared (manual)');
      return { ok: true };
    });

    ipcMain.handle(CH.dataOpenDir, async () => {
      const dir = app.getPath('userData');
      void shell.openPath(dir);
      return dir;
    });

    ipcMain.handle(CH.appClose, async () => {
      this.window?.close();
      return true;
    });
  }

  // ── Старт приложения ──────────────────────────────────────────────────────
  run(): void {
    nativeTheme.themeSource = 'dark';
    Menu.setApplicationMenu(null);
    const migrated = this.loadSettings();
    // Материализуем settings.json при первом запуске (удобно для проверки/отладки)
    // и перезаписываем после миграции легаси-полей старой схемы.
    if (!fs.existsSync(this.settingsPath) || migrated) this.saveSettings();
    this.logger.configure(this.settings.logLevel || 'info', path.join(app.getPath('userData'), 'rpc.log'));
    this.logger.info('YanMusDcRPC started');
    this.registerIpc();
    this.createTray();
    // В трей-режиме окно создаётся лениво при первом открытии: без окна нет
    // рендерера и GPU-процесса, и idle-потребление падает до одного main-процесса.
    if (!this.settings.startMinimized) this.createWindow();
    if (this.settings.autoStart) {
      app.setLoginItemSettings({ openAtLogin: true });
    }
    if (this.settings.autoEnabled) {
      this.startAutoController();
    }
    if (this.settings.manualEnabled) {
      void this.applyManualMode();
    }
    this.setupAutoUpdater();
  }

  /** Проверяет обновления через GitHub Releases (см. publish в electron-builder.json) и предлагает
   *  установить её, если найдена (нативное уведомление от checkForUpdatesAndNotify). Автообновление
   *  работает только для NSIS-установки (не portable) и только в собранном виде приложения — в
   *  режиме разработки (npm start) проверка не запускается вовсе. */
  private setupAutoUpdater(): void {
    if (!app.isPackaged) return;
    try {
      autoUpdater.logger = {
        info: (msg: unknown) => this.logger.info(`[updater] ${String(msg)}`),
        warn: (msg: unknown) => this.logger.warn(`[updater] ${String(msg)}`),
        error: (msg: unknown) => this.logger.error(`[updater] ${String(msg)}`),
        debug: (msg: unknown) => this.logger.debug(`[updater] ${String(msg)}`),
      };
      autoUpdater.autoDownload = true;
      autoUpdater.checkForUpdatesAndNotify().catch((err: unknown) => {
        // Отсутствие сети/GitHub недоступен — не критично, просто не будет уведомления об обновлении.
        this.logger.warn(`Update check failed: ${err instanceof Error ? err.message : String(err)}`);
      });
    } catch (err) {
      this.logger.warn(`Auto-updater init failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}

// ── Entry ───────────────────────────────────────────────────────────────────
let controller: AppController | null = null;

export function getController(): AppController {
  if (!controller) controller = new AppController();
  return controller;
}

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  controller = getController();
  app.on('second-instance', () => controller?.showWindow());
  app.whenReady().then(() => controller?.run());
  // Оставляем в трее: не выходим при закрытии окна
  app.on('window-all-closed', () => {
    if (controller && !controller.shouldKeepInTray()) app.quit();
  });
  app.on('before-quit', (e) => {
    if (!controller || controller.isShutdownComplete()) return;
    // Задерживаем выход, пока RPC-клиенты не снимут активность в Discord —
    // иначе процесс убьётся до того, как асинхронный SET_ACTIVITY:null дойдёт до Discord.
    e.preventDefault();
    controller.shutdown().finally(() => app.quit());
  });
}

// Без этих обработчиков Node по умолчанию аварийно завершает процесс на любом неожиданном
// исключении/отказе без какой-либо записи в лог — приложение просто «исчезало». Наличие
// обработчика отменяет это дефолтное поведение — процесс продолжает работать после логирования.
process.on('uncaughtException', (err) => {
  console.error('Uncaught exception:', err);
  try {
    getController().logFatal('uncaughtException', err);
  } catch {
    // логгер сам недоступен (например ошибка до инициализации controller) — консоль выше уже получила трейс.
  }
});
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled rejection:', reason);
  try {
    getController().logFatal('unhandledRejection', reason);
  } catch {
    // см. комментарий выше
  }
});