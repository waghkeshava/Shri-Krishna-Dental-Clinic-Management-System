import { DatabaseSync } from 'node:sqlite';
import { AuditLog } from '@shared/types';

export function logAudit(
  db: DatabaseSync,
  entityType: string,
  entityId: string | number,
  action: string,
  summary: string,
  details?: unknown
): void {
  const now = new Date().toISOString();
  const detailsJson = details !== undefined ? JSON.stringify(details) : '{}';
  db.prepare(
    `INSERT INTO AuditLogs (entity_type, entity_id, action, summary, details_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(entityType, String(entityId), action, summary, detailsJson, now);
}

export function listAuditLogs(db: DatabaseSync, limit = 100): AuditLog[] {
  const rows = db
    .prepare(
      `SELECT id, entity_type, entity_id, action, summary, details_json, created_at
       FROM AuditLogs
       ORDER BY id DESC
       LIMIT ?`
    )
    .all(limit) as Record<string, unknown>[];

  return rows.map((r) => ({
    id: Number(r.id),
    entityType: String(r.entity_type),
    entityId: String(r.entity_id),
    action: String(r.action),
    summary: String(r.summary),
    detailsJson: String(r.details_json),
    createdAt: String(r.created_at),
  }));
}
