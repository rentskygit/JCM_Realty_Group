import { queryOptions } from "@tanstack/react-query";
import type { AuditFilters } from "@/lib/audit";
import { listAuditLog } from "@/lib/companies.functions";
export const auditLogQuery = (filters: AuditFilters) =>
  queryOptions({ queryKey: ["audit-log", filters], queryFn: () => listAuditLog({ data: filters }) });
