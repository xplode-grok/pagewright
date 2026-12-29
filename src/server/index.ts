import { serve } from "@hono/node-server";
import { loadConfig } from "./config.js";
import { openDb } from "./db.js";
import { createApp } from "./app.js";

const config = loadConfig();
const db = openDb(config.dataDir);
const app = await createApp(config, db);

serve({ fetch: app.fetch, port: config.port, hostname: config.bindHost }, (info) => {
  console.log(`Pagewright listening on ${config.bindHost}:${info.port} (public URL ${config.publicUrl})`);
  if (config.devOidc) console.log("Local development OIDC provider is enabled.");
});
