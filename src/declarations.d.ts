// Типы для discord-rpc (пакет не поставляет .d.ts; module.exports = { Client, register })

declare module 'discord-rpc' {
  interface RPCClientOptions {
    transport: 'ipc' | 'websocket';
  }

  interface LoginOptions {
    clientId: string;
    clientSecret?: string;
    scopes?: string[];
    redirectUri?: string;
    accessToken?: string;
    rpcToken?: string;
    tokenEndpoint?: string;
  }

  type Presence = Record<string, any>;

  class Client {
    constructor(options: RPCClientOptions);
    user: { username: string; id: string } | null;
    connect(): Promise<void>;
    login(options: LoginOptions): Promise<Client>;
    /** Низкоуровневый RPC-запрос: request('SET_ACTIVITY', { pid, activity }) — см. src/client.js:156 */
    request(cmd: string, args: Record<string, unknown>): Promise<any>;
    setActivity(presence: Presence): Promise<Presence>;
    clearActivity(): Promise<void>;
    destroy(): Promise<void>;
    on(event: string, listener: (arg?: any) => void): this;
    removeListener(event: string, listener: (arg?: any) => void): this;
  }

  export { Client, RPCClientOptions, LoginOptions, Presence };
}