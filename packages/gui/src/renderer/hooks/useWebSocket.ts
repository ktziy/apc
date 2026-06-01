// ============================================================
// @apc/gui — useWebSocket hook
// 管理 WebSocket 连接 + 消息收发
// ============================================================

import { useState, useEffect, useRef, useCallback } from "react";

export interface ServerEvent {
  type: string;
  payload: Record<string, unknown>;
  requestId?: string;
}

export function useWebSocket(url: string) {
  const wsRef = useRef<WebSocket | null>(null);
  const [connected, setConnected] = useState(false);
  const [events, setEvents] = useState<ServerEvent[]>([]);
  const reqIdRef = useRef(0);

  useEffect(() => {
    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onopen = () => setConnected(true);
    ws.onclose = () => setConnected(false);

    ws.onmessage = (raw) => {
      try {
        const event: ServerEvent = JSON.parse(raw.data as string);
        setEvents((prev) => [...prev, event]);
      } catch {
        // skip malformed
      }
    };

    return () => ws.close();
  }, [url]);

  const send = useCallback(
    (type: string, payload: Record<string, unknown> = {}) => {
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
      const requestId = String(++reqIdRef.current);
      wsRef.current.send(JSON.stringify({ type, payload, requestId }));
    },
    [],
  );

  /** 清空事件列表 */
  const clearEvents = useCallback(() => setEvents([]), []);

  return { connected, events, send, clearEvents };
}
