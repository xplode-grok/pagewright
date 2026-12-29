import { guidelinesDocument } from "../guidelines/document";
import type { AppBackend, PageNode, ReviewDetail, ReviewItem, SpaceInfo } from "../web/backend";
import {
  CALCULATOR_SOURCE,
  DASHBOARD_SOURCE,
  FAILING_PUSH_SOURCE,
  HANDOFF_SOURCE,
  PASSING_PUSH_SOURCE,
  RUNBOOK_SOURCE,
  manifestFor,
} from "./samples";

interface Version {
  id: string;
  pageId: string;
  source: string;
  manifest: string;
  status: "pending" | "approved" | "rejected";
  pushedBy: string;
  bundleKey: string;
  previousSource: string;
  capabilityIncrease: string[];
  rejectReason: string | null;
  createdAt: string;
}

const USERS = [
  { id: "editor", displayName: "Maya Chen", role: "editor" },
  { id: "reviewer", displayName: "Jonah Ellis", role: "reviewer" },
];

const SPACES: SpaceInfo[] = [
  { id: "spc-ops", name: "Operations", slug: "operations", role: "editor" },
  { id: "spc-platform", name: "Platform", slug: "platform", role: "editor" },
  { id: "spc-finance", name: "Finance", slug: "finance", role: "editor" },
];

