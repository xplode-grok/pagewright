import type { AppBackend } from "./backend";

async function api<T>(path: string, init: RequestInit = {}, csrf?: string | null): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (csrf && init.method && init.method !== "GET") headers.set("X-CSRF-Token", csrf);
  const response = await fetch(path, { ...init, headers, credentials: "same-origin" });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error((data as { error?: string }).error || `Request failed (${response.status})`);
  return data as T;
}

export function createHttpBackend(): AppBackend {
  let csrf: string | null = null;

  return {
    kind: "server",
    async me() {
      const data = await api<{ user: AppBackend extends { me(): Promise<infer R> } ? R extends { user: infer U } ? U : never : never; csrf?: string; devOidc: boolean; oidcConfigured: boolean }>("/api/me");
      csrf = data.csrf ?? null;
      return { user: data.user as never, csrf, devOidc: data.devOidc, oidcConfigured: data.oidcConfigured };
    },
    loginUrl() {
      return "/auth/login";
    },
    async logout() {
      await api("/auth/logout", { method: "POST" }, csrf);
    },
    async spaces() {
      const data = await api<{ spaces: Array<{ id: string; name: string; slug: string; role: string | null }> }>("/api/spaces");
      return data.spaces;
    },
    async tree(spaceId) {
      const data = await api<{ pages: never[] }>(`/api/spaces/${spaceId}/tree`);
      return data.pages;
    },
    async page(pageId) {
      return api(`/api/pages/${pageId}`);
    },
    async history(pageId) {
      return api(`/api/pages/${pageId}/history`);
    },
    async reviews() {
      const data = await api<{ reviews: never[] }>("/api/reviews");
      return data.reviews;
    },
    async review(id) {
      const data = await api<{ version: never }>(`/api/reviews/${id}`);
      return data.version;
    },
    async approve(id) {
      await api(`/api/reviews/${id}/approve`, { method: "POST", body: "{}" }, csrf);
    },
    async reject(id, reason) {
      await api(`/api/reviews/${id}/reject`, { method: "POST", body: JSON.stringify({ reason }) }, csrf);
    },
    async rollback(pageId, versionId) {
      await api(`/api/pages/${pageId}/rollback`, { method: "POST", body: JSON.stringify({ versionId }) }, csrf);
    },
    async tokens() {
      const data = await api<{ tokens: never[] }>("/api/tokens");
      return data.tokens;
    },
    async mintToken(spaceId, name) {
      return api("/api/tokens", { method: "POST", body: JSON.stringify({ spaceId, name, days: 30 }) }, csrf);
    },
    async revokeToken(id) {
      await api(`/api/tokens/${id}/revoke`, { method: "POST", body: "{}" }, csrf);
    },
    async audit() {
      const data = await api<{ events: Array<Record<string, unknown>> }>("/api/audit");
      return data.events;
    },
    async guidelines() {
      return api("/api/guidelines");
    },
    async frameUrl(versionId) {
      const data = await api<{ url: string }>("/api/frame-ticket", { method: "POST", body: JSON.stringify({ versionId }) }, csrf);
      return data.url;
    },
    async kv(pageId, op, key, value) {
      const data = await api<{ value?: unknown }>("/api/bridge/kv", {
        method: "POST",
        body: JSON.stringify({ pageId, op, key, value }),
      }, csrf);
      return data.value ?? null;
    },
    async members(spaceId) {
      const data = await api<{ members: never[] }>(`/api/spaces/${spaceId}/members`);
      return data.members;
    },
    async users() {
      const data = await api<{ users: never[] }>("/api/users");
      return data.users;
    },
    async setMember(spaceId, userId, role) {
      await api(`/api/spaces/${spaceId}/members`, { method: "POST", body: JSON.stringify({ userId, role }) }, csrf);
    },
    async createSpace(name) {
      await api("/api/spaces", { method: "POST", body: JSON.stringify({ name }) }, csrf);
    },
  };
}
