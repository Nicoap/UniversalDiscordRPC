import { YandexTrackResult } from './types';

// ─────────────────────────────────────────────────────────────────────────
// Yandex Music API
// Портировано из WinYandexMusicRPC (FozerG/WinYandexMusicRPC):
//   - поиск трека на Яндекс.Музыке по названию и исполнителю
//   - нормализация обложки (og_image → 400x400)
//   - обработка ошибок: региональные ограничения, протухший токен
//   - "умное" сопоставление исполнителя (перестановки, отсечение лишнего)
// ─────────────────────────────────────────────────────────────────────────

const SEARCH_URL = 'https://api.music.yandex.net/search';

/** Максимум символов в строке для Discord (32 байта — скрывает активность,
 *  если кнопка превышает лимит). Кириллица = 2 байта на символ. */
export function truncateString(str: string, maxBytes: number): string {
  let result = '';
  let bytes = 0;
  for (const char of str) {
    const charBytes = Buffer.byteLength(char, 'utf8');
    if (bytes + charBytes > maxBytes) break;
    result += char;
    bytes += charBytes;
  }
  return result;
}

// ── Порт строковых утилит из WinYandexMusicRPC (main.py) ──────
// ВАЖНО: Discord накладывает лимиты на ДЛИНУ STROKI presence-полей
// (details/state до 128 символов, large_text до 128), а кнопки — 32 байта.
// Оригинал режет по СИМВОЛАМ (Python len()), а не по байтам.

/** TrimString: > maxChars символов → обрезать до maxChars + "..." */
export function trimChars(str: string, maxChars: number): string {
  if (str.length <= maxChars) return str;
  return str.slice(0, maxChars) + '...';
}

/** Single_char: одиночный символ оборачиваем в кавычки, как в оригинале */
export function singleChar(str: string): string {
  if (str.length === 1) return `"${str}"`;
  return str;
}

