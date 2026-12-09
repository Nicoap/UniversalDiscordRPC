'use strict';

// Юнит-тесты чистых функций через встроенный node:test — без jest/mocha и без
// дополнительных рантайм-зависимостей. Гоняются на СКОМПИЛИРОВАННОМ dist/ (npm run build
// перед запуском, см. package.json → "test"), поэтому проверяют именно то, что реально
// попадёт в собранное приложение.

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const { trimChars, truncateString, singleChar, formatDuration, trackLabel, formatImageURL } =
  require(path.join(__dirname, '..', 'dist', 'yandexMusic.js'));
const { clientIdFor } = require(path.join(__dirname, '..', 'dist', 'rpc.js'));
const { DISCORD_CLIENT_IDS } = require(path.join(__dirname, '..', 'dist', 'config.js'));

// ── trimChars (порт TrimString из WinYandexMusicRPC) ────────────────────
test('trimChars: строка короче лимита не меняется', () => {
  assert.equal(trimChars('hello', 10), 'hello');
});

test('trimChars: строка ровно на границе лимита не меняется', () => {
  assert.equal(trimChars('abcde', 5), 'abcde');
});

test('trimChars: строка длиннее лимита обрезается и получает многоточие', () => {
  assert.equal(trimChars('abcdefghij', 5), 'abcde...');
});

// ── truncateString (обрезка по БАЙТАМ UTF-8, не по символам — важно для кириллицы) ──
test('truncateString: ASCII-строка в пределах лимита байт не меняется', () => {
  assert.equal(truncateString('hello', 32), 'hello');
});

test('truncateString: обрезает кириллицу по байтам, а не по символам', () => {
  // 'ё' — 2 байта в UTF-8; при лимите 6 байт влезает ровно 3 символа (6 байт), 4-й уже не влезает
  const result = truncateString('ёёёё', 6);
  assert.equal(result, 'ёёё');
  assert.ok(Buffer.byteLength(result, 'utf8') <= 6);
});

// ── singleChar (порт single_char) ───────────────────────────────────────
test('singleChar: одиночный символ оборачивается в кавычки', () => {
  assert.equal(singleChar('x'), '"x"');
});

test('singleChar: строка из нескольких символов не меняется', () => {
  assert.equal(singleChar('xy'), 'xy');
});

// ── formatDuration (мс → m:ss) ───────────────────────────────────────────
test('formatDuration: секунды дополняются нулём слева', () => {
  assert.equal(formatDuration(9_000), '0:09');
});

test('formatDuration: минуты и секунды считаются корректно', () => {
  assert.equal(formatDuration(65_000), '1:05');
});

test('formatDuration: минуты могут быть многоразрядными', () => {
  assert.equal(formatDuration(3_661_000), '61:01');
});

// ── trackLabel (ключ дедупликации текущего трека) ───────────────────────
test('trackLabel: собирает "исполнитель - трек"', () => {
  assert.equal(trackLabel(['Artist'], 'Song'), 'Artist - Song');
});

test('trackLabel: несколько исполнителей соединяются запятой', () => {
  assert.equal(trackLabel(['A', 'B'], 'Song'), 'A, B - Song');
});

// ── formatImageURL (нормализация обложки Яндекс.Музыки) ─────────────────
test('formatImageURL: пустая строка возвращает пустую строку', () => {
  assert.equal(formatImageURL(''), '');
});

test('formatImageURL: полный URL без плейсхолдера размера не трогается', () => {
  const url = 'https://avatars.yandex.net/get-music-content/123/abc.a.400x400';
  assert.equal(formatImageURL(url), url);
});

test('formatImageURL: плейсхолдер %% заменяется на 400x400 и добавляется https', () => {
  const result = formatImageURL('avatars.yandex.net/get-music-content/123/abc.a.100x100%%');
  assert.equal(result.startsWith('https://'), true);
  assert.equal(result.endsWith('400x400'), true);
  assert.equal(result.includes('%'), false);
});

// ── clientIdFor (выбор Discord Application ID по языку) ──
test('clientIdFor: английский язык даёт отдельное приложение', () => {
  assert.equal(clientIdFor('en'), DISCORD_CLIENT_IDS.EN);
});

test('clientIdFor: русский язык использует приложение без склонения', () => {
  assert.equal(clientIdFor('ru'), DISCORD_CLIENT_IDS.RU_DECLINED);
});

test('clientIdFor: русский и английский языки дают разные ID', () => {
  assert.notEqual(clientIdFor('ru'), clientIdFor('en'));
});
