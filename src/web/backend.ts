export interface UserInfo {
  id: string;
  displayName: string;
  email: string | null;
  isAdmin: boolean;
}

export interface SpaceInfo {
  id: string;
  name: string;
  slug: string;
  role: string | null;
}

export interface PageNode {
  id: string;
  parentId: string | null;
  slug: string;
  title: string;
  position: number;
  currentVersionId: string | null;
}

export interface ReviewItem {
  id: string;
  pageId: string;
  spaceId: string;
  title: string;
  createdAt: string;
  pusherName: string;
  spaceName: string;
  pushedBy: string;
  manifest: string;
}

export interface ReviewDetail {
  id: string;
  pageId: string;
  spaceId: string;
  title: string;
  status: string;
  source: string;
  manifest: string;
  previousSource: string;
  previousManifest: string;
  checkResults: { ok: boolean; violations: Array<{ ruleId: string; message: string; line: number; fixHint: string }> };
  pushedBy: string;
  pusherName: string;
  capabilityIncrease: string[];
  createdAt: string;
  stale?: boolean;
  liveVersionId?: string | null;
  parentVersionId?: string | null;
}

export interface HistoryVersion {
  id: string;
  status: string;
  createdAt: string;
  pusherName: string;
  rejectReason: string | null;
}

export interface TokenInfo {
  id: string;
  spaceId: string;
  name: string;
  expiresAt: number;
  revokedAt: number | null;
  createdAt: string;
}

export interface AppBackend {
  kind: "server" | "demo";
  me(): Promise<{ user: UserInfo | null; csrf: string | null; devOidc: boolean; oidcConfigured: boolean }>;
  loginUrl(): string;
  logout(): Promise<void>;
  spaces(): Promise<SpaceInfo[]>;
  tree(spaceId: string): Promise<PageNode[]>;
  page(pageId: string): Promise<{ page: { id: string; spaceId: string; title: string; currentVersionId: string | null }; version: { id: string; manifest: string } | null }>;
  history(pageId: string): Promise<{ currentVersionId: string | null; versions: HistoryVersion[] }>;
  reviews(): Promise<ReviewItem[]>;
  review(id: string): Promise<ReviewDetail>;
  approve(id: string): Promise<void>;
  reject(id: string, reason: string): Promise<void>;
  rollback(pageId: string, versionId: string): Promise<void>;
  tokens(): Promise<TokenInfo[]>;
  mintToken(spaceId: string, name: string): Promise<{ token: string }>;
  revokeToken(id: string): Promise<void>;
  audit(): Promise<Array<Record<string, unknown>>>;
  guidelines(): Promise<{ document: string }>;
  frameUrl(versionId: string): Promise<string>;
  kv(pageId: string, op: "get" | "set", key: string, value?: unknown): Promise<unknown>;
  members(spaceId: string): Promise<Array<{ id: string; displayName: string; role: string }>>;
  users(): Promise<Array<{ id: string; displayName: string }>>;
  setMember(spaceId: string, userId: string, role: string): Promise<void>;
  createSpace(name: string): Promise<void>;
  switchUser?(userId: string): Promise<void>;
  demoUsers?: Array<{ id: string; displayName: string; role: string }>;
  simulatePush?(kind: "pass" | "fail"): Promise<{ ok: boolean; message: string; versionId?: string }>;
}
