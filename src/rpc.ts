import { execFile } from 'child_process';
import { Client } from 'discord-rpc';
import { RPCPresence } from './types';
import { RPC_DEFAULTS, DISCORD_CLIENT_IDS } from './config';

// ─────────────────────────────────────────────────────────────────────────
// Discord RPC (Rich Presence)
// Портировано из WinYandexMusicRPC (FozerG/WinYandexMusicRPC):
//   - ожидание Discord в процессах (проверка каждые 3с)
//   - подключение с ретраями каждые 3с (DiscordNotFound / InvalidID / Exception)
//   - PipeClosed / disconnected → автоматическое переподключение
//   - clear() при паузе > 5 минут (обрабатывается в main, тут — примитив)
//
// Отличия от discord-rpc client.setActivity():
//   - SET_ACTIVITY шлём СВОИМ билдером. client.js теряет activity.type
//     (никогда не передаёт его в протокол) и ожидает partyId/partySize/partyMax
//     на верхнем уровне, а наш RPCPresence несёт party = { id, size } —
//     поэтому стандартный setActivity() молча дропал party. Свой билдер
//     сохраняет и type, и party, и secrets, и instance.
//   - Серии start()/stop() сериализованы через поколение сессии (sessionGen):
//     цикл connectLoop живёт в своём поколении и умирает на первой проверке
//     после stop()/перезапуска — никаких «зомби-логинов» и гонок.
// ─────────────────────────────────────────────────────────────────────────

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export type RpcStatusListener = (connected: boolean) => void;

/** Activity в формате протокола SET_ACTIVITY (ответственность discord-rpc client.js) */
function buildActivityPayload(p: RPCPresence): Record<string, unknown> {
  const activity: Record<string, unknown> = {
    name: p.name,
    state: p.state,
    details: p.details,
    type: p.type, // ← ключевое отличие от client.js: тип активности сохраняется
    instance: !!p.instance,
  };
  if (p.startTimestamp || p.endTimestamp) {
    activity.timestamps = {
      start: p.startTimestamp,
      end: p.endTimestamp,
    };
  }
  if (p.largeImageKey || p.largeImageText || p.smallImageKey || p.smallImageText) {
    activity.assets = {
      large_image: p.largeImageKey,
      large_text: p.largeImageText,
      small_image: p.smallImageKey,
      small_text: p.smallImageText,
    };
  }
  if (p.party) {
    activity.party = {
      id: p.party.id,
      size: p.party.size,
    };
  }
  if (p.matchSecret || p.joinSecret || p.spectateSecret) {
    activity.secrets = {
      match: p.matchSecret,
      join: p.joinSecret,
      spectate: p.spectateSecret,
    };
  }
  if (p.buttons && p.buttons.length > 0) {
    activity.buttons = p.buttons.slice(0, 2).map((b) => ({ label: b.label, url: b.url }));
  }
  return activity;
}

export class RpcManager {
  private client: Client | null = null;
  private _clientId: string = DISCORD_CLIENT_IDS.EN;
  private _connected = false;
  private _shouldRun = false;
  /** Поколение активной сессии: растёт при каждом start/stop, инвалидирует старые циклы */
  private sessionGen = 0;
  private readonly listeners = new Set<RpcStatusListener>();
  private connectPromise: Promise<void> | null = null;
  /** Неопубликованная активность — применяется сразу после подключения */
  private pendingActivity: RPCPresence | null = null;
  /** Текст последней ошибки SET_ACTIVITY — пробрасывается в UI, чтобы
   *  пользователь видел РЕАЛЬНУЮ причину сбоя, а не общее "не применилось". */
  private _lastError: string | null = null;

  get connected(): boolean {
    return this._connected;
  }

  get lastError(): string | null {
    return this._lastError;
  }

  get clientId(): string {
    return this._clientId;
  }

  set clientId(id: string) {
    this._clientId = id;
  }

