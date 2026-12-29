import { createRoot } from "react-dom/client";
import type { ComponentType } from "react";

function reportSize() {
  const root = document.getElementById("root");
  const height = Math.ceil((root?.getBoundingClientRect().height ?? document.body.scrollHeight) + 36);
  window.parent.postMessage({ type: "pw-sandbox-size", height }, "*");
}

export function mountPage(App: ComponentType) {
  const root = document.getElementById("root");
  if (!root) throw new Error("Missing #root");
  createRoot(root).render(<App />);
  reportSize();
  const observer = new ResizeObserver(() => reportSize());
  observer.observe(document.documentElement);
  window.addEventListener("load", reportSize);
}
