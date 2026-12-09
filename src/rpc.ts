import { Client } from 'discord-rpc';
import { RPCPresence } from './types';
import { DISCORD_CLIENT_IDS } from './config';

// ── Discord RPC ───────────────────────────────────────────────────────────
// SET_ACTIVITY отправляется собственным билдером: client.setActivity() теряет
// type и ожидает party на верхнем уровне. Цикл подключения один на сессию,
// перезапускается из kick() по разрыву, ошибке или таймауту запроса.

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const LOGIN_TIMEOUT_MS = 15_000;
const REQUEST_TIMEOUT_MS = 8_000;
const DESTROY_TIMEOUT_MS = 1_500;
const HEARTBEAT_MS = 30_000;
const BACKOFF_MS = [1_000, 2_000, 3_000, 5_000, 10_000];

export type RpcStatusListener = (connected: boolean) => void;
export type RpcClientFactory = () => Client;

function buildActivityPayload(p: RPCPresence): Record<string, unknown> {
  const activity: Record<string, unknown> = {
    name: p.name,
    state: p.state,
    details: p.details,
    type: p.type,
    instance: !!p.instance,
  };
  if (p.startTimestamp || p.endTimestamp) {
    activity.timestamps = { start: p.startTimestamp, end: p.endTimestamp };
  }
  if (p.largeImageKey || p.largeImageText || p.smallImageKey || p.smallImageText) {
    activity.assets = {
      large_image: p.largeImageKey,
      large_text: p.largeImageText,
      small_image: p.smallImageKey,
      small_text: p.smallImageText,
    };
  }
  if (p.party) activity.party = { id: p.party.id, size: p.party.size };
  if (p.matchSecret || p.joinSecret || p.spectateSecret) {
    activity.secrets = { match: p.matchSecret, join: p.joinSecret, spectate: p.spectateSecret };
  }
  if (p.buttons && p.buttons.length > 0) {
    activity.buttons = p.buttons.slice(0, 2).map((b) => ({ label: b.label, url: b.url }));
  }
  return activity;
}

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: NodeJS.Timeout | null = null;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

// ── Менеджер соединения ───────────────────────────────────────────────────
export class RpcManager {
  private client: Client | null = null;
  private _clientId: string = DISCORD_CLIENT_IDS.EN;
  private _connected = false;
  private _shouldRun = false;
  private readonly listeners = new Set<RpcStatusListener>();

  private loopPromise: Promise<void> | null = null;
  private disconnectResolver: (() => void) | null = null;
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private destroyPromise: Promise<void> | null = null;

  /** Последняя применённая активность: переотправляется после реконнекта */
  private lastPresence: RPCPresence | null = null;
  private _lastError: string | null = null;

  constructor(private readonly createClient: RpcClientFactory = () => new Client({ transport: 'ipc' })) {}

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

  // ── Запуск и остановка ──
  start(clientId?: string): void {
    const idChanged = !!clientId && clientId !== this._clientId;
    if (clientId) this._clientId = clientId;
    if (!this._shouldRun) {
      this._shouldRun = true;
      this.kick();
      return;
    }
    if (!idChanged) return;
    // Новый clientId: рвём текущий транспорт, цикл сам переподключится с новым ID.
    this.handleBreak('client id changed');
    this.kick();
  }

  async stop(): Promise<void> {
    this._shouldRun = false;
    this.stopHeartbeat();
    this.signalDisconnect();
    const client = this.client;
    this.client = null;
    if (client) {
      if (this._connected) {
        await withTimeout(
          client.request('SET_ACTIVITY', { pid: process.pid, activity: null }).catch(() => null),
          DESTROY_TIMEOUT_MS,
          'clear timeout',
        ).catch(() => null);
      }
      void this.safeDestroy(client);
    }
    this.setConnected(false);
    const loop = this.loopPromise;
    if (loop) {
      await withTimeout(loop, DESTROY_TIMEOUT_MS, 'loop stop timeout').catch(() => null);
      if (this.loopPromise === loop) this.loopPromise = null;
    }
  }

  // ── Цикл подключения ──
  private kick(): void {
    if (!this._shouldRun || this.loopPromise) return;
    this.loopPromise = this.connectLoop().finally(() => {
      this.loopPromise = null;
    });
  }