export function createDemoBackend(): AppBackend & { srcDocFor(versionId: string): string | null; ready: Promise<void> } {
  let currentUser: string | null = null;
  const pages: Array<PageNode & { spaceId: string }> = [
    { id: "pg-runbook", spaceId: "spc-ops", parentId: null, slug: "runbook", title: "API gateway incident runbook", position: 1, currentVersionId: "ver-runbook" },
    { id: "pg-handoff", spaceId: "spc-ops", parentId: null, slug: "handoff", title: "On-call handoff", position: 2, currentVersionId: "ver-handoff" },
    { id: "pg-dash", spaceId: "spc-platform", parentId: null, slug: "dashboard", title: "Service health", position: 1, currentVersionId: "ver-dash" },
    { id: "pg-calc", spaceId: "spc-finance", parentId: null, slug: "calculator", title: "Seat and support planner", position: 1, currentVersionId: "ver-calc" },
  ];
  const versions = new Map<string, Version>([
    ["ver-runbook", approved("ver-runbook", "pg-runbook", RUNBOOK_SOURCE, manifestFor("API gateway incident runbook", ["page.kv"]), "runbook")],
    ["ver-handoff", approved("ver-handoff", "pg-handoff", HANDOFF_SOURCE, manifestFor("On-call handoff", []), "handoff")],
    ["ver-dash", approved("ver-dash", "pg-dash", DASHBOARD_SOURCE, manifestFor("Service health", []), "dashboard")],
    ["ver-calc", approved("ver-calc", "pg-calc", CALCULATOR_SOURCE, manifestFor("Seat and support planner", []), "calculator")],
  ]);
  const kv = new Map<string, unknown>();
  const audit: Array<Record<string, unknown>> = [];
  let sandboxDocs: Record<string, string> = {};
  const ready = fetch(`${import.meta.env.BASE_URL}sandbox-docs.json`)
    .then((response) => response.json())
    .then((data: Record<string, string>) => {
      sandboxDocs = data;
    });

  function user() {
    const found = USERS.find((item) => item.id === currentUser);
    if (!found) throw new Error("Choose a demo user");
    return found;
  }

  function displayName(id: string) {
    return USERS.find((item) => item.id === id)?.displayName ?? id;
  }

  const backend: AppBackend & { srcDocFor(versionId: string): string | null; ready: Promise<void> } = {
    kind: "demo",
    demoUsers: USERS,
    ready,
    srcDocFor(versionId) {
      const version = versions.get(versionId);
      if (!version) return null;
      return sandboxDocs[version.bundleKey] ?? null;
    },
    async me() {
      const found = USERS.find((item) => item.id === currentUser) ?? null;
      return {
        user: found ? { id: found.id, displayName: found.displayName, email: null, isAdmin: found.role === "reviewer" } : null,
        csrf: "demo",
        devOidc: false,
        oidcConfigured: false,
      };
    },
    loginUrl() {
      return "#";
    },
    async logout() {
      currentUser = null;
    },
    async switchUser(userId: string) {
      currentUser = userId;
    },
    async spaces() {
      const role = user().role;
      return SPACES.map((space) => ({ ...space, role }));
    },
    async tree(spaceId) {
      user();
      return pages.filter((page) => page.spaceId === spaceId);
    },
    async page(pageId) {
      const page = pages.find((item) => item.id === pageId);
      if (!page) throw new Error("Not found");
      const version = page.currentVersionId ? versions.get(page.currentVersionId) : null;
      return {
        page: { id: page.id, spaceId: page.spaceId, title: page.title, currentVersionId: page.currentVersionId },
        version: version ? { id: version.id, manifest: version.manifest } : null,
      };
    },
    async history(pageId) {
      const page = pages.find((item) => item.id === pageId);
      return {
        currentVersionId: page?.currentVersionId ?? null,
        versions: [...versions.values()].filter((item) => item.pageId === pageId).map((item) => ({
          id: item.id,
          status: item.status,
          createdAt: item.createdAt,
          pusherName: displayName(item.pushedBy),
          rejectReason: item.rejectReason,
        })),
      };
    },
    async reviews() {
      if (user().role !== "reviewer") return [];
      return [...versions.values()].filter((item) => item.status === "pending").map((item) => reviewItem(item, pages));
    },
    async review(id) {
      const version = versions.get(id);
      if (!version) throw new Error("Not found");
      const page = pages.find((item) => item.id === version.pageId)!;
      const detail: ReviewDetail = {
        id: version.id,
        pageId: version.pageId,
        spaceId: page.spaceId,
        title: page.title,
        status: version.status,
        source: version.source,
        manifest: version.manifest,
        previousSource: version.previousSource,
        previousManifest: "",
        checkResults: { ok: true, violations: [] },
        pushedBy: version.pushedBy,
        pusherName: displayName(version.pushedBy),
        capabilityIncrease: version.capabilityIncrease,
        createdAt: version.createdAt,
        stale: false,
        liveVersionId: page.currentVersionId,
        parentVersionId: page.currentVersionId,
      };
      return detail;
    },
    async approve(id) {
      const actor = user();
      const version = versions.get(id);
      if (!version || version.status !== "pending") throw new Error("Not pending");
      if (actor.role !== "reviewer") throw new Error("Reviewer only");
      if (version.pushedBy === actor.id) throw new Error("You cannot approve your own push");
      version.status = "approved";
      const page = pages.find((item) => item.id === version.pageId);
      if (page) page.currentVersionId = version.id;
      audit.unshift({ at: new Date().toISOString(), action: "review.approve", detail: id });
    },
    async reject(id, reason) {
      const actor = user();
      const version = versions.get(id);
      if (!version || version.status !== "pending") throw new Error("Not pending");
      if (version.pushedBy === actor.id) throw new Error("You cannot reject your own push");
      if (reason.trim().length < 3) throw new Error("A reason is required");
      version.status = "rejected";
      version.rejectReason = reason;
      audit.unshift({ at: new Date().toISOString(), action: "review.reject", detail: reason });
    },
    async rollback(pageId, versionId) {
      if (user().role !== "reviewer") throw new Error("Reviewer only");
      const version = versions.get(versionId);
      if (!version || version.status !== "approved") throw new Error("Only approved versions");
      const page = pages.find((item) => item.id === pageId);
      if (page) page.currentVersionId = versionId;
    },
    async tokens() {
      return [];
    },
    async mintToken() {
      throw new Error("The demo does not mint tokens");
    },
    async revokeToken() {},
    async audit() {
      return audit;
    },
    async guidelines() {
      return { document: guidelinesDocument() };
    },
    async frameUrl() {
      throw new Error("Demo pages use srcdoc");
    },
    async kv(pageId, op, key, value) {
      const mapKey = `${pageId}:${key}`;
      if (op === "get") return kv.has(mapKey) ? kv.get(mapKey) : null;
      kv.set(mapKey, value);
      return null;
    },
    async members() {
      return USERS.map((item) => ({ id: item.id, displayName: item.displayName, role: item.role }));
    },
    async users() {
      return USERS.map((item) => ({ id: item.id, displayName: item.displayName }));
    },
    async setMember() {},
    async createSpace() {},
    async simulatePush(kind) {
      if (user().id !== "editor") return { ok: false, message: "Switch to Maya Chen to simulate a push." };
      const { checkPageStatic } = await import("../pipeline/static");
      if (kind === "fail") {
        const result = checkPageStatic({ source: FAILING_PUSH_SOURCE, manifestText: manifestFor("Unsafe page", []) });
        audit.unshift({ at: new Date().toISOString(), action: "mcp.push_rejected", detail: result.violations.length });
        return { ok: false, message: JSON.stringify(result.violations, null, 2) };
      }
      const manifestText = manifestFor("Public status note", ["nav.external"]);
      const result = checkPageStatic({ source: PASSING_PUSH_SOURCE, manifestText });
      if (result.violations.some((item) => item.severity === "error")) {
        return { ok: false, message: JSON.stringify(result.violations, null, 2) };
      }
      const pageId = "pg-status";
      if (!pages.some((item) => item.id === pageId)) {
        pages.push({
          id: pageId,
          spaceId: "spc-ops",
          parentId: null,
          slug: "status-note",
          title: "Public status note",
          position: 2,
          currentVersionId: null,
        });
      }
      const versionId = "ver-status";
      versions.set(versionId, {
        id: versionId,
        pageId,
        source: PASSING_PUSH_SOURCE,
        manifest: manifestText,
        status: "pending",
        pushedBy: "editor",
        bundleKey: "status",
        previousSource: "",
        capabilityIncrease: ["nav.external"],
        rejectReason: null,
        createdAt: new Date().toISOString(),
      });
      audit.unshift({ at: new Date().toISOString(), action: "mcp.push_page", detail: versionId });
      return { ok: true, message: "Passing push queued for review. Switch to Jonah Ellis to approve.", versionId };
    },
  };

  return backend;
}

function approved(id: string, pageId: string, source: string, manifest: string, bundleKey: string): Version {
  return {
    id,
    pageId,
    source,
    manifest,
    status: "approved",
    pushedBy: "editor",
    bundleKey,
    previousSource: "",
    capabilityIncrease: [],
    rejectReason: null,
    createdAt: "2026-12-01T08:00:00.000Z",
  };
}

function reviewItem(version: Version, pages: Array<PageNode & { spaceId: string }>): ReviewItem {
  const page = pages.find((item) => item.id === version.pageId)!;
  const space = SPACES.find((item) => item.id === page.spaceId)!;
  return {
    id: version.id,
    pageId: version.pageId,
    spaceId: page.spaceId,
    title: page.title,
    createdAt: version.createdAt,
    pusherName: "Maya Chen",
    spaceName: space.name,
    pushedBy: version.pushedBy,
    manifest: version.manifest,
  };
}
