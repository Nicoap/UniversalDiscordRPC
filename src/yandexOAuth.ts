import { BrowserWindow, session } from 'electron';
import { YANDEX_MUSIC } from './config';
import { YandexAccountInfo } from './types';

// ─────────────────────────────────────────────────────────────────────────
// Yandex Music OAuth token acquisition
// Порт getToken.py из WinYandexMusicRPC (FozerG/WinYandexMusicRPC):
//   1. Открываем окно 700x800 с authorize?response_type=token (токен
//      приходит в ФРАГМЕНТЕ URL при редиректе на music.yandex.ru).
//   2. Перехватываем токен ТРЕМЯ путями (как оригинал):
//      - console-message: JS-страница логирует "access_token=..." в консоль;
//      - URL-редирект: did-redirect-navigation / did-navigate с фрагментом;
//      - fetch-fallback: на странице oauth выполняем fetch() и логируем токен.
//   3. Редирект на music.yandex.ru (основной сайт) → возвращаем на oauth.
// ─────────────────────────────────────────────────────────────────────────

const ACCESS_TOKEN_REGEX = /access_token=([^&\s]+)/;
const MAX_WAIT_MS = 5 * 60 * 1000; // 5 минут на авторизацию

const FETCH_FALLBACK_SCRIPT = `
(() => {
  try {
    fetch("${YANDEX_MUSIC.OAUTH_URL}")
      .then((r) => r.text())
      .then((text) => {
        const m = text.match(/access_token=([^&\\s]+)/);
        if (m) console.log("access_token=" + m[1]);
      })
      .catch(() => {});
  } catch (e) {}
})();
`;

export interface YaLoginResult {
  ok: boolean;
  token?: string;
  error?: string;
}

// ─────────────────────────────────────────────────────────────────────────
// Yandex account info — используется для отображения в UI, В КАКОЙ аккаунт
// вошёл пользователь для получения токена (login.yandex.ru/info — публичный
// эндпоинт Яндекс.Паспорта, принимает тот же OAuth-токен, что и Музыка).
// ─────────────────────────────────────────────────────────────────────────
const ACCOUNT_INFO_URL = 'https://login.yandex.ru/info?format=json';

/** Аватар Яндекс-аккаунта по default_avatar_id (islands-200 — квадрат ~200px) */
function avatarUrlFromId(avatarId: unknown, isEmpty: unknown): string | null {
  if (isEmpty || !avatarId || typeof avatarId !== 'string') return null;
  return `https://avatars.yandex.net/get-yapic/${avatarId}/islands-200`;
}

/** Данные аккаунта по OAuth-токену; null при отсутствии токена, сетевой ошибке
 *  или истёкшем/невалидном токене — вызывающий код трактует это как «неизвестно»,
 *  не как «нет токена» (эти состояния различаются в UI). */
export async function fetchYandexAccountInfo(token: string): Promise<YandexAccountInfo | null> {
  if (!token) return null;
  try {
    const resp = await fetch(ACCOUNT_INFO_URL, {
      headers: { Authorization: `OAuth ${token}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) return null;
    const data = await resp.json().catch(() => null);
    if (!data || typeof data !== 'object') return null;
    const login = String((data as any).login || (data as any).default_email || '').trim();
    const displayName = String((data as any).display_name || (data as any).real_name || login || '').trim();
    if (!login && !displayName) return null;
    return {
      login,
      displayName: displayName || login,
      avatarUrl: avatarUrlFromId((data as any).default_avatar_id, (data as any).is_avatar_empty),
    };
  } catch {
    return null;
  }
}

/**
 * Открывает окно авторизации Яндекса и возвращает access_token.
 * Разрешается при успехе, отклоняется при закрытии окна/таймауте.
 */
export function requestYandexToken(parent?: BrowserWindow | null): Promise<YaLoginResult> {
  return new Promise((resolve) => {
    let settled = false;
    let token: string | null = null;

    // Отдельная (персистентная) сессия — куки логина не мешают основному окну
    const oauthSession = session.fromPartition('persist:ya-oauth');
    const win = new BrowserWindow({
      width: 700,
      height: 800,
      parent: parent ?? undefined,
      modal: false,
      title: 'Authorization — Yandex Music',
      backgroundColor: '#ffffff',
      webPreferences: {
        session: oauthSession,
        contextIsolation: true,
        nodeIntegration: false,
        spellcheck: false,
      },
    });

    const finish = (result: YaLoginResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      win.destroy();
      resolve(result);
    };

    const tryCapture = (source: string): boolean => {
      const match = ACCESS_TOKEN_REGEX.exec(source);
      if (match && match[1]) {
        token = match[1];
        finish({ ok: true, token });
        return true;
      }
      return false;
    };

    // 1. console-message (как javaScriptConsoleMessage в оригинале)
    win.webContents.on('console-message', (_ev, _level, message) => {
      tryCapture(message);
    });

    // 2. URL-фрагмент при редиректе на music.yandex.ru
    const checkUrl = (url: string) => {
      if (tryCapture(url)) return;
      if (/music\.yandex\.ru/i.test(url)) {
        // Ушли на главную музыки без токена — возвращаем на oauth (как в оригинале)
        win.webContents.loadURL('https://oauth.yandex.ru').catch(() => {});
      } else if (/oauth\.yandex/i.test(url)) {
        // На странице oauth — пробуем fetch-fallback (как execute_fetch_script)
        win.webContents
          .executeJavaScript(FETCH_FALLBACK_SCRIPT, true)
          .catch(() => {});
      }
    };
    win.webContents.on('did-navigate', (_ev, url) => checkUrl(url));
    win.webContents.on('did-navigate-in-page', (_ev, url, isMainFrame) => {
      if (isMainFrame) checkUrl(url);
    });
    win.webContents.on('will-redirect', (ev, url) => {
      checkUrl(url);
    });

    win.on('closed', () => {
      if (!settled) {
        finish({
          ok: false,
          error: token ? 'token_captured_but_window_closed' : 'window_closed',
        });
      }
    });

    // Таймаут на всякий случай
    const timeout = setTimeout(() => {
      finish({ ok: false, error: 'timeout' });
    }, MAX_WAIT_MS);

    win.loadURL(YANDEX_MUSIC.OAUTH_URL).catch((err) => {
      finish({ ok: false, error: `load_failed: ${err.message}` });
    });
  });
}