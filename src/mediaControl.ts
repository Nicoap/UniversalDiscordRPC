import { execFile } from 'child_process';
import path from 'path';

// ─────────────────────────────────────────────────────────────────────────
// Windows Media Session Control (SMTC)
// Портировано из WinYandexMusicRPC (FozerG/WinYandexMusicRPC):
//   - запрос медиа-сессий через GlobalSystemMediaTransportControlsSessionManager
//   - "Automatic" → GetCurrentSession(), иначе фильтр по SourceAppUserModelId
//   - извлечение Title/Artist/Album/Timeline/Thumbnail
// Использует PowerShell как прослойку к WinRT API (Node не имеет нативного доступа).
// ─────────────────────────────────────────────────────────────────────────

export interface MediaSessionInfo {
  id: string;   // SourceAppUserModelId (напр. "YandexMusic.exe")
  name: string; // источник (из заголовка)
  title: string;
  artist: string;
}

export interface MediaPlaybackInfo {
  title: string;
  artist: string;
  album: string;
  isPaused: boolean;
  positionMs: number;
  durationMs: number;
  /** Base64-превью обложки из SMTC (fallback; основная обложка ищется на Яндекс.Музыке) */
  thumbnailBase64: string | null;
  sourceAppId: string;
  sessionTitle: string; // заголовок сессии — для рефайнмента
}

