type Pending = {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
};

let port: MessagePort | null = null;
let nextId = 1;
const pending = new Map<number, Pending>();
const readyWaiters: Array<() => void> = [];

function onPortMessage(event: MessageEvent) {
  const data = event.data as { id?: number; ok?: boolean; value?: unknown; error?: string };
  if (!data || typeof data.id !== "number") return;
  const waiter = pending.get(data.id);
  if (!waiter) return;
  pending.delete(data.id);
  if (data.ok) waiter.resolve(data.value);
  else waiter.reject(new Error(data.error || "Bridge call failed"));
}

export function attachBridgePort(next: MessagePort) {
  port = next;
  port.onmessage = onPortMessage;
  for (const waiter of readyWaiters) waiter();
  readyWaiters.length = 0;
}

export function whenBridgeReady(): Promise<void> {
  if (port) return Promise.resolve();
  return new Promise((resolve) => readyWaiters.push(resolve));
}

export function bridgeCall(op: string, payload: Record<string, unknown> = {}): Promise<unknown> {
  if (!port) return Promise.reject(new Error("Page bridge is not ready"));
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    port!.postMessage({ id, op, ...payload });
  });
}

declare global {
  interface Window {
    __pwAttachBridge?: (port: MessagePort) => void;
  }
}

if (typeof window !== "undefined") {
  window.__pwAttachBridge = attachBridgePort;
  window.addEventListener("message", (event: MessageEvent) => {
    if (event.source !== window.parent) return;
    const data = event.data as { type?: string } | null;
    if (!data || data.type !== "pw-bridge") return;
    const transferred = event.ports[0];
    if (!transferred) return;
    attachBridgePort(transferred);
  });
}
