// Backend only. Appends one row to the activity log (who did what, when).
import { db } from "./db";

export async function logActivity(entry: {
  actorId: string;
  actorName: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  detail?: Record<string, unknown>;
}) {
  await db
    .insertInto("activityLog")
    .values({
      actorId: entry.actorId,
      actorName: entry.actorName,
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId ?? null,
      detail: (entry.detail ?? {}) as never,
    })
    .execute();
}