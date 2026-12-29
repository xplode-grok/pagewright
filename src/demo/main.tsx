import { createRoot } from "react-dom/client";
import { App } from "../web/App";
import { createDemoBackend } from "./memoryBackend";
import "../guidelines/tokens.css";
import "../web/styles.css";
import "./docs.css";

const backend = createDemoBackend();
await backend.ready;

createRoot(document.getElementById("root")!).render(
  <App backend={backend} demoSrcDoc={(versionId) => backend.srcDocFor(versionId)} />,
);
