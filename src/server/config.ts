import { randomBytes } from "node:crypto";
import path from "node:path";

export interface Config {
  port: number;
  bindHost: string;
  publicUrl: string;
  dataDir: string;
  secret: string;
  oidcIssuer: string | null;
  oidcClientId: string | null;
  oidcClientSecret: string | null;
  adminIssuer: string | null;
  adminSubject: string | null;
  sandboxOrigin: string | null;
  allowedEmailDomains: string[];
  devOidc: boolean;
  production: boolean;
  projectRoot: string;
}

const PLACEHOLDER_SECRETS = new Set([
  "replace-with-a-long-random-secret",
  "local-dev-only-not-for-production",
  "changeme",
  "secret",
  "password",
]);

function requiredInProduction(production: boolean, name: string, value: string | undefined): string | null {
  if (value && value.trim()) return value.trim();
  if (production) throw new Error(`${name} is required when NODE_ENV=production`);
  return null;
}

export function isLoopbackHost(host: string): boolean {
  const value = host.replace(/^\[|\]$/g, "").toLowerCase();
  return value === "127.0.0.1" || value === "localhost" || value === "::1" || value === "0:0:0:0:0:0:0:1";
}

export function isLoopbackUrl(value: string): boolean {
  try {
    return isLoopbackHost(new URL(value).hostname);
  } catch {
    return false;
  }
}

function assertHttps(production: boolean, name: string, value: string | null) {
  if (!production || !value) return;
  if (!value.startsWith("https://")) {
    throw new Error(`${name} must be an https URL when NODE_ENV=production`);
  }
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const production = env.NODE_ENV === "production";
  const devOidc = env.PAGEWRIGHT_DEV_OIDC === "1";
  if (production && devOidc) {
    throw new Error("PAGEWRIGHT_DEV_OIDC cannot be enabled when NODE_ENV=production");
  }

  const publicUrl = (env.PAGEWRIGHT_PUBLIC_URL || "http://127.0.0.1:8787").replace(/\/$/, "");
  const bindHost = (env.PAGEWRIGHT_BIND || "127.0.0.1").trim() || "127.0.0.1";
  const dataDir = path.resolve(env.PAGEWRIGHT_DATA_DIR || "./data");
  const secret = env.PAGEWRIGHT_SECRET || (production ? "" : randomBytes(32).toString("hex"));
  if (!secret) throw new Error("PAGEWRIGHT_SECRET is required when NODE_ENV=production");
  if (production) {
    if (secret.length < 32) throw new Error("PAGEWRIGHT_SECRET must be at least 32 characters in production");
    if (PLACEHOLDER_SECRETS.has(secret)) throw new Error("PAGEWRIGHT_SECRET cannot be a documented placeholder");
  }

  if (devOidc && !isLoopbackUrl(publicUrl)) {
    throw new Error("PAGEWRIGHT_DEV_OIDC is allowed only when PAGEWRIGHT_PUBLIC_URL is a loopback address");
  }
  if (devOidc && !isLoopbackHost(bindHost) && !isLoopbackUrl(publicUrl)) {
    throw new Error("PAGEWRIGHT_DEV_OIDC is allowed only on loopback");
  }

  const oidcIssuer = devOidc
    ? `${publicUrl}/dev-oidc`
    : requiredInProduction(production, "PAGEWRIGHT_OIDC_ISSUER", env.PAGEWRIGHT_OIDC_ISSUER) ||
      env.PAGEWRIGHT_OIDC_ISSUER ||
      null;
  const oidcClientId = devOidc
    ? "pagewright-dev"
    : requiredInProduction(production, "PAGEWRIGHT_OIDC_CLIENT_ID", env.PAGEWRIGHT_OIDC_CLIENT_ID) ||
      env.PAGEWRIGHT_OIDC_CLIENT_ID ||
      null;
  const oidcClientSecret = devOidc
    ? "pagewright-dev-local"
    : requiredInProduction(production, "PAGEWRIGHT_OIDC_CLIENT_SECRET", env.PAGEWRIGHT_OIDC_CLIENT_SECRET) ||
      env.PAGEWRIGHT_OIDC_CLIENT_SECRET ||
      null;

  if (!devOidc && (!oidcIssuer || !oidcClientId || !oidcClientSecret) && production) {
    throw new Error("OIDC issuer, client id, and client secret are required in production");
  }

  assertHttps(production, "PAGEWRIGHT_PUBLIC_URL", publicUrl);
  if (!devOidc) assertHttps(production, "PAGEWRIGHT_OIDC_ISSUER", oidcIssuer);
  const sandboxOrigin = env.PAGEWRIGHT_SANDBOX_ORIGIN ? env.PAGEWRIGHT_SANDBOX_ORIGIN.replace(/\/$/, "") : null;
  assertHttps(production, "PAGEWRIGHT_SANDBOX_ORIGIN", sandboxOrigin);

  return {
    port: Number(env.PORT || 8787),
    bindHost,
    publicUrl,
    dataDir,
    secret,
    oidcIssuer,
    oidcClientId,
    oidcClientSecret,
    adminIssuer: env.PAGEWRIGHT_ADMIN_ISSUER || (devOidc ? `${publicUrl}/dev-oidc` : null),
    adminSubject: env.PAGEWRIGHT_ADMIN_SUBJECT || (devOidc ? "reviewer" : null),
    sandboxOrigin,
    allowedEmailDomains: (env.PAGEWRIGHT_ALLOWED_EMAIL_DOMAINS || "")
      .split(",")
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean),
    devOidc,
    production,
    projectRoot: path.resolve(env.PAGEWRIGHT_ROOT || process.cwd()),
  };
}
