import type { Db } from "./db.js";
import { nowIso } from "./db.js";
import { randomId } from "./crypto.js";

export function writeAudit(
  db: Db,
  entry: {
    actorUserId?: string | null;
    actorTokenId?: string | null;
    action: string;
    spaceId?: string | null;
    pageId?: string | null;
    detail: unknown;
  },
) {
  db.prepare(
    `INSERT INTO audit (id, at, actor_user_id, actor_token_id, action, space_id, page_id, detail)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    randomId("aud"),
    nowIso(),
    entry.actorUserId ?? null,
    entry.actorTokenId ?? null,
    entry.action,
    entry.spaceId ?? null,
    entry.pageId ?? null,
    JSON.stringify(entry.detail ?? {}),
  );
}