  private async connectLoop(): Promise<void> {
    let attempt = 0;
    while (this._shouldRun) {
      let candidate: Client | null = null;
      try {
        // Старый транспорт должен закрыться до нового: decode-буфер в discord-rpc общий на модуль.
        if (this.destroyPromise) await this.destroyPromise;
        const loginId = this._clientId;
        candidate = this.createClient();
        await withTimeout(candidate.login({ clientId: loginId }), LOGIN_TIMEOUT_MS, 'login timeout');
        if (!this._shouldRun) {
          void this.safeDestroy(candidate);
          return;
        }
        if (this._clientId !== loginId) {
          await this.safeDestroy(candidate);
          candidate = null;
          continue;
        }
        this.attachClient(candidate);
        this.client = candidate;
        candidate = null;
        attempt = 0;
        this._lastError = null;
        this.setConnected(true);
        this.startHeartbeat();
        this.resendPresence();
        await this.waitForDisconnect();
      } catch (err) {
        this._lastError = err instanceof Error ? err.message : String(err);
        this.setConnected(false);
        if (candidate) void this.safeDestroy(candidate);
        if (!this._shouldRun) return;
        const delay = BACKOFF_MS[Math.min(attempt, BACKOFF_MS.length - 1)];
        attempt++;
        await sleep(delay);
      }
    }
  }

  // ── Живучесть соединения ──
  private attachClient(client: Client): void {
    const onBreak = (reason: unknown) => this.handleBreak(reason);
    client.on('disconnected', onBreak);
    client.on('error', onBreak);
    client.on('close', onBreak);
  }

  private waitForDisconnect(): Promise<void> {
    return new Promise((resolve) => {
      this.disconnectResolver = resolve;
    });
  }

  private signalDisconnect(): void {
    const resolve = this.disconnectResolver;
    this.disconnectResolver = null;
    if (resolve) resolve();
  }

  private handleBreak(reason: unknown): void {
    if (this._shouldRun) {
      const msg = reason instanceof Error ? reason.message : String(reason ?? 'connection lost');
      if (msg) this._lastError = msg;
    }
    this.setConnected(false);
    this.stopHeartbeat();
    const client = this.client;
    this.client = null;
    if (client) {
      const pending = this.safeDestroy(client);
      this.destroyPromise = pending;
      void pending.finally(() => {
        if (this.destroyPromise === pending) this.destroyPromise = null;
      });
    }
    this.signalDisconnect();
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      void this.heartbeat();
    }, HEARTBEAT_MS);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private async heartbeat(): Promise<void> {
    if (!this._connected || !this.client || !this.lastPresence) return;
    try {
      await this.request('SET_ACTIVITY', {
        pid: process.pid,
        activity: buildActivityPayload(this.lastPresence),
      });
    } catch (err) {
      this.handleBreak(err);
    }
  }

  private async safeDestroy(client: Client): Promise<void> {
    try {
      await withTimeout(client.destroy(), DESTROY_TIMEOUT_MS, 'destroy timeout');
    } catch {
      // старый транспорт уже мёртв — ждать его закрытия бессмысленно
    }
  }

  // ── Запросы ──
  private async request(method: string, args: Record<string, unknown>): Promise<unknown> {
    const client = this.client;
    if (!client) throw new Error('not connected');
    return withTimeout(client.request(method, args), REQUEST_TIMEOUT_MS, `${method} timeout`);
  }

  private resendPresence(): void {
    const payload = this.lastPresence;
    if (!payload) return;
    this.request('SET_ACTIVITY', { pid: process.pid, activity: buildActivityPayload(payload) }).catch(
      (err: unknown) => this.handleBreak(err),
    );
  }

  async setPresence(payload: RPCPresence): Promise<boolean> {
    this.lastPresence = payload;
    if (!this._connected || !this.client) {
      this._lastError = null;
      return true;
    }
    try {
      await this.request('SET_ACTIVITY', { pid: process.pid, activity: buildActivityPayload(payload) });
      this._lastError = null;
      return true;
    } catch (err) {
      this._lastError = err instanceof Error ? err.message : String(err);
      this.handleBreak(err);
      return false;
    }
  }

  async clearPresence(): Promise<void> {
    this.lastPresence = null;
    if (!this._connected || !this.client) return;
    try {
      await this.request('SET_ACTIVITY', { pid: process.pid, activity: null });
    } catch (err) {
      this.handleBreak(err);
    }
  }
}

/** ID клиента по языку интерфейса; активность всегда LISTENING */
export function clientIdFor(language: 'en' | 'ru'): string {
  return language === 'en' ? DISCORD_CLIENT_IDS.EN : DISCORD_CLIENT_IDS.RU_DECLINED;
}
