// Cliente do servidor LAN offline + bridge de realtime unificada.
// Se VITE_LAN_SERVER_URL estiver definida, todas as chamadas vão para o servidor
// local da clínica (HTTP + WebSocket). Caso contrário, segue tudo pela Lovable Cloud.
import { supabase } from "@/integrations/supabase/client";

export const LAN_URL =
  (import.meta.env.VITE_LAN_SERVER_URL as string | undefined)?.replace(/\/+$/, "") || "";

export const isLan = () => Boolean(LAN_URL);

export async function lanFetch<T>(
  path: string,
  init?: { method?: string; body?: unknown },
): Promise<T> {
  const res = await fetch(`${LAN_URL}${path}`, {
    method: init?.method ?? "GET",
    headers: init?.body ? { "Content-Type": "application/json" } : undefined,
    body: init?.body ? JSON.stringify(init.body) : undefined,
  });
  if (!res.ok) throw new Error(`LAN ${res.status}: ${await res.text()}`);
  return res.json() as Promise<T>;
}

// ---------- Realtime unificado ----------
// Em LAN: 1 WebSocket compartilhado; cada subscriber filtra por `topics`.
// Na cloud: cria um canal Supabase por subscriber, escutando as tabelas pedidas.

type Topic = "tickets" | "panel";
type Listener = (topic: Topic) => void;

let ws: WebSocket | null = null;
let wsReconnectTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<Listener>();

function ensureWs() {
  if (!isLan()) return;
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return;
  const url = LAN_URL.replace(/^http/, "ws") + "/ws";
  try {
    ws = new WebSocket(url);
  } catch (e) {
    console.error("[LAN] WS connect failed", e);
    scheduleReconnect();
    return;
  }
  ws.onmessage = (evt) => {
    try {
      const msg = JSON.parse(evt.data);
      if (msg.type === "tickets" || msg.type === "panel") {
        for (const fn of listeners) fn(msg.type);
      }
    } catch {
      /* ignore */
    }
  };
  ws.onclose = () => {
    ws = null;
    scheduleReconnect();
  };
  ws.onerror = () => {
    try { ws?.close(); } catch { /* ignore */ }
  };
}

function scheduleReconnect() {
  if (wsReconnectTimer || listeners.size === 0) return;
  wsReconnectTimer = setTimeout(() => {
    wsReconnectTimer = null;
    ensureWs();
  }, 2000);
}

/**
 * Subscreve a mudanças em "tickets" e/ou "panel".
 * Retorna função de unsubscribe.
 */
export function subscribeRealtime(
  topics: Topic[],
  onChange: () => void,
  channelName = "live",
): () => void {
  if (isLan()) {
    const fn: Listener = (t) => { if (topics.includes(t)) onChange(); };
    listeners.add(fn);
    ensureWs();
    return () => {
      listeners.delete(fn);
      if (listeners.size === 0 && ws) {
        try { ws.close(); } catch { /* ignore */ }
        ws = null;
      }
    };
  }

  // Cloud (Supabase)
  let ch = supabase.channel(channelName);
  const tableMap: Record<Topic, string> = { tickets: "tickets", panel: "panel_settings" };
  for (const t of topics) {
    ch = (ch as unknown as {
      on: (e: string, opts: unknown, cb: () => void) => typeof ch;
    }).on("postgres_changes", { event: "*", schema: "public", table: tableMap[t] }, onChange);
  }
  ch.subscribe();
  return () => {
    supabase.removeChannel(ch);
  };
}