  onStatus(listener: RpcStatusListener): void {
    this.listeners.add(listener);
  }

  private setConnected(value: boolean): void {
    if (this._connected === value) return;
    this._connected = value;
    for (const l of this.listeners) l(value);
  }

  /** Проверка, запущен ли Discord (Discord.exe / DiscordCanary.exe / DiscordPTB.exe) */
  isDiscordRunning(): Promise<boolean> {
    return new Promise((resolve) => {
      execFile('tasklist', ['/NH', '/FO', 'CSV'], { timeout: 5000 }, (err, stdout) => {
        if (err) {
          resolve(false);
          return;
        }
        const names = ['discord.exe', 'discordcanary.exe', 'discordptb.exe'];
        resolve(names.some((n) => stdout.toLowerCase().includes(n)));
      });
    });
  }

  /**
   * Запуск (не блокирующий). Повторный вызов с тем же clientId — no-op.
   * Смена clientId внутри живой сессии: чисто перезапускаемся (stop → start),
   * пока идёт старый цикл — активность откладывается в pendingActivity.
   */
  start(clientId?: string): void {
    if (this._shouldRun) {
      if (!clientId || clientId === this._clientId) return;
      void this.stop().then(() => this.start(clientId));
      return;
    }
    if (clientId) this._clientId = clientId;
    this._shouldRun = true;
    this.sessionGen++;
    const gen = this.sessionGen;
    this.connectPromise = this.connectLoop(gen);
  }

  /** Остановка: инвалидируем цикл, чистим активность ДО destroy, ждём цикл.
   *  Аварийный случай: если цикл застрял в 15-секундном login-timeout,
   *  ожидание может достичь ~16,5 с — лучше подождать, чем оставить лишнюю
   *  сессию. */
  async stop(): Promise<void> {
    this.sessionGen++;
    this._shouldRun = false;
    this.pendingActivity = null;
    const client = this.client;
    this.client = null;
    if (client) {
      try {
        if (this._connected) {
          // Явно снимаем активность ДО destroy — иначе Discord оставит
          // «Играет в …» висеть вечно после закрытия приложения.
          const clear = client
            .request('SET_ACTIVITY', { pid: process.pid, activity: null })
            .catch(() => null);
          await Promise.race([clear, sleep(1500)]);
        }
        await Promise.race([client.destroy(), sleep(1500)]);
      } catch {
        // ignore
      }
    }
    this.setConnected(false);
    const cp = this.connectPromise;
    this.connectPromise = null;
    if (cp) await cp.catch(() => null);
  }

  /** Сессия ещё жива? (выжила ли после stop/перезапуска) */
  private isSessionValid(gen: number): boolean {
    return this._shouldRun && this.sessionGen === gen;
  }

