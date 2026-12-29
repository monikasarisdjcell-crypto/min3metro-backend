import { AuditResult } from "../types/domain";
import { AuditRepository } from "../types/repositories";
import { getCurrentTimestampWib } from "../utils/time";

export interface AuditLogInput {
  accountId?: number | null;
  username: string;
  action: string;
  entityName?: string | null;
  affectedId?: string | number | null;
  beforeJson?: unknown;
  afterJson?: unknown;
  result?: AuditResult;
  note?: string | null;
}

export class AuditService {
  constructor(private readonly auditRepo: AuditRepository) {}

  async log(input: AuditLogInput): Promise<void> {
    await this.auditRepo.append({
      accountId: input.accountId ?? null,
      timestamp: getCurrentTimestampWib(),
      username: input.username,
      action: input.action,
      entityName: input.entityName ?? null,
      affectedId: input.affectedId !== undefined && input.affectedId !== null ? String(input.affectedId) : null,
      beforeJson: input.beforeJson ?? null,
      afterJson: input.afterJson ?? null,
      result: input.result ?? "berhasil",
      note: input.note ?? null
    });
  }
}