/** format_duration: ms → "m:ss" (минуты могут быть многоразрядными) */
export function formatDuration(durationMs: number): string {
  const totalSeconds = Math.floor(durationMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/** label: "виконавці - трек" обрезанный до 50 символов — ключ дедупликации
 *  «текущего трека» в цикле (как Presence.currentTrack['label']). */
export function trackLabel(artists: string[], title: string): string {
  return trimChars(`${artists.join(', ')} - ${title}`, 50);
}

/** Нормализует og_image Яндекс.Музыки в полный URL 400x400.
 *  Из WinYandexMusicRPC: track.og_image[:-2] + "400x400" (отбрасывает %%).
 *  Если og_image уже содержит размер вида .NxN — заменяем его на 400x400,
 *  иначе просто добавляем суффикс (формат "…/id.%%"). */
export function formatImageURL(ogImage: string): string {
  if (!ogImage) return '';
  const raw = ogImage.trim();

  // Уже полный URL без плейсхолдера размера — не трогаем
  if (/^https?:\/\//i.test(raw) && !raw.includes('%')) return raw;

  // Как в WinYandexMusicRPC: og_image[:-2] + "400x400".
  // API может вернуть ogImage СО схемой (https://avatars.yandex.net/.../%%);
  // ранний return по startsWith('http') оставлял плейсхолдер %% — Discord и <img>
  // не загружали такую обложку (404). Поэтому: снимаем схему и %% всегда.
  const path = raw.replace(/^https?:\/\//i, '');
  const clean = path.replace(/%%$/, '').replace(/%$/, '');
  // .100x100 / .100x100. → .400x400 (автар-CDN берёт размер из последнего токена)
  const sized = /\.[\d]+x[\d]+\.?$/.test(clean)
    ? clean.replace(/(\.\d+x\d+)\.?$/, '.400x400')
    : `${clean}400x400`;
  return `https://${sized}`;
}

/** Убирает апострофы/типографские символы из строки для повторного поиска */
function stripApostrophes(text: string): string {
  return text.replace(/['`'']/g, '');
}

/** Упрощает имя исполнителя для сопоставления: нижний регистр, без пунктуации */
function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/['`'']/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Из WinYandexMusicRPC: поиск трека, пробуем несколько комбинаций запроса.
 * Сначала точный запрос "исполнитель - название".
 * Если пусто — без апострофов.
 * Затем пробуем просто название.
 * Последним шагом — отдельные вариации с фильтрацией по artist.
 */
export async function searchTrack(
  title: string,
  artist: string,
  yandexToken: string | null = null,
): Promise<YandexTrackResult | null> {
  if (!title || !artist) return null;

  const queries = buildSearchQueries(title, artist);

  for (const query of queries) {
    try {
      const result = await searchOne(query, artist, yandexToken);
      if (result) return result;
    } catch (err: any) {
      // Фатальные ошибки (регион 451, сессия 403, сеть) — как в оригинале
      // Handle_exception: логируем и не продолжаем (см. getTrack → success False → clear RPC)
      handleSearchError(err);
      throw err;
    }
  }
  return null;
}

/** Строит последовательность поисковых запросов — как в WinYandexMusicRPC */
function buildSearchQueries(title: string, artist: string): string[] {
  const queries: string[] = [];
  // 1. Точный: "artist - title"
  queries.push(`${artist} - ${title}`);
  // 2. Без апострофов (если отличаются)
  const noApost = `${stripApostrophes(artist)} - ${stripApostrophes(title)}`;
  if (noApost !== queries[0]) queries.push(noApost);
  // 3. Только название
  queries.push(title);
  // 4. Название без апострофов (если отличается)
  if (stripApostrophes(title) !== title) queries.push(stripApostrophes(title));
  return queries;
}

/** Один поисковый запрос с фильтрацией по исполнителю */
async function searchOne(query: string, expectedArtist: string, token: string | null): Promise<YandexTrackResult | null> {
  const normalizedExpected = normalizeForMatch(expectedArtist);

  try {
    const params = new URLSearchParams({
      text: query,
      type: 'all',
      page: '0',
      nocorrect: 'true',
    });
    const headers: Record<string, string> = {
      'X-Yandex-Music-Client': 'YandexMusicAndroid/24019800',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
    };
    if (token) headers.Authorization = `OAuth ${token}`;

    const resp = await fetch(`${SEARCH_URL}?${params.toString()}`, {
      headers,
      signal: AbortSignal.timeout(10000),
    });

    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      // Фатальные: регион (451/404) и протухший токен (403/session-expired) — бросаем,
      // main.ts перехватит и сделает clear RPC (как успех False в оригинале)
      if (resp.status === 451 || text.includes('Unavailable For Legal Reasons') || resp.status === 404) {
        const err: any = new Error('Unavailable For Legal Reasons');
        err.name = 'Unavailable For Legal Reasons';
        throw err;
      }
      if (resp.status === 401 || resp.status === 403 || text.includes('session-expired') || text.includes('OAuth token invalid')) {
        const err: any = new Error('session-expired');
        err.name = 'session-expired';
        throw err;
      }
      // Остальные (429, 5xx) — трактуем как «нет результата», пробуем дальше
      console.error(`[YandexMusic] HTTP ${resp.status}: ${text.slice(0, 200)}`);
      return null;
    }

    const body = await resp.json().catch(() => null);
    if (!body) return null;
    // /search возвращает { result: { tracks: { results: [...] } } } — подтверждено
    // живым прогоном API. Другие эндпоинты могут отдавать tracks/items прямо в корне —
    // берём оба варианта.
    const payload = body?.result && typeof body.result === 'object' && !Array.isArray(body.result)
      ? body.result
      : body;
    const tracks = payload?.tracks?.results ?? body?.tracks?.results ?? body?.tracks?.items;
    if (!Array.isArray(tracks) || tracks.length === 0) return null;

    // Берём первые 5 результатов — как в оригинале (max 5 результатов)
    const candidates = tracks.slice(0, 5);

    // Сначала ищем точное совпадение исполнителя
    for (const t of candidates) {
      if (!t || !t.title) continue;

      const artistNames = (t.artists || []).map((a: any) => a.name).filter(Boolean);
      if (artistNames.length === 0) continue;

      const matched = artistNames.some((name: string) => normalizeForMatch(name) === normalizedExpected);
      if (matched) {
        return toResult(t);
      }
    }

    // Нет точного совпадения — пробуем "сильное" совпадение:
    // исполнитель из результата содержится в искомом или наоборот
    for (const t of candidates) {
      if (!t || !t.title) continue;
      const artistNames = (t.artists || []).map((a: any) => a.name).filter(Boolean);
      if (artistNames.length === 0) continue;

      const strongMatch = artistNames.some((name: string) => {
        const n = normalizeForMatch(name);
        return n && (normalizedExpected.includes(n) || n.includes(normalizedExpected));
      });
      if (strongMatch) {
        return toResult(t);
      }
      // Слабое: известный исполнитель, но название совпадает почти точно
      const normTitle = normalizeForMatch(t.title);
      if (normTitle === normalizeForMatch(query.split(' - ').pop() || '')) {
        return toResult(t);
      }
    }

    return null;
  } catch (err) {
    throw err;
  }
}

/** Преобразует ответ API в YandexTrackResult */
function toResult(t: any): YandexTrackResult {
  const album = t.albums?.[0];
  const artists: string[] = (t.artists || []).map((a: any) => a.name).filter(Boolean);
  const albumId = album ? Number(album.id) : 0;
  const trackId = Number(t.id);
  return {
    id: trackId,
    title: t.title,
    artists,
    albumTitle: album?.title || '',
    albumId,
    coverUrl: formatImageURL((t.ogImage || album?.coverUri || t.coverUri || '').toString()),
    durationMs: t.durationMs || 0,
    formattedDuration: formatDuration(t.durationMs || 0),
    durationSec: Math.floor((t.durationMs || 0) / 1000),
    trackUrl: albumId && trackId
      ? `https://music.yandex.ru/album/${albumId}/track/${trackId}/`
      : '',
    rawOgImage: (t.ogImage || t.coverUri || '').toString(),
  };
}

/** Обработка ошибок Яндекс.Музыки — как в WinYandexMusicRPC Handle_exception */
export function handleSearchError(err: any): void {
  if (!err) return;

  const message = String(err?.message || err?.name || err || '');
  const name = String(err?.name || '');

  // Спец-случаи из оригинального Handle_exception:
  if (name === 'Unavailable For Legal Reasons' || message.includes('Unavailable For Legal Reasons')) {
    console.error('[YandexMusic] ⚠️ Яндекс.Музыка недоступна в вашей стране без авторизации! ' +
      'Отключите VPN или войдите с Яндекс-токеном.');
  } else if (name === 'session-expired' || message.includes('session-expired')) {
    console.error('[YandexMusic] ⚠️ Яндекс-токен устарел или некорректен. Войдите заново.');
  } else {
    console.error('[YandexMusic] Search error:', message);
  }
}

/** Извлекает deep link для кнопки «Открыть в приложении».
 *  Из WinYandexMusicRPC: regex по https://music.yandex.ru/album/{id}/track/{id} */
export function extractDeepLink(trackUrl: string): string | null {
  const match = trackUrl.match(/https:\/\/music\.yandex\.ru\/album\/(\d+)\/track\/(\d+)/);
  if (!match) return null;
  return `yandexmusic://album/${match[1]}/track/${match[2]}`;
}