  /** Основной цикл: ждём Discord → логинимся → держим соединение. Умирает по гену. */
  private async connectLoop(gen: number): Promise<void> {
    while (this.isSessionValid(gen)) {
      // 1. Ждём, пока Discord запущен
      while (this.isSessionValid(gen)) {
        if (await this.isDiscordRunning()) break;
        this.setConnected(false);
        await sleep(RPC_DEFAULTS.DISCORD_RECONNECT_MS);
      }
      if (!this.isSessionValid(gen)) return;

      // 2. Логинимся с ретраями
      let candidate: Client | null = null;
      try {
        candidate = new Client({ transport: 'ipc' });
        const login = candidate.login({ clientId: this._clientId });
        const timeout = new Promise((_, reject) =>
          setTimeout(() => reject(new Error('login timeout')), 15000)
        );
        await Promise.race([login, timeout]);
        // Пока логинились, нас могли остановить — не оставляем зомби-сессию
        if (!this.isSessionValid(gen)) {
          try { await candidate.destroy(); } catch { /* ignore */ }
          return;
        }
        if (this.client) {
          try { await this.client.destroy().catch(() => null); } catch { /* ignore */ }
          this.client = null;
        }
        // Пока уничтожали старый клиент, нас могли остановить/перезапустить —
        // не оставляем зомби-сессию с connected=true (генеримующая гонка).
        if (!this.isSessionValid(gen)) {
          try { await candidate.destroy(); } catch { /* ignore */ }
          return;
        }
        this.client = candidate;
        candidate = null;
        this.setConnected(true);
        this.installEventHandlers();
        this.flushPendingActivity(gen);
      } catch (err) {
        if (candidate) {
          try { await candidate.destroy(); } catch { /* ignore */ }
          candidate = null;
        }
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`[RPC] Discord connect failed: ${msg}`);
        this.setConnected(false);
        await sleep(RPC_DEFAULTS.DISCORD_RECONNECT_MS);
      }
      if (!this.isSessionValid(gen)) return;

      // 3. Держим соединение (discord-rpc уведомит о разрыве → перезаход)
      await new Promise<void>((resolve) => {
        const check = setInterval(() => {
          if (!this.isSessionValid(gen) || !this._connected) {
            clearInterval(check);
            resolve();
          }
        }, 500);
      });
    }
  }

  /** События клиента: сохраняем состояние, при разрыве позволяем перезайти */
  private installEventHandlers(): void {
    if (!this.client) return;
    this.client.on('disconnected', (err: any) => {
      console.error(`[RPC] Disconnected: ${err?.message || err}`);
      this.setConnected(false);
    });
  }

  /** Применить отложенную активность сразу после логина (только для своего поколения) */
  private flushPendingActivity(gen: number): void {
    if (!this.isSessionValid(gen) || !this.client || !this.pendingActivity) return;
    const payload = this.pendingActivity;
    this.pendingActivity = null;
    this.sendRaw(payload).catch((err: unknown) => {
      console.error('[RPC] flush SET_ACTIVITY failed:', err instanceof Error ? err.message : err);
    });
  }

  /** Сырая отправка SET_ACTIVITY (без задержки и статус-флагов) */
  private async sendRaw(payload: RPCPresence): Promise<void> {
    const client = this.client;
    if (!client) return;
    await client.request('SET_ACTIVITY', { pid: process.pid, activity: buildActivityPayload(payload) });
  }

  /** Установить активность. false при ошибке — как rpc.update() из оригинала.
   *  Важно: вызывающий код обязан проверять результат и пробрасывать его дальше —
   *  раньше applyManualMode() игнорировал false и всегда отвечал ok:true в UI,
   *  даже когда Discord реально отклонил активность. */
  async setPresence(payload: RPCPresence): Promise<boolean> {
    if (!this._connected || !this.client) {
      // Ещё не подключены — отложим до момента логина. Это НЕ ошибка —
      // Discord может быть просто ещё не запущен, и активность применится при логине.
      this.pendingActivity = payload;
      this._lastError = null;
      return true;
    }
    try {
      await this.sendRaw(payload);
      this._lastError = null;
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[RPC] SET_ACTIVITY failed:', msg);
      this._lastError = msg;
      this.setConnected(false);
      return false;
    }
  }

  /** Очистить активность (может определить, что сессия закрыта) */
  async clearPresence(): Promise<void> {
    this.pendingActivity = null;
    const client = this.client;
    if (!this._connected || !client) return;
    try {
      await client.request('SET_ACTIVITY', { pid: process.pid, activity: null });
    } catch {
      // ignore
    }
  }
}

/** ID клиента по языку + типу активности (как в WinYandexMusicRPC Config) */
export function clientIdFor(language: 'en' | 'ru', activityType: number): string {
  if (language === 'en') return DISCORD_CLIENT_IDS.EN;
  // RU: PLAYING → "Играет в", всё остальное → "Слушает"
  return activityType === 0 ? DISCORD_CLIENT_IDS.RU : DISCORD_CLIENT_IDS.RU_DECLINED;
}