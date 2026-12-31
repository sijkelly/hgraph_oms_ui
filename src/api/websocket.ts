/**
 * WebSocket connection manager with auto-reconnect.
 */

import { ensureFreshToken, getAuthToken } from "./client";

/** Given each message's data, and `null` once the connection is gone and what was sent can be out of date. */
export type MessageHandler = (data: unknown) => void;

export class WebSocketManager {
  private ws: WebSocket | null = null;
  private handlers = new Map<string, Set<MessageHandler>>();
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectDelay = 2000;
  private opening: object | null = null;

  private url: string;

  constructor(url: string) {
    this.url = url;
  }

  connect(): void {
    if (this.ws || this.opening) return;
    const opening = {}; // tells this attempt from a later one, if it is disconnected meanwhile
    this.opening = opening;
    // The API closes the connection when its token expires, so reconnecting needs a new one
    ensureFreshToken().finally(() => {
      if (this.opening !== opening) return;
      this.opening = null;
      this.open();
    });
  }

  private open(): void {
    const wsUrl = this.url.startsWith("/")
      ? `${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}${this.url}`
      : this.url;

    // Browsers cannot set headers on a WebSocket, so the API takes the token as a subprotocol pair
    const token = getAuthToken();
    this.ws = token ? new WebSocket(wsUrl, ["bearer", token]) : new WebSocket(wsUrl);

    this.ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as { type: string; data: unknown };
        const listeners = this.handlers.get(msg.type);
        if (listeners) {
          for (const handler of listeners) {
            handler(msg.data);
          }
        }
      } catch {
        console.warn("WebSocket: invalid message", event.data);
      }
    };

    this.ws.onclose = () => {
      this.ws = null;
      this.forget();
      this.scheduleReconnect();
    };

    this.ws.onerror = () => {
      this.ws?.close();
    };
  }

  disconnect(): void {
    this.opening = null;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
      this.forget();
    }
  }

  on(type: string, handler: MessageHandler): () => void {
    if (!this.handlers.has(type)) {
      this.handlers.set(type, new Set());
    }
    this.handlers.get(type)!.add(handler);

    return () => {
      this.handlers.get(type)?.delete(handler);
    };
  }

  private forget(): void {
    for (const listeners of this.handlers.values()) {
      for (const handler of listeners) handler(null);
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, this.reconnectDelay);
  }
}

export const creditWs = new WebSocketManager("/ws/credit");
