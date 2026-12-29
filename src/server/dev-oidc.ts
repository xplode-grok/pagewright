import { generateKeyPair, exportJWK, SignJWT, type CryptoKey } from "jose";
import type { Context, Hono } from "hono";
import { randomId } from "./crypto.js";

export const DEV_USERS = [
  { subject: "editor", name: "Maya Chen", email: "maya.chen@localhost.test" },
  { subject: "reviewer", name: "Jonah Ellis", email: "jonah.ellis@localhost.test" },
] as const;

interface AuthCode {
  subject: string;
  clientId: string;
  redirectUri: string;
  nonce: string;
  challenge: string;
  expiresAt: number;
}

export async function mountDevOidc(
  app: Hono,
  issuer: string,
  clientId: string,
  clientSecret: string,
  publicUrl: string,
) {
  const expectedRedirect = `${publicUrl.replace(/\/$/, "")}/auth/callback`;
  const { privateKey, publicKey } = await generateKeyPair("RS256");
  const jwk = await exportJWK(publicKey);
  jwk.kid = "dev-1";
  jwk.alg = "RS256";
  jwk.use = "sig";
  const codes = new Map<string, AuthCode>();

  app.get("/dev-oidc/.well-known/openid-configuration", (c) =>
    c.json({
      issuer,
      authorization_endpoint: `${issuer}/authorize`,
      token_endpoint: `${issuer}/token`,
      jwks_uri: `${issuer}/jwks`,
      userinfo_endpoint: `${issuer}/userinfo`,
      response_types_supported: ["code"],
      subject_types_supported: ["public"],
      id_token_signing_alg_values_supported: ["RS256"],
      code_challenge_methods_supported: ["S256"],
      grant_types_supported: ["authorization_code"],
      token_endpoint_auth_methods_supported: ["client_secret_post", "client_secret_basic"],
      scopes_supported: ["openid", "profile", "email"],
    }),
  );

  app.get("/dev-oidc/jwks", (c) => c.json({ keys: [jwk] }));

  app.get("/dev-oidc/authorize", (c) => {
    const url = new URL(c.req.url);
    const params = url.searchParams;
    if (params.get("client_id") !== clientId) return c.text("Unknown client", 400);
    if (params.get("response_type") !== "code") return c.text("Unsupported response type", 400);
    if (params.get("redirect_uri") !== expectedRedirect) return c.text("Invalid redirect URI", 400);
    if (params.get("code_challenge_method") !== "S256" || !params.get("code_challenge")) {
      return c.text("PKCE S256 is required", 400);
    }
    const hidden = ["client_id", "redirect_uri", "state", "nonce", "code_challenge", "scope"]
      .map((key) => `<input type="hidden" name="${key}" value="${escapeHtml(params.get(key) || "")}">`)
      .join("");
    const buttons = DEV_USERS.map(
      (user) =>
        `<button type="submit" name="subject" value="${user.subject}">Continue as ${escapeHtml(user.name)}</button>`,
    ).join("");
    return c.html(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Pagewright local sign-in</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #d9e4ea; color: #1c1915; font: 16px/1.5 "Segoe UI", sans-serif; }
  main { width: min(28rem, calc(100% - 32px)); padding: 24px; border-radius: 24px; background: rgba(255,255,255,0.62); border: 1px solid rgba(255,255,255,0.8); box-shadow: 0 18px 40px rgba(28,40,52,0.16); }
  h1 { font-size: 2rem; margin: 0 0 8px; }
  p { color: #5c564e; }
  button { display: block; width: 100%; margin: 8px 0; min-height: 44px; border: 0; border-radius: 999px; background: #0f6e6b; color: white; font-weight: 700; }
</style></head>
<body><main>
  <p>LOCAL DEVELOPMENT PROVIDER</p>
  <h1>Choose a test user</h1>
  <p>This provider is off unless PAGEWRIGHT_DEV_OIDC=1. It is refused in production.</p>
  <form method="post" action="/dev-oidc/authorize">${hidden}${buttons}</form>
</main></body></html>`);
  });

  app.post("/dev-oidc/authorize", async (c) => {
    const body = await c.req.parseBody();
    const subject = String(body.subject || "");
    const user = DEV_USERS.find((item) => item.subject === subject);
    if (!user) return c.text("Unknown user", 400);
    if (String(body.client_id) !== clientId) return c.text("Unknown client", 400);
    const redirectUri = String(body.redirect_uri || "");
    if (redirectUri !== expectedRedirect) return c.text("Invalid redirect URI", 400);
    if (!String(body.code_challenge || "")) return c.text("PKCE S256 is required", 400);
    const code = randomId("code");
    codes.set(code, {
      subject,
      clientId,
      redirectUri,
      nonce: String(body.nonce || ""),
      challenge: String(body.code_challenge || ""),
      expiresAt: Date.now() + 5 * 60_000,
    });
    const next = new URL(expectedRedirect);
    next.searchParams.set("code", code);
    next.searchParams.set("state", String(body.state || ""));
    return c.redirect(next.toString());
  });

  app.post("/dev-oidc/token", async (c) => {
    const body = await c.req.parseBody();
    const auth = c.req.header("authorization");
    let id = String(body.client_id || "");
    let secret = String(body.client_secret || "");
    if (auth?.startsWith("Basic ")) {
      const decoded = Buffer.from(auth.slice(6), "base64").toString("utf8");
      const idx = decoded.indexOf(":");
      id = decodeURIComponent(decoded.slice(0, idx));
      secret = decodeURIComponent(decoded.slice(idx + 1));
    }
    if (id !== clientId || secret !== clientSecret) return c.json({ error: "invalid_client" }, 401);
    const code = String(body.code || "");
    const pending = codes.get(code);
    codes.delete(code);
    if (!pending || pending.expiresAt < Date.now()) return c.json({ error: "invalid_grant" }, 400);
    if (String(body.redirect_uri || "") !== pending.redirectUri) return c.json({ error: "invalid_grant" }, 400);
    const verifier = String(body.code_verifier || "");
    const digest = await sha256Base64Url(verifier);
    if (digest !== pending.challenge) return c.json({ error: "invalid_grant" }, 400);

    const user = DEV_USERS.find((item) => item.subject === pending.subject)!;
    const idToken = await new SignJWT({
      nonce: pending.nonce,
      name: user.name,
      email: user.email,
      email_verified: true,
    })
      .setProtectedHeader({ alg: "RS256", kid: "dev-1" })
      .setIssuer(issuer)
      .setAudience(clientId)
      .setSubject(user.subject)
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(privateKey as CryptoKey);

    return c.json({
      token_type: "Bearer",
      expires_in: 300,
      access_token: randomId("access"),
      id_token: idToken,
    });
  });

  app.get("/dev-oidc/userinfo", (c: Context) => c.json({ error: "not_used" }, 400));
}

async function sha256Base64Url(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Buffer.from(digest).toString("base64url");
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
