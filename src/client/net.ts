import type { ClientMessage, ServerMessage } from '../shared/types';

type StatusHandler = (status: 'connecting' | 'online' | 'offline') => void;
type MessageHandler = (message: ServerMessage) => void;

export class Net {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private manualClose = false;
  private connectionId = 0;
  private name = 'Странник';
  private profileLevel = 1;
  playerId = '';
  token = (() => {
    try {
      const legacy = localStorage.getItem('autoflow.token');
      const current = localStorage.getItem('afterchess.token');
      if (current === null && legacy !== null) localStorage.setItem('afterchess.token', legacy);
      return localStorage.getItem('afterchess.token') ?? '';
    } catch {
      return '';
    }
  })();
  onStatus: StatusHandler = () => {};
  onMessage: MessageHandler = () => {};

  connect(name: string, profileLevel?: number): void {
    this.name = name;
    if (typeof profileLevel === 'number' && profileLevel > 0) this.profileLevel = Math.floor(profileLevel);
    this.manualClose = false;
    this.open();
  }

  private open(): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) return;
    const connectionId = ++this.connectionId;
    this.onStatus('connecting');
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const socket = new WebSocket(`${protocol}//${location.host}/ws`);
    this.ws = socket;
    socket.addEventListener('open', () => {
      if (connectionId !== this.connectionId || this.ws !== socket) return;
      this.onStatus('online');
      this.send({ type: 'auth', name: this.name, token: this.token || undefined, profileLevel: this.profileLevel });
    });
    socket.addEventListener('message', (event) => {
      if (connectionId !== this.connectionId || this.ws !== socket) return;
      let message: ServerMessage;
      try {
        message = JSON.parse(event.data as string) as ServerMessage;
      } catch {
        return;
      }
      if (message.type === 'auth') {
        this.playerId = message.playerId;
        this.token = message.token;
        localStorage.setItem('afterchess.token', message.token);
      }
      this.onMessage(message);
    });
    socket.addEventListener('close', () => {
      if (connectionId !== this.connectionId) return;
      this.ws = null;
      this.onStatus('offline');
      if (!this.manualClose) {
        if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
        this.reconnectTimer = window.setTimeout(() => {
          this.reconnectTimer = null;
          this.open();
        }, 2200);
      }
    });
    socket.addEventListener('error', () => {
      if (connectionId !== this.connectionId) return;
      socket.close();
    });
  }

  send(message: ClientMessage): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify(message));
  }

  setName(name: string): void {
    this.name = name;
  }

  setProfileLevel(level: number): void {
    if (!Number.isFinite(level) || level <= 0) return;
    this.profileLevel = Math.floor(level);
  }

  disconnect(): void {
    this.manualClose = true;
    this.connectionId++;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    const socket = this.ws;
    this.ws = null;
    socket?.close();
    this.onStatus('offline');
  }

  /** Ends the remembered server session without scheduling a reconnect. */
  resetIdentity(): void {
    this.disconnect();
    this.token = '';
    this.playerId = '';
    this.name = 'Странник';
    this.profileLevel = 1;
    try {
      localStorage.removeItem('afterchess.token');
      localStorage.removeItem('autoflow.token');
    } catch {
      // Ignore storage access errors.
    }
  }
}
