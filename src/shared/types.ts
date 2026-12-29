export const GUIDELINES_VERSION = "2026.12.2";
export const SDK_VERSION = "0.1.0";

export const ROLES = ["viewer", "editor", "reviewer", "admin"] as const;
export type Role = (typeof ROLES)[number];

export const CAPABILITIES = ["page.kv", "nav.external"] as const;
export type Capability = (typeof CAPABILITIES)[number];

export type VersionStatus = "pending" | "approved" | "rejected" | "superseded";

export interface Manifest {
  title: string;
  description: string;
  capabilities: Capability[];
  baseVersion: string | null;
}

export interface Violation {
  ruleId: string;
  severity: "error" | "warning";
  message: string;
  file: string;
  line: number;
  column: number;
  fixHint: string;
}

export interface CheckResult {
  ok: boolean;
  guidelinesVersion: string;
  violations: Violation[];
  bundleBytes: number | null;
  staticOnly: true;
}

export interface RuleDoc {
  id: string;
  title: string;
  severity: "error" | "warning";
  summary: string;
  fixHint: string;
  static: true;
}

export function roleAtLeast(role: Role, needed: Role): boolean {
  const order: Record<Role, number> = { viewer: 1, editor: 2, reviewer: 3, admin: 4 };
  return order[role] >= order[needed];
}

export function canReview(role: Role): boolean {
  return role === "reviewer" || role === "admin";
}

export function canEdit(role: Role): boolean {
  return role === "editor" || role === "reviewer" || role === "admin";
}
