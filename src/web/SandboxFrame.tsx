import { useEffect, useRef, useState } from "react";
import type { AppBackend } from "./backend";

export function SandboxFrame({
  backend,
  versionId,
  pageId,
  title,
  frameSrc,
  frameDoc,
  allowExternal = false,
}: {
  backend: AppBackend;
  versionId?: string;
  pageId?: string;
  title: string;
  frameSrc?: string;
  frameDoc?: string;
  allowExternal?: boolean;
}) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [url, setUrl] = useState<string | null>(frameSrc ?? null);
  const [probe, setProbe] = useState("sandbox pending");
  const [confirmUrl, setConfirmUrl] = useState<string | null>(null);
  const [height, setHeight] = useState(420);
  const [halted, setHalted] = useState(false);
  const pendingNav = useRef<{ port: MessagePort; id: number } | null>(null);
  const bootCount = useRef(0);
  const loadCount = useRef(0);
  const portRef = useRef<MessagePort | null>(null);
  const frameKey = `${versionId ?? ""}:${frameSrc ?? ""}:${frameDoc ? "doc" : ""}`;

  useEffect(() => {
    bootCount.current = 0;
    loadCount.current = 0;
    setHalted(false);
    setConfirmUrl(null);
    pendingNav.current = null;
    portRef.current?.close();
    portRef.current = null;
  }, [frameKey]);

  useEffect(() => {
    let cancelled = false;
    if (frameDoc) {
      setUrl(null);
      return;
    }
    if (frameSrc) {
      setUrl(frameSrc);
      return;
    }
    if (!versionId) return;
    void backend.frameUrl(versionId).then((next) => {
      if (!cancelled) setUrl(next);
    });
    return () => {
      cancelled = true;
    };
  }, [backend, versionId, frameSrc, frameDoc]);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame || halted || (!url && !frameDoc)) return;

    const tearDown = () => {
      portRef.current?.close();
      portRef.current = null;
      pendingNav.current = null;
      setConfirmUrl(null);
      setHalted(true);
      setProbe("sandbox stopped after a second load");
    };

    const onMessage = (event: MessageEvent) => {
      if (event.source !== frame.contentWindow) return;
      const data = event.data as { type?: string; height?: number };
      if (data?.type === "pw-sandbox-size" && typeof data.height === "number") {
        setHeight(Math.max(280, Math.min(2400, data.height + 8)));
        return;
      }
      if (data?.type !== "pw-sandbox-boot") return;
      if (bootCount.current >= 1) {
        tearDown();
        return;
      }
      bootCount.current += 1;
      const channel = new MessageChannel();
      portRef.current = channel.port1;
      channel.port1.onmessage = async (portEvent: MessageEvent) => {
        const msg = portEvent.data as { id: number; op: string; key?: string; value?: unknown; url?: string };
        try {
          if (msg.op === "kv.get" || msg.op === "kv.set") {
            if (!pageId) throw new Error("Storage is unavailable in preview");
            const value = await backend.kv(pageId, msg.op === "kv.get" ? "get" : "set", msg.key || "", msg.value);
            channel.port1.postMessage({ id: msg.id, ok: true, value });
            return;
          }
          if (msg.op === "nav.external") {
            if (!allowExternal) throw new Error("External navigation is not granted for this page");
            const target = String(msg.url || "");
            let parsed: URL;
            try {
              parsed = new URL(target);
            } catch {
              throw new Error("Invalid URL");
            }
            if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw new Error("Only http(s) links can be opened");
            pendingNav.current = { port: channel.port1, id: msg.id };
            setConfirmUrl(parsed.href);
            return;
          }
          throw new Error("Unknown bridge operation");
        } catch (error) {
          channel.port1.postMessage({ id: msg.id, ok: false, error: error instanceof Error ? error.message : "Denied" });
        }
      };
      frame.contentWindow?.postMessage({ type: "pw-bridge" }, "*", [channel.port2]);
      try {
        void frame.contentWindow?.document;
        setProbe("parent DOM reachable");
      } catch {
        setProbe("origin opaque · parent DOM blocked");
      }
    };

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [backend, pageId, url, frameDoc, halted, allowExternal, frameKey]);

  return (
    <div className="sandbox-shell">
      <div className="sandbox-bar">
        <span>Sandboxed page</span>
        <span className="mono">{title}</span>
        <span className="mono muted">{probe}</span>
      </div>
      {halted ? (
        <p className="sandbox-halted">This preview stopped because the sandboxed page loaded again.</p>
      ) : url || frameDoc ? (
        <iframe
          key={frameKey}
          ref={frameRef}
          title={`Sandboxed preview of ${title}`}
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          src={frameDoc ? undefined : url ?? undefined}
          srcDoc={frameDoc}
          style={{ height }}
          onLoad={() => {
            loadCount.current += 1;
            if (loadCount.current > 1) {
              portRef.current?.close();
              portRef.current = null;
              pendingNav.current = null;
              setConfirmUrl(null);
              setHalted(true);
              setProbe("sandbox stopped after a second load");
            }
          }}
        />
      ) : (
        <p className="muted">Loading sandbox…</p>
      )}
      {confirmUrl ? (
        <div className="modal glass" role="dialog" aria-modal="true" aria-labelledby="leave-title">
          <h2 id="leave-title">Open external link?</h2>
          <p>The page wants to open this address. Pagewright shows the real destination.</p>
          <p className="mono">{confirmUrl}</p>
          <div className="row">
            <button
              className="btn btn-primary"
              onClick={() => {
                window.open(confirmUrl, "_blank", "noopener,noreferrer");
                pendingNav.current?.port.postMessage({ id: pendingNav.current.id, ok: true });
                pendingNav.current = null;
                setConfirmUrl(null);
              }}
            >
              Open link
            </button>
            <button
              className="btn"
              onClick={() => {
                pendingNav.current?.port.postMessage({ id: pendingNav.current.id, ok: false, error: "Cancelled" });
                pendingNav.current = null;
                setConfirmUrl(null);
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
