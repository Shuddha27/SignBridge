export function getWsUrl(path: string): string {
  const wsBase = (import.meta as any).env?.VITE_WS_URL;
  if (wsBase) return `${wsBase}${path}`;
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}${path}`;
}

export class ReconnectingSocket<TMessage> {
  private ws: WebSocket | null = null;
  private closedByUser = false;
  private url: string;
  private onMessage: (msg: TMessage) => void;
  private onStatus?: (connected: boolean) => void;

  constructor(
    path: string,
    onMessage: (msg: TMessage) => void,
    onStatus?: (connected: boolean) => void
  ) {
    this.url = getWsUrl(path);
    this.onMessage = onMessage;
    this.onStatus = onStatus;
    this.connect();
  }

  private connect(): void {
    if (this.closedByUser) return;
    this.ws = new WebSocket(this.url);
    this.ws.onopen = () => this.onStatus?.(true);
    this.ws.onclose = () => {
      this.onStatus?.(false);
      if (!this.closedByUser) {
        window.setTimeout(() => this.connect(), 1500);
      }
    };
    this.ws.onerror = () => this.onStatus?.(false);
    this.ws.onmessage = (ev) => {
      try {
        const parsed = JSON.parse(ev.data) as TMessage;
        this.onMessage(parsed);
      } catch {
        // Ignore malformed frames
      }
    };
  }

  send(payload: Record<string, unknown>): boolean {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }

  close(): void {
    this.closedByUser = true;
    this.ws?.close();
    this.ws = null;
  }
}
