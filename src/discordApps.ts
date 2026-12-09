import fs from 'fs';

// Каталог приложений Discord: публичный список игр, которые клиент умеет определять.
// Нужен для поиска App ID по названию в ручном режиме.

export interface DiscordAppEntry {
  id: string;
  name: string;
  iconUrl: string | null;
}

interface CacheFile {
  at: number;
  apps: DiscordAppEntry[];
}

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MIN_QUERY_LENGTH = 2;
const CATALOG_URL = 'https://discord.com/api/v10/applications/detectable';

export class DiscordAppCatalog {
  private apps: DiscordAppEntry[] | null = null;
  private loadedAt = 0;
  private loading: Promise<DiscordAppEntry[]> | null = null;

  constructor(private readonly cachePath: string) {}

  async search(query: string, limit = 8): Promise<DiscordAppEntry[]> {
    const q = query.trim().toLowerCase();
    if (q.length < MIN_QUERY_LENGTH) return [];
    const apps = await this.load();
    const exact: DiscordAppEntry[] = [];
    const starts: DiscordAppEntry[] = [];
    const contains: DiscordAppEntry[] = [];
    for (const app of apps) {
      const name = app.name.toLowerCase();
      if (name === q) exact.push(app);
      else if (name.startsWith(q)) starts.push(app);
      else if (name.includes(q)) contains.push(app);
      if (exact.length + starts.length >= limit) break;
    }
    return exact.concat(starts, contains).slice(0, limit);
  }

  private async load(): Promise<DiscordAppEntry[]> {
    if (this.apps && Date.now() - this.loadedAt < CACHE_TTL_MS) return this.apps;
    if (this.loading) return this.loading;
    this.loading = this.fetchCatalog().finally(() => {
      this.loading = null;
    });
    return this.loading;
  }

  private async fetchCatalog(): Promise<DiscordAppEntry[]> {
    try {
      const resp = await fetch(CATALOG_URL, { signal: AbortSignal.timeout(15000) });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const raw = (await resp.json()) as unknown;
      const apps = this.normalize(raw);
      if (apps.length) {
        this.apps = apps;
        this.loadedAt = Date.now();
        void fs.promises
          .writeFile(this.cachePath, JSON.stringify({ at: this.loadedAt, apps }))
          .catch(() => undefined);
      }
      return apps;
    } catch {
      const cached = await this.readCache();
      if (cached) return cached;
      throw new Error('Discord app catalog is unavailable');
    }
  }

  private normalize(raw: unknown): DiscordAppEntry[] {
    if (!Array.isArray(raw)) return [];
    const apps: DiscordAppEntry[] = [];
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue;
      const entry = item as { id?: unknown; name?: unknown; icon?: unknown };
      if (typeof entry.id !== 'string' || typeof entry.name !== 'string') continue;
      const icon = typeof entry.icon === 'string' ? entry.icon : '';
      apps.push({
        id: entry.id,
        name: entry.name,
        iconUrl: icon ? `https://cdn.discordapp.com/app-icons/${entry.id}/${icon}.png` : null,
      });
    }
    return apps;
  }

  private async readCache(): Promise<DiscordAppEntry[] | null> {
    try {
      const raw = await fs.promises.readFile(this.cachePath, 'utf8');
      const parsed = JSON.parse(raw) as CacheFile;
      if (!parsed || !Array.isArray(parsed.apps) || !parsed.apps.length) return null;
      this.apps = parsed.apps;
      this.loadedAt = Number(parsed.at) || 0;
      return parsed.apps;
    } catch {
      return null;
    }
  }
}
