'use strict';

// Тесты менеджера Discord RPC на фейковом клиенте: проверяют именно то, что нельзя
// проверить без живого Discord — автоматическое переподключение после разрыва и
// отсутствие зависаний при «мёртвом» транспорте.

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const { RpcManager } = require(path.join(__dirname, '..', 'dist', 'rpc.js'));

const PRESENCE = {
  type: 2,
  details: 'Гр. Полухутенко',
  state: 'Деревья',
  largeImageKey: 'cover',
  largeImageText: 'Возлюбленный',
};

class FakeClient {
  constructor(options = {}) {
    this.handlers = new Map();
    this.requests = [];
    this.destroyed = 0;
    this.loginCalls = 0;
    this.options = options;
    this.loggedIn = false;
  }

  on(event, handler) {
    const list = this.handlers.get(event) || [];
    list.push(handler);
    this.handlers.set(event, list);
  }

  emit(event, ...args) {
    for (const handler of this.handlers.get(event) || []) handler(...args);
  }

  login(options) {
    this.loginCalls += 1;
    this.loginOptions = options;
    if (this.options.loginHangs) return new Promise(() => {});
    return new Promise((resolve) => {
      setTimeout(() => {
        this.loggedIn = true;
        resolve('ready');
      }, this.options.loginDelayMs || 0);
    });
  }

  request(method, args) {
    this.requests.push([method, args]);
    if (this.options.requestHangs) return new Promise(() => {});
    return Promise.resolve('ok');
  }

  destroy() {
    this.destroyed += 1;
    if (this.options.destroyHangs) return new Promise(() => {});
    return Promise.resolve();
  }
}

function makeFactory(options = {}) {
  const clients = [];
  const factory = () => {
    const client = new FakeClient(options);
    clients.push(client);
    return client;
  };
  factory.clients = clients;
  return factory;
}

async function waitFor(predicate, timeoutMs = 3000) {
  const started = Date.now();
  while (!predicate()) {
    if (Date.now() - started > timeoutMs) throw new Error('waitFor timeout');
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

test('RpcManager: presence до старта отправляется после подключения', async () => {
  const factory = makeFactory();
  const manager = new RpcManager(factory);

  assert.equal(await manager.setPresence(PRESENCE), true);
  manager.start('123456789012345678');

  await waitFor(() => manager.connected);
  assert.equal(factory.clients[0].loginOptions.clientId, '123456789012345678');
  await waitFor(() => factory.clients[0].requests.some(([method]) => method === 'SET_ACTIVITY'));

  await manager.stop();
  assert.equal(manager.connected, false);
});

test('RpcManager: переподключается после потери связи без ручного вмешательства', async () => {
  const factory = makeFactory();
  const manager = new RpcManager(factory);
  const states = [];
  manager.onStatus((value) => states.push(value));

  manager.start();
  await waitFor(() => manager.connected);
  assert.equal(factory.clients.length, 1);
  assert.equal(await manager.setPresence(PRESENCE), true);

  factory.clients[0].emit('disconnected');
  await waitFor(() => factory.clients.length === 2 && manager.connected);

  await waitFor(() => factory.clients[1].requests.some(([method]) => method === 'SET_ACTIVITY'));
  assert.equal(states.includes(false), true);
  assert.equal(states[states.length - 1], true);

  await manager.stop();
});

test('RpcManager: зависший destroy не блокирует переподключение и остановку', async () => {
  const factory = makeFactory({ destroyHangs: true });
  const manager = new RpcManager(factory);

  manager.start();
  await waitFor(() => manager.connected);

  factory.clients[0].emit('close');
  await waitFor(() => factory.clients.length === 2 && manager.connected);

  const started = Date.now();
  await manager.stop();
  assert.ok(Date.now() - started < 2500, 'stop() не должен ждать зависший destroy');
  assert.equal(manager.connected, false);
});

test('RpcManager: ошибка запроса переводит менеджер в переподключение', async () => {
  const factory = makeFactory();
  const manager = new RpcManager(factory);

  manager.start();
  await waitFor(() => manager.connected);

  const broken = factory.clients[0];
  broken.request = () => Promise.reject(new Error('ipc broken'));
  const applied = await manager.setPresence(PRESENCE);
  assert.equal(applied, false);

  await waitFor(() => factory.clients.length === 2 && manager.connected);
  await manager.stop();
});

test('RpcManager: stop() во время логина завершается быстро и не запускает новый цикл', async () => {
  const factory = makeFactory({ loginDelayMs: 200 });
  const manager = new RpcManager(factory);

  manager.start();
  await waitFor(() => factory.clients.length === 1);

  const started = Date.now();
  await manager.stop();
  assert.ok(Date.now() - started < 1500, 'stop() не должен ждать полный login timeout');

  await new Promise((resolve) => setTimeout(resolve, 400));
  assert.equal(manager.connected, false);
  assert.equal(factory.clients.length, 1);
  assert.equal(factory.clients[0].destroyed > 0, true);
});
