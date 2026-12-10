import { z } from "zod";
export const AUDIT_PAGE_SIZE = 30;
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const idOrAll = z.literal("all").or(z.uuid());
export const auditFilters = z.object({
  company: idOrAll.default("all").catch("all"),
  actor: idOrAll.default("all").catch("all"),
  action: z.string().trim().max(60).default("").catch(""),
  from: day.optional().catch(undefined),
  to: day.optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(100000).default(1).catch(1),
});
export type AuditFilters = z.infer<typeof auditFilters>;
export const AUDIT_ACTIONS: Record<string, string> = {
  "client.status": "Client status changed",
  "client.note.add": "Client note added",
  "client.note.delete": "Client note deleted",
  "rental.release": "Rental undone",
  "role.save": "Role saved",
  "role.delete": "Role deleted",
  "user.save": "User saved",
  "property.create": "Property created",
  "property.update": "Property updated",
  "property.delete": "Property deleted",
  "property.images": "Property photos changed",
  "category.create": "Category created",
  "category.update": "Category updated",
  "category.delete": "Category deleted",
  "showing.create": "Showing created",
  "showing.reschedule": "Showing rescheduled",
  "showing.status": "Showing status changed",
  "showing.delete": "Showing deleted",
  "qualification.save": "Qualification saved",
  "application.save": "Application saved",
  "document.change": "Client documents changed",
};
export function auditActionLabel(action: string) {
  return AUDIT_ACTIONS[action] ?? action;
}