const POWERSHELL = process.env.SYSTEMROOT
  ? path.join(process.env.SYSTEMROOT, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  : 'powershell.exe';

/**
 * Идентификаторы приложений Яндекс.Музыки в SMTC (SourceAppUserModelId).
 * Фильтр 'yandex' в getPlaybackInfo ранит по этому списку — приложение НЕ должно
 * реагировать на Spotify/Chrome и т.п., как того требует ТЗ (валидация треков).
 */
// ru.yandex.desktop.music — AUMID нового нативного клиента Яндекс.Музыки (WinUI):
// без него «yandex»-фильтр не находит сессию пользователей нового клиента.
export const YANDEX_SESSION_IDS = ['YandexMusic.exe', 'YandexMusic', 'ru.yandex.desktop.music'] as const;

const WINRT_PREAMBLE = `
$ErrorActionPreference = 'Stop'
# UTF-8 входа (файл .ps1 читается по BOM) и выхода (кириллица доходит до Node как UTF-8)
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' })[0]
function Await($WinRtTask, $ResultType) {
    $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
    $netTask = $asTask.Invoke($null, @($WinRtTask))
    $netTask.Wait(-1) | Out-Null
    $netTask.Result
}
[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media.Control,ContentType=WindowsRuntime] | Out-Null
try { $manager = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]) } catch { Write-Output '{"error":"manager_unavailable"}'; exit 1 }
`;

/** Список всех медиа-сессий (для выбора приложения в UI) */
export function listSessions(): Promise<MediaSessionInfo[]> {
  const script = WINRT_PREAMBLE + `
$result = @()
foreach ($s in $manager.GetSessions()) {
    try {
        $props = Await ($s.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
        $result += @{ id = [string]$s.SourceAppUserModelId; title = [string]$props.Title; artist = [string]$props.Artist }
    } catch {
        $result += @{ id = [string]$s.SourceAppUserModelId; title = ''; artist = '' }
    }
}
$result | ConvertTo-Json -Compress
`;

  return runPowerShell(script).then((out) => {
    try {
      const data = JSON.parse(out);
      if (Array.isArray(data)) return data;
      return [];
    } catch {
      return [];
    }
  });
}

/**
 * Текущая воспроизводимая медиа-информация.
 * sessionId: 'yandex' → сессия Яндекс.Музыки (по SourceAppUserModelId),
 *            'auto'   → текущая сессия,
 *            конкретный id → фильтр по этому id,
 *            '' → первая доступная.
 */
export function getPlaybackInfo(sessionFilter: string = 'auto'): Promise<MediaPlaybackInfo | null> {
  const script = WINRT_PREAMBLE + `
$filter = '${escapeSingleQuote(sessionFilter)}'

# Поиск сессии: 'yandex' → только приложения Яндекс.Музыки (валидация треков из ТЗ)
function Find-YandexSession($manager) {
    $known = @('${YANDEX_SESSION_IDS.join("','")}')
    foreach ($s in $manager.GetSessions()) {
        $sid = [string]$s.SourceAppUserModelId
        foreach ($id in $known) {
            if ($sid.IndexOf($id, [System.StringComparison]::OrdinalIgnoreCase) -ge 0) { return $s }
        }
    }
    return $null
}

$session = $null
if ($filter -eq 'yandex') {
    $session = Find-YandexSession $manager
    if (-not $session) { Write-Output '{"error":"no_yandex_session"}'; exit 0 }
} elseif ($filter -and $filter -ne 'auto') {
    foreach ($s in $manager.GetSessions()) { if ([string]$s.SourceAppUserModelId -eq $filter) { $session = $s; break } }
    if (-not $session) { Write-Output '{"error":"session_not_found"}'; exit 0 }
} elseif ($filter -eq 'auto') {
    $session = $manager.GetCurrentSession()
    if (-not $session) { Write-Output '{"error":"no_current_session"}'; exit 0 }
} else {
    $session = $manager.GetSessions() | Select-Object -First 1
    if (-not $session) { Write-Output '{"error":"no_sessions"}'; exit 0 }
}
$props = Await ($session.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
$timeline = $session.GetTimelineProperties()

$thumb64 = $null
try {
    $thumbRef = $props.Thumbnail
    if ($thumbRef) {
        $stream = Await ($thumbRef.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
        $ms = New-Object System.IO.MemoryStream
        $inStream = $stream.AsStreamForRead()
        $inStream.CopyTo($ms)
        # ВАЖНО: ToArray() ДО Dispose() — чтение из уже disposed-стрима
        # кидает ObjectDisposedException (особенно на .NET Core/PS7)
        $thumb64 = [Convert]::ToBase64String($ms.ToArray())
        $inStream.Dispose()
        $ms.Dispose()
    }
} catch { $thumb64 = $null }

$status = 'stopped'
try {
    # ВАЖНО: PlaybackStatus живёт на PlaybackInfo (session.GetPlaybackInfo()), а НЕ на
    # TimelineProperties — у TimelineProperties этого поля нет, timeline.PlaybackStatus
    # всегда пуст (из-за этого пауза не ловилась вообще). Оригинал WinYandexMusicRPC
    # тоже читает session.get_playback_info().playback_status.
    $playbackInfo = $session.GetPlaybackInfo()
    $status = [string]$playbackInfo.PlaybackStatus
} catch { $status = 'stopped' }

[PSCustomObject]@{
    title = [string]$props.Title
    artist = [string]$props.Artist
    album = [string]$props.AlbumTitle
    positionMs = [int64]$timeline.Position.TotalMilliseconds
    durationMs = [int64]$timeline.EndTime.TotalMilliseconds
    playbackStatus = $status
    sourceAppId = [string]$session.SourceAppUserModelId
    sessionTitle = [string]$session.SourceAppUserModelId
    thumbnailBase64 = $thumb64
} | ConvertTo-Json -Compress
`;

  return runPowerShell(script).then((out) => {
    try {
      const data = JSON.parse(out.trim());
      if (data.error) return null;
      const track: MediaPlaybackInfo = {
        title: data.title || '',
        artist: data.artist || '',
        album: data.album || '',
        isPaused: data.playbackStatus === 'Paused' || data.playbackStatus === 'Stopped',
        positionMs: data.positionMs || 0,
        durationMs: data.durationMs || 0,
        thumbnailBase64: data.thumbnailBase64 || null,
        sourceAppId: data.sourceAppId || '',
        sessionTitle: data.sessionTitle || '',
      };
      // Пустые title/artist = нет полезных данных — как в оригинале (не ищем мусор)
      if (!track.title || !track.artist) return null;
      return track;
    } catch {
      return null;
    }
  });
}

function escapeSingleQuote(s: string): string {
  return s.replace(/'/g, "''");
}

function runPowerShell(script: string): Promise<string> {
  return new Promise((resolve, reject) => {
    // -EncodedCommand принимает Base64 от UTF-16LE строки скрипта напрямую через аргумент
    // командной строки — не нужно писать/удалять временный .ps1-файл на каждом опросе
    // (раньше: fs.writeFileSync + fs.unlinkSync на КАЖДОМ полле, каждые ~3с). Заодно
    // снимает вопрос кодировки (BOM у файла) — UTF-16LE тут задаётся протоколом самого
    // флага, а не эвристикой PowerShell при чтении файла (кириллица в названиях треков/
    // исполнителей при этом не страдает — проверено тем же способом, что и раньше с BOM-файлом).
    const encoded = Buffer.from(script, 'utf16le').toString('base64');

    execFile(
      POWERSHELL,
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
      { timeout: 15000, windowsHide: true, maxBuffer: 20 * 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err) {
          // Timeout/боевая ошибка → возвращаем ошибку, вызывающий обработает
          reject(new Error(`SMTC PowerShell failed: ${stderr || err.message}`));
          return;
        }
        resolve(stdout.trim());
      },
    );
  });
}

/** Обёртка с таймаутом — как run_async(coro, timeout=10) в оригинале */
export async function getPlaybackInfoWithTimeout(sessionFilter: string = 'auto', timeoutMs = 10000): Promise<MediaPlaybackInfo | null> {
  const timer = new Promise<null>((resolve) => {
    setTimeout(() => resolve(null), timeoutMs);
  });
  return Promise.race([getPlaybackInfo(sessionFilter), timer]);
}

/** Может ли модуль работать (Windows только) */
export function isSupported(): boolean {
  return process.platform === 'win32';
}